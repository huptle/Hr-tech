// NUI-9: approve or reject a travel request (not your own).
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { decideTrip } from "@/lib/expenses";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (b.status !== "Approved" && b.status !== "Rejected") return apiError("Choose approve or reject.");
  try {
    await decideTrip(id, b.status === "Approved", user);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses/trips/decision]", err);
    return apiError("Something went wrong.", 500);
  }
}
