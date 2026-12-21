// NUI-47: an admin changes a person's access role (Admin, HR, Manager or Employee).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiAdmin, apiError } from "@/lib/api-user";
import { ROLES } from "@/lib/access";

export const dynamic = "force-dynamic";

async function patchHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as { access?: unknown };
  const access = String(b.access);
  if (!(ROLES as readonly string[]).includes(access)) return apiError(`Role must be one of ${ROLES.join(", ")}.`);
  if (id === admin.id && access !== "Admin") return apiError("You can't remove your own admin access.");
  const user = await prisma.hrUser.findUnique({ where: { id }, select: { id: true, company: true } });
  if (!user || user.company !== admin.company) return apiError("User not found.", 404); // NUI-57
  await prisma.hrUser.update({ where: { id }, data: { access, isAdmin: access === "Admin" } as Parameters<typeof prisma.hrUser.update>[0]["data"] });
  return NextResponse.json({ ok: true, access });
}

// NUI-57: held to the signed-in person's company
export const PATCH = withTenant(patchHandler);
