// NUI-9: new expense claim (one line) for an employee; it waits for approval as a draft.
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayActFor } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { createClaim } from "@/lib/expenses";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = { employee: text(b.employee), expense_type: text(b.expense_type), amount: Number(b.amount), date: text(b.date, 10), description: text(b.description, 1000) };
  if (!input.employee || !input.expense_type) return apiError("Choose the employee and the category.");
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1e8) return apiError("Enter the amount.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return apiError("Choose the date of the expense.");
  if (!input.description) return apiError("Say what the expense was for.");
  try {
    if (!(await mayActFor(user, input.employee))) return forbidden("You can raise a claim only for yourself."); // NUI-47
    return NextResponse.json({ id: await createClaim(input) }, { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses/claims]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
