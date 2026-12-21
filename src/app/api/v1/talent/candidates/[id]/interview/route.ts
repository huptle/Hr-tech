// NUI-8: book an interview for a candidate.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { scopeFromUser } from "@/lib/hr-scope";
import { scheduleInterview } from "@/lib/talent";
import { refreshPortal, talentFail, text } from "../../../_shared";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const start = new Date(text(b.start, 40));
  const minutes = [30, 45, 60, 90].includes(Number(b.minutes)) ? Number(b.minutes) : 30;
  if (Number.isNaN(start.getTime())) return apiError("Choose the date and time.");
  if (start.getTime() < Date.now() - 5 * 60000) return apiError("Choose a time in the future.");
  try {
    await scheduleInterview(id, { start, minutes, interviewer: text(b.interviewer) }, scopeFromUser(user));
    refreshPortal();
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return talentFail(err, "/candidates/interview");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
