'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzStepTimeline,
  HzTabBar,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import {
  Wallet,
  Receipt,
  Play,
  Sliders,
  Building2,
  ShieldCheck,
  Search,
  Users,
  CheckCircle2,
  Clock,
  ArrowUpRight,
} from "lucide-react";

type PayrollHubTab = "runs" | "workflow" | "modules";

function runTone(status?: string): HzTone {
  const s = String(status || "").toLowerCase();
  if (s.includes("paid") || s.includes("completed") || s.includes("final") || s.includes("approved")) return "success";
  if (s.includes("pending") || s.includes("review") || s.includes("processing")) return "warning";
  if (s.includes("reject") || s.includes("fail") || s.includes("cancel")) return "danger";
  return "brand";
}

function formatInr(amount: number) {
  return `₹${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
}

export default function HrPayrollOverviewPage() {
  const [activeTab, setActiveTab] = useState<PayrollHubTab>("runs");
  const [search, setSearch] = useState("");

  const { data: runsData, isLoading } = useQuery({
    queryKey: ["hr-payroll-runs-overview"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/payroll/runs");
        const list = res?.runs || res?.data || res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const runs: any[] = runsData || [];
  const latestRun = runs[0] || null;
  const latestRunNet = Number(latestRun?.totalNet || latestRun?.totalGross || 0);
  const latestEmployeeCount = Number(latestRun?.employeeCount || 0);
  const completedCount = runs.filter((r) => {
    const s = String(r?.status || "").toLowerCase();
    return s.includes("paid") || s.includes("completed") || s.includes("final") || s.includes("approved");
  }).length;
  const inProgressCount = Math.max(0, runs.length - completedCount);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter((r) => {
      const label = `${r.name || ""} ${r.month || ""} ${r.year || ""} ${r.status || ""}`.toLowerCase();
      return label.includes(q);
    });
  }, [runs, search]);

  const workflowSteps = useMemo(() => {
    const hasLatest = Boolean(latestRun);
    const latestPaid =
      hasLatest &&
      ["paid", "completed", "finalized", "approved"].some((k) =>
        String(latestRun?.status || "").toLowerCase().includes(k)
      );
    return [
      {
        id: "attendance",
        title: "Lock Attendance & Leave Inputs",
        description: "Verify timesheets, LOP days, overtime hours, and approved leave deductions.",
        meta: "Stage 1",
        status: hasLatest ? ("done" as const) : ("active" as const),
      },
      {
        id: "calculate",
        title: "Compute Earnings & Statutory Deductions",
        description: "Run automated PF, ESIC, Professional Tax, TDS, and loan/reimbursement adjustments.",
        meta: "Stage 2",
        status: hasLatest ? ("done" as const) : ("upcoming" as const),
      },
      {
        id: "approval",
        title: "Submit for Dual HR & Finance Approval",
        description: "Review variance anomalies and secure sign-off in Payroll Command Hub.",
        meta: latestPaid ? "Approved" : "Review",
        status: latestPaid ? ("done" as const) : hasLatest ? ("active" as const) : ("upcoming" as const),
      },
      {
        id: "disburse",
        title: "Disburse Bank Advice & Post Ledger",
        description: "Generate NEFT/RTGS bank transfer batch and reconcile payroll accounting entries.",
        meta: latestPaid ? formatInr(latestRunNet) : "Pending",
        status: latestPaid ? ("done" as const) : ("upcoming" as const),
      },
      {
        id: "payslips",
        title: "Publish Payslips & Statutory Registers",
        description: "Release PDF payslips to Employee Self-Service and archive compliance forms.",
        meta: "ESS Live",
        status: latestPaid ? ("done" as const) : ("upcoming" as const),
      },
    ];
  }, [latestRun, latestRunNet]);

  const modules = [
    {
      title: "Payroll Command Hub",
      description: "End-to-end 16-stage automated lifecycle, dual approval gates, variance analysis, and ledger posting.",
      href: "/hr/payroll/command-hub",
      icon: <ShieldCheck className="size-4" />,
      tone: "brand" as HzTone,
      badge: "Primary",
    },
    {
      title: "Payroll Runs",
      description: "Execute end-of-month payroll batches, review variance reports, and finalize disbursements.",
      href: "/hr/payroll/runs",
      icon: <Play className="size-4" />,
      tone: "success" as HzTone,
      badge: `${runs.length} Runs`,
    },
    {
      title: "Employee Payslips",
      description: "Generate, view, and bulk distribute monthly PDF payslips to employees.",
      href: "/hr/payroll/payslips",
      icon: <Receipt className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Employee Salaries",
      description: "Configure individual salary structures, CTC breakdowns, and annual increments.",
      href: "/hr/payroll/salaries",
      icon: <ExcelIcon className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Salary Components",
      description: "Manage earnings, allowances, deductions, PF, ESI, and tax withholding formulas.",
      href: "/hr/payroll/components",
      icon: <Sliders className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "Contract Staffing Billing",
      description: "Automated billing linking approved payroll runs, margins, statutory liabilities, and GST invoices.",
      href: "/hr/payroll/billing",
      icon: <Building2 className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Statutory Registers",
      description: "Government compliance registers (Forms U, V, W, X, S) and audit-ready exports.",
      href: "/hr/payroll/statutory-registers",
      icon: <ShieldCheck className="size-4" />,
      tone: "success" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      <HzPageHeader
        title="Payroll & Compensation"
        description="Execute monthly & off-cycle pay runs, manage approval gates, distribute payslips, and audit statutory filings."
        badge={
          <HzStatusPill
            label={latestRun ? String(latestRun.status || "Active Cycle") : "Ready to Run"}
            tone={latestRun ? runTone(latestRun.status) : "brand"}
          />
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs">
              <Link to="/hr/payroll/payslips">Payslips</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Link to="/hr/payroll/command-hub">
                Open Command Hub <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as PayrollHubTab)}
        tabs={[
          { id: "runs", label: "Pay Runs", count: runs.length },
          { id: "workflow", label: "Approval Pipeline" },
          { id: "modules", label: "All Payroll Modules", count: modules.length },
        ]}
      />

      <HzKpiStrip>
        <HzKpiCard
          label="Latest Pay Run Net"
          value={formatInr(latestRunNet)}
          delta={latestRun ? String(latestRun.status || "Processed") : "No runs"}
          deltaTone={latestRun ? runTone(latestRun.status) : "neutral"}
          subtitle="Total net disbursement"
          tone="brand"
          icon={<Wallet className="size-5" />}
          href="/hr/payroll/runs"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Employees Paid"
          value={latestEmployeeCount}
          delta="Latest Cycle"
          deltaTone="info"
          subtitle="Included in last batch"
          tone="info"
          icon={<Users className="size-5" />}
          href="/hr/payroll/payslips"
          isLoading={isLoading}
        />
        <HzKpiCard
          label="Completed Cycles"
          value={completedCount}
          delta="Finalized"
          deltaTone="success"
          subtitle="Audited & closed pay runs"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="In Progress / Draft"
          value={inProgressCount}
          delta={inProgressCount > 0 ? "Review" : "Clear"}
          deltaTone={inProgressCount > 0 ? "warning" : "success"}
          subtitle="Awaiting approval or payment"
          tone="warning"
          icon={<Clock className="size-5" />}
          href="/hr/payroll/command-hub"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {/* PAY RUNS TAB */}
      {activeTab === "runs" && (
        <HzSectionCard
          title="Payroll Run History"
          description="Live record of monthly and off-cycle payroll runs"
          actions={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter cycles..."
                  className="h-8 w-44 pl-8 text-xs rounded-lg"
                />
              </div>
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/hr/payroll/runs">New Pay Run</Link>
              </Button>
            </div>
          }
        >
          <LiveDataTransition
            isLoading={isLoading}
            skeleton={<TableSkeleton rows={5} cols={6} />}
          >
          {filteredRuns.length === 0 ? (
            <HzEmptyState
              icon={<Play className="size-5" />}
              title="No payroll runs found"
              description="Start your first monthly payroll run to compute salaries, statutory deductions, and payslips."
              action={
                <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                  <Link to="/hr/payroll/runs">Launch Payroll Run</Link>
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Pay Period</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-center">Employees</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Gross</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Net Pay</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredRuns.slice(0, 15).map((run: any) => {
                    const periodLabel =
                      run.name ||
                      (run.month && run.year ? `${run.month}/${run.year}` : null) ||
                      (run.createdAt ? format(new Date(run.createdAt), "MMM yyyy") : "Payroll Batch");
                    return (
                      <tr key={run.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3">
                          <div className="font-semibold text-foreground">{periodLabel}</div>
                          {run.createdAt && (
                            <div className="text-[11px] text-muted-foreground">
                              Created {format(new Date(run.createdAt), "dd MMM yyyy")}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-center font-medium text-foreground">
                          {run.employeeCount ?? "—"}
                        </td>
                        <td className="p-3 text-right text-muted-foreground tabular-nums">
                          {formatInr(Number(run.totalGross || 0))}
                        </td>
                        <td className="p-3 text-right font-semibold text-foreground tabular-nums">
                          {formatInr(Number(run.totalNet || run.totalGross || 0))}
                        </td>
                        <td className="p-3">
                          <HzStatusPill label={String(run.status || "draft")} tone={runTone(run.status)} />
                        </td>
                        <td className="p-3 text-right">
                          <Button asChild variant="ghost" size="xs" className="text-xs text-primary">
                            <Link to="/hr/payroll/runs">Open</Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </LiveDataTransition>
        </HzSectionCard>
      )}

      {/* APPROVAL WORKFLOW TAB */}
      {activeTab === "workflow" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <HzSectionCard
            className="lg:col-span-7"
            title="5-Stage Payroll Approval Lifecycle"
            description="HumaniZen payroll verification flow integrated with Master HRMS Command Hub"
          >
            <HzStepTimeline steps={workflowSteps} />
          </HzSectionCard>

          <HzSectionCard
            className="lg:col-span-5"
            title="Quick Payroll Actions"
            description="Jump directly into high-frequency payroll operations"
          >
            <div className="space-y-2.5">
              <Button asChild className="w-full justify-between bg-primary hover:bg-primary/90 text-primary-foreground text-xs h-10 rounded-lg">
                <Link to="/hr/payroll/command-hub">
                  <span>Open 16-Stage Command Hub</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full justify-between text-xs h-10 rounded-lg">
                <Link to="/hr/payroll/payslips">
                  <span>Bulk Generate &amp; Email Payslips</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full justify-between text-xs h-10 rounded-lg">
                <Link to="/hr/payroll/salaries">
                  <span>Manage Employee Salary Structures</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full justify-between text-xs h-10 rounded-lg">
                <Link to="/hr/payroll/statutory-registers">
                  <span>Download Statutory Compliance Forms</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
            </div>
          </HzSectionCard>
        </div>
      )}

      {/* ALL MODULES TAB */}
      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}
    </HzPageShell>
  );
}
