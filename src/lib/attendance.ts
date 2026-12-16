// NUI-6: Time and attendance from Frappe HR, shaped for the new UI.
import "server-only";

import { FrappeError, deleteDoc, getDoc, getList, insertDoc, updateDoc } from "@/lib/frappe";
import { employeeForEmail } from "@/lib/leave";

const TZ = process.env.HRMS_TIME_ZONE?.trim() || "Asia/Kolkata";

/** Today (or a shifted day) as YYYY-MM-DD in the HR backend's time zone. */
export function dayInTz(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Monday of the week that contains `iso`. */
export function weekStart(iso: string): string { const d = new Date(iso + "T00:00:00Z"); return addDays(iso, -((d.getUTCDay() + 6) % 7)); }

type Checkin = { name: string; log_type: string | null; time: string };
type Attendance = { attendance_date: string; status: string };
type AttReq = { name: string; employee: string; employee_name: string; from_date: string; to_date: string; reason: string; explanation: string | null; docstatus: number };
type Assignment = { name: string; employee: string; shift_type: string; start_date: string; end_date: string | null };

const mins = (t: string) => { const [h, m] = t.slice(11, 16).split(":").map(Number); return h * 60 + m; };
const hm = (n: number) => `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, "0")}m`;

export async function attendanceData(email: string, week?: string) {
  const me = await employeeForEmail(email);
  const today = dayInTz();
  const from = dayInTz(-13);
  const ws = weekStart(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : today);
  const we = addDays(ws, 6);

  const [checkins, attendance, requests, shiftTypes, assignments] = await Promise.all([
    me ? getList<Checkin>("Employee Checkin", { fields: ["name", "log_type", "time"], filters: [["employee", "=", me.name], ["time", ">=", `${from} 00:00:00`]], orderBy: "time asc", limit: 500 }) : Promise.resolve([] as Checkin[]),
    me ? getList<Attendance>("Attendance", { fields: ["attendance_date", "status"], filters: [["employee", "=", me.name], ["attendance_date", ">=", from], ["docstatus", "=", 1]], limit: 100 }) : Promise.resolve([] as Attendance[]),
    getList<AttReq>("Attendance Request", { fields: ["name", "employee", "employee_name", "from_date", "to_date", "reason", "explanation", "docstatus"], filters: [["from_date", ">=", dayInTz(-90)]], orderBy: "from_date desc", limit: 300 }),
    getList<{ name: string; start_time: string; end_time: string }>("Shift Type", { fields: ["name", "start_time", "end_time"], orderBy: "start_time asc" }),
    getList<Assignment>("Shift Assignment", { fields: ["name", "employee", "shift_type", "start_date", "end_date"], filters: [["docstatus", "=", 1], ["status", "=", "Active"], ["start_date", "<=", we]], limit: 1000 }),
  ]);

  // Timesheet: first IN and last OUT per day, newest first
  const byDay = new Map<string, Checkin[]>();
  for (const c of checkins) { const d = c.time.slice(0, 10); byDay.set(d, [...(byDay.get(d) || []), c]); }
  const status = new Map(attendance.map((a) => [a.attendance_date, a.status]));
  const days = [...new Set([...byDay.keys(), ...status.keys()])].sort().reverse().map((d) => {
    const list = byDay.get(d) || [];
    const ins = list.filter((c) => c.log_type !== "OUT"), outs = list.filter((c) => c.log_type === "OUT");
    const first = ins[0]?.time, last = outs[outs.length - 1]?.time;
    return { date: d, in: first ? first.slice(11, 16) : "", out: last ? last.slice(11, 16) : "", worked: first && last && mins(last) > mins(first) ? hm(mins(last) - mins(first)) : "", status: status.get(d) || "" };
  });
  const todays = byDay.get(today) || [];
  const lastToday = todays[todays.length - 1];
  const clockedInAt = lastToday && lastToday.log_type !== "OUT" ? lastToday.time : null;

  return {
    meId: me?.name ?? null,
    today,
    clockedInAt,
    days,
    requests: requests.map((r) => ({ id: r.name, emp: r.employee, empName: r.employee_name, from: r.from_date, to: r.to_date, reason: r.reason, explanation: r.explanation || "", status: r.docstatus === 1 ? "Approved" : r.docstatus === 2 ? "Cancelled" : "Pending" })),
    roster: {
      weekStart: ws,
      shiftTypes,
      assignments: assignments.filter((a) => !a.end_date || a.end_date >= ws).map((a) => ({ id: a.name, emp: a.employee, shift: a.shift_type, from: a.start_date, to: a.end_date })),
    },
  };
}

/** Clock in or out for the signed-in user's own employee record (time is set by the HR backend). */
export async function checkin(email: string, logType: "IN" | "OUT") {
  const me = await employeeForEmail(email);
  if (!me) throw new FrappeError("Your sign-in email is not on an employee record, so you cannot clock in.", 400);
  const doc = await insertDoc<Checkin>("Employee Checkin", { employee: me.name, log_type: logType, device_id: "Huptle web" });
  return { time: doc.time, logType: doc.log_type };
}

export async function requestCorrection(input: { employee: string; from_date: string; to_date: string; reason: string; explanation: string }) {
  const emp = await getDoc<{ name: string; company: string }>("Employee", input.employee);
  const doc = await insertDoc<AttReq>("Attendance Request", { employee: emp.name, company: emp.company, from_date: input.from_date, to_date: input.to_date, reason: input.reason, explanation: input.explanation });
  return doc.name;
}

/** Approve = submit (Frappe then marks attendance). Reject = remove the draft, after noting who rejected it. */
export async function decideCorrection(id: string, approve: boolean, by: { name: string; email: string }) {
  const r = await getDoc<AttReq>("Attendance Request", id);
  if (r.docstatus !== 0) throw new FrappeError("This request has already been decided.", 409);
  const me = await employeeForEmail(by.email);
  if (me && me.name === r.employee) throw new FrappeError("You cannot decide on your own request.", 403);
  if (approve) {
    await updateDoc("Attendance Request", id, { docstatus: 1 });
    try { await insertDoc("Comment", { comment_type: "Comment", reference_doctype: "Attendance Request", reference_name: id, content: `Approved by ${by.name} (${by.email}) in Huptle.` }); } catch { /* decision stands */ }
  } else {
    await deleteDoc("Attendance Request", id);
  }
}

export async function assignShift(input: { employee: string; shift_type: string; start_date: string; end_date: string }) {
  const emp = await getDoc<{ name: string; company: string }>("Employee", input.employee);
  const doc = await insertDoc<{ name: string }>("Shift Assignment", { employee: emp.name, company: emp.company, shift_type: input.shift_type, start_date: input.start_date, end_date: input.end_date || undefined, status: "Active" });
  await updateDoc("Shift Assignment", doc.name, { docstatus: 1 });
  return doc.name;
}
