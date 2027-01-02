'use client';
import { MeQueryErrorBanner } from "../_shared/use-me-hub-tab";

import React, { useState, useEffect, useMemo } from "react";
import { Link } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { GLOBAL_TIMEZONES } from "@/src/lib/constants/system-locale";
import { toast } from "sonner";
import { useCurrentProfile } from "@/lib/session";
import { useAppConfig, setPersonalPrimaryColor, applyThemeVariables } from "@/lib/useAppConfig";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserEmailAccountsSettings } from "@/components/settings/user-email-accounts-settings";
import { ThisDeviceTillSettingsCard } from "@/components/settings/retail-settings-panels";
import { LinkedAccountsCard } from "@/components/profile/linked-accounts-card";
import { PasswordStrengthField } from "@/components/password-strength";
import {
  Sliders,
  Palette,
  Sun,
  Moon,
  Laptop,
  Globe,
  Bell,
  BellRing,
  VolumeX,
  Shield,
  ShieldCheck,
  KeyRound,
  Mail,
  Save,
  RotateCcw,
  CheckCircle2,
  Lock,
  Smartphone,
  Info,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";

interface UserSettingsForm {
  "user.theme_mode": string;
  "user.primary_color": string | null;
  "user.locale": string;
  "user.timezone": string;
  "user.date_format": string;
  "user.time_format": string;
  "user.calendar_first_day": number;
  "user.notifications_email": boolean;
  "user.notifications_inapp": boolean;
  "user.notifications_push": boolean;
  "user.quiet_hours_enabled": boolean;
  "user.quiet_hours_start": string;
  "user.quiet_hours_end": string;
}

// Rule 5: Keep swatch menu compact (6 presets <= 7)
const ACCENT_COLOR_PRESETS = [
  { label: "Indigo", hex: "#4F46E5" },
  { label: "Royal Blue", hex: "#2563EB" },
  { label: "Violet", hex: "#7C3AED" },
  { label: "Emerald", hex: "#059669" },
  { label: "Amber", hex: "#B45309" },
  { label: "Crimson Rose", hex: "#E11D48" },
];

const DEFAULT_USER_SETTINGS: UserSettingsForm = {
  "user.theme_mode": "system",
  "user.primary_color": null,
  "user.locale": "en-IN",
  "user.timezone": "",
  "user.date_format": "YYYY-MM-DD",
  "user.time_format": "hh:mm A",
  "user.calendar_first_day": 1,
  "user.notifications_email": true,
  "user.notifications_inapp": true,
  "user.notifications_push": false,
  "user.quiet_hours_enabled": false,
  "user.quiet_hours_start": "22:00",
  "user.quiet_hours_end": "07:00",
};

function formatPreviewStamp(dateFmt: string, timeFmt: string): string {
  const sampleDate =
    dateFmt === "DD/MM/YYYY"
      ? "17/12/2026"
      : dateFmt === "MM/DD/YYYY"
        ? "12/17/2026"
        : dateFmt === "DD-MMM-YYYY"
          ? "17-Dec-2026"
          : "2026-12-17";
  const sampleTime = timeFmt === "hh:mm A" || timeFmt === "hh:mm a" ? "03:36 PM" : "15:36";
  return `${sampleDate} · ${sampleTime}`;
}

export default function EmployeeSettingsPage() {
  const qc = useQueryClient();
  const { data: profile } = useCurrentProfile();
  const { appConfig } = useAppConfig();
  const workspaceDefaultColor =
    appConfig?.workspacePrimaryColor || appConfig?.primaryColor || "#4F46E5";
  const workspaceTimezone =
    appConfig?.locale?.workspaceTimezone || appConfig?.locale?.timezone || "Asia/Kolkata";
  const router = useRouter();
  const searchParams = useSearchParams();

  const browserTimezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  }, []);

  const canAccessPosDevice = useMemo(() => {
    const perms = profile?.permissions ?? [];
    const roles = (profile?.roles ?? []).map((r) => String(r).toLowerCase());
    const hasPosPerm = perms.some(
      (p) =>
        p === "*" ||
        p === "pos.*" ||
        p === "pos.terminals.view" ||
        p === "pos.terminals.manage" ||
        p === "pos.registers.view" ||
        p === "pos.registers.manage" ||
        p === "pos.terminal.view" ||
        p === "pos.shifts.view" ||
        p === "sales.registers.view"
    );
    const hasPosRole = roles.some((r) =>
      ["cashier", "pos_cashier", "store_manager", "retail_manager"].includes(r)
    );
    const hasRetailModule =
      !profile?.enabledModules?.length ||
      profile.enabledModules.some((m) =>
        ["pos", "retail", "sales"].includes(String(m).toLowerCase())
      );
    return hasRetailModule && (hasPosPerm || hasPosRole);
  }, [profile]);

  const rawActiveTab =
    searchParams.get("tab") ||
    (searchParams.get("oauth_linked") || searchParams.get("oauth_link_error")
      ? "security"
      : "preferences");
  const activeTab = rawActiveTab === "device" && !canAccessPosDevice ? "preferences" : rawActiveTab;

  const handleTabChange = (tab: string) => {
    router.push(`/me/settings?tab=${tab}`);
  };

  const [form, setForm] = useState<UserSettingsForm>(DEFAULT_USER_SETTINGS);
  const [isDirty, setIsDirty] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [otpInfo, setOtpInfo] = useState<{ maskedEmail?: string; devOtp?: string; message?: string } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const {
    data: settingsData,
    isLoading: loadingSettings,
    isError: isSettingsErr,
    refetch: refetchSettings,
  } = useQuery({
    queryKey: ["settings", "USER", "user"],
    queryFn: async () => {
      const res = await api.get<{ values: Partial<UserSettingsForm> }>("/v1/settings/user/user");
      return res?.values || {};
    },
  });

  useEffect(() => {
    if (settingsData) {
      setForm((prev) => ({
        ...prev,
        ...settingsData,
      }));
      setIsDirty(false);
    }
  }, [settingsData]);

  const updateField = (key: keyof UserSettingsForm, value: unknown) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setSavedNotice(null);
    if (key === "user.primary_color") {
      if (value && /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(String(value).trim())) {
        applyThemeVariables(String(value).trim());
      } else if (!value) {
        applyThemeVariables(workspaceDefaultColor);
      }
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (updatedValues: Partial<UserSettingsForm>) => {
      return api.put("/v1/settings/user/user", updatedValues);
    },
    onSuccess: () => {
      const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
      setSavedNotice(`Saved at ${stamp}`);
      toast.success("Settings saved successfully", {
        description: "Your preferences have been updated and synced to your account.",
      });
      setIsDirty(false);
      setPersonalPrimaryColor(
        (profile as any)?.userId || (profile as any)?.id || null,
        form["user.primary_color"],
        workspaceDefaultColor
      );
      qc.invalidateQueries({ queryKey: ["settings", "USER"] });
      qc.invalidateQueries({ queryKey: ["app-config"] });

      if (form["user.theme_mode"] === "dark") {
        document.documentElement.classList.add("dark");
      } else if (form["user.theme_mode"] === "light") {
        document.documentElement.classList.remove("dark");
      }
    },
    onError: (err: any) => {
      toast.error("Failed to save settings", {
        description: err?.message || "An unexpected error occurred while saving your preferences.",
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      return api.post("/v1/settings/user/user/reset", {});
    },
    onSuccess: () => {
      setSavedNotice("Restored defaults");
      toast.info("Preferences restored to default", {
        description: "Your personal color and locale overrides now inherit workspace defaults.",
      });
      setIsDirty(false);
      setPersonalPrimaryColor(
        (profile as any)?.userId || (profile as any)?.id || null,
        null,
        workspaceDefaultColor
      );
      qc.invalidateQueries({ queryKey: ["app-config"] });
      refetchSettings();
    },
    onError: (err: any) => {
      toast.error("Failed to reset settings", {
        description: err?.message || "Could not reset settings.",
      });
    },
  });

  const passwordChecks = useMemo(() => {
    const hasLength = newPassword.length >= 8;
    const hasComplexity = /[A-Z]/.test(newPassword) && /[0-9]/.test(newPassword);
    const matches = Boolean(newPassword) && newPassword === confirmPassword;
    const doneCount = [hasLength, hasComplexity, matches].filter(Boolean).length;
    return { hasLength, hasComplexity, matches, doneCount, pct: Math.round((doneCount / 3) * 100) };
  }, [newPassword, confirmPassword]);

  const handleRequestPasswordOtp = async () => {
    if (!currentPassword.trim()) {
      toast.error("Please enter your current password first");
      return;
    }
    setIsRequestingOtp(true);
    try {
      const res: any = await api.post("/auth/change-password/request-otp", {
        currentPassword: currentPassword.trim(),
      });
      const payload = res?.data || res || {};
      setOtpInfo({
        maskedEmail: payload.maskedEmail,
        devOtp: payload.devOtp,
        message: payload.message,
      });
      toast.success(payload.message || "A 6-digit verification code has been sent to your email.");
    } catch (err: any) {
      toast.error("Failed to send verification code", {
        description: err?.response?.data?.error || err?.message || "Please verify your current password and try again.",
      });
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Please enter your current password");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match");
      return;
    }
    if (otpCode.trim().length !== 6) {
      toast.error("Please enter the 6-digit email verification code");
      return;
    }

    setIsChangingPassword(true);
    try {
      await api.post("/auth/change-password", {
        currentPassword,
        newPassword,
        otp: otpCode.trim(),
      });
      toast.success("Password updated successfully", {
        description: "Your security credentials have been updated.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtpCode("");
      setOtpInfo(null);
    } catch (err: any) {
      toast.error("Password change failed", {
        description: err?.response?.data?.error || err?.message || "Please check your current password and OTP, then try again.",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-8 page-enter">
      {isSettingsErr && <MeQueryErrorBanner message="Unable to load settings." onRetry={() => void refetchSettings()} />}
      {/* Rule 8: Highest-priority save action sits first at top */}
      <PageHeader
        title={
          <>
            <Sliders className="h-6 w-6 text-primary" />
            Personal Settings &amp; Preferences
          </>
        }
        description="Manage workspace appearance, locale, notification schedule, security, and email connections."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {isDirty ? (
              <Badge
                variant="outline"
                className="bg-amber-50 text-amber-800 border-amber-700/30 dark:bg-amber-950/50 dark:text-amber-200 text-sm px-3 py-1"
              >
                Unsaved changes
              </Badge>
            ) : savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
                {savedNotice}
              </span>
            ) : null}

            <Button
              variant="outline"
              onClick={() => resetMutation.mutate()}
              disabled={resetMutation.isPending || loadingSettings}
              className="min-h-11 px-4 text-base"
            >
              {resetMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <RotateCcw className="h-4 w-4 mr-1.5" />
              )}
              Reset Defaults
            </Button>

            <Button
              onClick={() => saveMutation.mutate(form)}
              disabled={saveMutation.isPending || !isDirty || loadingSettings}
              className="min-h-11 px-5 text-base font-semibold"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Changes
            </Button>
          </div>
        }
      />

      {/* Rule 4: Show immediate progress whenever loading > 400ms instead of stale defaults */}
      {loadingSettings ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-border bg-card p-8 flex items-center justify-center gap-3 text-base text-slate-700 dark:text-slate-200"
        >
          <Loader2 className="size-5 animate-spin text-primary" />
          <span>Loading your saved settings...</span>
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-8">
          <TabsList
            className={cn(
              "grid grid-cols-1 sm:grid-cols-2 w-full h-auto p-1.5 bg-muted/60 border rounded-xl gap-1",
              canAccessPosDevice ? "md:grid-cols-5" : "md:grid-cols-4"
            )}
          >
            <TabsTrigger
              value="preferences"
              className="min-h-11 text-sm md:text-base py-2.5 data-[state=active]:bg-background"
            >
              <Palette className="h-4 w-4 mr-2 shrink-0" />
              Appearance &amp; Locale
            </TabsTrigger>
            {canAccessPosDevice && (
              <TabsTrigger
                value="device"
                className="min-h-11 text-sm md:text-base py-2.5 data-[state=active]:bg-background"
              >
                <Laptop className="h-4 w-4 mr-2 shrink-0" />
                This Device
              </TabsTrigger>
            )}
            <TabsTrigger
              value="notifications"
              className="min-h-11 text-sm md:text-base py-2.5 data-[state=active]:bg-background"
            >
              <Bell className="h-4 w-4 mr-2 shrink-0" />
              Notifications
            </TabsTrigger>
            <TabsTrigger
              value="security"
              className="min-h-11 text-sm md:text-base py-2.5 data-[state=active]:bg-background"
            >
              <Shield className="h-4 w-4 mr-2 shrink-0" />
              Security &amp; 2FA
            </TabsTrigger>
            <TabsTrigger
              value="email-accounts"
              className="min-h-11 text-sm md:text-base py-2.5 data-[state=active]:bg-background"
            >
              <Mail className="h-4 w-4 mr-2 shrink-0" />
              Email Accounts
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Rule 7 — 2 Cohesive Containers (Display + Regional/Date/Calendar) */}
          {canAccessPosDevice && (
            <TabsContent value="device" className="space-y-6">
              <ThisDeviceTillSettingsCard />
            </TabsContent>
          )}

          <TabsContent value="preferences" className="space-y-8 outline-none">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Container 1: Appearance & Personal Accent */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <Palette className="h-5 w-5 text-primary" />
                    Appearance &amp; Display Mode
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Choose contrast mode and personal primary accent color.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-1">
                    <Label className="text-base font-medium">Interface Mode</Label>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      {[
                        { id: "light", label: "Light", Icon: Sun },
                        { id: "dark", label: "Dark", Icon: Moon },
                        { id: "system", label: "System", Icon: Laptop },
                      ].map(({ id, label, Icon }) => {
                        const active = form["user.theme_mode"] === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateField("user.theme_mode", id)}
                            className={cn(
                              "min-h-14 flex flex-col items-center justify-center p-3 rounded-lg border-2 text-center transition-colors cursor-pointer",
                              active
                                ? "border-primary bg-primary/5 text-foreground font-semibold"
                                : "border-border text-slate-700 dark:text-slate-200 hover:border-slate-400"
                            )}
                          >
                            <Icon className="h-5 w-5 mb-1" />
                            <span className="text-base">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Personal Accent Picker */}
                  <div className="border-t pt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-base font-medium">Personal Accent Color</Label>
                      {form["user.primary_color"] && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => updateField("user.primary_color", null)}
                          className="min-h-11 px-3 text-base"
                        >
                          Use Workspace Default
                        </Button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {ACCENT_COLOR_PRESETS.map((preset) => {
                        const selected =
                          (form["user.primary_color"] || "").toUpperCase() ===
                          preset.hex.toUpperCase();
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            aria-label={`Select ${preset.label} accent`}
                            onClick={() => updateField("user.primary_color", preset.hex)}
                            className={cn(
                              "h-11 w-11 rounded-full border-2 transition-transform flex items-center justify-center cursor-pointer",
                              selected
                                ? "scale-105 border-foreground ring-2 ring-offset-2 ring-primary"
                                : "border-transparent hover:scale-105"
                            )}
                            style={{ backgroundColor: preset.hex }}
                          >
                            {selected && <CheckCircle2 className="h-5 w-5 text-white" />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1 pt-2">
                      <Label htmlFor="custom-hex-input" className="text-base font-medium">
                        Custom Hex Color
                      </Label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          aria-label="Custom personal accent color picker"
                          value={form["user.primary_color"] || workspaceDefaultColor}
                          onChange={(e) =>
                            updateField("user.primary_color", e.target.value.toUpperCase())
                          }
                          className="h-11 w-14 rounded-lg border cursor-pointer bg-transparent p-1 shrink-0"
                        />
                        <Input
                          id="custom-hex-input"
                          value={form["user.primary_color"] || ""}
                          placeholder={`Workspace Default (${workspaceDefaultColor})`}
                          onChange={(e) => updateField("user.primary_color", e.target.value || null)}
                          className="min-h-11 text-base tabular-nums flex-1"
                        />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Container 2: Related Language, Timezone, Date/Time & Calendar grouped together */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <Globe className="h-5 w-5 text-primary" />
                    Regional, Date &amp; Calendar
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Language, timezone override, and timestamp formatting in one place.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-1">
                    <Label htmlFor="display-language-select" className="text-base font-medium">
                      Display Language
                    </Label>
                    <Select
                      value={form["user.locale"]}
                      onValueChange={(val) => updateField("user.locale", val)}
                    >
                      <SelectTrigger id="display-language-select" className="min-h-11 text-base">
                        <SelectValue placeholder="Select language" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en-IN">English (India)</SelectItem>
                        <SelectItem value="en-US">English (United States)</SelectItem>
                        <SelectItem value="en-GB">English (United Kingdom)</SelectItem>
                        <SelectItem value="hi-IN">Hindi (India)</SelectItem>
                        <SelectItem value="ar-SA">Arabic (Saudi Arabia)</SelectItem>
                        <SelectItem value="es-ES">Spanish (Spain)</SelectItem>
                        <SelectItem value="fr-FR">French (France)</SelectItem>
                        <SelectItem value="de-DE">German (Germany)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="personal-tz-select" className="text-base font-medium">
                        Personal Timezone
                      </Label>
                      {browserTimezone && form["user.timezone"] !== browserTimezone && (
                        <button
                          type="button"
                          onClick={() => updateField("user.timezone", browserTimezone)}
                          className="min-h-11 px-2 text-sm font-medium text-primary underline underline-offset-4 cursor-pointer"
                        >
                          Use {browserTimezone}
                        </button>
                      )}
                    </div>
                    <Select
                      value={form["user.timezone"] ? form["user.timezone"] : "__WORKSPACE_DEFAULT__"}
                      onValueChange={(val) =>
                        updateField("user.timezone", val === "__WORKSPACE_DEFAULT__" ? "" : val)
                      }
                    >
                      <SelectTrigger id="personal-tz-select" className="min-h-11 text-base">
                        <SelectValue placeholder="Follow Workspace Timezone" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectLabel>Workspace Default</SelectLabel>
                          <SelectItem value="__WORKSPACE_DEFAULT__">
                            Follow Workspace Timezone ({workspaceTimezone})
                          </SelectItem>
                        </SelectGroup>
                        <SelectGroup>
                          <SelectLabel>All Timezones</SelectLabel>
                          {GLOBAL_TIMEZONES.map((tz, idx) => (
                            <SelectItem key={`${tz.iana}-${idx}`} value={tz.iana}>
                              {tz.text}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1">
                      <Label htmlFor="date-format-select" className="text-base font-medium">
                        Date Format
                      </Label>
                      <Select
                        value={form["user.date_format"]}
                        onValueChange={(val) => updateField("user.date_format", val)}
                      >
                        <SelectTrigger id="date-format-select" className="min-h-11 text-base">
                          <SelectValue placeholder="Select date format" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                          <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                          <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                          <SelectItem value="DD-MMM-YYYY">DD-MMM-YYYY</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="time-format-select" className="text-base font-medium">
                        Time Format
                      </Label>
                      <Select
                        value={form["user.time_format"]}
                        onValueChange={(val) => updateField("user.time_format", val)}
                      >
                        <SelectTrigger id="time-format-select" className="min-h-11 text-base">
                          <SelectValue placeholder="Select time format" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="HH:mm">24-Hour Clock</SelectItem>
                          <SelectItem value="hh:mm A">12-Hour Clock</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                    Format preview:{" "}
                    <span className="font-medium text-foreground">
                      {formatPreviewStamp(form["user.date_format"], form["user.time_format"])}
                    </span>
                  </p>

                  <div className="space-y-1">
                    <Label htmlFor="week-start-select" className="text-base font-medium">
                      Calendar Week Start Day
                    </Label>
                    <Select
                      value={String(form["user.calendar_first_day"])}
                      onValueChange={(val) => updateField("user.calendar_first_day", Number(val))}
                    >
                      <SelectTrigger id="week-start-select" className="min-h-11 text-base">
                        <SelectValue placeholder="Select start day" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Monday (Standard Business Week)</SelectItem>
                        <SelectItem value="0">Sunday (Traditional Calendar)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 2: NOTIFICATIONS & QUIET HOURS */}
          <TabsContent value="notifications" className="space-y-8 outline-none">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <BellRing className="h-5 w-5 text-primary" />
                    Notification Channels
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Choose how you receive workflow updates and approvals.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  {[
                    {
                      key: "user.notifications_email" as const,
                      title: "Email Alerts",
                      desc: "Leave approvals, mentions, and task assignments.",
                    },
                    {
                      key: "user.notifications_inapp" as const,
                      title: "In-App Notification Dock",
                      desc: "Badge counters and notification drawers inside the app.",
                    },
                    {
                      key: "user.notifications_push" as const,
                      title: "Desktop & Mobile Push Alerts",
                      desc: "Background alerts when MasterHRMS is minimized.",
                    },
                  ].map((row, idx) => (
                    <div
                      key={row.key}
                      className={cn(
                        "flex items-center justify-between gap-4 min-h-12",
                        idx > 0 && "border-t pt-5"
                      )}
                    >
                      <div className="space-y-1">
                        <Label className="text-base font-medium">{row.title}</Label>
                        <p className="text-sm text-slate-600 dark:text-slate-300">{row.desc}</p>
                      </div>
                      <Switch
                        aria-label={row.title}
                        checked={form[row.key]}
                        onCheckedChange={(checked) => updateField(row.key, checked)}
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <VolumeX className="h-5 w-5 text-primary" />
                    Quiet Hours
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Mute non-urgent alerts outside your shift hours.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex items-center justify-between gap-4 min-h-12">
                    <div className="space-y-1">
                      <Label className="text-base font-medium">Enable Quiet Hours</Label>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Automatically suppress notifications during rest periods.
                      </p>
                    </div>
                    <Switch
                      aria-label="Enable Quiet Hours"
                      checked={form["user.quiet_hours_enabled"]}
                      onCheckedChange={(checked) => updateField("user.quiet_hours_enabled", checked)}
                    />
                  </div>

                  {form["user.quiet_hours_enabled"] && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 border-t pt-5">
                      <div className="space-y-1">
                        <Label htmlFor="quiet-start" className="text-base font-medium">
                          Start Time
                        </Label>
                        <TimeSelect12h
                          id="quiet-start"
                          value={form["user.quiet_hours_start"]}
                          onChange={(val) => updateField("user.quiet_hours_start", val)}
                          aria-label="Quiet hours start time"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="quiet-end" className="text-base font-medium">
                          End Time
                        </Label>
                        <TimeSelect12h
                          id="quiet-end"
                          value={form["user.quiet_hours_end"]}
                          onChange={(val) => updateField("user.quiet_hours_end", val)}
                          aria-label="Quiet hours end time"
                        />
                      </div>
                    </div>
                  )}

                  <div className="bg-muted/40 rounded-lg p-4 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200 border">
                    <Info className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                    <span>
                      Urgent security alerts and mandatory organization broadcasts bypass Quiet Hours.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 3: ACCOUNT SECURITY & 2FA */}
          <TabsContent value="security" className="space-y-8 outline-none">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-primary" />
                    Change Password
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Update your sign-in password and verify security checks.
                  </CardDescription>
                </CardHeader>
                <form onSubmit={handlePasswordChange}>
                  <CardContent className="space-y-5">
                    <div className="space-y-1">
                      <Label htmlFor="curr-pw" className="text-base font-medium">
                        Current Password
                      </Label>
                      <Input
                        id="curr-pw"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Enter current password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="min-h-11 text-base"
                        required
                      />
                    </div>

                    <PasswordStrengthField
                      variant="inline"
                      label="New Password"
                      placeholder="Minimum 8 characters"
                      value={newPassword}
                      onChange={setNewPassword}
                      onSuggest={(generated) => setConfirmPassword(generated)}
                      required
                      inputTestId="me-settings-new-password-input"
                    />

                    <div className="space-y-1">
                      <Label htmlFor="confirm-pw" className="text-base font-medium">
                        Confirm New Password
                      </Label>
                      <Input
                        id="confirm-pw"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="min-h-11 text-base"
                        required
                      />
                    </div>

                    {/* Rule 10 & Zeigarnik: Show password readiness progress */}
                    <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-sm font-medium text-foreground">
                        <span>Password readiness</span>
                        <span className="tabular-nums">{passwordChecks.doneCount}/3 ready</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-300"
                          style={{ width: `${passwordChecks.pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Email Verification OTP Confirmation */}
                    <div className="space-y-2 border-t pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="pw-otp" className="text-base font-medium">
                          Email Verification Code (6-Digit OTP)
                        </Label>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleRequestPasswordOtp}
                          disabled={isRequestingOtp || !currentPassword.trim()}
                          className="min-h-11 px-4 text-sm font-semibold"
                        >
                          {isRequestingOtp ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                          ) : (
                            <Mail className="h-4 w-4 mr-1.5" />
                          )}
                          {otpInfo ? "Resend Verification Code" : "Send Verification Code"}
                        </Button>
                      </div>
                      <Input
                        id="pw-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="Enter 6-digit code from your email"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="min-h-11 text-base tracking-widest font-mono"
                        required
                      />
                      {otpInfo && (
                        <p className="text-sm text-emerald-700 dark:text-emerald-300">
                          {otpInfo.maskedEmail
                            ? `Verification code sent to ${otpInfo.maskedEmail}.`
                            : otpInfo.message || "Verification code sent."}
                          {otpInfo.devOtp ? ` (Dev OTP: ${otpInfo.devOtp})` : ""}
                        </p>
                      )}
                    </div>
                  </CardContent>
                  <CardFooter className="border-t pt-4 flex justify-end">
                    <Button
                      type="submit"
                      disabled={
                        isChangingPassword ||
                        !currentPassword ||
                        !newPassword ||
                        newPassword !== confirmPassword ||
                        otpCode.trim().length !== 6
                      }
                      className="min-h-11 px-5 text-base font-semibold"
                    >
                      {isChangingPassword ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                      ) : (
                        <Lock className="h-4 w-4 mr-1.5" />
                      )}
                      Update Password
                    </Button>
                  </CardFooter>
                </form>
              </Card>

              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    Two-Factor Authentication (2FA)
                  </CardTitle>
                  <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                    Protect sign-in with an authenticator app (TOTP).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border bg-muted/30">
                    <div className="space-y-1 flex-1 min-w-[200px]">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-semibold">TOTP Authenticator App</span>
                        <Badge
                          variant="outline"
                          className={
                            profile?.twoFactorEnabled
                              ? "bg-emerald-50 text-emerald-800 border-emerald-700/30 dark:bg-emerald-950/40 dark:text-emerald-200 text-xs"
                              : "bg-amber-50 text-amber-800 border-amber-700/30 dark:bg-amber-950/40 dark:text-amber-200 text-xs"
                          }
                        >
                          {profile?.twoFactorEnabled ? "Enabled" : "Not configured"}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Use an authenticator app to verify sign-ins on new devices.
                      </p>
                    </div>
                    <Button
                      asChild
                      variant={profile?.twoFactorEnabled ? "outline" : "default"}
                      className="min-h-11 px-4 text-base font-semibold"
                    >
                      <Link to="/profile">
                        {profile?.twoFactorEnabled ? "Manage 2FA" : "Set Up 2FA"}
                      </Link>
                    </Button>
                  </div>

                  <div className="border-t pt-4 space-y-2">
                    <span className="text-base font-medium block">Active Session</span>
                    <div className="flex items-center justify-between p-4 rounded-lg border bg-background">
                      <div className="flex items-center gap-3">
                        <Smartphone className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                        <div>
                          <p className="text-base font-medium text-foreground">Current Session</p>
                          <p className="text-sm text-slate-600 dark:text-slate-300">
                            Active now · Web Browser
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        Active
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <LinkedAccountsCard returnPath="/me/settings?tab=security" />
          </TabsContent>

          {/* TAB 4: PERSONAL EMAIL ACCOUNTS */}
          <TabsContent value="email-accounts" className="space-y-8 outline-none">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg font-semibold flex items-center gap-2">
                  <Mail className="h-5 w-5 text-primary" />
                  Personal &amp; Corporate Email Accounts
                </CardTitle>
                <CardDescription className="text-base text-slate-600 dark:text-slate-300">
                  Connect external email accounts to sync messages inside MasterHRMS.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <UserEmailAccountsSettings />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Rule 8: Sticky Save Bar at bottom when dirty */}
      {isDirty && !loadingSettings && (
        <div className="sticky bottom-4 z-30 flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-3 shadow-sm">
          <span className="text-base font-medium text-foreground">You have unsaved settings changes.</span>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => resetMutation.mutate()}
              disabled={resetMutation.isPending}
              className="min-h-11 px-4 text-base"
            >
              Reset
            </Button>
            <Button
              onClick={() => saveMutation.mutate(form)}
              disabled={saveMutation.isPending}
              className="min-h-11 px-5 text-base font-semibold"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Changes
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
