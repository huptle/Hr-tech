// NUI-15: send a fresh link for an invite (the old link stops working).
import { NextRequest, NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-user";
import { resend } from "@/lib/invites";
import { inviteFail, originOf } from "../../_shared";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  try {
    return NextResponse.json(await resend(id, admin, originOf(req)));
  } catch (err) {
    return inviteFail(err, "/resend");
  }
}
