// NUI-51: how each employee works (On-site, Hybrid or Remote). Clock-in in Huptle is only for Remote employees;
// office attendance comes from the office (biometrics later). HR sets it on the employee's profile.
import "server-only";

import { prisma } from "@/lib/prisma";

export const MODES = ["On-site", "Hybrid", "Remote"] as const;
export type Mode = (typeof MODES)[number];
export const DEFAULT_MODE: Mode = "On-site";

/** Work mode of each listed employee in a company (missing ones are On-site). */
export async function workModes(company: string, employees?: string[]): Promise<Record<string, Mode>> {
  try {
    const rows = employees
      ? await prisma.$queryRaw<{ employee: string; mode: string }[]>`SELECT employee, mode FROM "EmployeeWorkMode" WHERE company = ${company} AND employee = ANY(${employees})`
      : await prisma.$queryRaw<{ employee: string; mode: string }[]>`SELECT employee, mode FROM "EmployeeWorkMode" WHERE company = ${company}`;
    return Object.fromEntries(rows.map((r) => [r.employee, ((MODES as readonly string[]).includes(r.mode) ? r.mode : DEFAULT_MODE) as Mode]));
  } catch (err) {
    console.error("[workmode] read", err);
    return {};
  }
}

export async function workModeOf(company: string, employee: string): Promise<Mode> {
  return (await workModes(company, [employee]))[employee] || DEFAULT_MODE;
}

export async function setWorkMode(company: string, employee: string, mode: Mode, by: string) {
  await prisma.$executeRaw`INSERT INTO "EmployeeWorkMode" (company, employee, mode, "updatedBy", "updatedAt") VALUES (${company}, ${employee}, ${mode}, ${by}, NOW())
    ON CONFLICT (company, employee) DO UPDATE SET mode = EXCLUDED.mode, "updatedBy" = EXCLUDED."updatedBy", "updatedAt" = NOW()`;
}
