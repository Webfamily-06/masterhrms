"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { paydeskApi } from "@/lib/paydesk-api";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AnimatedFileUpload } from "@/components/file-upload";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { EmptyState } from "@/components/system-states";
import {
  PayRunStageBar,
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskStatusDot,
  ExplainabilityStrip,
  formatCurrency,
  formatCompactCurrency,
  getStatutoryLabels,
} from "@/components/payroll-ui";
import { toast } from "sonner";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return "Pending";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PayrollApprovalsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { currency: workspaceCurrency } = useWorkspaceSettings();
  const currency = String(workspaceCurrency?.defaultCurrency || "INR").toUpperCase();
  const statutory = useMemo(() => getStatutoryLabels("IN"), []);

  const queryRunId = searchParams?.get("runId") || "";
  const [selectedRunId, setSelectedRunId] = useState<string>(queryRunId);

  // Interactive Pre-Flight Checklist ("Before you approve")
  const [preflight, setPreflight] = useState({
    flaggedChecked: false,
    fundingCovered: false,
    statutoryVerified: false,
  });

  // Approver comment composer + optional memo attachment
  const [commentText, setCommentText] = useState("");
  const [attachedMemoName, setAttachedMemoName] = useState<string | null>(null);
  const [attachedMemoUrl, setAttachedMemoUrl] = useState<string | null>(null);
  const [showAttachmentDropzone, setShowAttachmentDropzone] = useState(false);

  // 04b Confirmation Modal (always requires a valid 6-digit TOTP or Email OTP verification code)
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [emailTeamOnRelease, setEmailTeamOnRelease] = useState(true);
  const [otpCode, setOtpCode] = useState("");

  // Load runs list to populate selector and pick latest active run
  const { data: runsData, isLoading: isLoadingRuns } = useQuery<any>({
    queryKey: ["hr-payroll-runs-for-approvals"],
    queryFn: async () => {
      const res = await api.get("/api/v1/hr/payroll/runs");
      return res?.data ?? res ?? {};
    },
    refetchOnWindowFocus: false,
  });

  const runs: any[] = useMemo(() => {
    const raw = runsData?.runs ?? runsData;
    return Array.isArray(raw) ? raw : [];
  }, [runsData]);

  useEffect(() => {
    if (queryRunId) {
      setSelectedRunId(queryRunId);
      return;
    }
    if (!selectedRunId && runs.length > 0) {
      const preferred =
        runs.find((r) => !["completed", "cancelled", "paid"].includes(String(r.displayStatus || r.status).toLowerCase())) ||
        runs[0];
      if (preferred?.id) {
        setSelectedRunId(String(preferred.id));
      }
    }
  }, [queryRunId, runs, selectedRunId]);

  const activeRunId = selectedRunId || runs[0]?.id || "latest";
  const selectedRun = useMemo(
    () => runs.find((r) => String(r.id) === String(activeRunId)) || runs[0] || null,
    [runs, activeRunId],
  );

  const { data: chainData, isLoading: isLoadingChain } = useQuery<any>({
    queryKey: ["paydesk-approval-chain", activeRunId],
    enabled: Boolean(activeRunId),
    queryFn: () => paydeskApi.getRunApprovalChain(activeRunId),
    refetchOnWindowFocus: false,
  });

  const { data: preApproval } = useQuery<any>({
    queryKey: ["paydesk-pre-approval", activeRunId],
    enabled: Boolean(activeRunId),
    queryFn: () => paydeskApi.getPreApprovalSummary(activeRunId),
    refetchOnWindowFocus: false,
  });

  const { data: comments = [], isLoading: isLoadingComments } = useQuery<any[]>({
    queryKey: ["paydesk-run-comments", activeRunId],
    enabled: Boolean(activeRunId),
    queryFn: () => paydeskApi.getRunComments(activeRunId),
    refetchOnWindowFocus: false,
  });

  // Add comment mutation
  const addCommentMutation = useMutation({
    mutationFn: () =>
      paydeskApi.addRunComment(activeRunId, {
        message: commentText.trim(),
        attachmentName: attachedMemoName || undefined,
        attachmentUrl: attachedMemoUrl || undefined,
      }),
    onSuccess: () => {
      toast.success("Comment added to approval thread");
      setCommentText("");
      setAttachedMemoName(null);
      setAttachedMemoUrl(null);
      setShowAttachmentDropzone(false);
      queryClient.invalidateQueries({ queryKey: ["paydesk-run-comments", activeRunId] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to post approver comment"),
  });

  // Direct approval / release mutation (strictly requires an actual 6-digit TOTP or Email OTP code)
  const approveRunMutation = useMutation({
    mutationFn: async (code: string) => {
      const normalizedCode = String(code || "").trim();
      if (!/^\d{6}$/.test(normalizedCode)) {
        throw new Error("Please enter a valid 6-digit verification code (TOTP or Email OTP).");
      }
      return api.post(`/api/v1/figma-suite/payroll/runs/${activeRunId}/submit-2fa`, {
        code: normalizedCode,
        notifyTeam: emailTeamOnRelease,
      });
    },
    onSuccess: () => {
      toast.success("Payroll run approved! Redirecting to bulk payment disbursements...");
      setConfirmOpen(false);
      setOtpCode("");
      queryClient.invalidateQueries({ queryKey: ["paydesk-approval-chain", activeRunId] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-pre-approval", activeRunId] });
      queryClient.invalidateQueries({ queryKey: ["hr-payroll-runs-for-approvals"] });
      router.push(`/hr/payroll/disbursements?runId=${encodeURIComponent(activeRunId)}`);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Could not finalize approval — please verify 6-digit verification code");
    },
  });

  // Build canonical 4-step chain (Prepared -> Reviewed -> Approve -> Release to bank) backed by live chainData
  const approvalTiers = useMemo(() => {
    const rawSteps: any[] = Array.isArray(chainData?.steps) ? chainData.steps : [];
    const approvalStatus = String(chainData?.approvalStatus || selectedRun?.displayStatus || "DRAFT").toUpperCase();
    const isReleased = ["OUTPUTS_GENERATED", "CLOSED", "COMPLETED", "PAID"].includes(approvalStatus);
    const isApproved = isReleased || approvalStatus === "APPROVED";

    const s1 = rawSteps[0];
    const s2 = rawSteps[1];
    const s3 = rawSteps[2];

    return [
      {
        tier: 1,
        title: "Prepared",
        role: s1?.role || "Payroll Analyst",
        actor: s1?.actor || "HR Operations",
        status: s1?.status || "completed",
        actedAt: s1?.actedAt || null,
        icon: "ph ph-file-text",
      },
      {
        tier: 2,
        title: "Reviewed",
        role: s2?.role || "Finance Manager",
        actor: s2?.actor || "Finance Controller",
        status: s2?.status || (isApproved ? "completed" : "pending"),
        actedAt: s2?.actedAt || null,
        icon: "ph ph-magnifying-glass",
      },
      {
        tier: 3,
        title: "Approve",
        role: s3?.role || "Managing Director",
        actor: s3?.actor || "Executive Signatory",
        status: s3?.status || (isReleased ? "completed" : isApproved ? "pending" : "waiting"),
        actedAt: s3?.actedAt || null,
        icon: "ph ph-seal-check",
      },
      {
        tier: 4,
        title: "Release to bank",
        role: "Treasury Disbursement",
        actor: isReleased ? "Dispatched" : "Awaiting final sign-off",
        status: isReleased ? "completed" : "waiting",
        actedAt: null,
        icon: "ph ph-bank",
      },
    ];
  }, [chainData, selectedRun]);

  const funding = preApproval?.funding || {
    requiredNet: Number(selectedRun?.netPay || 0),
    requiredStatutory: Number(selectedRun?.totalDeductions || 0),
    totalRequired: Number(selectedRun?.grossPay || 0),
    availableBalance: 0,
    sufficient: true,
    shortfall: 0,
    accountsCount: 0,
  };
  const blockedCount = Number(preApproval?.blockedTransfers?.count || 0);
  const blockedItems: any[] = Array.isArray(preApproval?.blockedTransfers?.items)
    ? preApproval.blockedTransfers.items
    : [];

  const totalGross = Number(preApproval?.run?.totalGross ?? selectedRun?.grossPay ?? 0);
  const totalNet = Number(preApproval?.run?.totalNet ?? selectedRun?.netPay ?? 0);
  const employeeTaxAndStat = Math.max(0, totalGross - totalNet);
  const employerStatutory = Math.max(
    0,
    Number(funding.requiredStatutory || 0) - employeeTaxAndStat,
  );
  const checkedCount =
    Number(preflight.flaggedChecked) +
    Number(preflight.fundingCovered) +
    Number(preflight.statutoryVerified);

  const activeRunLabel = selectedRun
    ? selectedRun.title ||
      `${SHORT_MONTHS[(Number(selectedRun.periodMonth || 1) - 1) % 12]} ${selectedRun.periodYear} Payroll`
    : preApproval?.run
      ? `${SHORT_MONTHS[(Number(preApproval.run.periodMonth || 1) - 1) % 12]} ${preApproval.run.periodYear} Payroll`
      : "Current Payroll Run";

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Payroll Approvals"
        description="Multi-tier sign-off chain, pre-flight treasury verification, threaded reviewer memos, and 2FA release confirmation."
        badge={
          chainData?.requiresDualApproval ? (
            <Badge variant="purple" className="gap-1">
              <i className="ph ph-shield-check text-xs" />
              Dual Approval Guardrail
            </Badge>
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {runs.length > 0 && (
              <select
                aria-label="Select payroll run"
                value={activeRunId}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title || `${SHORT_MONTHS[(r.periodMonth - 1) % 12]} ${r.periodYear}`} (
                    {r.displayStatus || r.status})
                  </option>
                ))}
              </select>
            )}
            {selectedRun && (
              <Button asChild size="sm" variant="outline" className="h-9 gap-1.5">
                <Link href={`/hr/payroll/runs/${selectedRun.id}`}>
                  <i className="ph ph-table text-sm" />
                  <span>Review Sheet</span>
                </Link>
              </Button>
            )}
            {selectedRun && (
              <Button asChild size="sm" variant="soft" className="h-9 gap-1.5">
                <Link href={`/hr/payroll/runs/${selectedRun.id}/bridge`}>
                  <i className="ph ph-chart-bar-horizontal text-sm" />
                  <span>MoM Bridge</span>
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <PayRunStageBar
        activeStage="review"
        periodLabel={activeRunLabel}
        statusText={
          blockedCount > 0 ? `${blockedCount} blocked transfers` : `${checkedCount}/3 pre-flight checks`
        }
        stages={{
          review: { href: selectedRun ? `/hr/payroll/runs/${selectedRun.id}` : "/hr/payroll/runs" },
          pay: { href: `/hr/payroll/disbursements?runId=${activeRunId}` },
        }}
      />

      {!isLoadingRuns && runs.length === 0 && !preApproval?.run ? (
        <EmptyState
          illustration="permissions"
          title="No payroll runs awaiting approval"
          description="Create and calculate a payroll run first to route it through the multi-tier approval chain."
          actionLabel="Go to Payroll Runs"
          onAction={() => router.push("/hr/payroll/runs")}
        />
      ) : (
        <>
          {/* 3-Tier Approval Chain Card */}
          <Card>
            <PaydeskCardHeader
              title="Approval Chain"
              subtitle="Prepared · Payroll Analyst → Reviewed · Finance Manager → Approve · Managing Director → Release to bank"
              icon="ph ph-git-branch"
              badge={{
                label: String(chainData?.approvalStatus || selectedRun?.displayStatus || "In Review")
                  .replace(/_/g, " "),
                variant: "soft",
              }}
            />
            <CardContent className="p-4 sm:p-5">
              {isLoadingChain ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  <i className="ph ph-spinner-gap animate-spin mr-1.5" />
                  Loading approval workflow chain...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  {approvalTiers.map((t, idx) => {
                    const isDone = t.status === "completed";
                    const isCurrent = t.status === "pending" || t.status === "in_progress";
                    return (
                      <div
                        key={t.tier}
                        className={`relative rounded-xl border p-4 transition-colors ${
                          isDone
                            ? "border-emerald-500/35 bg-emerald-500/[0.04]"
                            : isCurrent
                              ? "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                              : "border-border/80 bg-muted/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span
                            className={`inline-flex size-7 items-center justify-center rounded-lg text-sm ${
                              isDone
                                ? "bg-emerald-500/15 text-emerald-600"
                                : isCurrent
                                  ? "bg-primary/15 text-primary"
                                  : "bg-muted text-muted-foreground"
                            }`}
                          >
                            <i className={isDone ? "ph-bold ph-check" : t.icon} />
                          </span>
                          <Badge
                            variant={isDone ? "success" : isCurrent ? "warning" : "outline"}
                            className="text-[10px] capitalize"
                          >
                            {isDone ? "Completed" : isCurrent ? "Action Needed" : "Waiting"}
                          </Badge>
                        </div>

                        <div className="text-xs font-bold text-foreground">
                          {t.tier}. {t.title}
                        </div>
                        <div className="text-[11px] font-medium text-muted-foreground mt-0.5 truncate">
                          {t.role}
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-foreground/85 truncate">{t.actor}</span>
                          <span className="text-muted-foreground shrink-0 tabular-nums">
                            {formatDateTime(t.actedAt)}
                          </span>
                        </div>

                        {idx < approvalTiers.length - 1 && (
                          <i
                            aria-hidden="true"
                            className="hidden xl:block ph ph-arrow-right absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 text-xs text-muted-foreground/60 bg-card rounded-full"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Main 2-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Pre-Flight Checklist + Threaded Approver Comments */}
            <div className="lg:col-span-7 space-y-6">
              {/* Run Highlights & Pre-Flight Checklist */}
              <Card>
                <PaydeskCardHeader
                  title="Before You Approve"
                  subtitle="Confirm variance checks, corporate treasury coverage, and statutory calculations"
                  icon="ph ph-list-checks"
                  badge={{
                    label: `${checkedCount} of 3 confirmed`,
                    variant: checkedCount === 3 ? "success" : "warning",
                  }}
                />
                <CardContent className="p-4 sm:p-5 space-y-3">
                  {blockedCount > 0 && (
                    <ExplainabilityStrip
                      compact
                      tone="danger"
                      title={`${blockedCount} blocked transfer${blockedCount === 1 ? "" : "s"} detected`}
                      description="Employees with missing bank details or active holds will be skipped during bulk disbursement until resolved."
                      action={
                        selectedRun
                          ? {
                              label: "Inspect Run",
                              href: `/hr/payroll/runs/${selectedRun.id}`,
                            }
                          : undefined
                      }
                    />
                  )}

                  {funding.sufficient === false && funding.shortfall > 0 && (
                    <ExplainabilityStrip
                      compact
                      tone="warning"
                      title="Treasury liquidity shortfall"
                      description={`Funding account is short by ${formatCurrency(funding.shortfall, currency)} to cover full net payout + statutory obligations.`}
                      action={{
                        label: "Bank Accounts",
                        href: "/hr/payroll/bank-accounts",
                      }}
                    />
                  )}

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/15 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
                      <input
                        type="checkbox"
                        checked={preflight.flaggedChecked}
                        onChange={(e) =>
                          setPreflight((p) => ({ ...p, flaggedChecked: e.target.checked }))
                        }
                        className="mt-0.5 size-4 accent-primary rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Checked flagged employees &amp; MoM variances
                          </span>
                          <PaydeskStatusDot
                            status={blockedCount > 0 ? "warning" : "ready"}
                            label={blockedCount > 0 ? `${blockedCount} flagged` : "Clean"}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Reviewed overtime outliers, LOP prorations, and month-on-month net pay
                          bridge before sign-off.
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/15 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
                      <input
                        type="checkbox"
                        checked={preflight.fundingCovered}
                        onChange={(e) =>
                          setPreflight((p) => ({ ...p, fundingCovered: e.target.checked }))
                        }
                        className="mt-0.5 size-4 accent-primary rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Funding account covers net payroll release
                          </span>
                          <PaydeskStatusDot
                            status={funding.sufficient === false ? "missing" : "ready"}
                            label={
                              funding.availableBalance > 0
                                ? formatCompactCurrency(funding.availableBalance, currency)
                                : "Treasury Ready"
                            }
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Verified corporate payroll funding balance covers{" "}
                          {formatCurrency(totalNet, currency)} net transfers.
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/15 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
                      <input
                        type="checkbox"
                        checked={preflight.statutoryVerified}
                        onChange={(e) =>
                          setPreflight((p) => ({ ...p, statutoryVerified: e.target.checked }))
                        }
                        className="mt-0.5 size-4 accent-primary rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Statutory rates &amp; tax tables verified
                          </span>
                          <Badge variant="soft" className="text-[10px]">
                            {statutory.incomeTax} · {statutory.pension} · {statutory.healthInsurance}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Confirmed withholding rules, thresholds, and statutory deductions align
                          with published regulations.
                        </p>
                      </div>
                    </label>
                  </div>
                </CardContent>
              </Card>

              {/* Threaded Approver Comments + Compact AnimatedFileUpload */}
              <Card>
                <PaydeskCardHeader
                  title="Approver Comments & Audit Memos"
                  subtitle="Permanent sign-off notes attached to this payroll run"
                  icon="ph ph-chats-circle"
                  badge={{ label: `${comments.length} note${comments.length === 1 ? "" : "s"}`, variant: "soft" }}
                />
                <CardContent className="p-4 sm:p-5 space-y-4">
                  {isLoadingComments ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">
                      <i className="ph ph-spinner-gap animate-spin mr-1.5" />
                      Loading approval thread...
                    </div>
                  ) : comments.length === 0 ? (
                    <EmptyState
                      compact
                      illustration="chat"
                      title="No reviewer notes yet"
                      description="Add a sign-off memo, variance explanation, or attach supporting approval documentation below."
                    />
                  ) : (
                    <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                      {comments.map((c: any) => {
                        const initials = String(c.authorName || "PA")
                          .split(/\s+/)
                          .map((p) => p[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase();
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-border/75 bg-muted/20 p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                                  {initials}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-foreground truncate">
                                      {c.authorName}
                                    </span>
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                      {c.authorRole || "Approver"}
                                    </Badge>
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                                {formatDateTime(c.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
                              {c.message}
                            </p>
                            {c.attachmentName && (
                              <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-2.5 py-1 text-[11px] text-primary">
                                <i className="ph ph-paperclip text-xs" />
                                <span className="font-medium">{c.attachmentName}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Comment Composer */}
                  <div className="pt-3 border-t border-border/70 space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="approver-comment" className="text-xs font-semibold">
                        Add Reviewer Note
                      </Label>
                      <textarea
                        id="approver-comment"
                        rows={3}
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Record variance sign-off, bonus confirmation, or treasury instructions..."
                        className="w-full rounded-xl border border-input bg-background p-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>

                    {showAttachmentDropzone && (
                      <AnimatedFileUpload
                        variant="compact"
                        accept=".pdf,.xlsx,.csv,.png,.jpg,.docx"
                        title="Attach approval memo"
                        subtitle="PDF, spreadsheet, or signed memo"
                        currentFileName={attachedMemoName}
                        onClearCurrent={() => {
                          setAttachedMemoName(null);
                          setAttachedMemoUrl(null);
                        }}
                        onFileSelect={(file) => {
                          setAttachedMemoName(file.name);
                          setAttachedMemoUrl(`memo://${encodeURIComponent(file.name)}`);
                          toast.success(`Attached "${file.name}" to comment`);
                        }}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setShowAttachmentDropzone((v) => !v)}
                        className="gap-1.5"
                      >
                        <i className="ph ph-paperclip text-xs" />
                        <span>
                          {attachedMemoName
                            ? `Memo: ${attachedMemoName}`
                            : showAttachmentDropzone
                              ? "Hide Attachment"
                              : "Attach Approval Memo"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={!commentText.trim() || addCommentMutation.isPending}
                        onClick={() => addCommentMutation.mutate()}
                        className="gap-1.5"
                      >
                        <i className="ph ph-paper-plane-tilt text-sm" />
                        <span>{addCommentMutation.isPending ? "Posting..." : "Post Comment"}</span>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Financial Summary Card + Primary Approve CTA */}
            <div className="lg:col-span-5 space-y-4">
              <Card className="overflow-hidden">
                <PaydeskCardHeader
                  title="Financial Summary"
                  subtitle={`Run breakdown for ${activeRunLabel}`}
                  icon="ph ph-receipt"
                  badge={{
                    label: `${preApproval?.run?.employeeCount ?? selectedRun?.employeeCount ?? 0} employees`,
                    variant: "soft",
                  }}
                />
                <div>
                  <PaydeskDetailRow
                    label="Gross Payroll"
                    subtitle="Total earnings before deductions"
                    value={formatCurrency(totalGross, currency)}
                  />
                  <PaydeskDetailRow
                    label={`Employee ${statutory.incomeTax} & Statutory`}
                    subtitle="Tax, pension, health & loan recoveries"
                    value={formatCurrency(-employeeTaxAndStat, currency, { signed: true })}
                  />
                  <PaydeskDetailRow
                    label="Net Pay (Bank Release)"
                    subtitle="Total cash transferred to employee accounts"
                    emphasis
                    value={formatCurrency(totalNet, currency)}
                  />
                  <PaydeskDetailRow
                    label="Employer Statutory"
                    subtitle={`Employer ${statutory.pension}, ${statutory.healthInsurance} & statutory share`}
                    value={formatCurrency(employerStatutory, currency)}
                  />
                  <PaydeskDetailRow
                    label="Total Cash + Statutory Outflow"
                    subtitle="Combined payroll funding requirement"
                    value={formatCurrency(funding.totalRequired || totalGross + employerStatutory, currency)}
                  />
                  <PaydeskDetailRow
                    label="Blocked Transfers"
                    status={blockedCount > 0 ? "missing" : "ready"}
                    chip={
                      <Badge variant={blockedCount > 0 ? "destructive" : "success"}>
                        {blockedCount > 0 ? `${blockedCount} blocked` : "All clear"}
                      </Badge>
                    }
                  />
                </div>

                <CardContent className="p-4 sm:p-5 border-t border-border/75 bg-muted/15 space-y-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full gap-2 font-semibold"
                    onClick={() => {
                      setOtpCode("");
                      setConfirmOpen(true);
                    }}
                  >
                    <i className="ph ph-shield-check text-base" />
                    <span>Approve &amp; Confirm Run</span>
                  </Button>
                  <p className="text-[11px] text-center text-muted-foreground">
                    {checkedCount < 3
                      ? `${3 - checkedCount} pre-flight item${3 - checkedCount === 1 ? "" : "s"} remaining — you can review them in the confirmation step.`
                      : "All pre-flight checks confirmed. Ready for final release."}
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}

      {/* 04b Approve Confirm Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent variant="modal" className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <i className="ph ph-shield-check text-lg text-primary" />
              <span>Confirm Payroll Approval</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Final sign-off for {activeRunLabel}. Once confirmed, bank payout files can be
              generated and dispatched from Bulk Payment.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="rounded-xl border border-border/80 overflow-hidden bg-muted/15">
              <PaydeskDetailRow
                label="Net Pay to Disburse"
                emphasis
                value={formatCurrency(totalNet, currency)}
              />
              <PaydeskDetailRow
                label="Funding Account"
                subtitle={
                  funding.accountsCount > 0
                    ? `${funding.accountsCount} corporate account${funding.accountsCount === 1 ? "" : "s"} connected`
                    : "Primary corporate payroll account"
                }
                chip={
                  <Badge variant={funding.sufficient === false ? "destructive" : "success"}>
                    {funding.sufficient === false ? "Shortfall" : "Sufficient"}
                  </Badge>
                }
                value={
                  funding.availableBalance > 0
                    ? formatCompactCurrency(funding.availableBalance, currency)
                    : "Verified"
                }
              />
              <PaydeskDetailRow
                label="Transfers Ready"
                value={`${Math.max(0, Number(preApproval?.run?.employeeCount ?? selectedRun?.employeeCount ?? 0) - blockedCount)} / ${preApproval?.run?.employeeCount ?? selectedRun?.employeeCount ?? 0}`}
              />
            </div>

            {blockedCount > 0 && (
              <ExplainabilityStrip
                compact
                tone="danger"
                title={`${blockedCount} blocked transfer${blockedCount === 1 ? "" : "s"}`}
                description={
                  <div className="space-y-1 mt-1">
                    <p>
                      These employees will be held back from bank file generation until their
                      details are fixed:
                    </p>
                    <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                      {blockedItems.slice(0, 3).map((b: any) => (
                        <li key={b.employeeId || b.payslipId}>
                          <strong className="text-foreground">{b.employeeName}</strong> —{" "}
                          {(b.reasons || []).join(", ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                }
              />
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={emailTeamOnRelease}
                onChange={(e) => setEmailTeamOnRelease(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <span className="text-foreground leading-snug">
                Email Finance &amp; Payroll team when bank files are sent
              </span>
            </label>

            <div className="pt-2 border-t border-border/70">
              <AnimatedOtpVerification
                embedded
                autoFocus
                value={otpCode}
                onChange={setOtpCode}
                title="2FA Sign-Off Verification Required"
                subtitle="Enter your 6-digit authenticator (TOTP) or Email OTP verification code to authorize payroll approval."
                submitLabel="Verify & Approve Run"
                verifiedTitle="Run Approved"
                verifiedSubtitle="Proceeding to Bulk Payment..."
                showResend={false}
                onVerify={async (code) => {
                  const trimmed = String(code || "").trim();
                  if (!/^\d{6}$/.test(trimmed)) {
                    return { ok: false, error: "Enter a valid 6-digit verification code" };
                  }
                  setOtpCode(trimmed);
                  try {
                    await approveRunMutation.mutateAsync(trimmed);
                    return { ok: true };
                  } catch (err: any) {
                    return { ok: false, error: err?.message || "Verification failed" };
                  }
                }}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={approveRunMutation.isPending || !/^\d{6}$/.test(otpCode.trim())}
              onClick={() => approveRunMutation.mutate(otpCode.trim())}
              className="gap-1.5"
            >
              <i className="ph ph-bank text-xs" />
              <span>
                {approveRunMutation.isPending
                  ? "Approving..."
                  : "Verify Code & Approve Run"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PayrollApprovalsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full py-16 text-center text-muted-foreground">
          <i className="ph ph-spinner-gap animate-spin text-2xl mr-2 align-middle" />
          Loading payroll approvals...
        </div>
      }
    >
      <PayrollApprovalsContent />
    </Suspense>
  );
}
