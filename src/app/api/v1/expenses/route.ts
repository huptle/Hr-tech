// NUI-9: claims, travel requests and advances for the new UI's Travel and expenses screens.
import { withTenant } from "@/lib/tenant";
import { apiAccess, sees, visibleEmployees } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { expensesData } from "@/lib/expenses";

export const dynamic = "force-dynamic";

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const [d, scope] = await Promise.all([expensesData(user.email), visibleEmployees(user)]); // NUI-47
    return NextResponse.json({ ...d, claims: d.claims.filter((c) => sees(scope, c.emp)), trips: d.trips.filter((t) => sees(scope, t.emp)), advances: d.advances.filter((a) => sees(scope, a.emp)) });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
