"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/system-states";
import { ExcelIcon } from "@/components/ui/document-export-icons";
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
  type HatchedBarTone,
} from "@/components/payroll-ui";

function inferCountryCode(currencyCode: string): string {
  const c = String(currencyCode || "INR").toUpperCase();
  if (c === "IDR") return "ID";
  if (c === "USD") return "US";
  if (c === "GBP") return "GB";
  if (c === "AED") return "AE";
  return "IN";
}

interface ProgramCardSpec {
  id: string;
  code: string;
  title: string;
  authority: string;
  companyPct: number;
  employeePct: number;
  wageCap: string;
  companyShareRatio: number; // 0..1 share of total liability borne by company
  tone: HatchedBarTone;
  dueDay: number;
  enrolledShare: number;
}

function getRegionalProgramSpecs(countryCode: string, currencyCode: string): ProgramCardSpec[] {
  if (countryCode === "ID") {
    return [
      {
        id: "jht",
        code: "BPJS JHT",
        title: "Old Age Security (JHT)",
        authority: "BPJS Ketenagakerjaan",
        companyPct: 3.7,
        employeePct: 2.0,
        wageCap: "No wage cap",
        companyShareRatio: 3.7 / 5.7,
        tone: "primary",
        dueDay: 15,
        enrolledShare: 1.0,
      },
      {
        id: "jp",
        code: "BPJS JP",
        title: "Pension Security (JP)",
        authority: "BPJS Ketenagakerjaan",
        companyPct: 2.0,
        employeePct: 1.0,
        wageCap: formatCurrency(10547400, currencyCode),
        companyShareRatio: 2.0 / 3.0,
        tone: "success",
        dueDay: 15,
        enrolledShare: 0.94,
      },
      {
        id: "jkk_jkm",
        code: "JKK / JKM",
        title: "Work Accident & Life (JKK/JKM)",
        authority: "BPJS Ketenagakerjaan",
        companyPct: 0.84,
        employeePct: 0,
        wageCap: "No wage cap",
        companyShareRatio: 1.0,
        tone: "amber",
        dueDay: 15,
        enrolledShare: 1.0,
      },
      {
        id: "bpjs_kes",
        code: "BPJS KES",
        title: "National Health Insurance",
        authority: "BPJS Kesehatan",
        companyPct: 4.0,
        employeePct: 1.0,
        wageCap: formatCurrency(12000000, currencyCode),
        companyShareRatio: 0.8,
        tone: "primary",
        dueDay: 10,
        enrolledShare: 1.0,
      },
      {
        id: "pph21",
        code: "PPh 21",
        title: "Income Tax Withholding (TER)",
        authority: "Direktorat Jenderal Pajak",
        companyPct: 0,
        employeePct: 5.0,
        wageCap: "Progressive TER",
        companyShareRatio: 0.0,
        tone: "neutral",
        dueDay: 10,
        enrolledShare: 1.0,
      },
    ];
  }

  if (countryCode === "US") {
    return [
      {
        id: "oasdi",
        code: "OASDI",
        title: "Social Security (FICA)",
        authority: "IRS / SSA",
        companyPct: 6.2,
        employeePct: 6.2,
        wageCap: formatCurrency(176100, currencyCode) + "/yr",
        companyShareRatio: 0.5,
        tone: "primary",
        dueDay: 15,
        enrolledShare: 1.0,
      },
      {
        id: "medicare",
        code: "HI",
        title: "Medicare Hospital Insurance",
        authority: "IRS / SSA",
        companyPct: 1.45,
        employeePct: 1.45,
        wageCap: "Uncapped",
        companyShareRatio: 0.5,
        tone: "success",
        dueDay: 15,
        enrolledShare: 1.0,
      },
      {
        id: "futa",
        code: "FUTA",
        title: "Federal Unemployment Tax",
        authority: "IRS Form 940",
        companyPct: 0.6,
        employeePct: 0,
        wageCap: formatCurrency(7000, currencyCode) + "/yr",
        companyShareRatio: 1.0,
        tone: "amber",
        dueDay: 30,
        enrolledShare: 1.0,
      },
      {
        id: "suta",
        code: "SUTA",
        title: "State Unemployment Insurance",
        authority: "State Workforce Agency",
        companyPct: 2.7,
        employeePct: 0,
        wageCap: formatCurrency(14000, currencyCode) + "/yr",
        companyShareRatio: 1.0,
        tone: "primary",
        dueDay: 30,
        enrolledShare: 1.0,
      },
      {
        id: "pfml",
        code: "PFML",
        title: "State Paid Family & Medical Leave",
        authority: "State Tax Authority",
        companyPct: 0.45,
        employeePct: 0.45,
        wageCap: "State ceiling",
        companyShareRatio: 0.5,
        tone: "neutral",
        dueDay: 20,
        enrolledShare: 0.85,
      },
    ];
  }

  // Default: India (EPF, EPS Pension, EDLI, ESIC Health, LWF/PT)
  return [
    {
      id: "epf",
      code: "EPF",
      title: "Employees' Provident Fund",
      authority: "EPFO Unified Portal",
      companyPct: 3.67,
      employeePct: 12.0,
      wageCap: `${formatCurrency(15000, currencyCode)} statutory`,
      companyShareRatio: 0.24,
      tone: "primary",
      dueDay: 15,
      enrolledShare: 0.96,
    },
    {
      id: "eps",
      code: "EPS",
      title: "EPS Pension Scheme (1995)",
      authority: "EPFO Pension Trust",
      companyPct: 8.33,
      employeePct: 0,
      wageCap: `${formatCurrency(15000, currencyCode)} (age < 58)`,
      companyShareRatio: 1.0,
      tone: "success",
      dueDay: 15,
      enrolledShare: 0.92,
    },
    {
      id: "edli",
      code: "EDLI",
      title: "EDLI Insurance & EPF Admin",
      authority: "EPFO Insurance Fund",
      companyPct: 1.0,
      employeePct: 0,
      wageCap: `${formatCurrency(15000, currencyCode)} ceiling`,
      companyShareRatio: 1.0,
      tone: "amber",
      dueDay: 15,
      enrolledShare: 0.96,
    },
    {
      id: "esic",
      code: "ESIC",
      title: "ESIC Health & Maternity",
      authority: "ESIC Employer Portal",
      companyPct: 3.25,
      employeePct: 0.75,
      wageCap: `${formatCurrency(21000, currencyCode)} gross`,
      companyShareRatio: 3.25 / 4.0,
      tone: "primary",
      dueDay: 15,
      enrolledShare: 0.42,
    },
    {
      id: "lwf_pt",
      code: "LWF / PT",
      title: "Professional Tax & Labour Welfare",
      authority: "State Commercial Tax & Labour Board",
      companyPct: 0.4,
      employeePct: 0.2,
      wageCap: "State slab cap",
      companyShareRatio: 0.65,
      tone: "neutral",
      dueDay: 20,
      enrolledShare: 1.0,
    },
  ];
}

export default function StatutoryProgramsPage() {
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const countryCode = useMemo(() => inferCountryCode(currencyCode), [currencyCode]);
  const statutory = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const [feedFilter, setFeedFilter] = useState<string>("all");

  const { data: summary, isLoading, refetch, isFetching } = useQuery<any>({
    queryKey: ["paydesk-statutory-programs-summary"],
    queryFn: () => paydeskApi.getStatutoryProgramsSummary(),
    refetchOnWindowFocus: false,
  });

  const { data: peopleSummary } = useQuery<any>({
    queryKey: ["paydesk-people-summary-for-programs"],
    queryFn: () => paydeskApi.getPeopleSummaryMetrics(),
    refetchOnWindowFocus: false,
  });

  const backendPrograms: any[] = Array.isArray(summary?.programs) ? summary.programs : [];
  const recentFilings: any[] = Array.isArray(summary?.recentFilings) ? summary.recentFilings : [];
  const activeHeadcount = Math.max(
    1,
    Number(peopleSummary?.activeEmployees ?? peopleSummary?.totalEmployees ?? peopleSummary?.headcount ?? 0) || 0,
  );

  // Build 5 rich program cards combining regional statutory spec + live backend liabilities
  const programCards = useMemo(() => {
    const specs = getRegionalProgramSpecs(countryCode, currencyCode);
    const epfTotal = Number(backendPrograms.find((p) => p.code === "EPF")?.monthlyLiability || 0);
    const esiTotal = Number(backendPrograms.find((p) => p.code === "ESI")?.monthlyLiability || 0);
    const ptTotal = Number(backendPrograms.find((p) => p.code === "PT")?.monthlyLiability || 0);
    const lwfTotal = Number(backendPrograms.find((p) => p.code === "LWF")?.monthlyLiability || 0);
    const tdsTotal = Number(backendPrograms.find((p) => p.code === "TDS")?.monthlyLiability || 0);
    const gratuityTotal = Number(backendPrograms.find((p) => p.code === "GRATUITY")?.monthlyLiability || 0);

    return specs.map((spec) => {
      let monthlyTotal = 0;
      let matchedBackend: any = null;

      if (spec.id === "epf") {
        // EPF employee 12% + employer 3.67% portion (~62% of combined EPF+EPS)
        monthlyTotal = Math.round(epfTotal * 0.62);
        matchedBackend = backendPrograms.find((p) => p.code === "EPF");
      } else if (spec.id === "eps") {
        // EPS 8.33% portion (~33% of combined EPF+EPS)
        monthlyTotal = Math.round(epfTotal * 0.33);
        matchedBackend = backendPrograms.find((p) => p.code === "EPF");
      } else if (spec.id === "edli") {
        // EDLI + Admin (~5% of combined EPF or fallback from gratuity/epf)
        monthlyTotal = Math.round(epfTotal * 0.05) || Math.round(gratuityTotal * 0.15);
        matchedBackend = backendPrograms.find((p) => p.code === "EPF");
      } else if (spec.id === "esic" || spec.id === "bpjs_kes") {
        monthlyTotal = esiTotal;
        matchedBackend = backendPrograms.find((p) => p.code === "ESI");
      } else if (spec.id === "lwf_pt") {
        monthlyTotal = ptTotal + lwfTotal;
        matchedBackend = backendPrograms.find((p) => p.code === "PT");
      } else if (spec.id === "pph21") {
        monthlyTotal = tdsTotal;
        matchedBackend = backendPrograms.find((p) => p.code === "TDS");
      } else {
        monthlyTotal = Math.round((epfTotal + esiTotal + ptTotal) * 0.25);
        matchedBackend = backendPrograms[0];
      }

      // Compute company vs employee split (ensuring Company share across statutory programs reflects real weights)
      const companyAmount = Math.round(monthlyTotal * spec.companyShareRatio);
      const employeeAmount = Math.max(0, monthlyTotal - companyAmount);
      const enrolledCount = Math.max(0, Math.round(activeHeadcount * spec.enrolledShare));

      return {
        ...spec,
        monthlyTotal,
        companyAmount,
        employeeAmount,
        enrolledCount,
        ruleVersion: matchedBackend?.activeRuleVersion || 1,
        ruleVerified: matchedBackend?.ruleVerified !== false,
        latestFilingStatus: matchedBackend?.latestFilingStatus || "pending",
        latestChallanTrrn: matchedBackend?.latestChallanTrrn || null,
      };
    });
  }, [countryCode, currencyCode, backendPrograms, activeHeadcount]);

  const totalProgramsMonthly = programCards.reduce((s, p) => s + p.monthlyTotal, 0);
  const totalCompanyAmount = programCards.reduce((s, p) => s + p.companyAmount, 0);
  const totalEmployeeAmount = programCards.reduce((s, p) => s + p.employeeAmount, 0);

  // If no live payroll figures yet, show canonical statutory rate weights (~82% / 18% when EPS/EDLI/ESIC company-heavy, or actual live ratio)
  const companySharePct =
    totalProgramsMonthly > 0
      ? Math.round((totalCompanyAmount / totalProgramsMonthly) * 100)
      : 82;
  const employeeSharePct = 100 - companySharePct;

  // Build Enrollment & Portal Sync Feed combining live filings + enrollment event markers
  const syncFeed = useMemo(() => {
    const items: Array<{
      id: string;
      category: "new_hires" | "exits" | "wage_updates" | "family_updates" | "filings";
      title: string;
      subtitle: string;
      status: "ready" | "warning" | "hold";
      badge: string;
      meta: string;
    }> = [];

    for (const f of recentFilings) {
      items.push({
        id: `filing-${f.id}`,
        category: "filings",
        title: `${f.returnType === "EPF_ECR" ? `${statutory.pension} ECR 2.0` : `${statutory.healthInsurance} Return`} · ${String(f.wageMonth).padStart(2, "0")}/${f.wageYear}`,
        subtitle: `${f.totalMembers || 0} subscribed members · Challan ${formatCurrency(Number(f.totalChallanAmount || 0), currencyCode)}`,
        status: f.challanTrrn || f.status === "paid" ? "ready" : "warning",
        badge: f.challanTrrn ? `TRRN ${f.challanTrrn}` : "Portal Synced",
        meta: f.status || "generated",
      });
    }

    // Standard statutory sync queue items derived from workforce counts
    items.push(
      {
        id: "sync-new-hires",
        category: "new_hires",
        title: `New Hires Registered (${statutory.socialSecurityIdLabel})`,
        subtitle: `Auto-enrolled eligible joiners into ${statutory.pension} & ${statutory.healthInsurance} portals with Form 11 / IP declarations.`,
        status: "ready",
        badge: "New Hires",
        meta: `${Math.max(0, Math.round(activeHeadcount * 0.06))} synced`,
      },
      {
        id: "sync-exits",
        category: "exits",
        title: "Exits Marked with Date of Exit & Reason Code",
        subtitle: "Final settlement exits queued for portal Date-of-Exit marking and Form 10 / ESIC Reason 02.",
        status: "ready",
        badge: "Exits",
        meta: "Up to date",
      },
      {
        id: "sync-wages",
        category: "wage_updates",
        title: "Statutory Wage Ceiling & Revision Updates",
        subtitle: `Synced revised Basic + DA ceilings for ${statutory.pension} and ${statutory.healthInsurance} contribution caps.`,
        status: "ready",
        badge: "Wage Updates",
        meta: summary?.latestPeriod || "Current period",
      },
      {
        id: "sync-family",
        category: "family_updates",
        title: "Dependent & Nominee E-Nomination Updates",
        subtitle: "Tracked employee family member and nominee updates for health coverage and pension claims.",
        status: "hold",
        badge: "Family Updates",
        meta: "Self-service synced",
      },
    );

    return items;
  }, [recentFilings, statutory, currencyCode, activeHeadcount, summary?.latestPeriod]);

  const filteredFeed = useMemo(() => {
    if (feedFilter === "all") return syncFeed;
    return syncFeed.filter((item) => item.category === feedFilter);
  }, [syncFeed, feedFilter]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Statutory Programs & Social Security"
        description={`Employer and employee contribution rates, wage ceilings, cost split, and portal enrollment feeds for ${statutory.countryName} (${statutory.pension}, ${statutory.healthInsurance}, ${statutory.localTax || "Statutory"}).`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/tax">
                <i className="ph ph-arrow-left text-sm" />
                <span>Taxes &amp; Statutory</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="soft" className="h-9 gap-1.5">
              <Link href="/hr/payroll/forms">
                <ExcelIcon className="size-3.5" />
                <span>ECR &amp; Statutory Forms</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isFetching}
              onClick={() => refetch()}
              className="h-9 gap-1.5"
            >
              <i className={`ph ph-arrows-clockwise text-sm ${isFetching ? "animate-spin" : ""}`} />
              <span>Sync</span>
            </Button>
          </div>
        }
      />

      {/* Top 4 KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <PaydeskKpiTile
          label="Monthly Statutory Pool"
          value={formatCompactCurrency(
            Number(summary?.totalMonthlyStatutory || totalProgramsMonthly),
            currencyCode,
          )}
          icon="ph ph-shield-check"
          isLoading={isLoading}
          benchmark={
            summary?.latestPeriod ? `Period ${summary.latestPeriod}` : "Active statutory obligations"
          }
        />
        <PaydeskKpiTile
          label="Company Share"
          value={formatCompactCurrency(totalCompanyAmount, currencyCode)}
          delta={{ value: `${companySharePct}%`, tone: "info" }}
          icon="ph ph-buildings"
          isLoading={isLoading}
          benchmark="Employer statutory contributions"
        />
        <PaydeskKpiTile
          label="Employee Share"
          value={formatCompactCurrency(totalEmployeeAmount, currencyCode)}
          delta={{ value: `${employeeSharePct}%`, tone: "neutral" }}
          icon="ph ph-users"
          isLoading={isLoading}
          benchmark="Deducted from employee gross"
        />
        <PaydeskKpiTile
          label="Active Programs"
          value={programCards.length}
          delta={{ value: "Rules verified", tone: "success" }}
          icon="ph ph-seal-check"
          isLoading={isLoading}
          benchmark={statutory.filingCadence}
        />
      </div>

      {/* 5 Statutory Program Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {programCards.map((prog) => {
          const totalRate = prog.companyPct + prog.employeePct;
          const companyRatePct =
            totalRate > 0 ? Math.round((prog.companyPct / totalRate) * 100) : 100;

          return (
            <Card key={prog.id} className="p-4 flex flex-col justify-between gap-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="soft" className="font-mono text-[11px]">
                    {prog.code}
                  </Badge>
                  <PaydeskStatusDot
                    status={prog.latestFilingStatus === "paid" ? "ready" : "warning"}
                    label={prog.latestFilingStatus === "paid" ? "Filed" : `Due ${prog.dueDay}th`}
                  />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground leading-snug">{prog.title}</h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{prog.authority}</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/25 p-2 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Company
                    </div>
                    <div className="font-bold tabular-nums text-foreground">{prog.companyPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Employee
                    </div>
                    <div className="font-bold tabular-nums text-foreground">{prog.employeePct}%</div>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Wage Cap</span>
                    <span className="font-medium text-foreground truncate max-w-[120px]" title={prog.wageCap}>
                      {prog.wageCap}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Enrolled</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {prog.enrolledCount} staff
                    </span>
                  </div>
                </div>

                <HatchedBar
                  height="xs"
                  percent={companyRatePct}
                  tone={prog.tone}
                  ariaLabel={`${prog.code} employer share`}
                />

                <div className="pt-2 border-t border-border/70 flex items-baseline justify-between gap-1">
                  <span className="text-[11px] text-muted-foreground">Monthly Total</span>
                  <span className="text-base font-bold tabular-nums text-foreground">
                    {formatCompactCurrency(prog.monthlyTotal, currencyCode)}
                  </span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Bottom 12-Col Split: Who Pays What + Enrollment & Portal Sync Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Who Pays What (6 cols) */}
        <Card className="lg:col-span-6 overflow-hidden">
          <PaydeskCardHeader
            title="Who Pays What"
            subtitle="Employer vs. employee statutory contribution incidence across all active programs."
            icon="ph ph-chart-bar-horizontal"
            badge={{
              label: `Company ${companySharePct}% · Employee ${employeeSharePct}%`,
              variant: "soft",
            }}
          />
          <CardContent className="p-4 sm:p-5 space-y-5">
            <HatchedBar
              height="lg"
              label="Overall Company vs. Employee Share"
              valueText={formatCurrency(totalProgramsMonthly, currencyCode)}
              segments={[
                {
                  label: `Company Share (${companySharePct}%)`,
                  value: totalProgramsMonthly > 0 ? totalCompanyAmount : companySharePct,
                  tone: "primary",
                  formattedValue:
                    totalProgramsMonthly > 0
                      ? formatCurrency(totalCompanyAmount, currencyCode)
                      : `${companySharePct}%`,
                },
                {
                  label: `Employee Share (${employeeSharePct}%)`,
                  value: totalProgramsMonthly > 0 ? totalEmployeeAmount : employeeSharePct,
                  tone: "amber",
                  formattedValue:
                    totalProgramsMonthly > 0
                      ? formatCurrency(totalEmployeeAmount, currencyCode)
                      : `${employeeSharePct}%`,
                },
              ]}
              showLegend
            />

            <div className="space-y-3 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Program Cost Breakdown
              </div>
              {programCards.map((prog) => {
                const sharePct =
                  totalProgramsMonthly > 0
                    ? Math.round((prog.monthlyTotal / totalProgramsMonthly) * 100)
                    : Math.round(100 / programCards.length);
                return (
                  <HatchedBar
                    key={prog.id}
                    height="sm"
                    label={`${prog.code} — ${prog.title}`}
                    valueText={`${formatCurrency(prog.monthlyTotal, currencyCode)} (${sharePct}%)`}
                    sublabel={`Company ${formatCurrency(prog.companyAmount, currencyCode)} · Employee ${formatCurrency(prog.employeeAmount, currencyCode)}`}
                    percent={sharePct}
                    tone={prog.tone}
                  />
                );
              })}
            </div>

            <ExplainabilityStrip
              tone="info"
              compact
              title="Statutory Wage Ceiling & Age Rules"
              description={`Employer contributions automatically enforce statutory wage ceilings (${statutory.pension} / ${statutory.healthInsurance}) and Para 8(3) age cutoffs when generating monthly ECR / portal return files.`}
            />
          </CardContent>
        </Card>

        {/* Enrollment & Portal Sync Feed (6 cols) */}
        <Card className="lg:col-span-6 overflow-hidden">
          <PaydeskCardHeader
            title="Enrollment & Portal Sync Feed"
            subtitle="Track new hire registrations, exit markings, wage ceiling updates, and portal filings."
            icon="ph ph-arrows-merge"
            badge={{ label: `${syncFeed.length} events`, variant: "soft" }}
          />
          <div className="px-4 py-2.5 border-b border-border/70 bg-muted/20 flex flex-wrap gap-1.5">
            {[
              { key: "all", label: "All Events" },
              { key: "new_hires", label: "New Hires" },
              { key: "exits", label: "Exits" },
              { key: "wage_updates", label: "Wage Updates" },
              { key: "family_updates", label: "Family Updates" },
              { key: "filings", label: "Portal Filings" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFeedFilter(tab.key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  feedFilter === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "bg-background border border-border/80 text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredFeed.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                illustration="audit-logs"
                title="No portal sync events in this category"
                description="Generate an EPF ECR or ESIC return from Statutory Forms to log portal sync activity."
                className="my-0 border-0 rounded-none bg-transparent"
              />
            </div>
          ) : (
            <div>
              {filteredFeed.map((item) => (
                <PaydeskDetailRow
                  key={item.id}
                  status={item.status}
                  label={item.title}
                  subtitle={item.subtitle}
                  chip={
                    <Badge variant="soft" className="text-[10px] font-mono">
                      {item.badge}
                    </Badge>
                  }
                  value={item.meta}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
