// NUI-8: add a candidate to a job's pipeline.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { scopeFromUser } from "@/lib/hr-scope";
import { addCandidate } from "@/lib/talent";
import { refreshPortal, talentFail, text } from "../_shared";

export const dynamic = "force-dynamic";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = { jobId: text(b.jobId, 40), name: text(b.name), email: text(b.email).toLowerCase(), phone: text(b.phone, 30), location: text(b.location), notes: text(b.notes, 4000) };
  if (!input.jobId) return apiError("Choose the job.");
  if (!input.name) return apiError("Enter the candidate's name.");
  if (!EMAIL.test(input.email)) return apiError("Enter a valid email.");
  try {
    const id = await addCandidate(input, scopeFromUser(user));
    refreshPortal(input.jobId);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return talentFail(err, "/candidates");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
