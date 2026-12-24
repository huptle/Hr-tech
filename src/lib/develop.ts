// NUI-20: people development records (feedback, one-to-ones, 360 requests, improvement plans, 9-box, succession,
// career paths, development plans, certifications and training needs), kept per company in Postgres.
import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";

export class DevelopError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
type Me = Pick<CurrentUser, "id" | "name" | "company" | "isAdmin">;

/* Field rules per kind: s = short text, t = long text, d = date (YYYY-MM-DD), b = yes/no,
   l = list of { t, done } items, c = list of successor candidates, p = list of step names, n = number (0 or more). */
type Rule = "s" | "t" | "d" | "b" | "l" | "c" | "p" | "n";
type Spec = { fields: Record<string, Rule>; required: string[]; statuses: string[]; emp: boolean; shared: boolean; onePerEmp?: boolean };
export const KINDS: Record<string, Spec> = {
  feedback: { fields: { text: "t", private: "b" }, required: ["text"], statuses: ["Shared"], emp: true, shared: false },
  oneonone: { fields: { topic: "s", date: "d", action: "s", notes: "t" }, required: ["topic", "date"], statuses: ["Scheduled", "Completed", "Cancelled"], emp: true, shared: true },
  review360: { fields: { reviewer: "s", reviewerName: "s", relationship: "s", due: "d", text: "t" }, required: ["reviewerName", "relationship"], statuses: ["Pending", "Completed"], emp: true, shared: false },
  pip: { fields: { focus: "s", start: "d", review: "d", checkpoints: "l", outcome: "t" }, required: ["focus", "start", "review"], statuses: ["Active", "Extended", "Passed", "Closed"], emp: true, shared: true },
  ninebox: { fields: { cell: "s", note: "s" }, required: ["cell"], statuses: [""], emp: true, shared: true, onePerEmp: true },
  succession: { fields: { role: "s", holder: "s", holderName: "s", candidates: "c" }, required: ["role"], statuses: ["Active"], emp: false, shared: true },
  career: { fields: { name: "s", steps: "p" }, required: ["name", "steps"], statuses: [""], emp: false, shared: true },
  devplan: { fields: { path: "s", target: "s", actions: "l" }, required: ["target"], statuses: [""], emp: true, shared: true, onePerEmp: true },
  cert: { fields: { name: "s", issuer: "s", issued: "d", expires: "d", ref: "s" }, required: ["name"], statuses: [""], emp: true, shared: true },
  // NUI-21: saved custom reports (a ready-made report narrowed to some columns and one filter)
  report: { fields: { name: "s", dataset: "s", fields: "p", filterField: "s", filterValue: "s" }, required: ["name", "dataset", "fields"], statuses: [""], emp: false, shared: false },
  // NUI-23: travel ticket entitlement by designation (an empty designation list is the default for everyone else)
  ticketrule: { fields: { name: "s", designations: "p", air: "s", train: "s", bus: "s", maxFare: "n", tripsPerYear: "n" }, required: ["name"], statuses: [""], emp: false, shared: false },
  need: { fields: { gap: "s", source: "s", course: "s", courseId: "s", proof: "t" }, required: ["gap"], statuses: ["Identified", "Nominated", "Trained", "Verified"], emp: true, shared: true },
  // NUI-59: the company's own wording for each letter type (placeholders such as {name} are filled in per employee)
  letter: { fields: { type: "s", body: "t" }, required: ["type", "body"], statuses: [""], emp: false, shared: true },
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const READINESS = ["Ready now", "1–2 years", "2–3 years"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Keep only the fields a kind allows, in the shape it expects. */
function clean(kind: string, raw: unknown): Record<string, unknown> {
  const spec = KINDS[kind];
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, rule] of Object.entries(spec.fields)) {
    const v = src[k];
    if (rule === "s") out[k] = str(v, 200);
    else if (rule === "t") out[k] = str(v, 4000);
    else if (rule === "b") out[k] = v === true;
    else if (rule === "d") { const d = str(v, 10); if (d && !DATE.test(d)) throw new DevelopError("Choose a valid date."); out[k] = d; }
    else if (rule === "l") out[k] = (Array.isArray(v) ? v : []).slice(0, 30).map((x) => ({ t: str((x as Record<string, unknown>)?.t, 200), done: (x as Record<string, unknown>)?.done === true })).filter((x) => x.t);
    else if (rule === "n") { const n = Number(v); out[k] = Number.isFinite(n) && n > 0 ? Math.min(Math.round(n * 100) / 100, 1e9) : 0; }
    else if (rule === "p") out[k] = (Array.isArray(v) ? v : []).slice(0, 12).map((x) => str(x, 80)).filter(Boolean);
    else if (rule === "c") out[k] = (Array.isArray(v) ? v : []).slice(0, 10).map((x) => {
      const c = (x || {}) as Record<string, unknown>;
      return { emp: str(c.emp, 40), name: str(c.name, 140), readiness: READINESS.includes(str(c.readiness, 20)) ? str(c.readiness, 20) : READINESS[1] };
    }).filter((c) => c.name);
  }
  for (const k of spec.required) {
    const v = out[k];
    if (v === "" || (Array.isArray(v) && !v.length)) throw new DevelopError("Fill in the required fields.");
  }
  if (kind === "ninebox" && !/^[0-2]-[0-2]$/.test(String(out.cell))) throw new DevelopError("Choose a box.");
  return out;
}
const canEdit = (me: Me, kind: string, createdById: string) => me.isAdmin || me.id === createdById || KINDS[kind].shared;
const canRemove = (me: Me, createdById: string) => me.isAdmin || me.id === createdById;

export async function developData(me: Me) {
  const rows = await prisma.hrTalentRecord.findMany({ where: { company: me.company }, orderBy: { updatedAt: "desc" }, take: 2000 });
  const out: Record<string, unknown[]> = Object.fromEntries(Object.keys(KINDS).map((k) => [k, []]));
  for (const r of rows) {
    if (!KINDS[r.kind]) continue;
    const data = r.data as Record<string, unknown>;
    // private feedback and 360 answers are only for the person who wrote or asked for them, and admins
    const own = me.isAdmin || r.createdById === me.id;
    if (r.kind === "feedback" && data.private && !own) continue;
    const shown = r.kind === "review360" && !own ? { ...data, text: data.text ? "(visible to the requester)" : "" } : data;
    out[r.kind].push({
      id: r.id, emp: r.emp, empName: r.empName, status: r.status, ...shown, by: r.createdByName, updatedBy: r.updatedByName || r.createdByName,
      created: r.createdAt.toISOString(), updated: r.updatedAt.toISOString(), mine: canRemove(me, r.createdById), editable: canEdit(me, r.kind, r.createdById),
    });
  }
  return out;
}

export async function saveRecord(me: Me, input: { kind: string; id?: string; emp?: string; empName?: string; status?: string; data: unknown }) {
  const spec = KINDS[input.kind];
  if (!spec) throw new DevelopError("Unknown record type.");
  const data = clean(input.kind, input.data) as Prisma.InputJsonObject;
  const emp = spec.emp ? str(input.emp, 40) : "";
  const empName = spec.emp ? str(input.empName, 140) : "";
  if (spec.emp && (!emp || !empName)) throw new DevelopError("Choose the employee.");
  const status = spec.statuses.includes(str(input.status, 20)) ? str(input.status, 20) : spec.statuses[0];

  let id = str(input.id, 40);
  if (!id && spec.onePerEmp) id = (await prisma.hrTalentRecord.findFirst({ where: { company: me.company, kind: input.kind, emp }, select: { id: true } }))?.id || "";
  if (id) {
    const r = await prisma.hrTalentRecord.findFirst({ where: { id, company: me.company, kind: input.kind } });
    if (!r) throw new DevelopError("Record not found.", 404);
    if (!canEdit(me, r.kind, r.createdById)) throw new DevelopError("Only the author or an admin can change this.", 403);
    await prisma.hrTalentRecord.update({ where: { id }, data: { data, status, emp, empName, updatedByName: me.name } });
    return id;
  }
  const r = await prisma.hrTalentRecord.create({ data: { company: me.company, kind: input.kind, emp, empName, status, data, createdById: me.id, createdByName: me.name } });
  return r.id;
}

export async function setStatus(me: Me, id: string, status: string) {
  const r = await prisma.hrTalentRecord.findFirst({ where: { id, company: me.company } });
  if (!r || !KINDS[r.kind]) throw new DevelopError("Record not found.", 404);
  if (!KINDS[r.kind].statuses.includes(status)) throw new DevelopError("Choose a valid status.");
  if (!canEdit(me, r.kind, r.createdById)) throw new DevelopError("Only the author or an admin can change this.", 403);
  await prisma.hrTalentRecord.update({ where: { id }, data: { status, updatedByName: me.name } });
}

export async function removeRecord(me: Me, id: string) {
  const r = await prisma.hrTalentRecord.findFirst({ where: { id, company: me.company } });
  if (!r) throw new DevelopError("Record not found.", 404);
  if (!canRemove(me, r.createdById)) throw new DevelopError("Only the author or an admin can remove this.", 403);
  await prisma.hrTalentRecord.delete({ where: { id } });
}
