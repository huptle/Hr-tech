// NUI-15: admins list and send personal invites.
import { NextRequest, NextResponse } from "next/server";
import { apiAdmin, apiError } from "@/lib/api-user";
import { invite, listInvites } from "@/lib/invites";
import { mailConfigured } from "@/lib/mailer";
import { inviteFail, originOf } from "./_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  try {
    return NextResponse.json({ invites: await listInvites(), mailConfigured: mailConfigured() });
  } catch (err) {
    return inviteFail(err, "");
  }
}

export async function POST(req: NextRequest) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 160) : "";
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiError("Enter a valid email.");
  try {
    const access = ["HR", "Manager", "Employee"].includes(String(b.access)) ? String(b.access) : "Employee"; // NUI-47
    return NextResponse.json(await invite({ email, name, access }, admin, originOf(req)), { status: 201 });
  } catch (err) {
    return inviteFail(err, "");
  }
}
