import { MeQueryErrorBanner } from "../../_shared/use-me-hub-tab";
'use client';

import { useState, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  HZ_COLORS,
  HzEmptyState,
  HzKpiCard,
  HzKpiStrip,
  HzPageHeader,
  HzPageShell,
  HzProgressBar,
  HzQuickModuleCard,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
  useRootPrimaryHex,
  type HzTone,
} from "@/components/humanizen/hz-ui";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { AnimatedApexChart } from "@/components/ui/animated-chart";
import {
  ChartCardSkeleton,
  LiveDataTransition,
  TableSkeleton,
} from "@/components/ui/skeleton";
import {
  Wallet,
  Receipt,
  TrendingUp,
  CreditCard,
  Percent,
  HelpCircle,
  ShieldCheck,
  ArrowUpRight,
  Lock,
  Loader2,
  Send,
  Banknote,
} from "lucide-react";

type MyPayrollTab = "slip" | "history" | "statutory" | "modules";

function formatInr(val: number) {
  return `₹${Math.round(Number(val) || 0).toLocaleString("en-IN")}`;
}

function slipLabel(slip: any, idx: number): string {
  if (!slip) return `Slip ${idx + 1}`;
  if (slip.payPeriod || slip.period) return String(slip.payPeriod || slip.period);
  if (slip.month && slip.year) {
    const mNum = Number(slip.month);
    if (mNum >= 1 && mNum <= 12) {
      return format(new Date(Number(slip.year), mNum - 1, 1), "MMMM yyyy");
    }
    return `${slip.month} ${slip.year}`;
  }
  if (slip.createdAt) {
    const d = new Date(slip.createdAt);
    if (!Number.isNaN(d.getTime())) return format(d, "MMMM yyyy");
  }
  return `Cycle ${idx + 1}`;
}

export default function MePayrollOverviewPage() {
  const [activeTab, setActiveTab] = useState<MyPayrollTab>("slip");
  const [selectedSlipIndex, setSelectedSlipIndex] = useState<number>(0);
  const [askPayrollOpen, setAskPayrollOpen] = useState(false);
  const primaryHex = useRootPrimaryHex();
  const [askForm, setAskForm] = useState({
    topic: "Payslip Calculation",
    subject: "",
    description: "",
  });

  const { data: payslips = [], isLoading, isError: isSlipsErr, refetch: refetchSlips } = useQuery<any[]>({
    queryKey: ["me-payslips-overview"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/payslips");
      return Array.isArray(res?.payslips)
        ? res.payslips
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : [];
    },
  });

  const { data: statutoryData } = useQuery<any>({
    queryKey: ["me-payroll-statutory-summary"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/statutory-forms");
      return res?.data || res || {};
    },
  });

  const { data: taxData } = useQuery<any>({
    queryKey: ["me-payroll-tax-summary"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/payroll/tax");
      return res?.data || res || {};
    },
  });

  const resolvedTaxRegimeRaw =
    taxData?.declaration?.taxRegime ?? taxData?.taxRegime ?? taxData?.regime ?? "";
  const resolvedTaxRegimeLabel = resolvedTaxRegimeRaw
    ? `${String(resolvedTaxRegimeRaw).toLowerCase() === "old" ? "Old" : "New"} Regime`
    : "New Regime (Default)";
  const statutoryFormsList: any[] = Array.isArray(statutoryData?.availableForms)
    ? statutoryData.availableForms
    : Array.isArray(statutoryData?.forms)
      ? statutoryData.forms
      : [];

  const askPayrollMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/me/tickets", {
        subject: `[${askForm.topic}] ${askForm.subject.trim()}`,
        category: "payroll",
        priority: "medium",
        description: askForm.description.trim(),
      }),
    onSuccess: () => {
      toast.success("Your payroll inquiry has been sent to the Payroll team");
      setAskPayrollOpen(false);
      setAskForm({ topic: "Payslip Calculation", subject: "", description: "" });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to send payroll inquiry"),
  });

  const currentSlip = payslips[selectedSlipIndex] || payslips[0] || null;
  const previousSlip = payslips[selectedSlipIndex + 1] || null;

  const gross = Number(currentSlip?.grossSalary || currentSlip?.grossPay || currentSlip?.totalEarnings || 0);
  const net = Number(currentSlip?.netSalary || currentSlip?.netPay || 0);
  const totalDeductions = Number(currentSlip?.totalDeductions || currentSlip?.deductions || Math.max(0, gross - net));
  const tds = Number(currentSlip?.tds || currentSlip?.taxDeducted || 0);
  const pf = Number(currentSlip?.pf || currentSlip?.providentFund || currentSlip?.employeePf || 0);
  const esi = Number(currentSlip?.esi || currentSlip?.employeeEsi || 0);
  const pt = Number(currentSlip?.professionalTax || currentSlip?.pt || 0);
  const statutoryTotal = pf + esi + pt;
  const basic = Number(currentSlip?.basicSalary || currentSlip?.basic || 0);
  const hra = Number(currentSlip?.hra || 0);
  const allowances = Number(
    currentSlip?.allowances || currentSlip?.specialAllowance || Math.max(0, gross - basic - hra)
  );

  const takeHomePct = gross > 0 ? Math.round((net / gross) * 100) : 0;
  const taxPct = gross > 0 ? Math.round((tds / gross) * 100) : 0;
  const statPct = gross > 0 ? Math.max(0, 100 - takeHomePct - taxPct) : 0;

  const prevNet = Number(previousSlip?.netSalary || previousSlip?.netPay || 0);
  const netDelta = previousSlip ? net - prevNet : 0;

  const ytdGross = payslips.reduce((sum, p) => sum + Number(p?.grossSalary || p?.grossPay || 0), 0);
  const ytdNet = payslips.reduce((sum, p) => sum + Number(p?.netSalary || p?.netPay || 0), 0);
  const ytdTax = payslips.reduce((sum, p) => sum + Number(p?.tds || p?.taxDeducted || 0), 0);

  const trendSlips = useMemo(() => [...payslips].slice(0, 6).reverse(), [payslips]);

  const trendOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        height: 220,
        type: "bar",
        background: "transparent",
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      colors: [primaryHex],
      plotOptions: { bar: { borderRadius: 6, columnWidth: "46%" } },
      dataLabels: { enabled: false },
      xaxis: {
        categories: trendSlips.length > 0 ? trendSlips.map((s, i) => slipLabel(s, i).slice(0, 8)) : ["Current"],
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { fontSize: "11px" } },
      },
      yaxis: {
        labels: {
          style: { fontSize: "11px" },
          formatter: (val: number) => `₹${Math.round(val / 1000)}k`,
        },
      },
    }),
    [trendSlips, primaryHex]
  );

  const trendSeries = useMemo(
    () => [
      {
        name: "Net Pay",
        data:
          trendSlips.length > 0
            ? trendSlips.map((s) => Number(s?.netSalary || s?.netPay || 0))
            : [0],
      },
    ],
    [trendSlips]
  );

  const modules = [
    {
      title: "Download PDF Payslips",
      description: "Inspect full itemized monthly PDF payslips and download archive copies.",
      href: "/me/payroll/payslips",
      icon: <PdfIcon className="size-4" />,
      tone: "brand" as HzTone,
      badge: `${payslips.length} Slips`,
    },
    {
      title: "Salary Structure",
      description: "Review your detailed CTC breakdown, basic pay, allowances, and employer contributions.",
      href: "/me/payroll/salary",
      icon: <ExcelIcon className="size-4" />,
      tone: "success" as HzTone,
    },
    {
      title: "Tax Declarations & TDS",
      description: "Choose Old/New Tax Regime, submit 80C/HRA proofs, and view tax projections.",
      href: "/me/payroll/tax",
      icon: <Percent className="size-4" />,
      tone: "info" as HzTone,
    },
    {
      title: "Reimbursements & Loans",
      description: "Submit expense claims, travel bills, salary advances, and EMI schedules.",
      href: "/me/payroll/reimbursements-loans",
      icon: <CreditCard className="size-4" />,
      tone: "warning" as HzTone,
    },
    {
      title: "PF / ESI & Form 16",
      description: "Download Form 16, PF passbook summaries, and ESIC compliance certificates.",
      href: "/me/payroll/statutory-forms",
      icon: <PdfIcon className="size-4" />,
      tone: "brand" as HzTone,
    },
    {
      title: "Earned Wage Access (EWA)",
      description: "Access earned mid-month wages safely before your regular payday.",
      href: "/me/payroll/ewa",
      icon: <Banknote className="size-4" />,
      tone: "success" as HzTone,
    },
  ];

  return (
    <HzPageShell>
      {isSlipsErr && <MeQueryErrorBanner message="Unable to load payroll overview." onRetry={() => void refetchSlips()} />}
      <HzPageHeader
        title="My Payslip & Compensation"
        description="Inspect itemized earnings & deductions, 6-month take-home trends, statutory tax & PF forms, or message Payroll."
        badge={<HzStatusPill label={`${payslips.length} Payslips`} tone="brand" />}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAskPayrollOpen(true)}
              className="h-9 rounded-lg text-xs"
            >
              <HelpCircle className="size-3.5 mr-1.5 text-primary" />
              Ask Payroll
            </Button>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Link to="/me/payroll/payslips">
                Open Full Payslips <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </>
        }
      />

      {/* HumaniZen Module 15 Segmented Tabs + Period Selector */}
      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MyPayrollTab)}
        tabs={[
          { id: "slip", label: "Monthly Payslip" },
          { id: "history", label: "Pay History", count: payslips.length },
          { id: "statutory", label: "Tax & PF / Form 16" },
          { id: "modules", label: "All Payroll Tools", count: modules.length },
        ]}
        rightSlot={
          payslips.length > 0 ? (
            <Select
              value={String(selectedSlipIndex)}
              onValueChange={(v) => setSelectedSlipIndex(Number(v))}
            >
              <SelectTrigger className="h-9 w-48 rounded-lg border-border/80 bg-card text-xs font-medium">
                <SelectValue placeholder="Select Pay Period" />
              </SelectTrigger>
              <SelectContent>
                {payslips.map((slip, idx) => (
                  <SelectItem key={slip.id || idx} value={String(idx)}>
                    {slipLabel(slip, idx)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />

      {/* Shared KPI Strip */}
      <HzKpiStrip>
        <HzKpiCard
          label="Latest Net Pay"
          value={formatInr(net)}
          delta={currentSlip ? `${takeHomePct}% Take-Home` : "No Slip"}
          deltaTone="success"
          subtitle={currentSlip ? slipLabel(currentSlip, selectedSlipIndex) : "Awaiting first pay run"}
          tone="brand"
          icon={<Wallet className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="YTD Gross Earnings"
          value={formatInr(ytdGross)}
          delta={`${payslips.length} Cycles`}
          deltaTone="brand"
          subtitle="Total pre-tax earnings"
          tone="success"
          icon={<TrendingUp className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="YTD Net Received"
          value={formatInr(ytdNet)}
          delta="Direct Deposit"
          deltaTone="info"
          subtitle="Cumulative take-home pay"
          tone="info"
          icon={<CreditCard className="size-5" />}
          isLoading={isLoading}
        />
        <HzKpiCard
          label="YTD Tax Withheld"
          value={formatInr(ytdTax)}
          delta={resolvedTaxRegimeRaw ? resolvedTaxRegimeLabel : "TDS"}
          deltaTone="warning"
          subtitle="Income tax deducted at source"
          tone="warning"
          icon={<Percent className="size-5" />}
          href="/me/payroll/tax"
          isLoading={isLoading}
        />
      </HzKpiStrip>

      {/* TAB 1: MONTHLY PAYSLIP (HumaniZen 15.1) */}
      {activeTab === "slip" && (
        <LiveDataTransition
          isLoading={isLoading}
          contentKey={selectedSlipIndex}
          skeleton={
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8">
                <TableSkeleton rows={5} cols={3} />
              </div>
              <div className="lg:col-span-4">
                <ChartCardSkeleton height={220} />
              </div>
            </div>
          }
        >
        {!currentSlip ? (
          <HzEmptyState
            icon={<Receipt className="size-6" />}
            title="No payslips published yet"
            description="Once HR completes your first payroll cycle, your itemized payslip, take-home split, and 6-month trend will appear here."
            action={
              <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/me/payroll/salary">View Salary Structure</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 8 Cols: Net Pay Hero + Earnings/Deductions */}
            <div className="lg:col-span-8 space-y-6">
              <HzSectionCard
                title={`Payslip — ${slipLabel(currentSlip, selectedSlipIndex)}`}
                description="Itemized net pay summary and statutory split"
                badge={<HzStatusPill label={String(currentSlip.status || "Paid")} tone="success" />}
              >
                <div className="rounded-xl border border-primary/25 bg-primary/10 dark:bg-primary/10 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                        Net Take-Home Pay
                      </p>
                      <p className="text-3xl font-black tracking-tight text-foreground tabular-nums mt-1">
                        {formatInr(net)}
                      </p>
                    </div>
                    <div className="text-xs text-muted-foreground sm:text-right">
                      <div>Gross: <span className="font-semibold text-foreground">{formatInr(gross)}</span></div>
                      <div>Deductions: <span className="font-semibold text-rose-600 dark:text-rose-400">−{formatInr(totalDeductions)}</span></div>
                    </div>
                  </div>

                  {/* Take-home / Statutory / Tax Split Bar */}
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-muted">
                      <div style={{ width: `${takeHomePct}%`, backgroundColor: HZ_COLORS.brand }} />
                      <div style={{ width: `${statPct}%`, backgroundColor: HZ_COLORS.cyan }} />
                      <div style={{ width: `${taxPct}%`, backgroundColor: HZ_COLORS.amber }} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: HZ_COLORS.brand }} />
                        Take-home {takeHomePct}%
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: HZ_COLORS.cyan }} />
                        PF / Statutory {statPct}%
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ backgroundColor: HZ_COLORS.amber }} />
                        Income Tax (TDS) {taxPct}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Earnings vs Deductions Two-Column Breakdown */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                  <div className="rounded-xl border border-border/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <span className="text-xs font-semibold text-foreground">Earnings</span>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatInr(gross)}
                      </span>
                    </div>
                    {basic > 0 && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Basic Salary</span>
                        <span className="font-medium text-foreground tabular-nums">{formatInr(basic)}</span>
                      </div>
                    )}
                    {hra > 0 && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">House Rent Allowance (HRA)</span>
                        <span className="font-medium text-foreground tabular-nums">{formatInr(hra)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Allowances &amp; Other Earnings</span>
                      <span className="font-medium text-foreground tabular-nums">{formatInr(allowances)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <span className="text-xs font-semibold text-foreground">Deductions</span>
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                        −{formatInr(totalDeductions)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Income Tax (TDS)</span>
                      <span className="font-medium text-foreground tabular-nums">−{formatInr(tds)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Provident Fund (PF)</span>
                      <span className="font-medium text-foreground tabular-nums">−{formatInr(pf)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">ESI / PT / Other Deductions</span>
                      <span className="font-medium text-foreground tabular-nums">
                        −{formatInr(Math.max(0, totalDeductions - tds - pf))}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                  <Lock className="size-3.5 text-primary shrink-0" />
                  <span>Only you and authorized Payroll administrators can access this payslip.</span>
                </div>
              </HzSectionCard>
            </div>

            {/* Right 4 Cols: 6-Month Net Trend + MoM Variance */}
            <div className="lg:col-span-4 space-y-6">
              <HzSectionCard title="6-Month Net Pay Trend" description="Recent monthly take-home trajectory">
                <AnimatedApexChart
                  options={trendOptions}
                  series={trendSeries}
                  type="bar"
                  height={220}
                  isLoading={isLoading}
                />
              </HzSectionCard>

              <HzSectionCard title="Comparison vs Previous Cycle" description={previousSlip ? slipLabel(previousSlip, selectedSlipIndex + 1) : "Baseline period"}>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Net Pay Delta</span>
                    <HzStatusPill
                      label={`${netDelta >= 0 ? "+" : "−"}${formatInr(Math.abs(netDelta))}`}
                      tone={netDelta > 0 ? "success" : netDelta < 0 ? "warning" : "neutral"}
                      showDot={false}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Statutory Contributions</span>
                    <span className="font-semibold text-foreground tabular-nums">{formatInr(statutoryTotal)}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAskPayrollOpen(true)}
                    className="w-full mt-2 text-xs rounded-lg"
                  >
                    <HelpCircle className="size-3.5 mr-1.5 text-primary" /> Question about this slip?
                  </Button>
                </div>
              </HzSectionCard>
            </div>
          </div>
        )}
        </LiveDataTransition>
      )}

      {/* TAB 2: PAY HISTORY (HumaniZen 15.2) */}
      {activeTab === "history" && (
        <HzSectionCard
          title="All Payslips"
          description="Complete historical pay statements available for download"
          actions={
            <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
              <Link to="/me/payroll/payslips">PDF Archive</Link>
            </Button>
          }
        >
          <LiveDataTransition
            isLoading={isLoading}
            skeleton={<TableSkeleton rows={5} cols={6} />}
          >
          {payslips.length === 0 ? (
            <HzEmptyState
              icon={<Receipt className="size-5" />}
              title="No historical payslips"
              description="Your monthly payslip statements will appear here once disbursed."
            />
          ) : (
            <div className="overflow-x-auto border border-border/80 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/80">
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Pay Period</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Gross</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Deductions</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Net Pay</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left">Status</th>
                    <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {payslips.map((slip, idx) => {
                    const g = Number(slip.grossSalary || slip.grossPay || 0);
                    const n = Number(slip.netSalary || slip.netPay || 0);
                    const d = Number(slip.totalDeductions || slip.deductions || Math.max(0, g - n));
                    return (
                      <tr key={slip.id || idx} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-semibold text-foreground">{slipLabel(slip, idx)}</td>
                        <td className="p-3 text-right text-muted-foreground tabular-nums">{formatInr(g)}</td>
                        <td className="p-3 text-right text-rose-600 dark:text-rose-400 tabular-nums">−{formatInr(d)}</td>
                        <td className="p-3 text-right font-bold text-foreground tabular-nums">{formatInr(n)}</td>
                        <td className="p-3">
                          <HzStatusPill label={String(slip.status || "Paid")} tone="success" />
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="text-xs text-primary"
                            onClick={() => {
                              setSelectedSlipIndex(idx);
                              setActiveTab("slip");
                            }}
                          >
                            View Breakdown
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

      {/* TAB 3: TAX & STATUTORY (HumaniZen 15.3 / India PF, ESI, Form 16) */}
      {activeTab === "statutory" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HzSectionCard
            title="Income Tax & TDS Profile"
            description="Tax regime, annual declarations, and Form 16 readiness"
            actions={
              <Button asChild size="xs" className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs">
                <Link to="/me/payroll/tax">Manage Tax</Link>
              </Button>
            }
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3.5 py-2.5">
                <span className="text-muted-foreground">Active Tax Regime</span>
                <span className="font-semibold text-foreground">{resolvedTaxRegimeLabel}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3.5 py-2.5">
                <span className="text-muted-foreground">YTD Tax Deducted (TDS)</span>
                <span className="font-semibold text-foreground tabular-nums">{formatInr(ytdTax)}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3.5 py-2.5">
                <span className="text-muted-foreground">Form 16 Annual Certificate</span>
                <HzStatusPill label="Available in Statutory Forms" tone="info" showDot={false} />
              </div>
            </div>
          </HzSectionCard>

          <HzSectionCard
            title="PF / ESIC Statutory Contributions"
            description="Social security accounts and downloadable compliance certificates"
            actions={
              <Button asChild variant="outline" size="xs" className="text-xs">
                <Link to="/me/payroll/statutory-forms">Download Forms</Link>
              </Button>
            }
          >
            <div className="space-y-4">
              <HzProgressBar
                label="Provident Fund (Latest Cycle)"
                valueLabel={formatInr(pf)}
                percentage={gross > 0 ? Math.min(100, (pf / gross) * 100 * 5) : 0}
                color={HZ_COLORS.brand}
              />
              <HzProgressBar
                label="ESIC & Professional Tax"
                valueLabel={formatInr(esi + pt)}
                percentage={gross > 0 ? Math.min(100, ((esi + pt) / gross) * 100 * 5) : 0}
                color={HZ_COLORS.cyan}
              />
              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  Statutory Forms Ready
                </span>
                <span className="font-semibold text-foreground">
                  {statutoryFormsList.length > 0 ? `${statutoryFormsList.length} Forms Available` : "PF · ESI · Form 16"}
                </span>
              </div>
            </div>
          </HzSectionCard>
        </div>
      )}

      {/* TAB 4: ALL MODULES */}
      {activeTab === "modules" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((m) => (
            <HzQuickModuleCard key={m.href} {...m} />
          ))}
        </div>
      )}

      {/* HumaniZen 15.4 Ask Payroll Dialog (Submits real ticket to /api/v1/me/tickets) */}
      <Dialog open={askPayrollOpen} onOpenChange={setAskPayrollOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Ask Payroll Team</DialogTitle>
            <DialogDescription>
              Raise a confidential payroll or tax question. A tracked ticket will be routed directly to HR &amp; Payroll.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Topic</Label>
              <Select value={askForm.topic} onValueChange={(v) => setAskForm((p) => ({ ...p, topic: v }))}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Payslip Calculation">Payslip Calculation</SelectItem>
                  <SelectItem value="Tax / TDS Deduction">Tax / TDS Deduction</SelectItem>
                  <SelectItem value="PF / ESIC Contribution">PF / ESIC Contribution</SelectItem>
                  <SelectItem value="Bank Credit / Transfer">Bank Credit / Transfer</SelectItem>
                  <SelectItem value="Form 16 / Statutory Request">Form 16 / Statutory Request</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Subject</Label>
              <Input
                value={askForm.subject}
                onChange={(e) => setAskForm((p) => ({ ...p, subject: e.target.value }))}
                placeholder="e.g., Clarification on overtime or TDS amount"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Details</Label>
              <Textarea
                rows={4}
                value={askForm.description}
                onChange={(e) => setAskForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Include the pay period and specific component you'd like Payroll to verify..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setAskPayrollOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!askForm.subject.trim() || !askForm.description.trim() || askPayrollMutation.isPending}
              onClick={() => askPayrollMutation.mutate()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {askPayrollMutation.isPending ? (
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
              ) : (
                <Send className="size-3.5 mr-1.5" />
              )}
              Send to Payroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HzPageShell>
  );
}
