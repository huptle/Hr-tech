import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { checkHrmsStatus } from "@/lib/hrms";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireUser();
  const status = await checkHrmsStatus();
  return NextResponse.json(status);
}
