// NUI-15: cancel an invite so its link stops working.
import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-user";
import { cancel } from "@/lib/invites";
import { inviteFail } from "../../_shared";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  try {
    await cancel(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return inviteFail(err, "/cancel");
  }
}
