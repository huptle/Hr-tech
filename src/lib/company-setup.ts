// NUI-58: set up a new customer company in one step (platform team only).
// Creates, in the HR backend: the company (with its chart of accounts), a holiday list for the leave year (weekly
// offs and the three national holidays; HR adds festivals), standard departments, the leave period, a standard
// leave policy (casual, sick, privilege), and a salary structure copied from a template with each component's
// accounts for the new company. Then it invites the company's first admin. Each step reports done, already there or
// failed, so the setup can be run again after a fix without making duplicates.
import "server-only";

import { prisma } from "@/lib/prisma";
import { getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { runAsCompany, runAsSetup } from "@/lib/tenant";
import { invite } from "@/lib/invites";
import type { CurrentUser } from "@/lib/auth";

export type SetupInput = {
  company: string; abbr: string; adminName: string; adminEmail: string;
  yearFrom: string; // first day of the leave year, YYYY-MM-DD (1 Jan or 1 Apr)
  weeklyOff: ("Saturday" | "Sunday")[];
  leave: { casual: number; sick: number; privilege: number };
  departments: string[];
  salaryTemplate: string; // an existing salary structure to copy
};
export type Step = { step: string; status: "done" | "already there" | "failed" | "skipped"; note?: string };

/** The platform team: emails in PLATFORM_ADMIN_EMAILS, or else the first admin account ever made. */
export async function isPlatformAdmin(u: Pick<CurrentUser, "id" | "email" | "isAdmin">): Promise<boolean> {
  const list = (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (list.length) return list.includes(u.email.toLowerCase());
  if (!u.isAdmin) return false;
  const first = await prisma.hrUser.findFirst({ where: { isAdmin: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return first?.id === u.id;
}

export const DEFAULT_DEPARTMENTS = ["Human Resources", "Finance", "Sales", "Operations", "Engineering"];
const NATIONAL: [string, string][] = [["01-26", "Republic Day"], ["08-15", "Independence Day"], ["10-02", "Gandhi Jayanti"]];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

async function exists(doctype: string, filters: unknown[]): Promise<string | null> {
  return (await getList<{ name: string }>(doctype, { fields: ["name"], filters, limit: 1 }))[0]?.name ?? null;
}

export async function listCustomerCompanies() {
  return runAsCompany(null, async () => {
    const cos = await getList<{ name: string; abbr: string; creation: string }>("Company", { fields: ["name", "abbr", "creation"], orderBy: "creation asc", limit: 0 });
    const users = await prisma.hrUser.groupBy({ by: ["company"], _count: { _all: true } });
    const emps = await getList<{ company: string }>("Employee", { fields: ["company"], filters: [["status", "=", "Active"]], limit: 0 });
    return cos.map((c) => ({ name: c.name, abbr: c.abbr, since: c.creation.slice(0, 10), accounts: users.find((u) => u.company === c.name)?._count._all || 0, employees: emps.filter((e) => e.company === c.name).length }));
  });
}

export async function setupCompany(input: SetupInput, by: CurrentUser, origin: string): Promise<{ steps: Step[]; inviteLink?: string; emailed?: boolean }> {
  return runAsSetup(async () => {
    const steps: Step[] = [];
    const run = async (step: string, fn: () => Promise<Step["status"] | [Step["status"], string]>) => {
      try { const r = await fn(); steps.push(Array.isArray(r) ? { step, status: r[0], note: r[1] } : { step, status: r }); }
      catch (e) { steps.push({ step, status: "failed", note: e instanceof Error ? e.message : String(e) }); }
    };
    const { company, abbr } = input;
    const yearTo = addDays(`${Number(input.yearFrom.slice(0, 4)) + 1}${input.yearFrom.slice(4)}`, -1); // the day before the same date next year

    // 1. company and its chart of accounts
    let companyOk = false;
    await run("Company and chart of accounts", async () => {
      if (await exists("Company", [["name", "=", company]])) { companyOk = true; return "already there"; }
      await insertDoc("Company", { company_name: company, abbr, default_currency: "INR", country: "India", create_chart_of_accounts_based_on: "Standard Template", chart_of_accounts: "Standard" }, 120_000);
      companyOk = true;
      return "done";
    });
    if (!companyOk) return { steps };

    // 2. holiday list: weekly offs and national holidays for the leave year
    const listName = `${company} ${input.yearFrom.slice(0, 4)}`;
    await run("Holiday list", async () => {
      let status: Step["status"] = "already there";
      if (!(await exists("Holiday List", [["name", "=", listName]]))) {
        const holidays: { holiday_date: string; description: string; weekly_off: number }[] = [];
        const offs: number[] = input.weeklyOff.map((d) => (d === "Sunday" ? 0 : 6));
        for (let d = input.yearFrom; d <= yearTo; d = addDays(d, 1)) {
          const nat = NATIONAL.find(([md]) => d.slice(5) === md);
          if (nat) holidays.push({ holiday_date: d, description: nat[1], weekly_off: 0 });
          else if (offs.includes(new Date(d + "T00:00:00Z").getUTCDay())) holidays.push({ holiday_date: d, description: new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }), weekly_off: 1 });
        }
        await insertDoc("Holiday List", { holiday_list_name: listName, from_date: input.yearFrom, to_date: yearTo, holidays });
        status = "done";
      }
      await updateDoc("Company", company, { default_holiday_list: listName });
      return [status, "National holidays and weekly offs only: HR adds festival and state holidays"];
    });

    // 3. departments
    await run("Departments", async () => {
      let made = 0;
      for (const d of input.departments) {
        if (await exists("Department", [["department_name", "=", d], ["company", "=", company]])) continue;
        await insertDoc("Department", { department_name: d, company, parent_department: "All Departments" });
        made++;
      }
      return made ? ["done", `${made} added`] : "already there";
    });

    // 4. leave period
    await run("Leave period", async () => {
      if (await exists("Leave Period", [["company", "=", company], ["from_date", "=", input.yearFrom]])) return "already there";
      await insertDoc("Leave Period", { from_date: input.yearFrom, to_date: yearTo, company, is_active: 1 });
      return "done";
    });

    // 5. leave policy (assigned to each employee when HR adds them)
    await run("Leave policy", async () => {
      const title = `${company} Standard Leave Policy`;
      if (await exists("Leave Policy", [["title", "=", title], ["docstatus", "=", 1]])) return "already there";
      const types = new Set((await getList<{ name: string }>("Leave Type", { fields: ["name"], limit: 0 })).map((t) => t.name));
      const details = ([["Casual Leave", input.leave.casual], ["Sick Leave", input.leave.sick], ["Privilege Leave", input.leave.privilege]] as [string, number][])
        .filter(([t, n]) => types.has(t) && n > 0).map(([leave_type, annual_allocation]) => ({ leave_type, annual_allocation }));
      if (!details.length) return ["skipped", "No matching leave types in the HR backend"];
      const p = await insertDoc<{ name: string }>("Leave Policy", { title, leave_policy_details: details });
      await updateDoc("Leave Policy", p.name, { docstatus: 1 });
      return ["done", details.map((d) => `${d.leave_type} ${d.annual_allocation}`).join(", ")];
    });

    // 6. salary structure copied from the template, with component accounts for this company
    await run("Salary structure", async () => {
      const name = `${company} Standard`;
      if (await exists("Salary Structure", [["name", "=", name]])) return "already there";
      type Row = Record<string, unknown> & { salary_component: string };
      const t = await getDoc<{ payroll_frequency: string; earnings?: Row[]; deductions?: Row[] }>("Salary Structure", input.salaryTemplate);
      const keep = ["salary_component", "abbr", "amount", "formula", "amount_based_on_formula", "condition", "depends_on_payment_days", "statistical_component", "do_not_include_in_total", "is_tax_applicable"];
      const copy = (rows: Row[] = []) => rows.map((r) => Object.fromEntries(keep.filter((k) => k in r).map((k) => [k, r[k]])));
      // each component needs an account for this company: salary expense for earnings, payroll payable for deductions
      const salaryAcc = `Salary - ${abbr}`, payable = `Payroll Payable - ${abbr}`;
      for (const [rows, account] of [[t.earnings || [], salaryAcc], [t.deductions || [], payable]] as [Row[], string][]) {
        for (const r of rows) {
          const c = await getDoc<{ accounts?: { company: string; account: string }[] }>("Salary Component", r.salary_component);
          if ((c.accounts || []).some((a) => a.company === company)) continue;
          await updateDoc("Salary Component", r.salary_component, { accounts: [...(c.accounts || []), { company, account }] });
        }
      }
      if (await exists("Account", [["name", "=", payable]])) {
        await updateDoc("Account", payable, { account_type: "Payable" }).catch(() => null);
        await updateDoc("Company", company, { default_payroll_payable_account: payable }).catch(() => null);
      }
      await insertDoc("Salary Structure", { name, __newname: name, company, payroll_frequency: t.payroll_frequency || "Monthly", currency: "INR", is_active: "Yes", earnings: copy(t.earnings), deductions: copy(t.deductions) });
      await updateDoc("Salary Structure", name, { docstatus: 1 });
      return ["done", `Copied from ${input.salaryTemplate}. Accounts: earnings to ${salaryAcc}, deductions to ${payable} (accountant to review)`];
    });

    // 7. first admin
    let inviteLink: string | undefined, emailed: boolean | undefined;
    await run("First admin invited", async () => {
      if (await prisma.hrUser.findUnique({ where: { email: input.adminEmail } })) return ["skipped", "This email already has an account"];
      const r = await invite({ email: input.adminEmail, name: input.adminName, access: "Admin", company }, by, origin);
      inviteLink = r.link; emailed = r.emailed;
      return ["done", r.emailed ? "Invite emailed" : "Share the invite link"];
    });
    return { steps, inviteLink, emailed };
  });
}

export function checkSetupInput(b: Record<string, unknown>): SetupInput | string {
  const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const company = text(b.company, 120), abbr = text(b.abbr, 10).toUpperCase(), adminEmail = text(b.adminEmail, 160).toLowerCase();
  if (company.length < 2) return "Enter the company name.";
  if (!/^[A-Z0-9]{2,10}$/.test(abbr)) return "Short code: 2 to 10 letters or digits.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) return "Enter the first admin's email.";
  const yearFrom = text(b.yearFrom, 10);
  if (!/^\d{4}-(01|04)-01$/.test(yearFrom)) return "The leave year starts on 1 January or 1 April.";
  const n = (v: unknown, d: number) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= 60 ? Math.round(x * 2) / 2 : d; };
  const leave = (b.leave || {}) as Record<string, unknown>;
  const offs = Array.isArray(b.weeklyOff) ? (b.weeklyOff as unknown[]).filter((d): d is "Saturday" | "Sunday" => d === "Saturday" || d === "Sunday") : ["Saturday", "Sunday"] as ("Saturday" | "Sunday")[];
  const depts = Array.isArray(b.departments) ? (b.departments as unknown[]).map((d) => text(d, 60)).filter(Boolean).slice(0, 30) : DEFAULT_DEPARTMENTS;
  return {
    company, abbr, adminEmail, adminName: text(b.adminName, 120), yearFrom, weeklyOff: offs,
    leave: { casual: n(leave.casual, 8), sick: n(leave.sick, 8), privilege: n(leave.privilege, 18) },
    departments: depts.length ? depts : DEFAULT_DEPARTMENTS,
    salaryTemplate: text(b.salaryTemplate, 140) || process.env.SETUP_SALARY_TEMPLATE?.trim() || "Huptle Standard",
  };
}
