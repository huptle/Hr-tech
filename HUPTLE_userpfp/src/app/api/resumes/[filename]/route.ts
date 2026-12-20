import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { RESUMES_DIR } from "@/lib/storage";
import { verifyResumeLink } from "@/lib/resume-link";
import { getAuthenticatedCandidateEmail } from "@/lib/candidate-auth";
import { getProfileByEmail } from "@/server/services/profile.service";

export const runtime = "nodejs";

// NUI-30: resumes are private. Allowed: a signed, unexpired link from the HR portal, or the signed-in
// candidate opening their own resume. Everyone else gets 404 (so file names can't be probed).
async function allowed(req: NextRequest, filename: string): Promise<boolean> {
  const q = req.nextUrl.searchParams;
  if (verifyResumeLink(filename, q.get("exp"), q.get("sig"))) return true;
  const email = getAuthenticatedCandidateEmail(req);
  if (!email) return false;
  try {
    const profile = await getProfileByEmail(email);
    const own = String(profile?.resume_url ?? profile?.resumeUrl ?? "");
    return own.split("?")[0].endsWith(`/${filename}`);
  } catch {
    return false;
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  // Prevent path traversal
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return new NextResponse("Invalid filename", { status: 400 });
  }

  if (!(await allowed(req, filename))) {
    return new NextResponse("Resume not found", { status: 404 });
  }

  const filePath = path.join(RESUMES_DIR, filename);

  try {
    const fileBuffer = await fs.readFile(filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === "ENOENT") {
      return new NextResponse("Resume not found", { status: 404 });
    }
    return new NextResponse("Internal server error", { status: 500 });
  }
}
