// NUI-3: admin resets an HR user's password to a new temporary one.
import { withTenant } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { apiAdmin, apiError, tempPassword } from "@/lib/api-user";

export const dynamic = "force-dynamic";

async function postHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await ctx.params;
  const target = await prisma.hrUser.findUnique({ where: { id }, select: { id: true, role: true, email: true, company: true } });
  if (!target || target.role.toLowerCase() === "broker" || target.company !== admin.company) return apiError("User not found.", 404); // NUI-57: own company only

  const password = tempPassword();
  await prisma.hrUser.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  return NextResponse.json({ email: target.email, tempPassword: password });
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
