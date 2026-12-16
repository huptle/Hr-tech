// NUI-1: session check for the /api/v1 endpoints used by the new UI.
import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";

/** Returns the signed-in HR user, or a 401/403 JSON response to send back. */
export async function apiUser(): Promise<CurrentUser | NextResponse> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  // Placement partners (brokers) have their own portal; keep them out of HR data.
  if (user.isBroker) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  return user;
}

/** JSON error helper that never leaks stack traces. */
export function apiError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/** NUI-3: same as apiUser(), but only for admins (user management). */
export async function apiAdmin(): Promise<CurrentUser | NextResponse> {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  if (!user.isAdmin) return NextResponse.json({ error: "Only an admin can do this." }, { status: 403 });
  return user;
}

/** NUI-3: random temporary password (shown once to the admin, user changes it after first sign-in). */
export function tempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
