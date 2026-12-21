// NUI-14: create an HR account from the new UI sign-in page with a team access code.
// Off unless HR_SIGNUP_CODE is set on the server. New accounts get HR access, never admin.
import { withTenant } from "@/lib/tenant";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, hashPassword, setSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

const code = () => (process.env.HR_SIGNUP_CODE || "").trim();
const sameCode = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** At most 10 wrong codes per address in 15 minutes, so the code cannot be guessed. */
const misses = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60 * 1000;
function blocked(ip: string) {
  const m = misses.get(ip);
  return !!m && m.until > Date.now() && m.n >= 10;
}
function miss(ip: string) {
  const m = misses.get(ip);
  if (!m || m.until <= Date.now()) misses.set(ip, { n: 1, until: Date.now() + WINDOW });
  else m.n += 1;
}

async function getHandler() {
  return NextResponse.json({ enabled: code().length >= 8 });
}

async function postHandler(req: NextRequest) {
  const teamCode = code();
  if (teamCode.length < 8) return NextResponse.json({ error: "Sign-up is closed. Ask your Huptle admin for an invite." }, { status: 403 });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  if (blocked(ip)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 160) : "";
  const password = typeof b.password === "string" ? b.password : "";
  const given = typeof b.code === "string" ? b.code.trim() : "";

  if (!sameCode(given, teamCode)) {
    miss(ip);
    return NextResponse.json({ error: "The team access code is not correct." }, { status: 403 });
  }
  if (name.length < 2) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  if (await prisma.hrUser.findUnique({ where: { email } })) {
    return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
  }

  // Same company as the first admin, so everyone sees one organisation.
  const admin = await prisma.hrUser.findFirst({ where: { isAdmin: true }, orderBy: { createdAt: "asc" }, select: { company: true } });
  const user = await prisma.hrUser.create({
    // NUI-47: anyone with the team code joins as an Employee; an admin gives HR or Manager access
    data: { name, email, passwordHash: await hashPassword(password), role: "Employee", designation: "", company: admin?.company ?? "", isAdmin: false, access: "Employee" } as Parameters<typeof prisma.hrUser.create>[0]["data"],
    select: { id: true, email: true },
  });
  await setSessionCookie(await createSessionToken({ uid: user.id, email: user.email }));
  return NextResponse.json({ ok: true }, { status: 201 });
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
