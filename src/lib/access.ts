// NUI-47: who may see and do what, checked on the server for every /api/v1 call.
// Until now the role picker in the UI ("Viewing as") only shaped the screens; any signed-in user could call any API.
//
// Roles (HrUser.access): Admin, HR, Manager, Employee. Accounts created before NUI-47 have no access value yet:
// admins count as Admin and everyone else as HR, so nobody loses access on deploy. An admin sets the right role
// for each person under Platform > Users.
//
// The matrix is the same as the default one on Platform > Roles and access.
import "server-only";

import { NextResponse } from "next/server";
import { apiUser } from "@/lib/api-user";
import type { CurrentUser } from "@/lib/auth";
import { getList } from "@/lib/frappe";

export const ROLES = ["Admin", "HR", "Manager", "Employee"] as const;
export type Role = (typeof ROLES)[number];
export type Perm = "view" | "edit" | "payroll" | "approve" | "salary" | "export" | "admin";

const MATRIX: Record<Perm, Role[]> = {
  view: ["Admin", "HR", "Manager"],      // other employees' records, reports and analytics
  edit: ["Admin", "HR"],                 // add and change records, run cycles
  payroll: ["Admin"],                    // run payroll, pay claims
  approve: ["Admin", "HR", "Manager"],   // leave, claims, trips, attendance corrections
  salary: ["Admin", "HR"],               // everyone's pay and payslips
  export: ["Admin"],
  admin: ["Admin"],
};

export function roleOf(u: Pick<CurrentUser, "isAdmin"> & { access?: string | null }): Role {
  const a = (u.access || "").trim();
  if ((ROLES as readonly string[]).includes(a)) return a as Role;
  return u.isAdmin ? "Admin" : "HR";
}

export const can = (u: Pick<CurrentUser, "isAdmin"> & { access?: string | null }, p: Perm) => MATRIX[p].includes(roleOf(u));

export const permsOf = (u: Pick<CurrentUser, "isAdmin"> & { access?: string | null }) =>
  Object.fromEntries((Object.keys(MATRIX) as Perm[]).map((p) => [p, can(u, p)])) as Record<Perm, boolean>;

/** The signed-in user, or a 401/403 response. With a permission, people without it get 403. */
export async function apiAccess(perm?: Perm): Promise<CurrentUser | NextResponse> {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  if (perm && !can(user, perm)) {
    return NextResponse.json({ error: `Your role (${roleOf(user)}) cannot do this.` }, { status: 403 });
  }
  return user;
}

/* ---------- the employee record behind an account, and a manager's team ---------- */
type Emp = { name: string; company: string; reports_to: string | null };
const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 60_000;
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}

/** The active employee record for a sign-in email (user, work or personal email), or null. */
export function myEmployee(email: string): Promise<Emp | null> {
  return cached(`me:${email.toLowerCase()}`, async () => {
    for (const field of ["user_id", "company_email", "personal_email"]) {
      const rows = await getList<Emp>("Employee", { fields: ["name", "company", "reports_to"], filters: [[field, "=", email], ["status", "=", "Active"]], limit: 1 });
      if (rows[0]) return rows[0];
    }
    return null;
  });
}

/** Employees who report to this one directly. */
export function directReports(employee: string): Promise<string[]> {
  return cached(`team:${employee}`, async () =>
    (await getList<{ name: string }>("Employee", { fields: ["name"], filters: [["reports_to", "=", employee], ["status", "=", "Active"]], limit: 0 })).map((e) => e.name));
}

/**
 * Whose records this user may see: "all" for HR and Admin, otherwise their own employee id plus, for managers,
 * their direct reports.
 */
export async function visibleEmployees(u: CurrentUser): Promise<"all" | Set<string>> {
  const role = roleOf(u);
  if (role === "Admin" || role === "HR") return "all";
  const me = await myEmployee(u.email);
  if (!me) return new Set();
  const ids = new Set([me.name]);
  if (role === "Manager") for (const r of await directReports(me.name)) ids.add(r);
  return ids;
}

export const sees = (scope: "all" | Set<string>, employee: string) => scope === "all" || scope.has(employee);

/**
 * May this user decide (approve or reject) a request that belongs to `employee`?
 * Never their own; managers only for their direct reports; HR and Admin for anyone.
 */
export async function mayDecide(u: CurrentUser, employee: string): Promise<boolean> {
  if (!can(u, "approve")) return false;
  const me = await myEmployee(u.email);
  if (me && me.name === employee) return false;
  const role = roleOf(u);
  if (role === "Admin" || role === "HR") return true;
  return !!me && (await directReports(me.name)).includes(employee);
}

/** May this user create a request or record for `employee`? Themselves always; HR and Admin for anyone. */
export async function mayActFor(u: CurrentUser, employee: string): Promise<boolean> {
  if (can(u, "edit")) return true;
  const me = await myEmployee(u.email);
  return !!me && me.name === employee;
}

export const forbidden = (msg = "You can't see or change this.") => NextResponse.json({ error: msg }, { status: 403 });

/**
 * NUI-47: one rule per POST action: a permission, "self" (yourself, or anyone with edit access) or "team"
 * (yourself, a manager's direct reports, or anyone for HR and Admin).
 * Actions not listed are open to every signed-in user. Returns the 403 response to send, or null.
 */
export async function denyAction(u: CurrentUser, rules: Record<string, Perm | "self" | "team">, action: unknown, employee: unknown): Promise<NextResponse | null> {
  const need = rules[String(action)];
  if (!need) return null;
  if (need === "team") {
    const emp = typeof employee === "string" ? employee.trim() : "";
    return emp && !sees(await visibleEmployees(u), emp) ? forbidden("You can do this only for yourself or your team.") : null;
  }
  if (need === "self") {
    const emp = typeof employee === "string" ? employee.trim() : "";
    return emp && !(await mayActFor(u, emp)) ? forbidden("You can do this only for yourself.") : null;
  }
  return can(u, need) ? null : forbidden(`Your role (${roleOf(u)}) cannot do this.`);
}
