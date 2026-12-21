// NUI-57: company separation. Huptle HRMS serves many customer companies from one HR backend, so every call to the
// HR backend made for a signed-in person is held to that person's company (HrUser.company = a Company in the HR
// backend):
//   - lists get a company filter (or, for records without a company field, a filter on the company's employees)
//   - a single record from another company is "not found"
//   - new records are created only in the person's own company, for its own employees
// This happens in one place (frappe.ts), so a screen that forgets a filter still cannot show another company's data.
//
// Every /api/v1 route is wrapped with withTenant(), which finds the signed-in person's company before the route
// runs. Calls made outside a signed-in request (pre-boarding links, background jobs) are not held to a company;
// they work from their own tokens and records.
import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { getCurrentUser } from "@/lib/auth";

export type Tenant = { company: string; email: string; setup?: boolean };
const store = new AsyncLocalStorage<Tenant | null>();

/** The company of the person this request is for, or null outside a signed-in request. */
export const tenant = (): Tenant | null => store.getStore() ?? null;

/** NUI-58: company setup by the platform team: not held to a company, and uses the HR backend's setup key
 *  (HRMS_SETUP_API_KEY / HRMS_SETUP_API_SECRET), which may create companies and accounts. */
export const runAsSetup = <T>(fn: () => T): T => store.run({ company: "", email: "", setup: true }, fn);

/** Run fn with a company held (used by withTenant, and by scripts that act for one company). */
export const runAsCompany = <T>(t: Tenant | null, fn: () => T): T => store.run(t, fn);

/** Wrap a route handler: everything it does in the HR backend is held to the signed-in person's company.
 *  The wrapped handler keeps its exact type, so Next.js sees the same route signature. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withTenant<F extends (...args: any[]) => Promise<Response> | Response>(handler: F): F {
  const wrapped = async (...args: Parameters<F>) => {
    const user = await getCurrentUser().catch(() => null);
    const t = user && !user.isBroker ? { company: (user.company || "").trim(), email: user.email } : null;
    return store.run(t, () => handler(...args));
  };
  return wrapped as unknown as F;
}
