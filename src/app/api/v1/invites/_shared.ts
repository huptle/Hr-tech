// NUI-15: shared helpers for the invite endpoints.
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { InviteError } from "@/lib/invites";

/** The address people reach this app on, for the link in the email (APP_PUBLIC_URL wins when set). */
export function originOf(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "") || "http";
  return `${proto}://${host}`;
}

export function inviteFail(err: unknown, where: string): NextResponse {
  if (err instanceof InviteError) return apiError(err.message, err.status);
  console.error(`[api/v1/invites${where}]`, err);
  return apiError("Something went wrong.", 500);
}
