"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  HZ_COLORS,
  HzDateRangeFilter,
  type HzDateRangeValue,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  useRootPrimaryHex,
} from "@/components/humanizen/hz-ui";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import {
  Users,
  AlertTriangle,
  Wallet,
  Sparkles,
  Download,
  RefreshCw,
  HeartHandshake,
  ShieldAlert,
  TrendingUp,
  Send,
} from "lucide-react";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

const SAMPLE_QUESTIONS = [
  "Who is at high flight risk right now?",
  "What is our DEI gender diversity breakdown?",
  "What is our monthly payroll CTC burn?",
  "How many employees are present today?",
  "What is our current company eNPS?",
];

type AnalyticsTab = "overview" | "retention" | "engagement" | "diversity";

export default function HrPeopleAnalyticsAiPage() {
  const { formatCurrency } = useWorkspaceSettings();
  const [isMounted, setIsMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("overview");
  const [dateRange, setDateRange] = useState<HzDateRangeValue>("this_quarter");
  const [question, setQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<{ question: string; intent: string; answer: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"csv" | "json">("csv");
  const [exportFilterBand, setExportFilterBand] = useState<"all" | "high" | "medium">("all");
  const [riskFilter, setRiskFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const primaryHex = useRootPrimaryHex();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { data: resData, isLoading, isFetching, error, refetch } = useQuery<any>({
    queryKey: ["hr-people-analytics-ai"],
    queryFn: async () => {
      const res: any = await api.get("/hr/people-analytics-ai/overview");
      return res?.data || res || {};
    },
    retry: false,
  });

  const errCode = (error as any)?.code || (error as any)?.data?.code;
  const addonLocked = errCode === "ADDON_REQUIRED" || errCode === "ADDON_EXPIRED_READ_ONLY";
  const metrics = resData?.metrics || {
    activeHeadcount: 0,
    femalePct: 0,
    malePct: 0,
    monthlyPayrollBurnInr: 0,
    highFlightRiskCount: 0,
    attritionCount: 0,
    avgEnps: null,
    presentTodayCount: 0,
  };
  const depts: any[] = Array.isArray(resData?.departmentBreakdown) ? resData.departmentBreakdown : [];
  const watchlist: any[] = Array.isArray(resData?.flightRiskWatchlist) ? resData.flightRiskWatchlist : [];

  const filteredWatchlist = useMemo(() => {
    if (riskFilter === "all") return watchlist;
    return watchlist.filter((w) => String(w.band || "").toLowerCase() === riskFilter);
  }, [watchlist, riskFilter]);

  const askMut = useMutation({
    mutationFn: async (qOverride?: string) =>
      api.post("/hr/people-analytics-ai/ask", { question: (qOverride ?? question).trim() }),
    onSuccess: (res: any) => {
      const data = res?.data || res || {};
      setAiAnswer({ question: data.question, intent: data.intent, answer: data.answer });
      setQuestion("");
    },
    onError: (err: any) => toast.error(err?.message || "Query failed."),
  });

  const retentionRate =
    metrics.activeHeadcount + metrics.attritionCount > 0
      ? Math.round((metrics.activeHeadcount / (metrics.activeHeadcount + metrics.attritionCount)) * 100)
      : 100;
  const otherGenderPct = Math.max(0, 100 - Number(metrics.femalePct || 0) - Number(metrics.malePct || 0));

  const deptCostOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 270, type: "bar", background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      colors: [primaryHex, HZ_COLORS.cyan],
      plotOptions: { bar: { borderRadius: 6, columnWidth: "44%" } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: depts.length > 0 ? depts.map((d) => d.name) : ["General"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "12px" } },
      },
      yaxis: {
        labels: { style: { colors: HZ_COLORS.slate500, fontSize: "11px" } },
      },
      grid: { borderColor: "rgba(148,163,184,0.18)", strokeDashArray: 4 },
    }),
    [depts, primaryHex]
  );

  const deptCostSeries = useMemo(
    () => [
      { name: "Active Staff", data: depts.length > 0 ? depts.map((d) => Number(d.count || 0)) : [0] },
    ],
    [depts]
  );

  const diversityDonutOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 240, type: "donut", background: "transparent", toolbar: { show: false }, fontFamily: "inherit" },
      colors: [primaryHex, HZ_COLORS.cyan, HZ_COLORS.amber],
      labels: ["Female", "Male", "Other / Unspecified"],
      legend: { position: "bottom", fontSize: "12px" },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "68%",
            labels: {
              show: true,
              total: { show: true, label: "Headcount", formatter: () => String(metrics.activeHeadcount || 0) },
            },
          },
        },
      },
    }),
    [metrics.activeHeadcount, primaryHex]
  );

  const diversityDonutSeries = useMemo(
    () => [Number(metrics.femalePct || 0), Number(metrics.malePct || 0), otherGenderPct],
    [metrics.femalePct, metrics.malePct, otherGenderPct]
  );

  const handleExportReport = () => {
    const rows =
      exportFilterBand === "all"
        ? watchlist
        : watchlist.filter((w) => String(w.band || "").toLowerCase() === exportFilterBand);
    let content = "";
    let mime = "text/csv;charset=utf-8;";
    let ext = "csv";
    if (exportFormat === "json") {
      content = JSON.stringify({ metrics, departmentBreakdown: depts, flightRiskWatchlist: rows }, null, 2);
      mime = "application/json";
      ext = "json";
    } else {
      const header = "Employee,Department,TenureMonths,RiskScore,Band,Factors";
      const lines = rows.map(
        (w) =>
          `"${w.employeeName || ""}","${w.departmentName || ""}",${w.tenureMonths || 0},${w.riskScore || 0},"${w.band || ""}","${(w.factors || []).join("; ").replace(/"/g, "'")}"`
      );
      content = [header, ...lines].join("\n");
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hr-analytics-${dateRange}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
    toast.success(`HR Analytics report exported (${ext.toUpperCase()})`);
  };

  return (
    <HzPageShell>
      <HzPageHeader
        title="HR Analytics & Workforce Intelligence"
        description="Predictive retention, engagement eNPS, diversity telemetry, department CTC burn, and AI natural-language queries."
        badge={<HzStatusPill label="Live Telemetry" tone="brand" />}
        actions={
          !addonLocked ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-9 rounded-lg border-border/80 text-xs"
              >
                <RefreshCw className={`size-3.5 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setExportOpen(true)}
                className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
              >
                <Download className="size-3.5 mr-1.5" />
                Export Report
              </Button>
            </>
          ) : undefined
        }
      />

      {addonLocked ? (
        <Alert variant="ghost-warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <span className="text-xs">
              Activate the <code>people-analytics-ai</code> add-on from the App Marketplace to unlock predictive workforce intelligence.
            </span>
            <Link href="/tenant/addon">
              <Button size="sm" variant="primary">Open Marketplace</Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <>
          {error && (
            <Alert variant="ghost-danger">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <span className="text-xs">{(error as any)?.message || "Failed to load people analytics telemetry."}</span>
                <Button size="xs" variant="outline" onClick={() => refetch()}>Retry</Button>
              </div>
            </Alert>
          )}

          {/* HumaniZen Module 05 Segmented Tabs */}
          <HzTabBar
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as AnalyticsTab)}
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "retention", label: "Retention & Risk", count: metrics.highFlightRiskCount },
              { id: "engagement", label: "Engagement & AI" },
              { id: "diversity", label: "Diversity & Cost", count: depts.length },
            ]}
            rightSlot={<HzDateRangeFilter value={dateRange} onChange={setDateRange} />}
          />

          {/* Shared KPI Strip */}
          <HzKpiStrip>
            <HzKpiCard
              label="Active Workforce"
              value={metrics.activeHeadcount}
              delta={`${metrics.presentTodayCount} Present`}
              deltaTone="success"
              subtitle="Live active headcount"
              tone="brand"
              icon={<Users className="size-5" />}
              isLoading={isLoading}
            />
            <HzKpiCard
              label="Retention & Flight Risk"
              value={`${retentionRate}%`}
              delta={`${metrics.highFlightRiskCount} High Risk`}
              deltaTone={metrics.highFlightRiskCount > 0 ? "danger" : "success"}
              subtitle={`${metrics.attritionCount} historical exits`}
              tone="danger"
              icon={<AlertTriangle className="size-5" />}
              isLoading={isLoading}
            />
            <HzKpiCard
              label="DEI Gender Balance"
              value={`${metrics.femalePct}% F`}
              delta={`${metrics.malePct}% Male`}
              deltaTone="info"
              subtitle="Across active employees"
              tone="info"
              icon={<HeartHandshake className="size-5" />}
              isLoading={isLoading}
            />
            <HzKpiCard
              label="Monthly CTC Burn"
              value={formatCurrency(Math.round(Number(metrics.monthlyPayrollBurnInr || 0)))}
              delta={metrics.avgEnps != null ? `eNPS ${metrics.avgEnps}` : "eNPS —"}
              deltaTone="brand"
              subtitle="Total monthly workforce cost"
              tone="success"
              icon={<Wallet className="size-5" />}
              isLoading={isLoading}
            />
          </HzKpiStrip>

          {/* OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Ask People Analytics Copilot Banner */}
              <HzSectionCard
                title="Ask People Analytics Copilot"
                description="Query live multi-tenant HR metrics in plain English."
                badge={<HzStatusPill label="AI Powered" tone="brand" />}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={askMut.isPending}
                        onClick={() => askMut.mutate(q)}
                        className="rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/15 dark:hover:text-primary transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      maxLength={500}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && question.trim() && !askMut.isPending) {
                          askMut.mutate(undefined);
                        }
                      }}
                      placeholder="Ask about flight risk, DEI, monthly payroll cost, attendance, or eNPS..."
                      className="flex-1 h-10 rounded-lg"
                    />
                    <Button
                      type="button"
                      disabled={!question.trim() || askMut.isPending}
                      onClick={() => askMut.mutate(undefined)}
                      className="h-10 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground px-4 text-xs font-semibold"
                    >
                      <Sparkles className="size-3.5 mr-1.5" />
                      {askMut.isPending ? "Analyzing..." : "Ask AI"}
                    </Button>
                  </div>
                  {aiAnswer && (
                    <div className="rounded-xl border border-primary/30 bg-primary/10 dark:bg-primary/15 p-4 text-sm space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-primary">Live Insight</span>
                        <Badge variant="soft">{aiAnswer.intent}</Badge>
                      </div>
                      <p className="text-foreground leading-relaxed">{aiAnswer.answer}</p>
                    </div>
                  )}
                </div>
              </HzSectionCard>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <HzSectionCard
                  className="lg:col-span-7"
                  title="Department Headcount Overview"
                  description="Active team sizes across business units"
                >
                  {isMounted && (
                    <Suspense fallback={<div className="h-[270px] animate-pulse rounded-lg bg-muted/40" />}>
                      <Chart options={deptCostOptions} series={deptCostSeries} type="bar" height={270} width="100%" />
                    </Suspense>
                  )}
                </HzSectionCard>

                <HzSectionCard
                  className="lg:col-span-5"
                  title="Department Monthly Cost Breakdown"
                  description="Allocated monthly payroll spend"
                >
                  {depts.length === 0 ? (
                    <HzEmptyState
                      icon={<Wallet className="size-5" />}
                      title="No cost data yet"
                      description="Assign employees to departments with salary structures to populate monthly cost analytics."
                    />
                  ) : (
                    <div className="space-y-3">
                      {depts.slice(0, 6).map((d) => {
                        const totalBurn = Number(metrics.monthlyPayrollBurnInr || 0) || 1;
                        const pct = Math.round((Number(d.monthlyCost || 0) / totalBurn) * 100);
                        return (
                          <HzProgressBar
                            key={d.name}
                            label={d.name}
                            sublabel={`${d.count} staff`}
                            valueLabel={`${formatCurrency(Math.round(Number(d.monthlyCost || 0)))}/mo`}
                            percentage={pct}
                            color={HZ_COLORS.brand}
                          />
                        );
                      })}
                    </div>
                  )}
                </HzSectionCard>
              </div>
            </div>
          )}

          {/* RETENTION TAB */}
          {activeTab === "retention" && (
            <HzSectionCard
              title="Predictive Flight-Risk Watchlist"
              description="Employees scored by tenure, attendance regularity, leave spikes, and compensation benchmarks"
              actions={
                <div className="flex items-center gap-1.5">
                  {(["all", "high", "medium", "low"] as const).map((band) => (
                    <button
                      key={band}
                      type="button"
                      onClick={() => setRiskFilter(band)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                        riskFilter === band
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {band}
                    </button>
                  ))}
                </div>
              }
            >
              {filteredWatchlist.length === 0 ? (
                <HzEmptyState
                  icon={<ShieldAlert className="size-5" />}
                  title="No employees in this risk band"
                  description="Adjust the risk filter or add active employees to evaluate live flight-risk signals."
                />
              ) : (
                <div className="overflow-x-auto border border-border/80 rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/80">
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Employee</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Tenure</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Risk Signals</th>
                        <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Flight Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredWatchlist.map((w) => (
                        <tr key={w.employeeId} className="hover:bg-muted/40 transition-colors">
                          <td className="p-3">
                            <div className="font-semibold text-foreground">{w.employeeName}</div>
                            <div className="text-[11px] text-muted-foreground">{w.departmentName}</div>
                          </td>
                          <td className="p-3 text-muted-foreground">{w.tenureMonths} months</td>
                          <td className="p-3 text-muted-foreground">
                            {(w.factors || []).join("; ") || "Stable retention profile"}
                          </td>
                          <td className="p-3 text-right">
                            <HzStatusPill
                              label={`${w.riskScore}/100 · ${w.band}`}
                              tone={w.band === "high" ? "danger" : w.band === "medium" ? "warning" : "success"}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </HzSectionCard>
          )}

          {/* ENGAGEMENT TAB */}
          {activeTab === "engagement" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <HzSectionCard
                className="lg:col-span-5"
                title="Employee Net Promoter Score (eNPS)"
                description="Live workforce sentiment index"
              >
                <div className="rounded-xl border border-primary/25 bg-primary/10 dark:bg-primary/10 p-6 text-center space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Current Company eNPS
                  </p>
                  <p className="text-4xl font-black tracking-tight text-foreground">
                    {metrics.avgEnps ?? "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {metrics.avgEnps != null
                      ? "Calculated from live employee engagement & pulse survey responses."
                      : "Launch an engagement pulse survey in Engagement Suite to collect eNPS scores."}
                  </p>
                </div>
                <div className="mt-4">
                  <Button asChild variant="outline" size="sm" className="w-full text-xs">
                    <Link to="/hr/engagement">
                      <TrendingUp className="size-3.5 mr-1.5 text-primary" /> Open Engagement Suite
                    </Link>
                  </Button>
                </div>
              </HzSectionCard>

              <HzSectionCard
                className="lg:col-span-7"
                title="AI Executive Q&A Console"
                description="Ask cross-module questions about sentiment, attrition, or compensation"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={askMut.isPending}
                        onClick={() => askMut.mutate(q)}
                        className="rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-[11px] font-medium hover:border-primary/40 hover:bg-primary/10 hover:text-primary cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && question.trim() && !askMut.isPending) askMut.mutate(undefined);
                      }}
                      placeholder="Type an analytics question..."
                      className="flex-1 h-10 rounded-lg"
                    />
                    <Button
                      type="button"
                      disabled={!question.trim() || askMut.isPending}
                      onClick={() => askMut.mutate(undefined)}
                      className="h-10 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
                    >
                      <Send className="size-3.5 mr-1.5" />
                      Ask
                    </Button>
                  </div>
                  {aiAnswer && (
                    <div className="rounded-xl border border-primary/30 bg-primary/10 dark:bg-primary/15 p-4 text-sm space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-primary">{aiAnswer.question}</span>
                        <HzStatusPill label={aiAnswer.intent} tone="brand" showDot={false} />
                      </div>
                      <p className="text-foreground pt-1">{aiAnswer.answer}</p>
                    </div>
                  )}
                </div>
              </HzSectionCard>
            </div>
          )}

          {/* DIVERSITY TAB */}
          {activeTab === "diversity" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <HzSectionCard
                className="lg:col-span-5"
                title="Gender Diversity Representation"
                description="Organization-wide DEI distribution"
              >
                {isMounted && (
                  <Suspense fallback={<div className="h-[240px] animate-pulse rounded-lg bg-muted/40" />}>
                    <Chart options={diversityDonutOptions} series={diversityDonutSeries} type="donut" height={240} width="100%" />
                  </Suspense>
                )}
              </HzSectionCard>

              <HzSectionCard
                className="lg:col-span-7"
                title="Department Headcount & Monthly Payroll Cost"
                description="Unit-level staffing and budget allocation"
              >
                {depts.length === 0 ? (
                  <HzEmptyState
                    icon={<ExcelIcon className="size-5" />}
                    title="No department telemetry"
                    description="Create departments and assign employees to track DEI and CTC distribution."
                  />
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-xl">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/80">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Department</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Headcount</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Monthly CTC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {depts.map((d) => (
                          <tr key={d.name} className="hover:bg-muted/40 transition-colors">
                            <td className="p-3 font-semibold text-foreground">{d.name}</td>
                            <td className="p-3 text-right text-muted-foreground">{d.count} staff</td>
                            <td className="p-3 text-right font-semibold text-foreground tabular-nums">
                              {formatCurrency(Math.round(Number(d.monthlyCost || 0)))}/mo
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </HzSectionCard>
            </div>
          )}

          {/* HumaniZen 05.7 Export Modal */}
          <Dialog open={exportOpen} onOpenChange={setExportOpen}>
            <DialogContent className="sm:max-w-md rounded-xl">
              <DialogHeader>
                <DialogTitle>Export HR Analytics Report</DialogTitle>
                <DialogDescription>
                  Download live workforce telemetry and flight-risk intelligence for executive review.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Format</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["csv", "json"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setExportFormat(fmt)}
                        className={`rounded-lg border p-3 text-left text-xs font-semibold uppercase transition-colors cursor-pointer ${
                          exportFormat === fmt
                            ? "border-primary bg-primary/10 text-primary dark:bg-primary/15 dark:text-primary"
                            : "border-border/80 hover:bg-muted/50"
                        }`}
                      >
                        {fmt} Export
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Risk Band Scope</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["all", "high", "medium"] as const).map((band) => (
                      <button
                        key={band}
                        type="button"
                        onClick={() => setExportFilterBand(band)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                          exportFilterBand === band
                            ? "border-primary bg-primary/10 text-primary dark:bg-primary/15 dark:text-primary"
                            : "border-border/80 hover:bg-muted/50"
                        }`}
                      >
                        {band === "all" ? "All Staff" : `${band} Risk`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2">
                  <Label className="text-xs font-semibold">Schedule Recurring Report Delivery (05.8)</Label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      placeholder="hr-leadership@company.com"
                      id="sched-recip-input"
                      className="flex-1 h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={async () => {
                        const el = document.getElementById("sched-recip-input") as HTMLInputElement | null;
                        const rec = el?.value?.trim();
                        if (!rec) {
                          toast.error("Enter a recipient email");
                          return;
                        }
                        try {
                          await api.post("/api/v1/figma-suite/analytics/schedules", {
                            name: "Workforce Intelligence Digest",
                            frequency: "Weekly (Mon 08:00)",
                            format: exportFormat.toUpperCase(),
                            recipients: rec,
                          });
                          toast.success(`Scheduled weekly report delivery to ${rec}`);
                          if (el) el.value = "";
                        } catch (err: any) {
                          toast.error(err?.message || "Failed to save schedule");
                        }
                      }}
                    >
                      Save Schedule
                    </Button>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={() => setExportOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExportReport}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground"
                >
                  {exportFormat === "csv" ? (
                    <ExcelIcon className="size-3.5 mr-1.5" />
                  ) : (
                    <Download className="size-3.5 mr-1.5" />
                  )}
                  Download Report
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </HzPageShell>
  );
}
