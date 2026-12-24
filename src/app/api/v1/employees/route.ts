// NUI-2: Core HR directory and "Add employee" for the new UI, backed by Frappe HR.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { defaultCompany, listEmployees } from "@/lib/core-hr";

export const dynamic = "force-dynamic";

/** NUI-58: a new joiner gets the company's standard leave policy for the current leave period (the HR backend works
 *  out pro-rata days from the joining date). Best effort: if there is no policy or period yet, HR assigns it later. */
async function giveLeavePolicy(employee: string, company: string, joined: string): Promise<string> {
  try {
    const policy = (await getList<{ name: string; title: string }>("Leave Policy", { fields: ["name", "title"], filters: [["docstatus", "=", 1], ["title", "like", `%${company}%Standard Leave Policy%`]], orderBy: "creation desc", limit: 1 }))[0];
    const period = (await getList<{ name: string; from_date: string; to_date: string }>("Leave Period", { fields: ["name", "from_date", "to_date"], filters: [["company", "=", company], ["is_active", "=", 1], ["to_date", ">=", joined]], orderBy: "from_date asc", limit: 1 }))[0];
    if (!policy || !period) return "No standard leave policy or leave period for this company yet; assign leave in the HR backend.";
    const a = await insertDoc<{ name: string }>("Leave Policy Assignment", { employee, company, leave_policy: policy.name, assignment_based_on: "Leave Period", leave_period: period.name, effective_from: period.from_date > joined ? period.from_date : joined, effective_to: period.to_date, carry_forward: 0 });
    await updateDoc("Leave Policy Assignment", a.name, { docstatus: 1 });
    return `Leave assigned from ${policy.title}.`;
  } catch (err) {
    console.error("[api/v1/employees] leave policy", err);
    return "The employee was added, but leave could not be assigned automatically; assign it in the HR backend.";
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

/** NUI-59: a work location is a Branch in the HR backend; add it the first time a company uses it. */
async function ensureBranch(name: string) {
  if (!name) return;
  const found = await getList<{ name: string }>("Branch", { fields: ["name"], filters: [["name", "=", name]], limit: 1 });
  if (!found.length) await insertDoc("Branch", { branch: name });
}
const text = (v: unknown, max = 140): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

function fail(err: unknown): NextResponse {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/employees]", err);
  return apiError("Something went wrong.", 500);
}

async function getHandler() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await listEmployees(user.email));
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;

  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const doc: Record<string, unknown> = {
    first_name: text(b.first_name),
    last_name: text(b.last_name),
    gender: text(b.gender),
    date_of_birth: text(b.date_of_birth, 10),
    date_of_joining: text(b.date_of_joining, 10),
    designation: text(b.designation),
    department: text(b.department),
    reports_to: text(b.reports_to),
    company: text(b.company),
    company_email: text(b.company_email),
    personal_email: text(b.personal_email), // NUI-59
    cell_number: text(b.cell_number, 20),
    branch: text(b.branch),
    status: "Active",
  };
  if (!doc.first_name) return apiError("First name is required.");
  if (!doc.gender) return apiError("Gender is required.");
  if (!DATE.test(String(doc.date_of_birth))) return apiError("Date of birth is required.");
  if (!DATE.test(String(doc.date_of_joining))) return apiError("Date of joining is required.");
  // NUI-59: a work email is required (it links the employee to their Huptle sign-in)
  if (!doc.company_email) return apiError("Work email is required.");
  if (!EMAIL.test(String(doc.company_email))) return apiError("Work email is not valid.");
  if (doc.personal_email && !EMAIL.test(String(doc.personal_email))) return apiError("Personal email is not valid.");
  if (doc.cell_number && !PHONE.test(String(doc.cell_number))) return apiError("Mobile number is not valid.");
  // drop empty optional fields so Frappe does not try to link to ""
  for (const k of ["last_name", "designation", "department", "reports_to", "company_email", "personal_email", "cell_number", "branch"]) if (!doc[k]) delete doc[k];

  try {
    if (!doc.company) doc.company = await defaultCompany() /* NUI-57 */;
    if (!doc.company) return apiError("No company is set up in the HR backend yet.");
    const taken = await getList<{ name: string }>("Employee", { fields: ["name"], filters: [["company_email", "=", String(doc.company_email)]], limit: 1 });
    if (taken.length) return apiError(`${taken[0].name} already uses this work email.`, 409);
    await ensureBranch(String(doc.branch || "")); // NUI-59
    const created = await insertDoc<{ name: string; employee_name: string }>("Employee", doc);
    const leave = await giveLeavePolicy(created.name, String(doc.company), String(doc.date_of_joining)); // NUI-58
    return NextResponse.json({ id: created.name, name: created.employee_name, leave }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

/** NUI-59: HR updates an employee's work location and contact details. */
async function patchHandler(req: NextRequest) {
  const user = await apiAccess("edit");
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const id = text(b.id, 40);
  if (!id) return apiError("Choose the employee.");
  const doc = { branch: text(b.branch), personal_email: text(b.personal_email), cell_number: text(b.cell_number, 20) };
  if (doc.personal_email && !EMAIL.test(doc.personal_email)) return apiError("Personal email is not valid.");
  if (doc.cell_number && !PHONE.test(doc.cell_number)) return apiError("Mobile number is not valid.");
  try {
    await ensureBranch(doc.branch);
    await updateDoc("Employee", id, doc);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
export const PATCH = withTenant(patchHandler);
