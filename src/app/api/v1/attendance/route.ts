// NUI-6: Time and attendance for the new UI: my punches and days, correction requests, weekly roster.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { attendanceData } from "@/lib/attendance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await attendanceData(user.email, req.nextUrl.searchParams.get("week") || undefined));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance]", err);
    return apiError("Something went wrong.", 500);
  }
}
