// NUI-15: admins list and send personal invites.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiAdmin, apiError } from "@/lib/api-user";
import { invite, listInvites } from "@/lib/invites";
import { mailConfigured } from "@/lib/mailer";
import { inviteFail, originOf } from "./_shared";

export const dynamic = "force-dynamic";

async function getHandler() {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  try {
    return NextResponse.json({ invites: await listInvites(admin.company), mailConfigured: mailConfigured() });
  } catch (err) {
    return inviteFail(err, "");
  }
}

async function postHandler(req: NextRequest) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 160) : "";
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiError("Enter a valid email.");
  try {
    const access = ["HR", "Manager", "Employee"].includes(String(b.access)) ? String(b.access) : "Employee"; // NUI-47
    return NextResponse.json(await invite({ email, name, access, company: admin.company }, admin, originOf(req)), { status: 201 });
  } catch (err) {
    return inviteFail(err, "");
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
