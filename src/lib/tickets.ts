// NUI-23: travel ticket reimbursement with entitlement rules. A ticket is a Frappe HR Expense Claim (type Travel)
// whose line reads "Ticket · FROM to TO · Mode · Class · YYYY-MM-DD", with the ticket file attached to the claim.
// Entitlement rules (by designation) are kept on the Huptle server; every ticket is checked against them.
import "server-only";

import { prisma } from "@/lib/prisma";
import { FrappeError, getDoc, getFile, getList, uploadFile } from "@/lib/frappe";
import { createClaim } from "@/lib/expenses";
import type { CurrentUser } from "@/lib/auth";

type Me = Pick<CurrentUser, "company">;
export const CLASSES: Record<string, string[]> = {
  Air: ["Economy", "Premium economy", "Business"],
  Train: ["Sleeper", "3AC", "2AC", "1AC"],
  Bus: ["Non-AC", "AC", "Sleeper AC"],
};
export type TicketRule = { id: string; name: string; designations: string[]; air: string; train: string; bus: string; maxFare: number; tripsPerYear: number };
type Claim = { name: string; employee: string; employee_name: string; posting_date: string; total_claimed_amount: number; total_sanctioned_amount: number; approval_status: string; status: string; docstatus: number;
  expenses?: { description: string | null; amount: number }[] };
const PREFIX = "Ticket · ";

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

export async function ticketRules(me: Me): Promise<TicketRule[]> {
  const rows = await prisma.hrTalentRecord.findMany({ where: { company: me.company, kind: "ticketrule" }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => {
    const d = r.data as Record<string, unknown>;
    return { id: r.id, name: String(d.name || ""), designations: (d.designations as string[]) || [], air: String(d.air || ""), train: String(d.train || ""), bus: String(d.bus || ""), maxFare: Number(d.maxFare) || 0, tripsPerYear: Number(d.tripsPerYear) || 0 };
  });
}

/** The rule for a designation: one that names it, else the default (a rule with no designations). */
export const ruleFor = (rules: TicketRule[], designation: string) =>
  rules.find((r) => r.designations.some((d) => d.toLowerCase() === designation.toLowerCase())) || rules.find((r) => !r.designations.length) || null;

/** Problems with a ticket against the rule; an empty list means it is within entitlement. */
export function check(rule: TicketRule | null, t: { mode: string; cls: string; fare: number; tripNo: number }) {
  if (!rule) return ["No entitlement rule covers this designation"];
  const issues: string[] = [];
  const allowed = rule[t.mode.toLowerCase() as "air" | "train" | "bus"] || "";
  const ladder = CLASSES[t.mode] || [];
  if (!allowed) issues.push(`${t.mode} travel is not part of the entitlement`);
  else if (ladder.indexOf(t.cls) > ladder.indexOf(allowed)) issues.push(`${t.cls} is above the entitled ${allowed}`);
  if (rule.maxFare && t.fare > rule.maxFare) issues.push(`Fare is ₹${(t.fare - rule.maxFare).toLocaleString("en-IN")} above the ₹${rule.maxFare.toLocaleString("en-IN")} limit`);
  if (rule.tripsPerYear && t.tripNo > rule.tripsPerYear) issues.push(`Trip ${t.tripNo} of ${rule.tripsPerYear} allowed this year`);
  return issues;
}

const parse = (desc: string) => {
  const [, route = "", mode = "", cls = "", date = ""] = desc.split(" · ");
  const [from = "", to = ""] = route.split(" to ");
  return { from, to, mode, cls, date };
};

export async function ticketsData(me: Me) {
  const since = `${new Date().getUTCFullYear() - 1}-01-01`;
  const [rules, list, emps] = await Promise.all([
    ticketRules(me),
    getList<Claim>("Expense Claim", { fields: ["name", "employee", "employee_name", "posting_date", "total_claimed_amount", "total_sanctioned_amount", "approval_status", "status", "docstatus"],
      filters: [["docstatus", "!=", 2], ["posting_date", ">=", since], ["Expense Claim Detail", "description", "like", PREFIX + "%"]], orderBy: "posting_date desc", limit: 80 }),
    getList<{ name: string; designation: string | null }>("Employee", { fields: ["name", "designation"] }),
  ]);
  const files = list.length ? await getList<{ attached_to_name: string; file_name: string }>("File", { fields: ["attached_to_name", "file_name"], filters: [["attached_to_doctype", "=", "Expense Claim"], ["attached_to_name", "in", list.map((c) => c.name)]] }) : [];
  const docs = await mapLimit(list, 6, (c) => getDoc<Claim>("Expense Claim", c.name));
  const desig = Object.fromEntries(emps.map((e) => [e.name, e.designation || ""]));
  const rows = docs.map((c) => {
    const line = (c.expenses || []).find((e) => (e.description || "").startsWith(PREFIX));
    return { c, t: parse(line?.description || ""), fare: line?.amount ?? c.total_claimed_amount };
  });
  // trip number in the calendar year (rejected tickets do not count)
  const counted = rows.filter((r) => r.c.approval_status !== "Rejected").sort((a, b) => (a.t.date || a.c.posting_date).localeCompare(b.t.date || b.c.posting_date) || a.c.name.localeCompare(b.c.name));
  const tripNo = new Map<string, number>(), seen: Record<string, number> = {};
  for (const r of counted) { const k = `${r.c.employee}|${(r.t.date || r.c.posting_date).slice(0, 4)}`; seen[k] = (seen[k] || 0) + 1; tripNo.set(r.c.name, seen[k]); }
  return {
    classes: CLASSES,
    rules,
    tickets: rows.map(({ c, t, fare }) => {
      const designation = desig[c.employee] || "";
      const rule = ruleFor(rules, designation);
      const issues = c.approval_status === "Rejected" ? [] : check(rule, { mode: t.mode, cls: t.cls, fare, tripNo: tripNo.get(c.name) || 1 });
      return {
        id: c.name, emp: c.employee, empName: c.employee_name, designation, from: t.from, to: t.to, mode: t.mode, cls: t.cls, date: t.date, fare,
        file: files.find((f) => f.attached_to_name === c.name)?.file_name || "", rule: rule?.name || "", issues,
        status: c.docstatus === 0 ? (issues.length ? "Flagged" : "Pending") : c.approval_status === "Rejected" ? "Rejected" : c.status === "Paid" ? "Paid" : "Approved",
      };
    }),
  };
}

export const TICKET_TYPES: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
export async function createTicket(input: { employee: string; from: string; to: string; mode: string; cls: string; date: string; fare: number; file: { name: string; data: Buffer } | null }) {
  const id = await createClaim({ employee: input.employee, expense_type: "Travel", amount: input.fare, date: input.date, description: `${PREFIX}${input.from} to ${input.to} · ${input.mode} · ${input.cls} · ${input.date}` });
  if (input.file) {
    try { await uploadFile("Expense Claim", id, { name: input.file.name, type: TICKET_TYPES[input.file.name.split(".").pop()!.toLowerCase()], data: input.file.data }); }
    catch (err) { console.error("[tickets] upload failed", err); return { id, fileError: "The ticket was saved, but the file could not be attached. Try again from the HR backend." }; }
  }
  return { id, fileError: "" };
}

/** The ticket file attached to a ticket claim. */
export async function ticketFile(id: string) {
  await getDoc("Expense Claim", id); // NUI-57: the claim must be in your company
  const f = (await getList<{ file_url: string; file_name: string }>("File", { fields: ["file_url", "file_name"], filters: [["attached_to_doctype", "=", "Expense Claim"], ["attached_to_name", "=", id]], limit: 1 }))[0];
  if (!f || (!f.file_url.startsWith("/private/files/") && !f.file_url.startsWith("/files/"))) throw new FrappeError("No ticket file is attached.", 404);
  return { name: f.file_name, ...(await getFile(f.file_url)) };
}
