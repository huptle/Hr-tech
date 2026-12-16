// NUI-3: signed-in user changes their own password (needed after a temporary password).
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { apiError, apiUser } from "@/lib/api-user";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as { current?: unknown; next?: unknown };
  const current = typeof b.current === "string" ? b.current : "";
  const next = typeof b.next === "string" ? b.next : "";
  if (next.length < 8) return apiError("The new password must be at least 8 characters.");
  if (next === current) return apiError("The new password must be different.");

  const row = await prisma.hrUser.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row || !(await verifyPassword(current, row.passwordHash))) return apiError("Your current password is not correct.");
  await prisma.hrUser.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  return NextResponse.json({ ok: true });
}
