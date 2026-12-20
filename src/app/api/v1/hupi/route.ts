// NUI-32: Hupi's own model.
//   GET                      → is it switched on, which model, how many policies it can read
//   POST {question, history} → streams the answer as plain text; the sources are in the X-Hupi-Sources header
//   POST {action:"reindex"}  → admin: index the company's published policies that are not ready yet
//   POST {action:"search", question} → admin: which policy sections the search finds for a question, and why (NUI-33)
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { HupiError, ask, hupiEnabled, hupiStatus, reindexCompany, searchDebug, type Turn } from "@/lib/hupi-ai";

export const dynamic = "force-dynamic";

const fail = (err: unknown) => {
  if (err instanceof HupiError) return apiError(err.message, err.status);
  console.error("[api/v1/hupi]", err);
  return apiError("Hupi could not answer right now. Please try again.", 500);
};

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await hupiStatus(user));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  if (!hupiEnabled()) return apiError("Hupi's AI is not switched on for this server.", 503);
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    if (b.action === "reindex") {
      if (!user.isAdmin) return apiError("Only an admin can do this.", 403);
      return NextResponse.json({ queued: await reindexCompany(user, b.all === true) });
    }
    if (b.action === "search") {
      if (!user.isAdmin) return apiError("Only an admin can do this.", 403);
      const q = typeof b.question === "string" ? b.question.trim().slice(0, 500) : "";
      if (!q) return apiError("Type a question.");
      return NextResponse.json(await searchDebug(user, q));
    }
    const question = typeof b.question === "string" ? b.question.trim() : "";
    if (!question) return apiError("Type a question.");
    if (question.length > 500) return apiError("Please keep the question under 500 characters.");
    const history: Turn[] = Array.isArray(b.history)
      ? (b.history as unknown[]).filter((h): h is Turn => !!h && typeof (h as Turn).t === "string").slice(-4).map((h) => ({ me: !!h.me, t: h.t }))
      : [];
    const { sources, stream } = await ask(user, question, history);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Hupi-Sources": encodeURIComponent(JSON.stringify(sources)),
      },
    });
  } catch (err) {
    return fail(err);
  }
}
