// NUI-8: shared helpers for the talent endpoints.
import "server-only";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { TalentError } from "@/lib/talent";

export const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Keep the HR portal's pages in step with changes made from the new UI. */
export function refreshPortal(jobId?: string) {
  revalidatePath("/");
  revalidatePath("/jobs");
  revalidatePath("/shortlist");
  revalidatePath("/schedule");
  if (jobId) revalidatePath(`/jobs/${jobId}`);
}

export function talentFail(err: unknown, where: string): NextResponse {
  if (err instanceof TalentError) return apiError(err.message, err.status);
  console.error(`[api/v1/talent${where}]`, err);
  return apiError("Something went wrong.", 500);
}
