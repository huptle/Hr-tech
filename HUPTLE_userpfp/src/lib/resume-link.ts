import crypto from "crypto";

// NUI-30: resume files are private. The HR portal hands out links signed with the shared
// CANDIDATE_SYNC_SECRET (or RESUME_LINK_SECRET) that stop working after a short time.

function secret(): string | null {
  return process.env.RESUME_LINK_SECRET?.trim() || process.env.CANDIDATE_SYNC_SECRET?.trim() || null;
}

function sign(name: string, exp: number, key: string): string {
  return crypto.createHmac("sha256", key).update(`resume:${name}:${exp}`).digest("hex");
}

export function verifyResumeLink(name: string, exp: string | null, sig: string | null): boolean {
  const key = secret();
  if (!key || !exp || !sig || !/^\d{9,12}$/.test(exp) || !/^[a-f0-9]{64}$/.test(sig)) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const want = Buffer.from(sign(name, Number(exp), key), "hex");
  const got = Buffer.from(sig, "hex");
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
