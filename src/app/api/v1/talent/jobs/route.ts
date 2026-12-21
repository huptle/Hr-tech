// NUI-8: new requisition = new job (same defaults as the HR portal: live, default screening questions).
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { createRequisition } from "@/lib/talent";
import { refreshPortal, talentFail, text } from "../_shared";

export const dynamic = "force-dynamic";
const MODES = ["Remote", "Hybrid", "On-site"];

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit"); // NUI-47
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = { title: text(b.title), dept: text(b.dept), location: text(b.location), mode: text(b.mode), description: text(b.description, 8000) };
  if (!input.title) return apiError("Enter the role.");
  if (!MODES.includes(input.mode)) input.mode = "Remote";
  try {
    const id = await createRequisition(input, user.id);
    refreshPortal(id);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return talentFail(err, "/jobs");
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
