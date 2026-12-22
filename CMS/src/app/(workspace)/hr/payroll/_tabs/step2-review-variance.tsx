"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  History,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

const DeltaRecalcDrawer = dynamic(() => import("./delta-recalc-drawer"), {
  ssr: false,
});

interface Step2Props {
  run: any;
  onBackToStep1: () => void;
  onProceedToStep3: () => void;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(val) || 0
  );

export default function Step2ReviewVariance({ run, onBackToStep1, onProceedToStep3 }: Step2Props) {
  const queryClient = useQueryClient();
  const [filterMode, setFilterMode] = useState<"all" | "on_hold" | "flagged">("all");
  const [deltaDrawerOpen, setDeltaDrawerOpen] = useState(false);
  const [selectedDeltaSlip, setSelectedDeltaSlip] = useState<any>(null);

  const { data: runDetail, isLoading, refetch } = useQuery<any>({
    queryKey: ["wizard-step2-run-detail", run?.id],
    enabled: Boolean(run?.id),
    queryFn: async () => {
      const res: any = await api.get(`/api/v1/hr/payroll/runs/${run.id}`);
      return res?.run ?? res?.data ?? res ?? {};
    },
  });

  const { data: bridgeData } = useQuery<any>({
    queryKey: ["wizard-step2-bridge", run?.id],
    enabled: Boolean(run?.id),
    queryFn: () => paydeskApi.getRunBridge(run.id).catch(() => ({})),
  });

  const { data: costData } = useQuery<any>({
    queryKey: ["wizard-step2-cost-allocation", run?.id],
    enabled: Boolean(run?.id),
    queryFn: () => paydeskApi.getCostAllocation(run.id).catch(() => ({})),
  });

  const payslips: any[] = useMemo(() => {
    const raw = runDetail?.payslips ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [runDetail]);

  const filteredSlips = useMemo(() => {
    return payslips.filter((s: any) => {
      const held = s.status === "on_hold" || Boolean(s.breakdown?.holdPayout);
      const flagged = Number(s.netSalary || 0) <= 0 || !s.employee?.bankAccount;
      if (filterMode === "on_hold") return held;
      if (filterMode === "flagged") return flagged;
      return true;
    });
  }, [payslips, filterMode]);

  const recalcMutation = useMutation({
    mutationFn: () => api.post(`/api/v1/hr/payroll/runs/${run.id}/generate-payslips`, {}),
    onSuccess: () => {
      toast.success("Payroll run recalculated cleanly");
      refetch();
      queryClient.invalidateQueries({ queryKey: ["wizard-step2-bridge", run?.id] });
      queryClient.invalidateQueries({ queryKey: ["wizard-step2-cost-allocation", run?.id] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Recalculate failed"),
  });

  const toggleHoldMutation = useMutation({
    mutationFn: async ({ employeeId, holdPayout }: { employeeId: string; holdPayout: boolean }) =>
      paydeskApi.overrideRunEmployee(run.id, { employeeId, holdPayout }),
    onSuccess: (_, vars) => {
      toast.success(vars.holdPayout ? "Employee payout placed on hold" : "Employee payout released from hold");
      refetch();
    },
    onError: (err: any) => toast.error(err?.message || "Failed to toggle hold"),
  });

  const totalGross = Number(runDetail?.totalAmount ?? run?.totalGross ?? run?.totalAmount ?? 0);
  const totalDeductions = Number(runDetail?.totalDeductions ?? run?.totalDeductions ?? 0);
  const totalNet = Number(runDetail?.totalNet ?? run?.totalNet ?? 0);
  const totalCtc = Number(costData?.totalAllocatedCost || totalGross);

  const prevRun = bridgeData?.previousRun || null;
  const prevNet = Number(prevRun?.totalNet || 0);
  const netDelta = totalNet - prevNet;
  const deltaPct = prevNet > 0 ? Math.round((netDelta / prevNet) * 1000) / 10 : null;
  const waterfall: any[] = Array.isArray(bridgeData?.waterfall) ? bridgeData.waterfall : [];
  const movers: any[] = Array.isArray(bridgeData?.biggestMovers) ? bridgeData.biggestMovers : [];

  return (
    <div className="space-y-5">
      {/* Live Net / Gross / Deductions / Employer CTC Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Gross Earnings</div>
            <div className="text-xl font-bold tabular-nums mt-1">{formatINR(totalGross)}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{payslips.length} computed payslip(s)</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Employee Deductions</div>
            <div className="text-xl font-bold text-rose-600 tabular-nums mt-1">−{formatINR(totalDeductions)}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">EPF, ESIC, PT, TDS, Loans &amp; EWA</div>
          </CardContent>
        </Card>
        <Card className="border-primary/30 bg-primary/[0.03]">
          <CardContent className="p-4">
            <div className="text-xs font-medium text-primary">Net Payable</div>
            <div className="text-xl font-black tabular-nums mt-1">{formatINR(totalNet)}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Bank transfer disbursement</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Total Employer CTC</div>
            <div className="text-xl font-bold tabular-nums mt-1">{formatINR(totalCtc)}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Includes Employer PF/ESI ({formatINR(Math.max(0, totalCtc - totalGross))})
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Inline MoM Variance Bridge (strictly against last CLOSED/PUBLISHED run) */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Month-over-Month Variance Bridge</CardTitle>
            <CardDescription>
              {prevRun
                ? `Comparing against last closed/published run (${String(prevRun.periodMonth).padStart(2, "0")}/${prevRun.periodYear}, Net ${formatINR(prevNet)}).`
                : "No prior published/closed payroll run available for MoM baseline yet."}
            </CardDescription>
          </div>
          {prevRun && (
            <Badge
              variant="outline"
              className={`gap-1 text-xs font-bold ${
                netDelta >= 0 ? "text-emerald-700 border-emerald-500/30" : "text-amber-700 border-amber-500/30"
              }`}
            >
              {netDelta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {netDelta >= 0 ? "+" : "−"}
              {formatINR(Math.abs(netDelta))}
              {deltaPct !== null ? ` (${deltaPct > 0 ? "+" : ""}${deltaPct}%)` : ""}
            </Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {waterfall.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {waterfall.map((w: any) => (
                <div key={w.key || w.label} className="rounded-lg border p-2.5 bg-muted/20 text-xs">
                  <div className="text-[11px] text-muted-foreground truncate">{w.label}</div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {Number(w.amount || 0) >= 0 ? "+" : "−"}
                    {formatINR(Math.abs(Number(w.amount || 0)))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {movers.length > 0 && (
            <div className="text-xs text-muted-foreground flex flex-wrap gap-2 pt-1">
              <span className="font-semibold text-foreground">Top Movers:</span>
              {movers.slice(0, 4).map((m: any) => (
                <Badge key={m.employeeId} variant="secondary" className="text-[11px]">
                  {m.employeeName}: {Number(m.delta) >= 0 ? "+" : "−"}
                  {formatINR(Math.abs(Number(m.delta || 0)))} ({m.reason})
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pay Register with Hold / Recalculate + Link to Deep Detail */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Employee Pay Register &amp; Hold Controls</CardTitle>
            <CardDescription>
              Inspect individual employee net pay, hold outliers, recalculate, or open full run breakdown.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "on_hold", "flagged"] as const).map((f) => (
              <Button
                key={f}
                size="xs"
                variant={filterMode === f ? "default" : "outline"}
                onClick={() => setFilterMode(f)}
                className="capitalize"
              >
                {f.replace("_", " ")}
              </Button>
            ))}
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setSelectedDeltaSlip(null);
                setDeltaDrawerOpen(true);
              }}
              className="gap-1"
            >
              <History className="h-3.5 w-3.5" /> Delta History
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => recalcMutation.mutate()}
              disabled={recalcMutation.isPending}
              className="gap-1"
            >
              {recalcMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Recalculate
            </Button>
            <Button asChild size="xs" variant="outline" className="gap-1">
              <Link href={`/hr/payroll/runs/${run.id}`}>
                Deep Run Detail <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-x-auto text-xs">
            <table className="w-full">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="p-2.5 text-left font-semibold">Employee</th>
                  <th className="p-2.5 text-right font-semibold">Gross</th>
                  <th className="p-2.5 text-right font-semibold">Deductions</th>
                  <th className="p-2.5 text-right font-semibold">Net Pay</th>
                  <th className="p-2.5 text-center font-semibold">Status</th>
                  <th className="p-2.5 text-right font-semibold">Delta / Hold Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      Loading computed pay register...
                    </td>
                  </tr>
                ) : filteredSlips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No payslips match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredSlips.map((slip: any) => {
                    const isHeld = slip.status === "on_hold" || Boolean(slip.breakdown?.holdPayout);
                    const empName = slip.employee
                      ? `${slip.employee.firstName || ""} ${slip.employee.lastName || ""}`.trim()
                      : slip.employeeId;
                    return (
                      <tr key={slip.id} className="hover:bg-muted/20">
                        <td className="p-2.5 font-medium">
                          {empName}
                          {slip.employee?.employeeCode && (
                            <span className="ml-1.5 text-muted-foreground">({slip.employee.employeeCode})</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right tabular-nums">{formatINR(Number(slip.grossSalary || 0))}</td>
                        <td className="p-2.5 text-right text-rose-600 tabular-nums">
                          −{formatINR(Number(slip.deductions || 0))}
                        </td>
                        <td className="p-2.5 text-right font-bold tabular-nums">
                          {formatINR(Number(slip.netSalary || 0))}
                        </td>
                        <td className="p-2.5 text-center">
                          <Badge variant={isHeld ? "secondary" : "outline"} className="capitalize text-[10px]">
                            {isHeld ? "On Hold" : slip.status || "draft"}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                setSelectedDeltaSlip(slip);
                                setDeltaDrawerOpen(true);
                              }}
                              className="gap-1 text-xs"
                            >
                              <ArrowRightLeft className="h-3 w-3 text-primary" /> Delta Recalc
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              disabled={toggleHoldMutation.isPending}
                              onClick={() =>
                                toggleHoldMutation.mutate({ employeeId: slip.employeeId, holdPayout: !isHeld })
                              }
                              className="gap-1 text-xs"
                            >
                              {isHeld ? (
                                <>
                                  <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> Release
                                </>
                              ) : (
                                <>
                                  <PauseCircle className="h-3.5 w-3.5 text-amber-600" /> Hold
                                </>
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Step Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <Button variant="outline" onClick={onBackToStep1} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Step 1
        </Button>
        <Button onClick={onProceedToStep3} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
          Proceed to Approve &amp; Release <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {deltaDrawerOpen && (
        <DeltaRecalcDrawer
          open={deltaDrawerOpen}
          onOpenChange={setDeltaDrawerOpen}
          runId={run?.id || ""}
          isPublished={Boolean(runDetail?.isPublished ?? run?.isPublished)}
          employeeSlip={selectedDeltaSlip}
          onApplied={() => {
            refetch();
            queryClient.invalidateQueries({ queryKey: ["wizard-step2-bridge", run?.id] });
            queryClient.invalidateQueries({ queryKey: ["wizard-step2-cost-allocation", run?.id] });
          }}
        />
      )}
    </div>
  );
}
