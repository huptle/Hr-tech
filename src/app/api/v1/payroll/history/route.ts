// NUI-49: pay history for one employee: payslips (all months), joining date, designation, promotions, salary changes.
// Your own always; anyone's with salary access (HR, Admin). ?employee= defaults to you.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, can, forbidden, myEmployee } from "@/lib/access";
import { FrappeError } from "@/lib/frappe";
import { payHistory } from "@/lib/payroll";

export const dynamic = "force-dynamic";

async function getHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const me = await myEmployee(user.email);
    const asked = req.nextUrl.searchParams.get("employee")?.trim() || me?.name || "";
    if (!asked) return apiError("Your sign-in email is not on an employee record, so there is no pay history.", 404);
    if (asked !== me?.name && !can(user, "salary")) return forbidden("You can see only your own pay history.");
    return NextResponse.json(await payHistory(asked));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll/history]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
