"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { api, setToken } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { CompassOtterErrorShell } from "@/components/error-pages/compass-otter-error-shell";
import { PasswordStrengthField } from "@/components/password-strength";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from "lucide-react";

function SetupPasswordContent() {
  const router = useRouter();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const prefersReduced = useReducedMotion();

  const tokenFromUrl = (searchParams.get("token") || "").trim();

  const [loading, setLoading] = useState(true);
  const [inviteToken, setInviteToken] = useState(tokenFromUrl);
  const [setupToken, setSetupToken] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [tenantLogoUrl, setTenantLogoUrl] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const storedInvite =
          typeof window !== "undefined" ? sessionStorage.getItem("hrms_onboarding_invite_token") || "" : "";
        const storedSetup =
          typeof window !== "undefined" ? sessionStorage.getItem("hrms_onboarding_setup_token") || "" : "";
        const resolvedInvite = tokenFromUrl || storedInvite;
        setInviteToken(resolvedInvite);

        if (!resolvedInvite) {
          setErrorBanner("Invitation session is missing. Please open your invitation link again.");
          setLoading(false);
          return;
        }

        const res = await api.get(`/onboarding/invitation/${encodeURIComponent(resolvedInvite)}`);
        if (cancelled) return;

        setTenantName(res?.tenantName || "Your Workspace");
        setTenantLogoUrl(res?.tenantLogoUrl || "");
        setAdminEmail(res?.adminEmail || "");

        const activeSetupToken = storedSetup || res?.setupToken || "";
        if (!activeSetupToken) {
          toast.info("Please verify your email first before creating a password.");
          router.replace(`/tenant/activate?token=${encodeURIComponent(resolvedInvite)}`);
          return;
        }
        setSetupToken(activeSetupToken);
      } catch (err: any) {
        if (!cancelled) {
          setErrorBanner(
            err?.data?.error || err?.message || "Your activation session expired. Please verify your invitation again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tokenFromUrl, router]);

  const checks = useMemo(
    () => [
      { label: "At least 8 characters", ok: password.length >= 8 },
      { label: "Uppercase letter (A–Z)", ok: /[A-Z]/.test(password) },
      { label: "Lowercase letter (a–z)", ok: /[a-z]/.test(password) },
      { label: "Number (0–9)", ok: /\d/.test(password) },
      { label: "Special character (!@#$…)", ok: /[^A-Za-z0-9]/.test(password) },
      { label: "Passwords match", ok: password.length > 0 && password === confirmPassword },
    ],
    [password, confirmPassword]
  );

  const allValid = checks.every((c) => c.ok);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allValid || submitting) return;

    setSubmitting(true);
    setErrorBanner("");

    try {
      const res = await api.post("/onboarding/setup-password", {
        token: inviteToken,
        setupToken,
        password,
        confirmPassword,
      });

      if (res?.token) {
        setToken(res.token, res.pqcProof);
      }
      try {
        sessionStorage.removeItem("hrms_onboarding_setup_token");
        sessionStorage.removeItem("hrms_onboarding_invite_token");
      } catch {}

      qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      router.push(res?.nextRoute || "/onboarding/personal-profile");
    } catch (err: any) {
      const msg = err?.data?.error || err?.message || "Failed to save password.";
      setErrorBanner(msg);
      toast.error(msg);
      if (err?.data?.code === "SETUP_TOKEN_EXPIRED" && inviteToken) {
        router.replace(`/tenant/activate?token=${encodeURIComponent(inviteToken)}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!loading && errorBanner && !setupToken) {
    const returnHref = inviteToken
      ? `/tenant/activate?token=${encodeURIComponent(inviteToken)}`
      : "/login";
    return (
      <CompassOtterErrorShell
        code="404"
        testId="setup-password-invalid-token"
        brandName={tenantName || "MasterHRMS"}
        brandHref={returnHref}
        topActionLabel="Sign in"
        topActionHref="/login"
        headline="Uh-oh! Verification session expired"
        subcopy={errorBanner}
        primaryLabel={inviteToken ? "Return to Verification" : "Go to Sign In"}
        primaryHref={returnHref}
        primaryIcon={<ArrowLeft className="h-[15px] w-[15px]" strokeWidth={2.25} />}
      />
    );
  }

  return (
    <OnboardingShell
      activeStep="password"
      tenantName={tenantName}
      tenantLogoUrl={tenantLogoUrl}
      adminEmail={adminEmail}
      stepCaption="Create Administrator Password"
      fullBleed
      hideHeaderActions
    >
      <div className="w-full max-w-[540px]" data-testid="setup-password-card">
        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-center">
            <Loader2 className="size-6 animate-spin text-zinc-900 dark:text-white" />
            <p className="text-sm text-zinc-500">Preparing password setup…</p>
          </div>
        ) : (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="text-center space-y-2">
              <div className="mx-auto size-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs flex items-center justify-center">
                <KeyRound className="size-5 text-zinc-900 dark:text-white" />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Create Your Administrator Password
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Securing access for <strong className="text-zinc-900 dark:text-zinc-100">{adminEmail}</strong> ({tenantName}).
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 px-3.5 py-2.5 text-xs">
                <Building2 className="size-4 text-zinc-500 shrink-0" />
                <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{tenantName}</span>
                <span className="text-zinc-400">&middot;</span>
                <span className="text-zinc-500 dark:text-zinc-400 truncate">{adminEmail}</span>
              </div>

              <div className="pt-2 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                <PasswordStrengthField
                  inputId="setup-new-password"
                  inputTestId="setup-password-input"
                  label="Create Password"
                  value={password}
                  onChange={setPassword}
                  onSuggest={(suggested) => setConfirmPassword(suggested)}
                  placeholder="Create a strong password"
                  required
                />
              </div>

              <div className="space-y-1.5 pt-2 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                <Label htmlFor="setup-confirm-password" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Confirm Password
                </Label>
                <div className="relative">
                  <Input
                    id="setup-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    required
                    className="min-h-11 pe-11 text-sm rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 size-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 p-4 space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-zinc-400">
                  Security Requirements
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {checks.map((c) => (
                    <div key={c.label} className="flex items-center gap-2 text-xs">
                      {c.ok ? (
                        <Check className="size-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <X className="size-3.5 text-zinc-300 dark:text-zinc-600 shrink-0" />
                      )}
                      <span
                        className={
                          c.ok ? "text-emerald-700 dark:text-emerald-400 font-medium" : "text-zinc-500 dark:text-zinc-400"
                        }
                      >
                        {c.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {errorBanner && (
                <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 font-medium">
                  {errorBanner}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push(`/tenant/activate?token=${encodeURIComponent(inviteToken)}`)}
                  className="min-h-11 rounded-xl border-zinc-200 dark:border-zinc-800 px-4 text-sm font-medium gap-1.5"
                >
                  <ArrowLeft className="size-4" />
                  Back
                </Button>

                <Button
                  type="submit"
                  disabled={!allValid || submitting}
                  className="flex-1 min-h-11 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 text-sm font-semibold gap-2 shadow-xs"
                  data-testid="activate-account-submit-btn"
                >
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  Activate Account &amp; Continue
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </form>
          </motion.div>
        )}
      </div>
    </OnboardingShell>
  );
}

export default function TenantSetupPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center bg-[#F5F6F8] dark:bg-[#090B10]">
          <Loader2 className="size-7 animate-spin text-zinc-900 dark:text-white" />
        </div>
      }
    >
      <SetupPasswordContent />
    </Suspense>
  );
}
