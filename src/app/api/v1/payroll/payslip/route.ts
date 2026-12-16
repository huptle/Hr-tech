// NUI-7: one payslip with its earnings and deductions. The id goes in ?id= because salary slip ids contain "/".
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { payslip } from "@/lib/payroll";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) return apiError("Payslip id is required.");
  try {
    return NextResponse.json(await payslip(id));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll/payslip]", err);
    return apiError("Something went wrong.", 500);
  }
}
