// NUI-48: open the supporting document attached to a leave request (the employee, their manager, HR and Admin).
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, forbidden, sees, visibleEmployees } from "@/lib/access";
import { FrappeError, getDoc } from "@/lib/frappe";
import { leaveFile } from "@/lib/leave";

export const dynamic = "force-dynamic";

async function getHandler(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  try {
    const la = await getDoc<{ employee: string }>("Leave Application", id);
    if (!sees(await visibleEmployees(user), la.employee)) return forbidden();
    const f = await leaveFile(id);
    const safe = ["application/pdf", "image/png", "image/jpeg"].includes(f.type.split(";")[0]);
    return new NextResponse(f.body, {
      headers: {
        "Content-Type": safe ? f.type : "application/octet-stream",
        "Content-Disposition": `${safe ? "inline" : "attachment"}; filename="${f.name.replace(/[^\w .()-]/g, "_")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/leave/file]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
