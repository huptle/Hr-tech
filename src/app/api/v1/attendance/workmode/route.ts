// NUI-51: HR sets an employee's work mode (On-site, Hybrid or Remote). Only Remote employees can clock in.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess } from "@/lib/access";
import { FrappeError, getDoc } from "@/lib/frappe";
import { MODES, type Mode, setWorkMode } from "@/lib/workmode";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit");
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as { employee?: unknown; mode?: unknown };
  const employee = typeof b.employee === "string" ? b.employee.trim().slice(0, 40) : "";
  if (!employee) return apiError("Choose the employee.");
  if (!(MODES as readonly string[]).includes(String(b.mode))) return apiError(`Work mode must be ${MODES.join(", ")}.`);
  try {
    const emp = await getDoc<{ name: string; company: string }>("Employee", employee);
    await setWorkMode(emp.company, emp.name, b.mode as Mode, user.name);
    return NextResponse.json({ ok: true, employee: emp.name, mode: b.mode });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/workmode]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
