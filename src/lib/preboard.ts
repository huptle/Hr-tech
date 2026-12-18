// NUI-22: pre-boarding. HR sends a new joiner a one-time link; the joiner fills in contact, address, emergency
// contact and bank details, which are written straight to their employee record in Frappe HR.
// Nothing the joiner types is stored on the Huptle server; only the link state and which sections were filled.
import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getDoc, updateDoc } from "@/lib/frappe";
import { mailConfigured, sendPreboardEmail } from "@/lib/mailer";
import type { CurrentUser } from "@/lib/auth";

export class PreboardError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
type Me = Pick<CurrentUser, "id" | "name" | "company">;
const DAYS = 14;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const linkFor = (origin: string, t: string) => `${(process.env.APP_PUBLIC_URL || origin).replace(/\/$/, "")}/hrms-app/preboard.html?t=${t}`;
const status = (p: { submittedAt: Date | null; revokedAt: Date | null; expiresAt: Date }) =>
  p.submittedAt ? "Submitted" : p.revokedAt ? "Cancelled" : p.expiresAt < new Date() ? "Expired" : "Waiting";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Emp = { name: string; employee_name: string; first_name: string; company: string; date_of_joining: string; personal_email: string | null; cell_number: string | null; status: string };

export async function listPreboards(me: Me) {
  const rows = await prisma.hrPreboard.findMany({ where: { company: me.company }, orderBy: { createdAt: "desc" }, take: 300 });
  const seen = new Set<string>(); // newest link per employee only
  return rows.filter((r) => (seen.has(r.emp) ? false : (seen.add(r.emp), true))).map((r) => ({
    id: r.id, emp: r.emp, empName: r.empName, email: r.email, status: status(r), sent: r.createdAt.toISOString(), expires: r.expiresAt.toISOString(),
    submitted: r.submittedAt ? r.submittedAt.toISOString() : "", filled: r.filled ? r.filled.split(",") : [], by: r.createdByName,
  }));
}

/** Create (or replace) the link for an employee, email it when possible, and return it so HR can also share it by hand. */
export async function createPreboard(me: Me, input: { emp: string; email: string }, origin: string) {
  let emp: Emp;
  try { emp = await getDoc<Emp>("Employee", input.emp); } catch { throw new PreboardError("Employee not found in the HR backend.", 404); }
  const email = (input.email || emp.personal_email || "").trim().toLowerCase();
  if (email && !EMAIL.test(email)) throw new PreboardError("Enter a valid personal email.");
  const now = new Date();
  await prisma.hrPreboard.updateMany({ where: { company: me.company, emp: emp.name, submittedAt: null, revokedAt: null }, data: { revokedAt: now } });
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now.getTime() + DAYS * 864e5);
  const row = await prisma.hrPreboard.create({ data: { company: me.company, emp: emp.name, empName: emp.employee_name, email, tokenHash: hash(token), expiresAt: expires, createdById: me.id, createdByName: me.name } });
  const link = linkFor(origin, token);
  let emailed = false, emailError = "";
  if (email && mailConfigured()) {
    const joining = emp.date_of_joining ? new Date(emp.date_of_joining + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
    try { await sendPreboardEmail({ to: email, name: emp.first_name || emp.employee_name, company: emp.company, joining, link, sender: `${me.name}, ${emp.company}`, expires }); emailed = true; }
    catch (err) { console.error("[preboard] email failed", err); emailError = "The email could not be sent. Share the link instead."; }
  }
  return { id: row.id, link, email, emailed, emailError, mailConfigured: mailConfigured() };
}

export async function cancelPreboard(me: Me, id: string) {
  const r = await prisma.hrPreboard.findFirst({ where: { id, company: me.company } });
  if (!r) throw new PreboardError("Link not found.", 404);
  if (r.submittedAt) throw new PreboardError("The details have already been submitted.", 409);
  await prisma.hrPreboard.update({ where: { id }, data: { revokedAt: new Date() } });
}

async function live(token: string) {
  const r = token ? await prisma.hrPreboard.findUnique({ where: { tokenHash: hash(token) } }) : null;
  if (!r) throw new PreboardError("This link is not valid.", 404);
  const s = status(r);
  if (s === "Submitted") throw new PreboardError("Thanks, your details have already been sent. Contact HR if something needs to change.", 410);
  if (s === "Cancelled") throw new PreboardError("This link was replaced or cancelled. Ask HR for a new one.", 410);
  if (s === "Expired") throw new PreboardError("This link has expired. Ask HR for a new one.", 410);
  return r;
}

/** What the joiner sees when the link opens: whose record this is (no stored personal details are sent back). */
export async function peekPreboard(token: string) {
  const r = await live(token);
  const e = await getDoc<Emp>("Employee", r.emp);
  return { name: e.first_name || e.employee_name, company: e.company, joining: e.date_of_joining, sender: r.createdByName, email: r.email };
}

const s = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const PHONE = /^\+?[\d\s-]{7,20}$/;

/** Check what the joiner sent and turn it into Employee field values. Empty answers leave the record as it is. */
export function preboardFields(b: Record<string, unknown>) {
  const f: Record<string, string> = {};
  const err = (m: string) => { throw new PreboardError(m); };
  const email = s(b.personal_email, 160).toLowerCase(); if (email) { if (!EMAIL.test(email)) err("Enter a valid personal email."); f.personal_email = email; }
  const phone = s(b.cell_number, 20); if (phone) { if (!PHONE.test(phone)) err("Enter a valid mobile number."); f.cell_number = phone; }
  const cur = s(b.current_address, 500); if (cur) f.current_address = cur;
  const perm = s(b.permanent_address, 500); if (perm) f.permanent_address = perm;
  const blood = s(b.blood_group, 3); if (blood) { if (!BLOOD.includes(blood)) err("Choose a blood group from the list."); f.blood_group = blood; }
  const ec = s(b.person_to_be_contacted), ep = s(b.emergency_phone_number, 20), er = s(b.relation, 60);
  if (ec || ep) { if (!ec || !PHONE.test(ep)) err("Enter the emergency contact's name and a valid phone number."); f.person_to_be_contacted = ec; f.emergency_phone_number = ep; if (er) f.relation = er; }
  const bank = s(b.bank_name), ac = s(b.bank_ac_no, 30).replace(/\s+/g, ""), ifsc = s(b.ifsc_code, 11).toUpperCase();
  if (bank || ac || ifsc) {
    if (!bank || !/^\d{6,18}$/.test(ac) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) err("Enter the bank name, a 6 to 18 digit account number and a valid IFSC code.");
    if (s(b.bank_ac_no_confirm, 30).replace(/\s+/g, "") !== ac) err("The account numbers do not match.");
    Object.assign(f, { bank_name: bank, bank_ac_no: ac, ifsc_code: ifsc, salary_mode: "Bank" });
  }
  const pan = s(b.pan_number, 10).toUpperCase(); if (pan) { if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) err("Enter a valid PAN, for example ABCDE1234F."); f.pan_number = pan; }
  if (!Object.keys(f).length) err("Fill in at least one section.");
  const sections = [
    (f.personal_email || f.cell_number) && "Contact", (f.current_address || f.permanent_address) && "Address", f.person_to_be_contacted && "Emergency contact",
    f.bank_ac_no && "Bank", f.pan_number && "PAN", f.blood_group && "Blood group",
  ].filter(Boolean) as string[];
  return { fields: f, sections };
}

export async function submitPreboard(token: string, body: Record<string, unknown>) {
  const r = await live(token);
  const { fields, sections } = preboardFields(body);
  await updateDoc("Employee", r.emp, fields);
  await prisma.hrPreboard.update({ where: { id: r.id }, data: { submittedAt: new Date(), filled: sections.join(",") } });
  return { sections };
}
