// NUI-21: ready-made reports built from live Frappe HR data. Each report returns columns and rows for one period;
// the new UI shows them as a table and downloads them as CSV.
import "server-only";

import { getList } from "@/lib/frappe";

type Row = Record<string, string | number>;
type Report = { id: string; name: string; area: string; about: string; period: boolean; columns: [string, string][]; run: (from: string, to: string) => Promise<Row[]> };
const dept = (d: string | null) => (d || "").replace(/ - [^-]+$/, "");

const balances = async (from: string, to: string) => {
  const [alloc, taken] = await Promise.all([
    getList<{ employee: string; employee_name: string; leave_type: string; total_leaves_allocated: number; from_date: string; to_date: string }>("Leave Allocation", {
      fields: ["employee", "employee_name", "leave_type", "total_leaves_allocated", "from_date", "to_date"], filters: [["docstatus", "=", 1], ["from_date", "<=", to], ["to_date", ">=", from]] }),
    getList<{ employee: string; leave_type: string; total_leave_days: number; from_date: string }>("Leave Application", {
      fields: ["employee", "leave_type", "total_leave_days", "from_date"], filters: [["docstatus", "=", 1], ["status", "=", "Approved"], ["to_date", ">=", from], ["from_date", "<=", to]] }),
  ]);
  return alloc.map((a) => {
    const used = taken.filter((t) => t.employee === a.employee && t.leave_type === a.leave_type && t.from_date >= a.from_date && t.from_date <= a.to_date).reduce((s, t) => s + (t.total_leave_days || 0), 0);
    return { employee: a.employee, name: a.employee_name, leave_type: a.leave_type, allocated: a.total_leaves_allocated, taken: used, balance: Math.round((a.total_leaves_allocated - used) * 10) / 10, valid_till: a.to_date };
  }).sort((x, y) => String(x.name).localeCompare(String(y.name)));
};

export const REPORTS: Report[] = [
  { id: "headcount", name: "Headcount register", area: "Core HR", about: "Everyone working here today", period: false,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["department", "Department"], ["designation", "Designation"], ["branch", "Branch"], ["gender", "Gender"], ["joined", "Joined on"], ["manager", "Reports to"]],
    run: async () => {
      const e = await getList<{ name: string; employee_name: string; department: string | null; designation: string | null; branch: string | null; gender: string | null; date_of_joining: string; reports_to: string | null }>("Employee", {
        fields: ["name", "employee_name", "department", "designation", "branch", "gender", "date_of_joining", "reports_to"], filters: [["status", "=", "Active"]], orderBy: "employee_name asc" });
      const names = Object.fromEntries(e.map((x) => [x.name, x.employee_name]));
      return e.map((x) => ({ employee: x.name, name: x.employee_name, department: dept(x.department), designation: x.designation || "", branch: x.branch || "", gender: x.gender || "", joined: x.date_of_joining, manager: x.reports_to ? names[x.reports_to] || x.reports_to : "" }));
    } },
  { id: "movement", name: "Joiners and leavers", area: "Core HR", about: "Who joined and who left in the period", period: true,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["department", "Department"], ["movement", "Movement"], ["date", "Date"], ["reason", "Reason for leaving"]],
    run: async (from, to) => {
      const [j, l] = await Promise.all([
        getList<{ name: string; employee_name: string; department: string | null; date_of_joining: string }>("Employee", { fields: ["name", "employee_name", "department", "date_of_joining"], filters: [["date_of_joining", "between", [from, to]]] }),
        getList<{ name: string; employee_name: string; department: string | null; relieving_date: string; reason_for_leaving: string | null }>("Employee", { fields: ["name", "employee_name", "department", "relieving_date", "reason_for_leaving"], filters: [["relieving_date", "between", [from, to]]] }),
      ]);
      return [...j.map((x) => ({ employee: x.name, name: x.employee_name, department: dept(x.department), movement: "Joined", date: x.date_of_joining, reason: "" })),
        ...l.map((x) => ({ employee: x.name, name: x.employee_name, department: dept(x.department), movement: "Left", date: x.relieving_date, reason: x.reason_for_leaving || "" }))]
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    } },
  { id: "leave-balance", name: "Leave balance", area: "Leave", about: "Allocated, taken and left, per leave type", period: true,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["leave_type", "Leave type"], ["allocated", "Allocated"], ["taken", "Taken"], ["balance", "Balance"], ["valid_till", "Valid till"]],
    run: balances },
  { id: "leave-taken", name: "Leave taken", area: "Leave", about: "Every leave application in the period", period: true,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["leave_type", "Leave type"], ["from", "From"], ["to", "To"], ["days", "Days"], ["status", "Status"]],
    run: async (from, to) => (await getList<{ employee: string; employee_name: string; leave_type: string; from_date: string; to_date: string; total_leave_days: number; status: string }>("Leave Application", {
      fields: ["employee", "employee_name", "leave_type", "from_date", "to_date", "total_leave_days", "status"], filters: [["docstatus", "!=", 2], ["to_date", ">=", from], ["from_date", "<=", to]], orderBy: "from_date asc" }))
      .map((x) => ({ employee: x.employee, name: x.employee_name, leave_type: x.leave_type, from: x.from_date, to: x.to_date, days: x.total_leave_days, status: x.status })) },
  { id: "attendance", name: "Attendance summary", area: "Time", about: "Days present, absent, on leave and working from home", period: true,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["present", "Present"], ["wfh", "Work from home"], ["half", "Half day"], ["leave", "On leave"], ["absent", "Absent"], ["late", "Late entries"]],
    run: async (from, to) => {
      const rows = await getList<{ employee: string; employee_name: string; status: string; late_entry: number }>("Attendance", { fields: ["employee", "employee_name", "status", "late_entry"], filters: [["docstatus", "=", 1], ["attendance_date", "between", [from, to]]] });
      const by: Record<string, Row> = {};
      for (const r of rows) {
        const o = (by[r.employee] ||= { employee: r.employee, name: r.employee_name, present: 0, wfh: 0, half: 0, leave: 0, absent: 0, late: 0 });
        const k = r.status === "Present" ? "present" : r.status === "Work From Home" ? "wfh" : r.status === "Half Day" ? "half" : r.status === "On Leave" ? "leave" : "absent";
        o[k] = Number(o[k]) + 1;
        if (r.late_entry) o.late = Number(o.late) + 1;
      }
      return Object.values(by).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    } },
  { id: "payroll", name: "Payroll register", area: "Payroll", about: "Gross, deductions and net pay from salary slips", period: true,
    columns: [["employee", "Employee ID"], ["name", "Name"], ["period", "Pay period"], ["gross", "Gross pay"], ["deductions", "Deductions"], ["net", "Net pay"], ["status", "Status"]],
    run: async (from, to) => (await getList<{ employee: string; employee_name: string; start_date: string; end_date: string; gross_pay: number; total_deduction: number; net_pay: number; status: string }>("Salary Slip", {
      fields: ["employee", "employee_name", "start_date", "end_date", "gross_pay", "total_deduction", "net_pay", "status"], filters: [["docstatus", "!=", 2], ["start_date", "<=", to], ["end_date", ">=", from]], orderBy: "start_date asc, employee_name asc" }))
      .map((x) => ({ employee: x.employee, name: x.employee_name, period: `${x.start_date} to ${x.end_date}`, gross: x.gross_pay, deductions: x.total_deduction, net: x.net_pay, status: x.status })) },
  { id: "expenses", name: "Expense claims", area: "Expenses", about: "Claims raised in the period and what was approved", period: true,
    columns: [["id", "Claim"], ["employee", "Employee ID"], ["name", "Name"], ["date", "Date"], ["claimed", "Claimed"], ["approved", "Approved amount"], ["approval", "Approval"], ["status", "Status"]],
    run: async (from, to) => (await getList<{ name: string; employee: string; employee_name: string; posting_date: string; total_claimed_amount: number; total_sanctioned_amount: number; approval_status: string; status: string }>("Expense Claim", {
      fields: ["name", "employee", "employee_name", "posting_date", "total_claimed_amount", "total_sanctioned_amount", "approval_status", "status"], filters: [["docstatus", "!=", 2], ["posting_date", "between", [from, to]]], orderBy: "posting_date asc" }))
      .map((x) => ({ id: x.name, employee: x.employee, name: x.employee_name, date: x.posting_date, claimed: x.total_claimed_amount, approved: x.total_sanctioned_amount, approval: x.approval_status, status: x.status })) },
];

export const catalogue = () => REPORTS.map(({ id, name, area, about, period, columns }) => ({ id, name, area, about, period, columns }));

export async function runReport(id: string, from: string, to: string) {
  const r = REPORTS.find((x) => x.id === id);
  if (!r) return null;
  return { id: r.id, name: r.name, from, to, columns: r.columns, rows: await r.run(from, to) };
}
