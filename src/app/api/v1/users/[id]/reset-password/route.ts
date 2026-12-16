// NUI-3: admin resets an HR user's password to a new temporary one.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { apiAdmin, apiError, tempPassword } from "@/lib/api-user";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await ctx.params;
  const target = await prisma.hrUser.findUnique({ where: { id }, select: { id: true, role: true, email: true } });
  if (!target || target.role.toLowerCase() === "broker") return apiError("User not found.", 404);

  const password = tempPassword();
  await prisma.hrUser.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  return NextResponse.json({ email: target.email, tempPassword: password });
}
