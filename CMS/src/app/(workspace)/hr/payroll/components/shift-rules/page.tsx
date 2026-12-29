"use client";

import { useEffect, useMemo, useState } from "react";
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
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/system-states";
import {
  HatchedBar,
  PaydeskKpiTile,
  ExplainabilityStrip,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskSettingRow,
  PaydeskStatusDot,
  formatCurrency,
  getCurrencyMeta,
  type HatchedBarTone,
} from "@/components/payroll-ui";
import { toast } from "sonner";

interface ShiftRule {
  id: string;
  name: string;
  version: number;
  isActive: boolean;
  departmentsJson?: string[] | null;
  shiftWindow: string;
  shiftStart: string;
  shiftEnd: string;
  ratePerShift: number;
  monthlyCap?: number | null;
  minDaysWorked: number;
  excludeEmploymentTypes?: string[] | null;
  taxable: boolean;
  includeInPf: boolean;
  includeInBonusBase: boolean;
  prorateByShifts: boolean;
  historyJson?: Array<{ version: number; at: string; ratePerShift: number }> | null;
  updatedAt?: string;
}

interface DepartmentOption {
  id: string;
  name: string;
}

interface RuleDraft {
  id?: string;
  name: string;
  isActive: boolean;
  departmentsJson: string[];
  shiftWindow: string;
  shiftStart: string;
  shiftEnd: string;
  ratePerShift: number;
  monthlyCap: string;
  minDaysWorked: number;
  excludeEmploymentTypes: string[];
  taxable: boolean;
  includeInPf: boolean;
  includeInBonusBase: boolean;
  prorateByShifts: boolean;
}

const SHIFT_PRESETS = [
  { key: "night", label: "Night Shift", window: "22:00–06:00", start: "22:00", end: "06:00", icon: "ph ph-moon-stars" },
  { key: "evening", label: "Evening Shift", window: "14:00–22:00", start: "14:00", end: "22:00", icon: "ph ph-sun-horizon" },
  { key: "early", label: "Early Morning", window: "05:00–09:00", start: "05:00", end: "09:00", icon: "ph ph-sunrise" },
  { key: "weekend", label: "Weekend / Holiday", window: "00:00–23:59", start: "00:00", end: "23:59", icon: "ph ph-calendar-star" },
];

const EXCLUDE_EMPLOYMENT_OPTIONS = [
  { key: "contract", label: "Contract < 1 mo" },
  { key: "intern", label: "Intern / Trainee" },
  { key: "temporary", label: "Temporary" },
  { key: "part_time", label: "Part-Time" },
  { key: "probation", label: "Probation" },
];

const DEFAULT_DRAFT: RuleDraft = {
  name: "Night Shift Allowance",
  isActive: true,
  departmentsJson: [],
  shiftWindow: "night",
  shiftStart: "22:00",
  shiftEnd: "06:00",
  ratePerShift: 350,
  monthlyCap: "6000",
  minDaysWorked: 4,
  excludeEmploymentTypes: ["contract"],
  taxable: true,
  includeInPf: false,
  includeInBonusBase: false,
  prorateByShifts: true,
};

function ruleToDraft(rule: ShiftRule): RuleDraft {
  return {
    id: rule.id,
    name: rule.name || "Night Shift Allowance",
    isActive: rule.isActive !== false,
    departmentsJson: Array.isArray(rule.departmentsJson) ? rule.departmentsJson : [],
    shiftWindow: rule.shiftWindow || "night",
    shiftStart: rule.shiftStart || "22:00",
    shiftEnd: rule.shiftEnd || "06:00",
    ratePerShift: Number(rule.ratePerShift || 0),
    monthlyCap: rule.monthlyCap !== null && rule.monthlyCap !== undefined ? String(rule.monthlyCap) : "",
    minDaysWorked: Number(rule.minDaysWorked || 0),
    excludeEmploymentTypes: Array.isArray(rule.excludeEmploymentTypes) ? rule.excludeEmploymentTypes : [],
    taxable: rule.taxable !== false,
    includeInPf: Boolean(rule.includeInPf),
    includeInBonusBase: Boolean(rule.includeInBonusBase),
    prorateByShifts: rule.prorateByShifts !== false,
  };
}

export default function ShiftAllowanceRulesPage() {
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currencyCode = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const currencyMeta = useMemo(() => getCurrencyMeta(currencyCode), [currencyCode]);

  const [selectedRuleId, setSelectedRuleId] = useState<string | "new">("new");
  const [draft, setDraft] = useState<RuleDraft>(DEFAULT_DRAFT);
  const [deleteTarget, setDeleteTarget] = useState<ShiftRule | null>(null);

  const { data: rules = [], isLoading: isLoadingRules } = useQuery<ShiftRule[]>({
    queryKey: ["paydesk-shift-rules"],
    queryFn: async () => {
      const list = await paydeskApi.getShiftRules();
      return Array.isArray(list) ? list : [];
    },
  });

  const { data: departments = [] } = useQuery<DepartmentOption[]>({
    queryKey: ["hr-departments-for-shift-rules"],
    queryFn: async () => {
      try {
        const res = await api.get<
          DepartmentOption[] | { departments?: DepartmentOption[]; items?: DepartmentOption[]; data?: DepartmentOption[] | { departments?: DepartmentOption[] } }
        >("/hr/organization/departments");
        if (Array.isArray(res)) return res;
        if (Array.isArray(res?.departments)) return res.departments;
        if (Array.isArray(res?.items)) return res.items;
        if (Array.isArray(res?.data)) return res.data;
        if (res?.data && !Array.isArray(res.data) && Array.isArray(res.data.departments)) {
          return res.data.departments;
        }
        return [];
      } catch {
        return [];
      }
    },
  });

  const { data: peopleSummary } = useQuery<any>({
    queryKey: ["paydesk-people-summary-for-shift"],
    queryFn: () => paydeskApi.getPeopleSummaryMetrics(),
    refetchOnWindowFocus: false,
  });

  // Select first saved rule automatically once rules arrive
  useEffect(() => {
    if (rules.length > 0 && selectedRuleId === "new" && !draft.id) {
      const first = rules[0];
      setSelectedRuleId(first.id);
      setDraft(ruleToDraft(first));
    }
  }, [rules, selectedRuleId, draft.id]);

  const previewPayload = useMemo(
    () => ({
      name: draft.name,
      shiftWindow: draft.shiftWindow,
      shiftStart: draft.shiftStart,
      shiftEnd: draft.shiftEnd,
      ratePerShift: Number(draft.ratePerShift) || 0,
      monthlyCap: draft.monthlyCap.trim() ? Number(draft.monthlyCap) : null,
      minDaysWorked: Number(draft.minDaysWorked) || 0,
      departmentsJson: draft.departmentsJson.length > 0 ? draft.departmentsJson : null,
      excludeEmploymentTypes:
        draft.excludeEmploymentTypes.length > 0 ? draft.excludeEmploymentTypes : null,
    }),
    [draft],
  );

  const {
    data: previewData,
    isFetching: isPreviewLoading,
    refetch: refetchPreview,
  } = useQuery<any>({
    queryKey: ["paydesk-shift-rule-preview", previewPayload],
    queryFn: () => paydeskApi.previewShiftRule(previewPayload),
    refetchOnWindowFocus: false,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      paydeskApi.saveShiftRule({
        ...(draft.id ? { id: draft.id } : {}),
        name: draft.name.trim() || "Night Shift Allowance",
        isActive: draft.isActive,
        departmentsJson: draft.departmentsJson.length > 0 ? draft.departmentsJson : null,
        shiftWindow: draft.shiftWindow,
        shiftStart: draft.shiftStart,
        shiftEnd: draft.shiftEnd,
        ratePerShift: Number(draft.ratePerShift) || 0,
        monthlyCap: draft.monthlyCap.trim() ? Number(draft.monthlyCap) : null,
        minDaysWorked: Number(draft.minDaysWorked) || 0,
        excludeEmploymentTypes:
          draft.excludeEmploymentTypes.length > 0 ? draft.excludeEmploymentTypes : null,
        taxable: draft.taxable,
        includeInPf: draft.includeInPf,
        includeInBonusBase: draft.includeInBonusBase,
        prorateByShifts: draft.prorateByShifts,
      }),
    onSuccess: (saved: any) => {
      toast.success(draft.id ? "Shift allowance rule saved (new version logged)." : "Shift allowance rule created.");
      queryClient.invalidateQueries({ queryKey: ["paydesk-shift-rules"] });
      if (saved?.id) {
        setSelectedRuleId(saved.id);
        setDraft(ruleToDraft(saved));
      }
      refetchPreview();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save shift rule."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => paydeskApi.deleteShiftRule(id),
    onSuccess: (_, id) => {
      toast.success("Shift allowance rule deleted.");
      setDeleteTarget(null);
      if (selectedRuleId === id) {
        setSelectedRuleId("new");
        setDraft(DEFAULT_DRAFT);
      }
      queryClient.invalidateQueries({ queryKey: ["paydesk-shift-rules"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete shift rule."),
  });

  const selectedRule = useMemo(
    () => rules.find((r) => r.id === selectedRuleId) || null,
    [rules, selectedRuleId],
  );

  const previewEmployees: Array<{
    employeeId: string;
    employeeCode?: string;
    employeeName: string;
    departmentName: string;
    qualifyingShifts: number;
    amount: number;
    capped: boolean;
  }> = Array.isArray(previewData?.employees) ? previewData.employees : [];

  const totalHeadcount = Math.max(
    previewEmployees.length,
    Number(peopleSummary?.activeEmployees ?? peopleSummary?.totalEmployees ?? peopleSummary?.headcount ?? 0) ||
      Math.max(previewEmployees.length, 1),
  );
  const eligibleCount = Number(previewData?.eligibleEmployeesCount ?? previewEmployees.length);
  const cappedCount = Number(previewData?.cappedCount ?? 0);
  const estimatedTotal = Number(previewData?.estimatedTotalPayout ?? 0);
  const avgPayout = eligibleCount > 0 ? estimatedTotal / eligibleCount : 0;
  const qualificationPct = totalHeadcount > 0 ? Math.round((eligibleCount / totalHeadcount) * 100) : 0;

  // Department breakdown for HatchedBar
  const deptSegments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const emp of previewEmployees) {
      const dept = emp.departmentName || "General";
      counts.set(dept, (counts.get(dept) || 0) + 1);
    }
    const tones: HatchedBarTone[] = ["primary", "success", "amber", "danger", "neutral"];
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, value], idx) => ({
        label,
        value,
        tone: tones[idx % tones.length],
        formattedValue: `${value} staff`,
      }));
  }, [previewEmployees]);

  // Top earners sorted descending
  const topEarners = useMemo(
    () => [...previewEmployees].sort((a, b) => b.amount - a.amount).slice(0, 6),
    [previewEmployees],
  );

  // Plain-language calculation example
  const plainLanguageExample = useMemo(() => {
    const sampleShifts = Math.max(12, Number(draft.minDaysWorked || 0) + 8);
    const rawTotal = sampleShifts * (Number(draft.ratePerShift) || 0);
    const capVal = draft.monthlyCap.trim() ? Number(draft.monthlyCap) : null;
    const finalTotal = capVal && capVal > 0 ? Math.min(rawTotal, capVal) : rawTotal;
    const deptText =
      draft.departmentsJson.length === 0
        ? "any department"
        : departments
            .filter((d) => draft.departmentsJson.includes(d.id))
            .map((d) => d.name)
            .slice(0, 2)
            .join(" / ") || `${draft.departmentsJson.length} selected departments`;

    const preset = SHIFT_PRESETS.find((p) => p.key === draft.shiftWindow);
    const shiftLabel = preset ? preset.label : draft.shiftWindow;

    return `An eligible employee in ${deptText} completing ${sampleShifts} ${shiftLabel.toLowerCase()}s (${draft.shiftStart}–${draft.shiftEnd}) earns ${sampleShifts} × ${formatCurrency(draft.ratePerShift, currencyCode)} = ${formatCurrency(rawTotal, currencyCode)}${
      capVal && rawTotal > capVal
        ? `, capped at ${formatCurrency(capVal, currencyCode)}/mo`
        : capVal
          ? ` (below ${formatCurrency(capVal, currencyCode)}/mo cap)`
          : ""
    } → Net allowance ${formatCurrency(finalTotal, currencyCode)}. ${
      draft.taxable ? "Taxable" : "Tax-exempt"
    } · ${draft.includeInPf ? "Included in PF wage" : "Excluded from PF"} · ${
      draft.prorateByShifts ? "Prorated by shifts" : "Flat entitlement"
    }.`;
  }, [draft, departments, currencyCode]);

  const toggleDept = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      departmentsJson: prev.departmentsJson.includes(id)
        ? prev.departmentsJson.filter((d) => d !== id)
        : [...prev.departmentsJson, id],
    }));
  };

  const toggleExcludeType = (key: string) => {
    setDraft((prev) => ({
      ...prev,
      excludeEmploymentTypes: prev.excludeEmploymentTypes.includes(key)
        ? prev.excludeEmploymentTypes.filter((t) => t !== key)
        : [...prev.excludeEmploymentTypes, key],
    }));
  };

  const historyList = Array.isArray(selectedRule?.historyJson) ? selectedRule.historyJson : [];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Shift Allowance Rules"
        description="Compose declarative IF / AND / THEN PAY / EXCEPT shift pay rules and simulate workforce eligibility in real time."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
              <Link href="/hr/payroll/components">
                <i className="ph ph-arrow-left text-sm" />
                <span>Salary Components</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="soft"
              className="h-9 gap-1.5"
              onClick={() => {
                setSelectedRuleId("new");
                setDraft({ ...DEFAULT_DRAFT, name: `Shift Rule ${rules.length + 1}` });
              }}
            >
              <i className="ph ph-plus text-sm" />
              <span>New Rule</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="h-9 gap-1.5"
            >
              <i className="ph ph-floppy-disk text-sm" />
              <span>{saveMutation.isPending ? "Saving..." : "Save Rule"}</span>
            </Button>
          </div>
        }
      />

      {/* Rule Selector Strip */}
      <Card className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Configured Rules ({rules.length})
          </div>
          {selectedRule && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
              onClick={() => setDeleteTarget(selectedRule)}
            >
              <i className="ph ph-trash text-xs" />
              <span>Delete Rule</span>
            </Button>
          )}
        </div>

        {isLoadingRules ? (
          <div className="text-xs text-muted-foreground py-2">Loading shift allowance rules...</div>
        ) : rules.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border/80 bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
            <span>No saved shift rules yet — configure the builder below and click Save Rule.</span>
            <Badge variant="soft">Draft Mode</Badge>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {rules.map((r) => {
              const active = selectedRuleId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRuleId(r.id);
                    setDraft(ruleToDraft(r));
                  }}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all ${
                    active
                      ? "border-primary bg-primary/10 text-foreground shadow-xs"
                      : "border-border/80 bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  <PaydeskStatusDot status={r.isActive ? "ready" : "hold"} />
                  <div>
                    <div className="font-semibold text-foreground">{r.name}</div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      {formatCurrency(r.ratePerShift, currencyCode)}/shift · v{r.version || 1}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Main 12-Col Rule Builder + Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Visual Rule Builder + Tax/Statutory Treatment */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Visual Rule Builder"
              subtitle="Define who qualifies, which shift windows match, rate caps, and employment exclusions."
              icon="ph ph-git-branch"
              badge={{
                label: selectedRule ? `Version ${selectedRule.version || 1}` : "Unsaved Draft",
                variant: selectedRule ? "soft" : "warning",
              }}
              action={
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Active</span>
                  <Switch
                    checked={draft.isActive}
                    onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, isActive: checked }))}
                    aria-label="Toggle rule active status"
                  />
                </div>
              }
            />

            <CardContent className="p-4 sm:p-5 space-y-4">
              {/* Rule Name */}
              <div className="space-y-1.5">
                <Label htmlFor="rule-name">Rule Name</Label>
                <Input
                  id="rule-name"
                  name="name"
                  value={draft.name}
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g., Night Shift Allowance — Operations"
                />
              </div>

              {/* Clause 1: IF Department */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="soft" className="font-mono text-[11px] tracking-wider">
                    IF
                  </Badge>
                  <span className="text-xs font-semibold text-foreground">
                    Department is any of
                  </span>
                  <span className="text-xs text-muted-foreground">
                    ({draft.departmentsJson.length === 0 ? "All departments" : `${draft.departmentsJson.length} selected`})
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, departmentsJson: [] }))}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      draft.departmentsJson.length === 0
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All Departments
                  </button>
                  {departments.map((dept) => {
                    const selected = draft.departmentsJson.includes(dept.id);
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => toggleDept(dept.id)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                        }`}
                      >
                        {dept.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clause 2: AND Shift Window */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info" className="font-mono text-[11px] tracking-wider">
                    AND
                  </Badge>
                  <span className="text-xs font-semibold text-foreground">
                    Shift window matches
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SHIFT_PRESETS.map((preset) => {
                    const active = draft.shiftWindow === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            shiftWindow: preset.key,
                            shiftStart: preset.start,
                            shiftEnd: preset.end,
                          }))
                        }
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border/80 bg-background text-muted-foreground hover:border-primary/40"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <i className={`${preset.icon} text-primary`} />
                          <span>{preset.label}</span>
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {preset.window}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label htmlFor="shift-start" className="text-xs">
                      Shift Start
                    </Label>
                    <TimeSelect12h
                      id="shift-start"
                      value={draft.shiftStart}
                      onChange={(val) => setDraft((prev) => ({ ...prev, shiftStart: val }))}
                      aria-label="Shift start time"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="shift-end" className="text-xs">
                      Shift End
                    </Label>
                    <TimeSelect12h
                      id="shift-end"
                      value={draft.shiftEnd}
                      onChange={(val) => setDraft((prev) => ({ ...prev, shiftEnd: val }))}
                      aria-label="Shift end time"
                    />
                  </div>
                </div>
              </div>

              {/* Clause 3: THEN PAY */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success" className="font-mono text-[11px] tracking-wider">
                    THEN PAY
                  </Badge>
                  <span className="text-xs font-semibold text-foreground">
                    Allowance rate &amp; monthly ceiling
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="rate-per-shift" className="text-xs">
                      Rate per shift ({currencyMeta.symbol})
                    </Label>
                    <Input
                      id="rate-per-shift"
                      type="number"
                      min="0"
                      step="10"
                      value={draft.ratePerShift}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, ratePerShift: Number(e.target.value) || 0 }))
                      }
                      className="h-9 font-mono text-xs font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="monthly-cap" className="text-xs">
                      Capped at ({currencyMeta.symbol}/mo)
                    </Label>
                    <Input
                      id="monthly-cap"
                      type="number"
                      min="0"
                      step="100"
                      value={draft.monthlyCap}
                      onChange={(e) => setDraft((prev) => ({ ...prev, monthlyCap: e.target.value }))}
                      placeholder="No cap"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="min-days" className="text-xs">
                      AND Shifts worked &ge;
                    </Label>
                    <Input
                      id="min-days"
                      type="number"
                      min="0"
                      max="31"
                      value={draft.minDaysWorked}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, minDaysWorked: Number(e.target.value) || 0 }))
                      }
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Clause 4: EXCEPT Employment */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warning" className="font-mono text-[11px] tracking-wider">
                    EXCEPT
                  </Badge>
                  <span className="text-xs font-semibold text-foreground">
                    Exclude employment types
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {EXCLUDE_EMPLOYMENT_OPTIONS.map((opt) => {
                    const excluded = draft.excludeEmploymentTypes.includes(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleExcludeType(opt.key)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                          excluded
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {excluded ? "Excluded: " : ""}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tax & Statutory Treatment Card */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Tax & Statutory Treatment"
              subtitle="Control how this shift allowance flows into withholding tax, pension wages, and annual bonuses."
              icon="ph ph-scales"
            />
            <div>
              <PaydeskSettingRow
                title="Taxable"
                description="Include shift allowance payout in monthly taxable income for TDS / income tax computation."
                icon="ph ph-receipt"
                checked={draft.taxable}
                onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, taxable: checked }))}
              />
              <PaydeskSettingRow
                title="Include in PF"
                description="Count allowance towards pensionable / EPF statutory wage base."
                icon="ph ph-shield-check"
                checked={draft.includeInPf}
                onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, includeInPf: checked }))}
              />
              <PaydeskSettingRow
                title="Include in Bonus base"
                description="Include shift allowance earnings when computing statutory or performance bonus bases."
                icon="ph ph-trophy"
                checked={draft.includeInBonusBase}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({ ...prev, includeInBonusBase: checked }))
                }
              />
              <PaydeskSettingRow
                title="Prorate by shifts"
                description="Calculate strictly per verified rostered shift rather than paying a flat monthly allowance."
                icon="ph ph-calendar-check"
                checked={draft.prorateByShifts}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({ ...prev, prorateByShifts: checked }))
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-muted/20 px-4 py-3 sm:px-5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetchPreview()}
                disabled={isPreviewLoading}
                className="gap-1.5"
              >
                <i className={`ph ph-arrows-clockwise text-sm ${isPreviewLoading ? "animate-spin" : ""}`} />
                <span>Refresh Live Preview</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="gap-1.5"
              >
                <i className="ph ph-check-circle text-sm" />
                <span>{saveMutation.isPending ? "Saving..." : "Save Rule"}</span>
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Live Qualification Preview, Impact KPIs, Top Earners & Version History */}
        <div className="lg:col-span-5 space-y-5">
          {/* Live Qualification Preview */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Live Qualification Preview"
              subtitle={
                previewData?.periodMonth && previewData?.periodYear
                  ? `Roster period ${String(previewData.periodMonth).padStart(2, "0")}/${previewData.periodYear}`
                  : "Live shift roster evaluation"
              }
              icon="ph ph-users-three"
              badge={{
                label: isPreviewLoading ? "Simulating..." : `${qualificationPct}% qualify`,
                variant: eligibleCount > 0 ? "success" : "soft",
              }}
            />
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-lg font-bold tracking-tight text-foreground tabular-nums">
                  {eligibleCount} of {totalHeadcount} people qualify · {qualificationPct}%
                </div>
                {cappedCount > 0 && (
                  <Badge variant="warning" className="text-[11px]">
                    {cappedCount} capped
                  </Badge>
                )}
              </div>

              {deptSegments.length > 0 ? (
                <HatchedBar
                  height="lg"
                  label="Qualifying employees by department"
                  valueText={`${eligibleCount} people`}
                  segments={deptSegments}
                  showLegend
                />
              ) : (
                <HatchedBar
                  height="md"
                  label="Workforce qualification rate"
                  valueText={`${qualificationPct}%`}
                  percent={qualificationPct}
                  tone="primary"
                />
              )}

              <ExplainabilityStrip
                tone="info"
                compact
                title="Plain-language calculation example"
                description={plainLanguageExample}
              />
            </CardContent>
          </Card>

          {/* Monthly Impact KPIs */}
          <div className="grid grid-cols-3 gap-3">
            <PaydeskKpiTile
              label="People"
              value={eligibleCount}
              benchmark={cappedCount > 0 ? `${cappedCount} at cap` : "No cap hit"}
              isLoading={isPreviewLoading}
            />
            <PaydeskKpiTile
              label="Total"
              value={formatCurrency(estimatedTotal, currencyCode, { compact: true })}
              benchmark="Monthly cost"
              isLoading={isPreviewLoading}
            />
            <PaydeskKpiTile
              label="Avg"
              value={formatCurrency(avgPayout, currencyCode, { compact: true })}
              benchmark="Per person"
              isLoading={isPreviewLoading}
            />
          </div>

          {/* Top Earners List */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Top Earners"
              subtitle="Highest projected shift allowance payouts for the current roster period."
              icon="ph ph-ranking"
              badge={{ label: `${topEarners.length} shown`, variant: "soft" }}
            />
            {topEarners.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  illustration="shifts"
                  title="No qualifying shift rosters yet"
                  description="Assign night or evening shift rosters to employees or relax the department / minimum-shifts filter."
                  className="my-0 border-0 rounded-none bg-transparent"
                />
              </div>
            ) : (
              <div>
                {topEarners.map((emp) => (
                  <PaydeskDetailRow
                    key={emp.employeeId}
                    label={emp.employeeName}
                    subtitle={`${emp.departmentName} · ${emp.qualifyingShifts} qualifying shifts`}
                    chip={
                      emp.capped ? (
                        <Badge variant="warning" className="text-[10px]">
                          Capped
                        </Badge>
                      ) : undefined
                    }
                    value={formatCurrency(emp.amount, currencyCode)}
                  />
                ))}
              </div>
            )}
          </Card>

          {/* Version History Log */}
          <Card className="overflow-hidden">
            <PaydeskCardHeader
              title="Version History"
              subtitle="Audit trail of rate changes and rule revisions."
              icon="ph ph-clock-counter-clockwise"
              badge={{
                label: `${historyList.length || 1} revision${historyList.length === 1 ? "" : "s"}`,
                variant: "soft",
              }}
            />
            {historyList.length === 0 ? (
              <div className="px-4 py-4 text-xs text-muted-foreground">
                Version 1 will be recorded automatically when you save this rule.
              </div>
            ) : (
              <div>
                {[...historyList].reverse().slice(0, 6).map((h, idx) => (
                  <PaydeskDetailRow
                    key={`${h.version}-${idx}`}
                    status={idx === 0 ? "ready" : "hold"}
                    label={`Version ${h.version}`}
                    subtitle={
                      h.at
                        ? new Date(h.at).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })
                        : "Recorded revision"
                    }
                    value={`${formatCurrency(h.ratePerShift, currencyCode)}/shift`}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Delete Rule Confirm Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent variant="modal" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Shift Allowance Rule</DialogTitle>
            <DialogDescription>
              Delete <span className="font-semibold text-foreground">{deleteTarget?.name}</span>?
              Future payroll runs will stop evaluating this shift rule.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete Rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
