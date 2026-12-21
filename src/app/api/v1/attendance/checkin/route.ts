// NUI-6: clock in / clock out for the signed-in user's own employee record.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { myEmployee } from "@/lib/access";
import { workModeOf } from "@/lib/workmode";
import { FrappeError } from "@/lib/frappe";
import { checkin } from "@/lib/attendance";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as { log_type?: unknown };
  if (b.log_type !== "IN" && b.log_type !== "OUT") return apiError("log_type must be IN or OUT.");
  try {
    // NUI-51: clock-in is for Remote employees only; office attendance is recorded at the office
    const me = await myEmployee(user.email);
    if (me && (await workModeOf(me.company, me.name)) !== "Remote") return apiError("Clock-in in Huptle is for remote employees. Your attendance is recorded at the office. Ask HR if you work remotely.", 403);
    return NextResponse.json(await checkin(user.email, b.log_type), { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/checkin]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
