// NUI-23: travel tickets. GET lists tickets (checked against the entitlement rules) and the rules;
// POST {action: "new" | "decide", ...}. Rules are saved through /api/v1/develop (kind "ticketrule").
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction } from "@/lib/access"; // NUI-47
import { FrappeError } from "@/lib/frappe";
import { decideClaim } from "@/lib/expenses";
import { CLASSES, TICKET_TYPES, createTicket, ticketsData } from "@/lib/tickets";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/tickets]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await ticketsData(user));
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { new: "self", decide: "approve" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  try {
    if (b.action === "new") {
      const mode = text(b.mode, 10), cls = text(b.cls, 30), fare = Number(b.fare);
      const input = { employee: text(b.employee, 40), from: text(b.from, 60).replace(/·/g, ""), to: text(b.to, 60).replace(/·/g, ""), mode, cls, date: text(b.date, 10), fare };
      if (!input.employee || !input.from || !input.to) return apiError("Choose the employee and enter the route.");
      if (!CLASSES[mode] || !CLASSES[mode].includes(cls)) return apiError("Choose the mode and class of travel.");
      if (!DATE.test(input.date)) return apiError("Choose the travel date.");
      if (!Number.isFinite(fare) || fare <= 0 || fare > 1e7) return apiError("Enter the fare.");
      let file: { name: string; data: Buffer } | null = null;
      const f = b.file as { name?: unknown; data?: unknown } | null | undefined;
      if (f && typeof f === "object") {
        const name = text(f.name, 120).replace(/[^\w .()-]/g, "_");
        if (!TICKET_TYPES[name.split(".").pop()?.toLowerCase() || ""]) return apiError("Upload the ticket as a PDF or an image.");
        const data = Buffer.from(typeof f.data === "string" ? f.data : "", "base64");
        if (!data.length || data.length > 5 * 1024 * 1024) return apiError("The ticket file must be under 5 MB.");
        file = { name, data };
      }
      return NextResponse.json(await createTicket({ ...input, fare: Math.round(fare * 100) / 100, file }), { status: 201 });
    }
    if (b.action === "decide") {
      if (!text(b.id, 40)) return apiError("Choose the ticket.");
      await decideClaim(text(b.id, 40), b.approve === true, { name: user.name, email: user.email });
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
