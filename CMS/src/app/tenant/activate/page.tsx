"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { TurnstileWidget, TurnstileWidgetRef } from "@/src/components/security/turnstile-widget";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";

interface InvitationInfo {
  valid: boolean;
  status?: string;
  code?: string;
  error?: string;
  tenantName?: string;
  tenantSlug?: string;
  tenantLogoUrl?: string | null;
  adminName?: string;
  adminEmail?: string;
  maskedEmail?: string;
  expiresAt?: string;
  emailVerified?: boolean;
  setupToken?: string | null;
  loginUrl?: string;
}

function TenantActivateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReduced = useReducedMotion();

  const token = (searchParams.get("token") || "").trim();

  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<InvitationInfo | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpError, setOtpError] = useState("");
  const isTurnstileDisabledInLocalDev =
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_TURNSTILE_ENFORCEMENT_MODE === "off";
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReady, setTurnstileReady] = useState(isTurnstileDisabledInLocalDev);
  const [turnstileError, setTurnstileError] = useState(false);
  const turnstileRef = useRef<TurnstileWidgetRef>(null);

  const handleTurnstileSuccess = useCallback((t: string) => {
    setTurnstileToken(t);
    setTurnstileReady(true);
    setTurnstileError(false);
  }, []);
  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken("");
    setTurnstileReady(false);
  }, []);
  const handleTurnstileError = useCallback(() => {
    setTurnstileReady(false);
    setTurnstileError(true);
  }, []);
  const resetTurnstile = useCallback(() => {
    turnstileRef.current?.reset();
    setTurnstileToken("");
    setTurnstileReady(isTurnstileDisabledInLocalDev);
    setTurnstileError(false);
  }, [isTurnstileDisabledInLocalDev]);

  const [devNote, setDevNote] = useState("");

  useEffect(() => {
    if (!token) {
      setInfo({
        valid: false,
        code: "INVITATION_INVALID",
        error: "No activation token found in this link. Please open the full invitation URL sent to your email.",
      });
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/onboarding/invitation/${encodeURIComponent(token)}`);
        if (!cancelled) {
          setInfo(res);
          if (res?.emailVerified && res?.setupToken) {
            try {
              sessionStorage.setItem("hrms_onboarding_setup_token", res.setupToken);
              sessionStorage.setItem("hrms_onboarding_invite_token", token);
            } catch {}
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          const payload = err?.data || {};
          setInfo({
            valid: false,
            code: payload.code || "INVITATION_INVALID",
            error: payload.error || err?.message || "This invitation link is invalid or has expired.",
            tenantName: payload.tenantName,
            adminEmail: payload.adminEmail,
            loginUrl: payload.loginUrl,
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const nextPasswordUrl = `/tenant/setup-password?token=${encodeURIComponent(token)}`;

  async function handleSendOtp() {
    if (!token || sendingOtp || cooldown > 0) return;
    if (!isTurnstileDisabledInLocalDev && !turnstileToken && !turnstileError) {
      setOtpError("Please complete the security verification challenge first.");
      return;
    }
    setSendingOtp(true);
    setOtpError("");
    try {
      const res = await api.post(`/onboarding/invitation/${encodeURIComponent(token)}/send-otp`, {
        turnstileToken: turnstileToken || undefined,
      });
      setOtpSent(true);
      setCooldown(30);
      if (res?.devDeliveryNote) setDevNote(res.devDeliveryNote);
    } catch (err: any) {
      const wait = err?.data?.waitSeconds;
      if (wait) setCooldown(Number(wait));
      const msg = err?.message || "Could not send verification code.";
      setOtpError(msg);
      toast.error(msg);
    } finally {
      resetTurnstile();
      setSendingOtp(false);
    }
  }

  async function handleVerifyOtp(code: string) {
    if (!token || verifying) return { ok: false, error: "Verification already in progress." };
    setVerifying(true);
    setOtpError("");
    try {
      const res = await api.post(`/onboarding/invitation/${encodeURIComponent(token)}/verify-email`, {
        code: code.trim(),
      });
      if (res?.setupToken) {
        try {
          sessionStorage.setItem("hrms_onboarding_setup_token", res.setupToken);
          sessionStorage.setItem("hrms_onboarding_invite_token", token);
        } catch {}
        window.setTimeout(() => router.push(nextPasswordUrl), 700);
        return { ok: true };
      }
      return { ok: false, error: "Verification succeeded without setup token. Please retry." };
    } catch (err: any) {
      const msg = err?.message || "Invalid or expired verification code.";
      setOtpError(msg);
      toast.error(msg);
      return { ok: false, error: msg };
    } finally {
      setVerifying(false);
    }
  }

  if (!loading && !info?.valid) {
    const isAlreadyActivated = info?.code === "INVITATION_ALREADY_ACTIVATED";
    const headline =
      info?.code === "INVITATION_EXPIRED"
        ? "Uh-oh! This invitation link expired"
        : isAlreadyActivated
          ? "This workspace is already activated"
          : info?.code === "INVITATION_REVOKED"
            ? "This invitation link was replaced"
            : "Uh-oh! Invalid invitation link";

    return (
      <CompassOtterErrorShell
        code="404"
        testId="invitation-error-card"
        brandName={info?.tenantName || "MasterHRMS"}
        brandHref={info?.loginUrl || "/login"}
        topActionLabel="Sign in"
        topActionHref={info?.loginUrl || "/login"}
        headline={headline}
        subcopy={
          info?.error ||
          "This workspace activation token is invalid, expired, or no longer active. Please sign in or request a new invitation link."
        }
        primaryLabel={isAlreadyActivated ? "Sign In to Workspace" : "Go to Sign In"}
        primaryHref={info?.loginUrl || "/login"}
        primaryIcon={<ArrowRight className="h-[15px] w-[15px]" strokeWidth={2.25} />}
      />
    );
  }

  return (
    <OnboardingShell
      activeStep="activate"
      tenantName={info?.tenantName}
      tenantLogoUrl={info?.tenantLogoUrl}
      adminEmail={info?.adminEmail}
      stepCaption="Verify Your Workspace Invitation"
      fullBleed
      hideHeaderActions
    >
      <div className="w-full max-w-[540px]" data-testid="tenant-activate-card">
        {loading || !info ? (
          <div className="py-20 flex flex-col items-center gap-4 text-center">
            <div className="size-12 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center">
              <Loader2 className="size-5 animate-spin text-zinc-900 dark:text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                Verifying your workspace invitation…
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Validating cryptographic signature and expiration window.
              </p>
            </div>
          </div>
        ) : (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="text-center space-y-2.5">
              <div className="mx-auto size-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs flex items-center justify-center">
                <ShieldCheck className="size-5 text-zinc-900 dark:text-white" />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Activate Your Organization Workspace
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                Verify your administrator email to set your password and configure{" "}
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{info.tenantName}</strong>.
                {info.expiresAt && (
                  <span className="block text-xs text-zinc-400 mt-1">
                    Invitation valid until {new Date(info.expiresAt).toLocaleDateString()}
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-dashed border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                  <Building2 className="size-3.5" />
                  Organization
                </span>
                <span className="text-sm font-semibold text-zinc-950 dark:text-white truncate">
                  {info.tenantName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-dashed border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                  <User className="size-3.5" />
                  Administrator
                </span>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {info.adminName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                  <Mail className="size-3.5" />
                  Registered Email
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {info.adminEmail}
                  <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                </span>
              </div>
            </div>

            {info.emailVerified && info.setupToken ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-5 text-center space-y-3">
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  Your email identity is verified. Continue to create your password.
                </p>
                <Button
                  type="button"
                  onClick={() => router.push(nextPasswordUrl)}
                  className="min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 font-semibold gap-2 px-6"
                  data-testid="continue-to-password-btn"
                >
                  Continue to Password Setup
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            ) : !otpSent ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 px-4 py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  We will send a one-time 6-digit verification code to{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">{info.maskedEmail || info.adminEmail}</strong>{" "}
                  to confirm ownership.
                </div>

                {otpError && (
                  <p className="text-xs text-destructive text-center font-medium">{otpError}</p>
                )}

                {!isTurnstileDisabledInLocalDev && (
                  <div className="flex flex-col items-center gap-1.5">
                    <TurnstileWidget
                      ref={turnstileRef}
                      action="onboarding_send_otp"
                      onSuccess={handleTurnstileSuccess}
                      onExpire={handleTurnstileExpire}
                      onError={handleTurnstileError}
                      size="flexible"
                      className="w-full"
                    />
                  </div>
                )}

                <Button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={sendingOtp || (!isTurnstileDisabledInLocalDev && !turnstileReady && !turnstileError)}
                  className="w-full min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 text-sm font-semibold gap-2 shadow-xs"
                  data-testid="send-activation-otp-btn"
                >
                  {sendingOtp ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                  Send Verification Code to Email
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-center space-y-1">
                  <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                    Enter 6-Digit Verification Code
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Sent to <strong className="text-zinc-900 dark:text-zinc-100">{info.maskedEmail || info.adminEmail}</strong>
                  </p>
                </div>

                <AnimatedOtpVerification
                  embedded
                  showShield
                  showResend={false}
                  onVerify={handleVerifyOtp}
                  onContinue={() => router.push(nextPasswordUrl)}
                  autoContinueMs={550}
                  submitLabel="Verify Email Code"
                  continueLabel="Continue to Password Setup"
                  errorMessage={otpError || null}
                  inputTestId="activation-otp-input"
                />

                {devNote && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5 text-center">
                    {devNote}
                  </p>
                )}

                {!isTurnstileDisabledInLocalDev && (
                  <div className="flex flex-col items-center gap-1.5 pt-1">
                    <TurnstileWidget
                      ref={turnstileRef}
                      action="onboarding_send_otp"
                      onSuccess={handleTurnstileSuccess}
                      onExpire={handleTurnstileExpire}
                      onError={handleTurnstileError}
                      size="flexible"
                      className="w-full"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Didn&apos;t receive the code?</span>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={sendingOtp || cooldown > 0 || (!isTurnstileDisabledInLocalDev && !turnstileReady && !turnstileError)}
                    className="inline-flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </OnboardingShell>
  );
}

export default function TenantActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center bg-[#F5F6F8] dark:bg-[#090B10]">
          <Loader2 className="size-7 animate-spin text-zinc-900 dark:text-white" />
        </div>
      }
    >
      <TenantActivateContent />
    </Suspense>
  );
}
