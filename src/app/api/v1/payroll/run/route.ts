// NUI-7: one step of the monthly payroll run (create + get employees, calculate slips, submit slips). Admins only.
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { payrollAction } from "@/lib/payroll";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await apiAccess("payroll"); // NUI-47
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as { action?: unknown; month?: unknown };
  if (b.action !== "create" && b.action !== "calculate" && b.action !== "submit") return apiError("Unknown payroll step.");
  try {
    return NextResponse.json(await payrollAction(b.action, typeof b.month === "string" ? b.month : undefined));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll/run]", err);
    return apiError("Something went wrong.", 500);
  }
}
