// NUI-1: real email + password sign-in for the new UI (same accounts as the HR portal).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return NextResponse.json({ error: "Email and password are required." }, { status: 400 });

  const user = await prisma.hrUser.findUnique({ where: { email } });
  // Same message for unknown email and wrong password, so accounts cannot be probed.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }
  if (user.role.toLowerCase() === "broker") {
    return NextResponse.json({ error: "Placement partners sign in on the partner portal." }, { status: 403 });
  }

  await setSessionCookie(await createSessionToken({ uid: user.id, email: user.email }));
  return NextResponse.json({ ok: true });
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
