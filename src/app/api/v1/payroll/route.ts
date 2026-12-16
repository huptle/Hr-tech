// NUI-7: Payroll for the new UI: this month's run, payslips and salary components.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { payrollOverview } from "@/lib/payroll";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await payrollOverview(req.nextUrl.searchParams.get("month") || undefined));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll]", err);
    return apiError("Something went wrong.", 500);
  }
}
