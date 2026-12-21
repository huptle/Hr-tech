// NUI-7: Payroll from Frappe HR, shaped for the new UI (monthly run, payslips, salary components).
import "server-only";

import { FrappeError, callPost, getDoc, getList, insertDoc, runDocMethod, updateDoc } from "@/lib/frappe";
import { listCompanies } from "@/lib/core-hr";
import { dayInTz } from "@/lib/attendance";

type Entry = { name: string; docstatus: number; salary_slips_created: number; salary_slips_submitted: number; start_date: string; end_date: string };
type Slip = { name: string; employee: string; employee_name: string; gross_pay: number; total_deduction: number; net_pay: number; docstatus: number; start_date: string; end_date: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** First and last day of the month that contains `day` (YYYY-MM-DD). */
export function monthOf(day: string): { start: string; end: string } {
  const [y, m] = day.split("-").map(Number);
  return { start: iso(new Date(Date.UTC(y, m - 1, 1))), end: iso(new Date(Date.UTC(y, m, 0))) };
}

async function company(): Promise<string> {
  const name = process.env.HRMS_DEFAULT_COMPANY?.trim() || (await listCompanies())[0]?.name;
  if (!name) throw new FrappeError("No company is set up in the HR backend yet.", 400);
  return name;
}

async function currentEntry(co: string, start: string): Promise<Entry | null> {
  const rows = await getList<Entry>("Payroll Entry", {
    fields: ["name", "docstatus", "salary_slips_created", "salary_slips_submitted", "start_date", "end_date"],
    filters: [["company", "=", co], ["start_date", "=", start], ["docstatus", "!=", 2]],
    orderBy: "creation desc", limit: 1,
  });
  return rows[0] ?? null;
}

export async function payrollOverview(month?: string) {
  const co = await company();
  const { start, end } = monthOf(month && /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : dayInTz());
  const [entry, slips, employees, assignments, components] = await Promise.all([
    currentEntry(co, start),
    getList<Slip>("Salary Slip", { fields: ["name", "employee", "employee_name", "gross_pay", "total_deduction", "net_pay", "docstatus", "start_date", "end_date"], filters: [["company", "=", co], ["start_date", "=", start], ["docstatus", "!=", 2]], orderBy: "employee_name asc", limit: 2000 }),
    getList<{ name: string; employee_name: string }>("Employee", { fields: ["name", "employee_name"], filters: [["company", "=", co], ["status", "=", "Active"]], limit: 0 }),
    getList<{ employee: string }>("Salary Structure Assignment", { fields: ["employee"], filters: [["company", "=", co], ["docstatus", "=", 1], ["from_date", "<=", end]], limit: 0 }),
    getList<{ name: string; type: string; salary_component_abbr: string; depends_on_payment_days: number; is_tax_applicable: number; disabled: number }>("Salary Component", { fields: ["name", "type", "salary_component_abbr", "depends_on_payment_days", "is_tax_applicable", "disabled"], orderBy: "type asc, name asc" }),
  ]);
  const withStructure = new Set(assignments.map((a) => a.employee));
  let employeesInRun = 0;
  if (entry) employeesInRun = ((await getDoc<{ employees?: unknown[] }>("Payroll Entry", entry.name)).employees || []).length;
  // Step of the 5-step run in the new UI: 0 lock, 1 review, 2 calculate, 3 approve, 4 pay and publish, 5 done
  const step = !entry || !employeesInRun ? 0 : !entry.salary_slips_created ? 1 : !entry.salary_slips_submitted ? 3 : 5;
  return {
    company: co,
    period: { start, end },
    entry: entry ? { id: entry.name, employees: employeesInRun, slipsCreated: !!entry.salary_slips_created, slipsSubmitted: !!entry.salary_slips_submitted } : null,
    step,
    missingStructure: employees.filter((e) => !withStructure.has(e.name)).map((e) => ({ id: e.name, name: e.employee_name })),
    slips: slips.map((s) => ({ id: s.name, emp: s.employee, empName: s.employee_name, gross: s.gross_pay, deductions: s.total_deduction, net: s.net_pay, status: s.docstatus === 1 ? "Submitted" : "Draft" })),
    components: components.map((c) => ({ name: c.name, type: c.type, abbr: c.salary_component_abbr, paymentDays: !!c.depends_on_payment_days, taxable: !!c.is_tax_applicable, active: !c.disabled })),
  };
}

const runMethod = (dn: string, method: string) => callPost("run_doc_method", { dt: "Payroll Entry", dn, method }, 120000);

/** One step of the monthly run: create (and fill employees), calculate (salary slips), submit (approve slips). */
export async function payrollAction(action: "create" | "calculate" | "submit", month?: string) {
  const co = await company();
  const { start, end } = monthOf(month && /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : dayInTz());
  let entry = await currentEntry(co, start);
  if (action === "create") {
    if (!entry) {
      const c = await getDoc<{ default_payroll_payable_account: string | null; default_currency: string; cost_center: string | null }>("Company", co);
      if (!c.default_payroll_payable_account) throw new FrappeError(`Set "Default Payroll Payable Account" on company ${co} in the HR backend first.`, 400);
      const created = await insertDoc<Entry>("Payroll Entry", {
        company: co, posting_date: dayInTz(), payroll_frequency: "Monthly", start_date: start, end_date: end,
        currency: c.default_currency, exchange_rate: 1, payroll_payable_account: c.default_payroll_payable_account, cost_center: c.cost_center,
      });
      entry = created;
    }
    // NUI-7b: fill_employee_details only fills the table in memory; save the rows it returns onto the entry.
    if (entry.docstatus === 0) {
      type Row = { employee: string; employee_name?: string; department?: string; designation?: string; is_salary_withheld?: number };
      const { doc } = await runDocMethod<{ employees?: Row[] }>("Payroll Entry", entry.name, "fill_employee_details");
      const rows = (doc?.employees || []).map((e) => ({ employee: e.employee, employee_name: e.employee_name, department: e.department, designation: e.designation, is_salary_withheld: e.is_salary_withheld || 0 }));
      if (!rows.length) throw new FrappeError("No employees with a salary structure were found for this month.", 400);
      await updateDoc("Payroll Entry", entry.name, { employees: rows, number_of_employees: rows.length });
    }
  } else {
    if (!entry) throw new FrappeError("Start the payroll run first (Lock attendance).", 400);
    if (action === "calculate") {
      // NUI-7b: submitting the Payroll Entry is Frappe's normal step; its submit creates the salary slips.
      if (entry.docstatus === 0) await updateDoc("Payroll Entry", entry.name, { docstatus: 1 });
      else if (!entry.salary_slips_created) await runMethod(entry.name, "create_salary_slips");
    } else {
      await runMethod(entry.name, "submit_salary_slips");
    }
  }
  return payrollOverview(start.slice(0, 7));
}

export async function payslip(id: string) {
  const s = await getDoc<Slip & { earnings?: { salary_component: string; amount: number }[]; deductions?: { salary_component: string; amount: number }[]; payment_days: number; total_working_days: number; designation: string | null }>("Salary Slip", id);
  return {
    id: s.name, emp: s.employee, empName: s.employee_name, designation: s.designation || "", from: s.start_date, to: s.end_date,
    workingDays: s.total_working_days, paymentDays: s.payment_days,
    earnings: (s.earnings || []).map((e) => [e.salary_component, e.amount]), deductions: (s.deductions || []).map((d) => [d.salary_component, d.amount]),
    gross: s.gross_pay, totalDeductions: s.total_deduction, net: s.net_pay, status: s.docstatus === 1 ? "Submitted" : "Draft",
  };
}

/* ---------- NUI-49: one employee's pay history ---------- */
// Every published payslip (newest first), the employee's joining date and current designation, promotions and
// salary changes (each salary structure assignment is a revision; the change is shown against the one before).
export async function payHistory(employee: string) {
  type Emp = { name: string; employee_name: string; designation: string | null; department: string | null; date_of_joining: string | null; grade: string | null; company: string };
  type Promo = { name: string; promotion_date: string; promotion_details?: { property: string; current: string; new: string }[] };
  type Ssa = { name: string; from_date: string; base: number; salary_structure: string };
  const [emp, slips, promos, ssas] = await Promise.all([
    getDoc<Emp>("Employee", employee),
    getList<Slip>("Salary Slip", { fields: ["name", "employee", "employee_name", "gross_pay", "total_deduction", "net_pay", "docstatus", "start_date", "end_date"], filters: [["employee", "=", employee], ["docstatus", "=", 1]], orderBy: "start_date desc", limit: 120 }),
    getList<{ name: string }>("Employee Promotion", { fields: ["name"], filters: [["employee", "=", employee], ["docstatus", "=", 1]], orderBy: "promotion_date desc", limit: 20 }),
    getList<Ssa>("Salary Structure Assignment", { fields: ["name", "from_date", "base", "salary_structure"], filters: [["employee", "=", employee], ["docstatus", "=", 1]], orderBy: "from_date asc", limit: 50 }),
  ]);
  const promoDocs = await Promise.all(promos.map((p) => getDoc<Promo>("Employee Promotion", p.name)));
  const increments = ssas.map((a, i) => {
    const before = i > 0 ? Number(ssas[i - 1].base) || 0 : null, now = Number(a.base) || 0;
    return { from: a.from_date, base: now, structure: a.salary_structure, change: before === null ? null : now - before, pct: before ? Math.round(((now - before) / before) * 1000) / 10 : null };
  }).reverse();
  return {
    profile: { id: emp.name, name: emp.employee_name, designation: emp.designation || "", department: emp.department || "", joined: emp.date_of_joining || "", grade: emp.grade || "" },
    slips: slips.map((s) => ({ id: s.name, from: s.start_date, to: s.end_date, gross: s.gross_pay, deductions: s.total_deduction, net: s.net_pay })),
    promotions: promoDocs.map((p) => ({ date: p.promotion_date, changes: (p.promotion_details || []).map((d) => ({ what: d.property, from: d.current, to: d.new })) })),
    increments,
  };
}
