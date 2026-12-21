// NUI-3: admins add HR users from the new UI (accounts are invite-only).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { apiAdmin, apiError, tempPassword } from "@/lib/api-user";
import { ROLES, roleOf } from "@/lib/access"; // NUI-47

export const dynamic = "force-dynamic";

async function getHandler() {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const users = await prisma.hrUser.findMany({
    where: { company: admin.company, NOT: { role: { equals: "broker", mode: "insensitive" } } }, // NUI-57: own company only
    orderBy: { createdAt: "asc" },
  });
  // NUI-47: each account's access role (accounts from before NUI-47 show the role they get today)
  return NextResponse.json({
    roles: ROLES,
    users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, designation: u.designation, isAdmin: u.isAdmin, createdAt: u.createdAt, access: roleOf(u as typeof u & { access?: string }) })),
  });
}

async function postHandler(req: NextRequest) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;

  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 160) : "";
  const designation = (typeof b.designation === "string" ? b.designation.trim().slice(0, 80) : "") || "HR Manager";
  // NUI-47: the access role decides what the person can see; "Admin" also sets isAdmin
  const access = (ROLES as readonly string[]).includes(String(b.access)) ? String(b.access) : (b.isAdmin === true || b.isAdmin === "on" || b.isAdmin === "true" ? "Admin" : "Employee");
  const isAdmin = access === "Admin";

  if (name.length < 2) return apiError("Enter the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiError("Enter a valid work email.");
  if (await prisma.hrUser.findUnique({ where: { email } })) return apiError("An account with this email already exists.");

  const password = tempPassword();
  const user = await prisma.hrUser.create({
    data: { name, email, passwordHash: await hashPassword(password), role: designation, designation, company: admin.company, isAdmin, access } as Parameters<typeof prisma.hrUser.create>[0]["data"],
    select: { id: true, name: true, email: true },
  });
  // The temporary password is returned once so the admin can pass it on; it is never stored in plain text.
  return NextResponse.json({ user, tempPassword: password }, { status: 201 });
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
