// NUI-12: current salary per employee (latest salary structure assignment). Admins see everyone, others only themselves.
import { withTenant } from "@/lib/tenant";
import { apiAccess, can } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { assignSalary, compData } from "@/lib/insights";

export const dynamic = "force-dynamic";

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await compData(user.email, can(user, "salary")) /* NUI-47 */);
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/comp]", err);
    return apiError("Something went wrong.", 500);
  }
}

/** NUI-59: assign or revise an employee's salary (people with salary access: HR and Admin). */
async function postHandler(req: NextRequest) {
  const user = await apiAccess("salary");
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const input = { employee: text(b.employee, 40), structure: text(b.structure), base: Number(b.base), from: text(b.from, 10) };
  if (!input.employee || !input.structure) return apiError("Choose the employee and the salary structure.");
  if (!Number.isFinite(input.base) || input.base <= 0 || input.base > 1e8) return apiError("Enter the monthly base salary.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from)) return apiError("Choose the date the salary starts.");
  try {
    return NextResponse.json({ id: await assignSalary({ ...input, base: Math.round(input.base * 100) / 100 }) }, { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/comp] assign", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
