"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrapArray, unwrapData } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { PdfIcon } from "@/components/ui/document-export-icons";
import { LiveDataTransition, Skeleton } from "@/components/ui/skeleton";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { cn } from "@/lib/utils";

interface ChecklistItem {
  key: string;
  label: string;
  cleared: boolean;
  owner: string;
}

interface FinalPayRecord {
  id: string;
  exitId: string | null;
  employeeId: string;
  employeeCode?: string | null;
  employeeName: string;
  lastWorkingDay: string | null;
  resignationReason: string;
  serviceMonths: number;
  proratedSalary: number;
  leaveEncashment: number;
  gratuityAmount: number;
  bonusOrReimbursement: number;
  noticeBuyoutAmount: number;
  loanRecovery: number;
  advanceRecovery: number;
  taxDeduction: number;
  totalPaid: number;
  totalDeducted: number;
  netPayable: number;
  status: string;
  approvedBy?: string | null;
  payoutDate?: string | null;
  checklistJson?: any[];
  documentsJson?: any[];
  isPendingExit?: boolean;
}

const DEFAULT_SEVEN_CHECKLIST: ChecklistItem[] = [
  { key: "final_timesheet", label: "Final timesheet approved", cleared: false, owner: "Manager" },
  { key: "resignation_letter", label: "Resignation letter accepted", cleared: false, owner: "HR" },
  { key: "reference_letter", label: "Reference & experience letter drafted", cleared: false, owner: "HR" },
  { key: "exit_interview", label: "Exit interview completed", cleared: false, owner: "People Ops" },
  { key: "handover", label: "Knowledge & role handover signed off", cleared: false, owner: "Team Lead" },
  { key: "company_devices", label: "Company phone / laptop returned", cleared: false, owner: "IT" },
  { key: "assets_clearance", label: "ID badge, access & corporate assets cleared", cleared: false, owner: "Admin / Finance" },
];

function formatDateDisplay(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatTenure(months: number): string {
  const safe = Math.max(0, Math.round(months || 0));
  if (safe === 0) return "< 1 mo";
  const yrs = Math.floor(safe / 12);
  const rem = safe % 12;
  if (yrs === 0) return `${rem} mo${rem === 1 ? "" : "s"}`;
  if (rem === 0) return `${yrs} yr${yrs === 1 ? "" : "s"}`;
  return `${yrs}y ${rem}m`;
}

function mergeSevenChecklist(rawList?: any[]): ChecklistItem[] {
  const existing = Array.isArray(rawList) ? rawList : [];
  const byKey = new Map<string, boolean>();
  for (const item of existing) {
    if (item?.key) byKey.set(String(item.key).toLowerCase(), Boolean(item.cleared));
  }
  return DEFAULT_SEVEN_CHECKLIST.map((def) => {
    let cleared = Boolean(byKey.get(def.key));
    if (!cleared) {
      if (def.key === "company_devices" && byKey.get("it")) cleared = true;
      if (def.key === "exit_interview" && byKey.get("hr")) cleared = true;
      if (def.key === "assets_clearance" && (byKey.get("admin") || byKey.get("finance"))) cleared = true;
    }
    return { ...def, cleared };
  });
}

function normalizeFinalPayStatus(status?: string | null): "pending" | "draft" | "approved" | "paid" {
  const s = String(status || "draft").toLowerCase();
  if (s === "paid" || s === "disbursed" || s === "settled") return "paid";
  if (s === "approved" || s === "queued") return "approved";
  if (s === "pending") return "pending";
  return "draft";
}

export default function FinalPaySettlementWorkbenchPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = useMemo(() => getStatutoryLabels("IN"), []);

  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "pending" | "approved">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRecordKey, setSelectedRecordKey] = useState<string>("");

  // Interactive workbench overrides before clicking "Recalculate F&F"
  const [checklist, setChecklist] = useState<ChecklistItem[]>(DEFAULT_SEVEN_CHECKLIST);
  const [leaveEncashmentDays, setLeaveEncashmentDays] = useState<string>("0");
  const [noticeBuyoutInput, setNoticeBuyoutInput] = useState<string>("0");

  // New F&F Draft dialog
  const [newDraftOpen, setNewDraftOpen] = useState(false);
  const [draftEmployeeId, setDraftEmployeeId] = useState("");
  const [draftLastWorkingDay, setDraftLastWorkingDay] = useState(new Date().toISOString().slice(0, 10));
  const [draftReason, setDraftReason] = useState("Resignation");
  const [draftEncashDays, setDraftEncashDays] = useState("0");

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<{ title: string; subtitle: string; bodyLines: string[] } | null>(null);

  // Load both settlements and pendingExits from /payroll/suite/final-pay (and safely support paydeskApi.getFinalPayList)
  const { data: finalPayRecords = [], isLoading: isListLoading } = useQuery<FinalPayRecord[]>({
    queryKey: ["paydesk-final-pay-workbench"],
    queryFn: async () => {
      const [rawEnvelope, listFallback] = await Promise.all([
        api.get("/payroll/suite/final-pay").then((r) => unwrapData(r)).catch(() => null),
        paydeskApi.getFinalPayList().catch(() => []),
      ]);

      const settlements: any[] = Array.isArray(rawEnvelope?.settlements)
        ? rawEnvelope.settlements
        : Array.isArray(rawEnvelope)
          ? rawEnvelope
          : Array.isArray(listFallback)
            ? listFallback
            : [];

      const pendingExits: any[] = Array.isArray(rawEnvelope?.pendingExits) ? rawEnvelope.pendingExits : [];

      const normalizedSettlements: FinalPayRecord[] = settlements.map((s: any) => ({
        id: String(s.id),
        exitId: s.exitId || null,
        employeeId: String(s.employeeId || ""),
        employeeCode: s.employeeCode || null,
        employeeName: String(s.employeeName || "Employee"),
        lastWorkingDay: s.lastWorkingDay || null,
        resignationReason: String(s.resignationReason || "Resignation"),
        serviceMonths: Number(s.serviceMonths || 0),
        proratedSalary: Number(s.proratedSalary || 0),
        leaveEncashment: Number(s.leaveEncashment || 0),
        gratuityAmount: Number(s.gratuityAmount || 0),
        bonusOrReimbursement: Number(s.bonusOrReimbursement || 0),
        noticeBuyoutAmount: Number(s.noticeBuyoutAmount || 0),
        loanRecovery: Number(s.loanRecovery || 0),
        advanceRecovery: Number(s.advanceRecovery || 0),
        taxDeduction: Number(s.taxDeduction || 0),
        totalPaid: Number(s.totalPaid || 0),
        totalDeducted: Number(s.totalDeducted || 0),
        netPayable: Number(s.netPayable || 0),
        status: String(s.status || "draft"),
        approvedBy: s.approvedBy || null,
        payoutDate: s.payoutDate || null,
        checklistJson: Array.isArray(s.checklistJson) ? s.checklistJson : [],
        documentsJson: Array.isArray(s.documentsJson) ? s.documentsJson : [],
        isPendingExit: false,
      }));

      const normalizedPending: FinalPayRecord[] = pendingExits.map((ex: any) => ({
        id: `exit-${ex.exitId}`,
        exitId: String(ex.exitId),
        employeeId: String(ex.employeeId || ""),
        employeeCode: ex.employeeCode || null,
        employeeName: String(ex.employeeName || "Exiting Employee"),
        lastWorkingDay: ex.lastWorkingDay || null,
        resignationReason: String(ex.resignationReason || "Resignation"),
        serviceMonths: Number(ex.serviceMonths || 0),
        proratedSalary: 0,
        leaveEncashment: 0,
        gratuityAmount: 0,
        bonusOrReimbursement: 0,
        noticeBuyoutAmount: 0,
        loanRecovery: 0,
        advanceRecovery: 0,
        taxDeduction: 0,
        totalPaid: 0,
        totalDeducted: 0,
        netPayable: 0,
        status: String(ex.fnfStatus || "pending"),
        approvedBy: null,
        payoutDate: null,
        checklistJson: [],
        documentsJson: [],
        isPendingExit: true,
      }));

      return [...normalizedSettlements, ...normalizedPending];
    },
    staleTime: 15_000,
  });

  // Load employee directory for creating new F&F drafts
  const { data: directoryEmployees = [] } = useQuery<any[]>({
    queryKey: ["final-pay-directory-employees"],
    queryFn: async () => {
      const res = await api.get("/hr/employees", { params: { limit: 150 } }).catch(() => []);
      return unwrapArray(res?.items ? res.items : res);
    },
    enabled: newDraftOpen,
    staleTime: 60_000,
  });

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return finalPayRecords.filter((rec) => {
      const st = normalizeFinalPayStatus(rec.status);
      if (statusFilter === "approved" && st !== "approved" && st !== "paid") return false;
      if (statusFilter === "draft" && st !== "draft") return false;
      if (statusFilter === "pending" && st !== "pending") return false;
      if (!q) return true;
      return (
        rec.employeeName.toLowerCase().includes(q) ||
        String(rec.employeeCode || "").toLowerCase().includes(q) ||
        rec.resignationReason.toLowerCase().includes(q)
      );
    });
  }, [finalPayRecords, statusFilter, searchQuery]);

  // Keep a valid active selection
  useEffect(() => {
    if (finalPayRecords.length === 0) {
      setSelectedRecordKey("");
      return;
    }
    const stillExists = finalPayRecords.some((r) => r.id === selectedRecordKey);
    if (!selectedRecordKey || !stillExists) {
      setSelectedRecordKey(finalPayRecords[0].id);
    }
  }, [finalPayRecords, selectedRecordKey]);

  const selectedRecord = useMemo(
    () => finalPayRecords.find((r) => r.id === selectedRecordKey) || filteredRecords[0] || null,
    [finalPayRecords, filteredRecords, selectedRecordKey]
  );

  // Sync local interactive checklist & editable amounts when switching selected employee
  useEffect(() => {
    if (!selectedRecord) return;
    setChecklist(mergeSevenChecklist(selectedRecord.checklistJson));
    setNoticeBuyoutInput(String(selectedRecord.noticeBuyoutAmount || 0));
    setLeaveEncashmentDays("0");
  }, [selectedRecord?.id, selectedRecord?.netPayable, selectedRecord?.noticeBuyoutAmount]);

  // Fetch employee payroll profile to show masked payout bank digits
  const { data: selectedEmpProfile } = useQuery<any>({
    queryKey: ["final-pay-employee-profile", selectedRecord?.employeeId],
    queryFn: () => paydeskApi.getEmployeePayrollProfile(selectedRecord!.employeeId),
    enabled: Boolean(selectedRecord?.employeeId),
    staleTime: 60_000,
  });

  const bankLast4 = useMemo(() => {
    const masked =
      selectedEmpProfile?.employee?.bankAccountMasked ||
      selectedEmpProfile?.employee?.bankAccount ||
      "";
    const digits = String(masked).replace(/[^0-9A-Za-z]/g, "");
    return digits.length >= 4 ? digits.slice(-4) : "XXXX";
  }, [selectedEmpProfile]);

  const bankNameLabel = selectedEmpProfile?.employee?.bankName || "Primary Salary Bank";

  // Recalculate F&F Mutation
  const recalculateMutation = useMutation({
    mutationFn: async (opts: {
      targetId: string;
      employeeId?: string;
      lastWorkingDay?: string | null;
      resignationReason?: string;
      leaveEncashmentDays?: number;
      noticeBuyoutAmount?: number;
      checklistJson?: ChecklistItem[];
    }) => {
      return await paydeskApi.calculateFinalPay(opts.targetId, {
        employeeId: opts.employeeId,
        lastWorkingDay: opts.lastWorkingDay || undefined,
        resignationReason: opts.resignationReason || "Resignation",
        leaveEncashmentDays: opts.leaveEncashmentDays,
        noticeBuyoutAmount: opts.noticeBuyoutAmount,
        checklistJson: opts.checklistJson,
      });
    },
    onSuccess: (updated: any) => {
      toast.success(`Full & Final settlement recalculated (${formatCurrency(Number(updated?.netPayable || 0), currency)} net).`);
      queryClient.invalidateQueries({ queryKey: ["paydesk-final-pay-workbench"] });
      if (updated?.id) {
        setSelectedRecordKey(String(updated.id));
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to recalculate final pay.");
    },
  });

  // Approve & Queue Final Pay Mutation
  const approveMutation = useMutation({
    mutationFn: async (targetId: string) => {
      return await paydeskApi.approveFinalPay(targetId);
    },
    onSuccess: (updated: any) => {
      toast.success(
        `Final pay approved and queued for payout (${formatCurrency(Number(updated?.netPayable || 0), currency)}).`
      );
      queryClient.invalidateQueries({ queryKey: ["paydesk-final-pay-workbench"] });
      if (updated?.id) {
        setSelectedRecordKey(String(updated.id));
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to approve final pay.");
    },
  });

  // Start New F&F Draft Mutation
  const createDraftMutation = useMutation({
    mutationFn: async () => {
      if (!draftEmployeeId) throw new Error("Please select an employee.");
      return await paydeskApi.calculateFinalPay(draftEmployeeId, {
        employeeId: draftEmployeeId,
        lastWorkingDay: draftLastWorkingDay,
        resignationReason: draftReason.trim() || "Resignation",
        leaveEncashmentDays: Math.max(0, Number(draftEncashDays) || 0),
        checklistJson: DEFAULT_SEVEN_CHECKLIST,
      });
    },
    onSuccess: (created: any) => {
      toast.success("Draft Final Pay (F&F) settlement calculated.");
      setNewDraftOpen(false);
      setDraftEmployeeId("");
      setDraftEncashDays("0");
      queryClient.invalidateQueries({ queryKey: ["paydesk-final-pay-workbench"] });
      if (created?.id) {
        setSelectedRecordKey(String(created.id));
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create F&F settlement draft.");
    },
  });

  // KPI aggregates
  const kpiSummary = useMemo(() => {
    const totalCount = finalPayRecords.length;
    const pendingOrDraft = finalPayRecords.filter((r) => {
      const s = normalizeFinalPayStatus(r.status);
      return s === "draft" || s === "pending";
    });
    const approvedOrPaid = finalPayRecords.filter((r) => {
      const s = normalizeFinalPayStatus(r.status);
      return s === "approved" || s === "paid";
    });
    const totalNetLiability = finalPayRecords.reduce((s, r) => s + Number(r.netPayable || 0), 0);
    return {
      totalCount,
      pendingCount: pendingOrDraft.length,
      approvedCount: approvedOrPaid.length,
      totalNetLiability,
    };
  }, [finalPayRecords]);

  const checklistCompletedCount = checklist.filter((c) => c.cleared).length;
  const checklistPct = Math.round((checklistCompletedCount / checklist.length) * 100);
  const selectedStatus = selectedRecord ? normalizeFinalPayStatus(selectedRecord.status) : "draft";
  const isApprovedOrPaid = selectedStatus === "approved" || selectedStatus === "paid";

  const handleRecalculateSelected = () => {
    if (!selectedRecord) return;
    const targetId = selectedRecord.exitId || selectedRecord.employeeId;
    recalculateMutation.mutate({
      targetId,
      employeeId: selectedRecord.employeeId,
      lastWorkingDay: selectedRecord.lastWorkingDay,
      resignationReason: selectedRecord.resignationReason,
      leaveEncashmentDays: Math.max(0, Number(leaveEncashmentDays) || 0),
      noticeBuyoutAmount: Math.max(0, Number(noticeBuyoutInput) || 0),
      checklistJson: checklist,
    });
  };

  const handleApproveSelected = () => {
    if (!selectedRecord) return;
    const targetId = selectedRecord.isPendingExit
      ? selectedRecord.exitId || selectedRecord.employeeId
      : selectedRecord.id;
    approveMutation.mutate(targetId);
  };

  const handleOpenDocumentPreview = (docKey: string) => {
    if (!selectedRecord) return;
    if (docKey === "relieving") {
      setPreviewDoc({
        title: "Relieving & Experience Letter",
        subtitle: `${selectedRecord.employeeName} · Last working day ${formatDateDisplay(selectedRecord.lastWorkingDay)}`,
        bodyLines: [
          `This certifies that ${selectedRecord.employeeName} served the organization for ${formatTenure(selectedRecord.serviceMonths)} and was relieved from duties effective ${formatDateDisplay(selectedRecord.lastWorkingDay)}.`,
          `Separation reason: ${selectedRecord.resignationReason}. Exit clearance: ${checklistCompletedCount} of ${checklist.length} items verified.`,
          `All company dues and Full & Final settlement (${formatCurrency(selectedRecord.netPayable, currency)}) are processed under payroll audit trail.`,
        ],
      });
    } else if (docKey === "pf_exit") {
      setPreviewDoc({
        title: `${statutory.pension} Exit & Transfer Letter`,
        subtitle: `Statutory Social Security Exit · ${statutory.socialSecurityIdLabel}`,
        bodyLines: [
          `Employee: ${selectedRecord.employeeName} · Date of Exit: ${formatDateDisplay(selectedRecord.lastWorkingDay)}.`,
          `Employer has filed exit marking on the statutory portal (${statutory.pensionFull}).`,
          `Employee may submit online balance transfer or withdrawal claim once the statutory waiting window completes.`,
        ],
      });
    } else {
      setPreviewDoc({
        title: `Provisional ${statutory.annualCertificate} Tax Statement`,
        subtitle: `Final Withholding Summary · ${statutory.incomeTaxFull}`,
        bodyLines: [
          `Total Final Settlement Earnings: ${formatCurrency(selectedRecord.totalPaid, currency)} (Gratuity exempt portion: ${formatCurrency(selectedRecord.gratuityAmount, currency)}).`,
          `Final ${statutory.incomeTax} Withheld: ${formatCurrency(selectedRecord.taxDeduction, currency)}.`,
          `Net Disbursable Settlement: ${formatCurrency(selectedRecord.netPayable, currency)} via ${bankNameLabel} (•••• ${bankLast4}).`,
        ],
      });
    }
  };

  const renderStatusBadge = (rawStatus: string) => {
    const st = normalizeFinalPayStatus(rawStatus);
    if (st === "paid") return <Badge variant="success" className="text-[10px]">Paid</Badge>;
    if (st === "approved") return <Badge variant="info" className="text-[10px]">Approved &amp; Queued</Badge>;
    if (st === "pending") return <Badge variant="warning" className="text-[10px]">Pending Calc</Badge>;
    return <Badge variant="soft" className="text-[10px]">Draft</Badge>;
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Final Pay (F&F) Settlement Workbench"
        description="Compute prorated salary, leave encashment, statutory gratuity, recoveries, exit clearances, and statutory exit letters."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 text-xs gap-1.5">
              <Link href="/hr/employees">
                <i className="ph ph-users text-sm text-primary" />
                Employees
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 text-xs gap-1.5">
              <Link href="/hr/payroll/command-hub">
                <i className="ph ph-gauge text-sm text-primary" />
                Payroll Hub
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setNewDraftOpen(true)}
              className="h-9 text-xs font-semibold gap-1.5"
            >
              <i className="ph-bold ph-plus text-xs" />
              New F&amp;F Settlement
            </Button>
          </div>
        }
      />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Active Exits in Queue"
          value={kpiSummary.totalCount}
          delta={{ value: `${kpiSummary.pendingCount} Pending`, tone: kpiSummary.pendingCount > 0 ? "warning" : "success" }}
          benchmark="Total off-boarding & F&F records"
          icon="ph ph-user-minus"
          isLoading={isListLoading}
        />
        <PaydeskKpiTile
          label="Total Net Payable"
          value={formatCompactCurrency(kpiSummary.totalNetLiability, currency)}
          delta={{ value: "Settlement Pool", tone: "info" }}
          benchmark={formatCurrency(kpiSummary.totalNetLiability, currency)}
          icon="ph ph-wallet"
          isLoading={isListLoading}
        />
        <PaydeskKpiTile
          label="Approved & Queued"
          value={kpiSummary.approvedCount}
          delta={{
            value:
              kpiSummary.totalCount > 0
                ? `${Math.round((kpiSummary.approvedCount / kpiSummary.totalCount) * 100)}%`
                : "0%",
            tone: "success",
          }}
          progress={{
            percent:
              kpiSummary.totalCount > 0
                ? Math.round((kpiSummary.approvedCount / kpiSummary.totalCount) * 100)
                : 0,
            tone: "success",
            height: "xs",
          }}
          icon="ph ph-check-circle"
          isLoading={isListLoading}
        />
        <PaydeskKpiTile
          label="Exit Clearance Pack"
          value={`${checklistCompletedCount} / ${checklist.length}`}
          delta={{ value: `${checklistPct}% Cleared`, tone: checklistCompletedCount === checklist.length ? "success" : "warning" }}
          benchmark={selectedRecord ? `Selected: ${selectedRecord.employeeName}` : "Select an exiting employee"}
          icon="ph ph-clipboard-text"
          isLoading={isListLoading}
        />
      </div>

      {/* Main 3-Column Paydesk 10b Workbench */}
      <LiveDataTransition
        isLoading={isListLoading}
        skeleton={
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <Skeleton className="xl:col-span-3 h-96 rounded-xl" />
            <Skeleton className="xl:col-span-5 h-96 rounded-xl" />
            <Skeleton className="xl:col-span-4 h-96 rounded-xl" />
          </div>
        }
      >
      {finalPayRecords.length === 0 ? (
        <Card className="border border-border/80 bg-card shadow-xs">
          <CardContent className="p-8">
            <EmptyState
              illustration="receipts"
              title="No Final Pay Settlements in Queue"
              description="Off-boarding employees and draft Full & Final settlements will appear here. Start a new calculation to compute prorated salary, leave encashment, gratuity, and recoveries."
              actionLabel="Calculate First F&F Settlement"
              onAction={() => setNewDraftOpen(true)}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Exiting Employees Queue */}
          <Card className="xl:col-span-3 overflow-hidden border border-border/80 bg-card shadow-xs">
            <PaydeskCardHeader
              title="Exiting Employees"
              subtitle="Select an exit record to review & settle."
              icon="ph ph-users"
              badge={{ label: `${filteredRecords.length}`, variant: "soft" }}
            />
            <div className="p-3 border-b border-border/70 space-y-2.5 bg-muted/15">
              <div className="relative">
                <i className="ph ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search employee or reason..."
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto">
                {(["all", "draft", "pending", "approved"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap",
                      statusFilter === tab
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/70 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-border/60 max-h-[640px] overflow-y-auto">
              {filteredRecords.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    compact
                    illustration="queries"
                    title="No Matching Exits"
                    description="Try clearing the filter or search query."
                  />
                </div>
              ) : (
                filteredRecords.map((rec) => {
                  const isActive = selectedRecord?.id === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedRecordKey(rec.id)}
                      className={cn(
                        "w-full text-left p-3.5 transition-colors cursor-pointer space-y-2",
                        isActive
                          ? "bg-primary/[0.06] border-l-[3px] border-l-primary"
                          : "hover:bg-muted/40 border-l-[3px] border-l-transparent"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{rec.employeeName}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {rec.employeeCode ? `${rec.employeeCode} · ` : ""}
                            {rec.resignationReason}
                          </p>
                        </div>
                        {renderStatusBadge(rec.status)}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <i className="ph ph-calendar-blank text-xs" />
                          LWD {formatDateDisplay(rec.lastWorkingDay)}
                        </span>
                        <span>{formatTenure(rec.serviceMonths)}</span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-border/50 text-xs">
                        <span className="text-[11px] text-muted-foreground">Net Settlement</span>
                        <span className="font-bold tabular-nums text-foreground">
                          {rec.isPendingExit ? "Not Calculated" : formatCurrency(rec.netPayable, currency)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* CENTER COLUMN: Exit Checklist (X of 7) + Paid to Employee vs Deducted */}
          {selectedRecord && (
            <div className="xl:col-span-5 space-y-5">
              {/* Exit Checklist Card */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title={`Exit Checklist (${checklistCompletedCount} of ${checklist.length})`}
                  subtitle={`${selectedRecord.employeeName} · Last day ${formatDateDisplay(selectedRecord.lastWorkingDay)} · Tenure ${formatTenure(selectedRecord.serviceMonths)}`}
                  icon="ph ph-list-checks"
                  badge={{
                    label: `${checklistPct}% Complete`,
                    variant: checklistCompletedCount === checklist.length ? "success" : "warning",
                  }}
                />
                <CardContent className="p-4 space-y-3.5">
                  <HatchedBar
                    percent={checklistPct}
                    tone={checklistCompletedCount === checklist.length ? "success" : "primary"}
                    height="sm"
                    ariaLabel="Exit checklist completion"
                  />

                  <div className="divide-y divide-border/60 rounded-xl border border-border/75 overflow-hidden bg-background/60">
                    {checklist.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-muted/35 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            checked={item.cleared}
                            disabled={isApprovedOrPaid}
                            onCheckedChange={(checked) => {
                              setChecklist((prev) =>
                                prev.map((c) => (c.key === item.key ? { ...c, cleared: Boolean(checked) } : c))
                              );
                            }}
                          />
                          <span
                            className={cn(
                              "font-medium truncate",
                              item.cleared ? "line-through text-muted-foreground" : "text-foreground"
                            )}
                          >
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-muted-foreground">{item.owner}</span>
                          <PaydeskStatusDot status={item.cleared ? "ready" : "warning"} ring={false} />
                        </div>
                      </label>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Paid to Employee Card */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title="Paid to Employee"
                  subtitle="Prorated final month salary, earned leave encashment, gratuity, and approved claims."
                  icon="ph ph-plus-circle"
                  badge={{
                    label: formatCurrency(selectedRecord.totalPaid, currency),
                    variant: "success",
                  }}
                />
                <div className="divide-y divide-border/60">
                  <PaydeskDetailRow
                    label="Prorated Final Month Salary"
                    subtitle={`Computed through ${formatDateDisplay(selectedRecord.lastWorkingDay)}`}
                    value={formatCurrency(selectedRecord.proratedSalary, currency)}
                  />
                  <PaydeskDetailRow
                    label="Leave Encashment"
                    subtitle={
                      !isApprovedOrPaid ? (
                        <span className="inline-flex items-center gap-1.5 mt-0.5">
                          <span>Adjust encashable days:</span>
                          <input
                            type="number"
                            min={0}
                            max={120}
                            value={leaveEncashmentDays}
                            onChange={(e) => setLeaveEncashmentDays(e.target.value)}
                            className="w-14 h-6 rounded border border-border bg-background px-1.5 text-[11px] font-semibold text-foreground tabular-nums"
                          />
                        </span>
                      ) : (
                        "Unused earned leave payout"
                      )
                    }
                    value={formatCurrency(selectedRecord.leaveEncashment, currency)}
                  />
                  <PaydeskDetailRow
                    label="Statutory Gratuity"
                    subtitle={
                      selectedRecord.serviceMonths >= 58
                        ? `Eligible (${formatTenure(selectedRecord.serviceMonths)} ≥ 4y 10m)`
                        : `Not eligible yet (${formatTenure(selectedRecord.serviceMonths)} < 4y 10m)`
                    }
                    value={formatCurrency(selectedRecord.gratuityAmount, currency)}
                    chip={
                      selectedRecord.gratuityAmount > 0 ? (
                        <Badge variant="success" className="text-[10px]">Tax-Exempt</Badge>
                      ) : undefined
                    }
                  />
                  <PaydeskDetailRow
                    label="Bonus & Approved Reimbursements"
                    subtitle="Unsettled finance-approved expense claims"
                    value={formatCurrency(selectedRecord.bonusOrReimbursement, currency)}
                  />
                  <PaydeskDetailRow
                    label="Total Paid to Employee"
                    value={formatCurrency(selectedRecord.totalPaid, currency)}
                    emphasis
                  />
                </div>
              </Card>

              {/* Deducted Card */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title="Deducted from Settlement"
                  subtitle="Notice period buyout, active loan principal, salary advances, and final tax withholding."
                  icon="ph ph-minus-circle"
                  badge={{
                    label: formatCurrency(-Math.abs(selectedRecord.totalDeducted), currency),
                    variant: selectedRecord.totalDeducted > 0 ? "destructive" : "outline",
                  }}
                />
                <div className="divide-y divide-border/60">
                  <PaydeskDetailRow
                    label="Notice Period Buyout"
                    subtitle={
                      !isApprovedOrPaid ? (
                        <span className="inline-flex items-center gap-1.5 mt-0.5">
                          <span>Buyout amount:</span>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={noticeBuyoutInput}
                            onChange={(e) => setNoticeBuyoutInput(e.target.value)}
                            className="w-24 h-6 rounded border border-border bg-background px-1.5 text-[11px] font-semibold text-foreground tabular-nums"
                          />
                        </span>
                      ) : (
                        "Unserved notice period recovery"
                      )
                    }
                    value={formatCurrency(-Math.abs(selectedRecord.noticeBuyoutAmount), currency)}
                  />
                  <PaydeskDetailRow
                    label="Loan Recovery"
                    subtitle="Outstanding active employee loan principal"
                    value={formatCurrency(-Math.abs(selectedRecord.loanRecovery), currency)}
                  />
                  <PaydeskDetailRow
                    label="Advance / EWA Recovery"
                    subtitle="Unrecovered earned wage advances"
                    value={formatCurrency(-Math.abs(selectedRecord.advanceRecovery), currency)}
                  />
                  <PaydeskDetailRow
                    label={`Final ${statutory.incomeTax} Withholding`}
                    subtitle="Computed on taxable settlement balance"
                    value={formatCurrency(-Math.abs(selectedRecord.taxDeduction), currency)}
                  />
                  <PaydeskDetailRow
                    label="Total Deducted"
                    value={formatCurrency(-Math.abs(selectedRecord.totalDeducted), currency)}
                    emphasis
                  />
                </div>

                {!isApprovedOrPaid && (
                  <div className="p-3.5 border-t border-border/70 bg-muted/20 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Save checklist updates, encashment days &amp; buyout adjustments
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={recalculateMutation.isPending}
                      onClick={handleRecalculateSelected}
                      className="h-8 text-xs font-semibold gap-1.5 shrink-0"
                    >
                      <i
                        className={cn(
                          "ph ph-arrows-clockwise text-xs",
                          recalculateMutation.isPending && "animate-spin"
                        )}
                      />
                      {recalculateMutation.isPending ? "Recalculating..." : "Recalculate F&F"}
                    </Button>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* RIGHT COLUMN: Net Settlement Hero + Statutory Exit Pack + PF Note + Approve CTA */}
          {selectedRecord && (
            <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-6">
              {/* Net Settlement Hero Card */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <div className="p-5 bg-gradient-to-br from-primary/[0.08] via-background to-emerald-500/[0.06] border-b border-border/70 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Net Final Settlement
                    </span>
                    {renderStatusBadge(selectedRecord.status)}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {selectedRecord.employeeName} receives
                    </p>
                    <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {formatCurrency(selectedRecord.netPayable, currency)}
                    </p>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground mt-1">
                      <i className="ph ph-bank text-primary text-xs" />
                      <span>
                        to {bankNameLabel} · <strong className="text-foreground">•••• {bankLast4}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <CardContent className="p-4 sm:p-5 space-y-4">
                  <HatchedBar
                    label="Settlement Breakdown"
                    valueText={`${formatCurrency(selectedRecord.totalPaid, currency)} Gross`}
                    height="md"
                    segments={[
                      {
                        id: "net",
                        label: "Net Payout",
                        value: Math.max(0, selectedRecord.netPayable),
                        formattedValue: formatCompactCurrency(Math.max(0, selectedRecord.netPayable), currency),
                        tone: "success",
                      },
                      {
                        id: "ded",
                        label: "Deducted",
                        value: Math.max(0, selectedRecord.totalDeducted),
                        formattedValue: formatCompactCurrency(Math.max(0, selectedRecord.totalDeducted), currency),
                        tone: "danger",
                      },
                    ]}
                    showLegend
                    ariaLabel="Final settlement paid versus deducted breakdown"
                  />

                  {selectedRecord.approvedBy && (
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                      <i className="ph-fill ph-check-circle text-sm shrink-0" />
                      <span className="truncate">
                        Approved by <strong>{selectedRecord.approvedBy}</strong>
                        {selectedRecord.payoutDate ? ` · Payout ${formatDateDisplay(selectedRecord.payoutDate)}` : ""}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      disabled={isApprovedOrPaid || approveMutation.isPending}
                      onClick={handleApproveSelected}
                      className="w-full h-10 text-xs font-semibold gap-2"
                    >
                      <i className={cn("ph text-sm", isApprovedOrPaid ? "ph-check-circle" : "ph-paper-plane-tilt")} />
                      {approveMutation.isPending
                        ? "Approving & Queueing..."
                        : isApprovedOrPaid
                          ? "Final Pay Approved & Queued"
                          : "Approve & Queue Final Pay"}
                    </Button>

                    {!isApprovedOrPaid && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={recalculateMutation.isPending}
                        onClick={handleRecalculateSelected}
                        className="w-full h-9 text-xs gap-1.5"
                      >
                        <i className="ph ph-arrows-clockwise text-xs" />
                        Recalculate F&amp;F Totals
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Statutory Exit Documents Pack */}
              <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
                <PaydeskCardHeader
                  title="Statutory Exit Documents Pack"
                  subtitle="Ready-to-issue separation & tax compliance certificates."
                  icon="ph ph-files"
                  badge={{ label: "3 Docs", variant: "soft" }}
                />
                <div className="divide-y divide-border/60">
                  <PaydeskDetailRow
                    status={checklistCompletedCount >= 5 || isApprovedOrPaid ? "ready" : "warning"}
                    label="Relieving & Experience Letter"
                    subtitle="Service confirmation & release certificate"
                    onClick={() => handleOpenDocumentPreview("relieving")}
                    chip={
                      <Badge variant={isApprovedOrPaid ? "success" : "soft"} className="text-[10px]">
                        Preview
                      </Badge>
                    }
                  />
                  <PaydeskDetailRow
                    status="ready"
                    label={`${statutory.pension} Exit & Transfer Letter`}
                    subtitle="Date of exit & social security transfer pack"
                    onClick={() => handleOpenDocumentPreview("pf_exit")}
                    chip={
                      <Badge variant="soft" className="text-[10px]">
                        Preview
                      </Badge>
                    }
                  />
                  <PaydeskDetailRow
                    status="ready"
                    label={`Provisional ${statutory.annualCertificate} Statement`}
                    subtitle="Provisional YTD earnings & tax deduction summary"
                    onClick={() => handleOpenDocumentPreview("tax_cert")}
                    chip={
                      <Badge variant="soft" className="text-[10px]">
                        Preview
                      </Badge>
                    }
                  />
                </div>
              </Card>

              {/* PF / Social Security Balance Claim Note */}
              <ExplainabilityStrip
                tone="info"
                title={`${statutory.pension} / Statutory Balance Claim Note`}
                description={`Employer marks the exit date (${formatDateDisplay(selectedRecord.lastWorkingDay)}) in the ${statutory.pension} portal after final ECR filing. The employee can initiate online ${statutory.pension} balance transfer to a new employer or full withdrawal claim (Form 19 / 10C) once the statutory waiting period elapses.`}
              />
            </div>
          )}
        </div>
      )}
      </LiveDataTransition>

      {/* New F&F Draft Modal */}
      <Dialog open={newDraftOpen} onOpenChange={setNewDraftOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <i className="ph ph-receipt text-primary text-lg" />
              Calculate New Final Pay (F&amp;F)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Generate a Full &amp; Final settlement draft with automatic proration, loan &amp; advance recovery, and gratuity check.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Employee *</Label>
              <select
                value={draftEmployeeId}
                onChange={(e) => setDraftEmployeeId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:border-primary"
              >
                <option value="">Select Employee</option>
                {directoryEmployees.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeCode || emp.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Last Working Day *</Label>
                <Input
                  type="date"
                  value={draftLastWorkingDay}
                  onChange={(e) => setDraftLastWorkingDay(e.target.value)}
                  className="h-10 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Leave Encashment Days</Label>
                <Input
                  type="number"
                  min={0}
                  max={120}
                  value={draftEncashDays}
                  onChange={(e) => setDraftEncashDays(e.target.value)}
                  className="h-10 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Separation Reason</Label>
              <Input
                value={draftReason}
                onChange={(e) => setDraftReason(e.target.value)}
                placeholder="e.g. Resignation, Mutual Separation, Retirement"
                className="h-10 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setNewDraftOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!draftEmployeeId || createDraftMutation.isPending}
              onClick={() => createDraftMutation.mutate()}
              className="gap-1.5"
            >
              <i className="ph ph-calculator text-xs" />
              {createDraftMutation.isPending ? "Calculating..." : "Calculate F&F"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exit Document Preview Modal */}
      <Dialog open={Boolean(previewDoc)} onOpenChange={(open) => !open && setPreviewDoc(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <i className="ph ph-file-text text-primary text-lg" />
              {previewDoc?.title}
            </DialogTitle>
            <DialogDescription className="text-xs">{previewDoc?.subtitle}</DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-2.5 text-xs leading-relaxed text-foreground">
            {previewDoc?.bodyLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPreviewDoc(null)}>
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                window.print();
                toast.success("Print / PDF dialog opened for exit document.");
              }}
              className="gap-1.5"
            >
              <PdfIcon className="size-3.5" />
              Print / Save PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
