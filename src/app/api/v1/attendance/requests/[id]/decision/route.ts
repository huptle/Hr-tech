// NUI-6: approve (submit) or reject (remove the draft) an attendance correction request.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { decideCorrection } from "@/lib/attendance";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const b = ((await req.json().catch(() => null)) ?? {}) as { status?: unknown };
  if (b.status !== "Approved" && b.status !== "Rejected") return apiError("Status must be Approved or Rejected.");
  try {
    await decideCorrection(id, b.status === "Approved", { name: user.name, email: user.email });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/attendance/requests/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}
