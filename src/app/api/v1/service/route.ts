// NUI-12: HR helpdesk tickets. GET lists them; POST {action: "new" | "move", ...}.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, can, denyAction } from "@/lib/access"; // NUI-47
import { FrappeError } from "@/lib/frappe";
import { moveTicket, raiseTicket, serviceData } from "@/lib/insights";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/service]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    const d = await serviceData(user.email);
    // NUI-47: HR tickets can be confidential: only HR and Admin see everyone's, others only their own
    return NextResponse.json(can(user, "edit") ? d : { ...d, tickets: d.tickets.filter((t) => d.meId && t.emp === d.meId) });
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { new: "self", move: "edit" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  try {
    if (b.action === "new") {
      const input = { employee: text(b.employee), subject: text(b.subject), category: text(b.category), description: text(b.description, 4000) };
      if (!input.employee || !input.subject || !input.category) return apiError("Enter the subject, category and employee.");
      if (!input.description) return apiError("Describe the issue.");
      return NextResponse.json({ id: await raiseTicket(input) }, { status: 201 });
    }
    if (b.action === "move") {
      if (!text(b.id)) return apiError("Choose the ticket.");
      await moveTicket(text(b.id), text(b.status), user);
      return NextResponse.json({ ok: true });
    }
    return apiError("Unknown action.");
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
