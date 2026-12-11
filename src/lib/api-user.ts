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
