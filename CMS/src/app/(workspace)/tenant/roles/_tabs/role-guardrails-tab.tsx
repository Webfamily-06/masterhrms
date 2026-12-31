"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ShieldAlert, Save, AlertTriangle, RefreshCw } from "lucide-react";

interface GuardrailsState {
  requireTwoApproversAbove: number;
  bankChangeHoldHours: number;
  offCycleRequiresOutsideFinance: boolean;
  require2faSignIn: boolean;
  allowApiKeys: boolean;
  allowGoogleSso: boolean;
  idleLogoutMinutes: number;
  emailOwnerOnNewDevice: boolean;
  hideSalariesInScreenShare: boolean;
}

const DEFAULT_GUARDRAILS: GuardrailsState = {
  requireTwoApproversAbove: 1000000,
  bankChangeHoldHours: 24,
  offCycleRequiresOutsideFinance: true,
  require2faSignIn: true,
  allowApiKeys: false,
  allowGoogleSso: true,
  idleLogoutMinutes: 30,
  emailOwnerOnNewDevice: true,
  hideSalariesInScreenShare: false,
};

export default function RoleGuardrailsTab() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<GuardrailsState>(DEFAULT_GUARDRAILS);
  const [dirty, setDirty] = useState(false);

  const {
    data,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery<any>({
    queryKey: ["paydesk-approval-guardrails"],
    queryFn: async () => {
      const res = await paydeskApi.getApprovalGuardrails();
      return res?.data ?? res ?? {};
    },
    staleTime: 30_000,
    retry: 1,
  });

  useEffect(() => {
    if (!data || Object.keys(data).length === 0) return;
    setForm({
      requireTwoApproversAbove: Number(data.requireTwoApproversAbove ?? 1000000),
      bankChangeHoldHours: Number(data.bankChangeHoldHours ?? 24),
      offCycleRequiresOutsideFinance: Boolean(data.offCycleRequiresOutsideFinance ?? true),
      require2faSignIn: Boolean(data.require2faSignIn ?? true),
      allowApiKeys: Boolean(data.allowApiKeys ?? false),
      allowGoogleSso: Boolean(data.allowGoogleSso ?? true),
      idleLogoutMinutes: Number(data.idleLogoutMinutes ?? 30),
      emailOwnerOnNewDevice: Boolean(data.emailOwnerOnNewDevice ?? true),
      hideSalariesInScreenShare: Boolean(data.hideSalariesInScreenShare ?? false),
    });
    setDirty(false);
  }, [data]);

  const update = <K extends keyof GuardrailsState>(key: K, val: GuardrailsState[K]) => {
    setForm((p) => ({ ...p, [key]: val }));
    setDirty(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => paydeskApi.updateApprovalGuardrails(form),
    onSuccess: () => {
      toast.success("Security policies & approval guardrails saved.");
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ["paydesk-approval-guardrails"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save guardrails.");
    },
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-8 text-center text-sm text-muted-foreground">
        Loading workspace security guardrails...
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="border border-destructive/40 rounded-xl bg-card shadow-xs">
        <CardContent className="p-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 text-sm text-destructive"
          >
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Unable to load security guardrails from server</p>
                <p className="text-xs text-muted-foreground">
                  {(error as any)?.response?.data?.error ||
                    (error as any)?.message ||
                    "Guardrail policies cannot be modified until live workspace configuration loads."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isFetching}
              onClick={() => refetch()}
              className="min-h-11 px-4 border-destructive/40 text-destructive hover:bg-destructive/10 text-xs font-semibold gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            Security Policies &amp; Maker-Checker Guardrails
          </CardTitle>
          <CardDescription className="text-xs">
            Enforce 2FA, session timeouts, bank-change hold windows, and dual-approver payroll thresholds.
          </CardDescription>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={isLoading || isError || !dirty || saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="min-h-11 px-4 text-xs gap-1.5"
        >
          <Save className="h-3.5 w-3.5" />
          {saveMutation.isPending ? "Saving..." : "Save Guardrails"}
        </Button>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5 rounded-xl border border-border/70 p-3.5">
          <Label className="text-xs font-semibold">Dual Approver Threshold (INR)</Label>
          <Input
            type="number"
            min={0}
            value={form.requireTwoApproversAbove}
            onChange={(e) => update("requireTwoApproversAbove", Number(e.target.value) || 0)}
          />
          <p className="text-[11px] text-muted-foreground">
            Payroll runs above this total require two independent approvers.
          </p>
        </div>
        <div className="space-y-1.5 rounded-xl border border-border/70 p-3.5">
          <Label className="text-xs font-semibold">Bank Account Change Hold Window (Hours)</Label>
          <Input
            type="number"
            min={0}
            max={168}
            value={form.bankChangeHoldHours}
            onChange={(e) => update("bankChangeHoldHours", Number(e.target.value) || 0)}
          />
          <p className="text-[11px] text-muted-foreground">
            Cooling-off window before newly added payout accounts can disburse funds.
          </p>
        </div>
        <div className="space-y-1.5 rounded-xl border border-border/70 p-3.5">
          <Label className="text-xs font-semibold">Idle Session Logout (Minutes)</Label>
          <Input
            type="number"
            min={5}
            max={480}
            value={form.idleLogoutMinutes}
            onChange={(e) => update("idleLogoutMinutes", Number(e.target.value) || 30)}
          />
          <p className="text-[11px] text-muted-foreground">
            Automatically expire inactive administrator sessions after this duration.
          </p>
        </div>
        <div className="space-y-3 rounded-xl border border-border/70 p-3.5">
          {(
            [
              ["require2faSignIn", "Require 2FA for Admins & Approvers"],
              ["offCycleRequiresOutsideFinance", "Off-cycle runs require non-finance reviewer"],
              ["allowGoogleSso", "Allow Google Workspace SSO sign-in"],
              ["allowApiKeys", "Allow tenant-scoped API key generation"],
              ["emailOwnerOnNewDevice", "Email workspace owner on new device login"],
              ["hideSalariesInScreenShare", "Mask compensation figures by default"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-foreground">{label}</span>
              <Switch checked={Boolean(form[key])} onCheckedChange={(v) => update(key, v)} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
