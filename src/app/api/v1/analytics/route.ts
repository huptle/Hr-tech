// NUI-12: people analytics (headcount, hires and exits) from the employee records.
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { analyticsData } from "@/lib/insights";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiAccess("view"); // NUI-47
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await analyticsData());
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/analytics]", err);
    return apiError("Something went wrong.", 500);
  }
}
