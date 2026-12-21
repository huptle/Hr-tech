// NUI-8: jobs (requisitions) and candidates for the new UI's Talent screens.
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { scopeFromUser } from "@/lib/hr-scope";
import { talentData } from "@/lib/talent";
import { talentFail } from "./_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiAccess("view"); // NUI-47
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await talentData(scopeFromUser(user)));
  } catch (err) {
    return talentFail(err, "");
  }
}
