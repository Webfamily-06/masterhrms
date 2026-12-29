"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { api } from "@/lib/api";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { LivePreviewCard } from "@/components/onboarding/LivePreviewCard";
import {
  CompanyLogoUploadMatrix,
  type CompanyLogoSet,
} from "@/components/onboarding/CompanyLogoUploadMatrix";
import {
  COUNTRIES,
  CURRENCIES,
  INDUSTRIES,
  TIMEZONES,
} from "@/lib/reference-data";
import {
  DATE_FORMAT_OPTIONS,
  LANGUAGE_OPTIONS,
  TIME_FORMAT_OPTIONS,
  formatDateWithPattern,
  formatTimeWithPattern,
  normalizeDateFormat,
  normalizeTimeFormat,
  resolveIanaTimezone,
} from "@/src/lib/constants/system-locale";
import { formatAmountWithConfig } from "@/src/context/workspace-settings-context";
import { SearchableCombobox } from "@/components/ui/searchable-combobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePickerInput } from "@/components/ui/date-picker-input";
import { Label } from "@/components/ui/label";
import { useFormDraft } from "@/hooks/use-form-draft";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
} from "lucide-react";

const COMPANY_TYPES = [
  { value: "pvt_ltd", label: "Private Limited (Pvt Ltd)" },
  { value: "public_ltd", label: "Public Limited" },
  { value: "llp", label: "LLP" },
  { value: "partnership", label: "Partnership" },
  { value: "proprietorship", label: "Sole Proprietorship" },
  { value: "llc", label: "LLC / Corp" },
  { value: "non_profit", label: "Non-Profit" },
];

const WORKING_DAY_ITEMS = [
  { key: "monday", short: "Mon", label: "Monday" },
  { key: "tuesday", short: "Tue", label: "Tuesday" },
  { key: "wednesday", short: "Wed", label: "Wednesday" },
  { key: "thursday", short: "Thu", label: "Thursday" },
  { key: "friday", short: "Fri", label: "Friday" },
  { key: "saturday", short: "Sat", label: "Saturday" },
  { key: "sunday", short: "Sun", label: "Sunday" },
] as const;

const DEFAULT_WORKING_DAYS: Record<string, boolean> = {
  monday: true,
  tuesday: true,
  wednesday: true,
  thursday: true,
  friday: true,
  saturday: false,
  sunday: false,
};

const FINANCIAL_YEAR_START_MONTHS = [
  { value: 4, label: "April – March (India / UK Standard)" },
  { value: 1, label: "January – December (Calendar Year)" },
  { value: 7, label: "July – June (Australia Standard)" },
  { value: 10, label: "October – September" },
  { value: 2, label: "February – January" },
  { value: 3, label: "March – February" },
  { value: 5, label: "May – April" },
  { value: 6, label: "June – May" },
  { value: 8, label: "August – July" },
  { value: 9, label: "September – August" },
  { value: 11, label: "November – October" },
  { value: 12, label: "December – November" },
] as const;

interface CompanyProfileDraftState {
  companyName: string;
  legalName: string;
  website: string;
  industry: string;
  companyType: string;
  currency: string;
  symbolPosition: "prefix" | "suffix";
  timezone: string;
  defaultLanguage: string;
  dateFormat: string;
  timeFormat: "12h" | "24h";
  workingDays: Record<string, boolean>;
  titleText: string;
  emailFromName: string;
  footerText: string;
  phone: string;
  email: string;
  alternatePhone: string;
  addressLine1: string;
  addressLine2: string;
  country: string;
  stateProvince: string;
  city: string;
  pincode: string;
  gstin: string;
  pan: string;
  cin: string;
  incorporationDate: string;
  financialYearStartMonth: number;
}

const INITIAL_COMPANY_DRAFT: CompanyProfileDraftState = {
  companyName: "",
  legalName: "",
  website: "",
  industry: "information_technology_it",
  companyType: "pvt_ltd",
  currency: "INR",
  symbolPosition: "prefix",
  timezone: "Asia/Kolkata",
  defaultLanguage: "en",
  dateFormat: "DD/MM/YYYY",
  timeFormat: "12h",
  workingDays: DEFAULT_WORKING_DAYS,
  titleText: "",
  emailFromName: "",
  footerText: "",
  phone: "",
  email: "",
  alternatePhone: "",
  addressLine1: "",
  addressLine2: "",
  country: "India",
  stateProvince: "",
  city: "",
  pincode: "",
  gstin: "",
  pan: "",
  cin: "",
  incorporationDate: "",
  financialYearStartMonth: 4,
};

export default function CompanyProfileOnboardingPage() {
  const router = useRouter();
  const prefersReduced = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [fallbackAvatarUrl, setFallbackAvatarUrl] = useState("");
  const [sampleDate] = useState<Date>(() => new Date());

  // 1. Company Logos (Light & Dark × Horizontal & Vertical + Auto-Crop)
  const [logos, setLogos] = useState<CompanyLogoSet>({
    logoHorizontalLight: "",
    logoHorizontalDark: "",
    logoVerticalLight: "",
    logoVerticalDark: "",
  });

  // Touched flags for auto-derived fields
  const [legalNameTouched, setLegalNameTouched] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [emailFromTouched, setEmailFromTouched] = useState(false);
  const [footerTouched, setFooterTouched] = useState(false);

  // FIX-081: Tenant-isolated onboarding form draft autosave (restores after refresh/navigation)
  const draftScope = tenantId && adminEmail ? `${tenantId}:${adminEmail.toLowerCase()}` : "";
  const {
    state: form,
    setState: setForm,
    hydrateBase,
    hasRestoredDraft,
    lastSavedAt,
    clearDraft,
  } = useFormDraft<CompanyProfileDraftState>("onboarding:company-profile", INITIAL_COMPANY_DRAFT, {
    tenantScope: draftScope,
    enabled: Boolean(draftScope),
  });

  const {
    companyName,
    legalName,
    website,
    industry,
    companyType,
    currency,
    symbolPosition,
    timezone,
    defaultLanguage,
    dateFormat,
    timeFormat,
    workingDays,
    titleText,
    emailFromName,
    footerText,
    phone,
    email,
    alternatePhone,
    addressLine1,
    addressLine2,
    country,
    stateProvince,
    city,
    pincode,
    gstin,
    pan,
    cin,
    incorporationDate,
    financialYearStartMonth,
  } = form;

  const updateField = <K extends keyof CompanyProfileDraftState>(key: K, value: CompanyProfileDraftState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const setCompanyName = (v: string) => updateField("companyName", v);
  const setLegalName = (v: string) => updateField("legalName", v);
  const setWebsite = (v: string) => updateField("website", v);
  const setIndustry = (v: string) => updateField("industry", v);
  const setCompanyType = (v: string) => updateField("companyType", v);
  const setCurrency = (v: string) => updateField("currency", v);
  const setSymbolPosition = (v: "prefix" | "suffix") => updateField("symbolPosition", v);
  const setTimezone = (v: string) => updateField("timezone", v);
  const setDefaultLanguage = (v: string) => updateField("defaultLanguage", v);
  const setDateFormat = (v: string) => updateField("dateFormat", v);
  const setTimeFormat = (v: "12h" | "24h") => updateField("timeFormat", v);
  const setWorkingDays = (updater: (prev: Record<string, boolean>) => Record<string, boolean>) =>
    setForm((prev) => ({ ...prev, workingDays: updater(prev.workingDays) }));
  const setTitleText = (v: string) => updateField("titleText", v);
  const setEmailFromName = (v: string) => updateField("emailFromName", v);
  const setFooterText = (v: string) => updateField("footerText", v);
  const setPhone = (v: string) => updateField("phone", v);
  const setEmail = (v: string) => updateField("email", v);
  const setAddressLine1 = (v: string) => updateField("addressLine1", v);
  const setAddressLine2 = (v: string) => updateField("addressLine2", v);
  const setCountry = (v: string) => updateField("country", v);
  const setStateProvince = (v: string) => updateField("stateProvince", v);
  const setCity = (v: string) => updateField("city", v);
  const setPincode = (v: string) => updateField("pincode", v);
  const setGstin = (v: string) => updateField("gstin", v);
  const setPan = (v: string) => updateField("pan", v);
  const setCin = (v: string) => updateField("cin", v);
  const setIncorporationDate = (v: string) => updateField("incorporationDate", v);
  const setFinancialYearStartMonth = (v: number) => updateField("financialYearStartMonth", v);

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          router.replace("/me/dashboard");
          return;
        }
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (res?.status === "PASSWORD_CONFIGURED") {
          toast.info("Please complete your Personal Profile first.");
          router.replace("/onboarding/personal-profile");
          return;
        }
        if (res?.status === "INITIALIZED") {
          router.replace("/onboarding/welcome");
          return;
        }

        const loadedTenantId = String(res?.tenant?.id || res?.tenantId || "");
        const loadedAdminEmail = String(res?.personalProfile?.workEmail || "");
        setTenantId(loadedTenantId);
        setAdminEmail(loadedAdminEmail);
        setFallbackAvatarUrl(res?.personalProfile?.avatarUrl || "");
        const cp = res?.companyProfile || {};
        const initialName = cp.companyName || res?.tenant?.name || "";
        const yearNow = new Date().getFullYear();

        setLogos({
          logoHorizontalLight: cp.logoHorizontalLight || cp.logoLight || cp.logoUrl || res?.tenant?.logoUrl || "",
          logoHorizontalDark: cp.logoHorizontalDark || cp.logoDark || "",
          logoVerticalLight: cp.logoVerticalLight || "",
          logoVerticalDark: cp.logoVerticalDark || "",
        });

        const scope = loadedTenantId && loadedAdminEmail ? `${loadedTenantId}:${loadedAdminEmail.toLowerCase()}` : undefined;
        hydrateBase(
          {
            companyName: initialName,
            legalName: cp.legalName || initialName,
            website: cp.website || "",
            industry: cp.industry || "information_technology_it",
            companyType: cp.companyType || "pvt_ltd",
            currency: cp.currency || "INR",
            symbolPosition: cp.symbolPosition === "suffix" ? "suffix" : "prefix",
            timezone: resolveIanaTimezone(cp.timezone || "Asia/Kolkata"),
            defaultLanguage: cp.defaultLanguage || "en",
            dateFormat: normalizeDateFormat(cp.dateFormat || "DD/MM/YYYY"),
            timeFormat: normalizeTimeFormat(cp.timeFormat || "12h"),
            workingDays:
              cp.workingDays && typeof cp.workingDays === "object"
                ? { ...DEFAULT_WORKING_DAYS, ...cp.workingDays }
                : DEFAULT_WORKING_DAYS,
            titleText: cp.titleText || initialName,
            emailFromName: cp.emailFromName || (initialName ? `${initialName} HR` : ""),
            footerText:
              cp.footerText || (initialName ? `© ${yearNow} ${initialName}. All rights reserved.` : ""),
            phone: cp.phone || "",
            email: cp.email || loadedAdminEmail || "",
            alternatePhone: cp.alternatePhone || "",
            addressLine1: cp.addressLine1 || "",
            addressLine2: cp.addressLine2 || "",
            country: cp.country || "India",
            stateProvince: cp.state || "",
            city: cp.city || "",
            pincode: cp.pincode || "",
            gstin: cp.gstin || "",
            pan: cp.pan || "",
            cin: cp.cin || "",
            incorporationDate: cp.incorporationDate || "",
            financialYearStartMonth:
              typeof cp.financialYearStartMonth === "number" &&
              cp.financialYearStartMonth >= 1 &&
              cp.financialYearStartMonth <= 12
                ? cp.financialYearStartMonth
                : 4,
          },
          scope
        );
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        toast.error(err?.message || "Failed to load company profile setup.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function handleCompanyNameChange(val: string) {
    setCompanyName(val);
    const trimmed = val.trim();
    const yearNow = new Date().getFullYear();
    if (!legalNameTouched) setLegalName(val);
    if (!titleTouched) setTitleText(val);
    if (!emailFromTouched) setEmailFromName(trimmed ? `${trimmed} HR` : "");
    if (!footerTouched) {
      setFooterText(trimmed ? `© ${yearNow} ${trimmed}. All rights reserved.` : "");
    }
    setErrors((p) => ({ ...p, companyName: "" }));
  }

  function toggleWorkingDay(dayKey: string) {
    setWorkingDays((prev) => {
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (prev[dayKey] && activeCount <= 1) {
        toast.info("Keep at least one official working day enabled.");
        return prev;
      }
      return { ...prev, [dayKey]: !prev[dayKey] };
    });
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (companyName.trim().length < 2) next.companyName = "Official company name is required.";
    if (!industry.trim()) next.industry = "Please select an industry category.";
    if (legalName.trim().length < 2) next.legalName = "Legal entity name is required.";
    if (titleText.trim().length < 2) next.titleText = "Workspace title text is required.";
    if (emailFromName.trim().length < 2) next.emailFromName = "Email 'From' name is required.";
    if (footerText.trim().length < 3) next.footerText = "Workspace footer text is required.";
    if (Object.values(workingDays).filter(Boolean).length === 0) {
      next.workingDays = "Select at least one working day.";
    }
    if (phone.trim().replace(/\D/g, "").length < 7) next.phone = "Valid company phone number is required.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Valid official company email is required.";
    }
    if (addressLine1.trim().length < 3) next.addressLine1 = "Address Line 1 is required.";
    if (country.trim().length < 2) next.country = "Country is required.";
    if (stateProvince.trim().length < 2) next.state = "State / Province is required.";
    if (city.trim().length < 2) next.city = "City is required.";
    if (pincode.trim().length < 3) next.pincode = "Pincode / ZIP Code is required.";
    if (incorporationDate.trim()) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(incorporationDate.trim());
      if (!m) {
        next.incorporationDate = "Incorporation date must be in YYYY-MM-DD format.";
      } else {
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        const dt = new Date(Date.UTC(y, mo - 1, d));
        const now = new Date();
        const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        if (
          y < 1800 ||
          dt.getUTCFullYear() !== y ||
          dt.getUTCMonth() !== mo - 1 ||
          dt.getUTCDate() !== d
        ) {
          next.incorporationDate = "Incorporation date is not a valid calendar date.";
        } else if (dt.getTime() > todayUtc.getTime()) {
          next.incorporationDate = "Incorporation date cannot be in the future.";
        }
      }
    }
    if (!Number.isInteger(financialYearStartMonth) || financialYearStartMonth < 1 || financialYearStartMonth > 12) {
      next.financialYearStartMonth = "Select a valid financial year start month (January–December).";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error(Object.values(next)[0]);
      return false;
    }
    return true;
  }

  const selectedCurrencyMeta = CURRENCIES.find((c) => c.code === currency) || {
    code: currency,
    symbol: currency === "INR" ? "₹" : "$",
    name: currency,
  };

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const primaryLogo =
        logos.logoHorizontalLight ||
        logos.logoHorizontalDark ||
        logos.logoVerticalLight ||
        logos.logoVerticalDark ||
        "";

      const res = await api.put("/onboarding/company-profile", {
        companyName: companyName.trim(),
        legalName: legalName.trim() || companyName.trim(),
        logoUrl: primaryLogo,
        logoLight: logos.logoHorizontalLight || primaryLogo,
        logoDark: logos.logoHorizontalDark || primaryLogo,
        logoHorizontalLight: logos.logoHorizontalLight,
        logoHorizontalDark: logos.logoHorizontalDark,
        logoVerticalLight: logos.logoVerticalLight,
        logoVerticalDark: logos.logoVerticalDark,
        favicon: logos.logoVerticalLight || primaryLogo,
        website: website.trim(),
        industry,
        companyType,
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        email: email.trim(),
        emailFromName: emailFromName.trim(),
        titleText: titleText.trim(),
        footerText: footerText.trim(),
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        country: country.trim(),
        state: stateProvince.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        gstin: gstin.trim().toUpperCase(),
        pan: pan.trim().toUpperCase(),
        cin: cin.trim().toUpperCase(),
        incorporationDate: incorporationDate.trim() || null,
        financialYearStartMonth,
        currency,
        currencySymbol: selectedCurrencyMeta.symbol,
        currencyName: selectedCurrencyMeta.name,
        symbolPosition,
        timezone,
        dateFormat,
        timeFormat,
        defaultLanguage,
        workingDays,
      });
      clearDraft();
      router.push(res?.nextRoute || "/onboarding/initializing");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save company profile.");
    } finally {
      setSaving(false);
    }
  }

  const locationSummary = [city, stateProvince, country].filter(Boolean).join(", ");
  const industryLabel = INDUSTRIES.find((i) => i.value === industry)?.label || "Enterprise";
  const selectedLangLabel = LANGUAGE_OPTIONS.find((l) => l.code === defaultLanguage)?.label || "English";
  const effectiveLightLogo =
    logos.logoHorizontalLight || logos.logoVerticalLight || fallbackAvatarUrl || undefined;
  const effectiveDarkLogo =
    logos.logoHorizontalDark || logos.logoVerticalDark || effectiveLightLogo;
  const uploadedLogoCount = Object.values(logos).filter(Boolean).length;

  const activeDayShorts = WORKING_DAY_ITEMS.filter((d) => workingDays[d.key]).map((d) => d.short);
  const workingDaysSummary =
    activeDayShorts.length === 5 &&
    workingDays.monday &&
    workingDays.tuesday &&
    workingDays.wednesday &&
    workingDays.thursday &&
    workingDays.friday
      ? "Mon–Fri (5d)"
      : activeDayShorts.length === 6 && !workingDays.sunday
        ? "Mon–Sat (6d)"
        : `${activeDayShorts.length} working days`;

  const liveFormattedDate = formatDateWithPattern(sampleDate, dateFormat, timezone);
  const liveFormattedTime = formatTimeWithPattern(sampleDate, timeFormat, timezone);
  const liveFormattedAmount = formatAmountWithConfig(125000, {
    defaultCurrency: selectedCurrencyMeta.code,
    symbol: selectedCurrencyMeta.symbol,
    currencyName: selectedCurrencyMeta.name,
    decimalPlaces: 2,
    symbolPosition,
    decimalSeparator: ".",
    thousandsSeparator: ",",
    showDecimals: true,
    addSpace: false,
  });

  const footerBar = !loading ? (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <Info className="size-3.5 shrink-0" />
        <span>All branding, regional, and workspace settings sync directly to Workspace Settings.</span>
      </div>
      <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/onboarding/personal-profile")}
          className="min-h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 px-4 text-sm font-medium gap-1"
          data-testid="company-profile-back-btn"
        >
          <ChevronLeft className="size-4" />
          Back
        </Button>
        <Button
          type="button"
          onClick={() => handleSubmit()}
          disabled={saving}
          className="min-h-10 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 px-5 text-sm font-semibold gap-1.5 shadow-2xs"
          data-testid="company-profile-continue-btn"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Save &amp; Continue
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <OnboardingShell
      activeStep="company"
      tenantName={companyName}
      tenantLogoUrl={effectiveLightLogo}
      adminEmail={adminEmail}
      stepCaption="Company Profile"
      footer={footerBar}
    >
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-zinc-900 dark:text-white" />
          <p className="text-sm text-zinc-500">Loading company profile…</p>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
          data-testid="onboarding-company-profile-page"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Set Up Your Company Profile
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Displayed across payslips, offer letters, and employee portals. Update anytime in Settings.
              </p>
              {(hasRestoredDraft || lastSavedAt) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>
                    {hasRestoredDraft
                      ? "Restored your unsaved company profile draft."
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

            {/* 1. LIGHT & DARK MODE · HORIZONTAL & VERTICAL LOGOS + AUTO-CROP */}
            <CompanyLogoUploadMatrix logos={logos} onChange={setLogos} />

            {/* 2. COMPANY CORE IDENTITY */}
            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-company-name" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Official company name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-company-name"
                    value={companyName}
                    onChange={(e) => handleCompanyNameChange(e.target.value)}
                    placeholder="e.g. Nova Horizon Technologies"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.companyName && <p className="text-xs text-destructive">{errors.companyName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-website" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Company website <span className="font-normal text-zinc-400">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-website"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://company.com"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Industry / category <span className="text-red-500">*</span>
                  </Label>
                  <SearchableCombobox
                    options={INDUSTRIES.map((i) => ({ value: i.value, label: i.label }))}
                    value={industry}
                    onValueChange={setIndustry}
                    placeholder="Select industry"
                    searchPlaceholder="Search industries…"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Company type
                  </Label>
                  <Select value={companyType} onValueChange={setCompanyType}>
                    <SelectTrigger className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COMPANY_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* 3. REGIONAL, CURRENCY, DATE & TIME FORMAT (from /tenant/settings System & Currency) */}
            <div
              className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-4"
              data-testid="company-regional-locale-section"
            >
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Currency, date &amp; time format <span className="text-red-500">*</span>
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Applied across payroll, attendance logs, invoices, and calendar schedules.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Default currency <span className="text-red-500">*</span>
                  </Label>
                  <SearchableCombobox
                    options={CURRENCIES.map((c) => ({
                      value: c.code,
                      label: `${c.code} (${c.symbol}) — ${c.name}`,
                    }))}
                    value={currency}
                    onValueChange={setCurrency}
                    placeholder="Select currency"
                    searchPlaceholder="Search currencies…"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Workspace timezone <span className="text-red-500">*</span>
                  </Label>
                  <SearchableCombobox
                    options={TIMEZONES.map((tz) => ({ value: tz.value, label: tz.label }))}
                    value={timezone}
                    onValueChange={setTimezone}
                    placeholder="Select timezone"
                    searchPlaceholder="Search timezones…"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Default language <span className="text-red-500">*</span>
                  </Label>
                  <Select value={defaultLanguage} onValueChange={setDefaultLanguage}>
                    <SelectTrigger className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {LANGUAGE_OPTIONS.map((lang) => (
                        <SelectItem key={lang.code} value={lang.code}>
                          {lang.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Currency symbol placement
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSymbolPosition("prefix")}
                      className={cn(
                        "h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
                        symbolPosition === "prefix"
                          ? "border-zinc-900 dark:border-white bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50"
                      )}
                      data-testid="currency-pos-prefix"
                    >
                      {selectedCurrencyMeta.symbol}1,000
                    </button>
                    <button
                      type="button"
                      onClick={() => setSymbolPosition("suffix")}
                      className={cn(
                        "h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
                        symbolPosition === "suffix"
                          ? "border-zinc-900 dark:border-white bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50"
                      )}
                      data-testid="currency-pos-suffix"
                    >
                      1,000{selectedCurrencyMeta.symbol}
                    </button>
                  </div>
                </div>
              </div>

              {/* Date Format Pills (Reference 1 pill-row styling) */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Date format <span className="text-red-500">*</span>
                </Label>
                <div className="flex flex-wrap gap-2" data-testid="date-format-pills">
                  {DATE_FORMAT_OPTIONS.map((df) => {
                    const active = dateFormat === df.value;
                    return (
                      <motion.button
                        key={df.value}
                        type="button"
                        whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                        onClick={() => setDateFormat(df.value)}
                        className={cn(
                          "rounded-full border px-3.5 py-1.5 text-xs transition-all cursor-pointer inline-flex items-center gap-1.5",
                          active
                            ? "border-zinc-900/20 dark:border-white/25 bg-zinc-200/85 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold"
                            : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900 font-medium"
                        )}
                        data-testid={`date-format-${df.value}`}
                      >
                        <span>{df.label}</span>
                        <span className="text-[11px] opacity-65">{df.example}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Time Format Radio Cards */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Time format <span className="text-red-500">*</span>
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="time-format-radios">
                  {TIME_FORMAT_OPTIONS.map((tf) => {
                    const selected = timeFormat === tf.value;
                    return (
                      <button
                        key={tf.value}
                        type="button"
                        onClick={() => setTimeFormat(tf.value as "12h" | "24h")}
                        className={cn(
                          "rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer flex items-center gap-2.5",
                          selected
                            ? "border-zinc-900 dark:border-white bg-zinc-50/75 dark:bg-zinc-900 ring-1 ring-zinc-900/10 dark:ring-white/15"
                            : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:border-zinc-300 dark:hover:border-zinc-700"
                        )}
                        data-testid={`time-format-${tf.value}`}
                      >
                        <span
                          className={cn(
                            "size-4 rounded-full border flex items-center justify-center shrink-0 transition-colors",
                            selected
                              ? "border-[4.5px] border-zinc-900 dark:border-white bg-white dark:bg-zinc-950"
                              : "border-zinc-300 dark:border-zinc-600"
                          )}
                        />
                        <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                          {tf.label}
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {tf.example}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Locale Preview Strip */}
              <div
                className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-900/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                data-testid="live-locale-preview-strip"
              >
                <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 font-medium">
                  <CalendarClock className="size-3.5 shrink-0" />
                  Live workspace preview
                </span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {liveFormattedDate} · {liveFormattedTime} · {liveFormattedAmount}
                </span>
              </div>
            </div>

            {/* 4. MANDATORY WORKSPACE SETTINGS (Working Days, Legal Entity, Brand Title, Email From & Footer) */}
            <div
              className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-4"
              data-testid="company-mandatory-settings-section"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Official working days <span className="text-red-500">*</span>
                  </Label>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {workingDaysSummary}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5" data-testid="working-days-selector">
                  {WORKING_DAY_ITEMS.map((day) => {
                    const active = Boolean(workingDays[day.key]);
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => toggleWorkingDay(day.key)}
                        aria-pressed={active}
                        className={cn(
                          "h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer",
                          active
                            ? "border-zinc-900 dark:border-white bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                            : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300"
                        )}
                        data-testid={`working-day-${day.key}`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                {errors.workingDays && <p className="text-xs text-destructive">{errors.workingDays}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-legal-name" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Legal entity name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-legal-name"
                    value={legalName}
                    onChange={(e) => {
                      setLegalNameTouched(true);
                      setLegalName(e.target.value);
                      setErrors((p) => ({ ...p, legalName: "" }));
                    }}
                    placeholder="e.g. Nova Horizon Technologies Pvt Ltd"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.legalName && <p className="text-xs text-destructive">{errors.legalName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-title-text" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Workspace title text <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-title-text"
                    value={titleText}
                    onChange={(e) => {
                      setTitleTouched(true);
                      setTitleText(e.target.value);
                      setErrors((p) => ({ ...p, titleText: "" }));
                    }}
                    placeholder="Shown in browser tab & document headers"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.titleText && <p className="text-xs text-destructive">{errors.titleText}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-email-from-name" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    System email &ldquo;From&rdquo; name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-email-from-name"
                    value={emailFromName}
                    onChange={(e) => {
                      setEmailFromTouched(true);
                      setEmailFromName(e.target.value);
                      setErrors((p) => ({ ...p, emailFromName: "" }));
                    }}
                    placeholder="e.g. Nova Horizon HR Team"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.emailFromName && <p className="text-xs text-destructive">{errors.emailFromName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-footer-text" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Workspace &amp; payslip footer <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-footer-text"
                    value={footerText}
                    onChange={(e) => {
                      setFooterTouched(true);
                      setFooterText(e.target.value);
                      setErrors((p) => ({ ...p, footerText: "" }));
                    }}
                    placeholder="© 2026 Company Name. All rights reserved."
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.footerText && <p className="text-xs text-destructive">{errors.footerText}</p>}
                </div>
              </div>
            </div>

            {/* 5. COMPANY CONTACT */}
            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="cp-phone" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Company phone <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="cp-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setErrors((p) => ({ ...p, phone: "" }));
                  }}
                  placeholder="+91 44 2345 6789"
                  className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  required
                />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp-email" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Official company email <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="cp-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrors((p) => ({ ...p, email: "" }));
                  }}
                  placeholder="hello@company.com"
                  className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  required
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
              </div>
            </div>

            {/* 6. REGISTERED BUSINESS ADDRESS */}
            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-4">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Registered business address
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cp-addr1" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Address line 1 <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-addr1"
                    value={addressLine1}
                    onChange={(e) => {
                      setAddressLine1(e.target.value);
                      setErrors((p) => ({ ...p, addressLine1: "" }));
                    }}
                    placeholder="Building, street name, business park"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.addressLine1 && <p className="text-xs text-destructive">{errors.addressLine1}</p>}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cp-addr2" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Address line 2 <span className="font-normal text-zinc-400">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-addr2"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder="Floor, suite, landmark"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Country <span className="text-red-500">*</span>
                  </Label>
                  <SearchableCombobox
                    options={COUNTRIES.map((c) => ({ value: c.name, label: c.name, sublabel: c.code }))}
                    value={country}
                    onValueChange={setCountry}
                    placeholder="Select country"
                    searchPlaceholder="Search countries…"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-state" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    State / province <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-state"
                    value={stateProvince}
                    onChange={(e) => {
                      setStateProvince(e.target.value);
                      setErrors((p) => ({ ...p, state: "" }));
                    }}
                    placeholder="e.g. Tamil Nadu"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.state && <p className="text-xs text-destructive">{errors.state}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-city" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    City <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-city"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      setErrors((p) => ({ ...p, city: "" }));
                    }}
                    placeholder="e.g. Chennai"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.city && <p className="text-xs text-destructive">{errors.city}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-pincode" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Pincode / ZIP <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="cp-pincode"
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value);
                      setErrors((p) => ({ ...p, pincode: "" }));
                    }}
                    placeholder="600113"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-sm"
                    required
                  />
                  {errors.pincode && <p className="text-xs text-destructive">{errors.pincode}</p>}
                </div>
              </div>
            </div>

            {/* 7. STATUTORY & TAX IDS (Optional) */}
            <div className="pt-5 border-t border-dashed border-zinc-200/90 dark:border-zinc-800 space-y-3">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Tax &amp; statutory IDs <span className="font-normal text-zinc-400">(Optional — can be added later)</span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-gstin" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    GSTIN / VAT ID
                  </Label>
                  <Input
                    id="cp-gstin"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="33AABCU9603R1ZM"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cp-pan" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    PAN / Tax ID
                  </Label>
                  <Input
                    id="cp-pan"
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                    placeholder="AABCU9603R"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 font-mono text-xs uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cp-cin" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    CIN / Reg. No
                  </Label>
                  <Input
                    id="cp-cin"
                    value={cin}
                    onChange={(e) => setCin(e.target.value.toUpperCase())}
                    placeholder="U72900TN2026PTC"
                    className="h-10 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 font-mono text-xs uppercase"
                  />
                </div>
              </div>

              {/* FIX-081: Incorporation Date & Financial Year Start-Month */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-incorporation-date" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Incorporation Date <span className="font-normal text-zinc-400">(Optional)</span>
                  </Label>
                  <DatePickerInput
                    id="cp-incorporation-date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={incorporationDate}
                    onChange={(e) => {
                      setIncorporationDate(e.target.value);
                      setErrors((p) => ({ ...p, incorporationDate: "" }));
                    }}
                    className="min-h-11 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-base"
                  />
                  {errors.incorporationDate && (
                    <p className="text-xs text-destructive">{errors.incorporationDate}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-fy-start-month" className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Financial Year Start Month
                  </Label>
                  <Select
                    value={String(financialYearStartMonth)}
                    onValueChange={(val) => {
                      setFinancialYearStartMonth(Number(val));
                      setErrors((p) => ({ ...p, financialYearStartMonth: "" }));
                    }}
                  >
                    <SelectTrigger
                      id="cp-fy-start-month"
                      className="min-h-11 rounded-xl border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-base"
                    >
                      <SelectValue placeholder="Select FY start month" />
                    </SelectTrigger>
                    <SelectContent>
                      {FINANCIAL_YEAR_START_MONTHS.map((m) => (
                        <SelectItem key={m.value} value={String(m.value)}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.financialYearStartMonth && (
                    <p className="text-xs text-destructive">{errors.financialYearStartMonth}</p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>

          {/* STICKY RIGHT LIVE PREVIEW CARD WITH LIGHT/DARK LOGO SWITCHER */}
          <div className="lg:col-span-5 lg:sticky lg:top-8">
            <LivePreviewCard
              mode="company"
              allowThemePreviewToggle
              title={companyName.trim() || "Your Company Name"}
              subtitle={`${industryLabel} · ${selectedCurrencyMeta.code} (${selectedCurrencyMeta.symbol})`}
              imageUrl={effectiveLightLogo}
              darkImageUrl={effectiveDarkLogo}
              verticalImageUrl={logos.logoVerticalLight || undefined}
              verticalDarkImageUrl={logos.logoVerticalDark || undefined}
              fallbackInitials={(companyName || "CO").slice(0, 2).toUpperCase()}
              details={[
                { icon: "phone", text: phone },
                { icon: "email", text: email },
                { icon: "location", text: locationSummary || "Enter city, state & country" },
                ...(website ? [{ icon: "globe" as const, text: website }] : []),
              ]}
              primarySectionLabel="Locale & Schedule"
              primaryPills={[
                `${selectedCurrencyMeta.code} (${selectedCurrencyMeta.symbol})`,
                dateFormat,
                timeFormat === "12h" ? "12-Hour" : "24-Hour",
                workingDaysSummary,
                selectedLangLabel,
              ]}
              secondarySectionLabel="Brand & Compliance"
              secondaryPills={[
                uploadedLogoCount > 0 ? `${uploadedLogoCount}/4 logos uploaded` : "Default branding",
                timezone.split("/").pop()?.replace(/_/g, " ") || timezone,
                ...(gstin ? [`GSTIN ${gstin.slice(0, 8)}…`] : []),
              ]}
            />
          </div>
        </form>
      )}
    </OnboardingShell>
  );
}
