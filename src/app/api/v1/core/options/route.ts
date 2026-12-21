// NUI-2: dropdown values for Core HR forms (companies, departments, designations, genders).
import { withTenant } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError, getList } from "@/lib/frappe";
import { listCompanies, stripAbbr } from "@/lib/core-hr";

export const dynamic = "force-dynamic";

async function getHandler() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    const [companies, departments, designations, genders] = await Promise.all([
      listCompanies(),
      getList<{ name: string; company: string | null; is_group: number }>("Department", { fields: ["name", "company", "is_group"], orderBy: "name asc" }),
      getList<{ name: string }>("Designation", { fields: ["name"], orderBy: "name asc" }),
      getList<{ name: string }>("Gender", { fields: ["name"], orderBy: "name asc" }),
    ]);
    return NextResponse.json({
      companies: companies.map((c) => c.name),
      departments: departments
        .filter((d) => !d.is_group)
        .map((d) => ({ value: d.name, label: stripAbbr(d.name, companies), company: d.company || "" })),
      designations: designations.map((d) => d.name),
      genders: genders.map((g) => g.name),
    });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/core/options]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
