// NUI-12: HR helpdesk tickets (Frappe Employee Grievance), people analytics and compensation for the new UI.
import "server-only";

import { FrappeError, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { employeeForEmail } from "@/lib/leave";
import { dayInTz } from "@/lib/attendance";

/* ---------- helpdesk ---------- */
type Grievance = { name: string; subject: string; raised_by: string; employee_name: string; date: string; status: string; grievance_type: string; description: string | null; resolution_detail: string | null };
/** Frappe statuses shown as the helpdesk's three columns. */
const COLUMN: Record<string, string> = { Open: "Open", Investigated: "In progress", Resolved: "Resolved", Invalid: "Resolved" };
const FRAPPE: Record<string, string> = { Open: "Open", "In progress": "Investigated", Resolved: "Resolved" };

export async function serviceData(email: string) {
  const [me, rows, types] = await Promise.all([
    employeeForEmail(email),
    getList<Grievance>("Employee Grievance", { fields: ["name", "subject", "raised_by", "employee_name", "date", "status", "grievance_type", "description", "resolution_detail"], filters: [["status", "!=", "Cancelled"], ["date", ">=", (() => { const d = new Date(dayInTz() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 180); return d.toISOString().slice(0, 10); })()]], orderBy: "date desc, creation desc", limit: 200 }),
    getList<{ name: string }>("Grievance Type", { fields: ["name"], orderBy: "name asc" }),
  ]);
  return {
    meId: me?.name ?? null,
    categories: types.map((t) => t.name),
    tickets: rows.map((g) => ({ id: g.name, s: g.subject, cat: g.grievance_type, emp: g.raised_by, empName: g.employee_name, date: g.date, status: COLUMN[g.status] || "Open", note: g.description || "", resolution: g.resolution_detail || "" })),
  };
}

export async function raiseTicket(input: { employee: string; subject: string; category: string; description: string }) {
  const emp = await getDoc<{ name: string; company: string }>("Employee", input.employee);
  const g = await insertDoc<{ name: string }>("Employee Grievance", {
    subject: input.subject, raised_by: emp.name, date: dayInTz(), status: "Open", grievance_type: input.category, description: input.description,
    grievance_against_party: "Company", grievance_against: emp.company,
  });
  return g.name;
}

export async function moveTicket(id: string, column: string, by: { name: string; email: string }) {
  const status = FRAPPE[column];
  if (!status) throw new FrappeError("Choose Open, In progress or Resolved.", 400);
  const g = await getDoc<Grievance & { docstatus: number }>("Employee Grievance", id);
  if (g.docstatus !== 0) throw new FrappeError("This ticket is closed in the HR backend.", 409);
  await updateDoc("Employee Grievance", id, status === "Resolved"
    ? { status, resolution_date: dayInTz(), resolution_detail: g.resolution_detail || `Resolved by ${by.name} (${by.email}) in Huptle.` }
    : { status });
}

/* ---------- analytics ---------- */
/** "Operations - HPT" → "Operations" (Frappe adds the company abbreviation to department names). */
const stripAbbr = (dept: string) => dept.replace(/ - [^-]+$/, "");
type Emp = { name: string; employee_name: string; department: string | null; branch: string | null; company: string; status: string; date_of_joining: string | null; relieving_date: string | null };
const monthKey = (d: string) => d.slice(0, 7);

export async function analyticsData() {
  const emps = await getList<Emp>("Employee", { fields: ["name", "employee_name", "department", "branch", "company", "status", "date_of_joining", "relieving_date"], limit: 0 });
  const today = dayInTz();
  const months: string[] = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(today.slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - i); months.push(d.toISOString().slice(0, 7)); }
  const active = emps.filter((e) => e.status === "Active");
  const yearAgo = (() => { const d = new Date(today + "T00:00:00Z"); d.setUTCFullYear(d.getUTCFullYear() - 1); return d.toISOString().slice(0, 10); })();
  const exitsYear = emps.filter((e) => e.relieving_date && e.relieving_date >= yearAgo && e.relieving_date <= today).length;
  const count = (list: Emp[], key: (e: Emp) => string) => Object.entries(list.reduce<Record<string, number>>((m, e) => { const k = key(e); m[k] = (m[k] || 0) + 1; return m; }, {}));
  return {
    headcount: active.length,
    exitsYear,
    // share of people who left in the last 12 months (leavers / (active + leavers))
    attrition: active.length + exitsYear ? Math.round((exitsYear / (active.length + exitsYear)) * 1000) / 10 : 0,
    byDept: count(active, (e) => (e.department ? stripAbbr(e.department) : "No department")),
    byLocation: count(active, (e) => e.branch || e.company),
    months: months.map((m) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })),
    hires: months.map((m) => emps.filter((e) => e.date_of_joining && monthKey(e.date_of_joining) === m).length),
    exits: months.map((m) => emps.filter((e) => e.relieving_date && monthKey(e.relieving_date) === m).length),
  };
}

/* ---------- compensation ---------- */
type Assignment = { employee: string; employee_name: string; base: number; from_date: string; salary_structure: string; department: string | null };

/** Latest submitted salary assignment per active employee. Admins see everyone; others only themselves. */
export async function compData(email: string, isAdmin: boolean) {
  const me = await employeeForEmail(email);
  if (!isAdmin && !me) return { meId: null, people: [] };
  const [rows, emps] = await Promise.all([
    getList<Assignment>("Salary Structure Assignment", { fields: ["employee", "employee_name", "base", "from_date", "salary_structure", "department"], filters: [["docstatus", "=", 1], ["from_date", "<=", dayInTz()], ...(isAdmin ? [] : [["employee", "=", me!.name]])], orderBy: "from_date desc", limit: 0 }),
    getList<{ name: string; employee_name: string; status: string; department: string | null }>("Employee", { fields: ["name", "employee_name", "status", "department"], filters: [["status", "=", "Active"]], limit: 0 }),
  ]);
  const activeDept = new Map(emps.map((e) => [e.name, e.department]));
  const latest = new Map<string, Assignment>();
  for (const r of rows) if (!latest.has(r.employee) && activeDept.has(r.employee)) latest.set(r.employee, r);
  // NUI-59: for people with salary access, the salary structures to choose from and who has none yet
  const structures = isAdmin ? (await getList<{ name: string }>("Salary Structure", { fields: ["name"], filters: [["docstatus", "=", 1], ["is_active", "=", "Yes"]], orderBy: "name asc", limit: 0 })).map((s) => s.name) : [];
  const unassigned = !isAdmin ? [] : emps.filter((e) => !latest.has(e.name)).map((e) => ({ emp: e.name, name: e.employee_name, dept: e.department ? stripAbbr(e.department) : "No department" }));
  return {
    meId: me?.name ?? null,
    structures,
    unassigned,
    people: [...latest.values()].map((a) => {
      const dept = activeDept.get(a.employee) || a.department;
      return { emp: a.employee, name: a.employee_name, dept: dept ? stripAbbr(dept) : "No department", base: a.base, from: a.from_date, structure: a.salary_structure };
    }),
  };
}

/** NUI-59: assign (or revise) an employee's salary: a submitted Salary Structure Assignment from a date, with the
 *  monthly base the structure's formulas use. A later assignment replaces the earlier one from its date. */
export async function assignSalary(input: { employee: string; structure: string; base: number; from: string }) {
  const emp = await getDoc<{ name: string; company: string; date_of_joining: string | null }>("Employee", input.employee);
  if (emp.date_of_joining && input.from < emp.date_of_joining) throw new FrappeError("The start date is before the employee joined.", 400);
  const c = await getDoc<{ default_currency: string }>("Company", emp.company);
  const doc = await insertDoc<{ name: string }>("Salary Structure Assignment", {
    employee: emp.name, company: emp.company, salary_structure: input.structure, from_date: input.from, base: input.base, currency: c.default_currency || "INR",
  });
  await updateDoc("Salary Structure Assignment", doc.name, { docstatus: 1 });
  return doc.name;
}
