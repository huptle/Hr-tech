// NUI-6: clock in / clock out for the signed-in user's own employee record.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { checkin } from "@/lib/attendance";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as { log_type?: unknown };
  if (b.log_type !== "IN" && b.log_type !== "OUT") return apiError("log_type must be IN or OUT.");
  try {
    return NextResponse.json(await checkin(user.email, b.log_type), { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/checkin]", err);
    return apiError("Something went wrong.", 500);
  }
}
