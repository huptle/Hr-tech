/**
 * Bridge client for the Huptle Frappe HRMS / HR Desk service (port 8091).
 */

export interface HrmsStatus {
  connected: boolean;
  apiConfigured: boolean;
  publicUrl: string;
  internalUrl: string;
  pingOk: boolean;
  error?: string;
}

export interface HrmsStats {
  employees: number;
  openLeaves: number;
  jobOffers: number;
  salarySlips: number;
  defaultCompany: string;
}

export interface HrmsOnboardResult {
  ok: boolean;
  employeeId?: string;
  alreadyExisted?: boolean;
  error?: string;
}

export function getHrmsPublicUrl(): string {
  return process.env.NEXT_PUBLIC_HRMS_URL || process.env.HRMS_PUBLIC_URL || "http://187.127.133.225:8091";
}

export function getHrmsInternalUrl(): string {
  return process.env.HRMS_INTERNAL_URL || getHrmsPublicUrl();
}

function getHrmsAuthHeader(): string | null {
  const key = process.env.HRMS_API_KEY?.trim();
  const secret = process.env.HRMS_API_SECRET?.trim();
  if (!key || !secret) return null;
  return `token ${key}:${secret}`;
}

async function frappeFetch<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const internalUrl = getHrmsInternalUrl();
  const auth = getHrmsAuthHeader();
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (auth) {
    headers.set("Authorization", auth);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${internalUrl}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => null)) as T & { exception?: string; _server_messages?: string } | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json?.exception || `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: json ?? undefined };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Unreachable",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkHrmsStatus(): Promise<HrmsStatus> {
  const publicUrl = getHrmsPublicUrl();
  const internalUrl = getHrmsInternalUrl();
  const apiConfigured = Boolean(getHrmsAuthHeader());

  const res = await frappeFetch<{ message?: string }>("/api/method/ping");
  if (!res.ok) {
    return {
      connected: false,
      apiConfigured,
      publicUrl,
      internalUrl,
      pingOk: false,
      error: res.error,
    };
  }

  const pingOk = res.data?.message === "pong";
  return {
    connected: pingOk,
    apiConfigured,
    publicUrl,
    internalUrl,
    pingOk,
  };
}

async function getFrappeCount(doctype: string, filters?: Record<string, string>): Promise<number> {
  const params = new URLSearchParams({ doctype });
  if (filters) {
    params.set("filters", JSON.stringify(filters));
  }
  const res = await frappeFetch<{ message?: number }>(`/api/method/frappe.client.get_count?${params.toString()}`);
  return typeof res.data?.message === "number" ? res.data.message : 0;
}

export async function fetchHrmsStats(): Promise<HrmsStats | null> {
  if (!getHrmsAuthHeader()) return null;

  const [employees, openLeaves, jobOffers, salarySlips, companiesRes] = await Promise.all([
    getFrappeCount("Employee"),
    getFrappeCount("Leave Application", { status: "Open" }),
    getFrappeCount("Job Offer"),
    getFrappeCount("Salary Slip"),
    frappeFetch<{ data?: Array<{ name: string }> }>("/api/resource/Company?limit_page_length=1"),
  ]);

  const defaultCompany = companiesRes.data?.data?.[0]?.name || "Huptle";
  return {
    employees,
    openLeaves,
    jobOffers,
    salarySlips,
    defaultCompany,
  };
}

export async function findHrmsEmployeesByEmails(emails: string[]): Promise<Record<string, string>> {
  if (!getHrmsAuthHeader() || emails.length === 0) return {};

  const res = await frappeFetch<{ data?: Array<{ name: string; personal_email?: string; company_email?: string }> }>(
    `/api/resource/Employee?fields=${encodeURIComponent(JSON.stringify(["name", "personal_email", "company_email"]))}&limit_page_length=500`
  );

  const map: Record<string, string> = {};
  for (const emp of res.data?.data || []) {
    if (emp.personal_email) map[emp.personal_email.toLowerCase()] = emp.name;
    if (emp.company_email) map[emp.company_email.toLowerCase()] = emp.name;
  }
  return map;
}

export async function syncCandidateToHrms(input: {
  name: string;
  email: string;
  phone?: string | null;
  designation?: string | null;
}): Promise<HrmsOnboardResult> {
  if (!getHrmsAuthHeader()) {
    return { ok: false, error: "HRMS API credentials are not configured on this server." };
  }

  const existingMap = await findHrmsEmployeesByEmails([input.email]);
  const existingId = existingMap[input.email.toLowerCase()];
  if (existingId) {
    return { ok: true, employeeId: existingId, alreadyExisted: true };
  }

  const companiesRes = await frappeFetch<{ data?: Array<{ name: string }> }>("/api/resource/Company?limit_page_length=1");
  const company = companiesRes.data?.data?.[0]?.name || "Huptle";

  const parts = input.name.trim().split(/\s+/);
  const firstName = parts[0] || input.name;
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : undefined;
  const today = new Date().toISOString().slice(0, 10);

  const payload: Record<string, unknown> = {
    first_name: firstName,
    ...(lastName ? { last_name: lastName } : {}),
    personal_email: input.email,
    ...(input.phone ? { cell_number: input.phone } : {}),
    gender: "Prefer not to say",
    date_of_birth: "1995-01-01",
    date_of_joining: today,
    status: "Active",
    company,
  };

  const created = await frappeFetch<{ data?: { name: string } }>("/api/resource/Employee", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!created.ok || !created.data?.data?.name) {
    return {
      ok: false,
      error: created.error || "Failed to create Employee in HR Desk",
    };
  }

  return {
    ok: true,
    employeeId: created.data.data.name,
    alreadyExisted: false,
  };
}
