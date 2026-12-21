// NUI-12: current salary per employee (latest salary structure assignment). Admins see everyone, others only themselves.
import { withTenant } from "@/lib/tenant";
import { apiAccess, can } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { compData } from "@/lib/insights";

export const dynamic = "force-dynamic";

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await compData(user.email, can(user, "salary")) /* NUI-47 */);
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/comp]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
