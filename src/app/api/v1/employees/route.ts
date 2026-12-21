// NUI-2: Core HR directory and "Add employee" for the new UI, backed by Frappe HR.
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError, insertDoc } from "@/lib/frappe";
import { listCompanies, listEmployees } from "@/lib/core-hr";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

function fail(err: unknown): NextResponse {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/employees]", err);
  return apiError("Something went wrong.", 500);
}

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await listEmployees(user.email));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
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
    status: "Active",
  };
  if (!doc.first_name) return apiError("First name is required.");
  if (!doc.gender) return apiError("Gender is required.");
  if (!DATE.test(String(doc.date_of_birth))) return apiError("Date of birth is required.");
  if (!DATE.test(String(doc.date_of_joining))) return apiError("Date of joining is required.");
  if (doc.company_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(doc.company_email))) return apiError("Work email is not valid.");
  // drop empty optional fields so Frappe does not try to link to ""
  for (const k of ["last_name", "designation", "department", "reports_to", "company_email"]) if (!doc[k]) delete doc[k];

  try {
    if (!doc.company) doc.company = process.env.HRMS_DEFAULT_COMPANY?.trim() || (await listCompanies())[0]?.name;
    if (!doc.company) return apiError("No company is set up in the HR backend yet.");
    const created = await insertDoc<{ name: string; employee_name: string }>("Employee", doc);
    return NextResponse.json({ id: created.name, name: created.employee_name }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
