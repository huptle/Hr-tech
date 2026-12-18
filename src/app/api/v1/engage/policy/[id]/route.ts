// NUI-19: download a policy or SOP file (GET), or list who acknowledged the current version (GET ?acks=1).
import { NextRequest, NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { EngageError, policyAcks, policyFile } from "@/lib/engage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  try {
    if (req.nextUrl.searchParams.get("acks")) return NextResponse.json({ acks: await policyAcks(user, id) });
    const f = await policyFile(user, id);
    return new NextResponse(Buffer.from(f.data), {
      headers: {
        "Content-Type": f.type,
        "Content-Disposition": `${f.type === "application/pdf" || f.type.startsWith("image/") ? "inline" : "attachment"}; filename="${f.name.replace(/"/g, "")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof EngageError) return apiError(err.message, err.status);
    console.error("[api/v1/engage/policy]", err);
    return apiError("Something went wrong.", 500);
  }
}
