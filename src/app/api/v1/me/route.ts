// NUI-1: who is signed in, for the new UI's top bar and account menu.
import { withTenant } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api-user";
import { permsOf, roleOf } from "@/lib/access"; // NUI-47
import { isPlatformAdmin } from "@/lib/company-setup"; // NUI-58

export const dynamic = "force-dynamic";

async function getHandler() {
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
      isPlatform: await isPlatformAdmin(user), // NUI-58: can set up customer companies
    },
  });
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
