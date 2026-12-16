// NUI-12: current salary per employee (latest salary structure assignment). Admins see everyone, others only themselves.
import { NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { compData } from "@/lib/insights";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await compData(user.email, user.isAdmin));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/comp]", err);
    return apiError("Something went wrong.", 500);
  }
}
