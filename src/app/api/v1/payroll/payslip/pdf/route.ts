// NUI-7: payslip PDF, made by the HR backend's print format and passed through (the API key stays on the server).
import { withTenant } from "@/lib/tenant";
import { apiAccess, can, forbidden, myEmployee } from "@/lib/access"; // NUI-47
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { FrappeError, getFile, getDoc } from "@/lib/frappe";

export const dynamic = "force-dynamic";

async function getHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) return apiError("Payslip id is required.");
  const format = process.env.HRMS_PAYSLIP_FORMAT?.trim() || "Salary Slip Standard";
  const q = new URLSearchParams({ doctype: "Salary Slip", name: id, format, no_letterhead: "0" });
  try {
    // NUI-47: your own payslip, or anyone's with salary access
    if (!can(user, "salary")) {
      const [slip, me] = await Promise.all([getDoc<{ employee: string }>("Salary Slip", id), myEmployee(user.email)]);
      if (!me || slip.employee !== me.name) return forbidden("You can open only your own payslips.");
    }
    const file = await getFile(`/api/method/frappe.utils.print_format.download_pdf?${q.toString()}`);
    if (!file.type.includes("pdf")) return apiError("The HR backend did not return a PDF.", 502);
    return new NextResponse(file.body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${id.replace(/[^\w.-]/g, "_")}.pdf"`, "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/payroll/payslip/pdf]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
