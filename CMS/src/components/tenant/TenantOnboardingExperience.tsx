"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@/src/lib/router-compat";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, SESSION_USER_QUERY_KEY } from "@/lib/session";
import { isSuperAdminUser, isWorkspaceAdminUser } from "@/lib/permissions";
import { resolveDefaultRoute } from "@/lib/auth-navigation";
import { getPlatformDisplayBaseDomain } from "@/lib/platform-domain";
import { useTenantBranding } from "@/lib/useTenantBranding";
import {
  INDUSTRIES,
  findIndustry,
  CURRENCIES,
  findCurrency,
  TIMEZONES,
  findTimezone,
  COUNTRIES,
  findCountry,
} from "@/lib/reference-data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SearchableCombobox } from "@/components/ui/searchable-combobox";
import { AnimatedFileUpload } from "@/components/file-upload";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe2,
  ImageIcon,
  LayoutDashboard,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Rocket,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const COMPANY_SIZES = [
  { value: "1-10", label: "1 – 10 (Just getting started)" },
  { value: "10-50", label: "10 – 50 employees" },
  { value: "50-200", label: "50 – 200 employees" },
  { value: "200+", label: "200+ (Enterprise)" },
];

const ONBOARDING_STEPS = [
  { id: 1, title: "Organization Identity", desc: "Company name, subdomain & industry", icon: Building2 },
  { id: 2, title: "Regional & Locale", desc: "Country, currency & timezone", icon: Globe2 },
  { id: 3, title: "Company Profile & Brand", desc: "Legal address, contacts & logos", icon: Palette },
  { id: 4, title: "Review & Launch", desc: "Confirm setup & activate workspace", icon: Rocket },
] as const;

interface OnboardingStatusPayload {
  isOnboarded: boolean;
  hasTenant: boolean;
  canOnboard?: boolean;
  completedAt?: string | null;
  workspaceUrl?: string;
  tenantName?: string;
  legalName?: string;
  slug?: string;
  phone?: string;
  address?: string;
  country?: string;
  state?: string;
  postalCode?: string;
  currency?: string;
  timezone?: string;
  industry?: string;
  companySize?: string;
  email?: string;
  logoUrl?: string;
  logoLight?: string;
  logoDark?: string;
  favicon?: string;
}

/**
 * Single Canonical, 100% Full-Width Tenant Onboarding Experience
 * Shared by BOTH `/onboarding` and `/tenant/onboarding`.
 *
 * Enforces:
 * 1. Strictly Tenant Admin only (HR Admins & Employees are denied access).
 * 2. Full 100% width layout inside the workspace shell (no cramped narrow cards or double headers).
 * 3. Once completed (`isOnboarded === true`), revisiting `/onboarding` or `/tenant/onboarding`
 *    ALWAYS shows the clean "Workspace Onboarding Completed" success summary screen — never
 *    re-opening setup steps.
 */
export function TenantOnboardingExperience() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: profile, isLoading: profileLoading } = useCurrentProfile(undefined, { required: true });
  const { branding } = useTenantBranding();

  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<number>(1);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const [serverCanOnboard, setServerCanOnboard] = useState<boolean | null>(null);
  const [workspaceUrl, setWorkspaceUrl] = useState<string>("");

  // Step 1 — Organization
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [originalSlug, setOriginalSlug] = useState("");
  const [isSlugTouched, setIsSlugTouched] = useState(false);
  const [renamingSlug, setRenamingSlug] = useState(false);
  const [renameConfirmOpen, setRenameConfirmOpen] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [slugRenameSuccess, setSlugRenameSuccess] = useState<{
    newSlug: string;
    newWorkspaceUrl: string;
    redirectUntil?: string;
  } | null>(null);
  const [industry, setIndustry] = useState("information_technology_it");
  const [companySize, setCompanySize] = useState("10-50");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  // Step 2 — Regional
  const [currency, setCurrency] = useState("INR");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [country, setCountry] = useState("India");

  // Step 3 — Company Profile & Brand Assets
  const [profileName, setProfileName] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [email, setEmail] = useState("");
  const [logoLight, setLogoLight] = useState("");
  const [logoDark, setLogoDark] = useState("");
  const [favicon, setFavicon] = useState("");
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const displayBaseDomain = getPlatformDisplayBaseDomain();

  const isTenantAdmin = useMemo(
    () => Boolean(isWorkspaceAdminUser(profile) || isSuperAdminUser(profile)),
    [profile]
  );

  useEffect(() => {
    if (profileLoading) return;
    if (!profile) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const status: OnboardingStatusPayload = await api.get("/workspace/onboarding-status");
        if (cancelled) return;

        if (typeof status?.canOnboard === "boolean") {
          setServerCanOnboard(status.canOnboard);
        }

        if (status?.tenantName) {
          setName(status.tenantName);
          setProfileName(status.legalName || status.tenantName);
        }
        if (status?.slug) {
          setSlug(status.slug);
          setOriginalSlug(status.slug.toLowerCase());
          setIsSlugTouched(true);
        }
        if (status?.workspaceUrl) setWorkspaceUrl(status.workspaceUrl);
        if (status?.phone) {
          setPhone(status.phone);
          setProfilePhone(status.phone);
        }
        if (status?.address) {
          setAddress(status.address);
          setProfileAddress(status.address);
        }
        if (status?.country) setCountry(status.country);
        if (status?.state) setStateProvince(status.state);
        if (status?.postalCode) setPostalCode(status.postalCode);
        if (status?.currency) setCurrency(status.currency);
        if (status?.timezone) setTimezone(status.timezone);
        if (status?.industry) setIndustry(status.industry);
        if (status?.companySize) setCompanySize(status.companySize);
        if (status?.email) setEmail(status.email);
        if (status?.logoLight || status?.logoUrl) setLogoLight(status.logoLight || status.logoUrl || "");
        if (status?.logoDark) setLogoDark(status.logoDark);
        if (status?.favicon) setFavicon(status.favicon);

        if (status?.isOnboarded === true) {
          setIsCompleted(true);
          setCompletedAt(status.completedAt || null);
        } else {
          setIsCompleted(false);
          // Mandatory onboarding must always run in the dedicated standalone pre-dashboard flow
          if (typeof window !== "undefined" && (status?.canOnboard !== false) && isTenantAdmin) {
            window.location.replace("/onboarding");
            return;
          }
        }
      } catch (err: any) {
        if (!cancelled && err?.status === 401) {
          navigate({ to: "/login" });
          return;
        }
        // Resilient fallback from active session profile so an already-onboarded tenant never drops into an empty Step 1
        if (!cancelled && profile?.tenant) {
          if (profile.tenant.name) {
            setName((prev) => prev || profile.tenant!.name);
            setProfileName((prev) => prev || profile.tenant!.name);
          }
          if (profile.tenant.slug) {
            setSlug((prev) => prev || profile.tenant!.slug);
            setIsSlugTouched(true);
          }
          if ((profile.tenant as any).isOnboarded === true) {
            setIsCompleted(true);
          }
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [profile, profileLoading, navigate]);

  const effectiveCanOnboard = serverCanOnboard === null ? isTenantAdmin : Boolean(serverCanOnboard && isTenantAdmin);

  function handleNameChange(val: string) {
    setName(val);
    if (!isSlugTouched) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "")
      );
    }
    if (!profileName || profileName === name) {
      setProfileName(val);
    }
  }

  function handleSlugChange(val: string) {
    setIsSlugTouched(true);
    setSlugError(null);
    setSlugRenameSuccess(null);
    setSlug(
      val
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "")
        .replace(/-{2,}/g, "-")
    );
  }

  function validateSlugLocally(candidate: string): string | null {
    const clean = candidate.trim().toLowerCase();
    if (clean.length < 3 || clean.length > 40) {
      return "Workspace address must be between 3 and 40 characters.";
    }
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(clean)) {
      return "Use lowercase letters, numbers, and hyphens only (cannot start or end with a hyphen).";
    }
    return null;
  }

  const normalizedSlug = slug.trim().toLowerCase();
  const hasSlugChanged = Boolean(originalSlug && normalizedSlug && normalizedSlug !== originalSlug);

  async function executeWorkspaceRename(): Promise<boolean> {
    const cleanSlug = slug.trim().toLowerCase();
    const localErr = validateSlugLocally(cleanSlug);
    if (localErr) {
      setSlugError(localErr);
      toast.error(localErr);
      return false;
    }

    setRenamingSlug(true);
    setSlugError(null);
    try {
      const res: any = await api.post("/workspace/rename", { newSlug: cleanSlug });
      const updatedSlug = String(res?.newSlug || cleanSlug).toLowerCase();
      setSlug(updatedSlug);
      setOriginalSlug(updatedSlug);
      if (res?.newWorkspaceUrl) {
        setWorkspaceUrl(res.newWorkspaceUrl);
      }
      setSlugRenameSuccess({
        newSlug: updatedSlug,
        newWorkspaceUrl: res?.newWorkspaceUrl || `https://${updatedSlug}.${displayBaseDomain}`,
        redirectUntil: res?.redirectUntil,
      });
      setRenameConfirmOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY }),
        qc.invalidateQueries({ queryKey: ["workspace-bootstrap"] }),
        qc.invalidateQueries({ queryKey: ["tenant-branding"] }),
        qc.invalidateQueries({ queryKey: ["workspace-system-settings-public"] }),
      ]);
      toast.success(
        res?.message ||
          "Workspace address renamed! Your previous address will automatically redirect for 30 days."
      );
      return true;
    } catch (err: any) {
      const code = err?.code || err?.response?.data?.code;
      const status = err?.status || err?.response?.status;
      const nextAllowed = err?.nextAllowedAt || err?.response?.data?.nextAllowedAt;
      let msg =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to rename workspace address.";

      if (status === 409 || code === "SLUG_TAKEN" || code === "SLUG_RESERVED") {
        msg =
          err?.response?.data?.error ||
          "This workspace address is already taken or reserved. Please choose another.";
      } else if (status === 403 || code === "FORBIDDEN_WORKSPACE_RENAME") {
        msg = "You do not have Workspace Administrator permission to rename this workspace.";
      } else if (code === "RENAME_THROTTLED" && nextAllowed) {
        msg = `Workspace can only be renamed once every 30 days (next allowed: ${new Date(nextAllowed).toLocaleDateString()}).`;
      }
      setSlugError(msg);
      toast.error(msg);
      return false;
    } finally {
      setRenamingSlug(false);
    }
  }

  async function handleFileUpload(
    field: "logoLight" | "logoDark" | "favicon",
    file: File,
    onProgress?: (percent: number) => void
  ) {
    setUploadingField(field);
    onProgress?.(20);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("scope", "TENANT");
      formData.append("section", "branding");
      onProgress?.(55);

      const res = await api.upload("/v1/media/upload", formData);
      const uploadedUrl = res?.url || res?.data?.url;
      if (!uploadedUrl) throw new Error("Upload succeeded but returned no URL.");

      if (field === "logoLight") setLogoLight(uploadedUrl);
      else if (field === "logoDark") setLogoDark(uploadedUrl);
      else if (field === "favicon") setFavicon(uploadedUrl);

      onProgress?.(100);
      toast.success("Brand asset uploaded");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload image.");
      throw err;
    } finally {
      setUploadingField(null);
    }
  }

  async function handleCompleteOnboarding() {
    if (!name.trim()) {
      toast.error("Company name is required.");
      setStep(1);
      return;
    }

    // FIX-090: If the admin edited the workspace slug, invoke POST /api/workspace/rename
    // so slug changes are never silently dropped during onboarding submission.
    if (hasSlugChanged) {
      const renamed = await executeWorkspaceRename();
      if (!renamed) {
        setStep(1);
        return;
      }
    }

    setSubmitting(true);
    try {
      const effectiveName = (profileName || name).trim();
      const effectiveAddress = (profileAddress || address).trim();
      const effectivePhone = (profilePhone || phone).trim();

      const res = await api.post("/workspace/onboarding", {
        orgName: effectiveName,
        timezone,
        currency,
        industry,
        companySize,
        phone: effectivePhone,
        address: effectiveAddress,
        country,
        state: stateProvince.trim(),
        postalCode: postalCode.trim(),
        email: email.trim(),
        logoLight,
        logoDark,
        favicon,
        logoUrl: logoLight || logoDark || "",
        branchName: "Headquarters",
        branchPhone: effectivePhone,
        branchAddress: effectiveAddress,
      });

      if (res?.workspaceUrl) setWorkspaceUrl(res.workspaceUrl);
      setCompletedAt(res?.completedAt || new Date().toISOString());
      setIsCompleted(true);

      await Promise.all([
        qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY }),
        qc.invalidateQueries({ queryKey: ["workspace-bootstrap"] }),
        qc.invalidateQueries({ queryKey: ["tenant-branding"] }),
        qc.invalidateQueries({ queryKey: ["workspace-system-settings-public"] }),
      ]);

      toast.success("Workspace onboarding completed!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to complete workspace onboarding.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedIndustryItem = findIndustry(industry);
  const selectedCurrencyItem = findCurrency(currency);
  const selectedTimezoneItem = findTimezone(timezone);
  const selectedCountryItem = findCountry(country);
  const effectiveDisplayHost =
    workspaceUrl
      ? workspaceUrl.replace(/^https?:\/\//i, "")
      : `${slug || profile?.tenant?.slug || "workspace"}.${displayBaseDomain}`;

  // ── 1. Loading State ──────────────────────────────────────────────────────
  if (profileLoading || checking) {
    return (
      <div className="w-full min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Checking workspace onboarding status...
        </p>
      </div>
    );
  }

  // ── 2. Strict Tenant-Admin-Only Guard (Never shown to HR / Employees) ────
  if (!effectiveCanOnboard) {
    const fallbackHome = resolveDefaultRoute(profile?.roles || []);
    return (
      <div className="w-full min-w-0 p-4 sm:p-6">
        <Card className="w-full border-border shadow-xs">
          <CardContent className="py-12 px-6 flex flex-col items-center text-center gap-4 max-w-xl mx-auto">
            <div className="size-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="size-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-foreground">
                Tenant Administrator Access Required
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Workspace onboarding is restricted exclusively to the Organization Owner / Tenant Administrator. HR Administrators and Employees do not need to complete organization setup.
              </p>
            </div>
            <Button asChild className="mt-2 font-semibold gap-2">
              <Link to={fallbackHome}>
                <LayoutDashboard className="size-4" />
                Return to My Dashboard
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── 3. Post-Completion "Onboarding Completed" Success State (100% Width) ─
  if (isCompleted) {
    const completedDateText = completedAt
      ? new Date(completedAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

    return (
      <div className="w-full min-w-0 space-y-6 p-1 sm:p-2" data-testid="tenant-onboarding-completed-view">
        <PageHeader
          title="Workspace Onboarding"
          description="Your organization workspace setup is finalized and live."
          badge={
            <Badge
              variant="outline"
              className="gap-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 font-semibold"
            >
              <CheckCircle2 className="size-3.5" />
              Onboarding Completed
            </Badge>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/tenant/dashboard?tour=1">
                  <Sparkles className="size-4 text-primary" />
                  Replay Guided Tour
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/tenant/settings">
                  <Settings className="size-4" />
                  Workspace Settings
                </Link>
              </Button>
              <Button asChild size="sm" className="font-semibold gap-1.5">
                <Link to="/tenant/dashboard">
                  <LayoutDashboard className="size-4" />
                  Go to Tenant Dashboard
                </Link>
              </Button>
            </div>
          }
        />

        {/* Full-Width Success Confirmation Banner */}
        <Card className="w-full border-emerald-500/30 bg-emerald-500/[0.04] shadow-xs">
          <CardContent className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="flex items-start gap-4 min-w-0">
              <div className="size-14 shrink-0 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <CheckCircle2 className="size-7" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    Your Organization Onboarding is Complete
                  </h2>
                </div>
                <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
                  <strong className="text-foreground">{name || profile?.tenant?.name || "Your workspace"}</strong> is fully provisioned and active. All teams, HR operations, and enabled modules are ready to use. To update company identity, branding, or regional settings in the future, use Workspace Settings.
                </p>
                {completedDateText && (
                  <p className="text-xs text-muted-foreground pt-0.5">
                    Completed on <span className="font-semibold text-foreground">{completedDateText}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button asChild size="lg" className="font-semibold gap-2">
                <Link to="/tenant/dashboard">
                  <LayoutDashboard className="size-4" />
                  Open Tenant Dashboard
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 100% Full-Width Summary Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
          <Card className="border-border shadow-2xs">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="size-3.5 text-primary" />
                Organization Identity
              </CardDescription>
              <CardTitle className="text-base font-bold truncate">
                {profileName || name || profile?.tenant?.name || "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <p>Industry: <span className="font-medium text-foreground">{selectedIndustryItem?.label || industry}</span></p>
              <p>Team Size: <span className="font-medium text-foreground">{COMPANY_SIZES.find((s) => s.value === companySize)?.label || companySize}</span></p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-2xs">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Globe2 className="size-3.5 text-primary" />
                Workspace Subdomain
              </CardDescription>
              <CardTitle className="text-base font-bold font-mono truncate text-primary">
                {effectiveDisplayHost}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <p>Status: <span className="font-semibold text-emerald-600 dark:text-emerald-400">Active & Verified</span></p>
              <p>Slug: <span className="font-mono text-foreground">{slug || profile?.tenant?.slug || "—"}</span></p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-2xs">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="size-3.5 text-primary" />
                Regional & Locale
              </CardDescription>
              <CardTitle className="text-base font-bold truncate">
                {selectedCountryItem?.label || country}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <p>Currency: <span className="font-medium text-foreground">{selectedCurrencyItem?.label || currency}</span></p>
              <p className="truncate">Timezone: <span className="font-medium text-foreground">{selectedTimezoneItem?.label || timezone}</span></p>
            </CardContent>
          </Card>

          <Card className="border-border shadow-2xs">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Mail className="size-3.5 text-primary" />
                Official Contact
              </CardDescription>
              <CardTitle className="text-base font-bold truncate">
                {email || profile?.email || "—"}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <p className="flex items-center gap-1.5">
                <Phone className="size-3 shrink-0" />
                <span className="font-medium text-foreground">{profilePhone || phone || "Not provided"}</span>
              </p>
              <p className="truncate">
                {[profileAddress || address, stateProvince, postalCode].filter(Boolean).join(", ") || "Address configurable in Settings"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Next-Step Management Shortcuts (Full Width) */}
        <Card className="w-full border-border shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">Manage Your Live Workspace</CardTitle>
            <CardDescription className="text-xs">
              Onboarding is already complete. Use the workspace administration hubs below whenever you need to make changes.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              to="/tenant/settings"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card hover:bg-muted/50 p-4 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Settings className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">Workspace Settings</p>
                  <p className="text-xs text-muted-foreground truncate">Company profile, branding & locale</p>
                </div>
              </div>
              <ExternalLink className="size-4 text-muted-foreground shrink-0" />
            </Link>

            <Link
              to="/tenant/users"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card hover:bg-muted/50 p-4 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Users className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">Users & Access</p>
                  <p className="text-xs text-muted-foreground truncate">Invite team members & assign roles</p>
                </div>
              </div>
              <ExternalLink className="size-4 text-muted-foreground shrink-0" />
            </Link>

            <Link
              to="/tenant/roles"
              className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card hover:bg-muted/50 p-4 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Palette className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">Roles & Permissions</p>
                  <p className="text-xs text-muted-foreground truncate">Configure Manager, POS, CRM & HR roles</p>
                </div>
              </div>
              <ExternalLink className="size-4 text-muted-foreground shrink-0" />
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── 4. Active 100% Full-Width 4-Step Tenant Onboarding Wizard ────────────
  return (
    <div className="w-full min-w-0 space-y-6 p-1 sm:p-2" data-testid="tenant-onboarding-wizard">
      <PageHeader
        title="Workspace Setup Wizard"
        description="Complete these 4 steps once to configure your organization identity, regional locale, and branding."
        badge={
          <Badge variant="soft" className="text-xs font-semibold">
            Step {step} of {ONBOARDING_STEPS.length}
          </Badge>
        }
      />

      {/* Full-Width Horizontal Step Bar */}
      <Card className="w-full border-border shadow-2xs">
        <CardContent className="p-4">
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ONBOARDING_STEPS.map((s) => {
              const Icon = s.icon;
              const isDone = step > s.id;
              const isCurrent = step === s.id;
              const canJump = isDone || s.id === step;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => canJump && setStep(s.id)}
                    className={cn(
                      "w-full flex items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                      isCurrent
                        ? "border-primary bg-primary/[0.06]"
                        : isDone
                          ? "border-emerald-500/30 bg-emerald-500/[0.04] cursor-pointer hover:bg-emerald-500/10"
                          : "border-border/70 bg-muted/20 opacity-70 cursor-not-allowed"
                    )}
                  >
                    <span
                      className={cn(
                        "size-9 shrink-0 rounded-lg flex items-center justify-center text-sm font-bold border",
                        isDone
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : isCurrent
                            ? "bg-primary border-primary text-primary-foreground"
                            : "bg-background border-border text-muted-foreground"
                      )}
                    >
                      {isDone ? <Check className="size-4" /> : <Icon className="size-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">
                        {s.id}. {s.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">{s.desc}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      {/* 100% Full-Width 12-Column Responsive Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Main Step Form (8 cols on XL, full width below XL) */}
        <Card className="xl:col-span-8 w-full border-border shadow-xs">
          <CardContent className="p-6 space-y-6">
            {/* STEP 1: Organization Identity */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-foreground">Organization Identity</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Define your company name, dedicated workspace subdomain, industry, and team size.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Company / Organization Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      placeholder="e.g. Acme Global Technologies"
                      value={name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Workspace Subdomain
                    </Label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex flex-1 items-center rounded-md border bg-muted/30 overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary">
                        <Input
                          placeholder="your-workspace"
                          value={slug}
                          onChange={(e) => handleSlugChange(e.target.value)}
                          className="min-h-11 text-base font-mono border-0 bg-transparent focus-visible:ring-0 rounded-none"
                        />
                        <span className="px-3 text-xs text-muted-foreground font-mono border-l bg-muted/60 whitespace-nowrap select-none py-2.5">
                          .{displayBaseDomain}
                        </span>
                      </div>
                      {hasSlugChanged && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={renamingSlug}
                          onClick={() => {
                            const err = validateSlugLocally(normalizedSlug);
                            if (err) {
                              setSlugError(err);
                              return;
                            }
                            setRenameConfirmOpen(true);
                          }}
                          className="min-h-11 shrink-0 font-semibold"
                          data-testid="workspace-rename-trigger-btn"
                        >
                          {renamingSlug ? <Loader2 className="size-4 animate-spin mr-1.5" /> : null}
                          Rename URL
                        </Button>
                      )}
                    </div>
                    {slugError && (
                      <p className="text-xs text-destructive font-medium" role="alert">
                        {slugError}
                      </p>
                    )}
                    {slugRenameSuccess && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="size-3.5 shrink-0" />
                        Renamed to <span className="font-mono">{slugRenameSuccess.newSlug}.{displayBaseDomain}</span>
                        {slugRenameSuccess.redirectUntil
                          ? ` (previous address redirects until ${new Date(slugRenameSuccess.redirectUntil).toLocaleDateString()}).`
                          : " (previous address redirects for 30 days)."}
                      </p>
                    )}
                    {hasSlugChanged && !slugError && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Pending rename from <span className="font-mono">{originalSlug}</span> to{" "}
                        <span className="font-mono">{normalizedSlug}</span>. Click &ldquo;Rename URL&rdquo; or finish setup to apply (allowed once per 30 days).
                      </p>
                    )}

                    {/* FIX-090: Confirmation Modal for POST /api/workspace/rename */}
                    <Dialog open={renameConfirmOpen} onOpenChange={setRenameConfirmOpen}>
                      <DialogContent variant="modal" className="sm:max-w-md p-6">
                        <DialogHeader>
                          <DialogTitle>Confirm Workspace Address Rename</DialogTitle>
                          <DialogDescription>
                            Your workspace URL will change from{" "}
                            <strong className="font-mono">{originalSlug}.{displayBaseDomain}</strong> to{" "}
                            <strong className="font-mono">{normalizedSlug}.{displayBaseDomain}</strong>.
                            The previous address will redirect automatically for 30 days. Workspaces can be renamed once every 30 days.
                          </DialogDescription>
                        </DialogHeader>
                        {slugError && (
                          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                            {slugError}
                          </div>
                        )}
                        <DialogFooter className="pt-2">
                          <Button
                            type="button"
                            variant="outline"
                            disabled={renamingSlug}
                            onClick={() => setRenameConfirmOpen(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            disabled={renamingSlug}
                            onClick={() => {
                              void executeWorkspaceRename();
                            }}
                            data-testid="workspace-rename-confirm-btn"
                          >
                            {renamingSlug ? <Loader2 className="size-4 animate-spin mr-1.5" /> : null}
                            Confirm Rename
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Industry</Label>
                    <SearchableCombobox
                      options={INDUSTRIES}
                      value={industry}
                      onValueChange={setIndustry}
                      placeholder="Select industry..."
                      searchPlaceholder="Search industries..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Company Size</Label>
                    <Select value={companySize} onValueChange={setCompanySize}>
                      <SelectTrigger className="h-10 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPANY_SIZES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Contact Phone <span className="text-muted-foreground font-normal">(optional)</span>
                    </Label>
                    <Input
                      placeholder="+91 98765 00000"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Headquarters Address <span className="text-muted-foreground font-normal">(optional)</span>
                    </Label>
                    <Input
                      placeholder="Building, Street, Commercial Hub"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button
                    onClick={() => {
                      if (!name.trim()) {
                        toast.error("Please enter your organization name.");
                        return;
                      }
                      setStep(2);
                    }}
                    className="font-semibold gap-2"
                  >
                    Continue to Regional & Locale
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 2: Regional & Locale */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-foreground">Regional & Locale Preferences</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure operating country, currency, and timezone for attendance, leave, and payroll.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Operating Country</Label>
                    <SearchableCombobox
                      options={COUNTRIES}
                      value={country}
                      onValueChange={setCountry}
                      placeholder="Select country..."
                      searchPlaceholder="Search countries..."
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Defines statutory compliance & holiday defaults.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Operating Currency</Label>
                    <SearchableCombobox
                      options={CURRENCIES}
                      value={currency}
                      onValueChange={setCurrency}
                      placeholder="Select currency..."
                      searchPlaceholder="Search currencies (INR, USD, EUR)..."
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Used for payroll, invoicing & financial reports.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Base Timezone</Label>
                    <SearchableCombobox
                      options={TIMEZONES}
                      value={timezone}
                      onValueChange={setTimezone}
                      placeholder="Select timezone..."
                      searchPlaceholder="Search timezones..."
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Controls shifts, attendance & scheduled runs.
                    </p>
                  </div>
                </div>

                <div className="flex justify-between pt-4 border-t border-border">
                  <Button variant="outline" onClick={() => setStep(1)} className="gap-2">
                    <ArrowLeft className="size-4" /> Back
                  </Button>
                  <Button onClick={() => setStep(3)} className="font-semibold gap-2">
                    Continue to Company Profile & Brand
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 3: Company Profile & Brand Assets */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-foreground">Company Profile & Brand Assets</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Confirm your legal entity details, registered office address, and workspace logos.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Legal Entity Name</Label>
                    <Input
                      placeholder="Company Legal Name"
                      value={profileName || name}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Official Contact Email</Label>
                    <Input
                      type="email"
                      placeholder="contact@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-xs font-semibold">Registered Office Address</Label>
                    <Input
                      placeholder="Suite / Building / Street Address"
                      value={profileAddress || address}
                      onChange={(e) => setProfileAddress(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">State / Province</Label>
                    <Input
                      placeholder="e.g. Tamil Nadu / Karnataka"
                      value={stateProvince}
                      onChange={(e) => setStateProvince(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">PIN / Postal Code</Label>
                    <Input
                      placeholder="e.g. 600001"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Official Phone Number</Label>
                    <Input
                      placeholder="+91 98765 00000"
                      value={profilePhone || phone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="h-10 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border">
                  {/* Light Logo */}
                  <div className="border rounded-xl p-3 space-y-2.5 bg-card">
                    <div className="flex justify-between items-center gap-2">
                      <Label className="text-xs font-semibold">Light Theme Logo</Label>
                      {logoLight && (
                        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-destructive" onClick={() => setLogoLight("")}>
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="h-16 rounded-lg bg-white border border-dashed flex items-center justify-center p-2">
                      {logoLight ? (
                        <img src={logoLight} alt="Light logo" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <ImageIcon className="size-4" /> Default active
                        </span>
                      )}
                    </div>
                    <AnimatedFileUpload
                      variant="compact"
                      title={logoLight ? "Replace Light Logo" : "Upload Light Logo"}
                      subtitle="PNG, SVG, WebP"
                      hintTitle="Drop light logo"
                      badgeLabel="Light"
                      accept="image/*"
                      multiple={false}
                      disabled={uploadingField === "logoLight"}
                      currentFileName={logoLight ? "Light Logo" : null}
                      currentFileUrl={logoLight || null}
                      onClearCurrent={() => setLogoLight("")}
                      onRemoveFile={() => setLogoLight("")}
                      onUploadFile={(file, onProgress) => handleFileUpload("logoLight", file, onProgress)}
                    />
                  </div>

                  {/* Dark Logo */}
                  <div className="border rounded-xl p-3 space-y-2.5 bg-card">
                    <div className="flex justify-between items-center gap-2">
                      <Label className="text-xs font-semibold">Dark Theme Logo</Label>
                      {logoDark && (
                        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-destructive" onClick={() => setLogoDark("")}>
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="h-16 rounded-lg bg-slate-950 border border-dashed border-slate-800 flex items-center justify-center p-2">
                      {logoDark ? (
                        <img src={logoDark} alt="Dark logo" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <ImageIcon className="size-4" /> Default active
                        </span>
                      )}
                    </div>
                    <AnimatedFileUpload
                      variant="compact"
                      title={logoDark ? "Replace Dark Logo" : "Upload Dark Logo"}
                      subtitle="PNG, SVG, WebP"
                      hintTitle="Drop dark logo"
                      badgeLabel="Dark"
                      accept="image/*"
                      multiple={false}
                      disabled={uploadingField === "logoDark"}
                      currentFileName={logoDark ? "Dark Logo" : null}
                      currentFileUrl={logoDark || null}
                      onClearCurrent={() => setLogoDark("")}
                      onRemoveFile={() => setLogoDark("")}
                      onUploadFile={(file, onProgress) => handleFileUpload("logoDark", file, onProgress)}
                    />
                  </div>

                  {/* Favicon */}
                  <div className="border rounded-xl p-3 space-y-2.5 bg-card">
                    <div className="flex justify-between items-center gap-2">
                      <Label className="text-xs font-semibold">Browser Favicon</Label>
                      {favicon && (
                        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-destructive" onClick={() => setFavicon("")}>
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="h-16 rounded-lg bg-muted/40 border border-dashed flex items-center justify-center p-2">
                      {favicon ? (
                        <img src={favicon} alt="Favicon" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Sparkles className="size-4" /> 32×32 icon
                        </span>
                      )}
                    </div>
                    <AnimatedFileUpload
                      variant="compact"
                      title={favicon ? "Replace Favicon" : "Upload Favicon"}
                      subtitle="PNG, ICO, SVG"
                      hintTitle="Drop favicon"
                      badgeLabel="Favicon"
                      accept="image/*"
                      multiple={false}
                      disabled={uploadingField === "favicon"}
                      currentFileName={favicon ? "Favicon" : null}
                      currentFileUrl={favicon || null}
                      onClearCurrent={() => setFavicon("")}
                      onRemoveFile={() => setFavicon("")}
                      onUploadFile={(file, onProgress) => handleFileUpload("favicon", file, onProgress)}
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-4 border-t border-border">
                  <Button variant="outline" onClick={() => setStep(2)} className="gap-2">
                    <ArrowLeft className="size-4" /> Back
                  </Button>
                  <Button onClick={() => setStep(4)} className="font-semibold gap-2">
                    Review & Launch
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 4: Review & Launch */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <div className="size-11 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="size-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Review & Launch Your Workspace</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Verify your configuration below and click Complete Setup to activate your organization workspace.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-muted/30 border border-border p-4 space-y-2 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[11px] text-muted-foreground border-b pb-1.5">
                      Organization & Subdomain
                    </p>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Company Name</span>
                      <span className="font-semibold text-right">{profileName || name || "—"}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Workspace URL</span>
                      <span className="font-mono font-semibold text-primary text-right">{effectiveDisplayHost}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Industry</span>
                      <span className="font-semibold text-right">{selectedIndustryItem?.label || industry}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Company Size</span>
                      <span className="font-semibold text-right">{COMPANY_SIZES.find((s) => s.value === companySize)?.label || companySize}</span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-muted/30 border border-border p-4 space-y-2 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[11px] text-muted-foreground border-b pb-1.5">
                      Locale & Contact
                    </p>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Country</span>
                      <span className="font-semibold text-right">{selectedCountryItem?.label || country}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Currency</span>
                      <span className="font-semibold text-right">{selectedCurrencyItem?.label || currency}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Timezone</span>
                      <span className="font-semibold text-right truncate max-w-[180px]">{selectedTimezoneItem?.label || timezone}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Official Email</span>
                      <span className="font-semibold text-right truncate max-w-[180px]">{email || profile?.email || "—"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between pt-4 border-t border-border">
                  <Button variant="outline" onClick={() => setStep(3)} disabled={submitting} className="gap-2">
                    <ArrowLeft className="size-4" /> Back
                  </Button>
                  <Button
                    onClick={handleCompleteOnboarding}
                    disabled={submitting}
                    data-testid="complete-onboarding-btn"
                    className="font-semibold gap-2 min-w-[190px]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Activating Workspace...
                      </>
                    ) : (
                      <>
                        <Rocket className="size-4" />
                        Complete Onboarding
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live Workspace Preview Side Card (4 cols on XL — fills 100% width with zero wasted whitespace) */}
        <Card className="xl:col-span-4 w-full border-border shadow-2xs sticky top-20">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Building2 className="size-4 text-primary" />
              Live Workspace Preview
            </CardTitle>
            <CardDescription className="text-xs">
              Updates in real time as you complete your setup.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-4 text-xs">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 flex items-center gap-3">
              <div className="size-11 rounded-lg bg-white border flex items-center justify-center p-1.5 shrink-0">
                <img
                  src={logoLight || branding?.logoUrl || "/logo.webp"}
                  alt="Workspace Logo"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm text-foreground truncate">
                  {profileName || name || "Your Organization"}
                </p>
                <p className="font-mono text-[11px] text-primary truncate">{effectiveDisplayHost}</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Role Scope</span>
                <Badge variant="outline" className="text-[10px] font-semibold">Tenant Admin Only</Badge>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Country</span>
                <span className="font-semibold text-foreground">{selectedCountryItem?.label || country}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Currency</span>
                <span className="font-semibold text-foreground">{selectedCurrencyItem?.label || currency}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Timezone</span>
                <span className="font-semibold text-foreground truncate max-w-[170px]">
                  {selectedTimezoneItem?.label || timezone}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-muted/40 border border-border/60 p-3 text-[11px] text-muted-foreground leading-relaxed">
              Once completed, your workspace launches immediately and revisiting this page will show your completed onboarding summary.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
