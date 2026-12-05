import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkHrmsStatus, fetchHrmsStats, findHrmsEmployeesByEmails } from "@/lib/hrms";
import { OnboardButton } from "@/components/hrms/OnboardButton";
import {
  Building2,
  Users,
  IndianRupee,
  CalendarCheck,
  Clock,
  FileSignature,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export const dynamic = "force-dynamic";

const HRMS_MODULES = [
  {
    title: "Core HR & Employee Master",
    description: "Employee directory, departments, designations, work locations, and digital document vault.",
    path: "/hr-desk",
    icon: Users,
    badge: "Module 1",
  },
  {
    title: "Onboarding & Legal Letters",
    description: "Job offers, appointment letters, experience certificates, relieving letters, and exit/FnF.",
    path: "/hr-desk",
    icon: FileSignature,
    badge: "Module 3",
  },
  {
    title: "Time & Attendance",
    description: "Daily attendance logs, biometric sync, shift schedules, and bulk attendance marking.",
    path: "/hr-desk",
    icon: Clock,
    badge: "Module 4",
  },
  {
    title: "Leave & Absence",
    description: "Leave policies, leave applications, approvals, holidays, and leave balance tracking.",
    path: "/hr-desk",
    icon: CalendarCheck,
    badge: "Module 5",
  },
  {
    title: "Payroll & Salary Slips",
    description: "Automated batch payroll processing, PF/ESI/TDS deductions, and digital payslips.",
    path: "/hr-desk",
    icon: IndianRupee,
    badge: "Module 6",
  },
  {
    title: "Compensation & Increments",
    description: "Salary structure assignments, CTC-to-Gross breakdown engine, and increment letters.",
    path: "/hr-desk",
    icon: Building2,
    badge: "Module 7",
  },
];

export default async function HrmsIntegrationPage() {
  await requireUser();
  const [status, stats, candidates] = await Promise.all([
    checkHrmsStatus(),
    fetchHrmsStats(),
    prisma.candidate.findMany({
      orderBy: { updatedAt: "desc" },
      take: 25,
      include: { job: { select: { title: true } } },
    }),
  ]);

  const employeeMap = status.apiConfigured
    ? await findHrmsEmployeesByEmails(candidates.map((c) => c.email))
    : {};

  const deskUrl = `${status.publicUrl}/hr-desk`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-6 rounded-2xl bg-surface border border-border">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[11px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-accent/10 text-accent">
              Integrated HRMS Suite
            </span>
            {status.connected ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                <CheckCircle2 size={14} /> Connected ({status.publicUrl})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-500">
                <AlertCircle size={14} /> Offline ({status.error || "Not reachable"})
              </span>
            )}
            {status.apiConfigured && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500">
                API Sync Active
              </span>
            )}
          </div>
          <h1 className="text-2xl font-black tracking-tight text-text-primary">
            Huptle HR Desk &amp; Payroll Engine
          </h1>
          <p className="text-sm text-text-muted mt-1 max-w-2xl">
            Manage post-hire Employee Records, Attendance, Leaves, Salary Structures, Batch Payroll, and
            Corporate Letters on the dedicated Frappe HRMS backend (isolated clean database).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href={deskUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-accent text-white text-sm font-bold shadow-lg hover:opacity-95 transition"
          >
            Open HR Desk
            <ExternalLink size={16} />
          </a>
          <Link
            href="/shortlist"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-surface-2 border border-border text-text-primary text-sm font-bold hover:bg-surface-3 transition"
          >
            Recruiting Pipeline
          </Link>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-surface border border-border">
            <div className="text-xs font-bold text-text-muted uppercase tracking-wider">Employees in HR Desk</div>
            <div className="text-2xl font-black text-text-primary mt-1">{stats.employees}</div>
            <div className="text-[11px] text-text-muted mt-0.5">Company: {stats.defaultCompany}</div>
          </div>
          <div className="p-4 rounded-2xl bg-surface border border-border">
            <div className="text-xs font-bold text-text-muted uppercase tracking-wider">Open Leave Requests</div>
            <div className="text-2xl font-black text-text-primary mt-1">{stats.openLeaves}</div>
            <div className="text-[11px] text-text-muted mt-0.5">Pending approval</div>
          </div>
          <div className="p-4 rounded-2xl bg-surface border border-border">
            <div className="text-xs font-bold text-text-muted uppercase tracking-wider">Job Offers Issued</div>
            <div className="text-2xl font-black text-text-primary mt-1">{stats.jobOffers}</div>
            <div className="text-[11px] text-text-muted mt-0.5">Offer &amp; Appointment letters</div>
          </div>
          <div className="p-4 rounded-2xl bg-surface border border-border">
            <div className="text-xs font-bold text-text-muted uppercase tracking-wider">Salary Slips</div>
            <div className="text-2xl font-black text-text-primary mt-1">{stats.salarySlips}</div>
            <div className="text-[11px] text-text-muted mt-0.5">Processed payroll slips</div>
          </div>
        </div>
      )}

      <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-text-primary">Candidate → Employee Onboarding Sync</h2>
            <p className="text-xs text-text-muted">
              Push candidates from Huptle Talent Acquisition directly into the HR Desk Employee Master.
            </p>
          </div>
        </div>

        {candidates.length === 0 ? (
          <div className="text-sm text-text-muted py-6 text-center border border-dashed border-border rounded-xl">
            No candidates in the HR Portal yet. Once candidates apply via the Apply Portal, you can onboard them to HR Desk here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 pr-4">Candidate</th>
                  <th className="py-2.5 pr-4">Job Role</th>
                  <th className="py-2.5 pr-4">Journey</th>
                  <th className="py-2.5 text-right">HR Desk Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {candidates.map((c) => {
                  const syncedId = employeeMap[c.email.toLowerCase()];
                  return (
                    <tr key={c.id}>
                      <td className="py-3 pr-4">
                        <div className="font-bold text-text-primary">{c.name}</div>
                        <div className="text-xs text-text-muted">{c.email}</div>
                      </td>
                      <td className="py-3 pr-4 text-text-muted">{c.job?.title || "—"}</td>
                      <td className="py-3 pr-4">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-2 border border-border">
                          {c.journey}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <OnboardButton
                          candidateId={c.id}
                          initialEmployeeId={syncedId}
                          hrmsPublicUrl={status.publicUrl}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {HRMS_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <a
              key={mod.title}
              href={`${status.publicUrl}${mod.path}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-5 rounded-2xl bg-surface border border-border hover:border-accent/50 transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
                  <Icon size={20} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-surface-2 text-text-muted border border-border">
                  {mod.badge}
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors flex items-center gap-1.5">
                  {mod.title}
                  <ExternalLink size={13} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                </h2>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">{mod.description}</p>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
