// NUI-1: who is signed in, for the new UI's top bar and account menu.
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api-user";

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
    },
  });
}
