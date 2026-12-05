import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncCandidateToHrms } from "@/lib/hrms";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await requireUser();
  if (user.isBroker) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { candidateId?: string } | null;
  const candidateId = body?.candidateId?.trim();
  if (!candidateId) {
    return NextResponse.json({ error: "candidateId is required" }, { status: 400 });
  }

  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    include: { job: { select: { id: true, title: true } } },
  });

  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  const result = await syncCandidateToHrms({
    name: candidate.name,
    email: candidate.email,
    phone: candidate.phone,
    designation: candidate.job?.title,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error || "Failed to sync to HR Desk" }, { status: 502 });
  }

  if (!result.alreadyExisted) {
    await prisma.activity.create({
      data: {
        tag: "HRMS Sync",
        what: `Onboarded ${candidate.name} to HR Desk (${result.employeeId})`,
        actorId: user.id,
        candidateId: candidate.id,
        jobId: candidate.jobId,
      },
    });
  }

  return NextResponse.json(result);
}
