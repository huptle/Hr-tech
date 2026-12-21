// NUI-9: mark an approved claim as paid (cash Payment Entry). Admin only.
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { payClaim } from "@/lib/expenses";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("payroll"); // NUI-47
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  try {
    return NextResponse.json({ payment: await payClaim(id, user) });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses/claims/pay]", err);
    return apiError("Something went wrong.", 500);
  }
}
