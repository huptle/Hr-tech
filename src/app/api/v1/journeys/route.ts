// NUI-10: journeys (onboarding, probation, transfer, exit) with their checklists.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { apiAccess } from "@/lib/access"; // NUI-47
import { FrappeError } from "@/lib/frappe";
import { TYPES, listJourneys, startJourney, type JourneyType } from "@/lib/journeys";

export const dynamic = "force-dynamic";
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/journeys]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json({ types: TYPES, journeys: await listJourneys() });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess("edit");
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const employee = typeof b.employee === "string" ? b.employee.trim().slice(0, 140) : "";
  const type = (TYPES as readonly string[]).includes(String(b.type)) ? (b.type as JourneyType) : null;
  const due = typeof b.due === "string" ? b.due.trim() : "";
  const tasks = (Array.isArray(b.tasks) ? b.tasks : []).map((t) => String(t).trim().slice(0, 140)).filter(Boolean).slice(0, 30);
  if (!employee || !type) return apiError("Choose the employee and the journey type.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return apiError("Choose the target date.");
  if (!tasks.length) return apiError("Add at least one checklist item.");
  try {
    return NextResponse.json({ id: await startJourney({ employee, type, due, tasks }) }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
