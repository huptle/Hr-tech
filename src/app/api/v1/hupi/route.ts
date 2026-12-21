// NUI-32: Hupi's own model.
//   GET                      → is it switched on, which model, how many policies it can read
//   POST {question, history} → streams the answer as plain text; the sources are in the X-Hupi-Sources header
//   POST {action:"reindex"}  → admin: index the company's published policies that are not ready yet
//   POST {action:"search", question} → admin: which policy sections the search finds for a question, and why (NUI-33)
//   POST {action:"eval", model, variant, cases} → admin: run test questions with a model and prompt variant (NUI-37)
//   POST {action:"eval-status", id}             → admin: progress and results of that run
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { HupiError, ask, evalJob, evalModels, guard, isOverview, overview, hupiEnabled, hupiStatus, reindexCompany, searchDebug, startEval, type EvalCase, type Turn, direct } from "@/lib/hupi-ai";

export const dynamic = "force-dynamic";

const fail = (err: unknown) => {
  if (err instanceof HupiError) return apiError(err.message, err.status);
  console.error("[api/v1/hupi]", err);
  return apiError("Hupi could not answer right now. Please try again.", 500);
};

async function getHandler() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await hupiStatus(user));
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  if (!hupiEnabled()) return apiError("Hupi's AI is not switched on for this server.", 503);
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    if (b.action === "reindex") {
      if (!user.isAdmin) return apiError("Only an admin can do this.", 403);
      return NextResponse.json({ queued: await reindexCompany(user, b.all === true) });
    }
    if (b.action === "eval" || b.action === "eval-status") {
      if (!user.isAdmin) return apiError("Only an admin can do this.", 403);
      if (b.action === "eval-status") {
        const job = evalJob(typeof b.id === "string" ? b.id : "");
        return job ? NextResponse.json(job) : apiError("No such test run (runs are kept until the app restarts).", 404);
      }
      const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
      const cases: EvalCase[] = (Array.isArray(b.cases) ? (b.cases as Record<string, unknown>[]) : []).slice(0, 60)
        .map((c, i) => ({ id: str(c.id, 20) || String(i + 1), question: str(c.question, 500), expected: str(c.expected, 40), include: str(c.include, 200) }))
        .filter((c) => c.question);
      if (!cases.length) return apiError("Send at least one test question.");
      const model = str(b.model, 60) || evalModels()[0];
      const variant = b.variant === "examples" ? "examples" : "rules";
      return NextResponse.json({ id: startEval(user, model, variant, cases), models: evalModels() });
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
    // NUI-41: clear safety cases get a fixed, reviewed reply without the model
    const g = guard(question);
    if (g) {
      return new Response(g.reply, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Hupi-Sources": "%5B%5D",
        "X-Hupi-Guard": g.kind, ...(g.ticket ? { "X-Hupi-Ticket": encodeURIComponent(JSON.stringify(g.ticket)) } : {}) } });
    }
    // NUI-44: a broad question ("what are the HR policies?") gets an overview of what Hupi can answer from
    if (isOverview(question)) {
      return new Response(await overview(user), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Hupi-Sources": "%5B%5D", "X-Hupi-Guard": "overview" } });
    }
    // NUI-53: your own leave balance and holidays are answered straight from the HR system (exact and instant)
    const d = await direct(user, question, history).catch(() => null);
    if (d) return new Response(d, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Hupi-Sources": "%5B%5D", "X-Hupi-Guard": "direct" } });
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

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
