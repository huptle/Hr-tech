// NUI-9: Travel and expenses from Frappe HR (Expense Claim, Travel Request, Employee Advance), shaped for the new UI.
import "server-only";

import { FrappeError, callGet, deleteDoc, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { employeeForEmail } from "@/lib/leave";
import { dayInTz } from "@/lib/attendance";

type ClaimRow = { name: string; employee: string; employee_name: string; posting_date: string; total_claimed_amount: number; approval_status: string; status: string; docstatus: number };
type ClaimDoc = ClaimRow & { company: string; cost_center: string | null; expenses: { name: string; expense_type: string; description: string | null; amount: number; expense_date: string; cost_center: string | null }[] };
type TripRow = { name: string; employee: string; employee_name: string; travel_type: string; purpose_of_travel: string; docstatus: number; creation: string };
type TripDoc = TripRow & { itinerary?: { travel_from: string | null; travel_to: string | null; departure_date: string | null; arrival_date: string | null; mode_of_travel: string | null }[] };
type AdvRow = { name: string; employee: string; employee_name: string; purpose: string; advance_amount: number; paid_amount: number; claimed_amount: number; return_amount: number; status: string; docstatus: number; posting_date: string };

/** Run fn over items, a few at a time (each needs one call to the HR backend). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

const daysAgo = (n: number) => { const d = new Date(dayInTz() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/** Draft = waiting for a decision; submitted Approved = to be paid; Paid = reimbursed. */
function claimStatus(c: ClaimRow): string {
  if (c.docstatus === 0) return "Pending";
  if (c.docstatus === 2) return "Cancelled";
  if (c.approval_status === "Rejected" || c.status === "Rejected") return "Rejected";
  return c.status === "Paid" ? "Reimbursed" : "Approved";
}

const tripStatus = (t: { docstatus: number }) => (t.docstatus === 0 ? "Pending" : t.docstatus === 1 ? "Approved" : "Cancelled");

export async function expensesData(email: string) {
  const since = daysAgo(180);
  const [me, claimRows, tripRows, advances, types, purposes] = await Promise.all([
    employeeForEmail(email),
    getList<ClaimRow>("Expense Claim", { fields: ["name", "employee", "employee_name", "posting_date", "total_claimed_amount", "approval_status", "status", "docstatus"], filters: [["posting_date", ">=", since]], orderBy: "posting_date desc, creation desc", limit: 100 }),
    getList<TripRow>("Travel Request", { fields: ["name", "employee", "employee_name", "travel_type", "purpose_of_travel", "docstatus", "creation"], filters: [["creation", ">=", since]], orderBy: "creation desc", limit: 50 }),
    getList<AdvRow>("Employee Advance", { fields: ["name", "employee", "employee_name", "purpose", "advance_amount", "paid_amount", "claimed_amount", "return_amount", "status", "docstatus", "posting_date"], filters: [["docstatus", "!=", 2], ["posting_date", ">=", since]], orderBy: "posting_date desc", limit: 100 }),
    getList<{ name: string }>("Expense Claim Type", { fields: ["name"], orderBy: "name asc" }),
    getList<{ name: string }>("Purpose of Travel", { fields: ["name"], orderBy: "name asc" }),
  ]);
  // Category, note and route live in child tables, so read each document (lists are capped above).
  const [claimDocs, tripDocs] = await Promise.all([
    mapLimit(claimRows, 6, (c) => getDoc<ClaimDoc>("Expense Claim", c.name)),
    mapLimit(tripRows, 6, (t) => getDoc<TripDoc>("Travel Request", t.name)),
  ]);
  const advanceFor = (trip: string) => advances.find((a) => a.purpose.includes(trip));
  return {
    meId: me?.name ?? null,
    types: types.map((t) => t.name),
    purposes: purposes.map((p) => p.name),
    claims: claimDocs.map((c) => {
      const first = c.expenses?.[0];
      return {
        id: c.name, emp: c.employee, empName: c.employee_name, date: c.posting_date,
        cat: first?.expense_type || "Other", note: (c.expenses || []).map((e) => e.description || "").filter(Boolean).join("; "),
        amt: c.total_claimed_amount, status: claimStatus(c),
      };
    }),
    trips: tripDocs.map((t) => {
      const leg = t.itinerary?.[0], adv = advanceFor(t.name);
      return {
        id: t.name, emp: t.employee, who: t.employee_name, type: t.travel_type, purpose: t.purpose_of_travel,
        from: leg?.travel_from || "", to: leg?.travel_to || "", mode: leg?.mode_of_travel || "",
        depart: (leg?.departure_date || "").slice(0, 10), back: (leg?.arrival_date || "").slice(0, 10),
        advance: adv ? adv.advance_amount : 0, advanceId: adv?.name || null, status: tripStatus(t),
      };
    }),
    advances: advances.map((a) => ({
      id: a.name, emp: a.employee, empName: a.employee_name, purpose: a.purpose, amount: a.advance_amount,
      paid: a.paid_amount, claimed: a.claimed_amount, returned: a.return_amount, date: a.posting_date,
      status: a.docstatus === 0 ? "Pending" : a.status,
    })),
  };
}

async function employee(id: string) {
  return getDoc<{ name: string; company: string; employee_name: string }>("Employee", id);
}
async function companyDefaults(company: string) {
  return getDoc<{ default_currency: string; cost_center: string | null }>("Company", company);
}
async function notOwn(employeeId: string, email: string) {
  const me = await employeeForEmail(email);
  if (me && me.name === employeeId) throw new FrappeError("You cannot decide on your own request.", 403);
}
async function comment(doctype: string, name: string, content: string) {
  try { await insertDoc("Comment", { comment_type: "Comment", reference_doctype: doctype, reference_name: name, content }); } catch { /* the decision stands */ }
}

export async function createClaim(input: { employee: string; expense_type: string; amount: number; date: string; description: string }) {
  const emp = await employee(input.employee);
  const co = await companyDefaults(emp.company);
  // NUI-9b: each line needs a cost center to be approved; use the company's default
  const doc = await insertDoc<{ name: string }>("Expense Claim", {
    employee: emp.name, company: emp.company, posting_date: dayInTz(), currency: co.default_currency, exchange_rate: 1, cost_center: co.cost_center || undefined,
    expenses: [{ expense_date: input.date, expense_type: input.expense_type, amount: input.amount, description: input.description, cost_center: co.cost_center || undefined }],
  });
  return doc.name;
}

/** Approve (sanction the full amount) or reject, then submit. Not on your own claim. */
export async function decideClaim(id: string, approve: boolean, by: { name: string; email: string }) {
  const c = await getDoc<ClaimDoc>("Expense Claim", id);
  if (c.docstatus !== 0) throw new FrappeError("This claim has already been decided.", 409);
  await notOwn(c.employee, by.email);
  await updateDoc("Expense Claim", id, {
    approval_status: approve ? "Approved" : "Rejected",
    // NUI-9b: fill a missing line cost center from the claim (claims made in the HR backend may lack it)
    expenses: c.expenses.map((e) => ({ ...e, cost_center: e.cost_center || c.cost_center, sanctioned_amount: approve ? e.amount : 0 })),
  });
  await updateDoc("Expense Claim", id, { docstatus: 1 });
  await comment("Expense Claim", id, `${approve ? "Approved" : "Rejected"} by ${by.name} (${by.email}) in Huptle.`);
}

/** Pay an approved claim in cash through a Payment Entry (HRMS builds it, as the "Make Payment" button does). */
export async function payClaim(id: string, by: { name: string; email: string }) {
  const c = await getDoc<ClaimDoc>("Expense Claim", id);
  if (claimStatus(c) !== "Approved") throw new FrappeError("Only an approved, unpaid claim can be paid.", 409);
  const pe = await callGet<Record<string, unknown>>("hrms.overrides.employee_payment_entry.get_payment_entry_for_employee", { dt: "Expense Claim", dn: id });
  if (!pe || !pe.paid_from) throw new FrappeError("Set a default cash account on the company in the HR backend first.", 400);
  const doc = Object.fromEntries(Object.entries(pe).filter(([k]) => !['name', '__islocal', '__unsaved'].includes(k)));
  let created: { name: string };
  try {
    created = await insertDoc<{ name: string }>("Payment Entry", { ...doc, mode_of_payment: doc.mode_of_payment || "Cash", reference_no: doc.reference_no || id, reference_date: doc.reference_date || dayInTz() });
    await updateDoc("Payment Entry", created.name, { docstatus: 1 });
  } catch (err) {
    if (err instanceof FrappeError && err.status === 403) throw new FrappeError("The HR backend's integration user needs the Accounts User role to record payments.", 403);
    throw err;
  }
  await comment("Expense Claim", id, `Marked paid by ${by.name} (${by.email}) in Huptle (${created.name}).`);
  return created.name;
}

export async function createTrip(input: { employee: string; travel_type: string; purpose: string; from: string; to: string; mode: string; depart: string; back: string; advance: number }) {
  const emp = await employee(input.employee);
  const trip = await insertDoc<{ name: string }>("Travel Request", {
    employee: emp.name, travel_type: input.travel_type, purpose_of_travel: input.purpose, travel_funding: "Require Full Funding",
    itinerary: [{ travel_from: input.from, travel_to: input.to, mode_of_travel: input.mode || undefined, departure_date: `${input.depart} 09:00:00`, arrival_date: `${input.back || input.depart} 18:00:00`, travel_advance_required: input.advance > 0 ? 1 : 0, advance_amount: input.advance > 0 ? String(input.advance) : undefined }],
  });
  if (input.advance > 0) {
    const co = await getDoc<{ default_currency: string; default_employee_advance_account: string | null }>("Company", emp.company);
    try {
      await insertDoc("Employee Advance", {
        employee: emp.name, company: emp.company, posting_date: dayInTz(), currency: co.default_currency, exchange_rate: 1,
        purpose: `Travel to ${input.to} (${trip.name})`, advance_amount: input.advance, advance_account: co.default_employee_advance_account || undefined,
      });
    } catch (err) {
      // NUI-9b: do not leave a travel request without the advance that was asked for
      await deleteDoc("Travel Request", trip.name).catch(() => undefined);
      throw err;
    }
  }
  return trip.name;
}

/** Approve = submit the travel request and its advance. Reject = remove the drafts (as for attendance corrections). */
export async function decideTrip(id: string, approve: boolean, by: { name: string; email: string }) {
  const t = await getDoc<TripRow>("Travel Request", id);
  if (t.docstatus !== 0) throw new FrappeError("This travel request has already been decided.", 409);
  await notOwn(t.employee, by.email);
  const adv = (await getList<{ name: string }>("Employee Advance", { fields: ["name"], filters: [["purpose", "like", `%(${id})%`], ["docstatus", "=", 0]], limit: 5 }))[0];
  if (approve) {
    try {
      await updateDoc("Travel Request", id, { docstatus: 1 });
    } catch (err) {
      // NUI-9b: HRMS gives no role the right to submit travel requests out of the box
      if (err instanceof FrappeError && err.status === 403) throw new FrappeError("The HR backend does not let HR approve travel requests yet. In Role Permissions, give HR Manager Submit on Travel Request.", 403);
      throw err;
    }
    if (adv) await updateDoc("Employee Advance", adv.name, { docstatus: 1 });
    await comment("Travel Request", id, `Approved by ${by.name} (${by.email}) in Huptle.`);
  } else {
    if (adv) await deleteDoc("Employee Advance", adv.name);
    await deleteDoc("Travel Request", id);
  }
}
