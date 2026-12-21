// NUI-1: sign out from the new UI (clears the shared session cookie).
import { withTenant } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function postHandler() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
