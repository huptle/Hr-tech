// NUI-6: approve (submit) or reject (remove the draft) an attendance correction request.
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayDecide } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError, getDoc } from "@/lib/frappe";
import { decideCorrection } from "@/lib/attendance";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("approve");
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const b = ((await req.json().catch(() => null)) ?? {}) as { status?: unknown };
  if (b.status !== "Approved" && b.status !== "Rejected") return apiError("Status must be Approved or Rejected.");
  try {
    const r = await getDoc<{ employee: string }>("Attendance Request", id); // NUI-47
    if (!(await mayDecide(user, r.employee))) return forbidden("You can't decide on this request.");
    await decideCorrection(id, b.status === "Approved", { name: user.name, email: user.email });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/requests/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
