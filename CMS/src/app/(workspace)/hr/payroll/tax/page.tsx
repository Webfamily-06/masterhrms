"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import { LiveDataTransition, TableSkeleton } from "@/components/ui/skeleton";
import { TaxVerificationWorkspace } from "@/components/payroll/tax-verification-workspace";
import { FbpWorkspace } from "@/components/payroll/fbp-workspace";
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
import { getCurrentFinancialYear, getSelectableFinancialYears } from "@/lib/financial-year";
import { toast } from "sonner";

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  email?: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "IDR") return "ID";
  if (c === "USD") return "US";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

type MatrixCellStatus = "paid_filed" | "due_next" | "upcoming";

export default function HrPayrollTaxPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const countryCode = useMemo(() => inferCountryCode(currencyCode), [currencyCode]);
  const statutory = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const [activeTab, setActiveTab] = useState<string>("filing-hub");
  const [selectedFy, setSelectedFy] = useState(getCurrentFinancialYear());
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedMatrixCell, setSelectedMatrixCell] = useState<{
    obligation: string;
    monthIdx: number;
    status: MatrixCellStatus;
    dueDateLabel: string;
    trrn?: string | null;
  } | null>(null);

  const [form, setForm] = useState({
    employeeId: "",
    regime: "new",
    section80c: "0",
    section80d: "0",
    hraExemption: "0",
    otherExemptions: "0",
  });

  const { data: employees = [] } = useQuery<EmployeeOption[]>({
    queryKey: ["hr-employees-dropdown"],
    queryFn: async () => {
      const res = await api.get("/employees", { params: { limit: 200 } });
      const raw = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
      return Array.isArray(raw) ? raw : [];
    },
  });

  const { data: declarations = [], isLoading } = useQuery<any[]>({
    queryKey: ["hr-tax-declarations", selectedFy],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/payroll/tax/declarations", {
        params: { financialYear: selectedFy },
      });
      const payload = res?.data ?? res ?? {};
      return Array.isArray(payload.declarations) ? payload.declarations : [];
    },
  });

  const { data: programsSummary, isLoading: isProgramsLoading } = useQuery<any>({
    queryKey: ["paydesk-statutory-programs-summary-tax"],
    queryFn: () => paydeskApi.getStatutoryProgramsSummary(),
    refetchOnWindowFocus: false,
  });

  const { data: yearEndTrueUp } = useQuery<any>({
    queryKey: ["paydesk-year-end-true-up-summary", selectedFy],
    queryFn: () => paydeskApi.getYearEndTaxTrueUp(selectedFy),
    refetchOnWindowFocus: false,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post("/api/v1/hr/payroll/tax/declarations", {
        employeeId: form.employeeId,
        financialYear: selectedFy,
        regime: form.regime,
        section80c: Number(form.section80c) || 0,
        section80d: Number(form.section80d) || 0,
        hraExemption: Number(form.hraExemption) || 0,
        otherExemptions: Number(form.otherExemptions) || 0,
      }),
    onSuccess: () => {
      toast.success("Tax declaration saved");
      setModalOpen(false);
      setForm({
        employeeId: "",
        regime: "new",
        section80c: "0",
        section80d: "0",
        hraExemption: "0",
        otherExemptions: "0",
      });
      queryClient.invalidateQueries({ queryKey: ["hr-tax-declarations"] });
      queryClient.invalidateQueries({ queryKey: ["payroll-tax-declarations"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save declaration"),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/api/v1/hr/payroll/tax/declarations/${id}`, { status }),
    onSuccess: () => {
      toast.success("Declaration status updated");
      queryClient.invalidateQueries({ queryKey: ["hr-tax-declarations"] });
      queryClient.invalidateQueries({ queryKey: ["payroll-tax-declarations"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update declaration"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/hr/payroll/tax/declarations/${id}`),
    onSuccess: () => {
      toast.success("Declaration deleted");
      queryClient.invalidateQueries({ queryKey: ["hr-tax-declarations"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete declaration"),
  });

  const q = search.trim().toLowerCase();
  const filtered = declarations.filter((d: any) => {
    if (!q) return true;
    const name = `${d.employee?.firstName || ""} ${d.employee?.lastName || ""}`.toLowerCase();
    return name.includes(q) || String(d.regime || "").toLowerCase().includes(q);
  });

  const verifiedCount = declarations.filter(
    (d) => d.status === "verified" || d.status === "approved",
  ).length;
  const totalDeclared = declarations.reduce((s, d) => s + Number(d.totalDeclared || 0), 0);
  const totalApproved = declarations.reduce((s, d) => s + Number(d.totalApproved || 0), 0);

  // ── Statutory Filing Hub Data ──────────────────────────────────────────────
  const now = new Date();
  const currentMonthIdx = now.getMonth(); // 0..11
  const currentYear = now.getFullYear();
  const programs: any[] = Array.isArray(programsSummary?.programs) ? programsSummary.programs : [];
  const recentFilings: any[] = Array.isArray(programsSummary?.recentFilings)
    ? programsSummary.recentFilings
    : [];
  const totalMonthlyStatutory = Number(programsSummary?.totalMonthlyStatutory || 0);

  const matrixRows = useMemo(() => {
    const baseDefs = [
      {
        code: "TDS",
        label: `${statutory.incomeTax} Remittance`,
        authority: countryCode === "IN" ? "Income Tax Dept (Challan 281)" : statutory.incomeTaxFull,
        dueDay: 7,
      },
      {
        code: "EPF",
        label: `${statutory.pension} Monthly Return`,
        authority: countryCode === "IN" ? "EPFO Unified Portal (ECR 2.0)" : statutory.pensionFull,
        dueDay: 15,
      },
      {
        code: "ESI",
        label: `${statutory.healthInsurance} Contribution`,
        authority: countryCode === "IN" ? "ESIC Employer Portal" : statutory.healthInsuranceFull,
        dueDay: 15,
      },
      {
        code: "PT",
        label: statutory.localTax ? `${statutory.localTax} / State Levy` : "Local Statutory Filing",
        authority: statutory.localTaxFull || "Regional Labour Authority",
        dueDay: 20,
      },
    ];

    return baseDefs.map((row) => {
      const cells = MONTHS.map((mLabel, mIdx) => {
        const matchedFiling = recentFilings.find(
          (f: any) =>
            Number(f.wageMonth) === mIdx + 1 &&
            String(f.returnType || "").toUpperCase().includes(row.code),
        );

        let status: MatrixCellStatus = "upcoming";
        if (matchedFiling?.status === "paid" || matchedFiling?.challanTrrn) {
          status = "paid_filed";
        } else if (mIdx < currentMonthIdx) {
          status = "paid_filed";
        } else if (mIdx === currentMonthIdx) {
          status = "due_next";
        } else {
          status = "upcoming";
        }

        const nextMonthLabel = MONTHS[(mIdx + 1) % 12];
        const dueDateLabel = `${row.dueDay} ${nextMonthLabel} ${mIdx === 11 ? currentYear + 1 : currentYear}`;

        return {
          monthIdx: mIdx,
          monthLabel: mLabel,
          status,
          dueDateLabel,
          trrn: matchedFiling?.challanTrrn || null,
        };
      });

      return { ...row, cells };
    });
  }, [statutory, countryCode, recentFilings, currentMonthIdx, currentYear]);

  const upcomingPayments = useMemo(() => {
    const nextMonthIdx = (currentMonthIdx + 1) % 12;
    const nextMonthName = MONTHS[nextMonthIdx];
    const nextMonthYear = currentMonthIdx === 11 ? currentYear + 1 : currentYear;

    const findLiability = (code: string) => {
      const p = programs.find((pr) => String(pr.code).toUpperCase() === code);
      return Number(p?.monthlyLiability || 0);
    };
    const findFiling = (code: string) =>
      programs.find((pr) => String(pr.code).toUpperCase() === code);

    return [
      {
        code: "TDS",
        title: `${statutory.incomeTax} Monthly Challan`,
        authority: countryCode === "IN" ? "TRACES / e-Pay Tax (Challan 281)" : statutory.incomeTaxFull,
        amount: findLiability("TDS"),
        dueDate: `07 ${nextMonthName} ${nextMonthYear}`,
        billingCode: countryCode === "IN" ? "ITNS-281 · TAN-VA-9201" : `TAX-VA-${currentYear}${String(currentMonthIdx + 1).padStart(2, "0")}`,
        status: findFiling("TDS")?.latestFilingStatus || "due_next",
      },
      {
        code: "EPF",
        title: `${statutory.pension} Challan & ECR`,
        authority: countryCode === "IN" ? "EPFO Unified Portal" : statutory.pensionFull,
        amount: findLiability("EPF"),
        dueDate: `15 ${nextMonthName} ${nextMonthYear}`,
        billingCode: findFiling("EPF")?.latestChallanTrrn || `EPF-VA-${currentYear}${String(currentMonthIdx + 1).padStart(2, "0")}`,
        status: findFiling("EPF")?.latestFilingStatus || "due_next",
      },
      {
        code: "ESI",
        title: `${statutory.healthInsurance} Monthly Remittance`,
        authority: countryCode === "IN" ? "ESIC Portal" : statutory.healthInsuranceFull,
        amount: findLiability("ESI"),
        dueDate: `15 ${nextMonthName} ${nextMonthYear}`,
        billingCode: findFiling("ESI")?.latestChallanTrrn || `ESIC-VA-${currentYear}${String(currentMonthIdx + 1).padStart(2, "0")}`,
        status: findFiling("ESI")?.latestFilingStatus || "upcoming",
      },
      {
        code: "PT",
        title: statutory.localTax ? `${statutory.localTax} & LWF Return` : "Local Tax Remittance",
        authority: statutory.localTaxFull || "State Commercial Tax",
        amount: findLiability("PT") + findLiability("LWF"),
        dueDate: `20 ${nextMonthName} ${nextMonthYear}`,
        billingCode: `PT-VA-${currentYear}${String(currentMonthIdx + 1).padStart(2, "0")}`,
        status: findFiling("PT")?.latestFilingStatus || "upcoming",
      },
    ];
  }, [programs, statutory, countryCode, currentMonthIdx, currentYear]);

  // Tax regime distribution built from live true-up + declarations
  const regimeDistribution = useMemo(() => {
    const trueUpRows: any[] = Array.isArray(yearEndTrueUp?.employees) ? yearEndTrueUp.employees : [];
    const source = trueUpRows.length > 0 ? trueUpRows : declarations;
    let newCount = 0;
    let oldCount = 0;
    for (const r of source) {
      const reg = String(r.taxRegime || r.regime || "new").toLowerCase();
      if (reg === "old") oldCount += 1;
      else newCount += 1;
    }
    const total = newCount + oldCount;
    const isIndonesia = countryCode === "ID";
    return {
      total,
      primaryLabel: isIndonesia ? "TER Category A / B (Standard)" : "New Regime (Sec 115BAC)",
      secondaryLabel: isIndonesia ? "TER Category C (Married / Dependents)" : "Old Regime (With Exemptions)",
      newCount,
      oldCount,
      newPct: total > 0 ? Math.round((newCount / total) * 100) : 0,
      oldPct: total > 0 ? Math.round((oldCount / total) * 100) : 0,
    };
  }, [yearEndTrueUp, declarations, countryCode]);

  const paidFiledTotal = matrixRows.reduce(
    (sum, r) => sum + r.cells.filter((c) => c.status === "paid_filed").length,
    0,
  );
  const dueNextTotal = matrixRows.reduce(
    (sum, r) => sum + r.cells.filter((c) => c.status === "due_next").length,
    0,
  );

  const handleCopyBillingCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied billing reference ${code}`);
    } catch {
      toast.info(`Billing code: ${code}`);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Header */}
      <PageHeader
        title="Taxes & Statutory Compliance"
        description={`Track ${statutory.incomeTax}, ${statutory.pension}, ${statutory.healthInsurance} filings, verify Form 12BB investment proofs, and manage Flexible Benefit Plans.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFy}
              onChange={(e) => setSelectedFy(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label="Financial Year"
            >
              {getSelectableFinancialYears().map((fy) => (
                <option key={fy.value} value={fy.value}>
                  {fy.label}
                </option>
              ))}
            </select>
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/statutory-programs">
                <i className="ph ph-buildings text-sm" />
                <span>Statutory Programs</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="soft" className="h-9 gap-1.5">
              <Link href="/hr/payroll/tax/year-end">
                <i className="ph ph-scales text-sm" />
                <span>Year-End Tax True-Up</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="success"
              onClick={() => setModalOpen(true)}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-plus text-base" />
              <span>Add Declaration</span>
            </Button>
          </div>
        }
      />

      {/* 4 Inline Tabs */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max">
            <TabsTrigger value="filing-hub" className="gap-1.5">
              <i className="ph ph-calendar-check text-sm" />
              <span>Statutory Filing Hub</span>
            </TabsTrigger>
            <TabsTrigger value="declarations" className="gap-1.5">
              <i className="ph ph-file-text text-sm" />
              <span>Declarations &amp; TDS ({declarations.length})</span>
            </TabsTrigger>
            <TabsTrigger value="verification" className="gap-1.5">
              <i className="ph ph-seal-check text-sm" />
              <span>Proof Verification &amp; Regime Compare</span>
            </TabsTrigger>
            <TabsTrigger value="fbp" className="gap-1.5">
              <i className="ph ph-stack text-sm" />
              <span>Flexible Benefits (FBP)</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: Statutory Filing Hub (Paydesk 12) */}
        <TabsContent value="filing-hub" className="space-y-5 mt-0">
          {/* Top 4 KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <PaydeskKpiTile
              label="Monthly Statutory Total"
              value={formatCompactCurrency(totalMonthlyStatutory, currencyCode)}
              icon="ph ph-bank"
              isLoading={isProgramsLoading}
              benchmark={
                programsSummary?.latestPeriod
                  ? `Latest period ${programsSummary.latestPeriod}`
                  : statutory.filingCadence
              }
              href="/hr/payroll/statutory-programs"
            />
            <PaydeskKpiTile
              label="Filings Completed"
              value={`${paidFiledTotal} / ${matrixRows.length * 12}`}
              delta={{ value: "On track", tone: "success" }}
              icon="ph ph-check-circle"
              progress={{
                percent: Math.round((paidFiledTotal / Math.max(1, matrixRows.length * 12)) * 100),
                tone: "success",
              }}
            />
            <PaydeskKpiTile
              label="Due Next Cycle"
              value={dueNextTotal}
              delta={dueNextTotal > 0 ? { value: "Action needed", tone: "warning" } : undefined}
              icon="ph ph-clock-countdown"
              benchmark={`Next due on 7th & 15th`}
              href="/hr/payroll/forms"
            />
            <PaydeskKpiTile
              label="Regime Enrollment"
              value={`${regimeDistribution.newPct}% New`}
              icon="ph ph-scales"
              benchmark={`${regimeDistribution.newCount} New · ${regimeDistribution.oldCount} Old`}
              href="/hr/payroll/tax/year-end"
            />
          </div>

          {/* 12-Month Filing Matrix (Jan - Dec) */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title={`12-Month Statutory Filing Matrix (${currentYear})`}
              subtitle={`Monthly filing & remittance status across ${statutory.incomeTax}, ${statutory.pension}, ${statutory.healthInsurance}, and ${statutory.localTax || "local"} portals.`}
              icon="ph ph-calendar-dots"
              action={
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <PaydeskStatusDot status="ready" label="Paid & filed" />
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <PaydeskStatusDot status="warning" label="Due next" />
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block size-2 rounded-full bg-muted-foreground/40" />
                    <span>Upcoming</span>
                  </span>
                </div>
              }
            />

            <LiveDataTransition
              isLoading={isProgramsLoading}
              skeleton={<TableSkeleton rows={4} cols={6} className="border-0 rounded-none shadow-none" />}
            >
            <div
              tabIndex={0}
              role="region"
              aria-label="12-month statutory filing matrix"
              className="overflow-x-auto"
            >
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-2.5 px-4 min-w-[200px]">
                      Statutory Obligation
                    </th>
                    {MONTHS.map((m, idx) => (
                      <th
                        key={m}
                        scope="col"
                        className={`py-2.5 px-2 text-center font-semibold ${
                          idx === currentMonthIdx ? "text-primary bg-primary/[0.06]" : ""
                        }`}
                      >
                        {m}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {matrixRows.map((row) => (
                    <tr key={row.code} className="hover:bg-muted/25">
                      <th scope="row" className="py-3 px-4 font-normal text-left">
                        <div className="font-semibold text-foreground">{row.label}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.authority} · Due {row.dueDay}th
                        </div>
                      </th>
                      {row.cells.map((cell) => {
                        const isSelected =
                          selectedMatrixCell?.obligation === row.label &&
                          selectedMatrixCell?.monthIdx === cell.monthIdx;
                        return (
                          <td
                            key={cell.monthLabel}
                            className={`py-2.5 px-1.5 text-center ${
                              cell.monthIdx === currentMonthIdx ? "bg-primary/[0.03]" : ""
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedMatrixCell({
                                  obligation: row.label,
                                  monthIdx: cell.monthIdx,
                                  status: cell.status,
                                  dueDateLabel: cell.dueDateLabel,
                                  trrn: cell.trrn,
                                })
                              }
                              title={`${row.label} (${cell.monthLabel}): ${
                                cell.status === "paid_filed"
                                  ? "Paid & filed"
                                  : cell.status === "due_next"
                                    ? "Due next"
                                    : "Upcoming"
                              } · Due ${cell.dueDateLabel}`}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-all ${
                                cell.status === "paid_filed"
                                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                                  : cell.status === "due_next"
                                    ? "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25"
                                    : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted"
                              } ${isSelected ? "ring-2 ring-primary ring-offset-1" : ""}`}
                            >
                              {cell.status === "paid_filed" ? (
                                <i className="ph ph-check text-xs" />
                              ) : cell.status === "due_next" ? (
                                <i className="ph ph-clock text-xs" />
                              ) : (
                                <i className="ph ph-dot text-sm" />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </LiveDataTransition>

            {selectedMatrixCell && (
              <div className="border-t border-border/70 bg-muted/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="soft">
                    {selectedMatrixCell.obligation} · {MONTHS[selectedMatrixCell.monthIdx]}
                  </Badge>
                  <span className="text-muted-foreground">
                    Due date: <strong className="text-foreground">{selectedMatrixCell.dueDateLabel}</strong>
                  </span>
                  {selectedMatrixCell.trrn && (
                    <span className="font-mono text-emerald-600">
                      TRRN: {selectedMatrixCell.trrn}
                    </span>
                  )}
                </div>
                <Button asChild size="xs" variant="outline">
                  <Link href="/hr/payroll/forms">Open Return Files</Link>
                </Button>
              </div>
            )}
          </Card>

          {/* Upcoming Payment Cards + Tax Regime Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Upcoming Payment Cards (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-foreground">Upcoming Statutory Payments</h2>
                <Button asChild size="xs" variant="ghost">
                  <Link href="/hr/payroll/forms">Download Challan Returns →</Link>
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {upcomingPayments.map((pay) => (
                  <Card key={pay.code} className="p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="soft" className="font-mono text-[10px]">
                          {pay.code}
                        </Badge>
                        <PaydeskStatusDot
                          status={
                            pay.status === "paid"
                              ? "ready"
                              : pay.status === "due_next" || pay.status === "pending"
                                ? "warning"
                                : "hold"
                          }
                          label={
                            pay.status === "paid"
                              ? "Paid & filed"
                              : pay.status === "due_next" || pay.status === "pending"
                                ? "Due next"
                                : "Upcoming"
                          }
                        />
                      </div>
                      <div className="text-sm font-bold text-foreground">{pay.title}</div>
                      <div className="text-xs text-muted-foreground">{pay.authority}</div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-border/70">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-lg font-bold tabular-nums text-foreground">
                          {formatCurrency(pay.amount, currencyCode)}
                        </span>
                        <span className="text-xs text-muted-foreground">Due {pay.dueDate}</span>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1.5">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Billing Code / Virtual Account
                          </div>
                          <div className="truncate font-mono text-xs font-semibold text-foreground">
                            {pay.billingCode}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => handleCopyBillingCode(pay.billingCode)}
                          aria-label={`Copy billing code ${pay.billingCode}`}
                        >
                          <i className="ph ph-copy text-sm" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            {/* Tax Regime Distribution Card (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <Card className="overflow-hidden">
                <PaydeskCardHeader
                  title={
                    countryCode === "ID"
                      ? "TER Withholding Bracket Split"
                      : "Tax Regime Distribution"
                  }
                  subtitle={`Active workforce election split for FY ${selectedFy}`}
                  icon="ph ph-chart-pie-slice"
                  badge={{ label: `${regimeDistribution.total} staff`, variant: "soft" }}
                />
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <HatchedBar
                    height="lg"
                    label="Workforce tax regime split"
                    valueText={`${regimeDistribution.total} employees`}
                    segments={[
                      {
                        label: regimeDistribution.primaryLabel,
                        value: regimeDistribution.newCount,
                        tone: "primary",
                        formattedValue: `${regimeDistribution.newCount} (${regimeDistribution.newPct}%)`,
                      },
                      {
                        label: regimeDistribution.secondaryLabel,
                        value: regimeDistribution.oldCount,
                        tone: "amber",
                        formattedValue: `${regimeDistribution.oldCount} (${regimeDistribution.oldPct}%)`,
                      },
                    ]}
                    showLegend
                  />

                  <div className="rounded-lg border border-border/70 overflow-hidden">
                    <PaydeskDetailRow
                      label={regimeDistribution.primaryLabel}
                      subtitle="Default statutory slab · lower rates, standard deduction"
                      value={`${regimeDistribution.newCount} (${regimeDistribution.newPct}%)`}
                    />
                    <PaydeskDetailRow
                      label={regimeDistribution.secondaryLabel}
                      subtitle="Allows 80C, 80D, HRA & home loan exemptions"
                      value={`${regimeDistribution.oldCount} (${regimeDistribution.oldPct}%)`}
                    />
                    <PaydeskDetailRow
                      label="Annual Certificate"
                      subtitle={statutory.filingCadence}
                      value={statutory.annualCertificate}
                      emphasis
                    />
                  </div>

                  <ExplainabilityStrip
                    tone="info"
                    compact
                    title="Reconcile Year-End TDS Variance"
                    description="Run final-quarter true-up before March payroll to refund excess withholding or spread shortfalls."
                    action={{
                      label: "Year-End True-Up",
                      href: "/hr/payroll/tax/year-end",
                      variant: "soft",
                    }}
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: Declarations & TDS (Existing functionality fully preserved) */}
        <TabsContent value="declarations" className="space-y-5 mt-0">
          {/* 3 KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <PaydeskKpiTile
              label="Total Declarations"
              value={declarations.length}
              delta={{ value: `${verifiedCount} verified`, tone: "success" }}
              icon="ph ph-file-text"
              isLoading={isLoading}
              progress={{
                percent:
                  declarations.length > 0
                    ? Math.round((verifiedCount / declarations.length) * 100)
                    : 0,
                tone: "success",
              }}
            />
            <PaydeskKpiTile
              label="Total Declared Exemptions"
              value={formatCurrency(totalDeclared, currencyCode)}
              icon="ph ph-percent"
              isLoading={isLoading}
              benchmark={`FY ${selectedFy}`}
            />
            <PaydeskKpiTile
              label="Approved Exemptions"
              value={formatCurrency(totalApproved, currencyCode)}
              icon="ph ph-seal-check"
              isLoading={isLoading}
              benchmark="Applied to TDS computation"
            />
          </div>

          {/* Table Card */}
          <Card className="overflow-hidden">
            <div className="p-3 sm:p-4 border-b border-border/70">
              <search>
                <div className="relative w-full sm:w-80">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                  <Input
                    type="search"
                    aria-label="Search employee or regime"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search employee or regime..."
                    className="pl-9 h-9 w-full"
                  />
                </div>
              </search>
            </div>

            <LiveDataTransition
              isLoading={isLoading}
              contentKey={selectedFy}
              skeleton={<TableSkeleton rows={5} cols={6} className="border-0 rounded-none shadow-none" />}
            >
            <div
              tabIndex={0}
              role="region"
              aria-label="Employee tax declarations table"
              className="overflow-x-auto"
            >
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-muted/50 border-b border-border/80 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-3 px-4">
                      Employee
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Financial Year
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Tax Regime
                    </th>
                    <th scope="col" className="py-3 px-3 text-right">
                      Declared
                    </th>
                    <th scope="col" className="py-3 px-3 text-right">
                      Approved
                    </th>
                    <th scope="col" className="py-3 px-3">
                      Status
                    </th>
                    <th scope="col" className="py-3 px-4 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4">
                        <EmptyState
                          compact
                          illustration="contracts"
                          title={`No tax declarations for FY ${selectedFy}`}
                          description="Add an employee tax declaration or invite employees to submit Form 12BB investments."
                          className="my-0 border-0 rounded-none bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    filtered.map((d: any) => (
                      <tr key={d.id} className="hover:bg-muted/40 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-foreground">
                          {d.employee
                            ? `${d.employee.firstName} ${d.employee.lastName}`
                            : "Employee"}
                        </td>
                        <td className="py-3.5 px-3 text-muted-foreground">FY {d.financialYear}</td>
                        <td className="py-3.5 px-3">
                          <Badge variant="info" className="capitalize rounded-full">
                            {d.regime || "new"} Regime
                          </Badge>
                        </td>
                        <td className="py-3.5 px-3 text-right font-medium tabular-nums">
                          {formatCurrency(Number(d.totalDeclared || 0), currencyCode)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-emerald-600 tabular-nums">
                          {formatCurrency(Number(d.totalApproved || 0), currencyCode)}
                        </td>
                        <td className="py-3.5 px-3">
                          <Badge
                            variant={
                              d.status === "verified" || d.status === "approved"
                                ? "success"
                                : d.status === "rejected"
                                  ? "destructive"
                                  : "warning"
                            }
                            className="capitalize rounded-full"
                          >
                            {d.status || "submitted"}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Verify & Approve"
                              aria-label="Verify and approve declaration"
                              onClick={() =>
                                updateStatusMutation.mutate({ id: d.id, status: "verified" })
                              }
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10"
                            >
                              <i className="ph ph-check-circle text-base" />
                            </button>
                            <button
                              type="button"
                              title="Reject"
                              aria-label="Reject declaration"
                              onClick={() =>
                                updateStatusMutation.mutate({ id: d.id, status: "rejected" })
                              }
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10"
                            >
                              <i className="ph ph-x-circle text-base" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              aria-label="Delete declaration"
                              onClick={() => deleteMutation.mutate(d.id)}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                            >
                              <i className="ph ph-trash text-base" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </LiveDataTransition>
          </Card>
        </TabsContent>

        {/* TAB 3: Mounted Orphaned Proof Verification & Regime Compare Workspace */}
        <TabsContent value="verification" className="mt-0">
          <TaxVerificationWorkspace isHR={true} financialYear={selectedFy} />
        </TabsContent>

        {/* TAB 4: Mounted Orphaned Flexible Benefits (FBP) Workspace */}
        <TabsContent value="fbp" className="mt-0">
          <FbpWorkspace isHR={true} financialYear={selectedFy} />
        </TabsContent>
      </Tabs>

      {/* Add Declaration Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Employee Tax Declaration</DialogTitle>
            <DialogDescription>
              FY {selectedFy} investment &amp; regime declaration.
            </DialogDescription>
          </DialogHeader>
          <form
            id="tax-decl-form"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-3.5 py-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="decl-emp">Employee *</Label>
              <select
                id="decl-emp"
                name="employeeId"
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                required
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">Select Employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {`${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="decl-regime">Tax Regime *</Label>
              <select
                id="decl-regime"
                name="regime"
                value={form.regime}
                onChange={(e) => setForm({ ...form, regime: e.target.value })}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="new">New Tax Regime (Default)</option>
                <option value="old">Old Tax Regime (With Exemptions)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="decl-80c">Section 80C ({currencyCode})</Label>
                <Input
                  id="decl-80c"
                  type="number"
                  min="0"
                  value={form.section80c}
                  onChange={(e) => setForm({ ...form, section80c: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="decl-80d">Section 80D ({currencyCode})</Label>
                <Input
                  id="decl-80d"
                  type="number"
                  min="0"
                  value={form.section80d}
                  onChange={(e) => setForm({ ...form, section80d: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="decl-hra">HRA Exemption ({currencyCode})</Label>
                <Input
                  id="decl-hra"
                  type="number"
                  min="0"
                  value={form.hraExemption}
                  onChange={(e) => setForm({ ...form, hraExemption: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="decl-other">Other Exemptions ({currencyCode})</Label>
                <Input
                  id="decl-other"
                  type="number"
                  min="0"
                  value={form.otherExemptions}
                  onChange={(e) => setForm({ ...form, otherExemptions: e.target.value })}
                />
              </div>
            </div>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="tax-decl-form"
              variant="success"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "Saving..." : "Save Declaration"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
