// NUI-12: HR helpdesk tickets. GET lists them; POST {action: "new" | "move", ...}.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { moveTicket, raiseTicket, serviceData } from "@/lib/insights";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/service]", err);
  return apiError("Something went wrong.", 500);
};

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await serviceData(user.email));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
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
