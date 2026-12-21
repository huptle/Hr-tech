// NUI-2: server-side client for the Frappe HR backend (HR Desk on 8091).
// Runs only on the server. The API key never reaches the browser.
import "server-only";

import { tenant } from "@/lib/tenant";

export class FrappeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function baseUrl(): string {
  // NUI-2: no hard-coded server address; set HRMS_INTERNAL_URL in .env
  const url = process.env.HRMS_INTERNAL_URL?.trim();
  if (!url) throw new FrappeError("HR backend is not configured (HRMS_INTERNAL_URL).", 503);
  return url.replace(/\/$/, "");
}

function authHeader(): string {
  // NUI-58: company setup uses its own key (a user allowed to create companies and accounts), only during setup
  if (tenant()?.setup) {
    const k = process.env.HRMS_SETUP_API_KEY?.trim(), s = process.env.HRMS_SETUP_API_SECRET?.trim();
    if (!k || !s) throw new FrappeError("Company setup is not configured on this server (HRMS_SETUP_API_KEY / HRMS_SETUP_API_SECRET).", 503);
    return `token ${k}:${s}`;
  }
  const key = process.env.HRMS_API_KEY?.trim();
  const secret = process.env.HRMS_API_SECRET?.trim();
  if (!key || !secret) throw new FrappeError("HR backend is not configured (HRMS_API_KEY / HRMS_API_SECRET).", 503);
  return `token ${key}:${secret}`;
}

export function frappeConfigured(): boolean {
  return Boolean(process.env.HRMS_INTERNAL_URL?.trim() && process.env.HRMS_API_KEY?.trim() && process.env.HRMS_API_SECRET?.trim());
}

/** Pull a readable message out of a Frappe error response. */
function frappeMessage(json: unknown, status: number): string {
  const j = (json ?? {}) as { _server_messages?: string; message?: string; exception?: string; exc_type?: string };
  try {
    if (j._server_messages) {
      const list = JSON.parse(j._server_messages) as string[];
      const first = list.map((m) => {
        try { return (JSON.parse(m) as { message?: string }).message ?? m; } catch { return m; }
      })[0];
      if (first) return String(first).replace(/<[^>]+>/g, "");
    }
  } catch { /* fall through */ }
  if (j.exception) return String(j.exception).split("\n")[0].replace(/^[\w.]+:\s*/, "");
  if (typeof j.message === "string") return j.message;
  return `HR backend error (HTTP ${status})`;
}

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", authHeader());
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json"); // NUI-23: uploads set their own

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, { ...init, headers, cache: "no-store", signal: controller.signal });
  } catch (err) {
    throw new FrappeError(err instanceof Error && err.name === "AbortError" ? "HR backend timed out." : "HR backend is not reachable.", 502);
  } finally {
    clearTimeout(timer);
  }
  const json = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) throw new FrappeError(frappeMessage(json, res.status), res.status === 403 ? 403 : res.status === 404 ? 404 : res.status >= 500 ? 502 : 400);
  return json as T;
}

/** GET /api/resource/<doctype> list. limit 0 = all rows. */
type ListOpts = { fields: string[]; filters?: unknown[]; orFilters?: unknown[]; orderBy?: string; limit?: number };
async function rawList<T>(doctype: string, opts: ListOpts): Promise<T[]> {
  const p = new URLSearchParams({
    fields: JSON.stringify(opts.fields),
    limit_page_length: String(opts.limit ?? 0),
  });
  if (opts.filters) p.set("filters", JSON.stringify(opts.filters));
  if (opts.orFilters) p.set("or_filters", JSON.stringify(opts.orFilters)); // NUI-10: match any of these
  if (opts.orderBy) p.set("order_by", opts.orderBy);
  // NUI-57: a company filter on employee ids can be long; long lists go by POST so the URL stays short
  if (p.toString().length > 3500) {
    const json = await call<{ message?: T[] }>("/api/method/frappe.client.get_list", { method: "POST", body: JSON.stringify({
      doctype, fields: opts.fields, filters: opts.filters, or_filters: opts.orFilters, order_by: opts.orderBy, limit_page_length: opts.limit ?? 0,
    }) });
    return json.message ?? [];
  }
  const json = await call<{ data?: T[] }>(`/api/resource/${encodeURIComponent(doctype)}?${p.toString()}`);
  return json.data ?? [];
}

/** POST /api/resource/<doctype> to create a record. */
async function rawInsert<T>(doctype: string, doc: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}`, { method: "POST", body: JSON.stringify(doc) }, timeoutMs);
  return json.data;
}

// NUI-4: more calls used by Leave.
/** GET /api/resource/<doctype>/<name> */
async function rawGet<T>(doctype: string, name: string): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`);
  return json.data;
}

/** PUT /api/resource/<doctype>/<name>. Setting docstatus 1 submits the document. */
async function rawUpdate<T>(doctype: string, name: string, changes: Record<string, unknown>): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify(changes) });
  return json.data;
}

/** GET /api/method/<dotted.path>?args (whitelisted read-only methods). */
async function rawCallGet<T>(method: string, args: Record<string, string> = {}): Promise<T> {
  const json = await call<{ message: T }>(`/api/method/${method}?${new URLSearchParams(args).toString()}`);
  return json.message;
}

// NUI-6: delete a draft (used to reject a draft request).
async function rawDelete(doctype: string, name: string): Promise<void> {
  await call<unknown>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: "DELETE" });
}

// NUI-7: POST to a whitelisted method (e.g. run_doc_method), and raw file download (payslip PDF).
async function rawCallPost<T>(method: string, args: Record<string, unknown>, timeoutMs = 60000): Promise<T> {
  const json = await call<{ message: T }>(`/api/method/${method}`, { method: "POST", body: JSON.stringify(args) }, timeoutMs);
  return json.message;
}

// NUI-7b: run_doc_method also returns the changed doc in `docs`; Frappe does not save it, so callers save what they need.
async function rawRunDocMethod<D>(dt: string, dn: string, method: string, timeoutMs = 120000): Promise<{ message: unknown; doc: D | null }> {
  const json = await call<{ message?: unknown; docs?: D[] }>(`/api/method/run_doc_method`, { method: "POST", body: JSON.stringify({ dt, dn, method }) }, timeoutMs);
  return { message: json.message, doc: json.docs?.[0] ?? null };
}

async function rawGetFile(path: string): Promise<{ body: ArrayBuffer; type: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(`${baseUrl()}${path}`, { headers: { Authorization: authHeader() }, cache: "no-store", signal: controller.signal });
    if (!res.ok) throw new FrappeError(`HR backend could not make the file (HTTP ${res.status}).`, res.status === 404 ? 404 : 502);
    return { body: await res.arrayBuffer(), type: res.headers.get("content-type") || "application/octet-stream" };
  } catch (err) {
    if (err instanceof FrappeError) throw err;
    throw new FrappeError("HR backend is not reachable.", 502);
  } finally {
    clearTimeout(timer);
  }
}

/** NUI-23: attach a file to a document (kept private in the HR backend). Returns the stored file's URL. */
async function rawUpload(doctype: string, docname: string, file: { name: string; type: string; data: Buffer }): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.data)], { type: file.type }), file.name);
  form.append("doctype", doctype);
  form.append("docname", docname);
  form.append("is_private", "1");
  const json = await call<{ message?: { file_url?: string } }>("/api/method/upload_file", { method: "POST", body: form }, 60000);
  return json.message?.file_url || "";
}

/* ---------- NUI-57: company separation ---------- */
// Every call made for a signed-in person (see tenant.ts) is held to that person's company. Which records belong to
// a company is read from each doctype's own fields: a "company" link, or else a link to an Employee.
type Meta = { company: boolean; employeeField: string | null };
const metas = new Map<string, Promise<Meta>>();
function meta(doctype: string): Promise<Meta> {
  let m = metas.get(doctype);
  if (!m) {
    m = call<{ docs?: { fields?: { fieldname: string; fieldtype: string; options?: string }[] }[] }>(`/api/method/frappe.desk.form.load.getdoctype?doctype=${encodeURIComponent(doctype)}`)
      .then((j) => {
        const fields = j.docs?.[0]?.fields || [];
        const links = (to: string) => fields.filter((f) => f.fieldtype === "Link" && f.options === to).map((f) => f.fieldname);
        const emp = links("Employee");
        return { company: links("Company").includes("company"), employeeField: emp.includes("employee") ? "employee" : emp[0] || null };
      });
    m.catch(() => metas.delete(doctype)); // try again next time
    metas.set(doctype, m);
  }
  return m;
}
const staff = new Map<string, { at: number; ids: Promise<Set<string>> }>();
/** Every employee of a company (also former ones, for old records), cached for a minute. */
export function employeesOf(company: string): Promise<Set<string>> {
  const hit = staff.get(company);
  if (hit && Date.now() - hit.at < 60_000) return hit.ids;
  const ids = rawList<{ name: string }>("Employee", { fields: ["name"], filters: [["company", "=", company]], limit: 0 }).then((r) => new Set(r.map((e) => e.name)));
  ids.catch(() => staff.delete(company));
  staff.set(company, { at: Date.now(), ids });
  return ids;
}
const notFound = () => new FrappeError("Not found.", 404);
function held(): string | null {
  const t = tenant();
  if (!t || t.setup) return null;
  if (!t.company) throw new FrappeError("Your account is not linked to a company yet. Ask your admin to set it up.", 403);
  return t.company;
}
async function scopeFilters(doctype: string, filters: unknown[] = []): Promise<unknown[]> {
  const co = held();
  if (!co) return filters;
  if (doctype === "Company") return [...filters, ["name", "=", co]];
  const m = await meta(doctype);
  if (m.company) return [...filters, ["company", "=", co]];
  if (m.employeeField) {
    const ids = [...(await employeesOf(co))];
    return [...filters, ids.length ? [m.employeeField, "in", ids] : ["name", "=", "__no_records__"]];
  }
  return filters; // shared lists such as leave types, skills, designations
}
async function checkDoc(doctype: string, doc: Record<string, unknown>) {
  const co = held();
  if (!co) return;
  if (doctype === "Company") { if (doc.name !== co) throw notFound(); return; }
  const m = await meta(doctype);
  if (m.company) { if (doc.company !== co) throw notFound(); return; }
  if (m.employeeField && doc[m.employeeField] && !(await employeesOf(co)).has(String(doc[m.employeeField]))) throw notFound();
}
async function checkNew(doctype: string, doc: Record<string, unknown>) {
  const co = held();
  if (!co) return;
  if (doctype === "Company") throw new FrappeError("Only the platform team can add a company.", 403);
  const m = await meta(doctype);
  if (m.company) {
    if (!doc.company) doc.company = co;
    else if (doc.company !== co) throw new FrappeError("You can only add records to your own company.", 403);
  }
  if (m.employeeField && doc[m.employeeField] && !(await employeesOf(co)).has(String(doc[m.employeeField]))) throw notFound();
  if (doctype === "Employee") staff.delete(co); // a new joiner belongs to the company from now on
}
async function checkEmployeeArg(args: Record<string, unknown>) {
  const co = held();
  if (co && typeof args.employee === "string" && !(await employeesOf(co)).has(args.employee)) throw notFound();
}

/** GET /api/resource/<doctype> list. limit 0 = all rows. Held to the signed-in person's company. */
export async function getList<T>(doctype: string, opts: ListOpts): Promise<T[]> {
  return rawList<T>(doctype, { ...opts, filters: await scopeFilters(doctype, opts.filters) });
}
/** POST /api/resource/<doctype> to create a record (in the signed-in person's company). */
export async function insertDoc<T>(doctype: string, doc: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  await checkNew(doctype, doc);
  return rawInsert<T>(doctype, doc, timeoutMs);
}
/** GET /api/resource/<doctype>/<name>; another company's record is "not found". */
export async function getDoc<T>(doctype: string, name: string): Promise<T> {
  const doc = await rawGet<T>(doctype, name);
  await checkDoc(doctype, doc as Record<string, unknown>);
  return doc;
}
/** PUT /api/resource/<doctype>/<name>. Setting docstatus 1 submits the document. */
export async function updateDoc<T>(doctype: string, name: string, changes: Record<string, unknown>): Promise<T> {
  if (tenant()) {
    await getDoc(doctype, name);
    if ("company" in changes && changes.company !== held()) throw new FrappeError("You can only keep records in your own company.", 403);
  }
  return rawUpdate<T>(doctype, name, changes);
}
/** GET /api/method/<dotted.path>?args (whitelisted read-only methods). */
export async function callGet<T>(method: string, args: Record<string, string> = {}): Promise<T> {
  await checkEmployeeArg(args);
  if (tenant() && args.dt && args.dn) await getDoc(args.dt, args.dn);
  return rawCallGet<T>(method, args);
}
export async function deleteDoc(doctype: string, name: string): Promise<void> {
  if (tenant()) await getDoc(doctype, name);
  return rawDelete(doctype, name);
}
export async function callPost<T>(method: string, args: Record<string, unknown>, timeoutMs = 60000): Promise<T> {
  await checkEmployeeArg(args);
  if (tenant() && typeof args.dt === "string" && typeof args.dn === "string") await getDoc(args.dt, args.dn);
  return rawCallPost<T>(method, args, timeoutMs);
}
export async function runDocMethod<D>(dt: string, dn: string, method: string, timeoutMs = 120000): Promise<{ message: unknown; doc: D | null }> {
  if (tenant()) await getDoc(dt, dn);
  return rawRunDocMethod<D>(dt, dn, method, timeoutMs);
}
/** A file from the HR backend: a document's print (checked like the document) or an attached file (the caller checks
 *  the document it is attached to first). */
export async function getFile(path: string): Promise<{ body: ArrayBuffer; type: string }> {
  if (tenant()) {
    const q = new URLSearchParams(path.split("?")[1] || "");
    if (q.get("doctype") && q.get("name")) await getDoc(q.get("doctype")!, q.get("name")!);
    else if (!/^\/(private\/)?files\//.test(path)) throw new FrappeError("Not allowed.", 403);
  }
  return rawGetFile(path);
}
/** NUI-23: attach a file to a document (kept private in the HR backend). Returns the stored file's URL. */
export async function uploadFile(doctype: string, docname: string, file: { name: string; type: string; data: Buffer }): Promise<string> {
  if (tenant()) await getDoc(doctype, docname);
  return rawUpload(doctype, docname, file);
}
