// NUI-10: tick or untick a journey checklist item.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { setTask } from "@/lib/journeys";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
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
