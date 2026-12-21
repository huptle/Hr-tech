// NUI-8: move a candidate to another pipeline stage.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { scopeFromUser } from "@/lib/hr-scope";
import { STAGES, moveCandidate, type Stage } from "@/lib/talent";
import { refreshPortal, talentFail } from "../../../_shared";

export const dynamic = "force-dynamic";
const ALLOWED: string[] = [...STAGES, "Rejected"];

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof b.stage !== "string" || !ALLOWED.includes(b.stage)) return apiError("Choose a stage.");
  try {
    await moveCandidate(id, b.stage as Stage, scopeFromUser(user));
    refreshPortal();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return talentFail(err, "/candidates/stage");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
