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
    const [companies, departments, designations, genders, emails] = await Promise.all([
      listCompanies(),
      getList<{ name: string; company: string | null; is_group: number }>("Department", { fields: ["name", "company", "is_group"], orderBy: "name asc" }),
      getList<{ name: string }>("Designation", { fields: ["name"], orderBy: "name asc" }),
      getList<{ name: string }>("Gender", { fields: ["name"], orderBy: "name asc" }),
      // NUI-59: this company's employees, for its work locations and its usual work email domain
      getList<{ company_email: string | null; branch: string | null }>("Employee", { fields: ["company_email", "branch"], limit: 0 }),
    ]);
    // NUI-59: the company's usual work email domain, to suggest an address for a new employee
    const counts = new Map<string, number>();
    for (const e of emails) { const d = (e.company_email || "").split("@")[1]?.toLowerCase(); if (d && e.company_email && !/^(gmail|yahoo|outlook|hotmail|icloud|rediffmail)\./.test(d)) counts.set(d, (counts.get(d) || 0) + 1); }
    const emailDomain = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    return NextResponse.json({
      companies: companies.map((c) => c.name),
      departments: departments
        .filter((d) => !d.is_group)
        .map((d) => ({ value: d.name, label: stripAbbr(d.name, companies), company: d.company || "" })),
      designations: designations.map((d) => d.name),
      genders: genders.map((g) => g.name),
      branches: [...new Set(emails.map((e) => e.branch).filter(Boolean) as string[])].sort(),
      emailDomain,
    });
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/core/options]", err);
    return apiError("Something went wrong.", 500);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
