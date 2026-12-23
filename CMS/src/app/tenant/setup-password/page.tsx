"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, setToken } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { PasswordStrengthField } from "@/components/password-strength";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";

function SetupPasswordContent() {
  const router = useRouter();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const tokenFromUrl = (searchParams.get("token") || "").trim();

  const [checking, setChecking] = useState(true);
  const [inviteToken, setInviteToken] = useState(tokenFromUrl);
  const [setupToken, setSetupToken] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let activeInvite = tokenFromUrl;
    let storedSetup = "";
    try {
      if (!activeInvite) activeInvite = sessionStorage.getItem("hrms_onboarding_invite_token") || "";
      storedSetup = sessionStorage.getItem("hrms_onboarding_setup_token") || "";
    } catch {}

    setInviteToken(activeInvite);
    if (!activeInvite) {
      setErrorBanner("Activation link is missing. Please reopen your workspace invitation link.");
      setChecking(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/onboarding/invitation/${encodeURIComponent(activeInvite)}`);
        if (cancelled) return;
        if (!res?.valid) {
          setErrorBanner(res?.error || "Invitation is no longer valid.");
          return;
        }
        if (!res.emailVerified) {
          toast.info("Please verify your email code first.");
          router.replace(`/tenant/activate?token=${encodeURIComponent(activeInvite)}`);
          return;
        }
        setTenantName(res.tenantName || "");
        setAdminEmail(res.adminEmail || "");
        const resolvedSetup = res.setupToken || storedSetup;
        if (resolvedSetup) {
          setSetupToken(resolvedSetup);
          try {
            sessionStorage.setItem("hrms_onboarding_setup_token", resolvedSetup);
            sessionStorage.setItem("hrms_onboarding_invite_token", activeInvite);
          } catch {}
        } else {
          setErrorBanner("Verification session expired. Please verify your email code again.");
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorBanner(err?.message || "Could not verify activation status.");
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tokenFromUrl, router]);

  const rules = useMemo(
    () => [
      { label: "At least 8 characters", ok: password.length >= 8 },
      { label: "One uppercase letter (A–Z)", ok: /[A-Z]/.test(password) },
      { label: "One lowercase letter (a–z)", ok: /[a-z]/.test(password) },
      { label: "One number (0–9)", ok: /\d/.test(password) },
      { label: "One special character (!@#$...)", ok: /[^A-Za-z0-9]/.test(password) },
      { label: "Passwords match", ok: Boolean(password) && password === confirmPassword },
    ],
    [password, confirmPassword]
  );

  const allValid = rules.every((r) => r.ok);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allValid) {
      toast.error("Please meet all password requirements before continuing.");
      return;
    }
    if (!inviteToken || !setupToken) {
      toast.error("Verification session expired. Please verify your email again.");
      return;
    }

    setSubmitting(true);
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
      toast.success("Password configured! Let's set up your administrator profile.");
      router.replace(res?.nextRoute || "/onboarding/personal-profile");
    } catch (err: any) {
      toast.error(err?.message || "Failed to set password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 flex flex-col">
      <header className="w-full border-b border-border/60 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2.5">
            <img src="/logo.webp" alt="MasterHRMS" className="h-8 w-auto object-contain dark:hidden" />
            <img src="/white-logo.webp" alt="MasterHRMS" className="h-8 w-auto object-contain hidden dark:block" />
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs font-semibold gap-1.5 hidden sm:inline-flex">
              <KeyRound className="size-3.5 text-primary" />
              Administrator Password Setup
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl" data-testid="setup-password-card">
          {checking ? (
            <Card>
              <CardContent className="py-16 flex flex-col items-center gap-3 text-center">
                <Loader2 className="size-6 animate-spin text-primary" />
                <p className="text-sm font-semibold text-muted-foreground">Validating verification session...</p>
              </CardContent>
            </Card>
          ) : errorBanner ? (
            <Card className="border-destructive/30">
              <CardContent className="p-8 text-center space-y-4">
                <div className="mx-auto size-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center">
                  <AlertTriangle className="size-6" />
                </div>
                <h1 className="text-lg font-bold">Password Setup Unavailable</h1>
                <p className="text-sm text-muted-foreground">{errorBanner}</p>
                <div className="flex justify-center gap-3 pt-2">
                  {inviteToken && (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href={`/tenant/activate?token=${encodeURIComponent(inviteToken)}`}>
                        Return to Verification
                      </Link>
                    </Button>
                  )}
                  <Button asChild className="min-h-11">
                    <Link href="/login">Go to Sign In</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border/80 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-white px-6 py-6 sm:px-8">
                <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold mb-2">
                  <ShieldCheck className="size-4" />
                  Email Verified &bull; Step 2 of 2
                </div>
                <h1 className="text-2xl font-bold">Create Your Administrator Password</h1>
                <p className="text-sm text-slate-300 mt-1">
                  Securing access for <strong>{adminEmail}</strong> ({tenantName}).
                </p>
              </div>

              <CardContent className="p-6 sm:p-8">
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs">
                    <Building2 className="size-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground">{tenantName}</span>
                      <span className="text-muted-foreground"> &middot; {adminEmail}</span>
                    </div>
                  </div>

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

                  <div className="space-y-1.5">
                    <Label htmlFor="setup-confirm-password" className="text-sm font-semibold">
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
                        className="min-h-11 pe-11 text-base"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((s) => !s)}
                        aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                        className="absolute inset-y-0 end-0 flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Live Password Requirements Checklist */}
                  <div className="rounded-xl border border-border/80 bg-muted/25 p-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Security Requirements
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {rules.map((rule) => (
                        <div
                          key={rule.label}
                          className={`flex items-center gap-2 text-xs font-medium ${
                            rule.ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                          }`}
                        >
                          {rule.ok ? (
                            <Check className="size-3.5 shrink-0" />
                          ) : (
                            <X className="size-3.5 shrink-0 opacity-50" />
                          )}
                          <span>{rule.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={!allValid || submitting}
                    className="w-full min-h-11 text-base font-semibold gap-2"
                    data-testid="activate-account-submit-btn"
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <>
                        Activate Account & Continue to Profile Setup
                        <ArrowRight className="size-4" />
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}

export default function TenantSetupPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      }
    >
      <SetupPasswordContent />
    </Suspense>
  );
}
