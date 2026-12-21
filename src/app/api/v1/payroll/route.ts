// NUI-7: Payroll for the new UI: this month's run, payslips and salary components.
import { apiAccess, can, myEmployee } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { payrollOverview } from "@/lib/payroll";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const data = await payrollOverview(req.nextUrl.searchParams.get("month") || undefined);
    if (can(user, "salary")) return NextResponse.json(data);
    // NUI-47: without salary access only your own payslip, and nothing about the run or other people
    const me = await myEmployee(user.email);
    return NextResponse.json({ ...data, entry: null, missingStructure: [], slips: data.slips.filter((s) => me && s.emp === me.name) });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll]", err);
    return apiError("Something went wrong.", 500);
  }
}
