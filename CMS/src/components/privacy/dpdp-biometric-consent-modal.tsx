"use client";

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BIOMETRIC_CONSENT_POLICY_VERSION,
  DEFAULT_NON_BIOMETRIC_FALLBACKS,
  type BiometricConsentNotice,
  type BiometricConsentRecord,
  type NonBiometricFallbackMethod,
} from "@/lib/constants/biometric-consent";
import { useIndianLocale } from "@/lib/i18n/indian-locales";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { toast } from "sonner";

function getErrMsg(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

export interface DpdpBiometricConsentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  consent: BiometricConsentRecord | null;
  notice: BiometricConsentNotice | null;
  onDecisionRecorded?: (next: BiometricConsentRecord) => void;
}

/**
 * FIX-035 (GAP-028 / GAP-031): Accessible DPDP Biometric Consent Modal.
 * - Checkbox is NEVER preselected (`false` by default).
 * - No biometric enrollment can start before explicit user opt-in.
 * - Supports Agree & Continue, Decline Biometric Enrollment, View Privacy Notice, and Withdraw Consent.
 */
export function DpdpBiometricConsentModal({
  open,
  onOpenChange,
  consent,
  notice,
  onDecisionRecorded,
}: DpdpBiometricConsentModalProps) {
  const { t } = useIndianLocale();
  const qc = useQueryClient();
  // STRICT RULE: Never preselect biometric consent
  const [explicitlyChecked, setExplicitlyChecked] = useState(false);
  const [privacyNoticeExpanded, setPrivacyNoticeExpanded] = useState(false);
  const [selectedFallback, setSelectedFallback] = useState<NonBiometricFallbackMethod>(
    consent?.preferredFallbackMethod || "web_check_in"
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["me-smart-attendance-status"] });
    qc.invalidateQueries({ queryKey: ["me-biometric-consent"] });
  };

  const decisionMutation = useMutation({
    mutationFn: async (decision: "granted" | "declined") => {
      return await api.post<{ consent?: BiometricConsentRecord }>("/v1/me/privacy/biometric-consent", {
        decision,
        explicitConfirmation: decision === "granted" ? explicitlyChecked : false,
        policyVersion: notice?.policyVersion || BIOMETRIC_CONSENT_POLICY_VERSION,
        preferredFallbackMethod: selectedFallback,
      });
    },
    onSuccess: (res, decision) => {
      setExplicitlyChecked(false);
      invalidate();
      if (res?.consent) onDecisionRecorded?.(res.consent);
      toast.success(
        decision === "granted"
          ? "Explicit biometric consent recorded. You may now proceed with enrollment."
          : "Biometric enrollment declined. Non-biometric attendance remains active with zero penalty."
      );
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      toast.error(getErrMsg(err, "Unable to save biometric consent preference."));
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: async () => {
      return await api.post<{ consent?: BiometricConsentRecord }>("/v1/me/privacy/biometric-consent/withdraw", {
        preferredFallbackMethod: selectedFallback,
        reason: "Employee initiated withdrawal via DPDP Biometric Consent controls.",
      });
    },
    onSuccess: (res) => {
      setExplicitlyChecked(false);
      invalidate();
      if (res?.consent) onDecisionRecorded?.(res.consent);
      toast.success("Biometric consent withdrawn and face profile deactivated. Non-biometric fallback is active.");
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      toast.error(getErrMsg(err, "Failed to withdraw biometric consent."));
    },
  });

  const isGranted = consent?.status === "granted";
  const busy = decisionMutation.isPending || withdrawMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setExplicitlyChecked(false);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        variant="modal"
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
        data-testid="dpdp-biometric-consent-modal"
      >
        <DialogHeader className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="size-5 text-primary shrink-0" aria-hidden="true" />
            <Badge variant="outline">
              Policy {notice?.policyVersion || BIOMETRIC_CONSENT_POLICY_VERSION}
            </Badge>
            <Badge variant={isGranted ? "success" : "warning"}>
              Status: {consent?.status || "not_recorded"}
            </Badge>
          </div>
          <DialogTitle className="text-xl font-bold">
            {t("consent.biometricTitle", "Biometric Attendance Consent (DPDP)")}
          </DialogTitle>
          <DialogDescription className="text-base text-foreground/85 leading-relaxed">
            Participation in facial attendance verification is voluntary. Review how your data is processed below before
            choosing whether to opt in or use a non-biometric attendance method.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-base">
          <dl className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
            <div>
              <dt className="font-bold text-foreground">1. What biometric data is collected</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.dataCollected ||
                  "A reference facial verification descriptor derived from your live enrollment photo when you explicitly opt in."}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">2. Why it is collected &amp; how it is used</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.usageScope ||
                  "Used strictly for workplace attendance verification within your organization's workspace."}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">3. Local / remote processing status</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.processingDescription ||
                  "Production biometric matching stays fail-closed until verified self-hosted PAD and legal approval are complete."}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">4. Who can access it</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.accessRestrictions ||
                  "Restricted to authorized HR/Attendance Administrators in your tenant. Biometric payloads are never shown in consent status APIs."}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">5. Retention &amp; withdrawal rights</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.retentionPolicyNote ||
                  "Withdrawal immediately deactivates your face profile while statutory attendance muster rolls follow applicable employer retention policies."}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">6. What happens if you decline</dt>
              <dd className="text-foreground/85 mt-0.5">
                {notice?.declineConsequences ||
                  "Zero penalty. You can immediately use Web Check-In, Supervisor-Approved Regularization, or Kiosk PIN attendance."}
              </dd>
            </div>
          </dl>

          {/* Expandable Full Privacy Notice */}
          <div className="rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setPrivacyNoticeExpanded((v) => !v)}
              aria-expanded={privacyNoticeExpanded}
              data-testid="view-privacy-notice-btn"
              className="w-full min-h-11 px-4 py-2 flex items-center justify-between text-sm font-semibold text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FileText className="size-4 text-primary" aria-hidden="true" />
                View Privacy Notice &amp; Governance Disclaimer
              </span>
              {privacyNoticeExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
            {privacyNoticeExpanded && (
              <div className="px-4 pb-4 pt-1 text-sm text-foreground/85 space-y-2 border-t border-border">
                <p>{notice?.withdrawalInstructions}</p>
                <p className="text-xs text-muted-foreground">{notice?.legalReviewDisclaimer}</p>
              </div>
            )}
          </div>

          {/* Non-Biometric Fallback Preference */}
          <div className="space-y-1.5">
            <label htmlFor="dpdp-fallback-method" className="block text-sm font-semibold text-foreground">
              Preferred Non-Biometric Attendance Method (used if declined or withdrawn)
            </label>
            <select
              id="dpdp-fallback-method"
              value={selectedFallback}
              onChange={(e) => setSelectedFallback(e.target.value as NonBiometricFallbackMethod)}
              className="w-full min-h-11 rounded-md border border-input bg-background px-3 text-base"
            >
              {(notice?.supportedFallbacks || DEFAULT_NON_BIOMETRIC_FALLBACKS).map((fb) => (
                <option key={fb.method} value={fb.method}>
                  {fb.label}
                </option>
              ))}
            </select>
          </div>

          {/* Explicit Unchecked Opt-In Checkbox */}
          {!isGranted && (
            <label
              htmlFor="dpdp-explicit-consent-checkbox"
              className="flex items-start gap-3 rounded-lg border border-border bg-card p-3.5 min-h-11 cursor-pointer"
            >
              <input
                id="dpdp-explicit-consent-checkbox"
                data-testid="dpdp-consent-checkbox"
                type="checkbox"
                checked={explicitlyChecked}
                onChange={(e) => setExplicitlyChecked(e.target.checked)}
                className="h-5 w-5 mt-0.5 rounded border-border shrink-0"
              />
              <span className="text-sm leading-relaxed text-foreground">
                I have read the disclosure above and freely give my explicit consent to process my facial verification
                descriptor solely for workplace attendance verification. I understand I may decline or withdraw consent at
                any time without penalty.
              </span>
            </label>
          )}
        </div>

        <DialogFooter className="flex flex-col sm:flex-row sm:justify-between gap-2 pt-3 border-t border-border">
          {isGranted ? (
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={busy}
              onClick={() => withdrawMutation.mutate()}
              data-testid="withdraw-biometric-consent-btn"
            >
              {withdrawMutation.isPending ? (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              ) : (
                <ShieldOff className="size-4 mr-1.5" />
              )}
              {t("consent.withdraw", "Withdraw Consent")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => decisionMutation.mutate("declined")}
              data-testid="decline-biometric-consent-btn"
            >
              {decisionMutation.isPending && decisionMutation.variables === "declined" && (
                <Loader2 className="size-4 animate-spin mr-1.5" />
              )}
              {t("consent.decline", "Decline Biometric Enrollment")}
            </Button>
          )}

          <div className="flex flex-wrap gap-2 justify-end">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
              {t("action.close", "Close")}
            </Button>
            {!isGranted && (
              <Button
                type="button"
                variant="primary"
                className="min-h-11 px-5"
                disabled={busy || !explicitlyChecked}
                onClick={() => decisionMutation.mutate("granted")}
                data-testid="agree-biometric-consent-btn"
              >
                {decisionMutation.isPending && decisionMutation.variables === "granted" ? (
                  <Loader2 className="size-4 animate-spin mr-1.5" />
                ) : (
                  <CheckCircle2 className="size-4 mr-1.5" />
                )}
                {t("consent.agreeContinue", "Agree and Continue")}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Accessible Non-Biometric Attendance Fallback Panel displayed whenever an employee
 * declines or withdraws biometric consent (or has not yet opted in).
 */
export function NonBiometricFallbackCard({
  consent,
  notice,
  onOpenConsentModal,
}: {
  consent: BiometricConsentRecord | null;
  notice: BiometricConsentNotice | null;
  onOpenConsentModal: () => void;
}) {
  const { t } = useIndianLocale();
  const status = consent?.status || "not_recorded";
  const fallbacks = notice?.supportedFallbacks || DEFAULT_NON_BIOMETRIC_FALLBACKS;

  return (
    <Card
      className="border border-border bg-card"
      data-testid="non-biometric-fallback-card"
      role="region"
      aria-label="Non-Biometric Attendance Alternatives"
    >
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {status === "granted" ? (
                <ShieldCheck className="size-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <ShieldAlert className="size-5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              )}
              <CardTitle className="text-base font-bold">
                {t("consent.fallbackTitle", "Non-Biometric Attendance Alternatives")}
              </CardTitle>
              <Badge variant={status === "granted" ? "success" : "warning"} data-testid="biometric-consent-status-badge">
                {status === "granted"
                  ? "Consent Granted"
                  : status === "declined"
                    ? "Declined — Non-Biometric Active"
                    : status === "withdrawn"
                      ? "Consent Withdrawn — Non-Biometric Active"
                      : "Consent Required Before Enrollment"}
              </Badge>
            </div>
            <CardDescription className="text-sm text-foreground/80">
              {status === "granted"
                ? "You have opted into biometric verification. You can review the disclosure or withdraw consent anytime."
                : "Biometric enrollment is paused until you explicitly opt in. Use any supported non-biometric attendance method below with zero penalty."}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            onClick={onOpenConsentModal}
            data-testid="manage-biometric-consent-btn"
          >
            <KeyRound className="size-4 mr-1.5" aria-hidden="true" />
            {status === "granted" ? "Manage / Withdraw Consent" : "Review Biometric Consent"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {fallbacks.map((fb) => (
          <div key={fb.method} className="rounded-lg border border-border bg-muted/25 p-3.5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">{fb.label}</p>
              <p className="text-xs text-foreground/80 leading-relaxed">{fb.description}</p>
            </div>
            <Link href={fb.route}>
              <Button type="button" variant="outline" className="w-full min-h-11 text-sm">
                Open {fb.method === "web_check_in" ? "Web Attendance" : fb.method === "regularization_approval" ? "Regularization" : "Kiosk Mode"}
              </Button>
            </Link>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
