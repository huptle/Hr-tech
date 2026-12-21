// NUI-6: Time and attendance for the new UI: my punches and days, correction requests, weekly roster.
import { withTenant } from "@/lib/tenant";
import { apiAccess, myEmployee, sees, visibleEmployees } from "@/lib/access"; // NUI-47
import { DEFAULT_MODE, workModes } from "@/lib/workmode";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { attendanceData } from "@/lib/attendance";

export const dynamic = "force-dynamic";

async function getHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const [data, scope] = await Promise.all([attendanceData(user.email, req.nextUrl.searchParams.get("week") || undefined), visibleEmployees(user)]);
    // NUI-47: correction requests and the roster only for the people this user may see
    // NUI-51: work modes (clock-in is for Remote employees); your own, and everyone's for people who can see them
    const me = await myEmployee(user.email);
    const modes = me ? await workModes(me.company) : {};
    const visibleModes = Object.fromEntries(Object.entries(modes).filter(([e]) => sees(scope, e)));
    return NextResponse.json({ ...data, workMode: me ? modes[me.name] || DEFAULT_MODE : null, workModes: visibleModes, requests: data.requests.filter((r) => sees(scope, r.emp)), roster: { ...data.roster, assignments: data.roster.assignments.filter((a) => sees(scope, a.emp)) } });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
