// NUI-8: jobs (requisitions) and candidates for the new UI's Talent screens.
import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api-user";
import { scopeFromUser } from "@/lib/hr-scope";
import { talentData } from "@/lib/talent";
import { talentFail } from "./_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await talentData(scopeFromUser(user)));
  } catch (err) {
    return talentFail(err, "");
  }
}
