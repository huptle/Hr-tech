// NUI-9: new travel request (one leg), with an optional travel advance.
import { withTenant } from "@/lib/tenant";
import { apiAccess, forbidden, mayActFor } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { createTrip } from "@/lib/expenses";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const input = {
    employee: text(b.employee), travel_type: b.travel_type === "International" ? "International" : "Domestic", purpose: text(b.purpose),
    from: text(b.from), to: text(b.to), mode: ["Flight", "Train", "Taxi", "Rented Car"].includes(text(b.mode)) ? text(b.mode) : "",
    depart: text(b.depart, 10), back: text(b.back, 10), advance: Number(b.advance) || 0,
  };
  if (!input.employee || !input.purpose) return apiError("Choose the traveller and the purpose.");
  if (!input.from || !input.to) return apiError("Enter where the trip starts and ends.");
  if (!DATE.test(input.depart) || (input.back && !DATE.test(input.back))) return apiError("Choose the travel dates.");
  if (input.back && input.back < input.depart) return apiError("The return date is before the departure date.");
  if (input.advance < 0 || input.advance > 1e7) return apiError("Enter a valid advance amount.");
  try {
    if (!(await mayActFor(user, input.employee))) return forbidden("You can raise a trip only for yourself."); // NUI-47
    return NextResponse.json({ id: await createTrip(input) }, { status: 201 });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses/trips]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const POST = withTenant(postHandler);
