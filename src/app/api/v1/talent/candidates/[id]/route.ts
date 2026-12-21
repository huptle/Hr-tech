// NUI-8: one candidate with interviews and recent history (candidate drawer).
import { apiAccess } from "@/lib/access"; // NUI-47
import { NextResponse } from "next/server";
import { scopeFromUser } from "@/lib/hr-scope";
import { candidateDetail } from "@/lib/talent";
import { talentFail } from "../../_shared";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiAccess("view"); // NUI-47
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  try {
    return NextResponse.json(await candidateDetail(id, scopeFromUser(user)));
  } catch (err) {
    return talentFail(err, "/candidates/id");
  }
}
