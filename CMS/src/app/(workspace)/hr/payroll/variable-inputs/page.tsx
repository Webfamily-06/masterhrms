"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { toast } from "sonner";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AnimatedFileUpload } from "@/components/file-upload";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  PayRunStageBar,
  PaydeskKpiTile,
  PaydeskCardHeader,
  ExplainabilityStrip,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
} from "@/components/payroll-ui";

interface EmployeeRef {
  id: string;
  employeeCode?: string | null;
  firstName: string;
  lastName: string;
  email?: string | null;
  salary?: number | null;
}

interface VariableInputItem {
  id: string;
  employeeId: string;
  employeeCode?: string | null;
  employeeName: string;
  departmentName?: string | null;
  inputType: string;
  label: string;
  amount: number;
  currency?: string | null;
  status: string;
  warningMessage?: string | null;
  sourceFile?: string | null;
  createdAt?: string;
}

interface ParsedCsvData {
  fileName: string;
  headers: string[];
  rows: string[][];
}

interface ColumnMapping {
  employeeId: string;
  fullName: string;
  inputType: string;
  amount: string;
  note: string;
}

const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

const INPUT_TYPES = [
  { key: "all", label: "All Types" },
  { key: "bonus", label: "Bonus" },
  { key: "commission", label: "Commission" },
  { key: "allowance", label: "Allowance" },
  { key: "deduction", label: "Deduction" },
] as const;

const DEDUCTION_TYPES = new Set(["deduction", "advance_recovery"]);

function parseCsvText(raw: string): { headers: string[]; rows: string[][] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        lines.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    lines.push(row);
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  return { headers: lines[0], rows: lines.slice(1) };
}

function autoMapColumns(headers: string[]): ColumnMapping {
  const findBest = (patterns: RegExp[], fallbackIdx: number): string => {
    const match = headers.find((h) => patterns.some((p) => p.test(h.toLowerCase())));
    if (match) return match;
    return headers[fallbackIdx] || "";
  };
  return {
    employeeId: findBest([/emp.*id/, /emp.*code/, /^code$/, /^id$/], 0),
    fullName: findBest([/full.*name/, /^name$/, /employee/], 1),
    inputType: findBest([/input.*type/, /^type$/, /category/], 2),
    amount: findBest([/amount/, /value/, /pay/, /sum/], 3),
    note: findBest([/note/, /label/, /reason/, /desc/], 4),
  };
}

function normalizeInputType(raw: string): string {
  const v = String(raw || "bonus").trim().toLowerCase();
  if (v.includes("comm")) return "commission";
  if (v.includes("allow") || v.includes("stipend") || v.includes("perk")) return "allowance";
  if (v.includes("deduct") || v.includes("recover") || v.includes("penalty")) return "deduction";
  return "bonus";
}

function parseAmountValue(raw: string): number {
  const cleaned = String(raw || "").replace(/[^0-9.\-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export default function VariableInputsPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();

  const now = new Date();
  const [periodMonth, setPeriodMonth] = useState<number>(now.getUTCMonth() + 1);
  const [periodYear, setPeriodYear] = useState<number>(now.getUTCFullYear());
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  // CSV / Mapper state
  const [parsedCsv, setParsedCsv] = useState<ParsedCsvData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    employeeId: "",
    fullName: "",
    inputType: "",
    amount: "",
    note: "",
  });
  const [lastImportResult, setLastImportResult] = useState<{
    importedCount: number;
    validatedCount: number;
    flaggedCount: number;
    warnings: string[];
  } | null>(null);

  // Add Entry Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [entryForm, setEntryForm] = useState({
    employeeId: "",
    inputType: "bonus",
    label: "",
    amount: "",
  });

  // Read optional ?month=&year= query params client-side without Suspense issues
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const m = Number(sp.get("month"));
    const y = Number(sp.get("year"));
    if (m >= 1 && m <= 12) setPeriodMonth(m);
    if (y >= 2020 && y <= 2035) setPeriodYear(y);
  }, []);

  const inputsQuery = useQuery<any>({
    queryKey: ["paydesk-variable-inputs", periodMonth, periodYear],
    queryFn: () => paydeskApi.getVariableInputs({ month: periodMonth, year: periodYear }),
    refetchOnWindowFocus: false,
  });

  const homeQuery = useQuery<any>({
    queryKey: ["paydesk-vi-home", periodMonth, periodYear],
    queryFn: async () => {
      try {
        return await paydeskApi.getHome(periodMonth, periodYear);
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
    retry: false,
  });

  const employeesQuery = useQuery<EmployeeRef[]>({
    queryKey: ["hr-employees-vi-dropdown"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees", { params: { limit: 250 } });
        const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const ewaQuery = useQuery<any>({
    queryKey: ["paydesk-vi-ewa-summary"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/ewa/overview");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const employees = employeesQuery.data || [];
  const home = homeQuery.data || {};
  const currencyCode = String(
    home?.currency || workspaceCurrency?.defaultCurrency || "INR",
  ).toUpperCase();

  const items: VariableInputItem[] = Array.isArray(inputsQuery.data?.items)
    ? inputsQuery.data.items
    : [];
  const summary = inputsQuery.data?.summary || {
    totalCount: 0,
    validatedCount: 0,
    flaggedCount: 0,
    lockedCount: 0,
    totalEarnings: 0,
    totalDeductions: 0,
    netImpact: 0,
    previousMonthNet: 0,
    momDelta: 0,
    momDeltaPct: 0,
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["paydesk-variable-inputs"] });
    queryClient.invalidateQueries({ queryKey: ["paydesk-home"] });
    queryClient.invalidateQueries({ queryKey: ["paydesk-vi-home"] });
  };

  const createEntryMut = useMutation({
    mutationFn: () =>
      paydeskApi.createVariableInput({
        periodMonth,
        periodYear,
        employeeId: entryForm.employeeId,
        inputType: entryForm.inputType,
        label: entryForm.label.trim() || `${entryForm.inputType} adjustment`,
        amount: Number(entryForm.amount) || 0,
        currency: currencyCode,
      }),
    onSuccess: (created: any) => {
      if (created?.status === "flagged") {
        toast.warning(created?.warningMessage || "Entry saved with warning flag");
      } else {
        toast.success("Variable input entry added");
      }
      setAddModalOpen(false);
      setEntryForm({ employeeId: "", inputType: "bonus", label: "", amount: "" });
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add variable input"),
  });

  const deleteEntryMut = useMutation({
    mutationFn: (id: string) => paydeskApi.deleteVariableInput(id),
    onSuccess: () => {
      toast.success("Variable input removed");
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete entry"),
  });

  const lockInputsMut = useMutation({
    mutationFn: () => paydeskApi.lockVariableInputs({ periodMonth, periodYear }),
    onSuccess: (res: any) => {
      const count = Number(res?.lockedCount || 0);
      toast.success(
        count > 0
          ? `Locked ${count} validated variable input${count === 1 ? "" : "s"} for payroll review`
          : "All eligible validated entries are already locked",
      );
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to lock variable inputs"),
  });

  const importRowsMut = useMutation({
    mutationFn: (payload: { sourceFile: string; rows: Array<Record<string, any>> }) =>
      paydeskApi.importVariableInputs({
        periodMonth,
        periodYear,
        sourceFile: payload.sourceFile,
        rows: payload.rows,
      }),
    onSuccess: (res: any) => {
      const createdItems: any[] = Array.isArray(res?.items) ? res.items : [];
      const warnings = createdItems
        .filter((it) => it.status === "flagged" && it.warningMessage)
        .map((it) => `${it.employeeCode || it.employeeId}: ${it.warningMessage}`);
      setLastImportResult({
        importedCount: Number(res?.importedCount || createdItems.length),
        validatedCount: Number(res?.validatedCount || 0),
        flaggedCount: Number(res?.flaggedCount || 0),
        warnings,
      });
      if (Number(res?.flaggedCount || 0) > 0) {
        toast.warning(
          `Imported ${res.importedCount} rows (${res.validatedCount} validated, ${res.flaggedCount} flagged for review)`,
        );
      } else {
        toast.success(`Imported & validated ${res.importedCount} variable input rows`);
      }
      setParsedCsv(null);
      invalidateAll();
    },
    onError: (err: any) => toast.error(err?.message || "Import failed"),
  });

  // Handle selected CSV/XLSX file from Starloom AnimatedFileUpload
  const handleFileSelect = (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (ext === "xlsx" || ext === "xls") {
      toast.info(
        `Loaded ${file.name}. For instant browser column mapping, export as CSV or use "Load Sample Bonus CSV".`,
      );
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        toast.error("Could not find CSV header and data rows in this file.");
        return;
      }
      setParsedCsv({ fileName: file.name, headers: parsed.headers, rows: parsed.rows });
      setMapping(autoMapColumns(parsed.headers));
      setLastImportResult(null);
    };
    reader.onerror = () => toast.error("Unable to read selected file.");
    reader.readAsText(file);
  };

  const handleLoadSampleCsv = () => {
    const first = employees[0];
    const second = employees[1];
    const sampleLines = [
      "Employee ID,Full Name,Input Type,Amount,Note",
      `${first?.employeeCode || "EMP001"},${first ? `${first.firstName} ${first.lastName}`.trim() : "Aarav Sharma"},Bonus,25000,Q4 Performance Bonus`,
      `${second?.employeeCode || "EMP002"},${second ? `${second.firstName} ${second.lastName}`.trim() : "Priya Patel"},Commission,18500,Enterprise Deal Commission`,
      `${first?.employeeCode || "EMP001"},${first ? `${first.firstName} ${first.lastName}`.trim() : "Aarav Sharma"},Allowance,6500,On-Call Standby Allowance`,
      `EMP-UNKNOWN-99,Unmatched Contractor,Bonus,12000,Referral Payout`,
      `${second?.employeeCode || "EMP002"},${second ? `${second.firstName} ${second.lastName}`.trim() : "Priya Patel"},Bonus,620000,Executive Retention Grant`,
    ];
    const parsed = parseCsvText(sampleLines.join("\n"));
    setParsedCsv({
      fileName: `sample-bonus-inputs-${periodYear}-${String(periodMonth).padStart(2, "0")}.csv`,
      headers: parsed.headers,
      rows: parsed.rows,
    });
    setMapping(autoMapColumns(parsed.headers));
    setLastImportResult(null);
    toast.success("Loaded sample CSV into Paydesk Column Mapper");
  };

  // Client-side live preview of mapped rows + pre-validation warnings
  const mappedPreview = useMemo(() => {
    if (!parsedCsv) return { rows: [], unknownCount: 0, limitExceedCount: 0 };
    const empByCode = new Map<string, EmployeeRef>(
      employees.map((e) => [String(e.employeeCode || "").toUpperCase(), e]),
    );
    const empById = new Map<string, EmployeeRef>(employees.map((e) => [e.id, e]));

    const headerIdx = (colName: string) => parsedCsv.headers.indexOf(colName);
    const idxEmp = headerIdx(mapping.employeeId);
    const idxName = headerIdx(mapping.fullName);
    const idxType = headerIdx(mapping.inputType);
    const idxAmount = headerIdx(mapping.amount);
    const idxNote = headerIdx(mapping.note);

    let unknownCount = 0;
    let limitExceedCount = 0;

    const rows = parsedCsv.rows.map((cells, rowIndex) => {
      const rawCode = idxEmp >= 0 ? (cells[idxEmp] || "").trim() : "";
      const rawName = idxName >= 0 ? (cells[idxName] || "").trim() : "";
      const rawType = idxType >= 0 ? (cells[idxType] || "").trim() : "bonus";
      const rawAmount = idxAmount >= 0 ? (cells[idxAmount] || "").trim() : "0";
      const rawNote = idxNote >= 0 ? (cells[idxNote] || "").trim() : "";

      const emp =
        (rawCode && (empByCode.get(rawCode.toUpperCase()) || empById.get(rawCode))) || null;
      const amount = parseAmountValue(rawAmount);
      const inputType = normalizeInputType(rawType);
      const warnings: string[] = [];

      if (employees.length > 0 && !emp) {
        unknownCount += 1;
        warnings.push("Unknown employee ID");
      }
      if (amount <= 0) {
        warnings.push("Amount must be > 0");
      } else if ((emp?.salary && amount > Number(emp.salary) * 3) || amount > 500000) {
        limitExceedCount += 1;
        warnings.push("Exceeds approval limit");
      }

      return {
        rowIndex,
        employeeCode: rawCode,
        employeeId: emp?.id,
        fullName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : rawName || "Unknown",
        inputType,
        amount,
        label: rawNote || `${inputType.charAt(0).toUpperCase() + inputType.slice(1)} import`,
        warnings,
      };
    });

    return { rows, unknownCount, limitExceedCount };
  }, [parsedCsv, mapping, employees]);

  const handleCommitImport = () => {
    if (!parsedCsv || mappedPreview.rows.length === 0) return;
    importRowsMut.mutate({
      sourceFile: parsedCsv.fileName,
      rows: mappedPreview.rows.map((r) => ({
        employeeId: r.employeeId,
        employeeCode: r.employeeCode,
        inputType: r.inputType,
        label: r.label,
        amount: r.amount,
        currency: currencyCode,
        metadata: { importedFullName: r.fullName },
      })),
    });
  };

  // Filtered table rows
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (typeFilter !== "all" && it.inputType !== typeFilter) return false;
      if (statusFilter !== "all" && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(it.employeeName || "").toLowerCase().includes(q) ||
        String(it.employeeCode || "").toLowerCase().includes(q) ||
        String(it.label || "").toLowerCase().includes(q) ||
        String(it.inputType || "").toLowerCase().includes(q)
      );
    });
  }, [items, typeFilter, statusFilter, search]);

  const flaggedItems = useMemo(() => items.filter((it) => it.status === "flagged"), [items]);

  // Source KPI metrics
  const totalOtHours = useMemo(() => {
    const list: Array<{ hours?: number }> = Array.isArray(home?.overtimeHeatmap)
      ? home.overtimeHeatmap
      : [];
    return Number(list.reduce((s, d) => s + Number(d.hours || 0), 0).toFixed(1));
  }, [home?.overtimeHeatmap]);

  const reimbCount = Number(home?.pendingPayChanges?.expenseClaims || 0);
  const reimbTotal = Number(home?.pendingPayChanges?.expenseClaimsAmount || 0);
  const ewaPendingRecovery = Number(ewaQuery.data?.stats?.pendingRecoveryInr || 0);
  const ewaRequestsCount = Number(ewaQuery.data?.stats?.totalRequests || 0);

  const periodLabel = `${MONTH_OPTIONS.find((m) => m.value === periodMonth)?.label || ""} ${periodYear}`;
  const momPct = Number(summary.momDeltaPct || 0);
  const momDeltaText =
    momPct > 0 ? `+${momPct.toFixed(1)}%` : momPct < 0 ? `\u2212${Math.abs(momPct).toFixed(1)}%` : "0%";

  const unlockableValidatedCount = items.filter(
    (i) => i.status === "validated" || i.status === "pending",
  ).length;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Variable Inputs"
        description="Collect, map, validate, and lock monthly bonuses, sales commissions, allowances, and ad-hoc deductions before running payroll."
        badge={
          <Badge variant={summary.flaggedCount > 0 ? "warning" : "soft"} className="tabular-nums">
            {summary.totalCount} entr{summary.totalCount === 1 ? "y" : "ies"} · {summary.lockedCount} locked
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select payroll month"
              value={periodMonth}
              onChange={(e) => setPeriodMonth(Number(e.target.value))}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Select payroll year"
              value={periodYear}
              onChange={(e) => setPeriodYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground tabular-nums"
            >
              {[2025, 2026, 2027].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => lockInputsMut.mutate()}
              disabled={lockInputsMut.isPending || unlockableValidatedCount === 0}
            >
              <i className="ph ph-lock-simple text-sm" />
              <span>
                {lockInputsMut.isPending
                  ? "Locking..."
                  : `Lock Inputs${unlockableValidatedCount > 0 ? ` (${unlockableValidatedCount})` : ""}`}
              </span>
            </Button>
            <Button asChild size="sm" variant="primary">
              <Link href="/hr/payroll/runs">
                <span>Continue to Review</span>
                <i className="ph ph-arrow-right text-sm" />
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="inputs"
        periodLabel={periodLabel}
        statusText={
          summary.flaggedCount > 0
            ? `${summary.flaggedCount} flagged item${summary.flaggedCount === 1 ? "" : "s"} to review`
            : `${summary.validatedCount} validated · Net ${formatCompactCurrency(summary.netImpact, currencyCode)}`
        }
      />

      {/* Top Source Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <PaydeskKpiTile
          label="Attendance & OT"
          icon="ph-duotone ph-clock-countdown"
          value={`${totalOtHours}h`}
          delta={{ value: "Synced", tone: "success" }}
          benchmark="Overtime & LOP from attendance matrix"
          href="/hr/attendance/matrix"
          isLoading={homeQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Reimbursements"
          icon="ph-duotone ph-receipt"
          value={formatCurrency(reimbTotal, currencyCode)}
          delta={{ value: `${reimbCount} queued`, tone: reimbCount > 0 ? "info" : "neutral" }}
          benchmark="Approved expense claims for cycle"
          href="/hr/payroll/reimbursements-loans"
          isLoading={homeQuery.isLoading}
        />
        <PaydeskKpiTile
          label="Salary Advances"
          icon="ph-duotone ph-hand-coins"
          value={formatCurrency(ewaPendingRecovery, currencyCode)}
          delta={{
            value: `${ewaRequestsCount} active`,
            tone: ewaPendingRecovery > 0 ? "warning" : "neutral",
          }}
          benchmark="EWA drawdowns auto-recovered in payroll"
          href="/hr/payroll/ewa"
          isLoading={ewaQuery.isLoading}
        />
        <PaydeskKpiTile
          label="MoM Variable Delta"
          icon="ph-duotone ph-trend-up"
          value={momDeltaText}
          delta={{
            value: formatCompactCurrency(summary.netImpact, currencyCode),
            tone: summary.netImpact >= 0 ? "info" : "warning",
          }}
          benchmark={`Earnings ${formatCompactCurrency(summary.totalEarnings, currencyCode)} · Ded ${formatCompactCurrency(summary.totalDeductions, currencyCode)}`}
          isLoading={inputsQuery.isLoading}
        />
      </div>

      {/* Inline Flagged Warnings Strip */}
      {(flaggedItems.length > 0 || (lastImportResult && lastImportResult.flaggedCount > 0)) && (
        <ExplainabilityStrip
          tone="warning"
          title={`${flaggedItems.length} variable input row${flaggedItems.length === 1 ? "" : "s"} flagged by Paydesk guardrails`}
          description={
            <div className="space-y-1">
              <p>
                Flagged rows stay unlocked until resolved. Check for <strong>Unknown employee ID</strong> or amounts that{" "}
                <strong>Exceed approval limit</strong> before locking inputs.
              </p>
              {lastImportResult && lastImportResult.warnings.length > 0 && (
                <ul className="list-disc pl-4 text-[11px]">
                  {lastImportResult.warnings.slice(0, 3).map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          }
          action={{
            label: statusFilter === "flagged" ? "Show all rows" : "Filter flagged rows",
            onClick: () => setStatusFilter((prev) => (prev === "flagged" ? "all" : "flagged")),
          }}
        />
      )}

      {/* CSV / XLSX Dropzone & Column Mapper */}
      <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
        <PaydeskCardHeader
          title="Bulk CSV / XLSX Upload & Column Mapper"
          subtitle="Drop a bonus, commission, or deduction sheet to map columns and validate employee IDs & approval limits live"
          icon={<ExcelIcon className="size-4" />}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="xs"
                variant="soft"
                onClick={handleLoadSampleCsv}
              >
                <i className="ph ph-flask text-xs" />
                <span>Load Sample Bonus CSV</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setAddModalOpen(true)}
              >
                <i className="ph ph-plus text-xs" />
                <span>Add Entry</span>
              </Button>
            </div>
          }
        />
        <CardContent className="space-y-5 p-4 sm:p-5">
          <AnimatedFileUpload
            variant="card"
            accept=".csv,.xlsx,.xls"
            multiple={false}
            title="Upload Variable Pay Sheet"
            subtitle="Supports CSV, XLSX, or XLS · Auto-detects Employee ID, Input Type, Amount & Note"
            hintTitle="Drag & drop CSV/XLSX here or browse"
            badgeLabel="Auto-Validate"
            buttonLabel="Choose Spreadsheet"
            showQueue={false}
            onFileSelect={handleFileSelect}
          />

          {/* Paydesk Column Mapper Panel */}
          {parsedCsv && (
            <div className="space-y-4 rounded-xl border border-primary/25 bg-primary/[0.03] p-4 dark:bg-primary/[0.06]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-foreground">
                      Column Mapper · {parsedCsv.fileName}
                    </h4>
                    <Badge variant="soft" className="tabular-nums">
                      {parsedCsv.rows.length} row{parsedCsv.rows.length === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Match file columns to Paydesk fields: Employee ID, Full Name, Input Type, Amount, Note.
                  </p>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setParsedCsv(null)}
                >
                  <i className="ph ph-x text-xs" />
                  <span>Discard</span>
                </Button>
              </div>

              {/* 5 Field Selectors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {(
                  [
                    ["employeeId", "Employee ID *"],
                    ["fullName", "Full Name"],
                    ["inputType", "Input Type *"],
                    ["amount", "Amount *"],
                    ["note", "Note / Label"],
                  ] as const
                ).map(([fieldKey, fieldLabel]) => (
                  <div key={fieldKey} className="space-y-1">
                    <Label className="text-[11px] font-semibold text-foreground">{fieldLabel}</Label>
                    <select
                      aria-label={`Map ${fieldLabel}`}
                      value={mapping[fieldKey]}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [fieldKey]: e.target.value }))
                      }
                      className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
                    >
                      <option value="">— Ignore —</option>
                      {parsedCsv.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Pre-import Explainability Strip */}
              {(mappedPreview.unknownCount > 0 || mappedPreview.limitExceedCount > 0) && (
                <ExplainabilityStrip
                  tone="warning"
                  compact
                  title="Pre-import validation alerts detected"
                  description={
                    <span>
                      {mappedPreview.unknownCount > 0 && (
                        <>
                          <strong>{mappedPreview.unknownCount}</strong> row(s) have{" "}
                          <Badge variant="destructive" className="mx-0.5 px-1.5 py-0 text-[10px]">
                            Unknown employee ID
                          </Badge>
                          .{" "}
                        </>
                      )}
                      {mappedPreview.limitExceedCount > 0 && (
                        <>
                          <strong>{mappedPreview.limitExceedCount}</strong> row(s){" "}
                          <Badge variant="warning" className="mx-0.5 px-1.5 py-0 text-[10px]">
                            Exceeds approval limit
                          </Badge>
                          .{" "}
                        </>
                      )}
                      Server validation will flag these rows so you can review or remove them before locking.
                    </span>
                  }
                />
              )}

              {/* Preview Table (first 6 rows) */}
              <div className="overflow-x-auto rounded-lg border border-border/80 bg-card">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/80">
                      <th className="bg-muted/50 p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Employee ID
                      </th>
                      <th className="bg-muted/50 p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Full Name
                      </th>
                      <th className="bg-muted/50 p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Input Type
                      </th>
                      <th className="bg-muted/50 p-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                        Amount
                      </th>
                      <th className="bg-muted/50 p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Note
                      </th>
                      <th className="bg-muted/50 p-2.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                        Validation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {mappedPreview.rows.slice(0, 6).map((r) => (
                      <tr key={r.rowIndex} className="hover:bg-muted/35">
                        <td className="p-2.5 font-mono text-[11px] font-semibold text-foreground">
                          {r.employeeCode || "—"}
                        </td>
                        <td className="p-2.5 font-medium text-foreground">{r.fullName}</td>
                        <td className="p-2.5">
                          <Badge variant="outline" className="capitalize text-[10px]">
                            {r.inputType}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right font-semibold tabular-nums text-foreground">
                          {formatCurrency(r.amount, currencyCode)}
                        </td>
                        <td className="p-2.5 text-muted-foreground">{r.label}</td>
                        <td className="p-2.5">
                          {r.warnings.length === 0 ? (
                            <Badge variant="success" className="text-[10px]">
                              Ready
                            </Badge>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {r.warnings.map((w, idx) => (
                                <Badge
                                  key={idx}
                                  variant={w.includes("Unknown") ? "destructive" : "warning"}
                                  className="text-[10px]"
                                >
                                  {w}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Showing {Math.min(6, mappedPreview.rows.length)} of {mappedPreview.rows.length} mapped rows
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setParsedCsv(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={handleCommitImport}
                    disabled={importRowsMut.isPending}
                  >
                    <i className="ph ph-cloud-arrow-up text-sm" />
                    <span>
                      {importRowsMut.isPending
                        ? "Validating & Importing..."
                        : `Validate & Import ${mappedPreview.rows.length} Rows`}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Variable Inputs Table */}
      <Card className="overflow-hidden border border-border/80 bg-card shadow-xs">
        <PaydeskCardHeader
          title={`Active Variable Inputs · ${periodLabel}`}
          subtitle="Filter by pay type or validation status, add manual adjustments, or lock verified rows"
          icon="ph-duotone ph-table"
          action={
            <Button type="button" size="xs" variant="primary" onClick={() => setAddModalOpen(true)}>
              <i className="ph ph-plus text-xs" />
              <span>Add Entry</span>
            </Button>
          }
        />

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/20 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {INPUT_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTypeFilter(t.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  typeFilter === t.key
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "border border-border/70 bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="all">All Statuses</option>
              <option value="validated">Validated</option>
              <option value="flagged">Flagged</option>
              <option value="locked">Locked</option>
            </select>
            <div className="relative w-52">
              <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or note..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        <CardContent className="p-0">
          {inputsQuery.isLoading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Loading variable inputs for {periodLabel}...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="budgets"
                appearance="filled"
                accent="primary"
                backdrop="floor"
                title={`No variable inputs for ${periodLabel}`}
                description="Upload a CSV bonus sheet above, load the sample CSV, or add an individual bonus, commission, allowance, or deduction."
                actionLabel="Add Variable Input"
                onAction={() => setAddModalOpen(true)}
                secondaryActionLabel="Load Sample CSV"
                onSecondaryAction={handleLoadSampleCsv}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      Employee
                    </th>
                    <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      Type
                    </th>
                    <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      Description / Note
                    </th>
                    <th className="bg-muted/50 p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                      Amount
                    </th>
                    <th className="bg-muted/50 p-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      Status
                    </th>
                    <th className="bg-muted/50 p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredItems.map((item) => {
                    const isDeduction = DEDUCTION_TYPES.has(item.inputType);
                    const isLocked = item.status === "locked";
                    const isFlagged = item.status === "flagged";

                    return (
                      <tr key={item.id} className="transition-colors hover:bg-muted/40">
                        <td className="p-3">
                          <div className="font-semibold text-foreground">{item.employeeName}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.employeeCode || "Unmatched"} · {item.departmentName || "General"}
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge
                            variant={
                              item.inputType === "bonus"
                                ? "soft"
                                : item.inputType === "commission"
                                  ? "purple"
                                  : isDeduction
                                    ? "warning"
                                    : "info"
                            }
                            className="capitalize text-[11px]"
                          >
                            {item.inputType.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <div className="text-xs font-medium text-foreground">{item.label}</div>
                          {item.warningMessage && (
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              <i className="ph ph-warning-circle shrink-0 text-xs" />
                              <span>{item.warningMessage}</span>
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right font-semibold tabular-nums">
                          <span
                            className={
                              isDeduction
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {isDeduction ? "\u2212" : "+"}
                            {formatCurrency(Number(item.amount || 0), item.currency || currencyCode)}
                          </span>
                        </td>
                        <td className="p-3">
                          <Badge
                            variant={
                              isLocked
                                ? "info"
                                : isFlagged
                                  ? "destructive"
                                  : "success"
                            }
                            className="gap-1.5 capitalize text-[11px]"
                          >
                            <PaydeskStatusDot
                              status={isLocked ? "hold" : isFlagged ? "missing" : "ready"}
                              ring={false}
                            />
                            <span>
                              {isLocked ? "Locked" : isFlagged ? "Flagged" : "Validated"}
                            </span>
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={isLocked || deleteEntryMut.isPending}
                            title={isLocked ? "Locked entries cannot be deleted" : "Delete entry"}
                            onClick={() => deleteEntryMut.mutate(item.id)}
                            className="text-muted-foreground hover:text-rose-600"
                          >
                            <i className="ph ph-trash text-sm" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Entry Modal */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Variable Input Entry</DialogTitle>
            <DialogDescription>
              Add a one-time bonus, sales commission, allowance, or deduction for {periodLabel}.
            </DialogDescription>
          </DialogHeader>
          <form
            id="add-variable-input-form"
            onSubmit={(e) => {
              e.preventDefault();
              createEntryMut.mutate();
            }}
            className="space-y-3.5 py-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="vi-employee">Employee *</Label>
              <select
                id="vi-employee"
                required
                value={entryForm.employeeId}
                onChange={(e) => setEntryForm((s) => ({ ...s, employeeId: e.target.value }))}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {`${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email}
                    {emp.employeeCode ? ` (${emp.employeeCode})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="vi-type">Input Type *</Label>
                <select
                  id="vi-type"
                  value={entryForm.inputType}
                  onChange={(e) => setEntryForm((s) => ({ ...s, inputType: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="bonus">Bonus</option>
                  <option value="commission">Commission</option>
                  <option value="allowance">Allowance</option>
                  <option value="deduction">Deduction</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vi-amount">Amount ({currencyCode}) *</Label>
                <Input
                  id="vi-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={entryForm.amount}
                  onChange={(e) => setEntryForm((s) => ({ ...s, amount: e.target.value }))}
                  placeholder="15000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vi-label">Label / Note *</Label>
              <Input
                id="vi-label"
                required
                value={entryForm.label}
                onChange={(e) => setEntryForm((s) => ({ ...s, label: e.target.value }))}
                placeholder="e.g., Q4 Target Achievement Bonus"
              />
            </div>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-variable-input-form"
              variant="primary"
              disabled={createEntryMut.isPending}
            >
              {createEntryMut.isPending ? "Saving..." : "Add Entry"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
