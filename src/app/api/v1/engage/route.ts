// NUI-19: Engagement and the policy library. GET loads everything; POST {action, ...} makes one change.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction } from "@/lib/access"; // NUI-47
import { celebrations } from "@/lib/changes";
import {
  EngageError, FILE_TYPES, MAX_FILE, ackPolicy, announce, answerSurvey, closeSurvey, createSurvey, engageData, giveKudos,
  markRead, removeKudos, retirePolicy, savePolicy, setAnnouncement, toggleLike,
} from "@/lib/engage";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof EngageError) return apiError(err.message, err.status);
  console.error("[api/v1/engage]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    // birthdays and anniversaries come from the HR backend; the rest still loads if it is not reachable
    const [data, celebrate] = await Promise.all([engageData(user), celebrations(30).catch(() => null)]);
    return NextResponse.json({ ...data, celebrate });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { "ann-new": "edit", "ann-status": "edit", "survey-new": "edit", "survey-status": "edit", "policy-save": "edit", "policy-retire": "edit", "kudos-remove": "edit" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  const id = text(b.id, 40);
  try {
    switch (b.action) {
      case "ann-new": {
        const input = { title: text(b.title, 140), body: text(b.body, 4000), audience: text(b.audience, 80), draft: b.draft === true };
        if (!input.title || !input.body) return apiError("Enter a title and the message.");
        return NextResponse.json({ id: await announce(user, input) }, { status: 201 });
      }
      case "ann-status": {
        const status = b.status === "Published" ? "Published" : b.status === "Archived" ? "Archived" : null;
        if (!id || !status) return apiError("Choose the announcement.");
        await setAnnouncement(user, id, status);
        return NextResponse.json({ ok: true });
      }
      case "ann-read": {
        if (!id) return apiError("Choose the announcement.");
        await markRead(user, id);
        return NextResponse.json({ ok: true });
      }
      case "kudos-new": {
        const input = { toEmployee: text(b.toEmployee, 40), toName: text(b.toName, 140), value: text(b.value, 60), message: text(b.message, 1000) };
        if (!input.toEmployee || !input.toName || !input.message) return apiError("Choose a colleague and say what they did.");
        return NextResponse.json({ id: await giveKudos(user, input) }, { status: 201 });
      }
      case "kudos-like": {
        if (!id) return apiError("Choose the recognition.");
        await toggleLike(user, id);
        return NextResponse.json({ ok: true });
      }
      case "kudos-remove": {
        if (!id) return apiError("Choose the recognition.");
        await removeKudos(user, id);
        return NextResponse.json({ ok: true });
      }
      case "survey-new": {
        const qs = (Array.isArray(b.questions) ? b.questions : []).map((q) => ({ q: text((q as Record<string, unknown>)?.q, 200), driver: text((q as Record<string, unknown>)?.driver, 40) || "General" })).filter((q) => q.q).slice(0, 10);
        const input = { title: text(b.title, 140), questions: qs, closes: text(b.closes, 10) };
        if (!input.title || !qs.length) return apiError("Enter a title and at least one question.");
        if (input.closes && !DATE.test(input.closes)) return apiError("Choose a valid closing date.");
        return NextResponse.json({ id: await createSurvey(user, input) }, { status: 201 });
      }
      case "survey-answer": {
        const scores = Array.isArray(b.scores) ? b.scores.map(Number) : [];
        if (!id) return apiError("Choose the survey.");
        await answerSurvey(user, id, scores, text(b.comment, 1000));
        return NextResponse.json({ ok: true });
      }
      case "survey-status": {
        if (!id) return apiError("Choose the survey.");
        await closeSurvey(user, id, b.open === true);
        return NextResponse.json({ ok: true });
      }
      case "policy-save": {
        const kind = b.kind === "SOP" ? "SOP" : "Policy";
        const input = { title: text(b.title, 140), kind, version: text(b.version, 20), summary: text(b.summary, 300), body: text(b.body, 50000), draft: b.draft === true } as const;
        if (!input.title) return apiError("Enter the document title.");
        let file: { name: string; data: Buffer } | null = null;
        const f = b.file as { name?: unknown; data?: unknown } | null | undefined;
        if (f && typeof f === "object") {
          const name = text(f.name, 120).replace(/[^\w .()-]/g, "_");
          const ext = name.split(".").pop()?.toLowerCase() || "";
          if (!FILE_TYPES[ext]) return apiError("Upload a PDF, Word (.docx), image or text file.");
          const data = Buffer.from(typeof f.data === "string" ? f.data : "", "base64");
          if (!data.length) return apiError("The file is empty.");
          if (data.length > MAX_FILE) return apiError("The file is larger than 5 MB.");
          file = { name, data };
        }
        if (!input.body && !file && !text(b.id, 40)) return apiError("Write the content or upload a file.");
        return NextResponse.json({ id: await savePolicy(user, id || null, { ...input, file }) }, { status: id ? 200 : 201 });
      }
      case "policy-retire": {
        if (!id) return apiError("Choose the document.");
        await retirePolicy(user, id);
        return NextResponse.json({ ok: true });
      }
      case "policy-ack": {
        if (!id) return apiError("Choose the document.");
        await ackPolicy(user, id);
        return NextResponse.json({ ok: true });
      }
      default:
        return apiError("Unknown action.");
    }
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
