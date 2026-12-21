// NUI-21: report library. GET lists the reports; GET ?id=<report>&from=YYYY-MM-DD&to=YYYY-MM-DD runs one.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { catalogue, runReport } from "@/lib/reports";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function getHandler(req: NextRequest) {
  const user = await apiAccess("view"); // NUI-47
  if (user instanceof NextResponse) return user;
  const q = req.nextUrl.searchParams;
  const id = q.get("id");
  if (!id) return NextResponse.json({ reports: catalogue() });
  const from = q.get("from") || "", to = q.get("to") || "";
  if (!DATE.test(from) || !DATE.test(to) || to < from) return apiError("Choose a valid period.");
  if ((Date.parse(to) - Date.parse(from)) / 864e5 > 400) return apiError("Choose a period of at most a year.");
  try {
    const r = await runReport(id, from, to);
    return r ? NextResponse.json(r) : apiError("Report not found.", 404);
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/reports]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
