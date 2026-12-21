// NUI-15: personal invites. An admin invites an email; the person gets a one-time link (7 days) and sets their own password.
import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { mailConfigured, sendInviteEmail } from "@/lib/mailer";

export class InviteError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const DAYS = 7;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const linkFor = (origin: string, token: string) => `${(process.env.APP_PUBLIC_URL || origin).replace(/\/$/, "")}/hrms-app/invite.html?t=${token}`;

function status(i: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }) {
  if (i.acceptedAt) return "Joined";
  if (i.revokedAt) return "Cancelled";
  return i.expiresAt < new Date() ? "Expired" : "Pending";
}

export async function listInvites(company: string) {
  // NUI-57: only invites into this company (older invites have no company and belong to the first company)
  const all = (await prisma.hrInvite.findMany({ orderBy: { createdAt: "desc" }, take: 500 }) as (Awaited<ReturnType<typeof prisma.hrInvite.findMany>>[number] & { company?: string })[])
    .filter((i) => (i.company || "") === company || (!i.company && company === (process.env.HRMS_DEFAULT_COMPANY?.trim() || company)));
  // newest invite per email only (a resend replaces the older one)
  const seen = new Set<string>();
  const rows = all.filter((i) => (seen.has(i.email) ? false : (seen.add(i.email), true))).slice(0, 100);
  return rows.map((i) => ({ id: i.id, email: i.email, name: i.name, status: status(i), sentAt: i.createdAt, expiresAt: i.expiresAt, by: i.invitedByName }));
}

/** Create (or replace) the invite for an email and send it. Returns the link so the admin can also share it by hand. */
export async function invite(input: { email: string; name: string; access?: string; company?: string }, by: { id: string; name: string }, origin: string) {
  if (await prisma.hrUser.findUnique({ where: { email: input.email } })) throw new InviteError("This person already has an account.", 409);
  const now = new Date();
  // only one live link per email
  await prisma.hrInvite.updateMany({ where: { email: input.email, acceptedAt: null, revokedAt: null }, data: { revokedAt: now } });
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now.getTime() + DAYS * 864e5);
  const row = await prisma.hrInvite.create({
    data: { email: input.email, name: input.name, tokenHash: hash(token), invitedById: by.id, invitedByName: by.name, expiresAt: expires, access: input.access || "Employee", company: input.company || "" } as Parameters<typeof prisma.hrInvite.create>[0]["data"], // NUI-47, NUI-57
  });
  const link = linkFor(origin, token);
  let emailed = false, emailError = "";
  if (mailConfigured()) {
    try { await sendInviteEmail({ to: input.email, name: input.name, link, inviter: by.name, expires }); emailed = true; }
    catch (err) { console.error("[invites] email failed", err); emailError = "The email could not be sent. Share the link instead."; }
  }
  return { id: row.id, email: input.email, link, emailed, emailError, mailConfigured: mailConfigured() };
}

export async function resend(id: string, by: { id: string; name: string }, origin: string) {
  const old = await prisma.hrInvite.findUnique({ where: { id } });
  if (!old) throw new InviteError("Invite not found.", 404);
  if (old.acceptedAt) throw new InviteError("This person has already joined.", 409);
  const o = old as typeof old & { access?: string; company?: string };
  return invite({ email: old.email, name: old.name, access: o.access, company: o.company }, by, origin);
}

export async function cancel(id: string) {
  const row = await prisma.hrInvite.findUnique({ where: { id } });
  if (!row) throw new InviteError("Invite not found.", 404);
  if (row.acceptedAt) throw new InviteError("This person has already joined.", 409);
  if (!row.revokedAt) await prisma.hrInvite.update({ where: { id }, data: { revokedAt: new Date() } });
}

async function live(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new InviteError("This invite link is not valid.", 404);
  const row = await prisma.hrInvite.findUnique({ where: { tokenHash: hash(token) } });
  if (!row) throw new InviteError("This invite link is not valid.", 404);
  const s = status(row);
  if (s === "Joined") throw new InviteError("This invite has already been used. Sign in instead.", 410);
  if (s === "Cancelled") throw new InviteError("This invite was cancelled or replaced by a newer one. Ask for a new invite.", 410);
  if (s === "Expired") throw new InviteError("This invite has expired. Ask for a new invite.", 410);
  return row;
}

export async function peek(token: string) {
  const row = await live(token);
  return { email: row.email, name: row.name, by: row.invitedByName };
}

/** Accept: create the account with the role and company on the invite (NUI-47, NUI-57). Admin only for the first
 *  admin of a new company, invited by the platform team in the inviting admin's company and close the invite. */
export async function accept(token: string, input: { name: string; password: string }) {
  const row = await live(token);
  if (await prisma.hrUser.findUnique({ where: { email: row.email } })) throw new InviteError("An account with this email already exists. Sign in instead.", 409);
  const inviter = row.invitedById ? await prisma.hrUser.findUnique({ where: { id: row.invitedById }, select: { company: true } }) : null;
  const admin = inviter ?? (await prisma.hrUser.findFirst({ where: { isAdmin: true }, orderBy: { createdAt: "asc" }, select: { company: true } }));
  const r = (row as typeof row & { access?: string; company?: string });
  const company = r.company || admin?.company || "";
  const access = r.company && r.access === "Admin" ? "Admin" : ["HR", "Manager"].includes(String(r.access)) ? String(r.access) : "Employee";
  const [user] = await prisma.$transaction([
    prisma.hrUser.create({
      // NUI-47: the role chosen on the invite (Employee by default); an admin can change it later
      data: { name: input.name, email: row.email, passwordHash: await hashPassword(input.password), role: "Employee", designation: "", company, isAdmin: access === "Admin", access } as Parameters<typeof prisma.hrUser.create>[0]["data"],
      select: { id: true, email: true },
    }),
    prisma.hrInvite.update({ where: { id: row.id }, data: { acceptedAt: new Date() } }),
  ]);
  return user;
}

/** NUI-57: is this invite one of this company's? */
export async function inviteInCompany(id: string, company: string): Promise<boolean> {
  const row = (await prisma.hrInvite.findUnique({ where: { id } })) as (Awaited<ReturnType<typeof prisma.hrInvite.findUnique>> & { company?: string }) | null;
  if (!row) return false;
  return (row.company || "") === company || (!row.company && company === (process.env.HRMS_DEFAULT_COMPANY?.trim() || company));
}
