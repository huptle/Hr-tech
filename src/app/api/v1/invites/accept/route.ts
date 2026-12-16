// NUI-15: the invited person opens their link (GET shows who it is for) and creates their account (POST). No session needed.
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { accept, peek } from "@/lib/invites";
import { inviteFail } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json(await peek(req.nextUrl.searchParams.get("t") || ""));
  } catch (err) {
    return inviteFail(err, "/accept");
  }
}

export async function POST(req: NextRequest) {
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const token = typeof b.t === "string" ? b.t : "";
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (name.length < 2) return apiError("Enter your name.");
  if (password.length < 8) return apiError("Password must be at least 8 characters.");
  try {
    const user = await accept(token, { name, password });
    await setSessionCookie(await createSessionToken({ uid: user.id, email: user.email }));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return inviteFail(err, "/accept");
  }
}
