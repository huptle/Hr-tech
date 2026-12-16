// NUI-10: Onboarding, probation, transfer and exit journeys for the new UI.
// Each journey is a Frappe Project named "<Type>: <Employee name> (<Employee ID>)" and its checklist items are Tasks,
// so HR can also follow them in the HR backend under Projects. (HRMS's own Employee Onboarding needs a Job Applicant
// and Job Offer from Frappe recruiting, which Huptle does not use.)
import "server-only";

import { FrappeError, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { dayInTz } from "@/lib/attendance";

export const TYPES = ["Onboarding", "Probation", "Transfer", "Exit"] as const;
export type JourneyType = (typeof TYPES)[number];
const TITLE = /^(Onboarding|Probation|Transfer|Exit): (.+) \(([^()]+)\)$/;

type Project = { name: string; project_name: string; expected_end_date: string | null; status: string; creation: string };
type Task = { name: string; subject: string; status: string; project: string };

const openProjects = (extra: unknown[] = []) =>
  getList<Project>("Project", {
    fields: ["name", "project_name", "expected_end_date", "status", "creation"],
    filters: [["status", "!=", "Cancelled"], ...extra],
    orFilters: TYPES.map((t) => ["project_name", "like", `${t}: %`]),
    orderBy: "creation desc", limit: 100,
  });

export async function listJourneys() {
  const projects = (await openProjects()).filter((p) => TITLE.test(p.project_name));
  const tasks = projects.length
    ? await getList<Task>("Task", { fields: ["name", "subject", "status", "project"], filters: [["project", "in", projects.map((p) => p.name)], ["status", "!=", "Cancelled"]], orderBy: "creation asc", limit: 0 })
    : [];
  return projects.map((p) => {
    const [, type, name, emp] = TITLE.exec(p.project_name)!;
    return {
      id: p.name, type, name, emp, due: p.expected_end_date || "", status: p.status,
      tasks: tasks.filter((t) => t.project === p.name).map((t) => ({ id: t.name, subject: t.subject, done: t.status === "Completed" })),
    };
  });
}

export async function startJourney(input: { employee: string; type: JourneyType; due: string; tasks: string[] }) {
  const emp = await getDoc<{ name: string; employee_name: string; company: string }>("Employee", input.employee);
  const title = `${input.type}: ${emp.employee_name} (${emp.name})`;
  const open = await openProjects([["project_name", "=", title], ["status", "=", "Open"]]);
  if (open.length) throw new FrappeError(`${emp.employee_name} already has an open ${input.type.toLowerCase()} journey.`, 409);
  const project = await insertDoc<{ name: string }>("Project", {
    project_name: title, company: emp.company, status: "Open", expected_start_date: dayInTz(), expected_end_date: input.due,
  });
  for (const subject of input.tasks) {
    await insertDoc("Task", { subject, project: project.name, status: "Open", exp_end_date: input.due });
  }
  return project.name;
}

/** Tick or untick a checklist item; the journey is marked Completed when every item is done. */
export async function setTask(taskId: string, done: boolean) {
  const task = await getDoc<Task>("Task", taskId);
  const project = task.project ? await getDoc<Project>("Project", task.project) : null;
  if (!project || !TITLE.test(project.project_name)) throw new FrappeError("This task is not part of a journey.", 404);
  await updateDoc("Task", taskId, done ? { status: "Completed", completed_on: dayInTz() } : { status: "Open", completed_on: null });
  const rest = await getList<{ status: string }>("Task", { fields: ["status"], filters: [["project", "=", project.name], ["status", "!=", "Cancelled"]], limit: 0 });
  const allDone = rest.length > 0 && rest.every((t) => t.status === "Completed");
  const status = allDone ? "Completed" : "Open";
  if (project.status !== status) await updateDoc("Project", project.name, { status });
  return { journeyDone: allDone };
}
