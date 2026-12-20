// NUI-19: announcements, recognition, pulse surveys and the policy and SOP library, kept per company in Postgres.
import "server-only";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import { queueIndex } from "@/lib/hupi-ai";

export class EngageError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
type Me = Pick<CurrentUser, "id" | "name" | "company" | "isAdmin">;

const voter = (surveyId: string, userId: string) =>
  createHash("sha256").update(`${surveyId}:${userId}:${process.env.AUTH_SECRET || "huptle"}`).digest("hex");
/** Only the person who created an item, or an admin, may change or remove it. */
const owns = (me: Me, createdById: string) => me.isAdmin || me.id === createdById;
const people = (company: string) => prisma.hrUser.count({ where: { company, brokerProfile: null } });

export async function engageData(me: Me) {
  const company = me.company;
  const [anns, kudos, surveys, policies, headcount] = await Promise.all([
    prisma.hrAnnouncement.findMany({
      where: { company, OR: [{ status: "Published" }, { createdById: me.id }, ...(me.isAdmin ? [{ status: "Draft" }] : [])] },
      orderBy: { createdAt: "desc" }, take: 50,
      include: { reads: { select: { userId: true } } },
    }),
    prisma.hrKudos.findMany({ where: { company }, orderBy: { createdAt: "desc" }, take: 40, include: { likes: { select: { userId: true } } } }),
    prisma.hrSurvey.findMany({ where: { company }, orderBy: { createdAt: "desc" }, take: 12, include: { responses: { select: { voterHash: true, scores: true, comment: true, createdAt: true } } } }),
    prisma.hrPolicy.findMany({
      where: { company, OR: [{ status: "Published" }, { createdById: me.id }, ...(me.isAdmin ? [{ status: { in: ["Draft", "Retired"] } }] : [])] },
      orderBy: [{ kind: "asc" }, { title: "asc" }],
      select: { id: true, title: true, kind: true, version: true, summary: true, body: true, fileName: true, status: true, createdById: true, updatedByName: true, updatedAt: true, aiStatus: true, aiNote: true, acks: { select: { userId: true, version: true } } },
    }),
    people(company),
  ]);
  return {
    me: me.id,
    headcount,
    announcements: anns.map((a) => ({
      id: a.id, t: a.title, b: a.body, audience: a.audience, status: a.status, by: a.createdByName,
      d: (a.publishedAt || a.createdAt).toISOString(), read: a.reads.length, ack: a.reads.some((r) => r.userId === me.id), mine: owns(me, a.createdById),
    })),
    kudos: kudos.map((k) => ({
      id: k.id, to: k.toName, toEmp: k.toEmployee, from: k.fromName, value: k.value, txt: k.message, d: k.createdAt.toISOString(),
      likes: k.likes.length, liked: k.likes.some((l) => l.userId === me.id), mine: owns(me, k.fromUserId),
    })),
    surveys: surveys.map((s) => {
      const qs = (s.questions as { q: string; driver: string }[]) || [];
      const answers = s.responses.map((r) => (r.scores as number[]) || []);
      const avg = (i: number) => {
        const v = answers.map((a) => a[i]).filter((x) => typeof x === "number");
        return v.length ? Math.round((v.reduce((p, c) => p + c, 0) / v.length) * 10) / 10 : null;
      };
      return {
        id: s.id, title: s.title, status: s.status, by: s.createdByName, d: s.createdAt.toISOString(),
        closes: s.closesAt ? s.closesAt.toISOString().slice(0, 10) : "",
        questions: qs.map((q, i) => ({ q: q.q, driver: q.driver, avg: avg(i) })),
        responses: s.responses.length, answered: s.responses.some((r) => r.voterHash === voter(s.id, me.id)),
        // comments are shown without names or times, newest last, and only once 3 people have answered
        comments: s.responses.length >= 3 ? s.responses.map((r) => r.comment).filter(Boolean).sort() : [],
        mine: owns(me, s.createdById),
      };
    }),
    policies: policies.map((p) => ({
      id: p.id, title: p.title, kind: p.kind, version: p.version, summary: p.summary, body: p.body, file: p.fileName, status: p.status,
      by: p.updatedByName, updated: p.updatedAt.toISOString(),
      acked: p.acks.some((a) => a.userId === me.id && a.version === p.version),
      ackCount: new Set(p.acks.filter((a) => a.version === p.version).map((a) => a.userId)).size,
      mine: owns(me, p.createdById),
      ai: p.aiStatus, aiNote: p.aiNote, // NUI-32: is Hupi able to answer from it?
    })),
  };
}

/* ---------- announcements ---------- */
export async function announce(me: Me, input: { title: string; body: string; audience: string; draft: boolean }) {
  const a = await prisma.hrAnnouncement.create({
    data: { company: me.company, title: input.title, body: input.body, audience: input.audience || "Everyone", status: input.draft ? "Draft" : "Published",
      publishedAt: input.draft ? null : new Date(), createdById: me.id, createdByName: me.name },
  });
  return a.id;
}
async function myAnnouncement(me: Me, id: string) {
  const a = await prisma.hrAnnouncement.findFirst({ where: { id, company: me.company } });
  if (!a) throw new EngageError("Announcement not found.", 404);
  return a;
}
export async function setAnnouncement(me: Me, id: string, status: "Published" | "Archived") {
  const a = await myAnnouncement(me, id);
  if (!owns(me, a.createdById)) throw new EngageError("Only the author or an admin can change this announcement.", 403);
  await prisma.hrAnnouncement.update({ where: { id }, data: { status, publishedAt: status === "Published" && !a.publishedAt ? new Date() : a.publishedAt } });
}
export async function markRead(me: Me, id: string) {
  const a = await myAnnouncement(me, id);
  if (a.status !== "Published") throw new EngageError("This announcement is not published.");
  await prisma.hrAnnouncementRead.upsert({ where: { announcementId_userId: { announcementId: id, userId: me.id } }, create: { announcementId: id, userId: me.id }, update: {} });
}

/* ---------- recognition ---------- */
export async function giveKudos(me: Me, input: { toEmployee: string; toName: string; value: string; message: string }) {
  const k = await prisma.hrKudos.create({ data: { company: me.company, toEmployee: input.toEmployee, toName: input.toName, value: input.value, message: input.message, fromUserId: me.id, fromName: me.name } });
  return k.id;
}
export async function toggleLike(me: Me, id: string) {
  const k = await prisma.hrKudos.findFirst({ where: { id, company: me.company }, select: { id: true } });
  if (!k) throw new EngageError("Recognition not found.", 404);
  const del = await prisma.hrKudosLike.deleteMany({ where: { kudosId: id, userId: me.id } });
  if (!del.count) await prisma.hrKudosLike.create({ data: { kudosId: id, userId: me.id } });
}
export async function removeKudos(me: Me, id: string) {
  const k = await prisma.hrKudos.findFirst({ where: { id, company: me.company } });
  if (!k) throw new EngageError("Recognition not found.", 404);
  if (!owns(me, k.fromUserId)) throw new EngageError("Only the sender or an admin can remove this.", 403);
  await prisma.hrKudos.delete({ where: { id } });
}

/* ---------- pulse surveys ---------- */
export async function createSurvey(me: Me, input: { title: string; questions: { q: string; driver: string }[]; closes: string }) {
  const s = await prisma.hrSurvey.create({
    data: { company: me.company, title: input.title, questions: input.questions, closesAt: input.closes ? new Date(input.closes + "T23:59:59Z") : null, createdById: me.id, createdByName: me.name },
  });
  return s.id;
}
export async function answerSurvey(me: Me, id: string, scores: number[], comment: string) {
  const s = await prisma.hrSurvey.findFirst({ where: { id, company: me.company } });
  if (!s) throw new EngageError("Survey not found.", 404);
  if (s.status !== "Open" || (s.closesAt && s.closesAt < new Date())) throw new EngageError("This survey is closed.");
  const qs = (s.questions as unknown[]) || [];
  if (scores.length !== qs.length || scores.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) throw new EngageError("Answer every question with 1 to 5.");
  try {
    await prisma.hrSurveyResponse.create({ data: { surveyId: id, voterHash: voter(id, me.id), scores, comment } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new EngageError("You have already answered this survey.", 409);
    throw e;
  }
}
export async function closeSurvey(me: Me, id: string, open: boolean) {
  const s = await prisma.hrSurvey.findFirst({ where: { id, company: me.company } });
  if (!s) throw new EngageError("Survey not found.", 404);
  if (!owns(me, s.createdById)) throw new EngageError("Only the author or an admin can change this survey.", 403);
  await prisma.hrSurvey.update({ where: { id }, data: { status: open ? "Open" : "Closed", ...(open ? { closesAt: null } : {}) } });
}

/* ---------- policies and SOPs ---------- */
export const MAX_FILE = 5 * 1024 * 1024;
export const FILE_TYPES: Record<string, string> = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", txt: "text/plain" };
type PolicyInput = { title: string; kind: "Policy" | "SOP"; version: string; summary: string; body: string; draft: boolean; file?: { name: string; data: Buffer } | null };
export async function savePolicy(me: Me, id: string | null, input: PolicyInput) {
  const file = input.file ? { fileName: input.file.name, fileType: FILE_TYPES[input.file.name.split(".").pop()!.toLowerCase()], fileData: new Uint8Array(input.file.data) } : {};
  const data = { title: input.title, kind: input.kind, version: input.version || "1.0", summary: input.summary, body: input.body, status: input.draft ? "Draft" : "Published", updatedByName: me.name, ...file };
  if (!id) {
    const created = (await prisma.hrPolicy.create({ data: { ...data, company: me.company, createdById: me.id } })).id;
    queueIndex(created); // NUI-32: Hupi re-reads the policy in the background
    return created;
  }
  const p = await prisma.hrPolicy.findFirst({ where: { id, company: me.company }, select: { createdById: true } });
  if (!p) throw new EngageError("Document not found.", 404);
  if (!owns(me, p.createdById)) throw new EngageError("Only the author or an admin can change this document.", 403);
  await prisma.hrPolicy.update({ where: { id }, data });
  queueIndex(id); // NUI-32
  return id;
}
export async function retirePolicy(me: Me, id: string) {
  const p = await prisma.hrPolicy.findFirst({ where: { id, company: me.company }, select: { createdById: true } });
  if (!p) throw new EngageError("Document not found.", 404);
  if (!owns(me, p.createdById)) throw new EngageError("Only the author or an admin can retire this document.", 403);
  await prisma.hrPolicy.update({ where: { id }, data: { status: "Retired" } });
  queueIndex(id); // NUI-32: removes it from Hupi's search
}
export async function ackPolicy(me: Me, id: string) {
  const p = await prisma.hrPolicy.findFirst({ where: { id, company: me.company, status: "Published" }, select: { version: true } });
  if (!p) throw new EngageError("Document not found.", 404);
  await prisma.hrPolicyAck.upsert({
    where: { policyId_userId_version: { policyId: id, userId: me.id, version: p.version } },
    create: { policyId: id, userId: me.id, userName: me.name, version: p.version }, update: {},
  });
}
export async function policyFile(me: Me, id: string) {
  const p = await prisma.hrPolicy.findFirst({ where: { id, company: me.company }, select: { fileName: true, fileType: true, fileData: true, status: true, createdById: true } });
  if (!p || !p.fileData || (p.status !== "Published" && !owns(me, p.createdById))) throw new EngageError("File not found.", 404);
  return { name: p.fileName, type: p.fileType || "application/octet-stream", data: p.fileData };
}
export async function policyAcks(me: Me, id: string) {
  const p = await prisma.hrPolicy.findFirst({ where: { id, company: me.company }, select: { version: true, acks: { orderBy: { ackedAt: "desc" }, select: { userName: true, version: true, ackedAt: true } } } });
  if (!p) throw new EngageError("Document not found.", 404);
  return p.acks.filter((a) => a.version === p.version).map((a) => ({ name: a.userName, at: a.ackedAt.toISOString() }));
}
