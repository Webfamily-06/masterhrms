"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { StatutoryReturnsWorkspace } from "@/components/payroll/statutory-returns-workspace";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { toast } from "sonner";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function HrPayrollFormsPage() {
  const { formatCurrency, currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const now = new Date();
  const [activeTab, setActiveTab] = useState<"forms" | "labour-codes" | "ecr-esic">("forms");
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState<"all" | "non_compliant" | "fixed_term" | "missing_letter">("all");

  const {
    data: formsData,
    isLoading,
    isFetching: isFormsFetching,
    error: formsError,
    refetch,
  } = useQuery<any>({
    queryKey: ["hr-payroll-forms-summary", year, month],
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/hr/payroll/forms/summary?year=${year}&month=${month}`);
      return res?.data || res || {};
    },
  });

  const {
    data: auditData,
    isLoading: isAuditLoading,
    isFetching: isAuditFetching,
    error: auditError,
    refetch: refetchAudit,
  } = useQuery<any>({
    queryKey: ["compliance-labour-codes-wage-audit"],
    queryFn: async () => {
      const res: any = await api.get("/compliance/labour-codes/wage-audit");
      return res?.data || res || {};
    },
  });

  const { data: runsRaw } = useQuery<any>({
    queryKey: ["hr-payroll-runs-for-statutory-returns"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/runs");
        return res?.data ?? res ?? {};
      } catch {
        return {};
      }
    },
    refetchOnWindowFocus: false,
  });

  // Normalize runs into snake_case shape consumed by StatutoryReturnsWorkspace
  const normalizedRuns = useMemo(() => {
    const rawList = Array.isArray(runsRaw?.runs)
      ? runsRaw.runs
      : Array.isArray(runsRaw)
        ? runsRaw
        : [];
    return rawList.map((r: any) => ({
      ...r,
      period_month: r.period_month ?? r.periodMonth,
      period_year: r.period_year ?? r.periodYear,
      total_net: Number(r.total_net ?? r.netPay ?? r.totalNet ?? 0),
      payslips_count: Number(r.payslips_count ?? r.employeeCount ?? 0),
      approval_status: String(
        r.approval_status ?? r.approvalStatus ?? r.displayStatus ?? r.status ?? "draft",
      ).toLowerCase(),
      status: String(r.status ?? r.displayStatus ?? "draft").toLowerCase(),
    }));
  }, [runsRaw]);

  const statutoryForms = Array.isArray(formsData?.statutoryForms) ? formsData.statutoryForms : [];
  const metrics = formsData?.metrics || {
    runsCount: 0,
    payslipsCount: 0,
    employeesCount: 0,
    declarationsCount: 0,
  };

  const auditSummary = auditData?.summary || {
    totalActiveEmployees: 0,
    evaluatedEmployees: 0,
    compliant50PercentCount: 0,
    nonCompliant50PercentCount: 0,
    complianceScorePct: 100,
    totalMonthlyWageAddBack: 0,
    totalMonthlyPfImpact: 0,
    totalMonthlyGratuityImpact: 0,
    fixedTermCount: 0,
    fixedTermEligibleCount: 0,
    missingAppointmentLettersCount: 0,
  };

  const auditEmployees: Array<any> = Array.isArray(auditData?.employees) ? auditData.employees : [];

  const filteredAuditEmployees = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditEmployees.filter((row) => {
      if (auditFilter === "non_compliant" && row.isCompliant50PercentRule) return false;
      if (auditFilter === "fixed_term" && String(row.employmentType).toLowerCase() !== "fixed_term") return false;
      if (auditFilter === "missing_letter" && row.hasAppointmentLetter) return false;
      if (!q) return true;
      return (
        String(row.employeeName ?? "").toLowerCase().includes(q) ||
        String(row.employeeCode ?? "").toLowerCase().includes(q) ||
        String(row.departmentName ?? "").toLowerCase().includes(q)
      );
    });
  }, [auditEmployees, auditSearch, auditFilter]);

  const handleDownloadForm = async (code: string) => {
    try {
      setDownloadingCode(code);
      const fileName = `${code}_${year}_${String(month).padStart(2, "0")}.xlsx`;
      await api.download(
        `/api/v1/hr/payroll/forms/${encodeURIComponent(code)}/download?year=${year}&month=${month}`,
        fileName,
      );
      toast.success(`${code} downloaded (Excel)`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to download ${code}`);
    } finally {
      setDownloadingCode(null);
    }
  };

  const isIta2025Period = year > 2026 || (year === 2026 && month >= 4);
  const loadError = (formsError || auditError) as any;

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Statutory Forms, Returns & Labour Codes Compliance"
        description="Income-tax Act 2025 (Form 130 / Form 138), Legacy FY 2025-26 (Form 16 / 24Q), EPF ECR 2.0 & ESIC portal returns, and Four Labour Codes 50% Wage Rule audit."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="min-h-11 gap-1.5">
              <Link href="/hr/payroll/statutory-programs">
                <i className="ph ph-buildings text-sm" />
                <span>Statutory Programs</span>
              </Link>
            </Button>
            <Button asChild variant="soft" size="sm" className="min-h-11 gap-1.5">
              <Link href="/hr/payroll/tax/year-end">
                <i className="ph ph-scales text-sm" />
                <span>Year-End Tax True-Up</span>
              </Link>
            </Button>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-base"
              aria-label="Month"
            >
              {SHORT_MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="min-h-11 rounded-lg border border-input bg-background px-3 text-base"
              aria-label="Year"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isFormsFetching || isAuditFetching}
              onClick={() => {
                refetch();
                refetchAudit();
              }}
              className="min-h-11 gap-1.5"
            >
              <i
                className={`ph ph-arrows-clockwise text-base ${
                  isFormsFetching || isAuditFetching ? "animate-spin" : ""
                }`}
              />
              <span>{isFormsFetching || isAuditFetching ? "Refreshing..." : "Refresh"}</span>
            </Button>
          </div>
        }
      />

      {loadError && (
        <Alert variant="ghost-danger">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{loadError?.message || "Failed to load statutory compliance data."}</span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                refetch();
                refetchAudit();
              }}
            >
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* Statutory Period Triggering-Event Notice */}
      <Alert variant="ghost-info">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed">
          <i className="ph-duotone ph-scales text-lg text-sky-600 mt-0.5 shrink-0" />
          <div>
            <strong className="text-foreground">
              Active Regulatory Framework ({SHORT_MONTHS[month - 1]} {year}):
            </strong>{" "}
            {isIta2025Period ? (
              <>
                Payments on or after <strong>April 1, 2026 (Tax Year 2026-27+)</strong> follow the{" "}
                <strong>Income-tax Act, 2025</strong> — issue <strong>Form 130</strong> (replaces Form 16) and file{" "}
                <strong>Form 138</strong> (replaces Form 24Q) under Section 392. All four{" "}
                <strong>Labour Codes</strong> (50% Wage Rule &amp; 1-Year Fixed-Term Gratuity) are in force since{" "}
                <strong>Nov 21, 2025</strong>.
              </>
            ) : (
              <>
                Payments on or before <strong>March 31, 2026 (FY 2025-26)</strong> follow the legacy{" "}
                <strong>Income-tax Act, 1961</strong> (<strong>Form 16</strong> &amp; <strong>Form 24Q</strong>). Switch
                to April 2026+ for <strong>Form 130 / Form 138</strong> under the Income-tax Act, 2025.
              </>
            )}
          </div>
        </div>
      </Alert>

      {/* 3-Tab Interface */}
      <Tabs
        sidebarMenu={false}
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "forms" | "labour-codes" | "ecr-esic")}
        className="space-y-5"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max">
            <TabsTrigger value="forms" className="gap-1.5">
              <i className="ph ph-file-text text-sm" />
              <span>Statutory Forms &amp; Returns ({statutoryForms.length})</span>
            </TabsTrigger>
            <TabsTrigger value="labour-codes" className="gap-1.5">
              <i className="ph ph-shield-check text-sm" />
              <span>Four Labour Codes 50% Wage Audit</span>
              {auditSummary.nonCompliant50PercentCount > 0 && (
                <Badge variant="warning" className="ml-1 text-[10px]">
                  {auditSummary.nonCompliant50PercentCount} Add-Back
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="ecr-esic" className="gap-1.5">
              <ExcelIcon className="size-3.5" />
              <span>EPF ECR &amp; ESIC Filings</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Statutory Forms & Returns */}
        <TabsContent value="forms" className="space-y-5 mt-0">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">Statutory Forms</div>
                <div className="text-2xl font-bold text-foreground mt-1">{statutoryForms.length}</div>
                <div className="text-xs text-emerald-600 mt-1">ITA 2025 + Legacy + Labour Codes</div>
              </div>
              <div className="h-11 w-11 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center">
                <i className="ph ph-file-text text-xl" />
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">Payroll Runs</div>
                <div className="text-2xl font-bold text-foreground mt-1">{metrics.runsCount}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {metrics.payslipsCount} payslips generated
                </div>
              </div>
              <div className="h-11 w-11 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20 flex items-center justify-center">
                <i className="ph ph-calculator text-xl" />
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">50% Wage Compliance</div>
                <div className="text-2xl font-bold text-foreground mt-1">
                  {auditSummary.complianceScorePct}%
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {auditSummary.compliant50PercentCount}/{auditSummary.evaluatedEmployees} structures compliant
                </div>
              </div>
              <div className="h-11 w-11 rounded-xl bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 flex items-center justify-center">
                <i className="ph ph-shield-check text-xl" />
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted-foreground">Tax Declarations</div>
                <div className="text-2xl font-bold text-foreground mt-1">
                  {metrics.declarationsCount}
                </div>
                <div className="text-xs text-muted-foreground mt-1">Synced with Form 130 / 138</div>
              </div>
              <div className="h-11 w-11 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center">
                <i className="ph ph-seal-check text-xl" />
              </div>
            </div>
          </div>

          {/* Forms Catalog Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {isLoading ? (
              <div className="col-span-2 py-8 text-center text-muted-foreground text-sm">
                Loading statutory forms...
              </div>
            ) : statutoryForms.length === 0 ? (
              <div className="col-span-2 rounded-xl border border-border/80 bg-card p-6">
                <EmptyState
                  compact
                  illustration="contracts"
                  title="No statutory forms configured for this period"
                  description="Select a different payroll period or generate EPF ECR / ESIC files in the third tab."
                  className="my-0 border-0 rounded-none bg-transparent"
                />
              </div>
            ) : (
              statutoryForms.map((form: any) => (
                <div
                  key={form.code}
                  className="rounded-xl border border-border/80 bg-card p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge variant="soft">{form.code}</Badge>
                        {form.era === "ITA_2025" && <Badge variant="info">ITA 2025 (TY 2026-27+)</Badge>}
                        {form.era === "LABOUR_CODES_2025" && <Badge variant="purple">Labour Codes</Badge>}
                        {form.era === "ITA_1961" && <Badge variant="warning">Legacy FY 2025-26</Badge>}
                      </div>
                      <Badge variant="success">{form.frequency || "Monthly"} • Ready</Badge>
                    </div>
                    <h2 className="text-base font-bold text-foreground">{form.title}</h2>
                    <p className="text-xs text-muted-foreground">{form.act}</p>
                  </div>

                  <div className="pt-3 border-t border-border/70 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      Live {currencyCode} export for {SHORT_MONTHS[month - 1]} {year}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="success"
                      disabled={downloadingCode === form.code}
                      onClick={() => handleDownloadForm(form.code)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <ExcelIcon className="size-3.5" />
                      <span>{downloadingCode === form.code ? "Downloading..." : "Download Excel"}</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        {/* Tab 2: Four Labour Codes 50% Wage Audit */}
        <TabsContent value="labour-codes" className="space-y-5 mt-0">
          {/* Labour Codes Audit KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="text-xs text-muted-foreground">50% Wage Rule Compliance</div>
              <div className="text-2xl font-bold text-foreground mt-1">
                {auditSummary.complianceScorePct}%
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {auditSummary.nonCompliant50PercentCount} employee(s) require statutory add-back
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="text-xs text-muted-foreground">Monthly Statutory Add-Back</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">
                {formatCurrency(auditSummary.totalMonthlyWageAddBack)}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                PF Delta: {formatCurrency(auditSummary.totalMonthlyPfImpact)} • Gratuity Delta:{" "}
                {formatCurrency(auditSummary.totalMonthlyGratuityImpact)}/mo
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="text-xs text-muted-foreground">Fixed-Term (FTE) Staff</div>
              <div className="text-2xl font-bold text-foreground mt-1">
                {auditSummary.fixedTermCount}
              </div>
              <div className="text-xs text-emerald-600 mt-1">
                {auditSummary.fixedTermEligibleCount} eligible for 1-Year Pro-Rata Gratuity
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
              <div className="text-xs text-muted-foreground">Appointment Letters Pending</div>
              <div className="text-2xl font-bold text-rose-600 mt-1">
                {auditSummary.missingAppointmentLettersCount}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Mandatory under Four Labour Codes (2025)
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <search className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search employee or department"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search employee or department..."
                className="min-h-11 rounded-lg border border-input bg-background px-3 text-base w-60"
              />
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value as any)}
                className="min-h-11 rounded-lg border border-input bg-background px-3 text-base"
                aria-label="Filter Labour Codes Audit"
              >
                <option value="all">All Active Employees ({auditEmployees.length})</option>
                <option value="non_compliant">
                  Below 50% Wage Rule ({auditSummary.nonCompliant50PercentCount})
                </option>
                <option value="fixed_term">Fixed-Term FTE Only ({auditSummary.fixedTermCount})</option>
                <option value="missing_letter">
                  Missing Appointment Letter ({auditSummary.missingAppointmentLettersCount})
                </option>
              </select>
            </search>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={downloadingCode === "LABOUR_CODE_WAGE_AUDIT"}
              onClick={() => handleDownloadForm("LABOUR_CODE_WAGE_AUDIT")}
              className="gap-1.5"
            >
              <ExcelIcon className="size-4" />
              <span>Export Audit Register (.xlsx)</span>
            </Button>
          </div>

          {/* Audit Table */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Four Labour Codes wage audit register"
            className="overflow-x-auto border border-border/80 rounded-lg bg-card"
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/80">
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left"
                  >
                    Employee
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left"
                  >
                    Type
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right"
                  >
                    Monthly Gross
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right"
                  >
                    Basic + DA
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right"
                  >
                    50% Add-Back
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left"
                  >
                    50% Rule Status
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left"
                  >
                    Gratuity Rule
                  </th>
                  <th
                    scope="col"
                    className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left"
                  >
                    Appt. Letter
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {isAuditLoading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      Evaluating live employee wage structures against Code on Wages s.2(y)...
                    </td>
                  </tr>
                ) : filteredAuditEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      <EmptyState
                        compact
                        illustration="audit-logs"
                        title="No employees match the selected compliance filter."
                        description=""
                        className="my-0 border-0 rounded-none bg-transparent"
                      />
                    </td>
                  </tr>
                ) : (
                  filteredAuditEmployees.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-muted/40 transition-colors">
                      <td className="p-3">
                        <div className="font-medium text-foreground">{row.employeeName}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.employeeCode} • {row.departmentName}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge
                          variant={
                            String(row.employmentType).toLowerCase() === "fixed_term" ? "purple" : "soft"
                          }
                        >
                          {String(row.employmentType || "full_time").replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {formatCurrency(row.totalRemuneration)}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        <div>{formatCurrency(row.coreWages)}</div>
                        <div className="text-xs text-muted-foreground">{row.coreWageRatioPct}%</div>
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {row.statutoryWageAddBack > 0 ? (
                          <span className="font-semibold text-amber-600">
                            +{formatCurrency(row.statutoryWageAddBack)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="p-3">
                        {row.totalRemuneration <= 0 ? (
                          <Badge variant="soft">No Salary</Badge>
                        ) : row.isCompliant50PercentRule ? (
                          <Badge variant="success">Compliant</Badge>
                        ) : (
                          <Badge variant="warning">Add-Back Active</Badge>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        {row.gratuityStanding?.isEligible ? (
                          <div>
                            <Badge variant="success">Eligible</Badge>
                            <div className="text-muted-foreground mt-0.5">
                              Est. {formatCurrency(row.gratuityStanding.payableGratuityAmount)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">
                            {row.gratuityStanding?.minRequiredYears || 5}-yr threshold (
                            {row.gratuityStanding?.proRataYears || 0}y)
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {row.hasAppointmentLetter ? (
                          <Badge variant="success">Issued</Badge>
                        ) : (
                          <Badge variant="warning">Pending</Badge>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* Tab 3: Mounted Orphaned EPF ECR & ESIC Filings Workspace */}
        <TabsContent value="ecr-esic" className="mt-0">
          <StatutoryReturnsWorkspace runs={normalizedRuns} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
