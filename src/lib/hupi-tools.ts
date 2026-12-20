// NUI-39: Hupi's tools. The model can ask for the signed-in employee's own data while answering; our code fetches it
// from the HR backend (Frappe HR) and hands it back. Every tool works on the employee linked to the signed-in
// account only: there is no parameter that names another person, so the model cannot ask for anyone else's data.
import "server-only";
import { getDoc, getList } from "@/lib/frappe";
import { balance, employeeForEmail, holidays } from "@/lib/leave";

type Me = { email: string };
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

/* The descriptions are what the model reads to decide which tool to call. */
export const TOOLS = [
  { name: "my_profile", description: "The employee's own job details: designation, department, grade, branch or location, reporting manager, date of joining, confirmation date, employment type. Use it when a policy rule depends on grade, location or length of service." },
  { name: "my_leave_balance", description: "The employee's own leave balance right now, by leave type: total allocated, used, pending approval and remaining." },
  { name: "my_leave_requests", description: "The employee's own recent leave applications with dates, days and status (pending, approved, rejected)." },
  { name: "my_payslips", description: "The employee's own latest payslips: pay period, gross pay, deductions, net pay." },
  { name: "my_attendance", description: "The employee's own attendance for the last 30 days (days present, absent, on leave, half day, work from home) and their attendance correction requests." },
  { name: "upcoming_holidays", description: "The next company holidays from the employee's holiday list." },
].map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: { type: "object", properties: {}, required: [] } } }));

export async function runTool(name: string, me: Me): Promise<unknown> {
  const emp = await employeeForEmail(me.email);
  if (!emp) return { error: "No employee record is linked to this account, so personal HR data is not available." };
  switch (name) {
    case "my_profile": {
      const e = await getDoc<Record<string, string | null>>("Employee", emp.name);
      let manager = "";
      if (e.reports_to) manager = (await getDoc<{ employee_name: string }>("Employee", e.reports_to).catch(() => ({ employee_name: "" }))).employee_name;
      return {
        name: e.employee_name, designation: e.designation, department: e.department, grade: e.grade || "not set",
        branch: e.branch || "not set", reporting_manager: manager || "not set", date_of_joining: e.date_of_joining,
        confirmation_date: e.final_confirmation_date || "not confirmed yet", employment_type: e.employment_type || "not set",
      };
    }
    case "my_leave_balance": {
      const b = await balance(emp.name);
      return Object.fromEntries(Object.entries(b).map(([type, v]) => [type, { total: v.total, used: v.used, pending_approval: v.pending, remaining: v.total - v.used }]));
    }
    case "my_leave_requests": {
      const rows = await getList<{ leave_type: string; from_date: string; to_date: string; total_leave_days: number; status: string; docstatus: number }>("Leave Application", {
        fields: ["leave_type", "from_date", "to_date", "total_leave_days", "status", "docstatus"],
        filters: [["employee", "=", emp.name], ["from_date", ">=", daysAgo(180)]], orderBy: "from_date desc", limit: 10,
      });
      return rows.map((r) => ({ type: r.leave_type, from: r.from_date, to: r.to_date, days: Number(r.total_leave_days), status: r.docstatus === 2 ? "Cancelled" : r.docstatus === 0 ? "Pending" : r.status }));
    }
    case "my_payslips": {
      const rows = await getList<{ start_date: string; end_date: string; gross_pay: number; total_deduction: number; net_pay: number }>("Salary Slip", {
        fields: ["start_date", "end_date", "gross_pay", "total_deduction", "net_pay"],
        filters: [["employee", "=", emp.name], ["docstatus", "=", 1]], orderBy: "start_date desc", limit: 3,
      });
      return rows.length ? rows.map((r) => ({ period: `${r.start_date} to ${r.end_date}`, gross_pay: r.gross_pay, deductions: r.total_deduction, net_pay: r.net_pay }))
        : { note: "No submitted payslips yet." };
    }
    case "my_attendance": {
      const [att, req] = await Promise.all([
        getList<{ status: string }>("Attendance", { fields: ["status"], filters: [["employee", "=", emp.name], ["attendance_date", ">=", daysAgo(30)], ["docstatus", "=", 1]], limit: 100 }),
        getList<{ from_date: string; to_date: string; reason: string; docstatus: number }>("Attendance Request", { fields: ["from_date", "to_date", "reason", "docstatus"], filters: [["employee", "=", emp.name], ["from_date", ">=", daysAgo(90)]], orderBy: "from_date desc", limit: 10 }),
      ]);
      const counts: Record<string, number> = {};
      att.forEach((a) => { counts[a.status] = (counts[a.status] || 0) + 1; });
      return { last_30_days: counts, correction_requests: req.map((r) => ({ from: r.from_date, to: r.to_date, reason: r.reason, status: r.docstatus === 1 ? "Approved" : r.docstatus === 2 ? "Cancelled" : "Pending" })) };
    }
    case "upcoming_holidays": {
      const h = await holidays(emp.holiday_list);
      return Object.entries(h).filter(([d]) => d >= today()).sort().slice(0, 6).map(([date, name]) => ({ date, name }));
    }
    default:
      return { error: `Unknown tool ${name}.` };
  }
}
