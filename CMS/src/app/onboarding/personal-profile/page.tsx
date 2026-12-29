"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { LivePreviewCard } from "@/components/onboarding/LivePreviewCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { useFormDraft } from "@/hooks/use-form-draft";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
  User,
} from "lucide-react";

const ROLE_PRESETS = [
  "Founder & CEO",
  "Managing Director",
  "HR Director",
  "Operations Head",
  "Workspace Administrator",
];

export default function PersonalProfileOnboardingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const prefersReduced = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [tenantId, setTenantId] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [tenantLogoUrl, setTenantLogoUrl] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // FIX-081: Tenant-isolated onboarding draft autosave (restores after refresh/navigation)
  const draftScope = tenantId && workEmail ? `${tenantId}:${workEmail.toLowerCase()}` : "";
  const {
    state: draftForm,
    setState: setDraftForm,
    hydrateBase,
    hasRestoredDraft,
    lastSavedAt,
    clearDraft,
  } = useFormDraft(
    "onboarding:personal-profile",
    {
      fullName: "",
      designation: "Workspace Administrator",
      phone: "",
      personalEmail: "",
    },
    { tenantScope: draftScope, enabled: Boolean(draftScope) }
  );

  const { fullName, designation, phone, personalEmail } = draftForm;
  const setFullName = (val: string) => setDraftForm((prev) => ({ ...prev, fullName: val }));
  const setDesignation = (val: string) => setDraftForm((prev) => ({ ...prev, designation: val }));
  const setPhone = (val: string) => setDraftForm((prev) => ({ ...prev, phone: val }));
  const setPersonalEmail = (val: string) => setDraftForm((prev) => ({ ...prev, personalEmail: val }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          toast.error("Only Tenant Administrators can access workspace onboarding.");
          router.replace("/me/dashboard");
          return;
        }
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (res?.status === "INITIALIZED") {
          router.replace("/onboarding/welcome");
          return;
        }

        const loadedTenantId = String(res?.tenant?.id || res?.tenantId || "");
        const pp = res?.personalProfile || {};
        const loadedWorkEmail = String(pp.workEmail || "");
        setTenantId(loadedTenantId);
        setTenantName(res?.tenant?.name || "");
        setTenantLogoUrl(res?.tenant?.logoUrl || res?.companyProfile?.logoUrl || "");
        setWorkEmail(loadedWorkEmail);
        setAvatarUrl(pp.avatarUrl || "");
        const scope = loadedTenantId && loadedWorkEmail ? `${loadedTenantId}:${loadedWorkEmail.toLowerCase()}` : undefined;
        hydrateBase(
          {
            fullName: pp.fullName || "",
            designation: pp.designation || "Workspace Administrator",
            phone: pp.phone || "",
            personalEmail: pp.personalEmail || "",
          },
          scope
        );
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        toast.error(err?.message || "Failed to load profile setup state.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleAvatarSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a PNG, JPG, or WEBP image file.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Avatar image must be smaller than 3 MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file"));
        reader.readAsDataURL(file);
      });

      const res = await api.post("/auth/profile/avatar", { imageDataUrl: dataUrl });
      if (res?.avatarUrl) {
        setAvatarUrl(res.avatarUrl);
      }
    } catch (err: any) {
      toast.error(err?.message || "Avatar upload failed.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      await api.delete("/auth/profile/avatar");
      setAvatarUrl("");
    } catch {
      setAvatarUrl("");
    } finally {
      setUploadingAvatar(false);
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Please enter your full name (at least 2 characters).";
    if (designation.trim().length < 2) next.designation = "Please enter your role or designation.";
    if (phone.trim().replace(/\D/g, "").length < 7) {
      next.phone = "Please enter a valid contact phone number.";
    }
    if (personalEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail.trim())) {
      next.personalEmail = "Please enter a valid email address.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const res = await api.put("/onboarding/personal-profile", {
        fullName: fullName.trim(),
        designation: designation.trim(),
        phone: phone.trim(),
        personalEmail: personalEmail.trim(),
        avatarUrl: avatarUrl || "",
      });
      clearDraft();
      qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      router.push(res?.nextRoute || "/onboarding/company-profile");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save personal profile.");
    } finally {
      setSaving(false);
    }
  }

  const initials = (fullName || workEmail || "A")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const footerBar = !loading ? (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <Info className="size-3.5 shrink-0" />
        <span>Your administrator profile is saved automatically and editable anytime in Settings.</span>
      </div>
      <Button
        type="button"
        onClick={() => handleSubmit()}
        disabled={saving}
        className="w-full sm:w-auto min-h-10 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 px-5 text-sm font-semibold gap-1.5 shadow-2xs"
        data-testid="personal-profile-continue-btn"
      >
        {saving ? <Loader2 className="size-4 animate-spin" /> : null}
        Save &amp; Continue
        <ChevronRight className="size-4" />
      </Button>
    </div>
  ) : undefined;

  return (
    <OnboardingShell
      activeStep="personal"
      tenantName={tenantName}
      tenantLogoUrl={tenantLogoUrl || avatarUrl || undefined}
      adminEmail={workEmail}
      stepCaption="Personal Profile"
      footer={footerBar}
    >
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-zinc-900 dark:text-white" />
          <p className="text-sm text-zinc-500">Loading your administrator profile…</p>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
          data-testid="onboarding-personal-profile-page"
        >
          <motion.form
            onSubmit={handleSubmit}
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Set Up Your Administrator Profile
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Displayed on approval workflows, offer letters, and workspace records for{" "}
                <span className="font-medium text-zinc-800 dark:text-zinc-200">{tenantName || "your organization"}</span>.
              </p>
              {(hasRestoredDraft || lastSavedAt) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>
                    {hasRestoredDraft
                      ? "Restored your saved unsaved draft."
                      : `Draft autosaved at ${new Date(lastSavedAt!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
                  </span>
                  {hasRestoredDraft && (
                    <button
                      type="button"
                      onClick={() => clearDraft(true)}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                    >
                      Discard draft
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Profile photo
              </Label>
              <div className="flex items-center gap-4">
                <div className="relative size-14 rounded-full border border-zinc-200/90 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 flex items-center justify-center text-base font-semibold overflow-hidden shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={fullName || "Avatar"} className="size-full object-cover" />
                  ) : (
                    initials || <User className="size-5" />
                  )}
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-white/75 dark:bg-zinc-950/75 flex items-center justify-center">
                      <Loader2 className="size-4 animate-spin text-zinc-900 dark:text-white" />
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarSelected}
                  className="hidden"
                />
                <div className="flex items-center gap-3 text-xs font-semibold">
                  {avatarUrl && (
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={handleRemoveAvatar}
                      className="text-zinc-900 dark:text-zinc-200 hover:text-destructive transition-colors cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="text-blue-600 dark:text-blue-400 hover:underline transition-colors cursor-pointer"
                  >
                    {avatarUrl ? "Update" : "Upload photo"}
                  </button>
                  <span className="text-[11px] font-normal text-zinc-400">PNG, JPG or WEBP · Max 3 MB</span>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pp-full-name" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Full name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="pp-full-name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setErrors((prev) => ({ ...prev, fullName: "" }));
                  }}
                  placeholder="e.g. Kavya Nair"
                  className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  required
                />
                {errors.fullName && <p className="text-xs text-destructive">{errors.fullName}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pp-phone" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Contact number <span className="text-red-500">*</span>
                </Label>
                {/* FIX-082: Country dial-code picker preserving E.164-compatible phone format & validation */}
                <PhoneInput
                  id="pp-phone"
                  defaultCountry="IN"
                  value={phone}
                  onChange={(val) => {
                    setPhone(val);
                    setErrors((prev) => ({ ...prev, phone: "" }));
                  }}
                  placeholder="98765 43210"
                  className="rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60"
                />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
              </div>
            </div>

            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="pp-designation" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Designation / Title <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="pp-designation"
                  value={designation}
                  onChange={(e) => {
                    setDesignation(e.target.value);
                    setErrors((prev) => ({ ...prev, designation: "" }));
                  }}
                  placeholder="e.g. Founder & CEO, HR Director"
                  className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  required
                />
                {errors.designation && <p className="text-xs text-destructive">{errors.designation}</p>}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ROLE_PRESETS.map((preset) => {
                  const selected = designation.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <motion.button
                      key={preset}
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        setDesignation(preset);
                        setErrors((prev) => ({ ...prev, designation: "" }));
                      }}
                      className={
                        selected
                          ? "rounded-full border border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3 py-1 text-xs font-medium cursor-pointer transition-colors"
                          : "rounded-full border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-3 py-1 text-xs font-medium cursor-pointer transition-colors"
                      }
                    >
                      {preset}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Verified work email
                </Label>
                <div className="h-10 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 px-3 flex items-center justify-between gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                  <span className="truncate">{workEmail || "—"}</span>
                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pp-personal-email" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Recovery email <span className="font-normal text-zinc-400">(Optional)</span>
                </Label>
                <Input
                  id="pp-personal-email"
                  type="email"
                  value={personalEmail}
                  onChange={(e) => {
                    setPersonalEmail(e.target.value);
                    setErrors((prev) => ({ ...prev, personalEmail: "" }));
                  }}
                  placeholder="personal@example.com"
                  className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                />
                {errors.personalEmail && <p className="text-xs text-destructive">{errors.personalEmail}</p>}
              </div>
            </div>
          </motion.form>

          <div className="lg:col-span-5 lg:sticky lg:top-8">
            <LivePreviewCard
              mode="personal"
              title={fullName.trim() || "Workspace Administrator"}
              subtitle={designation.trim() || "Primary Tenant Admin"}
              imageUrl={avatarUrl || tenantLogoUrl || undefined}
              fallbackInitials={initials}
              details={[
                { icon: "email", text: workEmail },
                { icon: "phone", text: phone },
                { icon: "shield", text: tenantName ? `${tenantName} · Owner Access` : "Tenant Owner Access" },
              ]}
              primarySectionLabel="Permissions Scope"
              primaryPills={["Full Workspace Admin", "RBAC & Roles", "Billing & Plan", "HR Approvals"]}
              secondarySectionLabel="Up Next"
              secondaryPills={["Company Profile", "Live Initialization", "Workspace Launch"]}
            />
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
