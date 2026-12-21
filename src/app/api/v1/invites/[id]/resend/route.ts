// NUI-15: send a fresh link for an invite (the old link stops working).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-user";
import { resend } from "@/lib/invites";
import { inviteInCompany } from "@/lib/invites"; // NUI-57
import { inviteFail, originOf } from "../../_shared";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  if (!(await inviteInCompany(id, admin.company))) return NextResponse.json({ error: "Invite not found." }, { status: 404 }); // NUI-57
  try {
    return NextResponse.json(await resend(id, admin, originOf(req)));
  } catch (err) {
    return inviteFail(err, "/resend");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
