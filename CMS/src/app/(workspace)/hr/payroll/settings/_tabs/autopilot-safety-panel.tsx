"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  OctagonX,
  PlayCircle,
  Save,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from "lucide-react";

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(val) || 0
  );

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function AutopilotSafetyPanel() {
  const queryClient = useQueryClient();

  const { data: apData, isLoading } = useQuery<any>({
    queryKey: ["hr-payroll-phase3-autopilot"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/payroll/phase3/autopilot/config");
      return res?.data ?? res ?? {};
    },
  });

  const { data: runs = [] } = useQuery<any[]>({
    queryKey: ["hr-payroll-phase3-runs-selector"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/hr/payroll/runs");
        const list = res?.runs ?? res?.data?.runs ?? [];
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
  });

  const config = apData?.config || {};
  const state = apData?.state || { status: "IDLE", blockers: [] };

  const [enabled, setEnabled] = useState(false);
  const [runDayOfMonth, setRunDayOfMonth] = useState("25");
  const [maxVariancePct, setMaxVariancePct] = useState("5");
  const [cancelWindowHours, setCancelWindowHours] = useState("24");
  const [requirePositiveLiquidity, setRequirePositiveLiquidity] = useState(true);
  const [autoPublishPayslips, setAutoPublishPayslips] = useState(true);
  const [notifyEmailsText, setNotifyEmailsText] = useState("");
  const [selectedRunId, setSelectedRunId] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [remainingSecs, setRemainingSecs] = useState(0);

  useEffect(() => {
    if (!apData?.config) return;
    setEnabled(Boolean(apData.config.enabled));
    setRunDayOfMonth(String(apData.config.runDayOfMonth ?? 25));
    setMaxVariancePct(String(apData.config.maxVariancePct ?? 5));
    setCancelWindowHours(String(apData.config.cancelWindowHours ?? 24));
    setRequirePositiveLiquidity(apData.config.requirePositiveLiquidity !== false);
    setAutoPublishPayslips(apData.config.autoPublishPayslips !== false);
    setNotifyEmailsText(
      Array.isArray(apData.config.notifyEmails) ? apData.config.notifyEmails.join(", ") : ""
    );
  }, [apData?.config]);

  useEffect(() => {
    if (!selectedRunId && runs.length > 0) {
      const draftOrLatest = runs.find((r: any) => !r.isPublished && r.status !== "paid") || runs[0];
      if (draftOrLatest?.id) setSelectedRunId(draftOrLatest.id);
    }
  }, [runs, selectedRunId]);

  const isWindowScheduled = state?.status === "SCHEDULED_24H_WINDOW" && Boolean(state?.cancelWindowEndsAt);

  useEffect(() => {
    if (!isWindowScheduled || !state?.cancelWindowEndsAt) {
      setRemainingSecs(0);
      return;
    }
    const updateTick = () => {
      const diff = Math.max(0, Math.ceil((new Date(state.cancelWindowEndsAt).getTime() - Date.now()) / 1000));
      setRemainingSecs(diff);
    };
    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [isWindowScheduled, state?.cancelWindowEndsAt]);

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      const emails = notifyEmailsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return api.put("/api/v1/hr/payroll/phase3/autopilot/config", {
        enabled,
        runDayOfMonth: Number(runDayOfMonth) || 25,
        maxVariancePct: Number(maxVariancePct) || 5,
        cancelWindowHours: Number(cancelWindowHours) || 24,
        requirePositiveLiquidity,
        autoPublishPayslips,
        notifyEmails: emails,
      });
    },
    onSuccess: () => {
      toast.success("Zero-Touch AutoPilot configuration saved");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-autopilot"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save AutoPilot config");
    },
  });

  const evaluateMutation = useMutation({
    mutationFn: async () => {
      return api.post("/api/v1/hr/payroll/phase3/autopilot/evaluate", {
        runId: selectedRunId || undefined,
      });
    },
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      if (data?.eligible) {
        toast.success(`AutoPilot entered 24-hour Safety Window! Scheduled for ${data.scheduledDisbursementAt}`);
      } else {
        toast.warning(`AutoPilot blocked (${data?.blockers?.length || 1} guardrail blocker)`);
      }
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-autopilot"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "AutoPilot evaluation failed");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      return api.post("/api/v1/hr/payroll/phase3/autopilot/cancel", {
        runId: state?.runId || undefined,
        reason: cancelReason.trim() || "Immediate HR halt during 24h safety window",
      });
    },
    onSuccess: () => {
      toast.success("AutoPilot Run cancelled immediately and reverted to Manual Review");
      setCancelReason("");
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-phase3-autopilot"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to cancel AutoPilot run");
    },
  });

  const statusBadge = useMemo(() => {
    const st = String(state?.status || "IDLE");
    if (st === "SCHEDULED_24H_WINDOW") {
      return <Badge className="bg-amber-600 text-white gap-1"><Clock className="h-3 w-3" /> 24h Safety Window Active</Badge>;
    }
    if (st === "BLOCKED") {
      return <Badge variant="destructive" className="gap-1"><ShieldAlert className="h-3 w-3" /> Variance / Liquidity Blocked</Badge>;
    }
    if (st === "CANCELLED_TO_MANUAL") {
      return <Badge variant="secondary" className="gap-1"><OctagonX className="h-3 w-3" /> Halted — Manual Review</Badge>;
    }
    return <Badge variant="outline">Idle / Ready</Badge>;
  }, [state?.status]);

  return (
    <div className="space-y-5">
      {/* Live 24-Hour Safety Window Alert Banner + Instant 1-Click Cancel */}
      {isWindowScheduled && (
        <Card className="border-amber-500/50 bg-amber-500/10">
          <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Clock className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-bold text-foreground">
                  Zero-Touch AutoPilot Scheduled — 24h Cancel Safety Window Open
                </span>
                <Badge className="bg-amber-600 text-white font-mono tabular-nums">
                  {formatCountdown(remainingSecs)} remaining
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Disbursement of <strong>{formatINR(state.currentTotalNet)}</strong> is scheduled at{" "}
                <span className="font-mono">{new Date(state.scheduledDisbursementAt).toLocaleString("en-IN")}</span>{" "}
                (Variance: {state.variancePct}% ≤ {config.maxVariancePct ?? 5}% · Liquidity OK:{" "}
                {formatINR(state.availableLiquidity)}). Halt immediately below if any last-minute change is required.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Optional halt reason..."
                className="h-9 w-52 text-xs bg-background"
              />
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
                className="gap-1.5 font-semibold"
              >
                {cancelMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <OctagonX className="h-4 w-4" />
                )}
                Cancel AutoPilot Run
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Variance & Liquidity Gate Evaluation Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>AutoPilot Window State</span>
              {statusBadge}
            </div>
            <div className="text-lg font-bold tabular-nums pt-1">
              {isWindowScheduled ? formatCountdown(remainingSecs) : state?.status || "IDLE"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {state?.cancelledAt
                ? `Halted by ${state.cancelledBy} on ${new Date(state.cancelledAt).toLocaleDateString("en-IN")}`
                : state?.evaluatedAt
                  ? `Last evaluated ${new Date(state.evaluatedAt).toLocaleString("en-IN")}`
                  : "Run a live gate check against your active payroll run."}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>MoM Variance Gate</span>
              <ShieldCheck className="h-4 w-4 text-primary" />
            </div>
            <div className="text-lg font-bold tabular-nums pt-1">
              {state?.evaluatedAt ? `${state.variancePct ?? 0}%` : "—"}
              <span className="text-xs font-normal text-muted-foreground ml-1.5">
                / max {config.maxVariancePct ?? maxVariancePct}%
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Baseline Net: {formatINR(state?.baselineTotalNet || 0)} → Current: {formatINR(state?.currentTotalNet || 0)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Treasury Liquidity Gate</span>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-lg font-bold tabular-nums pt-1">
              {state?.evaluatedAt ? (state.liquidityOk ? "Sufficient" : "Insufficient") : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Available: {formatINR(state?.availableLiquidity || 0)} vs Required: {formatINR(state?.requiredDisbursement || 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Blockers Alert if Blocked */}
      {Array.isArray(state?.blockers) && state.blockers.length > 0 && (
        <Card className="border-rose-500/40 bg-rose-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4" /> AutoPilot Guardrail Blockers ({state.blockers.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {state.blockers.map((b: string, i: number) => (
              <div key={i} className="flex items-start gap-2">
                <span className="mt-1 size-1.5 rounded-full bg-rose-600 shrink-0" />
                <span>{b}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Configuration & Gate Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Zero-Touch AutoPilot Policy (Gusto Pattern)</CardTitle>
            <CardDescription>
              Automatically evaluates variance and liquidity before entering a reversible 24-hour cancel window prior to disbursement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="py-6 text-xs text-muted-foreground">Loading AutoPilot settings...</div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <div className="text-xs font-semibold">Enable Zero-Touch AutoPilot</div>
                    <div className="text-[11px] text-muted-foreground">
                      Eligible runs automatically enter the cancel safety window on your scheduled run day.
                    </div>
                  </div>
                  <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enable Zero-Touch AutoPilot" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Run Day of Month (1–28)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={28}
                      value={runDayOfMonth}
                      onChange={(e) => setRunDayOfMonth(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Max Variance Ceiling (%)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={maxVariancePct}
                      onChange={(e) => setMaxVariancePct(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Cancel Safety Window (hrs)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={72}
                      value={cancelWindowHours}
                      onChange={(e) => setCancelWindowHours(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <div className="text-xs font-semibold">Require Positive Liquidity</div>
                      <div className="text-[11px] text-muted-foreground">Block if bank balance &lt; net payout</div>
                    </div>
                    <Switch
                      checked={requirePositiveLiquidity}
                      onCheckedChange={setRequirePositiveLiquidity}
                      aria-label="Require Positive Liquidity"
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <div className="text-xs font-semibold">Auto-Publish Payslips</div>
                      <div className="text-[11px] text-muted-foreground">Release slips after window closes</div>
                    </div>
                    <Switch
                      checked={autoPublishPayslips}
                      onCheckedChange={setAutoPublishPayslips}
                      aria-label="Auto-Publish Payslips"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Pre-Run Notification Emails (comma-separated)</Label>
                  <Input
                    value={notifyEmailsText}
                    onChange={(e) => setNotifyEmailsText(e.target.value)}
                    placeholder="cfo@company.com, payroll@company.com"
                    className="h-9 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => saveConfigMutation.mutate()}
                  disabled={saveConfigMutation.isPending}
                  className="gap-1.5"
                >
                  {saveConfigMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save AutoPilot Policy
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Evaluate &amp; Arm 24h Window</CardTitle>
            <CardDescription>
              Run a real-time variance + treasury gate check against a payroll run to enter the 24-hour cancel window.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Target Payroll Run</Label>
              <select
                aria-label="Target Payroll Run"
                value={selectedRunId}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
              >
                <option value="">Auto-select latest open run</option>
                {runs.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.title || `${r.periodMonth}/${r.periodYear}`} — Net {formatINR(Number(r.netPay ?? r.totalNet ?? 0))} ({r.displayStatus || r.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg bg-muted/40 p-3 text-xs space-y-1.5">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Safety Guarantees
              </div>
              <p className="text-muted-foreground leading-relaxed">
                1. Compares target run net pay against the last published/completed baseline run.<br />
                2. Verifies live connected bank treasury covers full payout.<br />
                3. Arms a reversible {cancelWindowHours || 24}-hour countdown before disbursement — 1-click Cancel writes an immutable AuditLog entry.
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              className="w-full gap-1.5"
              disabled={evaluateMutation.isPending}
              onClick={() => evaluateMutation.mutate()}
            >
              {evaluateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlayCircle className="h-4 w-4" />
              )}
              Evaluate Variance &amp; Arm 24h Window
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
