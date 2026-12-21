// NUI-10: tick or untick a journey checklist item.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess } from "@/lib/access"; // NUI-47
import { FrappeError } from "@/lib/frappe";
import { setTask } from "@/lib/journeys";

export const dynamic = "force-dynamic";

async function postHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("edit");
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof b.done !== "boolean") return apiError("Say whether the item is done.");
  try {
    return NextResponse.json(await setTask(id, b.done));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/journeys/tasks]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
