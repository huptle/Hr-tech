// NUI-18: transfers and promotions, leave encashment, comp-off, overtime, bonuses and incentives, final settlement,
// GET loads everything; POST {action, ...} makes one change.
import { withTenant } from "@/lib/tenant";
import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-user";
import { apiAccess, denyAction } from "@/lib/access"; // NUI-47
import { FrappeError } from "@/lib/frappe";
import { DOCTYPES, changesData, createCompOff, createEncashment, createMove, createPay, createSettlement, decide } from "@/lib/changes";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown, max = 140) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (err: unknown) => {
  if (err instanceof FrappeError) return apiError(err.message, err.status);
  console.error("[api/v1/changes]", err);
  return apiError("Something went wrong.", 500);
};

async function getHandler() {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await changesData(user.email));
  } catch (err) {
    return fail(err);
  }
}

async function postHandler(req: NextRequest) {
  const user = await apiAccess();
  if (user instanceof NextResponse) return user;
  const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  { const denied = await denyAction(user, { "move-new": "edit", "pay-new": "edit", "settlement-new": "edit", decide: "approve", "encash-new": "self", "compoff-new": "self" }, b.action, b.employee); if (denied) return denied; } // NUI-47
  const employee = text(b.employee);
  try {
    switch (b.action) {
      case "move-new": {
        const kind = b.kind === "Promotion" ? "Promotion" : b.kind === "Transfer" ? "Transfer" : null;
        const raw = (b.changes && typeof b.changes === "object" ? b.changes : {}) as Record<string, unknown>;
        const changes = Object.fromEntries(["department", "designation", "branch", "grade"].map((k) => [k, text(raw[k])]).filter(([, v]) => v));
        if (!kind || !employee || !DATE.test(text(b.date, 10))) return apiError("Choose the employee, the type of change and the effective date.");
        return NextResponse.json({ id: await createMove({ kind, employee, date: text(b.date, 10), changes }) }, { status: 201 });
      }
      case "encash-new": {
        if (!employee || !text(b.leaveType)) return apiError("Choose the employee and the leave type.");
        return NextResponse.json({ id: await createEncashment({ employee, leaveType: text(b.leaveType) }) }, { status: 201 });
      }
      case "compoff-new": {
        const input = { employee, from: text(b.from, 10), to: text(b.to, 10), reason: text(b.reason, 500), leaveType: text(b.leaveType) };
        if (!employee || !DATE.test(input.from) || !DATE.test(input.to) || !input.reason) return apiError("Choose the employee, the days worked and the reason.");
        if (input.to < input.from) return apiError("The end date is before the start date.");
        return NextResponse.json({ id: await createCompOff(input) }, { status: 201 });
      }
      case "pay-new": {
        const kind = (["Additional pay", "Incentive", "Retention bonus"] as const).find((k) => k === b.kind);
        const amount = Number(b.amount);
        if (!kind || !employee || !text(b.component) || !DATE.test(text(b.date, 10))) return apiError("Choose the employee, the type, the pay component and the date.");
        if (!Number.isFinite(amount) || amount <= 0 || amount > 1e8) return apiError("Enter an amount above zero.");
        return NextResponse.json({ id: await createPay({ kind, employee, component: text(b.component), amount: Math.round(amount * 100) / 100, date: text(b.date, 10) }) }, { status: 201 });
      }
      case "settlement-new": {
        if (!employee) return apiError("Choose the employee.");
        return NextResponse.json({ id: await createSettlement({ employee }) }, { status: 201 });
      }
      case "decide": {
        const dt = text(b.dt);
        if (!DOCTYPES[dt] || !text(b.id)) return apiError("Choose the request.");
        await decide(dt, text(b.id), b.approve === true, { name: user.name, email: user.email });
        return NextResponse.json({ ok: true });
      }
      default:
        return apiError("Unknown action.");
    }
  } catch (err) {
    return fail(err);
  }
}

// NUI-57: held to the signed-in person's company
export const GET = withTenant(getHandler);
export const POST = withTenant(postHandler);
