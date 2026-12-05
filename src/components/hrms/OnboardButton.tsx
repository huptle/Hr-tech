"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Send, ExternalLink } from "lucide-react";

export function OnboardButton({
  candidateId,
  initialEmployeeId,
  hrmsPublicUrl,
}: {
  candidateId: string;
  initialEmployeeId?: string;
  hrmsPublicUrl: string;
}) {
  const [employeeId, setEmployeeId] = useState<string | undefined>(initialEmployeeId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleOnboard() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hrms/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        employeeId?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.employeeId) {
        setError(data?.error || "Sync failed");
        return;
      }
      setEmployeeId(data.employeeId);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  if (employeeId) {
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-full">
          <CheckCircle2 size={13} />
          Synced ({employeeId})
        </span>
        <a
          href={`${hrmsPublicUrl}/hr-desk`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-accent hover:underline inline-flex items-center gap-1"
        >
          View <ExternalLink size={11} />
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleOnboard}
        disabled={loading}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-bold hover:opacity-95 disabled:opacity-60 transition"
      >
        {loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
        {loading ? "Syncing..." : "Send to HR Desk"}
      </button>
      {error && <span className="text-[11px] text-rose-500 font-medium">{error}</span>}
    </div>
  );
}
