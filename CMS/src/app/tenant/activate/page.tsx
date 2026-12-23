"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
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
  const token = (searchParams.get("token") || "").trim();

  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<InvitationInfo | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpError, setOtpError] = useState("");
  const [devNote, setDevNote] = useState("");

  useEffect(() => {
    if (!token) {
      setInfo({
        valid: false,
        code: "INVITATION_INVALID",
        error: "No activation token was provided in this link. Please open the invitation link from your email or WhatsApp message.",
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
          // If email was already verified in a previous visit, carry setupToken forward cleanly
          if (res?.valid && res?.emailVerified && res?.setupToken) {
            try {
              sessionStorage.setItem("hrms_onboarding_setup_token", res.setupToken);
              sessionStorage.setItem("hrms_onboarding_invite_token", token);
            } catch {}
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setInfo({
            valid: false,
            code: err?.data?.code || "INVITATION_INVALID",
            error: err?.message || "This activation link is invalid or has expired.",
            tenantName: err?.data?.tenantName,
            adminEmail: err?.data?.adminEmail,
            loginUrl: err?.data?.loginUrl,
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

  async function handleSendOtp() {
    if (!token || sendingOtp || cooldown > 0) return;
    setSendingOtp(true);
    setOtpError("");
    try {
      const res = await api.post(`/onboarding/invitation/${encodeURIComponent(token)}/send-otp`, {});
      setOtpSent(true);
      setCooldown(30);
      if (res?.devDeliveryNote) setDevNote(res.devDeliveryNote);
      toast.success(res?.message || "Verification code sent to your email!");
    } catch (err: any) {
      const wait = err?.data?.waitSeconds;
      if (wait) setCooldown(Number(wait));
      const msg = err?.message || "Could not send verification code.";
      setOtpError(msg);
      toast.error(msg);
    } finally {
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
        toast.success("Email identity verified! Next, create your secure password.");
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

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Standalone Header */}
      <header className="w-full border-b border-border/60 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/login" className="flex items-center gap-2.5">
            <img src="/logo.webp" alt="MasterHRMS" className="h-8 w-auto object-contain dark:hidden" />
            <img src="/white-logo.webp" alt="MasterHRMS" className="h-8 w-auto object-contain hidden dark:block" />
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs font-semibold gap-1.5 hidden sm:inline-flex">
              <ShieldCheck className="size-3.5 text-primary" />
              Tenant Activation Portal
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl" data-testid="tenant-activate-card">
          {loading ? (
            <Card className="border-border/80 shadow-sm">
              <CardContent className="py-16 flex flex-col items-center gap-4 text-center">
                <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Loader2 className="size-6 animate-spin text-primary" />
                </div>
                <div>
                  <p className="text-base font-semibold">Verifying your workspace invitation...</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Validating security signature and expiration status.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : !info?.valid ? (
            <Card className="border-destructive/30 shadow-sm" data-testid="invitation-error-card">
              <CardContent className="p-8 text-center space-y-5">
                <div className="mx-auto size-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center">
                  <AlertTriangle className="size-7" />
                </div>
                <div className="space-y-2">
                  <Badge variant="destructive" className="text-xs">
                    {info?.code === "INVITATION_EXPIRED"
                      ? "Invitation Expired"
                      : info?.code === "INVITATION_ALREADY_ACTIVATED"
                        ? "Already Activated"
                        : info?.code === "INVITATION_REVOKED"
                          ? "Superseded Invitation"
                          : "Invalid Invitation"}
                  </Badge>
                  <h1 className="text-xl font-bold text-foreground">
                    {info?.code === "INVITATION_ALREADY_ACTIVATED"
                      ? "Workspace Account Already Activated"
                      : "Unable to Verify Workspace Invitation"}
                  </h1>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                    {info?.error || "Please request a new activation link from your Platform Administrator."}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <Button asChild className="min-h-11 px-6 font-semibold">
                    <Link href="/login">Go to Sign In</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border/80 shadow-sm overflow-hidden">
              {/* Top Status Strip */}
              <div className="bg-slate-900 dark:bg-slate-900 text-white px-6 py-6 sm:px-8">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/20 text-xs font-semibold gap-1.5">
                    <CheckCircle2 className="size-3.5" />
                    Invitation Verified
                  </Badge>
                  {info.expiresAt && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                      <Clock className="size-3.5" />
                      Valid until {new Date(info.expiresAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-bold tracking-tight">Activate Your Organization Workspace</h1>
                <p className="text-sm text-slate-300 mt-1">
                  Confirm your administrator identity to set your password and initialize {info.tenantName}.
                </p>
              </div>

              <CardContent className="p-6 sm:p-8 space-y-6">
                {/* Tenant & Admin Identity Summary */}
                <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="size-11 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
                      {info.tenantLogoUrl ? (
                        <img src={info.tenantLogoUrl} alt={info.tenantName} className="size-full object-contain p-1" />
                      ) : (
                        <Building2 className="size-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Organization</p>
                      <p className="text-base font-bold text-foreground truncate">{info.tenantName}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-border/60 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <User className="size-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-muted-foreground">Administrator</p>
                        <p className="font-semibold text-foreground truncate">{info.adminName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Mail className="size-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-muted-foreground">Registered Email</p>
                        <p className="font-semibold text-foreground truncate">{info.adminEmail}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Email Verification Flow */}
                {info.emailVerified && info.setupToken ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-foreground">Email Identity Confirmed</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Your email address is verified. Continue to create your administrator password.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      className="w-full min-h-11 font-semibold gap-2"
                      onClick={() => router.push(`/tenant/setup-password?token=${encodeURIComponent(token)}`)}
                      data-testid="continue-to-password-btn"
                    >
                      Continue to Password Setup
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                ) : !otpSent ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground leading-relaxed">
                      For workspace security, we will send a one-time 6-digit verification code to{" "}
                      <strong className="text-foreground">{info.maskedEmail || info.adminEmail}</strong> before you create your password.
                    </div>
                    {otpError && (
                      <p className="text-sm font-medium text-destructive">{otpError}</p>
                    )}
                    <Button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={sendingOtp}
                      className="w-full min-h-11 text-base font-semibold gap-2"
                      data-testid="send-activation-otp-btn"
                    >
                      {sendingOtp ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                      Send Verification Code to Email
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="text-center space-y-1">
                      <h2 className="text-base font-bold text-foreground">Enter 6-Digit Verification Code</h2>
                      <p className="text-sm text-muted-foreground">
                        Sent to <strong className="text-foreground">{info.maskedEmail || info.adminEmail}</strong>
                      </p>
                    </div>

                    <AnimatedOtpVerification
                      embedded
                      showShield={false}
                      showResend={false}
                      onVerify={handleVerifyOtp}
                      onContinue={() => router.push(`/tenant/setup-password?token=${encodeURIComponent(token)}`)}
                      autoContinueMs={650}
                      submitLabel="Verify Email Code"
                      continueLabel="Continue to Password Setup"
                      errorMessage={otpError || null}
                      disabled={verifying}
                      inputTestId="activation-otp-input"
                    />

                    {devNote && (
                      <p className="text-xs text-center text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                        {devNote}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                      <span>Didn&apos;t receive the code?</span>
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp || cooldown > 0}
                        className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="size-3.5" />
                        {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Step 1 of 2: Account Verification</span>
                  <span>Next: Password Setup</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}

export default function TenantActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      }
    >
      <TenantActivateContent />
    </Suspense>
  );
}
