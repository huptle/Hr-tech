// NUI-4: Leave and absence from Frappe HR, shaped for the new UI.
import "server-only";

import { FrappeError, callGet, getDoc, getFile, getList, insertDoc, updateDoc, uploadFile } from "@/lib/frappe";
import { listCompanies } from "@/lib/core-hr";

const LA = "Leave Application";
const METHOD = "hrms.hr.doctype.leave_application.leave_application";

type FrappeLeave = {
  name: string;
  employee: string;
  employee_name: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  total_leave_days: number;
  description: string | null;
  status: string;
  docstatus: number;
  half_day: number;
};

/** The shape the new UI already uses for S.leaves. */
export type UiLeave = { id: string; emp: string; empName: string; type: string; from: string; to: string; days: number; reason: string; status: string; half: boolean; file?: string };
export type UiBalance = Record<string, { total: number; used: number; pending: number }>;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const stripHtml = (s: string | null) => (s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function toUi(r: FrappeLeave): UiLeave {
  // Draft (docstatus 0) is still waiting for a decision, whatever its status field says.
  const status = r.docstatus === 2 ? "Cancelled" : r.docstatus === 0 ? "Pending" : r.status;
  return { id: r.name, emp: r.employee, empName: r.employee_name, type: r.leave_type, from: r.from_date, to: r.to_date, days: Number(r.total_leave_days) || 0, reason: stripHtml(r.description), status, half: !!r.half_day };
}

/** Employee record of the signed-in HR user, if there is one (matched by user, work or personal email). */
export async function employeeForEmail(email: string): Promise<{ name: string; company: string; holiday_list: string | null } | null> {
  const fields = ["name", "company", "holiday_list"];
  for (const field of ["user_id", "company_email", "personal_email"]) {
    const rows = await getList<{ name: string; company: string; holiday_list: string | null }>("Employee", { fields, filters: [[field, "=", email], ["status", "=", "Active"]], limit: 1 });
    if (rows[0]) return rows[0];
  }
  return null;
}

export async function holidays(holidayList: string | null): Promise<Record<string, string>> {
  let list = holidayList;
  if (!list) {
    const preferred = process.env.HRMS_DEFAULT_COMPANY?.trim() || (await listCompanies())[0]?.name;
    if (preferred) list = (await getDoc<{ default_holiday_list: string | null }>("Company", preferred)).default_holiday_list;
  }
  if (!list) return {};
  const doc = await getDoc<{ holidays?: { holiday_date: string; description: string; weekly_off: number }[] }>("Holiday List", list);
  const out: Record<string, string> = {};
  for (const h of doc.holidays || []) if (!h.weekly_off) out[h.holiday_date] = stripHtml(h.description) || "Holiday";
  return out;
}

export async function balance(employee: string): Promise<UiBalance> {
  const r = await callGet<{ leave_allocation?: Record<string, { total_leaves: number; remaining_leaves: number; leaves_pending_approval: number }> }>(
    `${METHOD}.get_leave_details`, { employee, date: iso(new Date()) });
  const out: UiBalance = {};
  for (const [type, a] of Object.entries(r?.leave_allocation || {})) {
    const total = Number(a.total_leaves) || 0;
    out[type] = { total, used: Math.max(0, total - (Number(a.remaining_leaves) || 0)), pending: Number(a.leaves_pending_approval) || 0 };
  }
  return out;
}

export async function listLeave(email: string) {
  const fields = ["name", "employee", "employee_name", "leave_type", "from_date", "to_date", "total_leave_days", "description", "status", "docstatus", "half_day"];
  const since = new Date(); since.setDate(since.getDate() - 120);
  const [open, recent, types, me] = await Promise.all([
    getList<FrappeLeave>(LA, { fields, filters: [["docstatus", "=", 0]], orderBy: "from_date desc", limit: 500 }),
    getList<FrappeLeave>(LA, { fields, filters: [["from_date", ">=", iso(since)]], orderBy: "from_date desc", limit: 500 }),
    getList<{ name: string }>("Leave Type", { fields: ["name"], orderBy: "name asc" }),
    employeeForEmail(email),
  ]);
  const seen = new Map<string, UiLeave>();
  for (const r of [...open, ...recent]) seen.set(r.name, toUi(r));
  // NUI-48: supporting documents (medical certificate, approval email) attached to the requests
  const ids = [...seen.keys()];
  const files = ids.length ? await getList<{ attached_to_name: string; file_name: string }>("File", { fields: ["attached_to_name", "file_name"], filters: [["attached_to_doctype", "=", LA], ["attached_to_name", "in", ids]], limit: 1000 }) : [];
  for (const f of files) { const l = seen.get(f.attached_to_name); if (l && !l.file) l.file = f.file_name; }
  const [hol, bal] = await Promise.all([holidays(me?.holiday_list ?? null), me ? balance(me.name) : Promise.resolve({} as UiBalance)]);
  return { meId: me?.name ?? null, types: types.map((t) => t.name), leaves: [...seen.values()], holidays: hol, balance: bal };
}

export async function applyLeave(input: { employee: string; leave_type: string; from_date: string; to_date: string; reason: string; half_day: boolean }) {
  const emp = await getDoc<{ name: string; company: string }>("Employee", input.employee);
  let approver: string | null = null;
  try { approver = await callGet<string | null>(`${METHOD}.get_leave_approver`, { employee: emp.name }); } catch { /* optional */ }
  const doc: Record<string, unknown> = {
    employee: emp.name,
    company: emp.company,
    leave_type: input.leave_type,
    from_date: input.from_date,
    to_date: input.to_date,
    description: input.reason,
    half_day: input.half_day ? 1 : 0,
    status: "Open",
    posting_date: iso(new Date()),
    follow_via_email: 0,
  };
  if (input.half_day) doc.half_day_date = input.from_date;
  if (approver) doc.leave_approver = approver;
  try {
    const created = await insertDoc<FrappeLeave>(LA, doc);
    return toUi(created);
  } catch (e) {
    // NUI-45: the HR backend's wording assumes a Frappe user; say what to do in plain words
    if (e instanceof FrappeError && /outside leave allocation period|no leave allocation|not allocated|leave allocation/i.test(e.message)) {
      throw new FrappeError(`${emp.name} has no ${input.leave_type} allocated for these dates. HR needs to allocate it first (HR backend: Leave Allocation).`, 400);
    }
    if (e instanceof FrappeError && /insufficient leave balance|not have enough leave/i.test(e.message)) {
      throw new FrappeError(`Not enough ${input.leave_type} left for these dates. Pick fewer days or another leave type.`, 400);
    }
    if (e instanceof FrappeError && /holiday/i.test(e.message)) {
      throw new FrappeError("These dates are all weekends or holidays, so no leave is needed.", 400);
    }
    throw e;
  }
}

/** Approve or reject: set the status and submit, then leave a comment saying who decided in Huptle. */
export async function decideLeave(id: string, status: "Approved" | "Rejected", by: { name: string; email: string }) {
  const current = await getDoc<FrappeLeave>(LA, id);
  if (current.docstatus !== 0) throw new FrappeError(`This request is already ${current.docstatus === 1 ? current.status.toLowerCase() : "cancelled"}.`, 409);
  const me = await employeeForEmail(by.email);
  if (me && me.name === current.employee) throw new FrappeError("You cannot decide on your own leave request.", 403);
  const updated = await updateDoc<FrappeLeave>(LA, id, { status, docstatus: 1 });
  try {
    await insertDoc("Comment", { comment_type: "Comment", reference_doctype: LA, reference_name: id, content: `${status} by ${by.name} (${by.email}) in Huptle.` });
  } catch { /* the decision stands even if the comment fails */ }
  return toUi(updated);
}

/* ---------- NUI-48: supporting document on a leave request ---------- */
export const LEAVE_FILE_TYPES: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

export async function attachLeaveFile(id: string, file: { name: string; data: Buffer }) {
  const ext = file.name.split(".").pop()!.toLowerCase();
  await uploadFile(LA, id, { name: file.name, type: LEAVE_FILE_TYPES[ext], data: file.data });
}

export async function leaveFile(id: string) {
  const f = (await getList<{ file_url: string; file_name: string }>("File", { fields: ["file_url", "file_name"], filters: [["attached_to_doctype", "=", LA], ["attached_to_name", "=", id]], orderBy: "creation desc", limit: 1 }))[0];
  if (!f || (!f.file_url.startsWith("/private/files/") && !f.file_url.startsWith("/files/"))) throw new FrappeError("No document is attached to this request.", 404);
  return { name: f.file_name, ...(await getFile(f.file_url)) };
}
