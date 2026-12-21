// NUI-6: assign a shift to an employee (Frappe "Shift Assignment", submitted).
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { assignShift } from "@/lib/attendance";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = { employee: text(b.employee), shift_type: text(b.shift_type), start_date: text(b.start_date, 10), end_date: text(b.end_date, 10) };
  if (!input.employee || !input.shift_type) return apiError("Choose the employee and the shift.");
  if (!DATE.test(input.start_date) || (input.end_date && !DATE.test(input.end_date))) return apiError("Choose the dates.");
  if (input.end_date && input.end_date < input.start_date) return apiError("The end date is before the start date.");
  try {
    return NextResponse.json({ id: await assignShift(input) }, { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/shifts]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
