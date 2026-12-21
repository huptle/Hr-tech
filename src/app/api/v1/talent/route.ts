// NUI-8: jobs (requisitions) and candidates for the new UI's Talent screens.
import { withTenant } from "@/lib/tenant";
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { scopeFromUser } from "@/lib/hr-scope";
import { talentData } from "@/lib/talent";
import { talentFail } from "./_shared";

export const dynamic = "force-dynamic";

async function getHandler() {
  const user = await apiAccess("view"); // NUI-47
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await talentData(scopeFromUser(user)));
  } catch (err) {
    return talentFail(err, "");
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
