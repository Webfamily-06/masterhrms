"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TurnstileWidget, type TurnstileWidgetRef } from "@/components/security/turnstile-widget";
import { IndianLocaleSwitcher } from "@/components/layout/IndianLocaleSwitcher";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";

export interface SignupStatusResponse {
  enabled: boolean;
  mode: "self_service_trial" | "super_admin_only";
  turnstileConfigured: boolean;
  turnstileMode: "off" | "audit" | "enforce";
  turnstileSiteKey: string | null;
  smtpConfigured: boolean;
  otpExpiryMinutes: number;
  resendCooldownSeconds: number;
  maxOtpAttempts: number;
}

interface RegistrationFormState {
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  country: string;
  businessType: string;
  companyWebsite: string;
  adminFullName: string;
  adminEmail: string;
  adminPhone: string;
  adminDesignation: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
}

const INITIAL_FORM: RegistrationFormState = {
  companyName: "",
  companyEmail: "",
  companyPhone: "",
  country: "India",
  businessType: "Private Limited",
  companyWebsite: "",
  adminFullName: "",
  adminEmail: "",
  adminPhone: "",
  adminDesignation: "HR Administrator",
  password: "",
  confirmPassword: "",
  acceptedTerms: false,
  acceptedPrivacy: false,
};

const STEP_LABELS = [
  { num: 1, title: "Company Details" },
  { num: 2, title: "Administrator" },
  { num: 3, title: "Email OTP" },
  { num: 4, title: "Security Check" },
  { num: 5, title: "Review & Submit" },
] as const;

const COUNTRIES = ["India", "United States", "United Kingdom", "United Arab Emirates", "Singapore", "Australia", "Canada", "Germany"];
const BUSINESS_TYPES = [
  "Private Limited",
  "Public Limited",
  "LLP / Partnership",
  "Proprietorship",
  "Manufacturing & Plant",
  "IT / SaaS",
  "Healthcare / Education",
  "Retail / Distribution",
];

function evaluatePasswordStrength(pw: string): { score: number; label: string; valid: boolean } {
  const checks = [
    pw.length >= 8,
    /[a-z]/.test(pw),
    /[A-Z]/.test(pw),
    /\d/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ];
  const score = checks.filter(Boolean).length;
  const label = score <= 2 ? "Weak" : score === 3 ? "Fair" : score === 4 ? "Good" : "Strong";
  return { score, label, valid: score === 5 };
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isValidPhone(val: string): boolean {
  return /^[+\d][\d\s()-]{6,19}$/.test(val.trim());
}

function getErrMsg(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

export function PublicRegistrationWizard() {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [form, setForm] = useState<RegistrationFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Step 3 OTP state
  const [otpCode, setOtpCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  // Step 4 Turnstile state
  const turnstileRef = useRef<TurnstileWidgetRef | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  // Step 5 submission state
  const [submitting, setSubmitting] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    requestId: string;
    companyName: string;
    maskedEmail: string;
    message: string;
  } | null>(null);

  const { data: signupStatus, isLoading: statusLoading } = useQuery<SignupStatusResponse>({
    queryKey: ["public-signup-status"],
    staleTime: 30_000,
    queryFn: async () => {
      try {
        const res = await api.get<SignupStatusResponse>("/auth/signup-status");
        return res;
      } catch {
        return {
          enabled: false,
          mode: "super_admin_only",
          turnstileConfigured: false,
          turnstileMode: "enforce",
          turnstileSiteKey: null,
          smtpConfigured: false,
          otpExpiryMinutes: 5,
          resendCooldownSeconds: 30,
          maxOtpAttempts: 5,
        };
      }
    },
  });

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const updateField = <K extends keyof RegistrationFormState>(key: K, value: RegistrationFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    // Changing emails invalidates previous OTP verification token
    if (key === "adminEmail" || key === "companyEmail") {
      setVerificationToken(null);
      setOtpSentTo(null);
    }
  };

  const validateStep1 = (): boolean => {
    const next: Record<string, string> = {};
    if (form.companyName.trim().length < 2) next.companyName = "Enter a valid company name (min 2 characters).";
    if (!isValidEmail(form.companyEmail)) next.companyEmail = "Enter a valid company email address.";
    if (!isValidPhone(form.companyPhone)) next.companyPhone = "Enter a valid company phone number.";
    if (!form.country.trim()) next.country = "Select a country.";
    if (!form.businessType.trim()) next.businessType = "Select a business type.";
    if (form.companyWebsite.trim()) {
      try {
        const u = new URL(form.companyWebsite.trim());
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          next.companyWebsite = "Website URL must start with https:// or http://.";
        }
      } catch {
        next.companyWebsite = "Enter a valid website URL (e.g. https://company.com).";
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateStep2 = (): boolean => {
    const next: Record<string, string> = {};
    if (form.adminFullName.trim().length < 2) next.adminFullName = "Administrator full name is required.";
    if (!isValidEmail(form.adminEmail)) next.adminEmail = "Enter a valid administrator work email.";
    if (!isValidPhone(form.adminPhone)) next.adminPhone = "Enter a valid administrator phone number.";
    if (form.adminDesignation.trim().length < 2) next.adminDesignation = "Enter administrator designation.";
    const strength = evaluatePasswordStrength(form.password);
    if (!strength.valid) {
      next.password = "Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.";
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = "Passwords do not match.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    setStatusMessage(null);
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    } else if (step === 3) {
      if (!verificationToken) {
        setStatusMessage({ type: "error", text: "Complete Email OTP verification before continuing." });
        return;
      }
      setStep(4);
    } else if (step === 4) {
      if (!signupStatus?.turnstileConfigured) {
        setStatusMessage({
          type: "error",
          text: "Cloudflare Turnstile bot protection is not configured on this server. Registration cannot bypass security verification.",
        });
        return;
      }
      if (!turnstileToken) {
        setStatusMessage({ type: "error", text: "Complete the Cloudflare Turnstile security check to proceed." });
        return;
      }
      setStep(5);
    }
  };

  const handleRequestOtp = async () => {
    setStatusMessage(null);
    setOtpSending(true);
    try {
      const res = await api.post<{
        maskedEmail?: string;
        resendCooldownSeconds?: number;
        message?: string;
      }>("/auth/register/request-otp", {
        companyName: form.companyName.trim(),
        companyEmail: form.companyEmail.trim(),
        adminFullName: form.adminFullName.trim(),
        adminEmail: form.adminEmail.trim(),
      });
      setOtpSentTo(res?.maskedEmail || form.adminEmail.trim());
      setOtpCooldown(res?.resendCooldownSeconds || signupStatus?.resendCooldownSeconds || 30);
      setStatusMessage({
        type: "info",
        text: res?.message || "A 6-digit verification code has been sent to your work email.",
      });
    } catch (err: unknown) {
      setStatusMessage({ type: "error", text: getErrMsg(err, "Unable to send verification code. Please retry.") });
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setStatusMessage(null);
    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrors({ otpCode: "Enter the 6-digit numeric verification code from your email." });
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await api.post<{ verificationToken?: string; verified?: boolean }>("/auth/register/verify-otp", {
        adminEmail: form.adminEmail.trim(),
        companyEmail: form.companyEmail.trim(),
        otp: cleanOtp,
      });
      if (!res?.verificationToken) {
        throw new Error("Verification token was not issued.");
      }
      setVerificationToken(res.verificationToken);
      setStatusMessage({ type: "success", text: "Work email verified successfully. Continue to Security Check." });
    } catch (err: unknown) {
      setStatusMessage({ type: "error", text: getErrMsg(err, "Invalid or expired verification code.") });
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const next: Record<string, string> = {};
    if (!form.acceptedTerms) next.acceptedTerms = "Accept Terms of Service to continue.";
    if (!form.acceptedPrivacy) next.acceptedPrivacy = "Accept Privacy Policy to continue.";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    if (!verificationToken) {
      setStatusMessage({ type: "error", text: "Email OTP verification is required." });
      setStep(3);
      return;
    }
    if (!signupStatus?.turnstileConfigured || !turnstileToken) {
      setStatusMessage({ type: "error", text: "Valid Cloudflare Turnstile verification is required." });
      setStep(4);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{
        requestId: string;
        companyName: string;
        maskedEmail: string;
        message: string;
      }>("/auth/register", {
        companyName: form.companyName.trim(),
        companyEmail: form.companyEmail.trim(),
        companyPhone: form.companyPhone.trim(),
        country: form.country.trim(),
        businessType: form.businessType.trim(),
        companyWebsite: form.companyWebsite.trim(),
        adminFullName: form.adminFullName.trim(),
        adminEmail: form.adminEmail.trim(),
        adminPhone: form.adminPhone.trim(),
        adminDesignation: form.adminDesignation.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        verificationToken,
        turnstileToken,
        acceptedTerms: form.acceptedTerms,
        acceptedPrivacy: form.acceptedPrivacy,
      });
      setSubmittedReceipt({
        requestId: res.requestId,
        companyName: res.companyName,
        maskedEmail: res.maskedEmail,
        message: res.message,
      });
    } catch (err: unknown) {
      turnstileRef.current?.reset();
      setTurnstileToken(null);
      setStatusMessage({ type: "error", text: getErrMsg(err, "Registration submission failed. Please review your details.") });
    } finally {
      setSubmitting(false);
    }
  };

  const pwStrength = evaluatePasswordStrength(form.password);

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border bg-card">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg text-foreground">
            <Building2 className="size-5 text-primary" aria-hidden="true" />
            <span>MasterHRMS</span>
          </Link>
          <div className="flex items-center gap-3">
            <IndianLocaleSwitcher />
            <Link href="/login">
              <Button variant="outline" className="min-h-11">
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {statusLoading ? (
          <Card className="border border-border">
            <CardContent className="p-10 flex items-center justify-center gap-3 text-base text-muted-foreground">
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              <span>Checking workspace registration policy...</span>
            </CardContent>
          </Card>
        ) : !signupStatus?.enabled ? (
          <Card className="border border-border" data-testid="registration-disabled-card">
            <CardHeader className="space-y-2">
              <div className="flex items-center gap-2">
                <Lock className="size-5 text-primary" aria-hidden="true" />
                <Badge variant="outline">Invite-Only Provisioning</Badge>
              </div>
              <h1 className="text-2xl font-bold leading-none tracking-tight">
                Self-Service Organization Registration Is Currently Disabled
              </h1>
              <CardDescription className="text-base text-foreground/80 leading-relaxed">
                For enterprise security and multi-tenant isolation, new MasterHRMS organizations are provisioned by a
                Platform Super Administrator. Sign in with your workspace invitation or request an enterprise demo.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/login">
                <Button variant="primary" className="min-h-11 px-6">
                  Sign In to Workspace
                </Button>
              </Link>
              <Link href="/book-demo">
                <Button variant="outline" className="min-h-11 px-6">
                  Request Organization Onboarding
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : submittedReceipt ? (
          <Card className="border border-emerald-300 dark:border-emerald-800" data-testid="registration-success-card">
            <CardHeader className="space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-6" aria-hidden="true" />
                <Badge variant="outline">Queued for Super Admin Activation</Badge>
              </div>
              <CardTitle className="text-2xl font-bold">Registration Request Verified</CardTitle>
              <CardDescription className="text-base text-foreground/80">
                {submittedReceipt.message}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2 text-base">
                <div>
                  <span className="font-semibold">Reference ID:</span>{" "}
                  <span className="font-mono">{submittedReceipt.requestId}</span>
                </div>
                <div>
                  <span className="font-semibold">Organization:</span> {submittedReceipt.companyName}
                </div>
                <div>
                  <span className="font-semibold">Verified Admin Email:</span> {submittedReceipt.maskedEmail}
                </div>
              </div>
              <Link href="/login">
                <Button variant="primary" className="min-h-11 px-6">
                  Return to Sign In
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6" data-testid="public-registration-wizard">
            {/* Step Progress Indicator */}
            <div className="space-y-3" aria-label="Registration progress">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-2xl font-bold">Register Your Organization</h1>
                <span className="text-sm font-semibold text-foreground/80" data-testid="wizard-step-indicator">
                  Step {step} of 5
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={5}>
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${(step / 5) * 100}%` }}
                />
              </div>
              <ol className="grid grid-cols-5 gap-2 text-xs">
                {STEP_LABELS.map((item) => (
                  <li
                    key={item.num}
                    className={`truncate font-medium ${
                      item.num === step
                        ? "text-primary font-bold"
                        : item.num < step
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-muted-foreground"
                    }`}
                  >
                    {item.num}. {item.title}
                  </li>
                ))}
              </ol>
            </div>

            {statusMessage && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-lg border p-4 text-base flex items-start gap-2.5 ${
                  statusMessage.type === "error"
                    ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-100"
                    : statusMessage.type === "success"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100"
                      : "border-blue-300 bg-blue-50 text-blue-950 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-100"
                }`}
              >
                {statusMessage.type === "error" ? (
                  <ShieldAlert className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <Card className="border border-border">
              <CardHeader>
                <CardTitle className="text-lg font-bold">
                  {STEP_LABELS[step - 1].num}. {STEP_LABELS[step - 1].title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {/* STEP 1 — Company Details */}
                {step === 1 && (
                  <div className="space-y-5" data-testid="register-step-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-company-name" className="text-sm font-semibold">
                          Company Legal / Trade Name *
                        </Label>
                        <Input
                          id="reg-company-name"
                          value={form.companyName}
                          onChange={(e) => updateField("companyName", e.target.value)}
                          placeholder="Acme Precision Engineering Pvt Ltd"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.companyName)}
                        />
                        {errors.companyName && <p className="text-sm text-red-700 dark:text-red-400">{errors.companyName}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-company-email" className="text-sm font-semibold">
                          Official Company Email *
                        </Label>
                        <Input
                          id="reg-company-email"
                          type="email"
                          value={form.companyEmail}
                          onChange={(e) => updateField("companyEmail", e.target.value)}
                          placeholder="hr@acme.in"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.companyEmail)}
                        />
                        {errors.companyEmail && <p className="text-sm text-red-700 dark:text-red-400">{errors.companyEmail}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-company-phone" className="text-sm font-semibold">
                          Company Phone Number *
                        </Label>
                        <Input
                          id="reg-company-phone"
                          type="tel"
                          value={form.companyPhone}
                          onChange={(e) => updateField("companyPhone", e.target.value)}
                          placeholder="+91 98765 43210"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.companyPhone)}
                        />
                        {errors.companyPhone && <p className="text-sm text-red-700 dark:text-red-400">{errors.companyPhone}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-country" className="text-sm font-semibold">
                          Country *
                        </Label>
                        <select
                          id="reg-country"
                          value={form.country}
                          onChange={(e) => updateField("country", e.target.value)}
                          className="w-full min-h-11 rounded-md border border-input bg-background px-3 text-base"
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        {errors.country && <p className="text-sm text-red-700 dark:text-red-400">{errors.country}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-business-type" className="text-sm font-semibold">
                          Business Type *
                        </Label>
                        <select
                          id="reg-business-type"
                          value={form.businessType}
                          onChange={(e) => updateField("businessType", e.target.value)}
                          className="w-full min-h-11 rounded-md border border-input bg-background px-3 text-base"
                        >
                          {BUSINESS_TYPES.map((bt) => (
                            <option key={bt} value={bt}>
                              {bt}
                            </option>
                          ))}
                        </select>
                        {errors.businessType && <p className="text-sm text-red-700 dark:text-red-400">{errors.businessType}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-company-website" className="text-sm font-semibold">
                          Company Website <span className="font-normal text-muted-foreground">(Optional)</span>
                        </Label>
                        <Input
                          id="reg-company-website"
                          type="url"
                          value={form.companyWebsite}
                          onChange={(e) => updateField("companyWebsite", e.target.value)}
                          placeholder="https://acme.in"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.companyWebsite)}
                        />
                        {errors.companyWebsite && <p className="text-sm text-red-700 dark:text-red-400">{errors.companyWebsite}</p>}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2 — Administrator Details */}
                {step === 2 && (
                  <div className="space-y-5" data-testid="register-step-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-admin-name" className="text-sm font-semibold">
                          Administrator Full Name *
                        </Label>
                        <Input
                          id="reg-admin-name"
                          value={form.adminFullName}
                          onChange={(e) => updateField("adminFullName", e.target.value)}
                          placeholder="Priya Natarajan"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.adminFullName)}
                        />
                        {errors.adminFullName && <p className="text-sm text-red-700 dark:text-red-400">{errors.adminFullName}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-admin-email" className="text-sm font-semibold">
                          Administrator Work Email *
                        </Label>
                        <Input
                          id="reg-admin-email"
                          type="email"
                          value={form.adminEmail}
                          onChange={(e) => updateField("adminEmail", e.target.value)}
                          placeholder="priya@acme.in"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.adminEmail)}
                        />
                        {errors.adminEmail && <p className="text-sm text-red-700 dark:text-red-400">{errors.adminEmail}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-admin-phone" className="text-sm font-semibold">
                          Phone Number *
                        </Label>
                        <Input
                          id="reg-admin-phone"
                          type="tel"
                          value={form.adminPhone}
                          onChange={(e) => updateField("adminPhone", e.target.value)}
                          placeholder="+91 98765 00001"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.adminPhone)}
                        />
                        {errors.adminPhone && <p className="text-sm text-red-700 dark:text-red-400">{errors.adminPhone}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-admin-designation" className="text-sm font-semibold">
                          Designation *
                        </Label>
                        <Input
                          id="reg-admin-designation"
                          value={form.adminDesignation}
                          onChange={(e) => updateField("adminDesignation", e.target.value)}
                          placeholder="Head of HR / Managing Director"
                          className="min-h-11 text-base"
                          aria-invalid={Boolean(errors.adminDesignation)}
                        />
                        {errors.adminDesignation && (
                          <p className="text-sm text-red-700 dark:text-red-400">{errors.adminDesignation}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password" className="text-sm font-semibold">
                          Password *
                        </Label>
                        <div className="relative">
                          <Input
                            id="reg-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            value={form.password}
                            onChange={(e) => updateField("password", e.target.value)}
                            className="min-h-11 text-base pr-12"
                            aria-invalid={Boolean(errors.password)}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            className="absolute right-0 top-0 min-h-11 min-w-11 flex items-center justify-center text-muted-foreground hover:text-foreground"
                          >
                            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                        <p className="text-xs font-medium text-foreground/80">
                          Strength: <span className="font-bold">{pwStrength.label}</span> (8+ chars, upper, lower, number, symbol)
                        </p>
                        {errors.password && <p className="text-sm text-red-700 dark:text-red-400">{errors.password}</p>}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-confirm-password" className="text-sm font-semibold">
                          Confirm Password *
                        </Label>
                        <div className="relative">
                          <Input
                            id="reg-confirm-password"
                            type={showConfirmPassword ? "text" : "password"}
                            autoComplete="new-password"
                            value={form.confirmPassword}
                            onChange={(e) => updateField("confirmPassword", e.target.value)}
                            className="min-h-11 text-base pr-12"
                            aria-invalid={Boolean(errors.confirmPassword)}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((p) => !p)}
                            aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                            className="absolute right-0 top-0 min-h-11 min-w-11 flex items-center justify-center text-muted-foreground hover:text-foreground"
                          >
                            {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                        {errors.confirmPassword && (
                          <p className="text-sm text-red-700 dark:text-red-400">{errors.confirmPassword}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3 — Email OTP Verification */}
                {step === 3 && (
                  <div className="space-y-5" data-testid="register-step-3">
                    <div className="rounded-lg border border-border bg-muted/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Mail className="size-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="text-base">
                          <p className="font-semibold">Verify Administrator Email</p>
                          <p className="text-sm text-foreground/80">
                            {otpSentTo
                              ? `Code sent to ${otpSentTo}. Expires in ${signupStatus.otpExpiryMinutes} minutes.`
                              : `We will send a 6-digit verification code to ${form.adminEmail}.`}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 shrink-0"
                        disabled={otpSending || otpCooldown > 0}
                        onClick={handleRequestOtp}
                        data-testid="send-otp-btn"
                      >
                        {otpSending && <Loader2 className="size-4 animate-spin mr-2" />}
                        {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : otpSentTo ? "Resend OTP" : "Send Verification OTP"}
                      </Button>
                    </div>

                    <div className="space-y-1.5 max-w-sm">
                      <Label htmlFor="reg-otp-code" className="text-sm font-semibold">
                        6-Digit Verification Code *
                      </Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="reg-otp-code"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="000000"
                          className="min-h-11 text-base font-mono tracking-widest"
                        />
                        <Button
                          type="button"
                          variant="primary"
                          className="min-h-11 shrink-0"
                          disabled={otpVerifying || otpCode.length !== 6}
                          onClick={handleVerifyOtp}
                          data-testid="verify-otp-btn"
                        >
                          {otpVerifying ? <Loader2 className="size-4 animate-spin" /> : "Verify OTP"}
                        </Button>
                      </div>
                      {errors.otpCode && <p className="text-sm text-red-700 dark:text-red-400">{errors.otpCode}</p>}
                    </div>

                    {verificationToken && (
                      <div className="inline-flex items-center gap-2 rounded-md border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        Email OTP Verified
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 4 — Cloudflare Turnstile Verification */}
                {step === 4 && (
                  <div className="space-y-5" data-testid="register-step-4">
                    {!signupStatus.turnstileConfigured ? (
                      <div
                        role="alert"
                        data-testid="turnstile-unconfigured-notice"
                        className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/35 p-4 text-amber-950 dark:text-amber-100 space-y-2"
                      >
                        <div className="flex items-center gap-2 font-bold text-base">
                          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
                          <span>Turnstile Bot Protection Configuration Required</span>
                        </div>
                        <p className="text-sm leading-relaxed">
                          Cloudflare Turnstile site and secret keys are not configured on this server. Public registration
                          enforces fail-closed bot verification and will not bypass CAPTCHA. Contact your platform
                          administrator to complete Turnstile configuration.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <p className="text-base text-foreground/85">
                          Complete the Cloudflare Turnstile challenge below to confirm this registration is submitted by an
                          authorized human administrator.
                        </p>
                        <TurnstileWidget
                          ref={turnstileRef}
                          action="public_register"
                          onSuccess={(tok) => {
                            setTurnstileToken(tok);
                            setStatusMessage({ type: "success", text: "Bot security check verified." });
                          }}
                          onExpire={() => {
                            setTurnstileToken(null);
                            setStatusMessage({ type: "error", text: "Security check expired. Please verify again." });
                          }}
                          onError={() => {
                            setTurnstileToken(null);
                            setStatusMessage({ type: "error", text: "Security check widget encountered an error." });
                          }}
                        />
                        {turnstileToken && (
                          <div className="inline-flex items-center gap-2 rounded-md border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                            <ShieldCheck className="size-4" aria-hidden="true" />
                            Security Challenge Passed
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 5 — Review & Submit */}
                {step === 5 && (
                  <form className="space-y-6" onSubmit={handleFinalSubmit} data-testid="register-step-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-border bg-muted/30 p-4 text-sm">
                      <div className="space-y-1">
                        <h3 className="font-bold flex items-center gap-1.5 text-base">
                          <Building2 className="size-4 text-primary" /> Company Details
                        </h3>
                        <p>{form.companyName}</p>
                        <p>{form.companyEmail}</p>
                        <p>{form.companyPhone}</p>
                        <p>
                          {form.businessType} · {form.country}
                        </p>
                        {form.companyWebsite && <p>{form.companyWebsite}</p>}
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-bold flex items-center gap-1.5 text-base">
                          <UserCheck className="size-4 text-primary" /> Administrator
                        </h3>
                        <p>{form.adminFullName}</p>
                        <p>{form.adminEmail}</p>
                        <p>{form.adminPhone}</p>
                        <p>{form.adminDesignation}</p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Badge variant="outline">
                            <KeyRound className="size-3 mr-1" /> Email OTP Verified
                          </Badge>
                          <Badge variant="outline">
                            <ShieldCheck className="size-3 mr-1" /> Turnstile Verified
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="flex items-start gap-3 min-h-11 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.acceptedTerms}
                          onChange={(e) => updateField("acceptedTerms", e.target.checked)}
                          className="h-5 w-5 mt-0.5 rounded border-border"
                        />
                        <span className="text-base">
                          I agree to the{" "}
                          <Link href="/terms" className="underline font-semibold text-primary">
                            Terms of Service
                          </Link>
                          .
                        </span>
                      </label>
                      {errors.acceptedTerms && <p className="text-sm text-red-700 dark:text-red-400">{errors.acceptedTerms}</p>}

                      <label className="flex items-start gap-3 min-h-11 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.acceptedPrivacy}
                          onChange={(e) => updateField("acceptedPrivacy", e.target.checked)}
                          className="h-5 w-5 mt-0.5 rounded border-border"
                        />
                        <span className="text-base">
                          I agree to the{" "}
                          <Link href="/privacy" className="underline font-semibold text-primary">
                            Privacy Policy
                          </Link>
                          .
                        </span>
                      </label>
                      {errors.acceptedPrivacy && (
                        <p className="text-sm text-red-700 dark:text-red-400">{errors.acceptedPrivacy}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-4 border-t border-border">
                      <Button type="button" variant="outline" className="min-h-11" onClick={() => setStep(4)}>
                        <ArrowLeft className="size-4 mr-1.5" /> Back
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        className="min-h-11 px-6"
                        disabled={submitting || !form.acceptedTerms || !form.acceptedPrivacy}
                        data-testid="submit-registration-btn"
                      >
                        {submitting && <Loader2 className="size-4 animate-spin mr-2" />}
                        Submit Registration Request
                      </Button>
                    </div>
                  </form>
                )}

                {/* Navigation Footer for Steps 1-4 */}
                {step < 5 && (
                  <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-border">
                    {step > 1 ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => {
                          setStatusMessage(null);
                          setStep((step - 1) as 1 | 2 | 3 | 4);
                        }}
                      >
                        <ArrowLeft className="size-4 mr-1.5" /> Back
                      </Button>
                    ) : (
                      <Link href="/login">
                        <Button type="button" variant="outline" className="min-h-11">
                          Already have an account?
                        </Button>
                      </Link>
                    )}

                    <Button type="button" variant="primary" className="min-h-11 px-6" onClick={handleNext} data-testid="wizard-next-btn">
                      Next <ArrowRight className="size-4 ml-1.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </main>
  );
}
