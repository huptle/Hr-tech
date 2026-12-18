// NUI-2: server-side client for the Frappe HR backend (HR Desk on 8091).
// Runs only on the server. The API key never reaches the browser.
import "server-only";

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
export async function getList<T>(doctype: string, opts: { fields: string[]; filters?: unknown[]; orFilters?: unknown[]; orderBy?: string; limit?: number }): Promise<T[]> {
  const p = new URLSearchParams({
    fields: JSON.stringify(opts.fields),
    limit_page_length: String(opts.limit ?? 0),
  });
  if (opts.filters) p.set("filters", JSON.stringify(opts.filters));
  if (opts.orFilters) p.set("or_filters", JSON.stringify(opts.orFilters)); // NUI-10: match any of these
  if (opts.orderBy) p.set("order_by", opts.orderBy);
  const json = await call<{ data?: T[] }>(`/api/resource/${encodeURIComponent(doctype)}?${p.toString()}`);
  return json.data ?? [];
}

/** POST /api/resource/<doctype> to create a record. */
export async function insertDoc<T>(doctype: string, doc: Record<string, unknown>): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}`, { method: "POST", body: JSON.stringify(doc) });
  return json.data;
}

// NUI-4: more calls used by Leave.
/** GET /api/resource/<doctype>/<name> */
export async function getDoc<T>(doctype: string, name: string): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`);
  return json.data;
}

/** PUT /api/resource/<doctype>/<name>. Setting docstatus 1 submits the document. */
export async function updateDoc<T>(doctype: string, name: string, changes: Record<string, unknown>): Promise<T> {
  const json = await call<{ data: T }>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify(changes) });
  return json.data;
}

/** GET /api/method/<dotted.path>?args (whitelisted read-only methods). */
export async function callGet<T>(method: string, args: Record<string, string> = {}): Promise<T> {
  const json = await call<{ message: T }>(`/api/method/${method}?${new URLSearchParams(args).toString()}`);
  return json.message;
}

// NUI-6: delete a draft (used to reject a draft request).
export async function deleteDoc(doctype: string, name: string): Promise<void> {
  await call<unknown>(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, { method: "DELETE" });
}

// NUI-7: POST to a whitelisted method (e.g. run_doc_method), and raw file download (payslip PDF).
export async function callPost<T>(method: string, args: Record<string, unknown>, timeoutMs = 60000): Promise<T> {
  const json = await call<{ message: T }>(`/api/method/${method}`, { method: "POST", body: JSON.stringify(args) }, timeoutMs);
  return json.message;
}

// NUI-7b: run_doc_method also returns the changed doc in `docs`; Frappe does not save it, so callers save what they need.
export async function runDocMethod<D>(dt: string, dn: string, method: string, timeoutMs = 120000): Promise<{ message: unknown; doc: D | null }> {
  const json = await call<{ message?: unknown; docs?: D[] }>(`/api/method/run_doc_method`, { method: "POST", body: JSON.stringify({ dt, dn, method }) }, timeoutMs);
  return { message: json.message, doc: json.docs?.[0] ?? null };
}

export async function getFile(path: string): Promise<{ body: ArrayBuffer; type: string }> {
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
export async function uploadFile(doctype: string, docname: string, file: { name: string; type: string; data: Buffer }): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.data)], { type: file.type }), file.name);
  form.append("doctype", doctype);
  form.append("docname", docname);
  form.append("is_private", "1");
  const json = await call<{ message?: { file_url?: string } }>("/api/method/upload_file", { method: "POST", body: form }, 60000);
  return json.message?.file_url || "";
}
