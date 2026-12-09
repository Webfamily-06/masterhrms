"use client";

import { Fragment, useState, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);

export default function HrPayrollRunDetailPage() {
  const params = useParams();
  const runId = String(params?.id || "");
  const queryClient = useQueryClient();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [adminOverride, setAdminOverride] = useState(false);
  const [viewMode, setViewMode] = useState<"sheet" | "summary">("sheet");
  const [twoFaOpen, setTwoFaOpen] = useState(false);
  const [twoFaCode, setTwoFaCode] = useState("");
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesNote, setChangesNote] = useState("");

  const submitTwoFaMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/v1/figma-suite/payroll/runs/${runId}/submit-2fa`, { code: twoFaCode }),
    onSuccess: () => {
      toast.success("2FA verified — Payroll run approved & ready for disbursement!");
      setTwoFaOpen(false);
      setTwoFaCode("");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-checklist", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "2FA verification failed"),
  });

  const requestChangesMutation = useMutation({
    mutationFn: async () =>
      api.post(`/api/v1/figma-suite/payroll/runs/${runId}/request-changes`, {
        note: changesNote,
        items: ["Variance / overtime review requested"],
      }),
    onSuccess: () => {
      toast.success("Changes requested on payroll run");
      setChangesOpen(false);
      setChangesNote("");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to request changes"),
  });

  const excludeOffCycleMutation = useMutation({
    mutationFn: async () => {
      const missingBankIds = entries
        .filter((e: any) => !e.employee?.bankAccount && !e.bankAccount)
        .map((e: any) => e.employeeId || e.employee?.id)
        .filter(Boolean);
      const targetIds = missingBankIds.length > 0 ? missingBankIds : entries.slice(0, 1).map((e: any) => e.employeeId || e.employee?.id).filter(Boolean);
      return api.post(`/api/v1/figma-suite/payroll/runs/${runId}/exclude-offcycle`, {
        employeeIds: targetIds,
        reason: "Moved to off-cycle run (pending verification/bank details)",
      });
    },
    onSuccess: (res: any) => {
      const cnt = (res?.excluded || res?.data?.excluded || []).length;
      toast.success(`Moved ${cnt} blocked employee(s) to Off-Cycle queue.`);
    },
    onError: (err: any) => toast.error(err?.message || "Off-cycle exclusion failed"),
  });

  const { data, isLoading } = useQuery<any>({
    queryKey: ["hr-payroll-run-detail", runId],
    enabled: Boolean(runId),
    queryFn: async () => {
      const res = await api.get(`/api/v1/hr/payroll/runs/${runId}`);
      return res?.data ?? res;
    },
  });

  const { data: checklist, refetch: refetchChecklist } = useQuery<any>({
    queryKey: ["hr-payroll-run-checklist", runId],
    enabled: Boolean(runId),
    queryFn: async () => {
      const res = await api.get(`/api/v1/hr/payroll/runs/${runId}/checklist`);
      return res?.data ?? res;
    },
  });

  const syncAgentMutation = useMutation({
    mutationFn: () => api.post(`/api/v1/hr/payroll/runs/${runId}/sync-agent`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Pre-Payroll Sync Agent completed");
      refetchChecklist();
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "Sync Agent failed"),
  });

  const generateMutation = useMutation({
    mutationFn: () => api.post(`/api/v1/hr/payroll/runs/${runId}/generate-payslips`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Payslips generated successfully");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-checklist", runId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-runs"] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate payslips"),
  });

  const run = data?.run;
  const entries: any[] = useMemo(() => (Array.isArray(data?.entries) ? data.entries : []), [data]);

  const earningColumns: string[] = useMemo(() => {
    if (Array.isArray(data?.componentColumns?.earnings)) return data.componentColumns.earnings;
    const set = new Set<string>();
    for (const e of entries) {
      for (const item of e.earningsList || []) {
        if (item?.name) set.add(item.name);
      }
    }
    return Array.from(set);
  }, [data, entries]);

  const deductionColumns: string[] = useMemo(() => {
    if (Array.isArray(data?.componentColumns?.deductions)) return data.componentColumns.deductions;
    const set = new Set<string>();
    for (const e of entries) {
      for (const item of e.deductionsList || []) {
        if (item?.name) set.add(item.name);
      }
    }
    return Array.from(set);
  }, [data, entries]);

  const columnTotals = useMemo(() => {
    const totals = {
      basic: 0,
      gross: 0,
      deductions: 0,
      net: 0,
      earnings: {} as Record<string, number>,
      deductionsByComp: {} as Record<string, number>,
    };
    for (const entry of entries) {
      totals.basic += Number(entry.basicSalary || 0);
      totals.gross += Number(entry.grossPay || 0);
      totals.deductions += Number(entry.deductions || 0);
      totals.net += Number(entry.netPay || 0);
      for (const col of earningColumns) {
        totals.earnings[col] = (totals.earnings[col] || 0) + Number(entry.earningsMap?.[col] || 0);
      }
      for (const col of deductionColumns) {
        totals.deductionsByComp[col] = (totals.deductionsByComp[col] || 0) + Number(entry.deductionsMap?.[col] || 0);
      }
    }
    return totals;
  }, [entries, earningColumns, deductionColumns]);

  if (isLoading) {
    return (
      <div className="w-full py-16 text-center text-muted-foreground">
        <i className="ph ph-spinner-gap animate-spin text-2xl mr-2 align-middle" />
        Loading payroll run details...
      </div>
    );
  }

  if (!run) {
    return (
      <div className="w-full py-16 text-center space-y-3">
        <p className="text-muted-foreground">Payroll run not found.</p>
        <Link href="/hr/payroll/runs">
          <Button variant="outline">Back to Payroll Runs</Button>
        </Link>
      </div>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isSheetView = viewMode === "sheet";
  const totalCols = isSheetView ? 8 + earningColumns.length + deductionColumns.length : 8;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={run.title}
        description="Dynamic salary sheet driven by configured Salary Components, attendance/LOP, and statutory deductions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  await api.download(
                    `/api/v1/hr/payroll/runs/${runId}/export/master-excel`,
                    `Master_Payroll_${run.periodYear}_${String(run.periodMonth).padStart(2, "0")}.xlsx`
                  );
                  toast.success("Master Payroll Excel downloaded");
                } catch (err: any) {
                  toast.error(err?.message || "Failed to export Master Excel");
                }
              }}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-file-xls text-base text-emerald-600" />
              <span>Master Excel</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={syncAgentMutation.isPending}
              onClick={() => syncAgentMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <i className={`ph ph-robot text-base text-primary ${syncAgentMutation.isPending ? "animate-spin" : ""}`} />
              <span>{syncAgentMutation.isPending ? "Syncing..." : "Run Sync Agent"}</span>
            </Button>
            <Button
              size="sm"
              variant="soft"
              disabled={
                generateMutation.isPending ||
                (checklist && !checklist.canRun && !adminOverride)
              }
              onClick={() => generateMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-download-simple text-base" />
              <span>{generateMutation.isPending ? "Generating..." : "Generate Payslips"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => excludeOffCycleMutation.mutate()}
              disabled={excludeOffCycleMutation.isPending || entries.length === 0}
              className="h-9 gap-1.5"
            >
              <span>Move Unready to Off-Cycle</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setChangesOpen(true)}
              className="h-9 gap-1.5"
            >
              <span>Request Changes</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setTwoFaOpen(true)}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-shield-check text-base" />
              <span>2FA Approve &amp; Release</span>
            </Button>
            <Link href="/hr/payroll/runs">
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                <i className="ph ph-arrow-left text-base" />
                <span>Back</span>
              </Button>
            </Link>
          </div>
        }
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-muted-foreground">Total Employees</div>
            <div className="text-2xl font-bold text-foreground mt-1">{run.employeeCount}</div>
            <div className="text-xs text-muted-foreground mt-1">In this run</div>
          </div>
          <div className="h-11 w-11 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
            <i className="ph ph-users text-xl" />
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-muted-foreground">Gross Pay</div>
            <div className="text-xl sm:text-2xl font-bold text-foreground mt-1 truncate">
              {formatINR(run.grossPay)}
            </div>
            <div className="text-xs text-emerald-600 mt-1">Before deductions</div>
          </div>
          <div className="h-11 w-11 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
            <i className="ph ph-trend-up text-xl" />
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-muted-foreground">Total Deductions</div>
            <div className="text-xl sm:text-2xl font-bold text-foreground mt-1 truncate">
              {formatINR(run.totalDeductions)}
            </div>
            <div className="text-xs text-rose-600 mt-1">Withheld amount</div>
          </div>
          <div className="h-11 w-11 shrink-0 rounded-xl bg-rose-500/10 text-rose-600 border border-rose-500/20 flex items-center justify-center">
            <i className="ph ph-trend-down text-xl" />
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-muted-foreground">Net Pay</div>
            <div className="text-xl sm:text-2xl font-bold text-foreground mt-1 truncate">
              {formatINR(run.netPay)}
            </div>
            <div className="text-xs text-primary mt-1">Take-home amount</div>
          </div>
          <div className="h-11 w-11 shrink-0 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20 flex items-center justify-center">
            <i className="ph ph-currency-inr text-xl" />
          </div>
        </div>
      </div>

      {/* Pay Period Info Bar */}
      <div className="rounded-xl border border-border/80 border-l-4 border-l-emerald-600 bg-card px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="ph ph-calendar-blank text-sm" />
            <strong className="text-foreground">Pay Period:</strong> {run.payPeriodStart} →{" "}
            {run.payPeriodEnd}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="ph ph-clock text-sm" />
            <strong className="text-foreground">Pay Date:</strong> {run.payDate}
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border bg-emerald-500/10 text-emerald-700 border-emerald-500/20">
            {run.frequency}
          </span>
        </div>

        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-medium border bg-emerald-500/10 text-emerald-700 border-emerald-500/20 capitalize">
          {run.displayStatus}
        </span>
      </div>

      {/* Pre-Payroll Readiness Checklist & Sync Agent Card */}
      {checklist && (
        <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
                <i className="ph ph-robot text-xl" />
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Pre-Payroll Readiness Checklist &amp; Sync Agent
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {checklist.readyCount} of {checklist.totalCount} checks ready
                  {checklist.lastSyncedAt
                    ? ` • Last synced ${new Date(checklist.lastSyncedAt).toLocaleString("en-IN")}`
                    : " • Click Run Sync Agent to reconcile attendance, LOP & claims before generating payslips"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!checklist.canRun && (
                <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none px-2.5 py-1.5 rounded-lg border border-border/80 bg-muted/30">
                  <input
                    type="checkbox"
                    checked={adminOverride}
                    onChange={(e) => setAdminOverride(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Admin Override</span>
                </label>
              )}
              <Button
                size="sm"
                onClick={() => syncAgentMutation.mutate()}
                disabled={syncAgentMutation.isPending}
                className="h-8 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                <i className="ph ph-arrows-clockwise text-sm" />
                <span>{syncAgentMutation.isPending ? "Syncing..." : "Sync All Data"}</span>
              </Button>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {(checklist.checks || []).map((chk: any) => {
              const tone =
                chk.status === "passed"
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : chk.status === "warning"
                  ? "border-amber-500/30 bg-amber-500/5"
                  : "border-rose-500/30 bg-rose-500/5";
              const iconCls =
                chk.status === "passed"
                  ? "ph-check-circle text-emerald-600"
                  : chk.status === "warning"
                  ? "ph-warning-circle text-amber-600"
                  : "ph-x-circle text-rose-600";

              return (
                <div key={chk.id} className={`rounded-xl border p-3.5 space-y-2 ${tone}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <i className={`ph ${iconCls} text-lg shrink-0`} />
                      <span className="text-xs font-bold text-foreground truncate">
                        {chk.title}
                      </span>
                    </div>
                    <Link
                      href={chk.fixUrl}
                      className="text-[11px] font-medium text-primary hover:underline shrink-0"
                    >
                      {chk.fixLabel}
                    </Link>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {chk.description}
                  </p>
                  {Array.isArray(chk.affectedItems) && chk.affectedItems.length > 0 && (
                    <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/50 truncate">
                      Affected: {chk.affectedItems.join(", ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Employee Payroll Entries / Dynamic Component Salary Sheet */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {isSheetView ? "Salary Components Sheet" : "Employee Payroll Entries"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {entries.length} employee{entries.length === 1 ? "" : "s"} • {earningColumns.length} earning component{earningColumns.length === 1 ? "" : "s"} • {deductionColumns.length} deduction component{deductionColumns.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 p-1 bg-muted/30">
            <Button
              size="xs"
              variant={viewMode === "sheet" ? "primary" : "ghost"}
              onClick={() => setViewMode("sheet")}
            >
              <i className="ph ph-table mr-1" />
              Component Sheet
            </Button>
            <Button
              size="xs"
              variant={viewMode === "summary" ? "primary" : "ghost"}
              onClick={() => setViewMode("summary")}
            >
              <i className="ph ph-list-bullets mr-1" />
              Summary View
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                <th className="py-3 px-4 sticky left-0 bg-muted/80 backdrop-blur-xs z-10 min-w-[200px]">Employee</th>
                {isSheetView ? (
                  <>
                    <th className="py-3 px-3 text-center whitespace-nowrap">Days (P/W)</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">LOP</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap text-emerald-700">Basic</th>
                    {earningColumns.map((col) => (
                      <th key={`eh-${col}`} className="py-3 px-3 text-right whitespace-nowrap text-emerald-700">
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-emerald-500/5 text-emerald-700">Gross Pay</th>
                    {deductionColumns.map((col) => (
                      <th key={`dh-${col}`} className="py-3 px-3 text-right whitespace-nowrap text-rose-700">
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-rose-500/5 text-rose-700">Total Ded.</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-primary/5 text-primary">Net Pay</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Details</th>
                  </>
                ) : (
                  <>
                    <th className="py-3 px-3 text-center">Working Days</th>
                    <th className="py-3 px-3 text-center">Present</th>
                    <th className="py-3 px-3 text-center">LOP</th>
                    <th className="py-3 px-3 text-right">Gross Pay</th>
                    <th className="py-3 px-3 text-right">Deductions</th>
                    <th className="py-3 px-3 text-right">Net Pay</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="py-12 text-center text-muted-foreground text-sm">
                    No entries generated yet. Click &quot;Generate Payslips&quot; above to calculate
                    payroll from active Employee Salaries and Salary Components.
                  </td>
                </tr>
              ) : (
                entries.map((entry: any) => {
                  const isExpanded = Boolean(expandedIds[entry.id]);
                  const emp = entry.employee;
                  const empName = emp
                    ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
                    : "Employee";
                  const initials = emp
                    ? `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase()
                    : "E";

                  return (
                    <Fragment key={entry.id}>
                      <tr className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 sticky left-0 bg-card z-10">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-xs font-semibold overflow-hidden">
                              {emp?.avatarUrl ? (
                                <img
                                  src={emp.avatarUrl}
                                  alt={empName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                initials
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-foreground truncate">{empName}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {emp?.employeeCode || "—"} • Basic {formatINR(entry.basicSalary)}
                              </div>
                            </div>
                          </div>
                        </td>

                        {isSheetView ? (
                          <>
                            <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                              <span className="font-semibold text-emerald-600">{Number(entry.presentDays).toFixed(1)}</span>
                              <span className="text-muted-foreground">/{entry.workingDays}</span>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-rose-600 tabular-nums">
                              {Number(entry.lopDays).toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right font-medium whitespace-nowrap tabular-nums">
                              {formatINR(entry.basicSalary)}
                            </td>
                            {earningColumns.map((col) => (
                              <td key={`ev-${entry.id}-${col}`} className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-foreground">
                                {formatINR(Number(entry.earningsMap?.[col] || 0))}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-semibold text-emerald-600 bg-emerald-500/5 whitespace-nowrap tabular-nums">
                              {formatINR(entry.grossPay)}
                            </td>
                            {deductionColumns.map((col) => (
                              <td key={`dv-${entry.id}-${col}`} className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-rose-600">
                                {formatINR(Number(entry.deductionsMap?.[col] || 0))}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-semibold text-rose-600 bg-rose-500/5 whitespace-nowrap tabular-nums">
                              {formatINR(entry.deductions)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-primary bg-primary/5 whitespace-nowrap tabular-nums">
                              {formatINR(entry.netPay)}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-3 px-3 text-center font-medium text-foreground">
                              {entry.workingDays}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-emerald-600">
                              {Number(entry.presentDays).toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-rose-600">
                              {Number(entry.lopDays).toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-emerald-600 whitespace-nowrap">
                              {formatINR(entry.grossPay)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-rose-600 whitespace-nowrap">
                              {formatINR(entry.deductions)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-primary whitespace-nowrap">
                              {formatINR(entry.netPay)}
                            </td>
                          </>
                        )}

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => toggleExpand(entry.id)}
                            className="h-7 text-xs gap-1"
                          >
                            <i
                              className={`ph ${
                                isExpanded ? "ph-caret-up" : "ph-caret-down"
                              } text-xs`}
                            />
                            <span>{isExpanded ? "Hide" : "Breakdown"}</span>
                          </Button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-muted/20">
                          <td colSpan={totalCols} className="p-4 space-y-3">
                            {/* Itemized Earnings & Deductions Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="rounded-xl border border-border/80 border-l-4 border-l-emerald-600 bg-card p-4 space-y-2 text-xs">
                                <div className="font-bold text-emerald-700 text-sm mb-2">
                                  Itemized Earnings
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">Basic Salary</span>
                                  <span className="font-semibold text-foreground tabular-nums">
                                    {formatINR(entry.basicSalary)}
                                  </span>
                                </div>
                                {(entry.earningsList || []).map((item: any, idx: number) => (
                                  <div key={`${item.code || item.name}-${idx}`} className="flex justify-between">
                                    <span className="text-muted-foreground">{item.name}</span>
                                    <span className="font-semibold text-foreground tabular-nums">
                                      {formatINR(item.amount)}
                                    </span>
                                  </div>
                                ))}
                                {Number(entry.otAmount || 0) > 0 &&
                                  !(entry.earningsList || []).some((e: any) => String(e.code || "").toUpperCase() === "OVERTIME") && (
                                    <div className="flex justify-between">
                                      <span className="text-muted-foreground">Overtime ({Number(entry.otHours).toFixed(1)} hrs)</span>
                                      <span className="font-semibold text-emerald-600 tabular-nums">
                                        {formatINR(entry.otAmount)}
                                      </span>
                                    </div>
                                  )}
                                <div className="flex justify-between pt-2 border-t border-border/70 font-bold text-sm">
                                  <span>Gross Pay</span>
                                  <span className="text-emerald-600 tabular-nums">
                                    {formatINR(entry.grossPay)}
                                  </span>
                                </div>
                              </div>

                              <div className="rounded-xl border border-border/80 border-l-4 border-l-rose-600 bg-card p-4 space-y-2 text-xs">
                                <div className="font-bold text-rose-700 text-sm mb-2">
                                  Itemized Deductions
                                </div>
                                {Number(entry.lopDeduction || 0) > 0 && (
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                      LOP Impact ({Number(entry.lopDays).toFixed(2)} days prorated)
                                    </span>
                                    <span className="font-semibold text-amber-600 tabular-nums">
                                      {formatINR(entry.lopDeduction)}
                                    </span>
                                  </div>
                                )}
                                {(entry.deductionsList || []).length === 0 ? (
                                  <div className="text-muted-foreground">No deductions applied for this period.</div>
                                ) : (
                                  (entry.deductionsList || []).map((item: any, idx: number) => (
                                    <div key={`${item.code || item.name}-${idx}`} className="flex justify-between">
                                      <span className="text-muted-foreground">{item.name}</span>
                                      <span className="font-semibold text-rose-600 tabular-nums">
                                        {formatINR(item.amount)}
                                      </span>
                                    </div>
                                  ))
                                )}
                                <div className="flex justify-between pt-2 border-t border-border/70 font-bold text-sm">
                                  <span>Total Deductions</span>
                                  <span className="text-rose-600 tabular-nums">
                                    {formatINR(entry.deductions)}
                                  </span>
                                </div>
                                <div className="flex justify-between pt-1.5 border-t border-dashed border-border/70 font-bold text-sm">
                                  <span className="text-foreground">Net Take-Home Pay</span>
                                  <span className="text-primary tabular-nums">
                                    {formatINR(entry.netPay)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Attendance Summary */}
                            <div className="rounded-xl border border-border/80 bg-card p-3.5 space-y-2">
                              <div className="text-xs font-semibold text-muted-foreground">
                                Attendance &amp; Overtime Summary
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center">
                                <div className="rounded-lg border border-border/70 bg-muted/30 p-2">
                                  <div className="text-[11px] text-muted-foreground">Working Days</div>
                                  <div className="text-sm font-bold text-foreground mt-0.5">{entry.workingDays}</div>
                                </div>
                                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2">
                                  <div className="text-[11px] text-emerald-700">Present Days</div>
                                  <div className="text-sm font-bold text-emerald-700 mt-0.5">{Number(entry.presentDays).toFixed(2)}</div>
                                </div>
                                <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-2">
                                  <div className="text-[11px] text-rose-700">LOP Days</div>
                                  <div className="text-sm font-bold text-rose-700 mt-0.5">{Number(entry.lopDays).toFixed(2)}</div>
                                </div>
                                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2">
                                  <div className="text-[11px] text-amber-700">Unpaid Leave</div>
                                  <div className="text-sm font-bold text-amber-700 mt-0.5">{Number(entry.unpaidLeave).toFixed(2)}</div>
                                </div>
                                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2">
                                  <div className="text-[11px] text-sky-700">OT Hours</div>
                                  <div className="text-sm font-bold text-sky-700 mt-0.5">{Number(entry.otHours).toFixed(2)}</div>
                                </div>
                                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2">
                                  <div className="text-[11px] text-sky-700">OT Amount</div>
                                  <div className="text-sm font-bold text-sky-700 mt-0.5">{formatINR(entry.otAmount)}</div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>

            {entries.length > 0 && isSheetView && (
              <tfoot>
                <tr className="bg-muted/60 border-t-2 border-border font-bold text-xs">
                  <td className="py-3 px-4 sticky left-0 bg-muted/80 z-10">TOTAL ({entries.length} staff)</td>
                  <td className="py-3 px-3 text-center">—</td>
                  <td className="py-3 px-3 text-center">—</td>
                  <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">{formatINR(columnTotals.basic)}</td>
                  {earningColumns.map((col) => (
                    <td key={`et-${col}`} className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                      {formatINR(columnTotals.earnings[col] || 0)}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right text-emerald-700 bg-emerald-500/10 whitespace-nowrap tabular-nums">
                    {formatINR(columnTotals.gross)}
                  </td>
                  {deductionColumns.map((col) => (
                    <td key={`dt-${col}`} className="py-3 px-3 text-right text-rose-700 whitespace-nowrap tabular-nums">
                      {formatINR(columnTotals.deductionsByComp[col] || 0)}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right text-rose-700 bg-rose-500/10 whitespace-nowrap tabular-nums">
                    {formatINR(columnTotals.deductions)}
                  </td>
                  <td className="py-3 px-3 text-right text-primary bg-primary/10 whitespace-nowrap tabular-nums">
                    {formatINR(columnTotals.net)}
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* 2FA Approve & Release Modal (Lumen 07) */}
      {twoFaOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch justify-end p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 space-y-4 shadow-lg">
            <div>
              <h3 className="text-base font-bold text-foreground">2FA Confirm &amp; Release Payroll</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Enter your 6-digit authenticator verification code to approve {run.title} ({entries.length} employees).
              </p>
            </div>
            <input
              type="text"
              maxLength={6}
              value={twoFaCode}
              onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ""))}
              placeholder="6-digit verification code"
              className="w-full h-10 rounded-lg border border-input bg-background px-3 text-center text-lg tracking-widest font-mono"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setTwoFaOpen(false)}>Cancel</Button>
              <Button
                size="sm"
                disabled={twoFaCode.length !== 6 || submitTwoFaMutation.isPending}
                onClick={() => submitTwoFaMutation.mutate()}
              >
                {submitTwoFaMutation.isPending ? "Verifying..." : "Confirm & Approve"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Request Changes Modal (HumaniZen 11.10) */}
      {changesOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch justify-end p-0 *:h-dvh! *:max-h-dvh! *:rounded-none! *:sm:rounded-l-2xl! *:overflow-y-auto! *:animate-in *:slide-in-from-right *:duration-300 *:ease-out">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 space-y-4 shadow-lg">
            <div>
              <h3 className="text-base font-bold text-foreground">Request Changes on Pay Run</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Describe overtime variances, exclusions, or deductions to review before approval.
              </p>
            </div>
            <textarea
              rows={3}
              value={changesNote}
              onChange={(e) => setChangesNote(e.target.value)}
              placeholder="e.g., Check overtime variances and move missing bank accounts off-cycle..."
              className="w-full rounded-lg border border-input bg-background p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setChangesOpen(false)}>Cancel</Button>
              <Button
                size="sm"
                disabled={!changesNote.trim() || requestChangesMutation.isPending}
                onClick={() => requestChangesMutation.mutate()}
              >
                Submit Change Request
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
