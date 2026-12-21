// NUI-58: the platform team lists customer companies and sets up a new one in one step.
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { originOf } from "../../invites/_shared";
import { checkSetupInput, isPlatformAdmin, listCustomerCompanies, setupCompany } from "@/lib/company-setup";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function platform() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  if (!(await isPlatformAdmin(user))) return NextResponse.json({ error: "Only the platform team can do this." }, { status: 403 });
  return user;
}
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/platform/companies]", err);
  return apiError("Something went wrong.", 500);
};

export async function GET() {
  const user = await platform();
  if (user instanceof NextResponse) return user;
  try { return NextResponse.json({ companies: await listCustomerCompanies() }); } catch (err) { return fail(err); }
}

export async function POST(req: NextRequest) {
  const user = await platform();
  if (user instanceof NextResponse) return user;
  const input = checkSetupInput(((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>);
  if (typeof input === "string") return apiError(input);
  try { return NextResponse.json(await setupCompany(input, user, originOf(req)), { status: 201 }); } catch (err) { return fail(err); }
}
