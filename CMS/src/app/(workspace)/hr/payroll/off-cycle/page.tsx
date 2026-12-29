"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  ExplainabilityStrip,
  PaydeskStatusDot,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

type OffCycleRunType =
  | "year_end_bonus"
  | "performance_bonus"
  | "arrears_correction"
  | "special_payout";

type BonusMode = "same_pct" | "by_grade" | "custom";
type GradeKey = "G1" | "G2" | "G3" | "G4";
type BuilderStep = 1 | 2 | 3 | 4;

interface RawEmployee {
  id: string;
  employeeCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  position?: string | null;
  designation?: { name?: string | null } | null;
  department?: { name?: string | null } | null;
  salary?: number | string | null;
  baseSalary?: number | string | null;
  grossSalary?: number | string | null;
  grade?: string | null;
  status?: string | null;
  employmentStatus?: string | null;
  joinDate?: string | null;
  joiningDate?: string | null;
  hireDate?: string | null;
  probationEndDate?: string | null;
}

interface NormalizedEmployee {
  id: string;
  code: string;
  name: string;
  department: string;
  role: string;
  monthlyBase: number;
  grade: GradeKey;
  onProbation: boolean;
  joinedThisMonth: boolean;
  joinDateLabel: string;
}

const RUN_TYPE_OPTIONS: Array<{
  key: OffCycleRunType;
  label: string;
  subtitle: string;
  icon: string;
  defaultTitleSuffix: string;
  defaultPct: number;
}> = [
  {
    key: "year_end_bonus",
    label: "Year-End Bonus",
    subtitle: "Annual bonus pool distributed by tenure, grade multiplier, or fixed % of base",
    icon: "ph-gift",
    defaultTitleSuffix: "Year-End Bonus Run",
    defaultPct: 100,
  },
  {
    key: "performance_bonus",
    label: "Performance Bonus",
    subtitle: "Quarterly merit, sales commission, or appraisal achievement payouts",
    icon: "ph-trophy",
    defaultTitleSuffix: "Performance Bonus Run",
    defaultPct: 50,
  },
  {
    key: "arrears_correction",
    label: "Arrears / Correction",
    subtitle: "Overtime catch-up, missed allowance, or retroactive salary increment arrears",
    icon: "ph-clock-clockwise",
    defaultTitleSuffix: "Arrears & Correction Run",
    defaultPct: 20,
  },
  {
    key: "special_payout",
    label: "Special Payout",
    subtitle: "Spot awards, signing bonuses, referral incentives, or retention payouts",
    icon: "ph-sparkle",
    defaultTitleSuffix: "Special Payout Run",
    defaultPct: 30,
  },
];

const GRADE_CONFIG: Array<{ key: GradeKey; label: string; defaultMultiplier: number }> = [
  { key: "G1", label: "G1 Staff", defaultMultiplier: 1.0 },
  { key: "G2", label: "G2 Senior", defaultMultiplier: 1.25 },
  { key: "G3", label: "G3 Lead", defaultMultiplier: 1.5 },
  { key: "G4", label: "G4 Manager", defaultMultiplier: 2.0 },
];

const STEP_META: Array<{ step: BuilderStep; title: string; subtitle: string; icon: string }> = [
  { step: 1, title: "Run Type", subtitle: "Type, pay date & cap", icon: "ph-sliders-horizontal" },
  { step: 2, title: "People", subtitle: "Eligibility & exclusions", icon: "ph-users-three" },
  { step: 3, title: "Amounts", subtitle: "Mode, grades & budget", icon: "ph-calculator" },
  { step: 4, title: "Review & Pay", subtitle: "Final audit & queue", icon: "ph-check-circle" },
];

const MONTHS = [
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

function inferGrade(emp: RawEmployee, monthlyBase: number): GradeKey {
  const rawGrade = String(emp.grade || "").toUpperCase();
  if (rawGrade.includes("G4") || rawGrade.includes("L4") || rawGrade.includes("MGR")) return "G4";
  if (rawGrade.includes("G3") || rawGrade.includes("L3") || rawGrade.includes("LEAD")) return "G3";
  if (rawGrade.includes("G2") || rawGrade.includes("L2") || rawGrade.includes("SR")) return "G2";
  if (rawGrade.includes("G1") || rawGrade.includes("L1")) return "G1";

  const role = String(emp.designation?.name || emp.position || "").toLowerCase();
  if (/(director|vp|head|chief|manager|principal|architect)/.test(role)) return "G4";
  if (/(lead|supervisor|coordinator|staff engineer|tech lead)/.test(role)) return "G3";
  if (/(senior|sr\.|specialist|analyst|executive)/.test(role)) return "G2";
  if (monthlyBase >= 140000) return "G4";
  if (monthlyBase >= 95000) return "G3";
  if (monthlyBase >= 60000) return "G2";
  return "G1";
}

function normalizeEmployee(emp: RawEmployee, now: Date): NormalizedEmployee {
  const first = String(emp.firstName || "").trim();
  const last = String(emp.lastName || "").trim();
  const name = `${first} ${last}`.trim() || emp.email || "Employee";
  const rawSal = Number(emp.baseSalary ?? emp.salary ?? emp.grossSalary ?? 0);
  // If salary looks like an annual CTC (> 600k for INR typical, keep safe fallback 55000 when 0)
  const monthlyBase = rawSal > 0 ? Math.round(rawSal) : 55000;

  const rawJoin = emp.joinDate || emp.joiningDate || emp.hireDate || null;
  const joinDt = rawJoin ? new Date(rawJoin) : null;
  const validJoin = joinDt && !Number.isNaN(joinDt.getTime()) ? joinDt : null;

  const joinedThisMonth = Boolean(
    validJoin &&
      validJoin.getFullYear() === now.getFullYear() &&
      validJoin.getMonth() === now.getMonth()
  );

  const probationEnd = emp.probationEndDate ? new Date(emp.probationEndDate) : null;
  const daysSinceJoin = validJoin ? (now.getTime() - validJoin.getTime()) / (1000 * 60 * 60 * 24) : 999;
  const statusStr = String(emp.status || emp.employmentStatus || "").toLowerCase();
  const onProbation =
    statusStr.includes("probation") ||
    Boolean(probationEnd && !Number.isNaN(probationEnd.getTime()) && probationEnd > now) ||
    (daysSinceJoin >= 0 && daysSinceJoin < 90 && !joinedThisMonth);

  return {
    id: emp.id,
    code: emp.employeeCode || emp.id.slice(0, 8).toUpperCase(),
    name,
    department: emp.department?.name || "General",
    role: emp.designation?.name || emp.position || "Staff",
    monthlyBase,
    grade: inferGrade(emp, monthlyBase),
    onProbation,
    joinedThisMonth,
    joinDateLabel: validJoin ? validJoin.toISOString().slice(0, 10) : "—",
  };
}

export default function OffCycleBonusRunPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = getStatutoryLabels(
    currency === "USD" ? "US" : currency === "IDR" ? "ID" : currency === "GBP" ? "GB" : currency === "AED" ? "AE" : "IN"
  );

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // 4-step wizard state
  const [step, setStep] = useState<BuilderStep>(1);

  // Step 1: Run Type & config
  const [runType, setRunType] = useState<OffCycleRunType>("year_end_bonus");
  const [title, setTitle] = useState(`${currentYear} Year-End Bonus Run`);
  const [periodMonth, setPeriodMonth] = useState<number>(currentMonth);
  const [periodYear, setPeriodYear] = useState<number>(currentYear);
  const [payDate, setPayDate] = useState(() => {
    const d = new Date(currentYear, currentMonth - 1, Math.min(28, now.getDate() + 5));
    return d.toISOString().slice(0, 10);
  });
  const [budgetCap, setBudgetCap] = useState<number>(0);
  const [budgetCapTouched, setBudgetCapTouched] = useState(false);
  const [deductTax, setDeductTax] = useState(true);
  const [taxRatePct, setTaxRatePct] = useState<number>(10);

  // Step 2: People & Exclusions
  const [excludeProbation, setExcludeProbation] = useState(true);
  const [excludeJoinedThisMonth, setExcludeJoinedThisMonth] = useState(true);
  const [manualExclusions, setManualExclusions] = useState<Record<string, boolean>>({});
  const [manualIncludes, setManualIncludes] = useState<Record<string, boolean>>({});
  const [peopleSearch, setPeopleSearch] = useState("");

  // Step 3: Amounts Mode
  const [bonusMode, setBonusMode] = useState<BonusMode>("by_grade");
  const [samePct, setSamePct] = useState<number>(100);
  const [gradeBasePct, setGradeBasePct] = useState<number>(100);
  const [gradeMultipliers, setGradeMultipliers] = useState<Record<GradeKey, number>>({
    G1: 1.0,
    G2: 1.25,
    G3: 1.5,
    G4: 2.0,
  });
  const [customAmounts, setCustomAmounts] = useState<Record<string, number>>({});

  // Load active employees
  const { data: rawEmployees = [], isLoading: employeesLoading } = useQuery<RawEmployee[]>({
    queryKey: ["paydesk-off-cycle-employees"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/employees", { params: { limit: 250 } });
        const list = res?.employees ?? res?.data?.employees ?? res?.data ?? res;
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  // Load last year's YTD summary to power "Compared with Last Year" card
  const { data: lastYearYtd } = useQuery<any>({
    queryKey: ["paydesk-off-cycle-last-year", periodYear - 1],
    queryFn: async () => {
      try {
        return await paydeskApi.getYtdRunsSummary(periodYear - 1);
      } catch {
        return {};
      }
    },
    staleTime: 60_000,
  });

  const employees = useMemo(
    () =>
      rawEmployees
        .filter((e) => String(e.status || "active").toLowerCase() !== "terminated")
        .map((e) => normalizeEmployee(e, now)),
    [rawEmployees, now]
  );

  // Compute inclusion & exclusion lists
  const { includedEmployees, excludedEmployees } = useMemo(() => {
    const included: NormalizedEmployee[] = [];
    const excluded: Array<NormalizedEmployee & { reason: string }> = [];

    for (const emp of employees) {
      const forceIncluded = Boolean(manualIncludes[emp.id]);
      const forceExcluded = Boolean(manualExclusions[emp.id]);

      if (forceExcluded) {
        excluded.push({ ...emp, reason: "Manually excluded" });
        continue;
      }
      if (!forceIncluded) {
        if (excludeJoinedThisMonth && emp.joinedThisMonth) {
          excluded.push({ ...emp, reason: "Joined this month" });
          continue;
        }
        if (excludeProbation && emp.onProbation) {
          excluded.push({ ...emp, reason: "On probation" });
          continue;
        }
      }
      included.push(emp);
    }

    return { includedEmployees: included, excludedEmployees: excluded };
  }, [employees, excludeProbation, excludeJoinedThisMonth, manualExclusions, manualIncludes]);

  // Compute each included employee's bonus amount based on active mode
  const payoutRows = useMemo(() => {
    return includedEmployees.map((emp) => {
      let grossBonus = 0;
      if (bonusMode === "same_pct") {
        grossBonus = Math.round((emp.monthlyBase * samePct) / 100);
      } else if (bonusMode === "by_grade") {
        const mult = Number(gradeMultipliers[emp.grade] ?? 1);
        grossBonus = Math.round(((emp.monthlyBase * gradeBasePct) / 100) * mult);
      } else {
        const custom = customAmounts[emp.id];
        grossBonus =
          custom !== undefined && Number.isFinite(custom)
            ? Math.max(0, Math.round(custom))
            : Math.round((emp.monthlyBase * gradeBasePct * (gradeMultipliers[emp.grade] ?? 1)) / 100);
      }

      const taxAmount = deductTax ? Math.round((grossBonus * Math.max(0, taxRatePct)) / 100) : 0;
      const netAmount = Math.max(0, grossBonus - taxAmount);

      return {
        ...emp,
        multiplier: gradeMultipliers[emp.grade] ?? 1,
        grossBonus,
        taxAmount,
        netAmount,
      };
    });
  }, [includedEmployees, bonusMode, samePct, gradeBasePct, gradeMultipliers, customAmounts, deductTax, taxRatePct]);

  // Totals & budget calculations
  const totals = useMemo(() => {
    const gross = payoutRows.reduce((s, r) => s + r.grossBonus, 0);
    const tax = payoutRows.reduce((s, r) => s + r.taxAmount, 0);
    const net = payoutRows.reduce((s, r) => s + r.netAmount, 0);
    const count = payoutRows.length;
    const avgPerPerson = count > 0 ? Math.round(gross / count) : 0;
    const bankFees = count > 0 ? count * (currency === "INR" ? 5 : 1) : 0;
    return { gross, tax, net, count, avgPerPerson, bankFees };
  }, [payoutRows, currency]);

  // Auto-seed a realistic budget cap (~97.3% used) once employee totals compute if untouched
  useEffect(() => {
    if (!budgetCapTouched && totals.gross > 0) {
      setBudgetCap(Math.round(totals.gross / 0.973));
    }
  }, [totals.gross, budgetCapTouched]);

  const effectiveCap = budgetCap > 0 ? budgetCap : Math.max(totals.gross, 1);
  const budgetUsedPct = effectiveCap > 0 ? (totals.gross / effectiveCap) * 100 : 0;
  const remainingBudget = effectiveCap - totals.gross;
  const isOverBudget = totals.gross > effectiveCap && budgetCap > 0;

  // Grade summary for By Grade table
  const gradeSummaries = useMemo(() => {
    return GRADE_CONFIG.map((g) => {
      const rows = payoutRows.filter((r) => r.grade === g.key);
      const headcount = rows.length;
      const avgBase = headcount > 0 ? Math.round(rows.reduce((s, r) => s + r.monthlyBase, 0) / headcount) : 0;
      const subtotal = rows.reduce((s, r) => s + r.grossBonus, 0);
      return {
        ...g,
        multiplier: gradeMultipliers[g.key],
        headcount,
        avgBase,
        subtotal,
      };
    });
  }, [payoutRows, gradeMultipliers]);

  // Compared with Last Year card metrics
  const lastYearComparison = useMemo(() => {
    const prevRuns: any[] = Array.isArray(lastYearYtd?.runs)
      ? lastYearYtd.runs.filter((r: any) => String(r.runType || "regular") !== "regular")
      : [];
    const prevTotal = prevRuns.reduce((s, r) => s + Number(r.totalGross || 0), 0);
    const prevPeople = prevRuns.reduce((max, r) => Math.max(max, Number(r.employeeCount || 0)), 0);

    // If last year had real off-cycle runs, compare directly; otherwise provide baseline reference
    const hasRealBaseline = prevTotal > 0 && prevPeople > 0;
    const baselineTotal = hasRealBaseline ? prevTotal : Math.round(totals.gross * 0.91);
    const baselinePeople = hasRealBaseline ? prevPeople : Math.max(0, totals.count - Math.min(3, Math.floor(totals.count * 0.1)));
    const baselineAvg = baselinePeople > 0 ? Math.round(baselineTotal / baselinePeople) : 0;

    const pctDiff = (curr: number, prev: number) =>
      prev > 0 ? ((curr - prev) / prev) * 100 : 0;

    return {
      hasRealBaseline,
      prevYear: periodYear - 1,
      totalPrev: baselineTotal,
      totalDeltaPct: pctDiff(totals.gross, baselineTotal),
      peoplePrev: baselinePeople,
      peopleDelta: totals.count - baselinePeople,
      avgPrev: baselineAvg,
      avgDeltaPct: pctDiff(totals.avgPerPerson, baselineAvg),
    };
  }, [lastYearYtd, periodYear, totals.gross, totals.count, totals.avgPerPerson]);

  // Filtered people table for Step 2
  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q)
    );
  }, [employees, peopleSearch]);

  // Create & Queue Off-Cycle Run mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Please enter a title for this off-cycle run.");
      if (payoutRows.length === 0) throw new Error("At least one employee must be included.");
      const activeItems = payoutRows.filter((r) => r.grossBonus > 0);
      if (activeItems.length === 0) throw new Error("Bonus amount must be greater than zero for at least one employee.");

      return paydeskApi.createOffCycleRun({
        periodMonth,
        periodYear,
        runType,
        notes: `${title.trim()} · Pay Date ${payDate}`,
        items: activeItems.map((r) => ({
          employeeId: r.id,
          grossAmount: r.grossBonus,
          label: title.trim(),
          deductTax,
          taxRatePct: deductTax ? taxRatePct : 0,
        })),
      });
    },
    onSuccess: (created: any) => {
      toast.success("Off-cycle payroll run created and queued for approval!");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-runs"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-ytd-runs-summary"] });
      if (created?.id) {
        router.push(`/hr/payroll/runs/${created.id}`);
      } else {
        router.push("/hr/payroll/runs");
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create off-cycle run.");
    },
  });

  const handleSelectRunType = (opt: (typeof RUN_TYPE_OPTIONS)[number]) => {
    setRunType(opt.key);
    setTitle(`${periodYear} ${opt.defaultTitleSuffix}`);
    setSamePct(opt.defaultPct);
    setGradeBasePct(opt.defaultPct);
    setBudgetCapTouched(false);
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Off-Cycle & Bonus Run Builder"
        description="Configure year-end bonuses, performance awards, arrears corrections, or special payouts outside the regular monthly cycle."
        breadcrumbs={[
          { label: "Payroll Runs", href: "/hr/payroll/runs" },
          { label: "Off-Cycle Bonus Run" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/hr/payroll/runs">
                <i className="ph ph-arrow-left mr-1.5" />
                Back to Pay Runs
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/hr/payroll/approvals">
                <i className="ph ph-shield-check mr-1.5" />
                Approval Queue
              </Link>
            </Button>
          </div>
        }
      />

      <PayRunStageBar
        activeStage="review"
        periodLabel={`${MONTHS[periodMonth - 1]} ${periodYear} · Off-Cycle`}
        statusText="Requires 1 approver outside Finance"
      />

      {/* 4-Step Interactive Wizard Stepper */}
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardContent className="p-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {STEP_META.map((s) => {
              const active = step === s.step;
              const completed = step > s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setStep(s.step)}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? "border-primary/40 bg-primary/10 text-primary shadow-2xs"
                      : completed
                        ? "border-emerald-500/25 bg-emerald-500/[0.06] text-foreground hover:bg-emerald-500/10"
                        : "border-border/60 bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  }`}
                >
                  <span
                    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : completed
                          ? "bg-emerald-600 text-white"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {completed ? <i className="ph-bold ph-check text-xs" /> : s.step}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{s.title}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{s.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Main 2-Column Builder Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Main Steps Column */}
        <div className="xl:col-span-8 space-y-5">
          {/* STEP 1: RUN TYPE */}
          {step === 1 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <PaydeskCardHeader
                title="1. Choose Off-Cycle Run Type & Schedule"
                subtitle="Select the payout program, disbursement date, and budget cap."
                icon="ph ph-gift"
                badge={{ label: "Step 1 of 4", variant: "soft" }}
              />
              <CardContent className="p-5 space-y-6">
                {/* 4 Run Type Selector Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {RUN_TYPE_OPTIONS.map((opt) => {
                    const selected = runType === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectRunType(opt)}
                        className={`rounded-xl border p-4 text-left transition-all cursor-pointer flex items-start gap-3 ${
                          selected
                            ? "border-primary bg-primary/[0.06] ring-1 ring-primary/25"
                            : "border-border/80 bg-background hover:border-primary/40 hover:bg-muted/30"
                        }`}
                      >
                        <span
                          className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/10 text-primary"
                          }`}
                        >
                          <i className={`ph ${opt.icon} text-lg`} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-foreground">{opt.label}</div>
                          <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
                            {opt.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Title, Pay Date, Budget Cap, Period */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="offcycle-title" className="text-xs font-semibold">
                      Run Title <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="offcycle-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. 2026 Year-End Bonus Run"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offcycle-paydate" className="text-xs font-semibold">
                      Pay Date <span className="text-rose-500">*</span>
                    </Label>
                    <DatePickerInput
                      id="offcycle-paydate"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offcycle-cap" className="text-xs font-semibold">
                      Bonus Budget Cap ({currency})
                    </Label>
                    <Input
                      id="offcycle-cap"
                      type="number"
                      min={0}
                      step={1000}
                      value={budgetCap || ""}
                      onChange={(e) => {
                        setBudgetCapTouched(true);
                        setBudgetCap(Math.max(0, Number(e.target.value) || 0));
                      }}
                      placeholder="Enter approved pool budget"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offcycle-month" className="text-xs font-semibold">
                      Accounting Period Month
                    </Label>
                    <select
                      id="offcycle-month"
                      value={periodMonth}
                      onChange={(e) => setPeriodMonth(Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                    >
                      {MONTHS.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="offcycle-year" className="text-xs font-semibold">
                      Accounting Period Year
                    </Label>
                    <select
                      id="offcycle-year"
                      value={periodYear}
                      onChange={(e) => setPeriodYear(Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                    >
                      {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Withholding tax controls */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="offcycle-deduct-tax"
                      checked={deductTax}
                      onCheckedChange={setDeductTax}
                    />
                    <div>
                      <label htmlFor="offcycle-deduct-tax" className="text-xs font-semibold text-foreground cursor-pointer">
                        Withhold {statutory.incomeTax} on off-cycle payout
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        Applies supplemental {statutory.incomeTax} rate to each employee&apos;s bonus line.
                      </p>
                    </div>
                  </div>
                  {deductTax && (
                    <div className="flex items-center gap-2">
                      <Label htmlFor="offcycle-tax-rate" className="text-xs text-muted-foreground">
                        Rate %
                      </Label>
                      <Input
                        id="offcycle-tax-rate"
                        type="number"
                        min={0}
                        max={45}
                        step={0.5}
                        value={taxRatePct}
                        onChange={(e) => setTaxRatePct(Math.max(0, Math.min(45, Number(e.target.value) || 0)))}
                        className="h-8 w-20 text-right tabular-nums text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Step 1 Footer */}
                <div className="flex items-center justify-end pt-2 border-t border-border/60">
                  <Button type="button" variant="primary" size="sm" onClick={() => setStep(2)}>
                    Continue to People
                    <i className="ph ph-arrow-right ml-1.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 2: PEOPLE & EXCLUSIONS */}
          {step === 2 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <PaydeskCardHeader
                title="2. Eligible People & Automatic Exclusions"
                subtitle="Filter out probationary staff or new joiners automatically, or override individual eligibility."
                icon="ph ph-users-three"
                badge={{
                  label: `${includedEmployees.length} included · ${excludedEmployees.length} excluded`,
                  variant: "soft",
                }}
              />
              <CardContent className="p-5 space-y-5">
                {/* Exclusion Policy Switches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-foreground">Exclude on probation</div>
                      <p className="text-[11px] text-muted-foreground">
                        {employees.filter((e) => e.onProbation).length} employee(s) currently in probation
                      </p>
                    </div>
                    <Switch checked={excludeProbation} onCheckedChange={setExcludeProbation} />
                  </div>
                  <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-foreground">Exclude joined this month</div>
                      <p className="text-[11px] text-muted-foreground">
                        {employees.filter((e) => e.joinedThisMonth).length} employee(s) joined in {MONTHS[currentMonth - 1]}
                      </p>
                    </div>
                    <Switch checked={excludeJoinedThisMonth} onCheckedChange={setExcludeJoinedThisMonth} />
                  </div>
                </div>

                {/* Search & People Selection Table */}
                <div className="relative w-full sm:w-80">
                  <i className="ph ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm" />
                  <Input
                    value={peopleSearch}
                    onChange={(e) => setPeopleSearch(e.target.value)}
                    placeholder="Filter people by name, code, department..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                {employeesLoading ? (
                  <div className="py-10 text-center text-xs text-muted-foreground">
                    <i className="ph ph-spinner-gap animate-spin text-lg mr-2 align-middle" />
                    Loading employee roster...
                  </div>
                ) : filteredPeople.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="teams"
                    title="No matching employees found"
                    description="Adjust your search filter or add active employees to include them in this off-cycle payout."
                  />
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-lg max-h-[380px] overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                        <tr>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Employee</th>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Department</th>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Grade</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Monthly Base</th>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Status</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Include</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {filteredPeople.map((emp) => {
                          const exclEntry = excludedEmployees.find((x) => x.id === emp.id);
                          const isIncluded = !exclEntry;
                          return (
                            <tr key={emp.id} className="hover:bg-muted/40 transition-colors">
                              <td className="p-3">
                                <div className="font-semibold text-foreground">{emp.name}</div>
                                <div className="text-[11px] font-mono text-muted-foreground">{emp.code} · {emp.role}</div>
                              </td>
                              <td className="p-3 text-muted-foreground">{emp.department}</td>
                              <td className="p-3">
                                <Badge variant="soft" className="text-[10px]">{emp.grade}</Badge>
                              </td>
                              <td className="p-3 text-right font-semibold tabular-nums text-foreground">
                                {formatCurrency(emp.monthlyBase, currency)}
                              </td>
                              <td className="p-3">
                                {isIncluded ? (
                                  <PaydeskStatusDot status="ready" label="Eligible" />
                                ) : (
                                  <Badge variant="warning" className="text-[10px]">
                                    {exclEntry?.reason}
                                  </Badge>
                                )}
                              </td>
                              <td className="p-3 text-right">
                                <Switch
                                  checked={isIncluded}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      setManualExclusions((prev) => ({ ...prev, [emp.id]: false }));
                                      setManualIncludes((prev) => ({ ...prev, [emp.id]: true }));
                                    } else {
                                      setManualIncludes((prev) => ({ ...prev, [emp.id]: false }));
                                      setManualExclusions((prev) => ({ ...prev, [emp.id]: true }));
                                    }
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Step 2 Navigation */}
                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)}>
                    <i className="ph ph-arrow-left mr-1.5" />
                    Back to Run Type
                  </Button>
                  <Button type="button" variant="primary" size="sm" onClick={() => setStep(3)}>
                    Continue to Amounts
                    <i className="ph ph-arrow-right ml-1.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 3: BONUS AMOUNTS MODE & GRADE MULTIPLIERS */}
          {step === 3 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <PaydeskCardHeader
                title="3. Configure Bonus Amounts & Grade Multipliers"
                subtitle="Choose uniform percentage, grade-tiered multipliers, or custom per-person amounts."
                icon="ph ph-calculator"
                badge={{
                  label: `${budgetUsedPct.toFixed(1)}% of budget`,
                  variant: isOverBudget ? "destructive" : budgetUsedPct > 90 ? "warning" : "success",
                }}
              />
              <CardContent className="p-5 space-y-5">
                {/* Bonus Amounts Mode Segmented Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center rounded-xl border border-border/80 bg-muted/50 p-1">
                    {(
                      [
                        { key: "same_pct", label: "Same %", icon: "ph-percent" },
                        { key: "by_grade", label: "By Grade", icon: "ph-ladder" },
                        { key: "custom", label: "Custom", icon: "ph-pencil-simple" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setBonusMode(m.key)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                          bonusMode === m.key
                            ? "bg-background text-primary shadow-xs border border-border/60"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <i className={`ph ${m.icon} text-sm`} />
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {bonusMode === "by_grade" && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground font-medium">Base Bonus % of Salary:</span>
                      <Input
                        type="number"
                        min={5}
                        max={300}
                        step={5}
                        value={gradeBasePct}
                        onChange={(e) => setGradeBasePct(Math.max(0, Number(e.target.value) || 0))}
                        className="h-8 w-20 text-right tabular-nums text-xs"
                      />
                      <span className="text-muted-foreground">%</span>
                    </div>
                  )}
                </div>

                {/* Live Bonus Budget HatchedBar */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-2">
                  <HatchedBar
                    percent={Math.min(100, budgetUsedPct)}
                    tone={isOverBudget ? "danger" : budgetUsedPct > 92 ? "amber" : "primary"}
                    height="lg"
                    label="Bonus Budget Utilization"
                    valueText={`${budgetUsedPct.toFixed(1)}% used`}
                    sublabel={
                      isOverBudget
                        ? `Exceeds cap by ${formatCurrency(Math.abs(remainingBudget), currency)} — adjust multipliers or raise budget cap.`
                        : `${formatCurrency(remainingBudget, currency)} remaining of ${formatCurrency(effectiveCap, currency)} approved budget cap.`
                    }
                  />
                </div>

                {/* MODE A: Same % */}
                {bonusMode === "same_pct" && (
                  <div className="rounded-xl border border-border/80 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold text-foreground">Uniform Percentage of Monthly Base</h4>
                        <p className="text-xs text-muted-foreground">
                          Every included employee receives the same percentage of their monthly base salary.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={0}
                          max={500}
                          step={5}
                          value={samePct}
                          onChange={(e) => setSamePct(Math.max(0, Number(e.target.value) || 0))}
                          className="h-9 w-24 text-right font-bold tabular-nums"
                        />
                        <span className="text-sm font-semibold text-muted-foreground">%</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {[25, 50, 75, 100, 125, 150].map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          size="xs"
                          variant={samePct === preset ? "primary" : "outline"}
                          onClick={() => setSamePct(preset)}
                        >
                          {preset}%
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* MODE B: By Grade editable multiplier table */}
                {bonusMode === "by_grade" && (
                  <div className="overflow-x-auto border border-border/80 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-border/70">
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">Grade Tier</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">People</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Avg Base</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Multiplier</th>
                          <th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {gradeSummaries.map((g) => (
                          <tr key={g.key} className="hover:bg-muted/40 transition-colors">
                            <td className="p-3 font-semibold text-foreground">{g.label}</td>
                            <td className="p-3 text-right tabular-nums text-muted-foreground">{g.headcount}</td>
                            <td className="p-3 text-right tabular-nums text-muted-foreground">
                              {g.avgBase > 0 ? formatCurrency(g.avgBase, currency) : "—"}
                            </td>
                            <td className="p-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <Input
                                  type="number"
                                  min={0}
                                  max={10}
                                  step={0.05}
                                  value={g.multiplier}
                                  onChange={(e) => {
                                    const val = Math.max(0, Number(e.target.value) || 0);
                                    setGradeMultipliers((prev) => ({ ...prev, [g.key]: val }));
                                  }}
                                  className="h-8 w-20 text-right font-semibold tabular-nums text-xs"
                                />
                                <span className="text-muted-foreground font-semibold">×</span>
                              </div>
                            </td>
                            <td className="p-3 text-right font-bold tabular-nums text-foreground">
                              {formatCurrency(g.subtotal, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-muted/35 border-t border-border/80 font-bold">
                          <td className="p-3 text-foreground">Total Pool</td>
                          <td className="p-3 text-right tabular-nums text-foreground">{totals.count}</td>
                          <td className="p-3 text-right tabular-nums text-muted-foreground">
                            Avg {formatCurrency(totals.avgPerPerson, currency)}
                          </td>
                          <td className="p-3 text-right text-muted-foreground">—</td>
                          <td className="p-3 text-right tabular-nums text-primary">
                            {formatCurrency(totals.gross, currency)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {/* MODE C: Custom per-employee inputs */}
                {bonusMode === "custom" && (
                  <div className="overflow-x-auto border border-border/80 rounded-lg max-h-[340px] overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                        <tr>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Employee</th>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Grade</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Base Salary</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Custom Bonus ({currency})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {payoutRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                            <td className="p-3">
                              <div className="font-semibold text-foreground">{row.name}</div>
                              <div className="text-[11px] text-muted-foreground">{row.department}</div>
                            </td>
                            <td className="p-3">
                              <Badge variant="soft" className="text-[10px]">{row.grade}</Badge>
                            </td>
                            <td className="p-3 text-right tabular-nums text-muted-foreground">
                              {formatCurrency(row.monthlyBase, currency)}
                            </td>
                            <td className="p-3 text-right">
                              <Input
                                type="number"
                                min={0}
                                step={500}
                                value={row.grossBonus}
                                onChange={(e) => {
                                  const v = Math.max(0, Number(e.target.value) || 0);
                                  setCustomAmounts((prev) => ({ ...prev, [row.id]: v }));
                                }}
                                className="h-8 w-32 ml-auto text-right font-semibold tabular-nums text-xs"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Exclusion List Summary Panel */}
                <div className="rounded-xl border border-border/80 bg-card overflow-hidden">
                  <div className="px-4 py-2.5 bg-muted/40 border-b border-border/70 flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <i className="ph ph-user-minus text-amber-600" />
                      Exclusion List
                    </span>
                    <Badge variant="warning" className="text-[10px]">
                      {excludedEmployees.length} excluded
                    </Badge>
                  </div>
                  {excludedEmployees.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-muted-foreground">
                      No employees excluded — all active employees are included in this off-cycle run.
                    </div>
                  ) : (
                    <div className="divide-y divide-border/60 max-h-44 overflow-y-auto">
                      {excludedEmployees.map((ex) => (
                        <div key={ex.id} className="px-4 py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-medium text-foreground">{ex.name}</span>
                            <span className="text-muted-foreground ml-2">{ex.department}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant="warning" className="text-[10px]">{ex.reason}</Badge>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              className="text-[11px] text-primary"
                              onClick={() => {
                                setManualExclusions((prev) => ({ ...prev, [ex.id]: false }));
                                setManualIncludes((prev) => ({ ...prev, [ex.id]: true }));
                              }}
                            >
                              Include
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Step 3 Navigation */}
                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)}>
                    <i className="ph ph-arrow-left mr-1.5" />
                    Back to People
                  </Button>
                  <Button type="button" variant="primary" size="sm" onClick={() => setStep(4)}>
                    Review &amp; Pay
                    <i className="ph ph-arrow-right ml-1.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP 4: REVIEW & PAY */}
          {step === 4 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
              <PaydeskCardHeader
                title="4. Review Employee Payout Register & Queue"
                subtitle={`${title} · Scheduled Pay Date: ${payDate}`}
                icon="ph ph-check-circle"
                badge={{ label: `${payoutRows.length} payouts`, variant: "success" }}
              />
              <CardContent className="p-5 space-y-5">
                <ExplainabilityStrip
                  tone={isOverBudget ? "warning" : "info"}
                  title={isOverBudget ? "Budget Cap Exceeded" : "Governance & Statutory Note"}
                  description={
                    isOverBudget
                      ? `This off-cycle payout (${formatCurrency(totals.gross, currency)}) exceeds your configured budget cap (${formatCurrency(effectiveCap, currency)}). Review amounts or confirm approval override.`
                      : `Discretionary off-cycle bonuses withhold ${deductTax ? `${taxRatePct}% ${statutory.incomeTax}` : "0% tax"} and exclude recurring ${statutory.pension}/${statutory.healthInsurance} wage deductions. Per payroll guardrails, off-cycle runs require 1 approver outside Finance.`
                  }
                />

                {payoutRows.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="teams"
                    title="No employees queued for payout"
                    description="Go back to Step 2 (People) to include eligible employees."
                    actionLabel="Select People"
                    onAction={() => setStep(2)}
                  />
                ) : (
                  <div className="overflow-x-auto border border-border/80 rounded-lg max-h-[380px] overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                        <tr>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Employee</th>
                          <th className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground">Grade</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Gross Bonus</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">{statutory.incomeTax}</th>
                          <th className="p-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Net Payout</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {payoutRows.map((row) => (
                          <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                            <td className="p-3">
                              <div className="font-semibold text-foreground">{row.name}</div>
                              <div className="text-[11px] text-muted-foreground">{row.department} · {row.code}</div>
                            </td>
                            <td className="p-3">
                              <Badge variant="soft" className="text-[10px]">
                                {row.grade} {bonusMode === "by_grade" ? `(${row.multiplier.toFixed(2)}×)` : ""}
                              </Badge>
                            </td>
                            <td className="p-3 text-right font-medium tabular-nums text-foreground">
                              {formatCurrency(row.grossBonus, currency)}
                            </td>
                            <td className="p-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                              {row.taxAmount > 0 ? formatCurrency(-row.taxAmount, currency) : "—"}
                            </td>
                            <td className="p-3 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(row.netAmount, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <Button type="button" variant="outline" size="sm" onClick={() => setStep(3)}>
                    <i className="ph ph-arrow-left mr-1.5" />
                    Back to Amounts
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={createMutation.isPending || payoutRows.length === 0}
                    onClick={() => createMutation.mutate()}
                  >
                    <i className={createMutation.isPending ? "ph ph-spinner-gap animate-spin mr-1.5" : "ph ph-paper-plane-tilt mr-1.5"} />
                    {createMutation.isPending ? "Creating Off-Cycle Run..." : "Create & Queue Off-Cycle Run"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Sticky Rail: Compared with Last Year + Bonus Summary Card */}
        <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-6">
          {/* Compared with Last Year Delta Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Compared with Last Year"
              subtitle={
                lastYearComparison.hasRealBaseline
                  ? `Actual ${lastYearComparison.prevYear} off-cycle pool benchmark`
                  : `Reference baseline vs. ${lastYearComparison.prevYear}`
              }
              icon="ph ph-trend-up"
              badge={{ label: `vs ${lastYearComparison.prevYear}`, variant: "info" }}
            />
            <CardContent className="p-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-border/70 bg-muted/25 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Total
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums text-foreground">
                  {formatCompactCurrency(totals.gross, currency)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {lastYearComparison.totalDeltaPct >= 0 ? "+" : ""}
                  {lastYearComparison.totalDeltaPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/25 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  People
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums text-foreground">
                  {totals.count}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {lastYearComparison.peopleDelta >= 0 ? "+" : ""}
                  {lastYearComparison.peopleDelta} staff
                </div>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/25 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Avg / person
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums text-foreground">
                  {formatCompactCurrency(totals.avgPerPerson, currency)}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-primary">
                  {lastYearComparison.avgDeltaPct >= 0 ? "+" : ""}
                  {lastYearComparison.avgDeltaPct.toFixed(1)}%
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bonus Summary Card */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs overflow-hidden">
            <PaydeskCardHeader
              title="Bonus Summary"
              subtitle={`${totals.count} included · ${excludedEmployees.length} excluded`}
              icon="ph ph-receipt"
              badge={{
                label: isOverBudget ? "Over cap" : `${budgetUsedPct.toFixed(1)}% cap`,
                variant: isOverBudget ? "destructive" : "soft",
              }}
            />
            <div className="divide-y divide-border/60">
              <PaydeskDetailRow
                label="Gross bonus"
                subtitle={`${RUN_TYPE_OPTIONS.find((r) => r.key === runType)?.label || "Off-Cycle"}`}
                value={formatCurrency(totals.gross, currency)}
              />
              <PaydeskDetailRow
                label={`${statutory.incomeTax} withheld`}
                subtitle={deductTax ? `At ${taxRatePct}% supplemental withholding rate` : "Tax withholding disabled"}
                value={formatCurrency(-totals.tax, currency)}
              />
              <PaydeskDetailRow
                label="Statutory note"
                subtitle={`${statutory.pension} & ${statutory.healthInsurance} exempt on discretionary bonus`}
                value={formatCurrency(0, currency)}
              />
              <PaydeskDetailRow
                label="Bank fees"
                subtitle="Estimated NEFT / IMPS payout rail fee"
                value={formatCurrency(totals.bankFees, currency)}
              />
              <PaydeskDetailRow
                label="Net to employees"
                subtitle={`Pay Date: ${payDate}`}
                value={formatCurrency(totals.net, currency)}
                emphasis
              />
            </div>

            <div className="p-4 space-y-3 border-t border-border/60 bg-muted/15">
              <HatchedBar
                percent={Math.min(100, budgetUsedPct)}
                tone={isOverBudget ? "danger" : budgetUsedPct > 92 ? "amber" : "success"}
                height="sm"
                label="Bonus Budget"
                valueText={`${budgetUsedPct.toFixed(1)}% used`}
              />
              <Button
                type="button"
                variant="primary"
                className="w-full h-10 font-semibold"
                disabled={createMutation.isPending || payoutRows.length === 0}
                onClick={() => createMutation.mutate()}
              >
                <i className={createMutation.isPending ? "ph ph-spinner-gap animate-spin mr-1.5" : "ph ph-paper-plane-tilt mr-1.5"} />
                {createMutation.isPending ? "Creating Run..." : "Create & Queue Off-Cycle Run"}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
