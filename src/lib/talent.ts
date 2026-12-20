// NUI-8: Talent acquisition for the new UI, on the existing recruiting data (Job, Candidate, InterviewSlot, Activity).
// Same access rules as the HR portal: admins see every job, other HR users only the jobs they created.
import "server-only";

import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity";
import { DEFAULT_SCREENING_QUESTIONS } from "@/lib/default-screening-questions";
import { candidateWhereOwned, jobWhereOwned, type HrScope } from "@/lib/hr-scope";
import { signResumeUrl } from "@/lib/resume-link";

export class TalentError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Pipeline columns in the new UI. */
export const STAGES = ["Applied", "Screening", "Interview", "Offer", "Hired"] as const;
export type Stage = (typeof STAGES)[number] | "Rejected";

/** Journey labels used by the HR portal, grouped into the new UI's stages. */
export function stageOf(journey: string): Stage {
  const j = journey.toLowerCase();
  if (j.includes("reject")) return "Rejected";
  if (j.includes("accepted") || j.includes("joined") || j.includes("hired") || j.includes("placement")) return "Hired";
  if (j.includes("offer") || j === "selected") return "Offer";
  if (j.startsWith("round") || j.includes("interview")) return "Interview";
  if (j.includes("shortlist") || j.includes("screen")) return "Screening";
  return "Applied";
}

/** Journey written when a candidate is moved to a stage in the new UI (labels the HR portal already understands). */
const JOURNEY: Record<Stage, string> = {
  Applied: "Applied", Screening: "Shortlisted", Interview: "Round 1", Offer: "Offer Sent", Hired: "Offer Accepted", Rejected: "Rejected",
};

const SOURCE: Record<string, string> = { direct: "Direct", broker: "Placement partner", partner: "Partner" };

function jobStatus(j: { status: string; approvalStatus: string }): string {
  if (j.approvalStatus === "pending_approval") return "Pending approval";
  if (j.approvalStatus === "rejected") return "Rejected";
  return j.status === "Live" ? "Open" : j.status;
}

export async function talentData(scope: HrScope) {
  const [jobs, cands] = await Promise.all([
    prisma.job.findMany({
      where: jobWhereOwned(scope),
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, dept: true, location: true, mode: true, status: true, approvalStatus: true, createdAt: true, brokerPosterId: true, _count: { select: { candidates: true } } },
    }),
    prisma.candidate.findMany({
      where: candidateWhereOwned(scope),
      orderBy: { updatedAt: "desc" },
      take: 2000,
      select: { id: true, name: true, email: true, phone: true, location: true, source: true, journey: true, rankScore: true, jobId: true, updatedAt: true, job: { select: { title: true } } },
    }),
  ]);
  return {
    stages: STAGES,
    reqs: jobs.map((j) => ({
      id: j.id, role: j.title, dept: j.dept, location: j.location, mode: j.mode, status: jobStatus(j),
      candidates: j._count.candidates, byPartner: !!j.brokerPosterId, created: j.createdAt.toISOString().slice(0, 10),
    })),
    candidates: cands.map((c) => ({
      id: c.id, name: c.name, email: c.email, phone: c.phone || "", location: c.location, jobId: c.jobId, role: c.job.title,
      source: SOURCE[c.source] || c.source, journey: c.journey, stage: stageOf(c.journey),
      score: c.rankScore == null ? null : Math.round(c.rankScore), updated: c.updatedAt.toISOString(),
    })),
  };
}

async function ownedCandidate(id: string, scope: HrScope) {
  const c = await prisma.candidate.findFirst({ where: { id, ...candidateWhereOwned(scope) }, select: { id: true, name: true, jobId: true, journey: true } });
  if (!c) throw new TalentError("Candidate not found.", 404);
  return c;
}

export async function candidateDetail(id: string, scope: HrScope) {
  await ownedCandidate(id, scope);
  const c = await prisma.candidate.findUniqueOrThrow({
    where: { id },
    select: {
      id: true, name: true, email: true, phone: true, location: true, journey: true, rankScore: true, resumeNotes: true, aiSummary: true,
      joiningAvailability: true, resumeUrl: true, source: true, job: { select: { title: true } },
      bookedSlots: { orderBy: { startsAt: "desc" }, take: 5, select: { id: true, startsAt: true, endsAt: true, mode: true } },
      activities: { orderBy: { createdAt: "desc" }, take: 15, select: { what: true, createdAt: true, tag: true } },
    },
  });
  return {
    id: c.id, name: c.name, email: c.email, phone: c.phone || "", location: c.location, role: c.job.title, source: SOURCE[c.source] || c.source,
    journey: c.journey, stage: stageOf(c.journey), score: c.rankScore == null ? null : Math.round(c.rankScore),
    resumeNotes: c.resumeNotes, aiSummary: c.aiSummary, joiningAvailability: c.joiningAvailability,
    resumeUrl: /^https:\/\//.test(c.resumeUrl) ? signResumeUrl(c.resumeUrl) : "", // NUI-30: signed, short-lived link
    interviews: c.bookedSlots.map((s) => ({ id: s.id, start: s.startsAt.toISOString(), end: s.endsAt.toISOString(), mode: s.mode })),
    activity: c.activities.map((a) => ({ what: a.what, at: a.createdAt.toISOString(), tag: a.tag })),
  };
}

export async function createRequisition(input: { title: string; dept: string; location: string; mode: string; description: string }, userId: string) {
  const job = await prisma.job.create({
    data: {
      title: input.title, dept: input.dept, location: input.location, mode: input.mode, description: input.description, status: "Live", createdById: userId,
      questions: { create: DEFAULT_SCREENING_QUESTIONS.map((text, order) => ({ order, text })) },
    },
    select: { id: true },
  });
  await logActivity({ tag: "job", what: `Posted a new job: ${input.title}.`, actorId: userId, jobId: job.id });
  return job.id;
}

/** Approve or reject a job posted by a placement partner (admin only; same as the HR portal's admin page). */
export async function decideRequisition(jobId: string, decision: "approved" | "rejected", admin: { id: string; name: string }) {
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { title: true, approvalStatus: true } });
  if (!job) throw new TalentError("Job not found.", 404);
  if (job.approvalStatus !== "pending_approval") throw new TalentError("This job is not waiting for approval.", 409);
  await prisma.job.update({ where: { id: jobId }, data: { approvalStatus: decision, status: decision === "approved" ? "Live" : "Draft" } });
  await logActivity({ tag: "job", what: `Admin ${admin.name} ${decision} partner job "${job.title}".`, actorId: admin.id, jobId });
}

export async function addCandidate(input: { jobId: string; name: string; email: string; phone: string; location: string; notes: string }, scope: HrScope) {
  const job = await prisma.job.findFirst({ where: { id: input.jobId, ...jobWhereOwned(scope) }, select: { id: true } });
  if (!job) throw new TalentError("Job not found.", 404);
  const exists = await prisma.candidate.findUnique({ where: { jobId_email: { jobId: input.jobId, email: input.email } }, select: { id: true } });
  if (exists) throw new TalentError("This candidate is already in the pipeline for this job.", 409);
  const c = await prisma.candidate.create({
    data: { jobId: input.jobId, name: input.name, email: input.email, phone: input.phone || null, location: input.location, resumeNotes: input.notes, status: "imported", journey: "Applied" },
    select: { id: true },
  });
  await logActivity({ tag: "new", what: `${input.name} was added to the pipeline.`, actorId: scope.userId, candidateId: c.id, jobId: input.jobId });
  return c.id;
}

function tagFor(stage: Stage) {
  return stage === "Hired" ? "hired" : stage === "Rejected" ? "rejected" : stage === "Interview" ? "interview" : "new";
}

export async function moveCandidate(id: string, stage: Stage, scope: HrScope) {
  const c = await ownedCandidate(id, scope);
  if (stageOf(c.journey) === stage) return;
  const journey = JOURNEY[stage];
  await prisma.candidate.update({ where: { id }, data: { journey } });
  await logActivity({ tag: tagFor(stage), what: `${c.name} moved to ${journey}.`, actorId: scope.userId, candidateId: id, jobId: c.jobId });
}

/** Book an HR interview slot for the candidate (InterviewSlot) and move them to the interview stage. */
export async function scheduleInterview(id: string, input: { start: Date; minutes: number; interviewer: string }, scope: HrScope) {
  const c = await ownedCandidate(id, scope);
  const endsAt = new Date(input.start.getTime() + input.minutes * 60000);
  await prisma.interviewSlot.create({ data: { jobId: c.jobId, startsAt: input.start, endsAt, mode: "hr", candidateId: id } });
  const toInterview = stageOf(c.journey) === "Applied" || stageOf(c.journey) === "Screening";
  await prisma.candidate.update({ where: { id }, data: { status: "scheduled", ...(toInterview ? { journey: "Round 1" } : {}) } });
  await logActivity({
    tag: "interview", actorId: scope.userId, candidateId: id, jobId: c.jobId,
    what: `${c.name} was scheduled for an interview${input.interviewer ? ` with ${input.interviewer}` : ""}.`,
  });
}

/** Record the offer (annual CTC, joining date) on the candidate's history and move them to the offer stage. */
export async function prepareOffer(id: string, input: { ctc: number; join: string }, scope: HrScope) {
  const c = await ownedCandidate(id, scope);
  await prisma.candidate.update({ where: { id }, data: { journey: "Offer Sent", joiningAvailability: input.join } });
  const ctc = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(input.ctc);
  await logActivity({ tag: "new", what: `Offer prepared for ${c.name}: ${ctc} a year, joining ${input.join}.`, actorId: scope.userId, candidateId: id, jobId: c.jobId });
}
