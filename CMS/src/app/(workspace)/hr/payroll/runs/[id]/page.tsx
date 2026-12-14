"use client";

import { Fragment, useState, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { WorkspacePageSkeleton } from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
  type PaydeskStatusTone,
} from "@/components/payroll-ui";
import { toast } from "sonner";

type ReviewFilterKey = "all" | "ready" | "not_reviewed" | "flagged" | "on_hold";

interface EnrichedReviewEntry {
  entry: any;
  employeeId: string;
  empName: string;
  empCode: string;
  departmentName: string;
  isOnHold: boolean;
  isBlocked: boolean;
  isFlagged: boolean;
  isReviewed: boolean;
  statusKey: Exclude<ReviewFilterKey, "all">;
  statusDot: PaydeskStatusTone;
  statusLabel: string;
  momDelta: number | null;
  momDeltaPct: number | null;
  previousNet: number | null;
  reasons: string[];
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HrPayrollRunDetailPage() {
  const params = useParams();
  const runId = String(params?.id || "");
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [adminOverride, setAdminOverride] = useState(false);
  const [viewMode, setViewMode] = useState<"sheet" | "summary">("sheet");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilterKey>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [reviewedEmployeeIds, setReviewedEmployeeIds] = useState<Record<string, boolean>>({});
  const [heldOverrides, setHeldOverrides] = useState<Record<string, boolean>>({});

  // Variance Inspector Drawer
  const [inspectedEmployeeId, setInspectedEmployeeId] = useState<string | null>(null);
  const [overrideBonusDelta, setOverrideBonusDelta] = useState("");
  const [overrideDeductionDelta, setOverrideDeductionDelta] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideHold, setOverrideHold] = useState(false);

  // 2FA Approve & Release (04b) Drawer
  const [twoFaOpen, setTwoFaOpen] = useState(false);
  const [twoFaCode, setTwoFaCode] = useState("");
  const [emailTeamOnRelease, setEmailTeamOnRelease] = useState(true);

  // Request Changes Drawer
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesNote, setChangesNote] = useState("");

  // Primary run detail query
  const { data, isLoading } = useQuery<any>({
    queryKey: ["hr-payroll-run-detail", runId],
    enabled: Boolean(runId),
    queryFn: async () => {
      const res = await api.get(`/api/v1/hr/payroll/runs/${runId}`);
      return res?.data ?? res ?? {};
    },
  });

  // Pre-payroll readiness checklist
  const { data: checklist, refetch: refetchChecklist } = useQuery<any>({
    queryKey: ["hr-payroll-run-checklist", runId],
    enabled: Boolean(runId),
    queryFn: async () => {
      const res = await api.get(`/api/v1/hr/payroll/runs/${runId}/checklist`);
      return res?.data ?? res ?? {};
    },
  });

  // Paydesk MoM bridge for variance deltas & mover reasons
  const { data: bridgeData } = useQuery<any>({
    queryKey: ["paydesk-run-bridge", runId],
    enabled: Boolean(runId),
    queryFn: () => paydeskApi.getRunBridge(runId),
    refetchOnWindowFocus: false,
  });

  // Paydesk pre-approval summary (funding, blocked transfers, dual approval)
  const { data: preApproval, isLoading: isLoadingPreApproval } = useQuery<any>({
    queryKey: ["paydesk-pre-approval", runId],
    enabled: Boolean(runId),
    queryFn: () => paydeskApi.getPreApprovalSummary(runId),
    refetchOnWindowFocus: false,
  });

  const run = data?.run;
  const entries: any[] = useMemo(() => (Array.isArray(data?.entries) ? data.entries : []), [data]);

  const currency = String(
    run?.currency || workspaceCurrency?.defaultCurrency || "INR",
  ).toUpperCase();
  const statutory = useMemo(() => getStatutoryLabels(run?.countryCode || "IN"), [run?.countryCode]);

  const isCompletedRun = useMemo(() => {
    const status = String(run?.displayStatus || run?.status || "").toLowerCase();
    const approval = String(run?.approvalStatus || "").toUpperCase();
    return (
      ["completed", "paid", "disbursed", "closed"].includes(status) ||
      ["OUTPUTS_GENERATED", "CLOSED"].includes(approval)
    );
  }, [run]);

  // Completed run (15 Run detail) supplementary queries
  const { data: costAllocation } = useQuery<any>({
    queryKey: ["paydesk-cost-allocation", runId],
    enabled: Boolean(runId) && isCompletedRun,
    queryFn: () => paydeskApi.getCostAllocation(runId),
    refetchOnWindowFocus: false,
  });

  const { data: approvalChain } = useQuery<any>({
    queryKey: ["paydesk-approval-chain", runId],
    enabled: Boolean(runId) && isCompletedRun,
    queryFn: () => paydeskApi.getRunApprovalChain(runId),
    refetchOnWindowFocus: false,
  });

  const { data: runComments = [] } = useQuery<any[]>({
    queryKey: ["paydesk-run-comments", runId],
    enabled: Boolean(runId) && isCompletedRun,
    queryFn: () => paydeskApi.getRunComments(runId),
    refetchOnWindowFocus: false,
  });

  // Mutations (preserving all existing actions + Paydesk overrides)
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
      const targetIds =
        missingBankIds.length > 0
          ? missingBankIds
          : entries
              .slice(0, 1)
              .map((e: any) => e.employeeId || e.employee?.id)
              .filter(Boolean);
      return api.post(`/api/v1/figma-suite/payroll/runs/${runId}/exclude-offcycle`, {
        employeeIds: targetIds,
        reason: "Moved to off-cycle run (pending verification/bank details)",
      });
    },
    onSuccess: (res: any) => {
      const cnt = (res?.excluded || res?.data?.excluded || []).length;
      toast.success(`Moved ${cnt} blocked employee(s) to Off-Cycle queue.`);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "Off-cycle exclusion failed"),
  });

  const syncAgentMutation = useMutation({
    mutationFn: () => api.post(`/api/v1/hr/payroll/runs/${runId}/sync-agent`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Pre-Payroll Sync Agent completed");
      refetchChecklist();
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "Sync Agent failed"),
  });

  const generateMutation = useMutation({
    mutationFn: () => api.post(`/api/v1/hr/payroll/runs/${runId}/generate-payslips`, {}),
    onSuccess: (res: any) => {
      toast.success(res?.message || "Payslips generated successfully");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-checklist", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-run-bridge", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", runId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-runs"] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate payslips"),
  });

  const overrideEmployeeMutation = useMutation({
    mutationFn: async (payload: {
      employeeId: string;
      bonusDelta?: number;
      deductionDelta?: number;
      holdPayout?: boolean;
      reason?: string;
    }) => paydeskApi.overrideRunEmployee(runId, payload),
    onSuccess: (_res, vars) => {
      if (vars.holdPayout !== undefined) {
        setHeldOverrides((prev) => ({ ...prev, [vars.employeeId]: Boolean(vars.holdPayout) }));
      }
      toast.success(
        vars.holdPayout === true
          ? "Employee payout placed on hold."
          : vars.holdPayout === false
            ? "Employee hold released."
            : "Payroll override applied and run totals recalculated.",
      );
      setOverrideBonusDelta("");
      setOverrideDeductionDelta("");
      setOverrideReason("");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-run-bridge", runId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", runId] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to apply payroll override"),
  });

  // Lookup maps from Paydesk Bridge & Pre-Approval
  const moverByEmployee = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of bridgeData?.biggestMovers || []) {
      if (m?.employeeId) map.set(m.employeeId, m);
    }
    return map;
  }, [bridgeData]);

  const blockedByEmployee = useMemo(() => {
    const map = new Map<string, any>();
    for (const b of preApproval?.blockedTransfers?.items || []) {
      if (b?.employeeId) map.set(b.employeeId, b);
    }
    return map;
  }, [preApproval]);

  // Enrich entries with Paydesk review statuses & variance reasons
  const enrichedEntries: EnrichedReviewEntry[] = useMemo(() => {
    return entries.map((entry: any) => {
      const emp = entry.employee;
      const employeeId = String(entry.employeeId || emp?.id || entry.id);
      const empName = emp
        ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || "Employee"
        : "Employee";
      const empCode = emp?.employeeCode || "—";
      const departmentName = emp?.department?.name || emp?.departmentName || "General";

      const mover = moverByEmployee.get(employeeId);
      const blocked = blockedByEmployee.get(employeeId);
      const blockedReasons: string[] = Array.isArray(blocked?.reasons) ? blocked.reasons : [];

      const isHeldFromServer =
        entry.status === "on_hold" ||
        blockedReasons.some((r) => r.toLowerCase().includes("hold"));
      const isOnHold =
        heldOverrides[employeeId] !== undefined ? heldOverrides[employeeId] : isHeldFromServer;

      const momDelta = mover ? Number(mover.delta || 0) : null;
      const momDeltaPct = mover ? Number(mover.deltaPct || 0) : null;
      const previousNet = mover ? Number(mover.previousNet || 0) : null;

      const reasons: string[] = [];
      for (const br of blockedReasons) {
        if (!reasons.includes(br)) reasons.push(br);
      }
      if (isOnHold && !reasons.some((r) => r.toLowerCase().includes("hold"))) {
        reasons.push("Payout manually placed on hold");
      }
      if (mover && Math.abs(Number(mover.deltaPct || 0)) >= 10) {
        reasons.push(
          `${mover.reason || "Net pay variance"} (${mover.deltaPct > 0 ? "+" : ""}${Number(mover.deltaPct).toFixed(1)}% MoM)`,
        );
      }
      if (Number(entry.lopDays || 0) > 0) {
        reasons.push(`LOP deduction (${Number(entry.lopDays).toFixed(1)} days)`);
      }
      if (Number(entry.otHours || 0) >= 20) {
        reasons.push(`High overtime (${Number(entry.otHours).toFixed(1)} hrs)`);
      }

      const isBlocked = Boolean(blocked && !isOnHold);
      const isFlagged =
        !isOnHold &&
        (isBlocked ||
          (momDeltaPct !== null && Math.abs(momDeltaPct) >= 10) ||
          Number(entry.lopDays || 0) >= 3 ||
          Number(entry.otHours || 0) >= 25);

      const isReviewed = Boolean(reviewedEmployeeIds[employeeId]);

      let statusKey: Exclude<ReviewFilterKey, "all"> = "ready";
      let statusDot: PaydeskStatusTone = "ready";
      let statusLabel = "Ready";

      if (isOnHold) {
        statusKey = "on_hold";
        statusDot = "hold";
        statusLabel = "On hold";
      } else if (isFlagged && !isReviewed) {
        statusKey = "flagged";
        statusDot = isBlocked ? "missing" : "warning";
        statusLabel = "Flagged";
      } else if (!isReviewed && (reasons.length > 0 || (momDeltaPct !== null && Math.abs(momDeltaPct) >= 5))) {
        statusKey = "not_reviewed";
        statusDot = "warning";
        statusLabel = "Not reviewed";
      } else {
        statusKey = "ready";
        statusDot = "ready";
        statusLabel = "Ready";
      }

      return {
        entry,
        employeeId,
        empName,
        empCode,
        departmentName,
        isOnHold,
        isBlocked,
        isFlagged,
        isReviewed,
        statusKey,
        statusDot,
        statusLabel,
        momDelta,
        momDeltaPct,
        previousNet,
        reasons,
      };
    });
  }, [entries, moverByEmployee, blockedByEmployee, heldOverrides, reviewedEmployeeIds]);

  const filterCounts = useMemo(() => {
    const counts: Record<ReviewFilterKey, number> = {
      all: enrichedEntries.length,
      ready: 0,
      not_reviewed: 0,
      flagged: 0,
      on_hold: 0,
    };
    for (const item of enrichedEntries) {
      counts[item.statusKey] += 1;
    }
    return counts;
  }, [enrichedEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedEntries.filter((item) => {
      if (reviewFilter !== "all" && item.statusKey !== reviewFilter) return false;
      if (!q) return true;
      return (
        item.empName.toLowerCase().includes(q) ||
        item.empCode.toLowerCase().includes(q) ||
        item.departmentName.toLowerCase().includes(q)
      );
    });
  }, [enrichedEntries, reviewFilter, searchTerm]);

  const inspectedItem = useMemo(
    () => enrichedEntries.find((i) => i.employeeId === inspectedEmployeeId) || null,
    [enrichedEntries, inspectedEmployeeId],
  );

  const openInspector = (item: EnrichedReviewEntry) => {
    setInspectedEmployeeId(item.employeeId);
    setOverrideHold(item.isOnHold);
    setOverrideBonusDelta("");
    setOverrideDeductionDelta("");
    setOverrideReason("");
  };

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
    for (const item of filteredEntries) {
      const entry = item.entry;
      totals.basic += Number(entry.basicSalary || 0);
      totals.gross += Number(entry.grossPay || 0);
      totals.deductions += Number(entry.deductions || 0);
      totals.net += Number(entry.netPay || 0);
      for (const col of earningColumns) {
        totals.earnings[col] = (totals.earnings[col] || 0) + Number(entry.earningsMap?.[col] || 0);
      }
      for (const col of deductionColumns) {
        totals.deductionsByComp[col] =
          (totals.deductionsByComp[col] || 0) + Number(entry.deductionsMap?.[col] || 0);
      }
    }
    return totals;
  }, [filteredEntries, earningColumns, deductionColumns]);

  // Department Cost Split for Completed Run (15 Run detail)
  const completedDeptSplit = useMemo(() => {
    const allocs: any[] = Array.isArray(costAllocation?.allocations) ? costAllocation.allocations : [];
    if (allocs.length > 0) {
      const total = allocs.reduce((s, a) => s + Number(a.totalCost || 0), 0) || 1;
      return allocs.slice(0, 6).map((a) => ({
        name: a.name || a.code || "General",
        cost: Number(a.totalCost || 0),
        headcount: Number(a.headcountWeight || 0),
        pct: Math.round((Number(a.totalCost || 0) / total) * 100),
      }));
    }
    const map = new Map<string, { name: string; cost: number; headcount: number }>();
    for (const item of enrichedEntries) {
      const cur = map.get(item.departmentName) || { name: item.departmentName, cost: 0, headcount: 0 };
      cur.cost += Number(item.entry.grossPay || 0);
      cur.headcount += 1;
      map.set(item.departmentName, cur);
    }
    const list = Array.from(map.values()).sort((a, b) => b.cost - a.cost);
    const total = list.reduce((s, d) => s + d.cost, 0) || 1;
    return list.slice(0, 6).map((d) => ({
      ...d,
      pct: Math.round((d.cost / total) * 100),
    }));
  }, [costAllocation, enrichedEntries]);

  const handleExportMasterExcel = async () => {
    if (!run) return;
    try {
      await api.download(
        `/api/v1/hr/payroll/runs/${runId}/export/master-excel`,
        `Master_Payroll_${run.periodYear}_${String(run.periodMonth).padStart(2, "0")}.xlsx`,
      );
      toast.success("Master Payroll Excel downloaded");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export Master Excel");
    }
  };

  if (isLoading) {
    return (
      <div className="w-full min-w-0 space-y-6 page-enter">
        <WorkspacePageSkeleton kpiCount={4} showChart={false} tableRows={6} />
      </div>
    );
  }

  if (!run) {
    return (
      <div className="w-full min-w-0 space-y-6 page-enter">
        <PageHeader
          title="Payroll Run"
          description="Review employee pay items, variance drivers, and approvals."
          actions={
            <Link href="/hr/payroll/runs">
              <Button variant="outline" size="sm" className="gap-1.5">
                <i className="ph ph-arrow-left text-sm" />
                Back to Payroll Runs
              </Button>
            </Link>
          }
        />
        <EmptyState
          illustration="receipts"
          title="Payroll run not found"
          description="This payroll run may have been removed or belongs to another workspace."
          actionLabel="View all payroll runs"
          onAction={() => {
            window.location.href = "/hr/payroll/runs";
          }}
        />
      </div>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isSheetView = viewMode === "sheet";
  const totalCols = isSheetView ? 10 + earningColumns.length + deductionColumns.length : 10;
  const periodLabel =
    run.periodMonth && run.periodYear
      ? `${MONTH_NAMES[(Number(run.periodMonth) - 1) % 12] || ""} ${run.periodYear}`
      : run.title;

  const blockedCount = Number(preApproval?.blockedTransfers?.count || 0);
  const blockedItems: any[] = Array.isArray(preApproval?.blockedTransfers?.items)
    ? preApproval.blockedTransfers.items
    : [];
  const fundingInfo = preApproval?.funding || null;
  const readyTransferCount = Math.max(0, entries.length - blockedCount);
  const netDeltaPct =
    bridgeData?.netDeltaPct !== undefined && bridgeData?.previousRun
      ? Number(bridgeData.netDeltaPct)
      : null;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title={run.title}
        description="Dynamic salary sheet driven by configured Salary Components, attendance/LOP, variance guardrails, and statutory deductions."
        badge={
          <Badge variant={isCompletedRun ? "success" : "soft"} className="capitalize">
            {run.displayStatus || run.status || "Draft"}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportMasterExcel}
              className="h-9 gap-1.5"
            >
              <ExcelIcon className="size-4" />
              <span>Master Excel</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={syncAgentMutation.isPending}
              onClick={() => syncAgentMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <i
                className={`ph ph-robot text-base text-primary ${syncAgentMutation.isPending ? "animate-spin" : ""}`}
              />
              <span>{syncAgentMutation.isPending ? "Syncing..." : "Run Sync Agent"}</span>
            </Button>
            <Button
              size="sm"
              variant="soft"
              disabled={
                generateMutation.isPending || (checklist && !checklist.canRun && !adminOverride)
              }
              onClick={() => generateMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <PdfIcon className="size-4" />
              <span>{generateMutation.isPending ? "Generating..." : "Generate Payslips"}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => excludeOffCycleMutation.mutate()}
              disabled={excludeOffCycleMutation.isPending || entries.length === 0}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-arrow-bend-up-right text-base" />
              <span>Move Unready to Off-Cycle</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setChangesOpen(true)}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-chat-circle-dots text-base" />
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

      {/* Pay Run Stage Bar (Stage 3: Review & Approve) */}
      <PayRunStageBar
        activeStage={isCompletedRun ? "payslips" : "review"}
        periodLabel={periodLabel}
        statusText={
          blockedCount > 0
            ? `${blockedCount} blocked transfer${blockedCount === 1 ? "" : "s"}`
            : `${entries.length} employees in run`
        }
        stages={{
          review: { href: `/hr/payroll/runs/${runId}`, badge: filterCounts.flagged || undefined },
          pay: { href: `/hr/payroll/disbursements?runId=${runId}` },
        }}
      />

      {/* Direct Paydesk Workflow Navigation Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            Review Tools
          </span>
          <Button asChild size="xs" variant="soft" className="gap-1.5">
            <Link href={`/hr/payroll/runs/${runId}/bridge`}>
              <i className="ph ph-chart-bar-horizontal text-xs" />
              <span>MoM Bridge</span>
            </Link>
          </Button>
          <Button asChild size="xs" variant="outline" className="gap-1.5">
            <Link href="/hr/payroll/simulator">
              <i className="ph ph-sliders-horizontal text-xs" />
              <span>What-If Simulator</span>
            </Link>
          </Button>
          <Button asChild size="xs" variant="outline" className="gap-1.5">
            <Link href={`/hr/payroll/approvals?runId=${runId}`}>
              <i className="ph ph-seal-check text-xs" />
              <span>Approvals</span>
            </Link>
          </Button>
          <Button asChild size="xs" variant="outline" className="gap-1.5">
            <Link href={`/hr/payroll/cost-allocation?runId=${runId}`}>
              <i className="ph ph-chart-pie-slice text-xs" />
              <span>Cost Allocation</span>
            </Link>
          </Button>
          <Button asChild size="xs" variant="outline" className="gap-1.5">
            <Link href={`/hr/payroll/disbursements?runId=${runId}`}>
              <i className="ph ph-bank text-xs" />
              <span>Bulk Payment</span>
            </Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="ph ph-calendar-blank text-sm" />
            <strong className="text-foreground">Period:</strong> {run.payPeriodStart} →{" "}
            {run.payPeriodEnd}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="ph ph-clock text-sm" />
            <strong className="text-foreground">Pay Date:</strong> {run.payDate}
          </span>
          <Badge variant="success" className="text-[11px]">
            {run.frequency}
          </Badge>
        </div>
      </div>

      {/* 4 Paydesk KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Total Employees"
          value={run.employeeCount ?? entries.length}
          icon="ph ph-users"
          benchmark={`${filterCounts.ready} ready · ${filterCounts.flagged} flagged · ${filterCounts.on_hold} on hold`}
          progress={{
            percent:
              entries.length > 0 ? Math.round((filterCounts.ready / entries.length) * 100) : 0,
            tone: filterCounts.flagged > 0 ? "amber" : "success",
          }}
        />
        <PaydeskKpiTile
          label="Gross Pay"
          value={formatCompactCurrency(run.grossPay, currency)}
          icon="ph ph-trend-up"
          benchmark={`Exact ${formatCurrency(run.grossPay, currency)}`}
        />
        <PaydeskKpiTile
          label={`Deductions & ${statutory.incomeTax}`}
          value={formatCompactCurrency(run.totalDeductions, currency)}
          icon="ph ph-trend-down"
          benchmark={`Withheld ${formatCurrency(run.totalDeductions, currency)}`}
        />
        <PaydeskKpiTile
          label="Net Take-Home Pay"
          value={formatCompactCurrency(run.netPay, currency)}
          delta={
            netDeltaPct !== null
              ? {
                  value: `${netDeltaPct > 0 ? "+" : ""}${netDeltaPct.toFixed(1)}%`,
                  label: "vs prior run",
                }
              : undefined
          }
          icon="ph ph-wallet"
          benchmark={`Exact ${formatCurrency(run.netPay, currency)}`}
          href={`/hr/payroll/runs/${runId}/bridge`}
        />
      </div>

      {/* Blocked Transfers / Variance Banner */}
      {blockedCount > 0 && (
        <ExplainabilityStrip
          tone="danger"
          title={`${blockedCount} employee transfer${blockedCount === 1 ? "" : "s"} currently blocked`}
          description={`Missing bank account/IFSC, zero net pay, or manual hold detected. Inspect flagged rows or move unready staff to off-cycle before releasing bank files.`}
          action={{
            label: "Filter Flagged",
            onClick: () => setReviewFilter("flagged"),
            icon: "ph ph-funnel",
          }}
        />
      )}

      {/* 15 Run Detail: Completed Summary Strip (Department Cost Split + Compliance Artifacts + Audit Log) */}
      {isCompletedRun && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Department Cost Split */}
            <Card className="xl:col-span-5">
              <PaydeskCardHeader
                title="Department Cost Split"
                subtitle="Finalized employer cost allocation across cost centers"
                icon="ph ph-buildings"
                badge={{ label: "Finalized", variant: "success" }}
                action={
                  <Button asChild size="xs" variant="ghost">
                    <Link href={`/hr/payroll/cost-allocation?runId=${runId}`}>Full Split</Link>
                  </Button>
                }
              />
              <CardContent className="p-4 sm:p-5 space-y-3.5">
                {completedDeptSplit.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="charts"
                    title="No cost center breakdown"
                    description="Department cost allocation appears once payslips are generated."
                  />
                ) : (
                  completedDeptSplit.map((dept, idx) => (
                    <HatchedBar
                      key={dept.name}
                      label={`${dept.name} (${dept.headcount} staff)`}
                      valueText={`${formatCompactCurrency(dept.cost, currency)} · ${dept.pct}%`}
                      percent={dept.pct}
                      tone={idx === 0 ? "primary" : idx === 1 ? "success" : idx === 2 ? "amber" : "neutral"}
                      height="sm"
                    />
                  ))
                )}
              </CardContent>
            </Card>

            {/* 4 Downloadable Compliance Artifacts */}
            <Card className="xl:col-span-7">
              <PaydeskCardHeader
                title="Compliance Artifacts & Filing Pack"
                subtitle={`Audit-ready exports for ${periodLabel} (${statutory.filingCadence})`}
                icon="ph ph-file-archive"
                badge={{ label: "4 artifacts", variant: "soft" }}
              />
              <CardContent className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      <ExcelIcon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        Master Payroll Register
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Full component-level sheet with LOP, OT, and net payouts (.xlsx)
                      </p>
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={handleExportMasterExcel}
                    className="w-full justify-center gap-1.5"
                  >
                    <ExcelIcon className="size-3.5" />
                    Download Excel
                  </Button>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                      <i className="ph ph-scales text-base" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        {statutory.pension} / {statutory.healthInsurance} / {statutory.incomeTax} Challan
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Statutory register and ECR filing summary ({statutory.periodicReturn})
                      </p>
                    </div>
                  </div>
                  <Button asChild size="xs" variant="outline" className="w-full justify-center gap-1.5">
                    <Link href="/hr/payroll/statutory-registers">
                      <i className="ph ph-arrow-up-right text-xs" />
                      Open Statutory Pack
                    </Link>
                  </Button>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 border border-sky-500/20">
                      <i className="ph ph-bank text-base" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        Bank Disbursement Advice
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Multi-bank payout files, UTR receipts, and settlement reconciliation
                      </p>
                    </div>
                  </div>
                  <Button asChild size="xs" variant="outline" className="w-full justify-center gap-1.5">
                    <Link href={`/hr/payroll/disbursements?runId=${runId}`}>
                      <i className="ph ph-arrow-up-right text-xs" />
                      View Bank Batches
                    </Link>
                  </Button>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 border border-purple-500/20">
                      <i className="ph ph-notebook text-base" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">
                        GL Journal &amp; Cost Allocation
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Balanced double-entry payroll journal ready for accounting sync
                      </p>
                    </div>
                  </div>
                  <Button asChild size="xs" variant="outline" className="w-full justify-center gap-1.5">
                    <Link href={`/hr/payroll/cost-allocation?runId=${runId}`}>
                      <i className="ph ph-arrow-up-right text-xs" />
                      Inspect Journal
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Completed Run Audit Log Timeline */}
          <Card>
            <PaydeskCardHeader
              title="Run Audit Log & Sign-Off Timeline"
              subtitle="Immutable approval chain, timestamped sign-offs, and reviewer notes"
              icon="ph ph-clock-counter-clockwise"
            />
            <CardContent className="p-4 sm:p-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(approvalChain?.steps || []).map((st: any) => (
                  <div
                    key={st.step}
                    className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex items-start gap-3"
                  >
                    <span
                      className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        st.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {st.status === "completed" ? (
                        <i className="ph-bold ph-check text-[11px]" />
                      ) : (
                        st.step
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">{st.role}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {st.actor || "System"}
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                        {st.actedAt ? formatDateTime(st.actedAt) : "Recorded on completion"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {Array.isArray(runComments) && runComments.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/60 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Approver Notes ({runComments.length})
                  </div>
                  {runComments.slice(-3).map((c: any) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg bg-muted/30 px-3 py-2"
                    >
                      <span>
                        <strong className="text-foreground">{c.authorName}</strong>{" "}
                        <span className="text-muted-foreground">({c.authorRole}):</span>{" "}
                        {c.message}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatDateTime(c.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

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
                    ? ` • Last synced ${formatDateTime(checklist.lastSyncedAt)}`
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
                variant="success"
                onClick={() => syncAgentMutation.mutate()}
                disabled={syncAgentMutation.isPending}
                className="h-8 gap-1.5 text-xs"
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
                  <p className="text-xs text-muted-foreground leading-relaxed">{chk.description}</p>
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
        <div className="p-4 border-b border-border/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {isSheetView ? "Salary Components Sheet" : "Employee Payroll Entries"}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Showing {filteredEntries.length} of {entries.length} employee
                {entries.length === 1 ? "" : "s"} • {earningColumns.length} earning component
                {earningColumns.length === 1 ? "" : "s"} • {deductionColumns.length} deduction
                component{deductionColumns.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <i className="ph ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search employee or dept..."
                  className="h-8 w-48 pl-8 text-xs"
                />
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 p-1 bg-muted/30">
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
          </div>

          {/* Paydesk Review Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Review status filter">
            {(
              [
                { key: "all", label: "All", tone: null },
                { key: "ready", label: "Ready", tone: "ready" as PaydeskStatusTone },
                { key: "not_reviewed", label: "Not reviewed", tone: "warning" as PaydeskStatusTone },
                { key: "flagged", label: "Flagged", tone: "missing" as PaydeskStatusTone },
                { key: "on_hold", label: "On hold", tone: "hold" as PaydeskStatusTone },
              ] as const
            ).map((tab) => {
              const active = reviewFilter === tab.key;
              const count = filterCounts[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setReviewFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-primary/35 bg-primary/10 text-primary font-semibold"
                      : "border-border/70 bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  {tab.tone && <PaydeskStatusDot status={tab.tone} ring={false} />}
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none ${
                      active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                <th className="py-3 px-4 sticky left-0 bg-muted/80 backdrop-blur-xs z-10 min-w-[215px]">
                  Employee
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Review Status</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">MoM %</th>
                {isSheetView ? (
                  <>
                    <th className="py-3 px-3 text-center whitespace-nowrap">Days (P/W)</th>
                    <th className="py-3 px-3 text-center whitespace-nowrap">LOP</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                      Basic
                    </th>
                    {earningColumns.map((col) => (
                      <th
                        key={`eh-${col}`}
                        className="py-3 px-3 text-right whitespace-nowrap text-emerald-700 dark:text-emerald-400"
                      >
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-emerald-500/5 text-emerald-700 dark:text-emerald-400">
                      Gross Pay
                    </th>
                    {deductionColumns.map((col) => (
                      <th
                        key={`dh-${col}`}
                        className="py-3 px-3 text-right whitespace-nowrap text-rose-700 dark:text-rose-400"
                      >
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-rose-500/5 text-rose-700 dark:text-rose-400">
                      Total Ded.
                    </th>
                    <th className="py-3 px-3 text-right whitespace-nowrap bg-primary/5 text-primary">
                      Net Pay
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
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
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="p-4">
                    <EmptyState
                      compact
                      illustration="receipts"
                      title={
                        entries.length === 0
                          ? "No payroll entries generated yet"
                          : "No employees match this review filter"
                      }
                      description={
                        entries.length === 0
                          ? 'Click "Generate Payslips" above to calculate payroll from active salaries and components.'
                          : "Try clearing the search input or switching back to the All tab."
                      }
                      actionLabel={entries.length === 0 ? "Generate Payslips" : "Show All Employees"}
                      onAction={() => {
                        if (entries.length === 0) {
                          generateMutation.mutate();
                        } else {
                          setReviewFilter("all");
                          setSearchTerm("");
                        }
                      }}
                    />
                  </td>
                </tr>
              ) : (
                filteredEntries.map((item) => {
                  const { entry, employeeId, empName, empCode, isOnHold, momDeltaPct } = item;
                  const isExpanded = Boolean(expandedIds[entry.id]);
                  const isSelected = inspectedEmployeeId === employeeId;
                  const emp = entry.employee;
                  const initials = emp
                    ? `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase() || "E"
                    : "E";

                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className={`transition-colors ${
                          isSelected
                            ? "bg-primary/5"
                            : item.statusKey === "flagged"
                              ? "bg-amber-500/[0.03] hover:bg-amber-500/[0.07]"
                              : "hover:bg-muted/30"
                        }`}
                      >
                        <td className="py-3 px-4 sticky left-0 bg-card z-10">
                          <button
                            type="button"
                            onClick={() => openInspector(item)}
                            className="flex items-center gap-2.5 text-left group cursor-pointer w-full"
                          >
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
                              <div className="font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                                {empName}
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {empCode} • {item.departmentName}
                              </div>
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openInspector(item)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted/60 transition-colors"
                            title="Inspect variance & override"
                          >
                            <PaydeskStatusDot
                              status={item.statusDot}
                              label={item.statusLabel}
                              pulse={item.statusKey === "flagged"}
                            />
                          </button>
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                          {momDeltaPct !== null ? (
                            <Badge
                              variant={
                                Math.abs(momDeltaPct) >= 10
                                  ? "warning"
                                  : momDeltaPct > 0
                                    ? "success"
                                    : momDeltaPct < 0
                                      ? "destructive"
                                      : "outline"
                              }
                              className="px-1.5 py-0 text-[10px] tabular-nums"
                            >
                              {momDeltaPct > 0 ? "+" : ""}
                              {momDeltaPct.toFixed(1)}%
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>

                        {isSheetView ? (
                          <>
                            <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                              <span className="font-semibold text-emerald-600">
                                {Number(entry.presentDays).toFixed(1)}
                              </span>
                              <span className="text-muted-foreground">/{entry.workingDays}</span>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-rose-600 tabular-nums">
                              {Number(entry.lopDays).toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right font-medium whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.basicSalary, currency)}
                            </td>
                            {earningColumns.map((col) => (
                              <td
                                key={`ev-${entry.id}-${col}`}
                                className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-foreground"
                              >
                                {formatCurrency(Number(entry.earningsMap?.[col] || 0), currency)}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-semibold text-emerald-600 bg-emerald-500/5 whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.grossPay, currency)}
                            </td>
                            {deductionColumns.map((col) => (
                              <td
                                key={`dv-${entry.id}-${col}`}
                                className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-rose-600"
                              >
                                {formatCurrency(Number(entry.deductionsMap?.[col] || 0), currency)}
                              </td>
                            ))}
                            <td className="py-3 px-3 text-right font-semibold text-rose-600 bg-rose-500/5 whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.deductions, currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-primary bg-primary/5 whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.netPay, currency)}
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
                            <td className="py-3 px-3 text-right font-semibold text-emerald-600 whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.grossPay, currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-rose-600 whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.deductions, currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-primary whitespace-nowrap tabular-nums">
                              {formatCurrency(entry.netPay, currency)}
                            </td>
                          </>
                        )}

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant={isSelected ? "primary" : "soft"}
                              size="xs"
                              onClick={() => openInspector(item)}
                              className="h-7 text-[11px] gap-1"
                              title="Inspect variance & override pay"
                            >
                              <i className="ph ph-sliders text-xs" />
                              <span>Inspect</span>
                            </Button>
                            <Button
                              type="button"
                              variant={isOnHold ? "warning" : "outline"}
                              size="xs"
                              disabled={overrideEmployeeMutation.isPending || isCompletedRun}
                              onClick={() =>
                                overrideEmployeeMutation.mutate({
                                  employeeId,
                                  holdPayout: !isOnHold,
                                  reason: isOnHold
                                    ? "Released from review hold"
                                    : "Placed on hold during payroll review",
                                })
                              }
                              className="h-7 text-[11px] gap-1"
                              title={isOnHold ? "Release payout hold" : "Hold payout"}
                            >
                              <i className={`ph ${isOnHold ? "ph-play" : "ph-pause"} text-xs`} />
                              <span>{isOnHold ? "Release" : "Hold"}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => toggleExpand(entry.id)}
                              className="h-7 text-[11px] gap-1"
                            >
                              <i
                                className={`ph ${isExpanded ? "ph-caret-up" : "ph-caret-down"} text-xs`}
                              />
                              <span>{isExpanded ? "Hide" : "Breakdown"}</span>
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-muted/20">
                          <td colSpan={totalCols} className="p-4 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="rounded-xl border border-border/80 border-l-4 border-l-emerald-600 bg-card p-4 space-y-2 text-xs">
                                <div className="font-bold text-emerald-700 dark:text-emerald-400 text-sm mb-2">
                                  Itemized Earnings
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">Basic Salary</span>
                                  <span className="font-semibold text-foreground tabular-nums">
                                    {formatCurrency(entry.basicSalary, currency)}
                                  </span>
                                </div>
                                {(entry.earningsList || []).map((ei: any, idx: number) => (
                                  <div
                                    key={`${ei.code || ei.name}-${idx}`}
                                    className="flex justify-between"
                                  >
                                    <span className="text-muted-foreground">{ei.name}</span>
                                    <span className="font-semibold text-foreground tabular-nums">
                                      {formatCurrency(ei.amount, currency)}
                                    </span>
                                  </div>
                                ))}
                                {Number(entry.otAmount || 0) > 0 &&
                                  !(entry.earningsList || []).some(
                                    (e: any) => String(e.code || "").toUpperCase() === "OVERTIME",
                                  ) && (
                                    <div className="flex justify-between">
                                      <span className="text-muted-foreground">
                                        Overtime ({Number(entry.otHours).toFixed(1)} hrs)
                                      </span>
                                      <span className="font-semibold text-emerald-600 tabular-nums">
                                        {formatCurrency(entry.otAmount, currency)}
                                      </span>
                                    </div>
                                  )}
                                <div className="flex justify-between pt-2 border-t border-border/70 font-bold text-sm">
                                  <span>Gross Pay</span>
                                  <span className="text-emerald-600 tabular-nums">
                                    {formatCurrency(entry.grossPay, currency)}
                                  </span>
                                </div>
                              </div>

                              <div className="rounded-xl border border-border/80 border-l-4 border-l-rose-600 bg-card p-4 space-y-2 text-xs">
                                <div className="font-bold text-rose-700 dark:text-rose-400 text-sm mb-2">
                                  Itemized Deductions
                                </div>
                                {Number(entry.lopDeduction || 0) > 0 && (
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                      LOP Impact ({Number(entry.lopDays).toFixed(2)} days prorated)
                                    </span>
                                    <span className="font-semibold text-amber-600 tabular-nums">
                                      {formatCurrency(entry.lopDeduction, currency)}
                                    </span>
                                  </div>
                                )}
                                {(entry.deductionsList || []).length === 0 ? (
                                  <div className="text-muted-foreground">
                                    No deductions applied for this period.
                                  </div>
                                ) : (
                                  (entry.deductionsList || []).map((di: any, idx: number) => (
                                    <div
                                      key={`${di.code || di.name}-${idx}`}
                                      className="flex justify-between"
                                    >
                                      <span className="text-muted-foreground">{di.name}</span>
                                      <span className="font-semibold text-rose-600 tabular-nums">
                                        {formatCurrency(di.amount, currency)}
                                      </span>
                                    </div>
                                  ))
                                )}
                                <div className="flex justify-between pt-2 border-t border-border/70 font-bold text-sm">
                                  <span>Total Deductions</span>
                                  <span className="text-rose-600 tabular-nums">
                                    {formatCurrency(entry.deductions, currency)}
                                  </span>
                                </div>
                                <div className="flex justify-between pt-1.5 border-t border-dashed border-border/70 font-bold text-sm">
                                  <span className="text-foreground">Net Take-Home Pay</span>
                                  <span className="text-primary tabular-nums">
                                    {formatCurrency(entry.netPay, currency)}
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
                                  <div className="text-[11px] text-muted-foreground">
                                    Working Days
                                  </div>
                                  <div className="text-sm font-bold text-foreground mt-0.5">
                                    {entry.workingDays}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2">
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                    Present Days
                                  </div>
                                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                                    {Number(entry.presentDays).toFixed(2)}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-2">
                                  <div className="text-[11px] text-rose-700 dark:text-rose-400">
                                    LOP Days
                                  </div>
                                  <div className="text-sm font-bold text-rose-700 dark:text-rose-400 mt-0.5">
                                    {Number(entry.lopDays).toFixed(2)}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2">
                                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                    Unpaid Leave
                                  </div>
                                  <div className="text-sm font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                                    {Number(entry.unpaidLeave).toFixed(2)}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2">
                                  <div className="text-[11px] text-sky-700 dark:text-sky-400">
                                    OT Hours
                                  </div>
                                  <div className="text-sm font-bold text-sky-700 dark:text-sky-400 mt-0.5">
                                    {Number(entry.otHours).toFixed(2)}
                                  </div>
                                </div>
                                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-2">
                                  <div className="text-[11px] text-sky-700 dark:text-sky-400">
                                    OT Amount
                                  </div>
                                  <div className="text-sm font-bold text-sky-700 dark:text-sky-400 mt-0.5">
                                    {formatCurrency(entry.otAmount, currency)}
                                  </div>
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

            {filteredEntries.length > 0 && isSheetView && (
              <tfoot>
                <tr className="bg-muted/60 border-t-2 border-border font-bold text-xs">
                  <td className="py-3 px-4 sticky left-0 bg-muted/80 z-10">
                    TOTAL ({filteredEntries.length} staff)
                  </td>
                  <td className="py-3 px-3">—</td>
                  <td className="py-3 px-3 text-right">—</td>
                  <td className="py-3 px-3 text-center">—</td>
                  <td className="py-3 px-3 text-center">—</td>
                  <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                    {formatCurrency(columnTotals.basic, currency)}
                  </td>
                  {earningColumns.map((col) => (
                    <td
                      key={`et-${col}`}
                      className="py-3 px-3 text-right whitespace-nowrap tabular-nums"
                    >
                      {formatCurrency(columnTotals.earnings[col] || 0, currency)}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 whitespace-nowrap tabular-nums">
                    {formatCurrency(columnTotals.gross, currency)}
                  </td>
                  {deductionColumns.map((col) => (
                    <td
                      key={`dt-${col}`}
                      className="py-3 px-3 text-right text-rose-700 dark:text-rose-400 whitespace-nowrap tabular-nums"
                    >
                      {formatCurrency(columnTotals.deductionsByComp[col] || 0, currency)}
                    </td>
                  ))}
                  <td className="py-3 px-3 text-right text-rose-700 dark:text-rose-400 bg-rose-500/10 whitespace-nowrap tabular-nums">
                    {formatCurrency(columnTotals.deductions, currency)}
                  </td>
                  <td className="py-3 px-3 text-right text-primary bg-primary/10 whitespace-nowrap tabular-nums">
                    {formatCurrency(columnTotals.net, currency)}
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Right-Hand Variance Inspector & Quick Override Drawer */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch justify-end p-0">
          <div className="w-full max-w-lg h-dvh bg-card border-l border-border shadow-xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/80">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-foreground truncate">
                    {inspectedItem.empName}
                  </h3>
                  <PaydeskStatusDot
                    status={inspectedItem.statusDot}
                    label={inspectedItem.statusLabel}
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {inspectedItem.empCode} • {inspectedItem.departmentName}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                onClick={() => setInspectedEmployeeId(null)}
                aria-label="Close inspector"
              >
                <i className="ph ph-x text-base" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Top Net & MoM Delta Summary */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Current Net Pay
                  </div>
                  <div className="text-xl font-bold text-foreground tabular-nums mt-1">
                    {formatCurrency(inspectedItem.entry.netPay, currency)}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                    Gross {formatCurrency(inspectedItem.entry.grossPay, currency)}
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Month-on-Month
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-xl font-bold text-foreground tabular-nums">
                      {inspectedItem.momDeltaPct !== null
                        ? `${inspectedItem.momDeltaPct > 0 ? "+" : ""}${inspectedItem.momDeltaPct.toFixed(1)}%`
                        : "Baseline"}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                    {inspectedItem.previousNet !== null
                      ? `Prior ${formatCurrency(inspectedItem.previousNet, currency)}`
                      : "No prior month slip"}
                  </div>
                </div>
              </div>

              {/* Plain-language Reason Chips via ExplainabilityStrip */}
              <ExplainabilityStrip
                compact
                tone={
                  inspectedItem.isBlocked
                    ? "danger"
                    : inspectedItem.isFlagged || inspectedItem.isOnHold
                      ? "warning"
                      : "success"
                }
                title={
                  inspectedItem.reasons.length > 0
                    ? "Variance & review signals"
                    : "No anomalies detected"
                }
                description={
                  inspectedItem.reasons.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {inspectedItem.reasons.map((r, i) => (
                        <Badge key={`${r}-${i}`} variant="outline" className="text-[11px] bg-card">
                          {r}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    "Net pay and attendance align with prior cycle benchmarks and statutory rules."
                  )
                }
              />

              {/* Itemized Earnings & Deductions */}
              <div className="rounded-xl border border-border/80 overflow-hidden">
                <div className="px-4 py-2.5 bg-muted/40 border-b border-border/70 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Itemized Earnings &amp; Deductions
                </div>
                <PaydeskDetailRow
                  label="Basic Salary"
                  value={formatCurrency(inspectedItem.entry.basicSalary, currency)}
                />
                {(inspectedItem.entry.earningsList || []).map((ei: any, idx: number) => (
                  <PaydeskDetailRow
                    key={`ins-e-${idx}`}
                    label={ei.name}
                    subtitle="Earning"
                    value={formatCurrency(ei.amount, currency)}
                  />
                ))}
                {Number(inspectedItem.entry.lopDeduction || 0) > 0 && (
                  <PaydeskDetailRow
                    label={`LOP (${Number(inspectedItem.entry.lopDays).toFixed(1)} days)`}
                    subtitle="Prorated deduction"
                    value={formatCurrency(-Math.abs(Number(inspectedItem.entry.lopDeduction)), currency, {
                      signed: true,
                    })}
                  />
                )}
                {(inspectedItem.entry.deductionsList || []).map((di: any, idx: number) => (
                  <PaydeskDetailRow
                    key={`ins-d-${idx}`}
                    label={di.name}
                    subtitle="Deduction"
                    value={formatCurrency(-Math.abs(Number(di.amount)), currency, { signed: true })}
                  />
                ))}
                <PaydeskDetailRow
                  label="Net Take-Home Pay"
                  emphasis
                  value={formatCurrency(inspectedItem.entry.netPay, currency)}
                />
              </div>

              {/* Quick Override Form */}
              <div className="rounded-xl border border-border/80 p-4 space-y-3.5 bg-muted/15">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-foreground">Quick Pay Override</div>
                    <p className="text-[11px] text-muted-foreground">
                      Apply one-time bonus/deduction delta or place payout on hold.
                    </p>
                  </div>
                  <Badge variant="soft" className="text-[10px]">
                    Audit logged
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Bonus / Earning Delta</Label>
                    <Input
                      type="number"
                      placeholder="0"
                      value={overrideBonusDelta}
                      onChange={(e) => setOverrideBonusDelta(e.target.value)}
                      disabled={isCompletedRun}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Deduction Delta</Label>
                    <Input
                      type="number"
                      placeholder="0"
                      value={overrideDeductionDelta}
                      onChange={(e) => setOverrideDeductionDelta(e.target.value)}
                      disabled={isCompletedRun}
                      className="h-8 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Override Reason</Label>
                  <Input
                    placeholder="e.g. Spot bonus approved by Finance / LOP correction"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    disabled={isCompletedRun}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-3 py-2">
                  <div>
                    <div className="text-xs font-medium text-foreground">Hold payout for this run</div>
                    <div className="text-[11px] text-muted-foreground">
                      Excludes employee from bank batch until released
                    </div>
                  </div>
                  <Switch
                    checked={overrideHold}
                    onCheckedChange={setOverrideHold}
                    disabled={isCompletedRun}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setReviewedEmployeeIds((prev) => ({
                        ...prev,
                        [inspectedItem.employeeId]: true,
                      }));
                      toast.success(`${inspectedItem.empName} marked as reviewed`);
                    }}
                    className="gap-1.5"
                  >
                    <i className="ph ph-check-circle text-sm text-emerald-600" />
                    Mark Reviewed
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={isCompletedRun || overrideEmployeeMutation.isPending}
                    onClick={() => {
                      overrideEmployeeMutation.mutate({
                        employeeId: inspectedItem.employeeId,
                        bonusDelta: Number(overrideBonusDelta || 0),
                        deductionDelta: Number(overrideDeductionDelta || 0),
                        holdPayout: overrideHold,
                        reason: overrideReason.trim() || "Reviewer payroll override",
                      });
                    }}
                    className="gap-1.5"
                  >
                    <i className="ph ph-floppy-disk text-sm" />
                    {overrideEmployeeMutation.isPending ? "Saving..." : "Apply Override"}
                  </Button>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-border/80 flex items-center justify-between bg-muted/20">
              <Button asChild size="xs" variant="link" className="px-0">
                <Link href={`/hr/employees/${inspectedItem.employeeId}`}>
                  Open Employee Profile →
                </Link>
              </Button>
              <Button size="sm" variant="outline" onClick={() => setInspectedEmployeeId(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 04b Approve Confirm + 2FA Approve & Release Drawer */}
      {twoFaOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch justify-end p-0">
          <div className="w-full max-w-md h-dvh bg-card border-l border-border p-6 space-y-4 shadow-xl overflow-y-auto animate-in slide-in-from-right duration-300">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Badge variant="soft" className="text-[10px] mb-1">
                  Pre-Release Verification
                </Badge>
                <h3 className="text-base font-bold text-foreground">
                  Approve &amp; Release {run.title}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setTwoFaOpen(false)}
                aria-label="Close approval drawer"
              >
                <i className="ph ph-x text-base" />
              </Button>
            </div>

            {/* Pre-Approval Summary Panel */}
            <div className="rounded-xl border border-border/80 overflow-hidden bg-muted/15">
              {isLoadingPreApproval ? (
                <div className="p-4 text-xs text-muted-foreground text-center">
                  <i className="ph ph-spinner-gap animate-spin mr-1.5" />
                  Loading funding &amp; transfer checks...
                </div>
              ) : (
                <>
                  <PaydeskDetailRow
                    label="Net Payroll Release"
                    emphasis
                    value={formatCurrency(fundingInfo?.requiredNet ?? run.netPay, currency)}
                  />
                  <PaydeskDetailRow
                    label="Funding Account"
                    subtitle={
                      fundingInfo?.accountsCount
                        ? `${fundingInfo.accountsCount} connected corporate account${fundingInfo.accountsCount === 1 ? "" : "s"}`
                        : "Corporate payroll treasury"
                    }
                    chip={
                      <Badge variant={fundingInfo?.sufficient === false ? "destructive" : "success"}>
                        {fundingInfo?.sufficient === false ? "Shortfall" : "Covered"}
                      </Badge>
                    }
                    value={
                      fundingInfo?.availableBalance
                        ? formatCompactCurrency(fundingInfo.availableBalance, currency)
                        : "Ready"
                    }
                  />
                  <PaydeskDetailRow
                    label="Bank Transfers"
                    subtitle={
                      blockedCount > 0
                        ? `${blockedCount} excluded/blocked from immediate release`
                        : "All beneficiary accounts validated"
                    }
                    value={`${readyTransferCount} / ${entries.length}`}
                  />
                </>
              )}
            </div>

            {/* Explicit Blocked Transfers Warning */}
            {blockedCount > 0 && (
              <ExplainabilityStrip
                compact
                tone="danger"
                title={`${blockedCount} blocked transfer${blockedCount === 1 ? "" : "s"} will not settle`}
                description={
                  <div className="space-y-1 mt-1">
                    <p>
                      The following employees have missing bank/IFSC details, zero net pay, or an
                      active payout hold:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                      {blockedItems.slice(0, 4).map((b: any) => (
                        <li key={b.employeeId || b.payslipId}>
                          <strong className="text-foreground">{b.employeeName}</strong> —{" "}
                          {(b.reasons || []).join(", ")}
                        </li>
                      ))}
                      {blockedItems.length > 4 && (
                        <li>+{blockedItems.length - 4} more blocked transfer(s)</li>
                      )}
                    </ul>
                  </div>
                }
              />
            )}

            {/* Email Team Checkbox */}
            <label className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={emailTeamOnRelease}
                onChange={(e) => setEmailTeamOnRelease(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <span className="text-foreground leading-snug">
                Email Finance &amp; Payroll team when bank files are sent
              </span>
            </label>

            {/* Starloom 3D Shield OTP Verification */}
            <AnimatedOtpVerification
              embedded
              autoFocus
              value={twoFaCode}
              onChange={setTwoFaCode}
              title="2FA Confirm & Release Payroll"
              subtitle={`Enter your 6-digit authenticator code to approve ${run.title} (${entries.length} employees).`}
              submitLabel="Confirm & Approve"
              verifiedTitle="Payroll Approved"
              verifiedSubtitle="2FA verified — ready for disbursement."
              showResend={false}
              onVerify={async (code) => {
                setTwoFaCode(code);
                try {
                  await api.post(`/api/v1/figma-suite/payroll/runs/${runId}/submit-2fa`, {
                    code,
                    notifyTeam: emailTeamOnRelease,
                  });
                  toast.success("2FA verified — Payroll run approved & ready for disbursement!");
                  queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-detail", runId] });
                  queryClient.invalidateQueries({ queryKey: ["hr-payroll-run-checklist", runId] });
                  queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", runId] });
                  window.setTimeout(() => {
                    setTwoFaOpen(false);
                    setTwoFaCode("");
                  }, 1400);
                  return { ok: true };
                } catch (err: any) {
                  const msg = err?.message || "2FA verification failed";
                  toast.error(msg);
                  return { ok: false, error: msg };
                }
              }}
            />
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setTwoFaOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Request Changes Drawer */}
      {changesOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch justify-end p-0">
          <div className="w-full max-w-md h-dvh bg-card border-l border-border p-6 space-y-4 shadow-xl overflow-y-auto animate-in slide-in-from-right duration-300">
            <div>
              <h3 className="text-base font-bold text-foreground">Request Changes on Pay Run</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Describe overtime variances, exclusions, or deductions to review before approval.
              </p>
            </div>
            <textarea
              rows={4}
              value={changesNote}
              onChange={(e) => setChangesNote(e.target.value)}
              placeholder="e.g., Check overtime variances and move missing bank accounts off-cycle..."
              className="w-full rounded-lg border border-input bg-background p-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setChangesOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!changesNote.trim() || requestChangesMutation.isPending}
                onClick={() => requestChangesMutation.mutate()}
              >
                {requestChangesMutation.isPending ? "Submitting..." : "Submit Change Request"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
