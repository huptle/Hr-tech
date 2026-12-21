// NUI-11: Performance, Learning and Skills for the new UI. GET loads everything; POST {action, ...} makes one change.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction, sees, visibleEmployees } from "@/lib/access"; // NUI-47
import { getDoc } from "@/lib/frappe";
import { FrappeError } from "@/lib/frappe";
import { completeCourse, createCourse, createCycle, createGoal, createSkill, editGoal, enrol, growData, setCycleStatus, setGoalProgress, setSkill } from "@/lib/grow";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/grow]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const [d, scope] = await Promise.all([growData(user.email), visibleEmployees(user)]);
    // NUI-47: goals and skills of the people this user may see; review cycles and courses are shared
    return NextResponse.json({ ...d, goals: d.goals.filter((g) => sees(scope, g.emp)), skills: Object.fromEntries(Object.entries(d.skills).filter(([e]) => sees(scope, e))) });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  // NUI-47: goals for yourself (managers and HR also for others); cycles, courses and skills need edit access
  { const denied = await denyAction(user, { "goal-new": "team", "goal-edit": "team", "cycle-new": "edit", "cycle-status": "edit", "course-new": "edit", "course-done": "edit", "skill-new": "edit", enrol: "self", "skill-set": "edit" }, b.action, b.employee); if (denied) return denied; }
  if (b.action === "goal-progress" || b.action === "goal-edit") {
    const g = await getDoc<{ employee: string }>("Goal", typeof b.id === "string" ? b.id : "").catch(() => null);
    if (!g) return apiError("Goal not found.", 404);
    const scope = await visibleEmployees(user);
    if (!sees(scope, g.employee)) return apiError("You can't change this goal.", 403);
  }
  try {
    switch (b.action) {
      case "goal-new":
      case "goal-edit": { // NUI-50: description, type, start date, KPIs/targets, OKR and improvement plan
        const input = { employee: text(b.employee), name: text(b.name, 140), due: text(b.due, 10), start: text(b.start, 10), about: text(b.about, 4000), kind: b.kind === "Team" ? "Team" : "Individual", kpis: text(b.kpis, 2000), okr: text(b.okr, 2000), plan: text(b.plan, 2000) };
        if (!input.name || (b.action === "goal-new" && !input.employee)) return apiError("Enter the goal and the employee.");
        if ((input.due && !DATE.test(input.due)) || (input.start && !DATE.test(input.start))) return apiError("Choose valid dates.");
        if (input.start && input.due && input.due < input.start) return apiError("The due date is before the start date.");
        if (b.action === "goal-edit") { await editGoal(text(b.id), input, user.name); return NextResponse.json({ ok: true }); }
        return NextResponse.json({ id: await createGoal(input, user.name) }, { status: 201 });
      }
      case "goal-progress": {
        const p = Number(b.progress);
        if (!text(b.id) || !Number.isFinite(p)) return apiError("Choose the goal and its progress.");
        await setGoalProgress(text(b.id), p);
        return NextResponse.json({ ok: true });
      }
      case "cycle-new": {
        const input = { name: text(b.name), start: text(b.start, 10), end: text(b.end, 10) };
        if (!input.name || !DATE.test(input.start) || !DATE.test(input.end)) return apiError("Enter the name and the dates.");
        if (input.end < input.start) return apiError("The end date is before the start date.");
        return NextResponse.json({ id: await createCycle(input) }, { status: 201 });
      }
      case "cycle-status": {
        const status = ["Not Started", "In Progress", "Completed"].find((s) => s === b.status);
        if (!text(b.id) || !status) return apiError("Choose the cycle and the status.");
        await setCycleStatus(text(b.id), status as "Not Started" | "In Progress" | "Completed");
        return NextResponse.json({ ok: true });
      }
      case "course-new": {
        const input = { name: text(b.name), type: text(b.type), level: ["Beginner", "Intermediate", "Advance"].includes(text(b.level)) ? text(b.level) : "", location: text(b.location), start: text(b.start, 16), end: text(b.end, 16), trainer: text(b.trainer), about: text(b.about, 4000) };
        if (!input.name || !input.location || !input.about) return apiError("Enter the name, place and a short introduction.");
        if (!DATETIME.test(input.start) || !DATETIME.test(input.end) || input.end <= input.start) return apiError("Choose a start and an end time.");
        return NextResponse.json({ id: await createCourse({ ...input, start: input.start.replace("T", " ") + ":00", end: input.end.replace("T", " ") + ":00" }) }, { status: 201 });
      }
      case "enrol": {
        if (!text(b.id) || !text(b.employee)) return apiError("Choose the course and the employee.");
        await enrol(text(b.id), text(b.employee));
        return NextResponse.json({ ok: true });
      }
      case "course-done": {
        if (!text(b.id)) return apiError("Choose the course.");
        await completeCourse(text(b.id));
        return NextResponse.json({ ok: true });
      }
      case "skill-new": {
        if (!text(b.name)) return apiError("Enter the skill.");
        return NextResponse.json({ id: await createSkill(text(b.name)) }, { status: 201 });
      }
      case "skill-set": {
        const level = Number(b.level);
        if (!text(b.employee) || !text(b.skill) || ![1, 2, 3, 4].includes(level)) return apiError("Choose the employee, skill and level.");
        await setSkill(text(b.employee), text(b.skill), level);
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
