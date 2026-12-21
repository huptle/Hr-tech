// NUI-22: the new joiner's side of pre-boarding. No session: the one-time link is the key.
// GET ?t=<token> says whose record it is; POST {t, ...details} writes the details to the employee record.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { PreboardError, peekPreboard, submitPreboard } from "@/lib/preboard";

export const dynamic = "force-dynamic";

/** At most 20 unknown links per address in 15 minutes, so links cannot be guessed. */
const misses = new Map<string, { n: number; until: number }>();
const ipOf = (req: NextRequest) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
const blocked = (ip: string) => { const m = misses.get(ip); return !!m && m.until > Date.now() && m.n >= 20; };
const miss = (ip: string) => { const m = misses.get(ip); if (!m || m.until <= Date.now()) misses.set(ip, { n: 1, until: Date.now() + 15 * 60 * 1000 }); else m.n += 1; };
const fail = (err: unknown, ip: string) => {
  if (err instanceof PreboardError) { if (err.status === 404) miss(ip); return apiError(err.message, err.status); }
  if (err instanceof FrappeError) return apiError("Your details could not be saved right now. Please try again in a few minutes.", 502);
  console.error("[api/v1/preboard/form]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler(req: NextRequest) {
  const ip = ipOf(req);
  if (blocked(ip)) return apiError("Too many attempts. Try again in 15 minutes.", 429);
  try {
    return NextResponse.json(await peekPreboard(req.nextUrl.searchParams.get("t") || ""));
  } catch (err) {
    return fail(err, ip);
  }
}

async function postHandler(req: NextRequest) {
  const ip = ipOf(req);
  if (blocked(ip)) return apiError("Too many attempts. Try again in 15 minutes.", 429);
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    return NextResponse.json(await submitPreboard(typeof b.t === "string" ? b.t : "", b), { status: 201 });
  } catch (err) {
    return fail(err, ip);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
