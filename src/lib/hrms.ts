/**
 * Bridge client for the Huptle Frappe HRMS / HR Desk service (port 8091).
 */

export interface HrmsStatus {
  connected: boolean;
  publicUrl: string;
  internalUrl: string;
  pingOk: boolean;
  error?: string;
}

export function getHrmsPublicUrl(): string {
  return process.env.NEXT_PUBLIC_HRMS_URL || process.env.HRMS_PUBLIC_URL || "http://187.127.133.225:8091";
}

export function getHrmsInternalUrl(): string {
  return process.env.HRMS_INTERNAL_URL || getHrmsPublicUrl();
}

export async function checkHrmsStatus(): Promise<HrmsStatus> {
  const publicUrl = getHrmsPublicUrl();
  const internalUrl = getHrmsInternalUrl();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${internalUrl}/api/method/ping`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        connected: false,
        publicUrl,
        internalUrl,
        pingOk: false,
        error: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json().catch(() => null)) as { message?: string } | null;
    const pingOk = data?.message === "pong";
    return {
      connected: pingOk,
      publicUrl,
      internalUrl,
      pingOk,
    };
  } catch (err) {
    return {
      connected: false,
      publicUrl,
      internalUrl,
      pingOk: false,
      error: err instanceof Error ? err.message : "Unreachable",
    };
  }
}
