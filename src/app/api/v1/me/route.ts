// NUI-1: who is signed in, for the new UI's top bar and account menu.
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api-user";
import { permsOf, roleOf } from "@/lib/access"; // NUI-47

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      designation: user.designation,
      company: user.company,
      initials: user.initials,
      isAdmin: user.isAdmin,
      role: roleOf(user), // NUI-47: what this person may see and do; the UI follows it
      perms: permsOf(user),
    },
  });
}
