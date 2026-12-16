// NUI-11: Performance (goals, review cycles), Learning (training events) and the skills matrix from Frappe HR.
import "server-only";

import { FrappeError, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { employeeForEmail } from "@/lib/leave";
import { listCompanies } from "@/lib/core-hr";
import { dayInTz } from "@/lib/attendance";

/** Run fn over items, a few at a time (each needs one call to the HR backend). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}
async function company(): Promise<string> {
  const name = process.env.HRMS_DEFAULT_COMPANY?.trim() || (await listCompanies())[0]?.name;
  if (!name) throw new FrappeError("No company is set up in the HR backend yet.", 400);
  return name;
}

type Goal = { name: string; goal_name: string; employee: string; employee_name: string; progress: number; status: string; start_date: string; end_date: string | null };
type Cycle = { name: string; cycle_name: string; status: string; start_date: string; end_date: string };
type EventRow = { name: string; event_name: string; type: string; level: string | null; event_status: string; start_time: string; end_time: string; location: string; trainer_name: string | null; docstatus: number };
type EventDoc = EventRow & { employees?: { name: string; employee: string; employee_name: string; status: string }[] };
type SkillMap = { name: string; employee: string; employee_skills?: { skill: string; proficiency: number }[] };

/** Skill level 1 to 4 in the UI is stored as stars out of 5 (Frappe "Rating" is a fraction 0 to 1). */
const toLevel = (rating: number) => Math.max(1, Math.min(4, Math.round((rating || 0) * 5)));
const toRating = (level: number) => Math.max(1, Math.min(4, level)) / 5;

export async function growData(email: string) {
  const [me, goals, cycles, appraisals, events, skills, maps] = await Promise.all([
    employeeForEmail(email),
    getList<Goal>("Goal", { fields: ["name", "goal_name", "employee", "employee_name", "progress", "status", "start_date", "end_date"], filters: [["is_group", "=", 0], ["status", "not in", ["Archived", "Closed"]]], orderBy: "employee_name asc, creation asc", limit: 500 }),
    getList<Cycle>("Appraisal Cycle", { fields: ["name", "cycle_name", "status", "start_date", "end_date"], orderBy: "start_date desc", limit: 10 }),
    getList<{ appraisal_cycle: string; docstatus: number }>("Appraisal", { fields: ["appraisal_cycle", "docstatus"], filters: [["docstatus", "!=", 2]], limit: 0 }),
    getList<EventRow>("Training Event", { fields: ["name", "event_name", "type", "level", "event_status", "start_time", "end_time", "location", "trainer_name", "docstatus"], filters: [["docstatus", "!=", 2], ["event_status", "!=", "Cancelled"]], orderBy: "start_time desc", limit: 30 }),
    getList<{ name: string }>("Skill", { fields: ["name"], orderBy: "name asc", limit: 50 }),
    getList<{ name: string }>("Employee Skill Map", { fields: ["name"], limit: 300 }),
  ]);
  const [eventDocs, mapDocs] = await Promise.all([
    mapLimit(events, 6, (e) => getDoc<EventDoc>("Training Event", e.name)),
    mapLimit(maps, 6, (m) => getDoc<SkillMap>("Employee Skill Map", m.name)),
  ]);
  return {
    meId: me?.name ?? null,
    goals: goals.map((g) => ({ id: g.name, t: g.goal_name, emp: g.employee, empName: g.employee_name, p: Math.round(g.progress || 0), status: g.status || "Pending", due: g.end_date || "" })),
    cycles: cycles.map((c) => {
      const list = appraisals.filter((a) => a.appraisal_cycle === c.name);
      return { id: c.name, name: c.cycle_name, status: c.status, start: c.start_date, end: c.end_date, appraisals: list.length, submitted: list.filter((a) => a.docstatus === 1).length };
    }),
    courses: eventDocs.map((e) => ({
      id: e.name, t: e.event_name, cat: e.type, level: e.level || "", status: e.event_status, start: e.start_time, end: e.end_time, location: e.location, trainer: e.trainer_name || "",
      people: (e.employees || []).map((p) => ({ emp: p.employee, name: p.employee_name, status: p.status })),
    })),
    skillNames: skills.map((s) => s.name),
    skills: Object.fromEntries(mapDocs.map((m) => [m.employee, Object.fromEntries((m.employee_skills || []).map((s) => [s.skill, toLevel(s.proficiency)]))])),
  };
}

/* ---------- goals ---------- */
export async function createGoal(input: { employee: string; name: string; due: string }) {
  const emp = await getDoc<{ name: string; company: string }>("Employee", input.employee);
  const g = await insertDoc<{ name: string }>("Goal", { goal_name: input.name, employee: emp.name, company: emp.company, start_date: dayInTz(), end_date: input.due || undefined, progress: 0, status: "Pending" });
  return g.name;
}
export async function setGoalProgress(id: string, progress: number) {
  const p = Math.max(0, Math.min(100, Math.round(progress)));
  await updateDoc("Goal", id, { progress: p, status: p >= 100 ? "Completed" : p > 0 ? "In Progress" : "Pending" });
}

/* ---------- review cycles ---------- */
export async function createCycle(input: { name: string; start: string; end: string }) {
  const c = await insertDoc<{ name: string }>("Appraisal Cycle", { cycle_name: input.name, company: await company(), start_date: input.start, end_date: input.end, status: "Not Started", kra_evaluation_method: "Automated Based on Goal Progress" });
  return c.name;
}
export async function setCycleStatus(id: string, status: "Not Started" | "In Progress" | "Completed") {
  await updateDoc("Appraisal Cycle", id, { status });
}

/* ---------- training ---------- */
const EVENT_TYPES = ["Seminar", "Theory", "Workshop", "Conference", "Exam", "Internet", "Self-Study"];
export async function createCourse(input: { name: string; type: string; level: string; location: string; start: string; end: string; trainer: string; about: string }) {
  if (!EVENT_TYPES.includes(input.type)) throw new FrappeError("Choose the course type.", 400);
  const e = await insertDoc<{ name: string }>("Training Event", {
    event_name: input.name, type: input.type, level: input.level || undefined, event_status: "Scheduled", company: await company(),
    location: input.location, start_time: input.start, end_time: input.end, trainer_name: input.trainer || undefined, introduction: input.about,
  });
  await updateDoc("Training Event", e.name, { docstatus: 1 });
  return e.name;
}
export async function enrol(eventId: string, employee: string) {
  const e = await getDoc<EventDoc>("Training Event", eventId);
  if (e.event_status !== "Scheduled") throw new FrappeError("This course is not open for enrolment.", 409);
  if ((e.employees || []).some((p) => p.employee === employee)) throw new FrappeError("Already enrolled.", 409);
  await updateDoc("Training Event", eventId, { employees: [...(e.employees || []), { employee, status: "Open" }] });
}
/** Mark the course completed for everyone enrolled. */
export async function completeCourse(eventId: string) {
  const e = await getDoc<EventDoc>("Training Event", eventId);
  await updateDoc("Training Event", eventId, { event_status: "Completed", employees: (e.employees || []).map((p) => ({ ...p, status: "Completed" })) });
}

/* ---------- skills ---------- */
export async function createSkill(name: string) {
  const s = await insertDoc<{ name: string }>("Skill", { skill_name: name });
  return s.name;
}
export async function setSkill(employee: string, skill: string, level: number) {
  const existing = (await getList<{ name: string }>("Employee Skill Map", { fields: ["name"], filters: [["employee", "=", employee]], limit: 1 }))[0];
  const row = { skill, proficiency: toRating(level), evaluation_date: dayInTz() };
  if (!existing) {
    await insertDoc("Employee Skill Map", { employee, employee_skills: [row] });
    return;
  }
  const m = await getDoc<SkillMap>("Employee Skill Map", existing.name);
  const rows = m.employee_skills || [];
  const next = rows.some((r) => r.skill === skill) ? rows.map((r) => (r.skill === skill ? { ...r, ...row } : r)) : [...rows, row];
  await updateDoc("Employee Skill Map", existing.name, { employee_skills: next });
}
