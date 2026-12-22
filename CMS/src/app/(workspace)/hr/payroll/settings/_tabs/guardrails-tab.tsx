"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paydeskApi } from "@/lib/paydesk-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ShieldCheck, Lock, Save, RefreshCw } from "lucide-react";

export default function GuardrailsTab() {
  const queryClient = useQueryClient();
  const { data: guardrailsData, isLoading, refetch } = useQuery<any>({
    queryKey: ["paydesk-guardrails-settings"],
    queryFn: () => paydeskApi.getApprovalGuardrails(),
  });

  const [form, setForm] = useState({
    requireTwoApproversAbove: 1000000,
    require2faForRelease: true,
    blockMissingBankDetails: true,
    bankChangeCooldownHours: 24,
    requireFinanceSignoffOffCycle: true,
    maxVarianceAlertPct: 25,
  });

  useEffect(() => {
    if (!guardrailsData) return;
    setForm((prev) => ({
      requireTwoApproversAbove: Number(guardrailsData.requireTwoApproversAbove ?? prev.requireTwoApproversAbove),
      require2faForRelease:
        guardrailsData.require2faForRelease !== undefined
          ? Boolean(guardrailsData.require2faForRelease)
          : prev.require2faForRelease,
      blockMissingBankDetails:
        guardrailsData.blockMissingBankDetails !== undefined
          ? Boolean(guardrailsData.blockMissingBankDetails)
          : prev.blockMissingBankDetails,
      bankChangeCooldownHours: Number(guardrailsData.bankChangeCooldownHours ?? prev.bankChangeCooldownHours),
      requireFinanceSignoffOffCycle:
        guardrailsData.requireFinanceSignoffOffCycle !== undefined
          ? Boolean(guardrailsData.requireFinanceSignoffOffCycle)
          : prev.requireFinanceSignoffOffCycle,
      maxVarianceAlertPct: Number(guardrailsData.maxVarianceAlertPct ?? prev.maxVarianceAlertPct),
    }));
  }, [guardrailsData]);

  const saveMutation = useMutation({
    mutationFn: () => paydeskApi.updateApprovalGuardrails(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["paydesk-guardrails-settings"] });
      toast.success("Payroll approval guardrails saved");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save guardrails"),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-emerald-600" /> Maker-Checker &amp; Approval Guardrails
          </CardTitle>
          <CardDescription>
            Enforce separation of duties, real 6-digit 2FA verification, treasury liquidity gates, and variance alerts before payroll release.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || isLoading}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Save className="h-3.5 w-3.5" /> {saveMutation.isPending ? "Saving..." : "Save Guardrails"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Dual-Approval Threshold (INR)</Label>
            <Input
              type="number"
              min={0}
              step={50000}
              value={form.requireTwoApproversAbove}
              onChange={(e) => setForm({ ...form, requireTwoApproversAbove: Number(e.target.value) })}
            />
            <p className="text-[11px] text-muted-foreground">Runs exceeding this net payout require HR + Finance sign-off.</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Bank Change Cooldown (Hours)</Label>
            <Input
              type="number"
              min={0}
              max={168}
              value={form.bankChangeCooldownHours}
              onChange={(e) => setForm({ ...form, bankChangeCooldownHours: Number(e.target.value) })}
            />
            <p className="text-[11px] text-muted-foreground">Flags recently edited employee bank accounts before transfer.</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">MoM Variance Warning Threshold (%)</Label>
            <Input
              type="number"
              min={1}
              max={100}
              value={form.maxVarianceAlertPct}
              onChange={(e) => setForm({ ...form, maxVarianceAlertPct: Number(e.target.value) })}
            />
            <p className="text-[11px] text-muted-foreground">Highlights employee net pay swings above this percentage.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex items-start justify-between gap-3 rounded-lg border p-3.5 bg-muted/20 cursor-pointer">
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-primary" /> Mandatory Real 2FA Sign-Off
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Require verified 6-digit TOTP or Email OTP to approve &amp; publish payroll.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.require2faForRelease}
              onChange={(e) => setForm({ ...form, require2faForRelease: e.target.checked })}
              className="mt-0.5 h-4 w-4"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-lg border p-3.5 bg-muted/20 cursor-pointer">
            <div>
              <div className="text-xs font-semibold">Block Missing Bank / IFSC</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Hold bank disbursement for employees lacking verified account or IFSC.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.blockMissingBankDetails}
              onChange={(e) => setForm({ ...form, blockMissingBankDetails: e.target.checked })}
              className="mt-0.5 h-4 w-4"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-lg border p-3.5 bg-muted/20 cursor-pointer">
            <div>
              <div className="text-xs font-semibold">Off-Cycle Finance Sign-Off</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Require explicit finance verification for ad-hoc bonus &amp; F&amp;F runs.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.requireFinanceSignoffOffCycle}
              onChange={(e) => setForm({ ...form, requireFinanceSignoffOffCycle: e.target.checked })}
              className="mt-0.5 h-4 w-4"
            />
          </label>
        </div>

        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-xs flex items-center justify-between">
          <span className="text-muted-foreground">Hardcoded bypass codes (&quot;000000&quot;) are permanently disabled server-side.</span>
          <Badge variant="outline" className="text-emerald-700 border-emerald-500/30">Enforced</Badge>
        </div>
      </CardContent>
    </Card>
  );
}
