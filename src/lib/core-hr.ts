// NUI-2: Core HR data from Frappe HR, shaped for the new UI.
import "server-only";

import { getList } from "@/lib/frappe";
import { tenant } from "@/lib/tenant";

type FrappeEmployee = {
  name: string;
  employee_name: string;
  designation: string | null;
  department: string | null;
  reports_to: string | null;
  branch: string | null;
  company: string | null;
  status: string;
  user_id: string | null;
  company_email: string | null;
  personal_email: string | null;
  cell_number: string | null;
  date_of_joining: string | null;
};

/** The shape the new UI's people list already uses: {id, name, role, dept, mgr, loc, pay}. */
export type UiPerson = {
  id: string;
  name: string;
  role: string;
  dept: string;
  mgr: string | null;
  loc: string;
  company: string;
  email: string;
  joined: string;
  personal: string;
  phone: string;
  pay: number; // salary is not connected yet; 0 means "not available"
};

export type Company = { name: string; abbr: string };

/** NUI-57: the company to work in: the signed-in person's own; outside a signed-in request the configured default. */
export async function defaultCompany(): Promise<string | undefined> {
  const t = tenant();
  if (t) return t.company || undefined;
  return process.env.HRMS_DEFAULT_COMPANY?.trim() || (await listCompanies())[0]?.name;
}

export async function listCompanies(): Promise<Company[]> {
  return getList<Company>("Company", { fields: ["name", "abbr"], orderBy: "name asc" });
}

/** "Engineering - HC" -> "Engineering" (Frappe adds the company abbreviation). */
export function stripAbbr(value: string | null, companies: Company[]): string {
  if (!value) return "";
  for (const c of companies) {
    const suffix = ` - ${c.abbr}`;
    if (c.abbr && value.endsWith(suffix)) return value.slice(0, -suffix.length);
  }
  return value;
}

export async function listEmployees(signedInEmail: string): Promise<{ people: UiPerson[]; meId: string | null }> {
  const [rows, companies] = await Promise.all([
    getList<FrappeEmployee>("Employee", {
      fields: ["name", "employee_name", "designation", "department", "reports_to", "branch", "company", "status", "user_id", "company_email", "personal_email", "cell_number", "date_of_joining"],
      filters: [["status", "=", "Active"]],
      orderBy: "employee_name asc",
    }),
    listCompanies(),
  ]);
  const active = new Set(rows.map((r) => r.name));
  const email = signedInEmail.toLowerCase();
  let meId: string | null = null;

  const people = rows.map((r) => {
    const mail = r.company_email || r.personal_email || "";
    if (!meId && [r.user_id, r.company_email, r.personal_email].some((v) => v && v.toLowerCase() === email)) meId = r.name;
    return {
      id: r.name,
      name: r.employee_name || r.name,
      role: r.designation || "",
      dept: stripAbbr(r.department, companies) || "No department",
      // a manager who is no longer active would break the org chart, so treat as top level
      mgr: r.reports_to && active.has(r.reports_to) ? r.reports_to : null,
      loc: r.branch || "", // NUI-59: the work location (branch); empty when not set, not the company name
      company: r.company || "",
      email: mail,
      joined: r.date_of_joining || "",
      personal: r.personal_email || "", // NUI-59
      phone: r.cell_number || "",
      pay: 0,
    };
  });
  return { people, meId };
}
