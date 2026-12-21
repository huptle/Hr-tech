// NUI-4: approve or reject a leave request from the new UI.
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayDecide } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError, getDoc } from "@/lib/frappe";
import { decideLeave } from "@/lib/leave";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("approve");
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const b = ((await req.json().catch(() => null)) ?? {}) as { status?: unknown };
  const status = b.status === "Approved" || b.status === "Rejected" ? b.status : null;
  if (!status) return apiError("Status must be Approved or Rejected.");
  try {
    // NUI-47: never your own request; managers only for their team
    const la = await getDoc<{ employee: string }>("Leave Application", id);
    if (!(await mayDecide(user, la.employee))) return forbidden("You can't decide on this request.");
    return NextResponse.json({ leave: await decideLeave(id, status, { name: user.name, email: user.email }) });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/leave/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
