// NUI-4: Leave for the new UI: list (requests, balances, holidays, types) and apply.
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayActFor, sees, visibleEmployees } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { LEAVE_FILE_TYPES, applyLeave, attachLeaveFile, listLeave } from "@/lib/leave";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function fail(err: unknown): NextResponse {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/leave]", err);
  return apiError("Something went wrong.", 500);
}

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    // NUI-47: employees see their own requests, managers also their team's, HR and Admin everyone's
    const [data, scope] = await Promise.all([listLeave(user.email), visibleEmployees(user)]);
    return NextResponse.json({ ...data, leaves: data.leaves.filter((l) => sees(scope, l.emp)) });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = {
    employee: text(b.employee),
    leave_type: text(b.leave_type),
    from_date: text(b.from_date, 10),
    to_date: text(b.to_date, 10),
    reason: text(b.reason, 1000),
    half_day: b.half_day === true || b.half_day === "on",
  };
  if (!input.employee) return apiError("Choose the employee.");
  if (!input.leave_type) return apiError("Choose the leave type.");
  if (!DATE.test(input.from_date) || !DATE.test(input.to_date)) return apiError("Choose the dates.");
  if (input.to_date < input.from_date) return apiError("The end date is before the start date.");
  if (input.half_day && input.from_date !== input.to_date) return apiError("A half day must start and end on the same date.");
  // NUI-48: optional supporting document (medical certificate, manager's approval email), PDF or image, up to 5 MB
  let file: { name: string; data: Buffer } | null = null;
  const f = b.file as { name?: unknown; data?: unknown } | null | undefined;
  if (f && typeof f === "object") {
    const name = text(f.name, 120).replace(/[^\w .()-]/g, "_");
    if (!LEAVE_FILE_TYPES[name.split(".").pop()?.toLowerCase() || ""]) return apiError("Attach a PDF or an image (JPG or PNG).");
    const data = Buffer.from(typeof f.data === "string" ? f.data : "", "base64");
    if (!data.length || data.length > 5 * 1024 * 1024) return apiError("The document must be under 5 MB.");
    file = { name, data };
  }
  try {
    if (!(await mayActFor(user, input.employee))) return forbidden("You can apply for leave only for yourself."); // NUI-47
    const leave = await applyLeave(input);
    let fileError = "";
    if (file) {
      try { await attachLeaveFile(leave.id, file); leave.file = file.name; }
      catch (err) { console.error("[api/v1/leave] attach failed", err); fileError = "The request was sent, but the document could not be attached."; }
    }
    return NextResponse.json({ leave, fileError }, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
