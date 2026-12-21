// NUI-9: approve or reject an expense claim (not your own).
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayDecide } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError, getDoc } from "@/lib/frappe";
import { decideClaim } from "@/lib/expenses";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("approve");
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (b.status !== "Approved" && b.status !== "Rejected") return apiError("Choose approve or reject.");
  try {
    const doc = await getDoc<{ employee: string }>("Expense Claim", id); // NUI-47
    if (!(await mayDecide(user, doc.employee))) return forbidden("You can't decide on this request.");
    await decideClaim(id, b.status === "Approved", user);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses/claims/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
