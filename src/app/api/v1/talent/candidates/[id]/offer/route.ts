// NUI-8: record an offer (annual salary and joining date) and move the candidate to the offer stage.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { scopeFromUser } from "@/lib/hr-scope";
import { prepareOffer } from "@/lib/talent";
import { refreshPortal, talentFail, text } from "../../../_shared";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const ctc = Number(b.ctc);
  const join = text(b.join, 10);
  if (!Number.isFinite(ctc) || ctc <= 0 || ctc > 1e9) return apiError("Enter the annual salary.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(join)) return apiError("Choose the joining date.");
  try {
    await prepareOffer(id, { ctc: Math.round(ctc), join }, scopeFromUser(user));
    refreshPortal();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return talentFail(err, "/candidates/offer");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
