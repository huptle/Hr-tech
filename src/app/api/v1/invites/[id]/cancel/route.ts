// NUI-15: cancel an invite so its link stops working.
import { withTenant } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-user";
import { cancel } from "@/lib/invites";
import { inviteInCompany } from "@/lib/invites"; // NUI-57
import { inviteFail } from "../../_shared";

export const dynamic = "force-dynamic";

async function postHandler(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  if (!(await inviteInCompany(id, admin.company))) return NextResponse.json({ error: "Invite not found." }, { status: 404 }); // NUI-57
  try {
    await cancel(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return inviteFail(err, "/cancel");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
