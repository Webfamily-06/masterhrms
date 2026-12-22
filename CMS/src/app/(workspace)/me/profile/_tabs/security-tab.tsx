"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { LinkedAccountsCard } from "@/components/profile/linked-accounts-card";
import { ShieldCheck, KeyRound, Eye, EyeOff, Loader2, QrCode, CheckCircle2, Lock } from "lucide-react";

export default function MeProfileSecurityTab() {
  const qc = useQueryClient();

  // Password Change (with Email OTP)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpInfo, setOtpInfo] = useState<{ maskedEmail?: string; devOtp?: string } | null>(null);
  const [showPwd, setShowPwd] = useState(false);

  // TOTP 2FA State
  const [totpSetup, setTotpSetup] = useState<{ qrCode?: string; secret?: string } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");

  const { data: twoFaStatus, isLoading: loading2fa } = useQuery<any>({
    queryKey: ["auth-2fa-status"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/auth/2fa/status");
        return res?.data || res || { twoFactorEnabled: false };
      } catch {
        return { twoFactorEnabled: false };
      }
    },
  });

  const is2faEnabled = Boolean(twoFaStatus?.twoFactorEnabled);

  const pwdChecks = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword),
  };
  const pwdValid =
    Boolean(currentPassword.trim()) &&
    pwdChecks.length &&
    pwdChecks.upper &&
    pwdChecks.number &&
    pwdChecks.special &&
    newPassword === confirmPassword &&
    otpCode.trim().length >= 6;

  const requestOtpMutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword.trim()) throw new Error("Enter your current password first.");
      return api.post("/auth/change-password/request-otp", {
        currentPassword: currentPassword.trim(),
      });
    },
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      setOtpInfo({ maskedEmail: payload.maskedEmail, devOtp: payload.devOtp });
      toast.success(payload.message || "Verification OTP sent to your email.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send confirmation OTP.");
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () =>
      api.post("/auth/change-password", {
        currentPassword,
        newPassword,
        otp: otpCode.trim(),
      }),
    onSuccess: () => {
      toast.success("Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtpCode("");
      setOtpInfo(null);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update password.");
    },
  });

  const initiate2faMutation = useMutation({
    mutationFn: async () => api.post("/auth/2fa/totp/initiate", {}),
    onSuccess: (res: any) => {
      const raw = res?.data || res || {};
      setTotpSetup({
        qrCode: raw.qrCode || raw.qrCodeDataUrl,
        secret: raw.secret || raw.manualEntryKey,
      });
      toast.success("2FA secret generated. Scan the QR code with your authenticator app.");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to initiate 2FA setup.");
    },
  });

  const confirm2faMutation = useMutation({
    mutationFn: async () => {
      if (totpVerifyCode.trim().length < 6) {
        throw new Error("Enter the 6-digit code from your authenticator app.");
      }
      return api.post("/auth/2fa/totp/confirm", { code: totpVerifyCode.trim() });
    },
    onSuccess: () => {
      toast.success("Two-Factor Authentication enabled.");
      setTotpSetup(null);
      setTotpVerifyCode("");
      qc.invalidateQueries({ queryKey: ["auth-2fa-status"] });
      qc.invalidateQueries({ queryKey: ["auth-me-profile"] });
      qc.invalidateQueries({ queryKey: ["current-session-user"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Invalid verification code.");
    },
  });

  const disable2faMutation = useMutation({
    mutationFn: async () => {
      if (!disablePassword.trim() && !disableCode.trim()) {
        throw new Error("Enter your password or 6-digit authenticator code to disable 2FA.");
      }
      return api.post("/auth/2fa/disable", {
        password: disablePassword.trim() || undefined,
        code: disableCode.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Two-Factor Authentication disabled.");
      setDisablePassword("");
      setDisableCode("");
      qc.invalidateQueries({ queryKey: ["auth-2fa-status"] });
      qc.invalidateQueries({ queryKey: ["auth-me-profile"] });
      qc.invalidateQueries({ queryKey: ["current-session-user"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to disable 2FA.");
    },
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Change Password with Email OTP */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              Change Password
            </CardTitle>
            <CardDescription className="text-xs">
              Update your sign-in password using a 6-digit confirmation OTP sent to your email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pwdValid) return;
                changePasswordMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="sec-cur-pwd" className="text-xs font-semibold">
                  Current Password *
                </Label>
                <div className="relative">
                  <Input
                    id="sec-cur-pwd"
                    type={showPwd ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sec-new-pwd" className="text-xs font-semibold">
                  New Password *
                </Label>
                <Input
                  id="sec-new-pwd"
                  type={showPwd ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars, uppercase, number & symbol"
                  autoComplete="new-password"
                />
                <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                  <span className={pwdChecks.length ? "text-emerald-600 font-medium" : "text-muted-foreground"}>
                    {pwdChecks.length ? "✓" : "○"} 8+ chars
                  </span>
                  <span className={pwdChecks.upper ? "text-emerald-600 font-medium" : "text-muted-foreground"}>
                    {pwdChecks.upper ? "✓" : "○"} Uppercase
                  </span>
                  <span className={pwdChecks.number ? "text-emerald-600 font-medium" : "text-muted-foreground"}>
                    {pwdChecks.number ? "✓" : "○"} Number
                  </span>
                  <span className={pwdChecks.special ? "text-emerald-600 font-medium" : "text-muted-foreground"}>
                    {pwdChecks.special ? "✓" : "○"} Symbol
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sec-confirm-pwd" className="text-xs font-semibold">
                  Confirm New Password *
                </Label>
                <Input
                  id="sec-confirm-pwd"
                  type={showPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                />
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="sec-email-otp" className="text-xs font-semibold">
                    6-Digit Email Verification OTP *
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!currentPassword.trim() || requestOtpMutation.isPending}
                    onClick={() => requestOtpMutation.mutate()}
                    className="text-xs"
                  >
                    {requestOtpMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
                    Send Email OTP
                  </Button>
                </div>
                <Input
                  id="sec-email-otp"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                />
                {otpInfo?.maskedEmail && (
                  <p className="text-[11px] text-emerald-600">
                    OTP sent to {otpInfo.maskedEmail}
                    {otpInfo.devOtp ? ` (Dev OTP: ${otpInfo.devOtp})` : ""}
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={!pwdValid || changePasswordMutation.isPending}>
                  {changePasswordMutation.isPending && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                  Update Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Card 2: Two-Factor Authentication (TOTP 2FA) */}
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                Two-Factor Authentication (2FA)
              </CardTitle>
              <Badge
                variant="outline"
                className={
                  is2faEnabled
                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                    : "bg-amber-500/10 text-amber-600 border-amber-500/30"
                }
              >
                {loading2fa ? "Checking..." : is2faEnabled ? "Enabled" : "Not Enabled"}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Protect your account with time-based one-time passcodes (Google Authenticator, Microsoft Authenticator, or Authy).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {is2faEnabled ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-foreground">Authenticator 2FA is active</p>
                    <p className="text-muted-foreground mt-0.5">
                      Your workspace sign-in and sensitive approvals are protected by TOTP verification.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-border/70 p-3.5">
                  <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Lock className="size-3.5 text-muted-foreground" />
                    Disable Two-Factor Authentication
                  </p>
                  <Input
                    type="password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    placeholder="Current password"
                  />
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Or enter 6-digit authenticator code"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={disable2faMutation.isPending}
                    onClick={() => disable2faMutation.mutate()}
                  >
                    {disable2faMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
                    Disable 2FA
                  </Button>
                </div>
              </div>
            ) : totpSetup ? (
              <div className="space-y-4">
                {totpSetup.qrCode && (
                  <div className="flex flex-col items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-4">
                    <img
                      src={totpSetup.qrCode}
                      alt="2FA Authenticator QR Code"
                      className="size-44 rounded-lg border border-border bg-white p-2"
                    />
                    {totpSetup.secret && (
                      <p className="text-[11px] font-mono text-muted-foreground break-all text-center">
                        Manual key: <strong className="text-foreground">{totpSetup.secret}</strong>
                      </p>
                    )}
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="sec-totp-code" className="text-xs font-semibold">
                    Verify 6-Digit Authenticator Code *
                  </Label>
                  <Input
                    id="sec-totp-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpVerifyCode}
                    onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit code"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={totpVerifyCode.trim().length < 6 || confirm2faMutation.isPending}
                    onClick={() => confirm2faMutation.mutate()}
                  >
                    {confirm2faMutation.isPending && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                    Verify &amp; Enable 2FA
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setTotpSetup(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Set up an authenticator app to generate 6-digit sign-in verification codes on your mobile device.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  disabled={initiate2faMutation.isPending}
                  onClick={() => initiate2faMutation.mutate()}
                  className="gap-1.5"
                >
                  {initiate2faMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <QrCode className="size-4" />
                  )}
                  Set Up 2FA Authenticator
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <LinkedAccountsCard returnPath="/me/profile?tab=security" />
    </div>
  );
}
