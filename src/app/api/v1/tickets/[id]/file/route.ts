// NUI-23: open the ticket file attached to a ticket claim.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { ticketFile } from "@/lib/tickets";

export const dynamic = "force-dynamic";

async function getHandler(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  try {
    const f = await ticketFile(id);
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
    console.error("[api/v1/tickets/file]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
