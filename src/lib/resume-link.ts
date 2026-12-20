import crypto from "crypto";

// NUI-30: resume files on the apply portal are private. Links shown to HR are signed with the shared
// CANDIDATE_SYNC_SECRET (or RESUME_LINK_SECRET) and stop working after an hour.

const TTL_SECONDS = 60 * 60;

export function signResumeUrl(url: string): string {
  const key = process.env.RESUME_LINK_SECRET?.trim() || process.env.CANDIDATE_SYNC_SECRET?.trim();
  const m = /\/api\/resumes\/([^/?#]+)$/.exec(url.split("?")[0]);
  if (!key || !m) return url;
  const name = decodeURIComponent(m[1]);
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const sig = crypto.createHmac("sha256", key).update(`resume:${name}:${exp}`).digest("hex");
  return `${url.split("?")[0]}?exp=${exp}&sig=${sig}`;
}
