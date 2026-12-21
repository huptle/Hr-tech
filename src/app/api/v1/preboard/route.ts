// NUI-22: pre-boarding links (HR side). GET lists them; POST {action: "send" | "cancel", ...}.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction } from "@/lib/access"; // NUI-47
import { PreboardError, cancelPreboard, createPreboard, listPreboards } from "@/lib/preboard";
import { originOf } from "../invites/_shared";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 160) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof PreboardError) return apiError(err.message, err.status);
  console.error("[api/v1/preboard]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json({ links: await listPreboards(user) });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { send: "edit", cancel: "edit" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  try {
    if (b.action === "send") {
      if (!text(b.emp, 40)) return apiError("Choose the new joiner.");
      return NextResponse.json(await createPreboard(user, { emp: text(b.emp, 40), email: text(b.email) }, originOf(req)), { status: 201 });
    }
    if (b.action === "cancel") {
      if (!text(b.id, 40)) return apiError("Choose the link.");
      await cancelPreboard(user, text(b.id, 40));
      return NextResponse.json({ ok: true });
    }
    return apiError("Unknown action.");
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
