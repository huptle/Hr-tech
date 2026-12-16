// NUI-4: Leave for the new UI: list (requests, balances, holidays, types) and apply.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { applyLeave, listLeave } from "@/lib/leave";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function fail(err: unknown): NextResponse {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/leave]", err);
  return apiError("Something went wrong.", 500);
}

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await listLeave(user.email));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = {
    employee: text(b.employee),
    leave_type: text(b.leave_type),
    from_date: text(b.from_date, 10),
    to_date: text(b.to_date, 10),
    reason: text(b.reason, 1000),
    half_day: b.half_day === true || b.half_day === "on",
  };
  if (!input.employee) return apiError("Choose the employee.");
  if (!input.leave_type) return apiError("Choose the leave type.");
  if (!DATE.test(input.from_date) || !DATE.test(input.to_date)) return apiError("Choose the dates.");
  if (input.to_date < input.from_date) return apiError("The end date is before the start date.");
  if (input.half_day && input.from_date !== input.to_date) return apiError("A half day must start and end on the same date.");
  try {
    return NextResponse.json({ leave: await applyLeave(input) }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}
