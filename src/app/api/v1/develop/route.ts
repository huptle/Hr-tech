// NUI-20: people development records. GET loads everything for the company;
// POST {action: "save" | "status" | "remove", ...} makes one change.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction } from "@/lib/access"; // NUI-47
import { DevelopError, developData, removeRecord, saveRecord, setStatus } from "@/lib/develop";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof DevelopError) return apiError(err.message, err.status);
  console.error("[api/v1/develop]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await developData(user));
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { save: "edit", status: "edit", remove: "edit" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  try {
    switch (b.action) {
      case "save": {
        const id = await saveRecord(user, { kind: text(b.kind, 20), id: text(b.id, 40), emp: text(b.emp, 40), empName: text(b.empName), status: text(b.status, 20), data: b.data });
        return NextResponse.json({ id }, { status: b.id ? 200 : 201 });
      }
      case "status": {
        if (!text(b.id, 40)) return apiError("Choose the record.");
        await setStatus(user, text(b.id, 40), text(b.status, 20));
        return NextResponse.json({ ok: true });
      }
      case "remove": {
        if (!text(b.id, 40)) return apiError("Choose the record.");
        await removeRecord(user, text(b.id, 40));
        return NextResponse.json({ ok: true });
      }
      default:
        return apiError("Unknown action.");
    }
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
