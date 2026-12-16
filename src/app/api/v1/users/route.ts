// NUI-3: admins add HR users from the new UI (accounts are invite-only).
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { apiAdmin, apiError, tempPassword } from "@/lib/api-user";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;
  const users = await prisma.hrUser.findMany({
    where: { NOT: { role: { equals: "broker", mode: "insensitive" } } },
    select: { id: true, name: true, email: true, designation: true, isAdmin: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const admin = await apiAdmin();
  if (admin instanceof NextResponse) return admin;

  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase().slice(0, 160) : "";
  const designation = (typeof b.designation === "string" ? b.designation.trim().slice(0, 80) : "") || "HR Manager";
  const isAdmin = b.isAdmin === true || b.isAdmin === "on" || b.isAdmin === "true";

  if (name.length < 2) return apiError("Enter the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return apiError("Enter a valid work email.");
  if (await prisma.hrUser.findUnique({ where: { email } })) return apiError("An account with this email already exists.");

  const password = tempPassword();
  const user = await prisma.hrUser.create({
    data: { name, email, passwordHash: await hashPassword(password), role: designation, designation, company: admin.company, isAdmin },
    select: { id: true, name: true, email: true },
  });
  // The temporary password is returned once so the admin can pass it on; it is never stored in plain text.
  return NextResponse.json({ user, tempPassword: password }, { status: 201 });
}
