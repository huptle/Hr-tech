// NUI-6: attendance correction request (Frappe "Attendance Request": work from home or on duty).
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayActFor } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { requestCorrection } from "@/lib/attendance";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = { employee: text(b.employee), from_date: text(b.from_date, 10), to_date: text(b.to_date, 10), reason: text(b.reason), explanation: text(b.explanation, 1000) };
  if (!input.employee) return apiError("Choose the employee.");
  if (!DATE.test(input.from_date) || !DATE.test(input.to_date)) return apiError("Choose the dates.");
  if (input.to_date < input.from_date) return apiError("The end date is before the start date.");
  if (input.reason !== "On Duty" && input.reason !== "Work From Home") return apiError("Reason must be On Duty or Work From Home.");
  try {
    if (!(await mayActFor(user, input.employee))) return forbidden("You can raise a correction only for yourself."); // NUI-47
    return NextResponse.json({ id: await requestCorrection(input) }, { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/requests]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
