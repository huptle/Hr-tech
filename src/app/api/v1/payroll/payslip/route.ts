// NUI-7: one payslip with its earnings and deductions. The id goes in ?id= because salary slip ids contain "/".
import { withTenant } from "@/lib/tenant";
import { apiAccess, can, forbidden, myEmployee } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError, getDoc } from "@/lib/frappe";
import { payslip } from "@/lib/payroll";

export const dynamic = "force-dynamic";

async function getHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) return apiError("Payslip id is required.");
  try {
    // NUI-47: your own payslip, or anyone's with salary access
    if (!can(user, "salary")) {
      const [slip, me] = await Promise.all([getDoc<{ employee: string }>("Salary Slip", id), myEmployee(user.email)]);
      if (!me || slip.employee !== me.name) return forbidden("You can open only your own payslips.");
    }
    return NextResponse.json(await payslip(id));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll/payslip]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
