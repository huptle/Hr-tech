// NUI-11: Performance, Learning and Skills for the new UI. GET loads everything; POST {action, ...} makes one change.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { completeCourse, createCourse, createCycle, createGoal, createSkill, enrol, growData, setCycleStatus, setGoalProgress, setSkill } from "@/lib/grow";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/grow]", err);
  return apiError("Something went wrong.", 500);
};

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await growData(user.email));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    switch (b.action) {
      case "goal-new": {
        const input = { employee: text(b.employee), name: text(b.name, 140), due: text(b.due, 10) };
        if (!input.employee || !input.name) return apiError("Enter the goal and the employee.");
        if (input.due && !DATE.test(input.due)) return apiError("Choose a valid due date.");
        return NextResponse.json({ id: await createGoal(input) }, { status: 201 });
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
