"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@/lib/router-compat";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import {
  ExplainabilityStrip,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskStatusDot,
  formatCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";
import { ModuleEmailSendDialog } from "@/components/email/module-email-send-dialog";

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  department?: { name?: string | null } | string | null;
}

interface PayslipItem {
  id: string;
  payrollRunId?: string | null;
  employeeId: string;
  periodMonth: number;
  periodYear: number;
  grossSalary: number;
  deductions: number;
  netSalary: number;
  status?: string | null;
  displayStatus: "generated" | "downloaded" | string;
  deliveryChannel?: string | null;
  deliveryStatus?: string | null;
  emailSentAt?: string | null;
  openedAt?: string | null;
  downloadedAt?: string | null;
  downloadCount?: number | null;
  bounceReason?: string | null;
  isPasswordProtected?: boolean;
  isPublished?: boolean;
  payDate: string;
  payPeriodStart: string;
  payPeriodEnd: string;
  generatedOn: string;
  employee?: EmployeeOption | null;
  breakdown: {
    basicSalary: number;
    componentEarnings: number;
    totalEarnings: number;
    lopDeduction: number;
    overtimeEarnings: number;
    grossPay: number;
    totalDeductions: number;
    netPay: number;
    onHold?: boolean;
    earnings: Array<{ name: string; amount: number }>;
    deductions: Array<{ name: string; amount: number }>;
    attendance: {
      workingDays: number;
      presentDays: number;
      absentDays: number;
      halfDays: number;
      holidayDays: number;
      paidLeave: number;
      unpaidLeave: number;
      lopDays: number;
      effectivePaidDays: number;
      overtimeHours: number;
    };
  };
}

interface PayslipsResponse {
  payslips: PayslipItem[];
  counts: {
    all: number;
    generated: number;
    downloaded: number;
  };
}

interface PayslipDetailResponse {
  payslip?: any;
  employee?: {
    id?: string;
    employeeCode?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    position?: string | null;
    pan?: string | null;
    uan?: string | null;
    esiNumber?: string | null;
    bankName?: string | null;
    bankAccountMasked?: string | null;
    bankIfsc?: string | null;
    taxRegime?: string | null;
    department?: { name?: string | null } | null;
  } | null;
  company?: {
    legalName?: string | null;
    pan?: string | null;
    tan?: string | null;
    address?: string | null;
  } | null;
  employerStatutory?: {
    epf?: number;
    eps?: number;
    edli?: number;
    esiEmployer?: number;
    gratuityAccrual?: number;
    totalEmployerCost?: number;
  } | null;
  financialYear?: string | null;
  ytd?: {
    gross?: number;
    deductions?: number;
    net?: number;
    tds?: number;
    epf?: number;
    employerCost?: number;
  } | null;
  template?: {
    accentColor?: string | null;
    logoUrl?: string | null;
    showYtdTotals?: boolean;
    showOvertimeDetail?: boolean;
    showLeaveBalance?: boolean;
    showAuthorizedSignature?: boolean;
    signatureName?: string | null;
    showHrNote?: boolean;
    hrNoteText?: string | null;
    showEmployerStatutory?: boolean;
    showQrVerify?: boolean;
    showMaskedBank?: boolean;
  } | null;
  deliveryAudit?: Array<{
    id: string;
    channel?: string | null;
    status?: string | null;
    sentAt?: string | null;
    openedAt?: string | null;
    downloadedAt?: string | null;
    errorMessage?: string | null;
    createdAt?: string | null;
  }>;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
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

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "USD") return "US";
  if (c === "IDR") return "ID";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

function formatDateISO(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toISOString().slice(0, 10);
}

function formatDateTimeShort(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type ReadinessState = "ready" | "missing_contact" | "on_hold";

function classifyReadiness(
  ps: PayslipItem,
  empLookup: Map<string, EmployeeOption>,
): {
  state: ReadinessState;
  reason?: string;
  channel: "email" | "whatsapp" | "none";
} {
  const fullEmp = empLookup.get(ps.employeeId);
  const email = ps.employee?.email || fullEmp?.email || "";
  const phone = ps.employee?.phone || fullEmp?.phone || "";
  const dStatus = String(ps.deliveryStatus || "").toLowerCase();
  const status = String(ps.status || "").toLowerCase();

  let channel: "email" | "whatsapp" | "none" = "none";
  if (String(ps.deliveryChannel || "").toLowerCase() === "whatsapp" && phone) {
    channel = "whatsapp";
  } else if (email) {
    channel = "email";
  } else if (phone) {
    channel = "whatsapp";
  }

  if (dStatus === "on_hold" || status === "on_hold" || status === "hold" || Boolean(ps.breakdown?.onHold)) {
    return { state: "on_hold", reason: "Payout or payslip held for review", channel };
  }
  if (dStatus === "bounced" || Boolean(ps.bounceReason)) {
    return { state: "missing_contact", reason: ps.bounceReason || "Delivery bounced — verify email", channel };
  }
  if (!email && !phone) {
    return { state: "missing_contact", reason: "Missing email & WhatsApp phone", channel: "none" };
  }
  if (!email) {
    return { state: "missing_contact", reason: "Missing employee email address", channel };
  }
  return { state: "ready", channel };
}

export default function HrPayrollPayslipsPage() {
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const isEmployeePortal = currentPath.startsWith("/me");
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency, brand, tenant } = useWorkspaceSettings();
  const currencyCode = workspaceCurrency?.defaultCurrency || "INR";
  const statutory = useMemo(() => getStatutoryLabels(inferCountryCode(currencyCode)), [currencyCode]);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [searchInput, setSearchInput] = useState("");
  const [employeeInput, setEmployeeInput] = useState("all");
  const [appliedFilters, setAppliedFilters] = useState({ search: "", employeeId: "all" });
  const [activeTab, setActiveTab] = useState<"all" | "generated" | "downloaded">("all");
  const [readinessFilter, setReadinessFilter] = useState<"all" | "ready" | "missing_contact" | "on_hold">("all");
  const [exceptionFilter, setExceptionFilter] = useState<"all" | "missing_contact" | "on_hold">("all");
  const [sortKey, setSortKey] = useState<"payDate" | "generatedOn" | "netSalary">("payDate");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [selectedStub, setSelectedStub] = useState<PayslipItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PayslipItem | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [emailTargetStub, setEmailTargetStub] = useState<PayslipItem | null>(null);

  const { data: employees = [] } = useQuery<EmployeeOption[]>({
    queryKey: ["hr-employees-dropdown"],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      const res = await api.get("/employees", { params: { limit: 300 } });
      const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const employeeLookup = useMemo(() => {
    const map = new Map<string, EmployeeOption>();
    for (const emp of employees) {
      if (emp?.id) map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  const { data: payslipsRes, isLoading } = useQuery<PayslipsResponse>({
    queryKey: ["hr-payroll-payslips", isEmployeePortal, selectedYear, selectedMonth, activeTab, appliedFilters],
    queryFn: async () => {
      const endpoint = isEmployeePortal ? "/api/v1/me/payroll/payslips" : "/api/v1/hr/payroll/payslips";
      const res = await api.get(endpoint, {
        params: {
          year: selectedYear,
          month: selectedMonth,
          ...(activeTab !== "all" ? { status: activeTab } : {}),
          ...(!isEmployeePortal && appliedFilters.employeeId !== "all"
            ? { employeeId: appliedFilters.employeeId }
            : {}),
          ...(appliedFilters.search ? { search: appliedFilters.search } : {}),
        },
      });
      const payload = res?.data ?? res ?? {};
      return {
        payslips: Array.isArray(payload.payslips) ? payload.payslips : [],
        counts: payload.counts ?? { all: 0, generated: 0, downloaded: 0 },
      };
    },
  });

  const { data: runsForPeriod = [] } = useQuery<any[]>({
    queryKey: ["hr-payroll-runs-for-payslips", selectedYear, selectedMonth],
    enabled: !isEmployeePortal,
    queryFn: async () => {
      try {
        const res = await api.get("/api/v1/hr/payroll/runs", {
          params: { year: selectedYear, month: selectedMonth },
        });
        const payload = res?.data ?? res ?? {};
        const list = payload?.runs ?? payload;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const allPayslips = payslipsRes?.payslips ?? [];

  const activeRunId = useMemo(() => {
    const fromSlip = allPayslips.find((p) => p.payrollRunId)?.payrollRunId;
    if (fromSlip) return fromSlip;
    const fromRun = runsForPeriod.find((r) => r?.id)?.id;
    return fromRun || null;
  }, [allPayslips, runsForPeriod]);

  const { data: stubDetail, isFetching: isLoadingStubDetail } = useQuery<PayslipDetailResponse | null>({
    queryKey: ["paydesk-payslip-detail", selectedStub?.id],
    enabled: Boolean(selectedStub?.id),
    queryFn: async () => {
      if (!selectedStub?.id) return null;
      try {
        const res = await paydeskApi.getPayslipDetail(selectedStub.id);
        return (res || null) as PayslipDetailResponse | null;
      } catch {
        return null;
      }
    },
  });

  const readinessSummary = useMemo(() => {
    let ready = 0;
    let missingContact = 0;
    let onHold = 0;
    let emailCount = 0;
    let whatsappCount = 0;
    let noneCount = 0;

    const exceptions: Array<{
      payslip: PayslipItem;
      state: "missing_contact" | "on_hold";
      reason: string;
      channel: "email" | "whatsapp" | "none";
    }> = [];

    const byId = new Map<string, ReturnType<typeof classifyReadiness>>();

    for (const ps of allPayslips) {
      const info = classifyReadiness(ps, employeeLookup);
      byId.set(ps.id, info);

      if (info.state === "ready") ready += 1;
      else if (info.state === "missing_contact") {
        missingContact += 1;
        exceptions.push({
          payslip: ps,
          state: "missing_contact",
          reason: info.reason || "Missing contact details",
          channel: info.channel,
        });
      } else {
        onHold += 1;
        exceptions.push({
          payslip: ps,
          state: "on_hold",
          reason: info.reason || "Payslip on hold",
          channel: info.channel,
        });
      }

      if (info.channel === "email") emailCount += 1;
      else if (info.channel === "whatsapp") whatsappCount += 1;
      else noneCount += 1;
    }

    return {
      total: allPayslips.length,
      ready,
      missingContact,
      onHold,
      emailCount,
      whatsappCount,
      noneCount,
      exceptions,
      byId,
    };
  }, [allPayslips, employeeLookup]);

  const visibleExceptions = useMemo(() => {
    if (exceptionFilter === "all") return readinessSummary.exceptions;
    return readinessSummary.exceptions.filter((item) => item.state === exceptionFilter);
  }, [readinessSummary.exceptions, exceptionFilter]);

  const filteredAndSortedPayslips = useMemo(() => {
    const filtered =
      readinessFilter === "all"
        ? [...allPayslips]
        : allPayslips.filter((ps) => readinessSummary.byId.get(ps.id)?.state === readinessFilter);

    filtered.sort((a, b) => {
      if (sortKey === "netSalary") {
        const diff = (Number(a.netSalary) || 0) - (Number(b.netSalary) || 0);
        return sortAsc ? diff : -diff;
      }
      const aTime = new Date(sortKey === "payDate" ? a.payDate : a.generatedOn).getTime() || 0;
      const bTime = new Date(sortKey === "payDate" ? b.payDate : b.generatedOn).getTime() || 0;
      return sortAsc ? aTime - bTime : bTime - aTime;
    });
    return filtered;
  }, [allPayslips, readinessFilter, readinessSummary.byId, sortKey, sortAsc]);

  const totalResults = filteredAndSortedPayslips.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredAndSortedPayslips.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage);

  const handleSort = (column: "payDate" | "generatedOn" | "netSalary") => {
    if (sortKey === column) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(column);
      setSortAsc(true);
    }
  };

  const handleDownloadPdf = async (ps: PayslipItem) => {
    const empName = ps.employee
      ? `${ps.employee.firstName || ""} ${ps.employee.lastName || ""}`.trim()
      : "Employee";
    const safeName = (ps.employee?.employeeCode || empName).replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fileName = `Payslip_${safeName}_${ps.periodYear}_${String(ps.periodMonth).padStart(2, "0")}.pdf`;
    try {
      setDownloadingKey(`pdf-${ps.id}`);
      const pdfEndpoint = isEmployeePortal
        ? `/api/v1/me/payroll/payslips/${ps.id}/download/pdf`
        : `/api/v1/hr/payroll/payslips/${ps.id}/download/pdf`;
      await api.download(pdfEndpoint, fileName);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
      if (selectedStub?.id === ps.id) {
        setSelectedStub({ ...ps, displayStatus: "downloaded" });
      }
      toast.success("PDF payslip downloaded");
    } catch (err: any) {
      toast.error(err?.message || "Failed to download PDF payslip");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadExcel = async (ps: PayslipItem) => {
    const empName = ps.employee
      ? `${ps.employee.firstName || ""} ${ps.employee.lastName || ""}`.trim()
      : "Employee";
    const safeName = (ps.employee?.employeeCode || empName).replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fileName = `Payslip_${safeName}_${ps.periodYear}_${String(ps.periodMonth).padStart(2, "0")}.xlsx`;
    try {
      setDownloadingKey(`xlsx-${ps.id}`);
      const excelEndpoint = isEmployeePortal
        ? `/api/v1/me/payroll/payslips/${ps.id}/download/excel`
        : `/api/v1/hr/payroll/payslips/${ps.id}/download/excel`;
      await api.download(excelEndpoint, fileName);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
      if (selectedStub?.id === ps.id) {
        setSelectedStub({ ...ps, displayStatus: "downloaded" });
      }
      toast.success("Excel payslip downloaded");
    } catch (err: any) {
      toast.error(err?.message || "Failed to download Excel payslip");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleBulkExportExcel = async () => {
    const qs = new URLSearchParams({
      year: String(selectedYear),
      month: String(selectedMonth),
      ...(appliedFilters.employeeId !== "all" ? { employeeId: appliedFilters.employeeId } : {}),
    }).toString();
    const fileName = `Payslips_${selectedYear}_${String(selectedMonth).padStart(2, "0")}.xlsx`;
    try {
      setDownloadingKey("bulk-xlsx");
      await api.download(`/api/v1/hr/payroll/payslips/export/excel?${qs}`, fileName);
      toast.success("Payslips exported to Excel");
    } catch (err: any) {
      toast.error(err?.message || "Failed to export Excel");
    } finally {
      setDownloadingKey(null);
    }
  };

  const dispatchMutation = useMutation({
    mutationFn: async () => {
      if (!activeRunId) {
        throw new Error(`No payroll run found for ${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}.`);
      }
      return paydeskApi.dispatchRunPayslips(activeRunId, ["email", "whatsapp"]);
    },
    onSuccess: (res: any) => {
      const sent = Number(res?.sentCount ?? res?.dispatched ?? readinessSummary.ready);
      const bounced = Number(res?.bouncedCount ?? 0);
      toast.success(
        bounced > 0
          ? `Dispatched ${sent} payslip(s) via Email + WhatsApp (${bounced} bounced)`
          : `Dispatched ${sent} payslip(s) via Email + WhatsApp`,
      );
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-payslip-detail"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-delivery-insights"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to bulk dispatch payslips");
    },
  });

  const remindMutation = useMutation({
    mutationFn: async (payslipId: string) => {
      setRemindingId(payslipId);
      return paydeskApi.remindPayslip(payslipId);
    },
    onSuccess: (res: any) => {
      const status = String(res?.payslip?.deliveryStatus || res?.log?.status || "sent").toLowerCase();
      if (status === "bounced") {
        toast.warning("Delivery bounced — employee email address is missing.");
      } else {
        toast.success("Payslip resent & reminder delivered");
      }
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-payslip-detail"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-delivery-insights"] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to resend payslip");
    },
    onSettled: () => {
      setRemindingId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/payslips/${id}`),
    onSuccess: () => {
      toast.success("Payslip deleted");
      if (selectedStub?.id === deleteTarget?.id) setSelectedStub(null);
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete payslip"),
  });

  const counts = payslipsRes?.counts ?? { all: 0, generated: 0, downloaded: 0 };
  const yearOptions = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const stubAccent = stubDetail?.template?.accentColor || "var(--primary)";
  const stubCompanyName =
    stubDetail?.company?.legalName || brand?.companyName || tenant?.name || "Master HRMS";
  const stubEmployerTotal = Number(stubDetail?.employerStatutory?.totalEmployerCost || 0);
  const stubYtd = stubDetail?.ytd;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header */}
      <PageHeader
        title="Payslips"
        description="Review dispatch readiness, inspect itemized stubs, and release payslips across Email & WhatsApp."
        actions={
          !isEmployeePortal ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
                <Link href="/hr/payroll/payslips/template">
                  <i aria-hidden="true" className="ph ph-paint-brush-broad text-base text-primary" />
                  <span>Payslip Template</span>
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
                <Link href="/hr/payroll/payslips/insights">
                  <i aria-hidden="true" className="ph ph-chart-line-up text-base text-sky-600" />
                  <span>Delivery Insights</span>
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={downloadingKey === "bulk-xlsx"}
                onClick={handleBulkExportExcel}
                className="h-9 gap-1.5"
              >
                <ExcelIcon className="size-4" />
                <span>{downloadingKey === "bulk-xlsx" ? "Exporting..." : "Export Excel"}</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={dispatchMutation.isPending || !activeRunId || allPayslips.length === 0}
                onClick={() => dispatchMutation.mutate()}
                className="h-9 gap-1.5"
              >
                <i
                  aria-hidden="true"
                  className={
                    dispatchMutation.isPending
                      ? "ph ph-spinner-gap animate-spin text-base"
                      : "ph ph-paper-plane-tilt text-base"
                  }
                />
                <span>
                  {dispatchMutation.isPending ? "Dispatching..." : "Bulk Dispatch (Email + WhatsApp)"}
                </span>
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Pay Run Stage Bar */}
      {!isEmployeePortal && (
        <PayRunStageBar
          activeStage="payslips"
          periodLabel={`${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`}
          statusText={
            readinessSummary.total > 0
              ? `${readinessSummary.ready}/${readinessSummary.total} ready · ${readinessSummary.exceptions.length} exceptions`
              : "No payslips generated for period"
          }
        />
      )}

      {/* 12-Month Horizontal Selector */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="flex items-center overflow-x-auto divide-x divide-border/60">
          {SHORT_MONTHS.map((mLabel, idx) => {
            const mNum = idx + 1;
            const isSelected = selectedMonth === mNum;
            return (
              <button
                key={mLabel}
                type="button"
                onClick={() => {
                  setSelectedMonth(mNum);
                  setPage(1);
                  setSelectedStub(null);
                }}
                className={`flex-1 min-w-[68px] py-3 px-2 text-center transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-foreground hover:bg-muted/40"
                }`}
              >
                <div className="text-xs font-semibold">{mLabel}</div>
                {isSelected && <div className="text-[10px] opacity-90 mt-0.5 tabular-nums">{selectedYear}</div>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Paydesk Readiness Strip */}
      {!isEmployeePortal && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <PaydeskKpiTile
            label="Ready to Send"
            value={readinessSummary.ready}
            delta={
              readinessSummary.total > 0
                ? `${Math.round((readinessSummary.ready / readinessSummary.total) * 100)}%`
                : "0%"
            }
            deltaTone={readinessSummary.ready > 0 ? "success" : "neutral"}
            benchmark={`Of ${readinessSummary.total} payslips in ${SHORT_MONTHS[selectedMonth - 1]} ${selectedYear}`}
            icon="ph ph-check-circle"
            active={readinessFilter === "ready"}
            onClick={() => {
              setReadinessFilter((prev) => (prev === "ready" ? "all" : "ready"));
              setPage(1);
            }}
            isLoading={isLoading}
          />
          <PaydeskKpiTile
            label="Missing Contact"
            value={readinessSummary.missingContact}
            delta={readinessSummary.missingContact > 0 ? "Needs action" : "Clear"}
            deltaTone={readinessSummary.missingContact > 0 ? "danger" : "success"}
            benchmark="No verified email or bounced address"
            icon="ph ph-warning-circle"
            active={readinessFilter === "missing_contact"}
            onClick={() => {
              setReadinessFilter((prev) => (prev === "missing_contact" ? "all" : "missing_contact"));
              setExceptionFilter("missing_contact");
              setPage(1);
            }}
            isLoading={isLoading}
          />
          <PaydeskKpiTile
            label="On Hold"
            value={readinessSummary.onHold}
            delta={readinessSummary.onHold > 0 ? "Held" : "0 held"}
            deltaTone={readinessSummary.onHold > 0 ? "warning" : "neutral"}
            benchmark="Excluded until HR clears hold"
            icon="ph ph-pause-circle"
            active={readinessFilter === "on_hold"}
            onClick={() => {
              setReadinessFilter((prev) => (prev === "on_hold" ? "all" : "on_hold"));
              setExceptionFilter("on_hold");
              setPage(1);
            }}
            isLoading={isLoading}
          />
          <PaydeskKpiTile
            label="Channel Split"
            value={`${readinessSummary.emailCount} · ${readinessSummary.whatsappCount} · ${readinessSummary.noneCount}`}
            benchmark="Email · WhatsApp · None"
            icon="ph ph-broadcast"
            progress={{
              total: Math.max(1, readinessSummary.total),
              showLegend: true,
              height: "sm",
              segments: [
                {
                  id: "email",
                  label: "Email",
                  value: readinessSummary.emailCount,
                  tone: "primary",
                },
                {
                  id: "whatsapp",
                  label: "WhatsApp",
                  value: readinessSummary.whatsappCount,
                  tone: "success",
                },
                {
                  id: "none",
                  label: "None",
                  value: readinessSummary.noneCount,
                  tone: "danger",
                },
              ],
            }}
            isLoading={isLoading}
          />
        </div>
      )}

      {/* Filterable Exception Queue */}
      {!isEmployeePortal && !isLoading && (
        readinessSummary.exceptions.length > 0 ? (
          <Card className="border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Dispatch Exception Queue"
              subtitle="Resolve missing employee contacts or held payslips before running bulk release."
              icon="ph ph-funnel-simple"
              badge={{
                label: `${readinessSummary.exceptions.length} exception${readinessSummary.exceptions.length === 1 ? "" : "s"}`,
                variant: "warning",
              }}
              action={
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${readinessSummary.exceptions.length})` },
                      { key: "missing_contact", label: `Missing contact (${readinessSummary.missingContact})` },
                      { key: "on_hold", label: `On hold (${readinessSummary.onHold})` },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setExceptionFilter(pill.key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        exceptionFilter === pill.key
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="divide-y divide-border/60">
              {visibleExceptions.length === 0 ? (
                <div className="px-5 py-6 text-center text-xs text-muted-foreground">
                  No exceptions match the selected filter.
                </div>
              ) : (
                visibleExceptions.slice(0, 6).map(({ payslip, state, reason }) => {
                  const emp = payslip.employee;
                  const empName = emp
                    ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
                    : "Employee";
                  return (
                    <div
                      key={payslip.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 sm:px-5 hover:bg-muted/35 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PaydeskStatusDot
                          status={state === "missing_contact" ? "missing" : "hold"}
                          pulse={state === "missing_contact"}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-foreground truncate">{empName}</span>
                            {emp?.employeeCode && (
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {emp.employeeCode}
                              </span>
                            )}
                            <Badge variant={state === "missing_contact" ? "destructive" : "purple"} className="text-[10px]">
                              {state === "missing_contact" ? "Missing contact" : "On hold"}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{reason}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold tabular-nums text-foreground">
                          {formatCurrency(payslip.netSalary, currencyCode)}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setSelectedStub(payslip)}
                        >
                          <i aria-hidden="true" className="ph ph-eye text-xs" />
                          <span>Inspect</span>
                        </Button>
                        <Button
                          type="button"
                          variant="soft"
                          size="xs"
                          disabled={remindingId === payslip.id}
                          onClick={() => remindMutation.mutate(payslip.id)}
                        >
                          <i
                            aria-hidden="true"
                            className={
                              remindingId === payslip.id
                                ? "ph ph-spinner-gap animate-spin text-xs"
                                : "ph ph-bell-ringing text-xs"
                            }
                          />
                          <span>{remindingId === payslip.id ? "Sending..." : "Remind"}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        ) : allPayslips.length > 0 ? (
          <ExplainabilityStrip
            tone="success"
            title="Zero dispatch exceptions for this period"
            description={`All ${readinessSummary.ready} generated payslips for ${FULL_MONTHS[selectedMonth - 1]} ${selectedYear} have verified contact channels and are ready for Email + WhatsApp release.`}
            action={{
              label: "View Delivery Insights",
              href: "/hr/payroll/payslips/insights",
              variant: "outline",
            }}
          />
        ) : null
      )}

      {/* Filters & Status Tabs Card */}
      <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 space-y-3 border-b border-border/70">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-56">
                <i
                  aria-hidden="true"
                  className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm"
                />
                <Input
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (e.target.value === "") setAppliedFilters((p) => ({ ...p, search: "" }));
                  }}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    setAppliedFilters({ search: searchInput.trim(), employeeId: employeeInput })
                  }
                  placeholder="Search employee or code..."
                  className="pl-9 h-9 w-full"
                />
              </div>

              <select
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(Number(e.target.value));
                  setPage(1);
                }}
                className="h-9 w-full sm:w-32 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                aria-label="Select year"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              {!isEmployeePortal && (
                <select
                  value={employeeInput}
                  onChange={(e) => setEmployeeInput(e.target.value)}
                  className="h-9 w-full sm:w-52 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                  aria-label="Filter by employee"
                >
                  <option value="all">All Employees</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {`${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                onClick={() => {
                  setPage(1);
                  setAppliedFilters({ search: searchInput.trim(), employeeId: employeeInput });
                }}
              >
                <i aria-hidden="true" className="ph ph-funnel text-base" />
                <span>Apply Filters</span>
              </Button>
              {(appliedFilters.search || appliedFilters.employeeId !== "all" || readinessFilter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 text-muted-foreground"
                  onClick={() => {
                    setSearchInput("");
                    setEmployeeInput("all");
                    setReadinessFilter("all");
                    setAppliedFilters({ search: "", employeeId: "all" });
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border border-border/80 bg-muted/40 text-foreground">
              Period: {SHORT_MONTHS[selectedMonth - 1]} {selectedYear}
            </span>
            {readinessFilter !== "all" && (
              <Badge variant="soft" className="gap-1.5 text-xs">
                <span>
                  Readiness:{" "}
                  {readinessFilter === "ready"
                    ? "Ready to send"
                    : readinessFilter === "missing_contact"
                      ? "Missing contact"
                      : "On hold"}
                </span>
                <button
                  type="button"
                  aria-label="Clear readiness filter"
                  onClick={() => setReadinessFilter("all")}
                  className="hover:text-foreground cursor-pointer"
                >
                  <i aria-hidden="true" className="ph ph-x text-[10px]" />
                </button>
              </Badge>
            )}
          </div>
        </div>

        {/* Status Tabs */}
        <div className="px-3 sm:px-4 flex items-center gap-1 overflow-x-auto">
          {[
            { key: "all", label: "All", count: counts.all, icon: "ph-squares-four" },
            { key: "generated", label: "Generated", count: counts.generated, icon: "ph-file-text" },
            { key: "downloaded", label: "Downloaded", count: counts.downloaded, icon: "ph-check-circle" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key as "all" | "generated" | "downloaded");
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3 py-3 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <i aria-hidden="true" className={`ph ${tab.icon} text-base`} />
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                    active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content: Table + Sticky Pay Stub Preview Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Table Column */}
        <div
          className={`${
            selectedStub ? "lg:col-span-7 xl:col-span-7" : "lg:col-span-12"
          } rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden`}
        >
          <LiveDataTransition
            isLoading={isLoading}
            contentKey={`${selectedYear}-${selectedMonth}-${activeTab}-${readinessFilter}`}
            skeleton={<TableSkeleton rows={6} cols={6} className="border-0 rounded-none shadow-none" />}
          >
          <div
            tabIndex={0}
            role="region"
            aria-label={`Payslips for ${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`}
            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="w-full text-sm text-left min-w-[680px]">
              <caption className="sr-only">
                Employee payslips for {FULL_MONTHS[selectedMonth - 1]} {selectedYear}
              </caption>
              <thead>
                <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                  <th scope="col" className="p-3 w-12">
                    #
                  </th>
                  <th scope="col" className="p-3">
                    Employee
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === "payDate" ? (sortAsc ? "ascending" : "descending") : undefined}
                    className="p-0 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("payDate")}
                      className="w-full h-full p-3 inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring cursor-pointer uppercase tracking-wider"
                    >
                      <span>Pay Date</span>
                      <i aria-hidden="true" className="ph ph-caret-up-down text-xs" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === "netSalary" ? (sortAsc ? "ascending" : "descending") : undefined}
                    className="p-0 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("netSalary")}
                      className="w-full h-full p-3 inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring cursor-pointer uppercase tracking-wider"
                    >
                      <span>Net Pay</span>
                      <i aria-hidden="true" className="ph ph-caret-up-down text-xs" />
                    </button>
                  </th>
                  <th scope="col" className="p-3">
                    Status &amp; Readiness
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === "generatedOn" ? (sortAsc ? "ascending" : "descending") : undefined}
                    className="p-0 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort("generatedOn")}
                      className="w-full h-full p-3 inline-flex items-center gap-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring cursor-pointer uppercase tracking-wider"
                    >
                      <span>Generated On</span>
                      <i aria-hidden="true" className="ph ph-caret-up-down text-xs" />
                    </button>
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-4">
                      <EmptyState
                        compact
                        illustration="receipts"
                        title={`No payslips for ${FULL_MONTHS[selectedMonth - 1]} ${selectedYear}`}
                        description="Generate payslips from an approved payroll run or switch to another pay period above."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((ps, idx) => {
                    const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                    const emp = ps.employee;
                    const empName = emp
                      ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
                      : "Employee";
                    const initials = emp
                      ? `${emp.firstName?.[0] || ""}${emp.lastName?.[0] || ""}`.toUpperCase()
                      : "E";
                    const isDownloaded = ps.displayStatus === "downloaded";
                    const readiness = readinessSummary.byId.get(ps.id);

                    return (
                      <tr
                        key={ps.id}
                        className={`hover:bg-muted/40 transition-colors ${
                          selectedStub?.id === ps.id ? "bg-primary/[0.06]" : ""
                        }`}
                      >
                        <td className="py-3.5 px-3 text-muted-foreground font-medium tabular-nums">
                          {rowNum}
                        </td>
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            onClick={() => setSelectedStub(ps)}
                            className="flex items-center gap-3 text-left group cursor-pointer"
                          >
                            <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-xs font-semibold overflow-hidden">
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
                              <div className="text-xs text-muted-foreground truncate">
                                {emp?.employeeCode || emp?.email || "—"}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <i aria-hidden="true" className="ph ph-calendar-blank" />
                            <span>{formatDateISO(ps.payDate)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap font-semibold text-foreground tabular-nums">
                          {formatCurrency(ps.netSalary, currencyCode)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Badge variant={isDownloaded ? "purple" : "info"} className="text-[11px]">
                              {isDownloaded ? "Downloaded" : "Generated"}
                            </Badge>
                            {readiness && (
                              <PaydeskStatusDot
                                status={
                                  readiness.state === "ready"
                                    ? "ready"
                                    : readiness.state === "missing_contact"
                                      ? "missing"
                                      : "hold"
                                }
                                label={
                                  readiness.state === "ready"
                                    ? ps.openedAt
                                      ? "Opened"
                                      : ps.emailSentAt
                                        ? "Sent"
                                        : "Ready"
                                    : readiness.state === "missing_contact"
                                      ? "Missing contact"
                                      : "On hold"
                                }
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <i aria-hidden="true" className="ph ph-clock" />
                            <span>{formatDateISO(ps.generatedOn)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              title="Preview Pay Stub"
                              aria-label={`Preview payslip for ${empName}`}
                              onClick={() => setSelectedStub(ps)}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            >
                              <i aria-hidden="true" className="ph ph-eye text-base" />
                            </button>
                            <button
                              type="button"
                              title="Download PDF Payslip"
                              aria-label={`Download PDF for ${empName}`}
                              disabled={downloadingKey === `pdf-${ps.id}`}
                              onClick={() => handleDownloadPdf(ps)}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <PdfIcon className="size-4" />
                            </button>
                            <button
                              type="button"
                              title="Download Excel Payslip"
                              aria-label={`Download Excel for ${empName}`}
                              disabled={downloadingKey === `xlsx-${ps.id}`}
                              onClick={() => handleDownloadExcel(ps)}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                            >
                              <ExcelIcon className="size-4" />
                            </button>
                            {!isEmployeePortal && (
                              <>
                                <button
                                  type="button"
                                  title="Resend / Remind"
                                  aria-label={`Resend payslip to ${empName}`}
                                  disabled={remindingId === ps.id}
                                  onClick={() => remindMutation.mutate(ps.id)}
                                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-sky-600 hover:bg-sky-500/10 transition-colors cursor-pointer"
                                >
                                  <i
                                    aria-hidden="true"
                                    className={
                                      remindingId === ps.id
                                        ? "ph ph-spinner-gap animate-spin text-base"
                                        : "ph ph-paper-plane-right text-base"
                                    }
                                  />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Payslip"
                                  aria-label={`Delete payslip for ${empName}`}
                                  onClick={() => setDeleteTarget(ps)}
                                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                >
                                  <i aria-hidden="true" className="ph ph-trash text-base" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </LiveDataTransition>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted-foreground">
            <div className="tabular-nums">
              Showing {totalResults === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} to{" "}
              {Math.min(safePage * rowsPerPage, totalResults)} of {totalResults} results
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  aria-label="Rows per page"
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
                >
                  {[10, 25, 50].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button size="sm" variant="primary" className="h-8 w-8 p-0 text-xs tabular-nums">
                  {safePage}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Right Pay Stub Preview Drawer (Paydesk 06 / 06b) */}
        {selectedStub && (
          <aside
            aria-label="Pay Stub Preview"
            className="lg:col-span-5 xl:col-span-5 rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden lg:sticky lg:top-4"
          >
            {/* Branded Top Accent Bar */}
            <div className="h-1.5 w-full" style={{ backgroundColor: stubAccent }} />

            {/* Company Header */}
            <div className="px-4 py-3.5 border-b border-border/70 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="size-10 shrink-0 rounded-lg border border-border/80 bg-muted/40 flex items-center justify-center overflow-hidden"
                  style={{ borderColor: `color-mix(in srgb, ${stubAccent} 28%, transparent)` }}
                >
                  {stubDetail?.template?.logoUrl || brand?.logoLight ? (
                    <img
                      src={stubDetail?.template?.logoUrl || brand?.logoLight}
                      alt={stubCompanyName}
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <span className="text-xs font-bold" style={{ color: stubAccent }}>
                      {stubCompanyName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-foreground truncate">{stubCompanyName}</h2>
                    <Badge variant="soft" className="text-[10px]">
                      Pay Stub
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {FULL_MONTHS[(selectedStub.periodMonth || 1) - 1]} {selectedStub.periodYear} ·{" "}
                    {selectedStub.payPeriodStart} → {selectedStub.payPeriodEnd}
                  </p>
                </div>
              </div>

              <button
                type="button"
                title="Close preview"
                aria-label="Close pay stub preview"
                onClick={() => setSelectedStub(null)}
                className="h-8 w-8 shrink-0 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-pointer"
              >
                <i aria-hidden="true" className="ph ph-x text-base" />
              </button>
            </div>

            {/* Quick Action Toolbar */}
            <div className="px-4 py-2.5 bg-muted/30 border-b border-border/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={downloadingKey === `pdf-${selectedStub.id}`}
                  onClick={() => handleDownloadPdf(selectedStub)}
                >
                  <PdfIcon className="size-3.5" />
                  <span>{downloadingKey === `pdf-${selectedStub.id}` ? "Downloading..." : "PDF"}</span>
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={downloadingKey === `xlsx-${selectedStub.id}`}
                  onClick={() => handleDownloadExcel(selectedStub)}
                >
                  <ExcelIcon className="size-3.5" />
                  <span>Excel</span>
                </Button>
              </div>
              {!isEmployeePortal && (
                <Button
                  type="button"
                  size="xs"
                  variant="primary"
                  disabled={remindingId === selectedStub.id}
                  onClick={() => setEmailTargetStub(selectedStub)}
                >
                  <i
                    aria-hidden="true"
                    className={
                      remindingId === selectedStub.id
                        ? "ph ph-spinner-gap animate-spin text-xs"
                        : "ph ph-paper-plane-tilt text-xs"
                    }
                  />
                  <span>{remindingId === selectedStub.id ? "Sending..." : "Email Payslip"}</span>
                </Button>
              )}
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {/* Confidential DOB Password Note */}
              <ExplainabilityStrip
                compact
                tone="info"
                icon="ph ph-lock-key"
                title="Confidential · Password-Protected PDF"
                description="PDF payslips unlock with the employee's Date of Birth (DDMMYYYY). Share only over verified channels."
              />

              {/* Employee & Bank Identity Card */}
              <div className="rounded-xl border border-border/75 bg-muted/20 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-xs font-semibold overflow-hidden">
                      {selectedStub.employee?.avatarUrl ? (
                        <img
                          src={selectedStub.employee.avatarUrl}
                          alt={`${selectedStub.employee.firstName} ${selectedStub.employee.lastName}`}
                          className="h-full w-full object-cover"
                        />
                      ) : selectedStub.employee ? (
                        `${selectedStub.employee.firstName?.[0] || ""}${selectedStub.employee.lastName?.[0] || ""}`.toUpperCase()
                      ) : (
                        "E"
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground truncate">
                        {selectedStub.employee
                          ? `${selectedStub.employee.firstName} ${selectedStub.employee.lastName}`
                          : "Employee"}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {selectedStub.employee?.employeeCode || "—"}
                        {stubDetail?.employee?.department?.name
                          ? ` · ${stubDetail.employee.department.name}`
                          : ""}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Pay Date</div>
                    <div className="font-semibold text-foreground tabular-nums">
                      {formatDateISO(selectedStub.payDate)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block">Bank Account</span>
                    <span className="font-mono font-medium text-foreground">
                      {stubDetail?.employee?.bankAccountMasked ||
                        (stubDetail?.employee?.bankName ? `${stubDetail.employee.bankName}` : "On file")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{statutory.taxIdLabel} / {statutory.socialSecurityIdLabel}</span>
                    <span className="font-mono font-medium text-foreground">
                      {stubDetail?.employee?.pan || "—"} {stubDetail?.employee?.uan ? `· ${stubDetail.employee.uan}` : ""}
                    </span>
                  </div>
                </div>
              </div>

              {/* Net Pay Hero Banner */}
              <div
                className="rounded-xl border p-3.5 flex items-center justify-between gap-3"
                style={{
                  borderColor: `color-mix(in srgb, ${stubAccent} 25%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${stubAccent} 8%, transparent)`,
                }}
              >
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                    Net Take-Home Pay
                  </div>
                  <div className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                    {formatCurrency(selectedStub.breakdown?.netPay ?? selectedStub.netSalary, currencyCode)}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                    Paid Days: {(selectedStub.breakdown?.attendance?.effectivePaidDays ?? 0).toFixed(1)} /{" "}
                    {selectedStub.breakdown?.attendance?.workingDays ?? 0}
                    {(selectedStub.breakdown?.attendance?.overtimeHours ?? 0) > 0
                      ? ` · OT ${selectedStub.breakdown.attendance.overtimeHours.toFixed(1)}h`
                      : ""}
                  </div>
                </div>
                <div className="text-right space-y-1 text-[11px] tabular-nums">
                  <div className="text-muted-foreground">
                    Gross:{" "}
                    <span className="font-semibold text-foreground">
                      {formatCurrency(selectedStub.breakdown?.grossPay ?? selectedStub.grossSalary, currencyCode)}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    Deductions:{" "}
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      −{formatCurrency(selectedStub.breakdown?.totalDeductions ?? selectedStub.deductions, currencyCode)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized Earnings */}
              <div className="space-y-1.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <i aria-hidden="true" className="ph ph-trend-up" />
                    <span>Itemized Earnings</span>
                  </span>
                  <span className="tabular-nums">
                    {formatCurrency(selectedStub.breakdown?.grossPay ?? selectedStub.grossSalary, currencyCode)}
                  </span>
                </div>
                <div className="rounded-lg border border-border/75 divide-y divide-border/60 overflow-hidden">
                  <div className="px-3 py-1.5 flex justify-between">
                    <span className="text-muted-foreground">Basic Salary</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatCurrency(selectedStub.breakdown?.basicSalary ?? 0, currencyCode)}
                    </span>
                  </div>
                  {(selectedStub.breakdown?.earnings ?? []).map((e, i) => (
                    <div key={`${e.name}-${i}`} className="px-3 py-1.5 flex justify-between">
                      <span className="text-muted-foreground">{e.name}</span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatCurrency(e.amount, currencyCode)}
                      </span>
                    </div>
                  ))}
                  {(selectedStub.breakdown?.overtimeEarnings ?? 0) > 0 && (
                    <div className="px-3 py-1.5 flex justify-between">
                      <span className="text-muted-foreground">
                        Overtime ({(selectedStub.breakdown?.attendance?.overtimeHours ?? 0).toFixed(1)} hrs)
                      </span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatCurrency(selectedStub.breakdown.overtimeEarnings, currencyCode)}
                      </span>
                    </div>
                  )}
                  {(selectedStub.breakdown?.lopDeduction ?? 0) > 0 && (
                    <div className="px-3 py-1.5 flex justify-between">
                      <span className="text-muted-foreground">
                        Loss of Pay ({(selectedStub.breakdown?.attendance?.lopDays ?? 0).toFixed(1)} days)
                      </span>
                      <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        −{formatCurrency(selectedStub.breakdown.lopDeduction, currencyCode)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Itemized Deductions */}
              <div className="space-y-1.5">
                <div className="font-semibold text-rose-700 dark:text-rose-400 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <i aria-hidden="true" className="ph ph-trend-down" />
                    <span>Itemized Deductions</span>
                  </span>
                  <span className="tabular-nums">
                    −{formatCurrency(selectedStub.breakdown?.totalDeductions ?? selectedStub.deductions, currencyCode)}
                  </span>
                </div>
                <div className="rounded-lg border border-border/75 divide-y divide-border/60 overflow-hidden">
                  {(selectedStub.breakdown?.deductions ?? []).length > 0 ? (
                    selectedStub.breakdown.deductions.map((d, i) => (
                      <div key={`${d.name}-${i}`} className="px-3 py-1.5 flex justify-between">
                        <span className="text-muted-foreground">{d.name}</span>
                        <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                          −{formatCurrency(d.amount, currencyCode)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-muted-foreground text-center">
                      No statutory or voluntary deductions this period
                    </div>
                  )}
                </div>
              </div>

              {/* Employer Statutory Contribution Disclosure */}
              <div className="space-y-1.5">
                <div className="font-semibold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <i aria-hidden="true" className="ph ph-buildings text-primary" />
                    <span>Employer Statutory Disclosure</span>
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    Not deducted from net
                  </Badge>
                </div>
                <div className="rounded-lg border border-border/75 bg-muted/20 divide-y divide-border/60">
                  {isLoadingStubDetail ? (
                    <div className="p-3 text-center text-muted-foreground">Loading employer contributions...</div>
                  ) : (
                    <>
                      <div className="px-3 py-1.5 flex justify-between">
                        <span className="text-muted-foreground">Employer {statutory.pension}</span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(
                            Number(stubDetail?.employerStatutory?.epf || 0) +
                              Number(stubDetail?.employerStatutory?.eps || 0),
                            currencyCode,
                          )}
                        </span>
                      </div>
                      <div className="px-3 py-1.5 flex justify-between">
                        <span className="text-muted-foreground">Employer {statutory.healthInsurance}</span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(stubDetail?.employerStatutory?.esiEmployer || 0, currencyCode)}
                        </span>
                      </div>
                      <div className="px-3 py-1.5 flex justify-between">
                        <span className="text-muted-foreground">Gratuity / EDLI Accrual</span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(
                            Number(stubDetail?.employerStatutory?.gratuityAccrual || 0) +
                              Number(stubDetail?.employerStatutory?.edli || 0),
                            currencyCode,
                          )}
                        </span>
                      </div>
                      <div className="px-3 py-1.5 flex justify-between bg-muted/40 font-semibold">
                        <span>Total Employer Contribution</span>
                        <span className="tabular-nums text-primary">
                          {formatCurrency(stubEmployerTotal, currencyCode)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* YTD Totals Strip */}
              <div className="space-y-1.5">
                <div className="font-semibold text-foreground flex items-center justify-between">
                  <span>Year-to-Date Totals</span>
                  {stubDetail?.financialYear && (
                    <span className="text-[11px] text-muted-foreground font-mono">
                      FY {stubDetail.financialYear}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] uppercase text-muted-foreground block">Gross YTD</span>
                    <span className="text-xs font-bold tabular-nums text-foreground">
                      {formatCurrency(stubYtd?.gross ?? selectedStub.grossSalary, currencyCode)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] uppercase text-muted-foreground block">
                      {statutory.incomeTax} YTD
                    </span>
                    <span className="text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatCurrency(stubYtd?.tds ?? 0, currencyCode)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] uppercase text-muted-foreground block">
                      {statutory.pension} YTD
                    </span>
                    <span className="text-xs font-bold tabular-nums text-foreground">
                      {formatCurrency(stubYtd?.epf ?? 0, currencyCode)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] uppercase text-muted-foreground block">Net YTD</span>
                    <span className="text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(stubYtd?.net ?? selectedStub.netSalary, currencyCode)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Delivery Audit Mini Log */}
              {(stubDetail?.deliveryAudit?.length || selectedStub.emailSentAt || selectedStub.openedAt) && (
                <div className="rounded-lg border border-border/70 divide-y divide-border/60">
                  <PaydeskDetailRow
                    label="Last Dispatch"
                    value={formatDateTimeShort(
                      stubDetail?.deliveryAudit?.[0]?.sentAt || selectedStub.emailSentAt,
                    )}
                    className="px-3 py-2"
                  />
                  <PaydeskDetailRow
                    label="Opened by Employee"
                    value={formatDateTimeShort(
                      stubDetail?.deliveryAudit?.find((l) => l.openedAt)?.openedAt || selectedStub.openedAt,
                    )}
                    className="px-3 py-2"
                  />
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Payslip</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this payslip? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ModuleEmailSendDialog
        open={Boolean(emailTargetStub)}
        onOpenChange={(o) => !o && setEmailTargetStub(null)}
        module="payroll"
        lockRecipient={true}
        title="Email Confidential Payslip"
        description="Confidential payslips are locked to the employee's registered email address and attached as PDF."
        defaultTo={emailTargetStub?.employee?.email || ""}
        defaultSubject={
          emailTargetStub
            ? `Confidential Payslip — ${String(emailTargetStub.periodMonth || "").padStart(2, "0")}/${emailTargetStub.periodYear || ""}`
            : "Confidential Payslip"
        }
        defaultBody={
          emailTargetStub
            ? `Hello ${emailTargetStub.employee?.firstName || "Employee"},\n\nPlease find your confidential payslip for ${String(emailTargetStub.periodMonth || "").padStart(2, "0")}/${emailTargetStub.periodYear || ""} attached.`
            : ""
        }
        sourceResourceId={emailTargetStub?.id}
        endpoint={emailTargetStub ? `/payroll/suite/payslips/${emailTargetStub.id}/send` : undefined}
        extraPayload={{ channel: "email" }}
        idPrefix="payslip-email"
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ["hr-payroll-payslips"] });
          queryClient.invalidateQueries({ queryKey: ["paydesk-payslip-detail"] });
          queryClient.invalidateQueries({ queryKey: ["paydesk-delivery-insights"] });
        }}
      />
    </div>
  );
}
