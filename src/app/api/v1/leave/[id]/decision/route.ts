// NUI-4: approve or reject a leave request from the new UI.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { decideLeave } from "@/lib/leave";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const b = ((await req.json().catch(() => null)) ?? {}) as { status?: unknown };
  const status = b.status === "Approved" || b.status === "Rejected" ? b.status : null;
  if (!status) return apiError("Status must be Approved or Rejected.");
  try {
    return NextResponse.json({ leave: await decideLeave(id, status, { name: user.name, email: user.email }) });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/leave/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}
