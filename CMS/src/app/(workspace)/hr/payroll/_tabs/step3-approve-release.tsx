"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Landmark,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";

interface Step3Props {
  run: any;
  onBackToStep2: () => void;
  onOpenDisbursements: () => void;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Number(val) || 0
  );

export default function Step3ApproveRelease({ run, onBackToStep2, onOpenDisbursements }: Step3Props) {
  const queryClient = useQueryClient();
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);

  const { data: preApproval, refetch: refetchPreApproval } = useQuery<any>({
    queryKey: ["wizard-step3-preapproval", run?.id],
    enabled: Boolean(run?.id),
    queryFn: () => paydeskApi.getPreApprovalSummary(run.id).catch(() => ({})),
  });

  const { data: glPreview, refetch: refetchGl } = useQuery<any>({
    queryKey: ["wizard-step3-gl-preview", run?.id],
    enabled: Boolean(run?.id),
    queryFn: () => paydeskApi.getGlPreview(run.id).catch(() => ({ lines: [] })),
  });

  const requestOtpMutation = useMutation({
    mutationFn: () => api.post("/api/auth/request-otp", { purpose: "payroll_approval" }),
    onSuccess: () => {
      setOtpRequested(true);
      toast.success("6-digit verification OTP sent to your registered email");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to send verification OTP"),
  });

  const approve2faMutation = useMutation({
    mutationFn: async () => {
      const clean = otpCode.trim();
      if (!/^\d{6}$/.test(clean) || clean === "000000") {
        throw new Error("Enter a real 6-digit TOTP or Email OTP code (bypass codes like 000000 are rejected).");
      }
      return api.post(`/api/v1/figma-suite/payroll/runs/${run.id}/submit-2fa`, {
        code: clean,
        otp: clean,
      });
    },
    onSuccess: () => {
      toast.success("Payroll run approved with verified 2FA");
      setOtpCode("");
      queryClient.invalidateQueries({ queryKey: ["wizard-payroll-runs"] });
      refetchPreApproval();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "2FA verification failed"),
  });

  const publishPayslipsMutation = useMutation({
    mutationFn: async () => {
      try {
        return await api.post(`/api/v1/hr/payroll/runs/${run.id}/publish`, {});
      } catch {
        return paydeskApi.dispatchRunPayslips(run.id, ["email", "ess"]);
      }
    },
    onSuccess: () => {
      toast.success("Payslips published and dispatched to Employee Self-Service");
      queryClient.invalidateQueries({ queryKey: ["wizard-payroll-runs"] });
      refetchPreApproval();
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || err?.message || "Failed to publish payslips"),
  });

  const postGlMutation = useMutation({
    mutationFn: () => paydeskApi.postRunGl(run.id),
    onSuccess: () => {
      toast.success("Balanced GL journal entry posted to Accounting Ledger");
      refetchGl();
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to post GL"),
  });

  const funding = preApproval?.funding || {
    requiredNet: Number(run?.totalNet || 0),
    requiredStatutory: 0,
    totalRequired: Number(run?.totalNet || 0),
    availableBalance: 0,
    sufficient: false,
    shortfall: Number(run?.totalNet || 0),
    accountsCount: 0,
  };
  const glLines: any[] = Array.isArray(glPreview?.lines) ? glPreview.lines : [];
  const totalDebit = Number(glPreview?.totalDebit || 0);
  const totalCredit = Number(glPreview?.totalCredit || 0);
  const glBalanced = glLines.length > 0 && Math.abs(totalDebit - totalCredit) < 0.01;
  const hasEmployerStat5030 = glLines.some((l) => l.componentKey === "EMPLOYER_STATUTORY" || l.glAccountCode === "5030");

  return (
    <div className="space-y-5">
      {/* Real Treasury Liquidity Gate */}
      <Card className={!funding.sufficient ? "border-rose-500/40 bg-rose-500/[0.04]" : "border-emerald-500/40 bg-emerald-500/[0.03]"}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Landmark className="h-5 w-5 text-primary" /> Real Treasury Liquidity Gate
            </CardTitle>
            <CardDescription>
              Live corporate bank balance checked strictly against Net Payout + Statutory liabilities.
            </CardDescription>
          </div>
          <Badge variant={funding.sufficient ? "default" : "destructive"}>
            {funding.sufficient ? "Liquidity Sufficient" : `Shortfall: ${formatINR(funding.shortfall)}`}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border bg-background p-3">
              <div className="text-muted-foreground">Required Net Payout</div>
              <div className="text-base font-bold tabular-nums mt-0.5">{formatINR(funding.requiredNet)}</div>
            </div>
            <div className="rounded-lg border bg-background p-3">
              <div className="text-muted-foreground">Required Statutory</div>
              <div className="text-base font-bold tabular-nums mt-0.5">{formatINR(funding.requiredStatutory)}</div>
            </div>
            <div className="rounded-lg border bg-background p-3">
              <div className="text-muted-foreground">Total Required</div>
              <div className="text-base font-bold tabular-nums mt-0.5">{formatINR(funding.totalRequired)}</div>
            </div>
            <div className="rounded-lg border bg-background p-3">
              <div className="text-muted-foreground">Available Balance ({funding.accountsCount} acct)</div>
              <div className={`text-base font-bold tabular-nums mt-0.5 ${funding.sufficient ? "text-emerald-600" : "text-rose-600"}`}>
                {formatINR(funding.availableBalance)}
              </div>
            </div>
          </div>

          {!funding.sufficient && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-background px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-rose-700 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Treasury balance ({formatINR(funding.availableBalance)}) is below total payout required ({formatINR(funding.totalRequired)}). Fund or link a corporate account before bank release.
                </span>
              </div>
              <Button asChild size="xs" variant="outline">
                <Link href="/hr/payroll/settings?tab=banking">Fund Treasury Account</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Maker-Checker Real 6-Digit 2FA Approval + 1-Click Release Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-5 w-5 text-primary" /> Maker-Checker Real 2FA Sign-Off
            </CardTitle>
            <CardDescription>
              Enter a live 6-digit Authenticator TOTP or Email OTP to authorize payroll release.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={requestOtpMutation.isPending}
                onClick={() => requestOtpMutation.mutate()}
                className="gap-1.5"
              >
                <Mail className="h-3.5 w-3.5" /> {otpRequested ? "Resend Email OTP" : "Send 6-Digit Email OTP"}
              </Button>
              {preApproval?.requiresDualApproval && (
                <Badge variant="outline" className="text-amber-700 border-amber-500/40">
                  Dual HR + Finance Approval Policy Active
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit 2FA code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-48 font-mono tracking-widest text-center"
              />
              <Button
                onClick={() => approve2faMutation.mutate()}
                disabled={approve2faMutation.isPending || otpCode.length !== 6}
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {approve2faMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Approve Run (2FA)
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-5 w-5 text-emerald-600" /> 1-Click Release &amp; Disbursement
            </CardTitle>
            <CardDescription>
              Publish ESS payslips, export bank transfer batches, and post double-entry GL.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button
              onClick={() => publishPayslipsMutation.mutate()}
              disabled={publishPayslipsMutation.isPending}
              className="w-full justify-between"
            >
              <span>1. Publish &amp; Dispatch Payslips to ESS</span>
              {publishPayslipsMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </Button>
            <Button variant="outline" onClick={onOpenDisbursements} className="w-full justify-between">
              <span>2. Export Bank Batch &amp; Live UTR Tracking</span>
              <Landmark className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              disabled={postGlMutation.isPending || !glBalanced}
              onClick={() => postGlMutation.mutate()}
              className="w-full justify-between"
            >
              <span>3. Post Balanced GL Journal ({formatINR(totalDebit)})</span>
              {postGlMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Balanced GL Preview (Including Employer Statutory 5030) */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Double-Entry GL Journal Preview</CardTitle>
            <CardDescription>
              Automatically maps Gross, Employee Statutory, Net Payable, and Employer Statutory Expense (GL 5030).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {hasEmployerStat5030 && (
              <Badge variant="outline" className="text-blue-700 border-blue-500/30">
                Includes Employer Statutory (5030)
              </Badge>
            )}
            <Badge variant={glBalanced ? "default" : "secondary"}>
              {glBalanced ? "Balanced (Debits === Credits)" : "Awaiting Calculation"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-x-auto text-xs">
            <table className="w-full">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="p-2.5 text-left font-semibold">GL Code</th>
                  <th className="p-2.5 text-left font-semibold">Account Name</th>
                  <th className="p-2.5 text-left font-semibold">Description</th>
                  <th className="p-2.5 text-right font-semibold">Debit (INR)</th>
                  <th className="p-2.5 text-right font-semibold">Credit (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {glLines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-5 text-center text-muted-foreground">
                      Calculate payroll in Step 1 to generate GL journal lines.
                    </td>
                  </tr>
                ) : (
                  glLines.map((line: any, idx: number) => (
                    <tr key={`${line.glAccountCode}-${idx}`}>
                      <td className="p-2.5 font-mono font-semibold">{line.glAccountCode}</td>
                      <td className="p-2.5 font-medium">{line.glAccountName}</td>
                      <td className="p-2.5 text-muted-foreground">{line.notes || line.componentKey}</td>
                      <td className="p-2.5 text-right tabular-nums">
                        {line.debit > 0 ? formatINR(line.debit) : "—"}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">
                        {line.credit > 0 ? formatINR(line.credit) : "—"}
                      </td>
                    </tr>
                  ))
                )}
                {glLines.length > 0 && (
                  <tr className="bg-muted/40 font-bold">
                    <td colSpan={3} className="p-2.5 text-right">
                      Totals
                    </td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(totalDebit)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatINR(totalCredit)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between rounded-xl border bg-card p-4">
        <Button variant="outline" onClick={onBackToStep2} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Step 2
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/hr/payroll/compliance?tab=filings">Proceed to Monthly Statutory Filings →</Link>
        </Button>
      </div>
    </div>
  );
}
