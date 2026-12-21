"use client";

import React, { useState, useEffect } from "react";
import { LogIn, ArrowRight, RefreshCw, X, Lock } from "lucide-react";
import { toast } from "sonner";
import { api, setToken } from "@/lib/api";
import { isSafeRelativeUrl } from "@/src/lib/auth-navigation";
import { sealPqcAuthPayload } from "@/src/lib/pqc-client";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "./compass-otter-error-shell";

export interface SessionExpiredViewProps {
  redirectPath?: string;
}

export function SessionExpiredView({ redirectPath }: SessionExpiredViewProps) {
  const { branding } = useTenantBranding();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showReauthModal, setShowReauthModal] = useState(false);
  const [targetRedirect, setTargetRedirect] = useState<string>(
    redirectPath && isSafeRelativeUrl(redirectPath) ? redirectPath : "/hrm-dashboard"
  );

  useEffect(() => {
    if (redirectPath && isSafeRelativeUrl(redirectPath)) {
      setTargetRedirect(redirectPath);
      return;
    }
    if (typeof window !== "undefined") {
      const rawRedirect = new URLSearchParams(window.location.search).get("redirect");
      if (rawRedirect && isSafeRelativeUrl(rawRedirect)) {
        setTargetRedirect(rawRedirect);
      } else {
        setTargetRedirect("/hrm-dashboard");
      }
    }
  }, [redirectPath]);

  async function handleFastReauth(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter both email and password.");
      return;
    }

    setLoading(true);
    try {
      const loginPayload = { email, password };
      const { pqcEnvelope } = await sealPqcAuthPayload(loginPayload);
      const data = await api.post("/auth/login", pqcEnvelope ? { pqcEnvelope } : loginPayload);
      if (data.requires2FA && data.mfaToken) {
        sessionStorage.setItem("mfa_temp_token", data.mfaToken);
        if (data.maskedEmail || data.email) {
          sessionStorage.setItem("mfa_masked_email", data.maskedEmail || data.email);
        }
        sessionStorage.setItem("mfa_method", data.twoFactorMethod || "EMAIL_OTP");
        toast.info("Two-factor verification required.");
        window.location.href = `/verify-2fa?redirect=${encodeURIComponent(targetRedirect)}`;
        return;
      }
      if (data.token) {
        setToken(data.token, data.pqcProof);
        toast.success("Session restored successfully! Redirecting...");
        const safeDest = isSafeRelativeUrl(targetRedirect) ? targetRedirect : "/hrm-dashboard";
        setTimeout(() => {
          window.location.href = safeDest;
        }, 450);
        return;
      }
    } catch (err: any) {
      toast.error(err.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <CompassOtterErrorShell
        code="401"
        brandName={branding?.name || "MasterHRMS"}
        brandHref="/"
        topActionLabel="Full Login"
        topActionHref={`/auth?redirect=${encodeURIComponent(targetRedirect)}`}
        headline="Your session drifted away"
        subcopy="For workspace security, your session expired after inactivity. Sign back in to pick up right where you left off."
        primaryLabel="Re-authenticate now"
        onPrimaryClick={() => setShowReauthModal(true)}
        primaryIcon={<LogIn className="h-[15px] w-[15px]" />}
        secondaryAction={
          <a
            href={`/auth?redirect=${encodeURIComponent(targetRedirect)}`}
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] no-underline backdrop-blur-md transition-all hover:bg-white"
          >
            <span>Go to Login</span>
            <ArrowRight className="h-4 w-4" />
          </a>
        }
      />

      {showReauthModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Re-authentication"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#19140D]/40 p-4 backdrop-blur-xs"
          onClick={() => setShowReauthModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E9D7AA] bg-[#FFFDF8] p-6 text-[#19140D] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1D0] text-[#C45D14]">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-[#19140D]">Resume Session</h2>
                  <p className="text-xs text-[#6E655B]">
                    Verify credentials to return to{" "}
                    <span className="font-mono text-[#2A2012]">{targetRedirect}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReauthModal(false)}
                aria-label="Close sign in dialog"
                className="rounded-lg p-1.5 text-[#6E655B] hover:bg-[#F5E8C8] hover:text-[#19140D] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFastReauth} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reauth-email" className="block text-xs font-semibold text-[#2A2012]">
                  Email Address
                </label>
                <input
                  id="reauth-email"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-11 w-full rounded-xl border border-[#2A2012]/15 bg-white px-3.5 text-base text-[#19140D] outline-none focus:border-[#EC8429] focus:ring-2 focus:ring-[#EC8429]/20"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="reauth-password" className="block text-xs font-semibold text-[#2A2012]">
                    Password
                  </label>
                  <a href="/auth?tab=forgot" className="text-xs font-medium text-[#C45D14] hover:underline">
                    Forgot password?
                  </a>
                </div>
                <input
                  id="reauth-password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 w-full rounded-xl border border-[#2A2012]/15 bg-white px-3.5 text-base text-[#19140D] outline-none focus:border-[#EC8429] focus:ring-2 focus:ring-[#EC8429]/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  background: "linear-gradient(180deg, #F9A64F 0%, #EC8429 100%)",
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold text-white shadow-md transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    <span>Re-authenticate & Continue</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
