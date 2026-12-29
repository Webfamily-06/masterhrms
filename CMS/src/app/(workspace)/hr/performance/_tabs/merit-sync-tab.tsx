"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react";

const API_BASE = "/api/hr/performance/merit-sync";

function formatInr(amount: number) {
  return `₹${Math.round(Number(amount || 0)).toLocaleString("en-IN")}`;
}

export default function HrMeritSyncTab() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<any>({
    queryKey: ["hr-merit-sync-proposals"],
    queryFn: async () => {
      const res: any = await api.get(`${API_BASE}/proposals`);
      return res?.data || res;
    },
  });

  const [bands, setBands] = useState<Array<{ rating: number; label: string; incrementPercent: number }>>([]);
  const [budgetCapAmount, setBudgetCapAmount] = useState<string>("0");
  const [budgetCapPercent, setBudgetCapPercent] = useState<string>("12");

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [pctOverrides, setPctOverrides] = useState<Record<string, string>>({});
  const [effectiveDate, setEffectiveDate] = useState(() => {
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1, 1);
    return nextMonth.toISOString().slice(0, 10);
  });
  const [remarks, setRemarks] = useState("Annual Appraisal Merit Increment");

  useEffect(() => {
    if (data?.matrix) {
      setBands(data.matrix.bands || []);
      setBudgetCapAmount(String(data.matrix.budgetCapAmount ?? 0));
      setBudgetCapPercent(String(data.matrix.budgetCapPercent ?? 12));
    }
    if (Array.isArray(data?.proposals)) {
      const initialSel: Record<string, boolean> = {};
      for (const p of data.proposals) {
        if (p.currentAnnualCtc > 0) initialSel[p.employeeId] = true;
      }
      setSelectedIds(initialSel);
    }
  }, [data]);

  const proposals: any[] = data?.proposals || [];
  const appliedBatches: any[] = data?.appliedBatches || [];

  const liveSimulation = useMemo(() => {
    const selected = proposals.filter((p) => selectedIds[p.employeeId] && p.currentAnnualCtc > 0);
    let totalCurrentAnnual = 0;
    let totalAnnualDelta = 0;
    let totalMonthlyDelta = 0;

    const rows = selected.map((p) => {
      const overrideVal = pctOverrides[p.employeeId];
      const pct =
        overrideVal !== undefined && overrideVal !== "" && Number.isFinite(Number(overrideVal))
          ? Number(overrideVal)
          : Number(p.recommendedIncrementPercent || 0);
      const annualDelta = Math.round(((p.currentAnnualCtc * pct) / 100) * 100) / 100;
      const newAnnual = Math.round((p.currentAnnualCtc + annualDelta) * 100) / 100;
      const monthlyDelta = Math.round((annualDelta / 12) * 100) / 100;

      totalCurrentAnnual += p.currentAnnualCtc;
      totalAnnualDelta += annualDelta;
      totalMonthlyDelta += monthlyDelta;

      return { ...p, appliedPct: pct, appliedAnnualDelta: annualDelta, appliedNewAnnual: newAnnual, appliedMonthlyDelta: monthlyDelta };
    });

    const amtCap = Number(budgetCapAmount || 0);
    const pctCapNum = Number(budgetCapPercent || 0);
    const pctCapAmt = pctCapNum > 0 && totalCurrentAnnual > 0 ? (totalCurrentAnnual * pctCapNum) / 100 : 0;
    const effectiveCap =
      amtCap > 0 && pctCapAmt > 0 ? Math.min(amtCap, pctCapAmt) : amtCap > 0 ? amtCap : pctCapAmt > 0 ? pctCapAmt : null;
    const withinBudget = effectiveCap === null || totalAnnualDelta <= effectiveCap;
    const utilization = effectiveCap && effectiveCap > 0 ? Math.min(100, Math.round((totalAnnualDelta / effectiveCap) * 100)) : 0;

    return {
      rows,
      totalCurrentAnnual,
      totalAnnualDelta,
      totalMonthlyDelta,
      effectiveCap,
      withinBudget,
      overBudgetBy: effectiveCap !== null && !withinBudget ? totalAnnualDelta - effectiveCap : 0,
      utilization,
    };
  }, [proposals, selectedIds, pctOverrides, budgetCapAmount, budgetCapPercent]);

  const saveMatrixMutation = useMutation({
    mutationFn: async () =>
      api.put(`${API_BASE}/matrix`, {
        bands,
        budgetCapAmount: Number(budgetCapAmount || 0),
        budgetCapPercent: Number(budgetCapPercent || 0),
      }),
    onSuccess: () => {
      toast.success("Merit increment matrix & budget cap updated.");
      queryClient.invalidateQueries({ queryKey: ["hr-merit-sync-proposals"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to save matrix"),
  });

  const applyMeritMutation = useMutation({
    mutationFn: async () => {
      const payloadProposals = liveSimulation.rows.map((r) => ({
        employeeId: r.employeeId,
        incrementPercent: r.appliedPct,
        rating: r.rating,
      }));
      const res: any = await api.post(`${API_BASE}/apply`, {
        effectiveDate,
        remarks,
        proposals: payloadProposals,
      });
      return res?.data || res;
    },
    onSuccess: (res: any) => {
      const count = res?.batch?.employeeCount || liveSimulation.rows.length;
      toast.success(
        `Applied ${count} effective-dated salary revision(s) starting ${effectiveDate}. Active published payslips untouched.`
      );
      queryClient.invalidateQueries({ queryKey: ["hr-merit-sync-proposals"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.error || e?.message || "Failed to apply merit sync"),
  });

  if (error) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="p-6 text-sm text-destructive">
          Access denied or failed to load Appraisal Merit Sync. HR Admin or Payroll Manager permissions are required.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Appraised Employees Selected</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {liveSimulation.rows.length} <span className="text-sm font-normal text-muted-foreground">/ {proposals.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Current Annual CTC: {formatInr(liveSimulation.totalCurrentAnnual)}
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Recommended Annual Delta</CardDescription>
            <CardTitle className="text-2xl font-bold text-primary">
              +{formatInr(liveSimulation.totalAnnualDelta)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Avg hike:{" "}
            {liveSimulation.totalCurrentAnnual > 0
              ? ((liveSimulation.totalAnnualDelta / liveSimulation.totalCurrentAnnual) * 100).toFixed(2)
              : "0.00"}
            %
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Monthly Payroll Impact</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              +{formatInr(liveSimulation.totalMonthlyDelta)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Per-month increment from {effectiveDate}
          </CardContent>
        </Card>

        <Card className={`border-border/80 ${!liveSimulation.withinBudget ? "border-destructive/60 bg-destructive/5" : ""}`}>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs flex items-center justify-between">
              <span>Budget Cap Guardrail</span>
              {liveSimulation.withinBudget ? (
                <Badge variant="success" className="text-[10px]">Within Cap</Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px]">Over Cap</Badge>
              )}
            </CardDescription>
            <CardTitle className="text-xl font-bold">
              {liveSimulation.effectiveCap !== null ? formatInr(liveSimulation.effectiveCap) : "Uncapped"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Progress value={liveSimulation.utilization} className="h-2" />
            <div className="text-[11px] text-muted-foreground">
              {liveSimulation.withinBudget
                ? `${liveSimulation.utilization}% of cap utilized`
                : `Exceeds cap by ${formatInr(liveSimulation.overBudgetBy)}`}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Configurable Rating-to-Increment Matrix */}
      <Card className="border-border/80">
        <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Sliders className="size-4 text-primary" /> Rating-to-Increment Matrix &amp; Budget Cap
            </CardTitle>
            <CardDescription className="text-xs">
              Configure increment percentages by appraisal rating band and enforce hard budget guardrails before payroll sync.
            </CardDescription>
          </div>
          <Button size="sm" disabled={saveMatrixMutation.isPending} onClick={() => saveMatrixMutation.mutate()}>
            <Save className="size-3.5" /> {saveMatrixMutation.isPending ? "Saving..." : "Save Matrix & Cap"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {bands.map((b, i) => (
              <div key={b.rating} className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-1.5">
                <div className="text-xs font-bold">{b.label}</div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={b.incrementPercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBands((prev) =>
                        prev.map((item, idx) => (idx === i ? { ...item, incrementPercent: val } : item))
                      );
                    }}
                    className="h-8 text-xs font-semibold"
                  />
                  <span className="text-xs font-bold text-muted-foreground">%</span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
            <div className="space-y-1">
              <Label className="text-xs">Hard Annual Budget Cap (INR, 0 = use % cap only)</Label>
              <Input
                type="number"
                min={0}
                value={budgetCapAmount}
                onChange={(e) => setBudgetCapAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max Payroll Increment Cap (% of current annual CTC)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={budgetCapPercent}
                onChange={(e) => setBudgetCapPercent(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Proposals & Apply Table */}
      <Card className="border-border/80">
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <TrendingUp className="size-4 text-primary" /> Appraisal → Payroll Revision Proposals
              </CardTitle>
              <CardDescription className="text-xs">
                Computed from approved appraisal ratings + active Employee Salary Assignments.
              </CardDescription>
            </div>
            <Badge variant="soft" className="gap-1.5 text-xs">
              <ShieldCheck className="size-3.5" /> Published Payslips Protected (Effective-Dated Only)
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end rounded-lg border border-border/70 bg-muted/20 p-3">
            <div className="md:col-span-3 space-y-1">
              <Label className="text-xs">Effective Date</Label>
              <DatePickerInput value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
            </div>
            <div className="md:col-span-5 space-y-1">
              <Label className="text-xs">Revision Batch Remarks</Label>
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. FY26-27 Merit Cycle" />
            </div>
            <div className="md:col-span-4 flex justify-end">
              <Button
                className="w-full md:w-auto"
                disabled={
                  applyMeritMutation.isPending ||
                  liveSimulation.rows.length === 0 ||
                  !liveSimulation.withinBudget
                }
                onClick={() => applyMeritMutation.mutate()}
              >
                <Sparkles className="size-4" />
                {applyMeritMutation.isPending
                  ? "Applying Revisions..."
                  : `Apply ${liveSimulation.rows.length} Revision(s) to Payroll`}
              </Button>
            </div>
          </div>

          {!liveSimulation.withinBudget && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>
                Selected increments exceed your configured budget cap by{" "}
                <strong>{formatInr(liveSimulation.overBudgetBy)}</strong>. Adjust overrides, deselect rows, or update the budget cap.
              </span>
            </div>
          )}
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="h-44 rounded-lg bg-muted/30 animate-pulse" />
          ) : proposals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground space-y-1">
              <Coins className="size-6 mx-auto opacity-50" />
              <div className="font-semibold text-foreground">No approved appraisals ready for merit sync</div>
              <div>Complete and approve an appraisal or OKR review with a rating score to generate payroll proposals.</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">Sync</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead className="text-right">Current CTC</TableHead>
                    <TableHead className="w-28 text-right">Hike %</TableHead>
                    <TableHead className="text-right">New Annual CTC</TableHead>
                    <TableHead className="text-right">Monthly Delta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {proposals.map((p) => {
                    const checked = Boolean(selectedIds[p.employeeId]);
                    const overrideVal = pctOverrides[p.employeeId];
                    const effectivePct =
                      overrideVal !== undefined && overrideVal !== ""
                        ? Number(overrideVal)
                        : Number(p.recommendedIncrementPercent || 0);
                    const delta = Math.round(((p.currentAnnualCtc * effectivePct) / 100) * 100) / 100;
                    const newAnnual = Math.round((p.currentAnnualCtc + delta) * 100) / 100;
                    const monthlyDelta = Math.round((delta / 12) * 100) / 100;

                    return (
                      <TableRow key={p.employeeId}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={p.currentAnnualCtc <= 0}
                            onChange={(e) =>
                              setSelectedIds((prev) => ({ ...prev, [p.employeeId]: e.target.checked }))
                            }
                            className="size-4 accent-primary cursor-pointer"
                          />
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-bold">{p.employeeName}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {p.departmentName || "General"} · {p.cycleName}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={p.ratingBand >= 4 ? "success" : p.ratingBand === 3 ? "soft" : "warning"} className="text-[11px]">
                            {p.rating} ★ (Band {p.ratingBand})
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium">
                          {p.currentAnnualCtc > 0 ? formatInr(p.currentAnnualCtc) : <span className="text-destructive">No CTC</span>}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={overrideVal !== undefined ? overrideVal : String(p.recommendedIncrementPercent)}
                            onChange={(e) =>
                              setPctOverrides((prev) => ({ ...prev, [p.employeeId]: e.target.value }))
                            }
                            className="h-8 w-20 ml-auto text-right text-xs font-semibold"
                          />
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-primary">
                          {formatInr(newAnnual)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          +{formatInr(monthlyDelta)}/mo
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Applied Revision Batches Audit Log */}
      {appliedBatches.length > 0 && (
        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600" /> Applied Merit Revision Batches
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Batch &amp; Effective Date</TableHead>
                    <TableHead className="text-xs">Employees</TableHead>
                    <TableHead className="text-xs text-right">Annual Delta</TableHead>
                    <TableHead className="text-xs text-right">Monthly Delta</TableHead>
                    <TableHead className="text-xs">Applied By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appliedBatches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs">
                        <div className="font-semibold">Effective {b.effectiveDate}</div>
                        <div className="text-[11px] text-muted-foreground">{b.remarks || b.id.slice(0, 8)}</div>
                      </TableCell>
                      <TableCell className="text-xs">{b.employeeCount}</TableCell>
                      <TableCell className="text-xs text-right font-semibold text-primary">
                        +{formatInr(b.totalAnnualDelta)}
                      </TableCell>
                      <TableCell className="text-xs text-right text-emerald-600 dark:text-emerald-400">
                        +{formatInr(b.totalMonthlyDelta)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {b.appliedBy} · {String(b.appliedAt).slice(0, 10)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
