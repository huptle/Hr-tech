// NUI-18: Batch A on Frappe HR: transfers and promotions, leave encashment, compensatory off, overtime slips,
// bonuses and incentives (Additional Salary, Employee Incentive, Retention Bonus), and full and final settlement.
import "server-only";

import { FrappeError, deleteDoc, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { employeeForEmail } from "@/lib/leave";
import { dayInTz } from "@/lib/attendance";

/** Run fn over items, a few at a time (each needs one call to the HR backend). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}
const since = (days: number) => { const d = new Date(dayInTz() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };
// "Unpaid" on an approved encashment or settlement means it waits for payroll: show it as approved (NUI-27)
const state = (docstatus: number, status?: string | null) => (docstatus === 0 ? "Pending" : docstatus === 2 ? "Cancelled" : status && !["Submitted", "Draft", "Unpaid"].includes(status) ? status : "Approved");
type Base = { name: string; employee: string; employee_name: string; docstatus: number };

/** The documents this module may create, approve or reject, and the date field each one is sorted by. */
export const DOCTYPES: Record<string, string> = {
  "Employee Transfer": "transfer_date",
  "Employee Promotion": "promotion_date",
  "Leave Encashment": "encashment_date",
  "Compensatory Leave Request": "work_from_date",
  "Overtime Slip": "start_date",
  "Additional Salary": "payroll_date",
  "Employee Incentive": "payroll_date",
  "Retention Bonus": "bonus_payment_date",
  "Full and Final Statement": "transaction_date",
};
const MOVE_FIELDS: Record<string, string> = { department: "Department", designation: "Designation", branch: "Branch", grade: "Grade" };

export async function changesData(email: string) {
  const me = await employeeForEmail(email);
  const from = since(365);
  const list = <T>(dt: string, fields: string[]) =>
    getList<T>(dt, { fields: ["name", "employee", "employee_name", "docstatus", ...fields], filters: [["docstatus", "!=", 2], [DOCTYPES[dt], ">=", from]], orderBy: `${DOCTYPES[dt]} desc`, limit: 60 })
      .catch(() => [] as T[]); // a doctype this backend lacks just shows as empty
  const [transfers, promotions, encash, compoff, overtime, addl, incentives, retention, ffs, components, leaveTypes, departments, designations, branches] = await Promise.all([
    list<Base & { transfer_date: string }>("Employee Transfer", ["transfer_date"]),
    list<Base & { promotion_date: string }>("Employee Promotion", ["promotion_date"]),
    list<Base & { leave_type: string; encashment_days: number; encashment_amount: number; encashment_date: string; status: string }>("Leave Encashment", ["leave_type", "encashment_days", "encashment_amount", "encashment_date", "status"]),
    list<Base & { work_from_date: string; work_end_date: string; reason: string; leave_type: string }>("Compensatory Leave Request", ["work_from_date", "work_end_date", "reason", "leave_type"]),
    list<Base & { start_date: string; end_date: string; total_overtime_duration: number; status: string }>("Overtime Slip", ["start_date", "end_date", "total_overtime_duration", "status"]),
    // NUI-27: skip the Additional Salary rows the HR backend makes itself for incentives, bonuses and encashments
    getList<Base & { salary_component: string; amount: number; payroll_date: string }>("Additional Salary", { fields: ["name", "employee", "employee_name", "docstatus", "salary_component", "amount", "payroll_date"],
      filters: [["docstatus", "!=", 2], ["payroll_date", ">=", from], ["ref_doctype", "is", "not set"]], orderBy: "payroll_date desc", limit: 60 }).catch(() => []),
    list<Base & { salary_component: string; incentive_amount: number; payroll_date: string }>("Employee Incentive", ["salary_component", "incentive_amount", "payroll_date"]),
    list<Base & { salary_component: string; bonus_amount: number; bonus_payment_date: string }>("Retention Bonus", ["salary_component", "bonus_amount", "bonus_payment_date"]),
    list<Base & { transaction_date: string; relieving_date: string | null; total_payable_amount: number; total_receivable_amount: number; status: string }>("Full and Final Statement", ["transaction_date", "relieving_date", "total_payable_amount", "total_receivable_amount", "status"]),
    getList<{ name: string; type: string }>("Salary Component", { fields: ["name", "type"], filters: [["disabled", "=", 0]], orderBy: "name asc" }),
    getList<{ name: string; allow_encashment: number; is_compensatory: number }>("Leave Type", { fields: ["name", "allow_encashment", "is_compensatory"], orderBy: "name asc" }),
    getList<{ name: string }>("Department", { fields: ["name"], filters: [["is_group", "=", 0]], orderBy: "name asc" }),
    getList<{ name: string }>("Designation", { fields: ["name"], orderBy: "name asc" }),
    getList<{ name: string }>("Branch", { fields: ["name"], orderBy: "name asc" }).catch(() => []),
  ]);
  type Detail = { property: string; current: string; new: string };
  const moveDocs = await mapLimit([...transfers.map((t) => ["Employee Transfer", t.name]), ...promotions.map((p) => ["Employee Promotion", p.name])], 6,
    ([dt, n]) => getDoc<Base & { transfer_details?: Detail[]; promotion_details?: Detail[]; transfer_date?: string; promotion_date?: string }>(dt, n));
  return {
    meId: me?.name ?? null,
    options: {
      earnings: components.filter((c) => c.type === "Earning").map((c) => c.name),
      encashable: leaveTypes.filter((l) => l.allow_encashment).map((l) => l.name),
      compensatory: leaveTypes.filter((l) => l.is_compensatory).map((l) => l.name),
      departments: departments.map((d) => d.name),
      designations: designations.map((d) => d.name),
      branches: branches.map((b) => b.name),
    },
    moves: moveDocs.map((d) => ({
      id: d.name, dt: d.transfer_date ? "Employee Transfer" : "Employee Promotion", kind: d.transfer_date ? "Transfer" : "Promotion",
      emp: d.employee, empName: d.employee_name, date: d.transfer_date || d.promotion_date || "", status: state(d.docstatus),
      changes: (d.transfer_details || d.promotion_details || []).map((x) => ({ what: x.property, from: x.current || "", to: x.new || "" })),
    })),
    encash: encash.map((e) => ({ id: e.name, dt: "Leave Encashment", emp: e.employee, empName: e.employee_name, leaveType: e.leave_type, days: e.encashment_days, amount: e.encashment_amount, date: e.encashment_date, status: state(e.docstatus, e.status) })),
    compoff: compoff.map((c) => ({ id: c.name, dt: "Compensatory Leave Request", emp: c.employee, empName: c.employee_name, from: c.work_from_date, to: c.work_end_date, reason: c.reason, leaveType: c.leave_type, status: state(c.docstatus) })),
    overtime: overtime.map((o) => ({ id: o.name, dt: "Overtime Slip", emp: o.employee, empName: o.employee_name, from: o.start_date, to: o.end_date, hours: Math.round((o.total_overtime_duration || 0) / 36) / 100, status: state(o.docstatus, o.status) })),
    pay: [
      ...addl.map((a) => ({ id: a.name, dt: "Additional Salary", kind: "Additional pay", emp: a.employee, empName: a.employee_name, component: a.salary_component, amount: a.amount, date: a.payroll_date, status: state(a.docstatus) })),
      ...incentives.map((a) => ({ id: a.name, dt: "Employee Incentive", kind: "Incentive", emp: a.employee, empName: a.employee_name, component: a.salary_component, amount: a.incentive_amount, date: a.payroll_date, status: state(a.docstatus) })),
      ...retention.map((a) => ({ id: a.name, dt: "Retention Bonus", kind: "Retention bonus", emp: a.employee, empName: a.employee_name, component: a.salary_component, amount: a.bonus_amount, date: a.bonus_payment_date, status: state(a.docstatus) })),
    ].sort((x, y) => (y.date || "").localeCompare(x.date || "")),
    ffs: ffs.map((f) => ({ id: f.name, dt: "Full and Final Statement", emp: f.employee, empName: f.employee_name, date: f.transaction_date, lastDay: f.relieving_date || "", payable: f.total_payable_amount || 0, receivable: f.total_receivable_amount || 0, status: state(f.docstatus, f.status) })),
  };
}

async function employee(id: string) {
  return getDoc<{ name: string; company: string; department: string | null; designation: string | null; branch: string | null; grade: string | null; relieving_date: string | null }>("Employee", id);
}
async function currency(company: string) {
  return (await getDoc<{ default_currency: string }>("Company", company)).default_currency;
}

/** Transfer or promotion: the changes are written as Employee Property History rows; HR backend applies them on approval. */
export async function createMove(input: { kind: "Transfer" | "Promotion"; employee: string; date: string; changes: Record<string, string> }) {
  const emp = await employee(input.employee);
  const rows = Object.entries(input.changes)
    .filter(([f, v]) => MOVE_FIELDS[f] && v && v !== (emp as Record<string, unknown>)[f])
    .map(([f, v]) => ({ property: MOVE_FIELDS[f], fieldname: f, current: (emp as Record<string, unknown>)[f] || "", new: v }));
  if (!rows.length) throw new FrappeError("Choose at least one change (department, designation or branch).", 400);
  const doc = input.kind === "Transfer"
    ? await insertDoc<{ name: string }>("Employee Transfer", { employee: emp.name, company: emp.company, transfer_date: input.date, transfer_details: rows })
    : await insertDoc<{ name: string }>("Employee Promotion", { employee: emp.name, company: emp.company, promotion_date: input.date, promotion_details: rows });
  return doc.name;
}

export async function createEncashment(input: { employee: string; leaveType: string }) {
  const emp = await employee(input.employee);
  const today = dayInTz();
  const period = (await getList<{ name: string }>("Leave Period", { fields: ["name"], filters: [["company", "=", emp.company], ["is_active", "=", 1], ["from_date", "<=", today], ["to_date", ">=", today]], limit: 1 }))[0];
  if (!period) throw new FrappeError("Set up an active Leave Period for this company in the HR backend first.", 400);
  const doc = await insertDoc<{ name: string }>("Leave Encashment", {
    employee: emp.name, company: emp.company, leave_type: input.leaveType, leave_period: period.name, currency: await currency(emp.company), encashment_date: today,
  });
  return doc.name;
}

export async function createCompOff(input: { employee: string; from: string; to: string; reason: string; leaveType: string }) {
  const emp = await employee(input.employee);
  const doc = await insertDoc<{ name: string }>("Compensatory Leave Request", { employee: emp.name, work_from_date: input.from, work_end_date: input.to, reason: input.reason, leave_type: input.leaveType || undefined });
  return doc.name;
}

export async function createPay(input: { kind: "Additional pay" | "Incentive" | "Retention bonus"; employee: string; component: string; amount: number; date: string }) {
  const emp = await employee(input.employee);
  const cur = await currency(emp.company);
  const base = { employee: emp.name, company: emp.company, salary_component: input.component, currency: cur };
  const doc = input.kind === "Incentive"
    ? await insertDoc<{ name: string }>("Employee Incentive", { ...base, incentive_amount: input.amount, payroll_date: input.date })
    : input.kind === "Retention bonus"
      ? await insertDoc<{ name: string }>("Retention Bonus", { ...base, bonus_amount: input.amount, bonus_payment_date: input.date })
      : await insertDoc<{ name: string }>("Additional Salary", { ...base, amount: input.amount, payroll_date: input.date });
  return doc.name;
}

export async function createSettlement(input: { employee: string }) {
  const emp = await employee(input.employee);
  if (!emp.relieving_date) throw new FrappeError("Set the employee's relieving date (last working day) in the HR backend first.", 400);
  const doc = await insertDoc<{ name: string }>("Full and Final Statement", { employee: emp.name, company: emp.company, transaction_date: dayInTz() });
  return doc.name;
}

/** Approve = submit (the HR backend then applies it: updates the employee, allocates comp-off, adds pay to payroll).
 *  Reject = remove the draft. Nobody decides on their own request. */
export async function decide(doctype: string, id: string, approve: boolean, by: { name: string; email: string }) {
  if (!DOCTYPES[doctype]) throw new FrappeError("This kind of request cannot be decided here.", 400);
  const doc = await getDoc<Base>(doctype, id);
  if (doc.docstatus !== 0) throw new FrappeError("This has already been decided.", 409);
  const me = await employeeForEmail(by.email);
  if (me && me.name === doc.employee) throw new FrappeError("You cannot decide on your own request.", 403);
  if (!approve) { await deleteDoc(doctype, id); return; }
  await updateDoc(doctype, id, { docstatus: 1 });
  try { await insertDoc("Comment", { comment_type: "Comment", reference_doctype: doctype, reference_name: id, content: `Approved by ${by.name} (${by.email}) in Huptle.` }); } catch { /* the decision stands */ }
}

/** Birthdays and work anniversaries in the next `days` days, from the Employee records. */
export async function celebrations(days = 30) {
  const emps = await getList<{ name: string; employee_name: string; date_of_birth: string | null; date_of_joining: string | null; department: string | null }>("Employee", {
    fields: ["name", "employee_name", "date_of_birth", "date_of_joining", "department"], filters: [["status", "=", "Active"]], limit: 0,
  });
  const today = dayInTz();
  const t = new Date(today + "T00:00:00Z");
  const next = (iso: string) => {
    // the next date (today or later) with the same month and day; 29 Feb falls on 28 Feb in other years
    for (const y of [t.getUTCFullYear(), t.getUTCFullYear() + 1]) {
      const [, m, d] = iso.split("-").map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const c = new Date(Date.UTC(y, m - 1, Math.min(d, last)));
      if (c >= t) return c;
    }
    return t;
  };
  const out: { emp: string; empName: string; dept: string; kind: "Birthday" | "Work anniversary"; date: string; inDays: number; years: number }[] = [];
  for (const e of emps) {
    for (const [kind, iso] of [["Birthday", e.date_of_birth], ["Work anniversary", e.date_of_joining]] as const) {
      if (!iso) continue;
      const n = next(iso);
      const inDays = Math.round((n.getTime() - t.getTime()) / 86400000);
      const years = n.getUTCFullYear() - Number(iso.slice(0, 4));
      if (inDays > days || (kind === "Work anniversary" && years < 1)) continue;
      out.push({ emp: e.name, empName: e.employee_name, dept: (e.department || "").replace(/ - [^-]+$/, ""), kind, date: n.toISOString().slice(0, 10), inDays, years });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.empName.localeCompare(b.empName));
}
