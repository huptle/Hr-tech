// NUI-8: approve or reject a job posted by a placement partner (admin only).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiAdmin, apiError } from "@/lib/api-user";
import { decideRequisition } from "@/lib/talent";
import { refreshPortal, talentFail } from "../../../_shared";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAdmin();
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const decision = b.decision === "approved" || b.decision === "rejected" ? b.decision : null;
  if (!decision) return apiError("Choose approve or reject.");
  try {
    await decideRequisition(id, decision, user);
    refreshPortal(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return talentFail(err, "/jobs/decision");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
