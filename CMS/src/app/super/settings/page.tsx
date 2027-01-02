'use client';
import {   createFileRoute, useSearch, Link  , Route } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { getTenantWorkspaceUrl } from "@/lib/platform-domain";
import { useState, useEffect, useRef, useMemo } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Settings,
  Save,
  Sliders,
  Mail,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Image as ImageIcon,
  Key,
  Radio,
  Palette,
  Type,
  Upload,
  Globe,
  Lock,
  Send,
  CheckCircle2,
  Eye,
  EyeOff,
  Inbox,
  UserCheck,
  AlertCircle,
  XCircle,
  Terminal,
  Wrench,
  Calendar,
  Coins,
  ShieldCheck,
  Building,
  Building2,
  MapPin,
  FileText,
  Languages,
  RotateCcw,
  Copy,
  Check,
  ExternalLink,
  Share2,
  Folder,
  Sparkles,
  LayoutDashboard,
  ArrowLeft,
  ArrowRight,
  Search,
  X,
  SlidersHorizontal,
  Bell,
  Activity,
} from "lucide-react";
import { MaintenanceMarqueeBanner } from "@/components/maintenance-marquee-banner";
import { formatSystemAmount } from "@/lib/currency";
import { getPlatformBaseDomain } from "@/lib/platform-domain";
import { MediaImageUploader } from "@/components/settings/media-image-uploader";
import { LivePreviewDock } from "@/components/settings/live-preview-dock";
import { UnsavedChangesBar } from "@/components/settings/unsaved-changes-bar";
import { StorageSettingsCard } from "@/components/super/settings/StorageSettingsCard";
import { SecurityAndTurnstileCard } from "@/components/super/settings/SecurityAndTurnstileCard";
import { SmsAndWhatsappCard } from "@/components/super/settings/SmsAndWhatsappCard";
import { AiGovernanceCard } from "@/components/super/settings/AiGovernanceCard";
import { CallingTurnCard } from "@/components/super/settings/CallingTurnCard";
import { SeoAndProvisioningCard } from "@/components/super/settings/SeoAndProvisioningCard";
import { EnterpriseOAuthProvidersCard } from "@/components/super/settings/EnterpriseOAuthProvidersCard";
import { StripeAndBillingRulesCard } from "@/components/super/settings/StripeAndBillingRulesCard";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";

const SETTINGS_CMS_SENSITIVE_KEYS = new Set([
  "smtpPass",
  "recaptchaSecretKey",
  "googleClientSecret",
  "applePrivateKey",
  "linkedinClientSecret",
  "facebookAppSecret",
  "pusherSecret",
  "firebaseServiceAccountJson",
  "razorpayKeySecret",
]);

function stripSettingsSecretsForCms(data: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (SETTINGS_CMS_SENSITIVE_KEYS.has(k)) continue;
    if (typeof v === "string" && (v.includes("••••") || /^6Ld_(?:sec_)?x+$/i.test(v.trim()))) continue;
    out[k] = v;
  }
  return out;
}
import { applyPlatformAppearanceToDom, applyThemeVariables } from "@/lib/useAppConfig";
import { COUNTRY_OPTIONS, getCountryByCode } from "@/src/lib/constants/system-locale";
import { cn } from "@/lib/utils";

const SORTED_DIAL_COUNTRIES = [...COUNTRY_OPTIONS].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

function parsePlatformPhone(rawPhone?: string | null, preferredCountryCode?: string | null) {
  const raw = String(rawPhone || "").trim();
  const fallbackCountry = getCountryByCode(preferredCountryCode || "IN");
  if (!raw) {
    return {
      phoneCountryCode: fallbackCountry.code,
      phoneDialCode: fallbackCountry.dialCode,
      phoneDigits: "",
    };
  }
  if (raw.startsWith("+")) {
    const compact = raw.replace(/\s+/g, "");
    const matched = SORTED_DIAL_COUNTRIES.find((c) => compact.startsWith(c.dialCode));
    if (matched) {
      const rest = compact.slice(matched.dialCode.length).replace(/\D/g, "");
      return {
        phoneCountryCode: matched.code,
        phoneDialCode: matched.dialCode,
        phoneDigits: rest,
      };
    }
  }
  return {
    phoneCountryCode: fallbackCountry.code,
    phoneDialCode: fallbackCountry.dialCode,
    phoneDigits: raw.replace(/\D/g, ""),
  };
}



export type SmtpDeliveryLog = {
  id: string;
  timestamp: string;
  recipient: string;
  subject: string;
  status: "delivered" | "failed";
  error_details?: string;
};

export type SuperSettings = {
  // General & Branding
  appName: string;
  supportEmail: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  logoLightId?: string | null;
  logoDarkId?: string | null;
  faviconId?: string | null;
  footerText?: string;
  footerTagline?: string;
  socialLinkedin?: string;
  socialTwitter?: string;
  socialYoutube?: string;
  socialInstagram?: string;
  socialFacebook?: string;
  socialGithub?: string;
  primaryThemeColor: string;
  fontFamily: string;
  themeMode: "light" | "dark" | "system";
  layoutMode: "full-width" | "mini" | "hoverview" | "hidden" | "rtl";
  sidebarVariant: "inset" | "floating" | "minimal";
  sidebarStyle: "plain" | "colored" | "gradient";
  navbarStyle: "default" | "solid" | "colored" | "dark";
  layoutDirection: "ltr" | "rtl";

  // Currency & Financial Formatting
  defaultCurrency: string;
  currencySymbol: string;
  decimalPlaces: number;
  symbolPosition: "before" | "after";
  decimalSeparator: "." | ",";
  thousandsSeparator: "," | "." | " ";
  showDecimals: boolean;
  addSpaceBetweenSymbol: boolean;

  // Localization & Regional
  defaultLanguage: string;
  dateFormat: string;
  timeFormat: string;
  calendarStartDay: string;

  // reCAPTCHA & Security
  recaptchaEnabled: boolean;
  recaptchaVersion: "v2" | "v3";
  recaptchaSiteKey: string;
  recaptchaSecretKey: string;

  // Maintenance Controls
  maintenanceMode: boolean;
  maintenanceScheduled: boolean;
  maintenanceNoticeMessage: string;
  maintenanceStartTime: string;
  maintenanceEndTime: string;

  // SMTP Mail Server
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpEncryption: "tls" | "ssl" | "none";
  smtpFromName: string;
  smtpFromEmail: string;
  smtpReplyTo?: string;
  smtpIgnoreTls?: boolean;
  smtpProvider?: string;

  // Social Auth & OAuth 2.0 (Google, Apple, LinkedIn, Facebook)
  oauthBaseUrl: string;
  frontendBaseUrl: string;

  googleEnabled: boolean;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
  googleScope: string;

  appleEnabled: boolean;
  appleClientId: string;
  appleTeamId: string;
  appleKeyId: string;
  applePrivateKey: string;
  appleCallbackUrl: string;

  linkedinEnabled: boolean;
  linkedinClientId: string;
  linkedinClientSecret: string;
  linkedinCallbackUrl: string;
  linkedinScope: string;

  facebookEnabled: boolean;
  facebookAppId: string;
  facebookAppSecret: string;
  facebookCallbackUrl: string;
  facebookScope: string;

  // Pusher WebSockets
  pusherAppId: string;
  pusherKey: string;
  pusherSecret: string;
  pusherCluster: string;
  pusherEnabled: boolean;

  // Firebase Push & FCM
  firebaseEnabled: boolean;
  firebaseApiKey: string;
  firebaseAuthDomain: string;
  firebaseProjectId: string;
  firebaseStorageBucket: string;
  firebaseMessagingSenderId: string;
  firebaseAppId: string;
  firebaseMeasurementId: string;
  firebaseVapidKey: string;
  firebaseServiceAccountJson: string;

  // Payment Gateways (PayPal, Razorpay, Bank)
  paypalClientId: string;
  paypalSecret: string;
  paypalMode: "sandbox" | "live";
  paypalEnabled: boolean;

  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayMode: "sandbox" | "live";
  razorpayEnabled: boolean;

  bankTransferDetails: string;
  bankTransferEnabled: boolean;

  // SMTP Error & Delivery Logs
  smtpLogs?: SmtpDeliveryLog[];
  otpEmailSubject?: string;
  otpEmailTemplate?: string;

  // Platform Legal Entity & Invoicing Address (From Address)
  platformLegalName?: string;
  platformAddress?: string;
  platformCity?: string;
  platformState?: string;
  platformPostalCode?: string;
  platformCountryCode?: string;
  platformCountry?: string;
  platformGstin?: string;
  platformPhoneCountryCode?: string;
  platformPhoneDialCode?: string;
  platformPhone?: string;
};

const getDefaultOauthBaseUrl = () => {
  if (typeof process !== "undefined" && (process.env.NEXT_PUBLIC_API_URL || process.env.API_BASE_URL)) {
    return (process.env.NEXT_PUBLIC_API_URL || process.env.API_BASE_URL)!.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
    return `${window.location.protocol}//api.${getPlatformBaseDomain()}`;
  }
  if (process.env.NODE_ENV === "production") {
    return `https://api.${getPlatformBaseDomain()}`;
  }
  return "http://localhost:4000";
};

const getDefaultFrontendBaseUrl = () => {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
    return `${window.location.protocol}//${getPlatformBaseDomain()}`;
  }
  if (process.env.NODE_ENV === "production") {
    return `https://${getPlatformBaseDomain()}`;
  }
  return "http://localhost:3000";
};

const DEFAULT_SETTINGS: SuperSettings = {
  appName: "Master HRMS & ERP",
  supportEmail: `hello@${getPlatformBaseDomain()}`,
  logoLightUrl: "/logo.webp",
  logoDarkUrl: "/white-logo.webp",
  faviconUrl: "/favicon.webp",
  logoLightId: null,
  logoDarkId: null,
  faviconId: null,
  footerText: "© 2026 Webfamily Tech Solutions. All rights reserved.",
  primaryThemeColor: "#FF6B00",
  fontFamily: "Public Sans",
  themeMode: "light",
  layoutMode: "full-width",
  sidebarVariant: "inset",
  sidebarStyle: "plain",
  navbarStyle: "default",
  layoutDirection: "ltr",

  // Currency Defaults
  defaultCurrency: "INR",
  currencySymbol: "₹",
  decimalPlaces: 2,
  symbolPosition: "before",
  decimalSeparator: ".",
  thousandsSeparator: ",",
  showDecimals: true,
  addSpaceBetweenSymbol: true,

  // Localization Defaults
  defaultLanguage: "en",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "24h",
  calendarStartDay: "monday",

  // reCAPTCHA Defaults
  recaptchaEnabled: false,
  recaptchaVersion: "v3",
  recaptchaSiteKey: "",
  recaptchaSecretKey: "",

  maintenanceMode: false,
  maintenanceScheduled: false,
  maintenanceNoticeMessage:
    "SYSTEM NOTICE: Scheduled platform maintenance in progress. Please save your work.",
  maintenanceStartTime: "2026-07-28 02:00 AM UTC",
  maintenanceEndTime: "2026-07-28 04:00 AM UTC",

  smtpHost: "smtp.mailgun.org",
  smtpPort: "587",
  smtpUser: `postmaster@${getPlatformBaseDomain()}`,
  smtpPass: "",
  smtpEncryption: "tls" as any,
  smtpFromName: "Master HRMS System",
  smtpFromEmail: `no-reply@${getPlatformBaseDomain()}`,
  smtpReplyTo: `support@${getPlatformBaseDomain()}`,
  smtpIgnoreTls: false,
  smtpProvider: "mailgun",
  otpEmailSubject: "{{appName}} — Your Login Verification Code",
  otpEmailTemplate: "",

  // OAuth Defaults (Dynamically resolved from environment & domain)
  oauthBaseUrl: getDefaultOauthBaseUrl(),
  frontendBaseUrl: getDefaultFrontendBaseUrl(),

  googleEnabled: true,
  googleClientId: "",
  googleClientSecret: "",
  googleCallbackUrl: `${getDefaultOauthBaseUrl()}/api/auth/oauth/google/callback`,
  googleScope: "openid email profile",

  appleEnabled: true,
  appleClientId: "",
  appleTeamId: "",
  appleKeyId: "",
  applePrivateKey: "",
  appleCallbackUrl: `${getDefaultOauthBaseUrl()}/api/auth/oauth/apple/callback`,

  linkedinEnabled: true,
  linkedinClientId: "",
  linkedinClientSecret: "",
  linkedinCallbackUrl: `${getDefaultOauthBaseUrl()}/api/auth/oauth/linkedin/callback`,
  linkedinScope: "openid profile email",

  facebookEnabled: true,
  facebookAppId: "",
  facebookAppSecret: "",
  facebookCallbackUrl: `${getDefaultOauthBaseUrl()}/api/auth/oauth/facebook/callback`,
  facebookScope: "email,public_profile",

  pusherAppId: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_PUSHER_APP_ID || process.env.VITE_PUSHER_APP_ID) : undefined) as string) || "",
  pusherKey: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_PUSHER_KEY || process.env.VITE_PUSHER_KEY) : undefined) as string) || "",
  pusherSecret: "",
  pusherCluster: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_PUSHER_CLUSTER || process.env.VITE_PUSHER_CLUSTER) : undefined) as string) || "ap2",
  pusherEnabled: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_PUSHER_ENABLED || process.env.VITE_PUSHER_ENABLED) : undefined) as string) !== "false",

  firebaseEnabled: Boolean(typeof process !== "undefined" && (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID)),
  firebaseApiKey: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY) : undefined) as string) || "",
  firebaseAuthDomain: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN) : undefined) as string) || "",
  firebaseProjectId: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID) : undefined) as string) || "",
  firebaseStorageBucket: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET) : undefined) as string) || "",
  firebaseMessagingSenderId: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID) : undefined) as string) || "",
  firebaseAppId: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID) : undefined) as string) || "",
  firebaseMeasurementId: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || process.env.VITE_FIREBASE_MEASUREMENT_ID) : undefined) as string) || "",
  firebaseVapidKey: ((typeof process !== "undefined" ? (process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY) : undefined) as string) || "",
  firebaseServiceAccountJson: "",

  paypalClientId: "",
  paypalSecret: "",
  paypalMode: "sandbox",
  paypalEnabled: false,

  razorpayKeyId: "",
  razorpayKeySecret: "",
  razorpayMode: "sandbox",
  razorpayEnabled: false,

  bankTransferDetails: "",
  bankTransferEnabled: false,

  smtpLogs: [],

  // Platform Origin / Dispatch Address Defaults
  footerTagline: "Enterprise HRMS, India Statutory Payroll, Biometric Attendance, Employee Self-Service, and modular A1–A17 Workforce Add-ons — unified in one multi-tenant platform.",
  socialLinkedin: "https://www.linkedin.com/company/masterhrms",
  socialTwitter: "https://x.com/masterhrms",
  socialYoutube: "https://www.youtube.com/@masterhrms",
  socialInstagram: "https://www.instagram.com/masterhrms",
  socialFacebook: "https://www.facebook.com/masterhrms",
  socialGithub: "",
  platformLegalName: "MasterHRMS Technologies Private Limited",
  platformAddress: "DLF Cyber City, Tower B, 8th Floor, DLF Phase 2",
  platformCity: "Gurugram",
  platformState: "Haryana",
  platformPostalCode: "122002",
  platformCountryCode: "IN",
  platformCountry: "India",
  platformGstin: "06AAACM1234F1Z8",
  platformPhoneCountryCode: "IN",
  platformPhoneDialCode: "+91",
  platformPhone: "9876543210",
};

const COLOR_PRESETS = [
  { name: "Sapphire Blue", color: "#2563eb" },
  { name: "Emerald Green", color: "#059669" },
  { name: "Violet Purple", color: "#7c3aed" },
  { name: "Rose Crimson", color: "#dc2626" },
  { name: "Sunset Amber", color: "#d97706" },
  { name: "Ocean Cyan", color: "#0891b2" },
];

function SuperSettingsAdmin() {
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const searchParams = useSearch({ from: "/_authenticated/super/settings" });
  const [form, setForm] = useState<SuperSettings>(DEFAULT_SETTINGS);
  const [companyErrors, setCompanyErrors] = useState<Record<string, string>>({});
  const formRef = useRef<SuperSettings>(form);
  formRef.current = form;
  type SuperSectionId =
    | "branding"
    | "addresses"
    | "currency"
    | "security"
    | "calling"
    | "ai"
    | "seo-provisioning"
    | "system"
    | "integrations"
    | "media";

  const SUPER_NAV_GROUPS: Array<{
    groupLabel: string;
    items: Array<{
      id: SuperSectionId;
      label: string;
      icon: string;
      badge?: string;
    }>;
  }> = useMemo(
    () => [
      {
        groupLabel: "Core Identity",
        items: [
          { id: "branding", label: "Brand & Appearance", icon: "ph-palette" },
          { id: "addresses", label: "Company & Dispatch", icon: "ph-buildings" },
          { id: "currency", label: "Currency & Locale", icon: "ph-currency-inr" },
        ],
      },
      {
        groupLabel: "Security, Calling & AI",
        items: [
          { id: "security", label: "Security & Turnstile", icon: "ph-shield-check" },
          { id: "calling", label: "WebRTC Calling (TURN)", icon: "ph-phone-call" },
          { id: "ai", label: "AI Platform & Quotas", icon: "ph-sparkle" },
        ],
      },
      {
        groupLabel: "Platform Operations",
        items: [
          { id: "seo-provisioning", label: "SEO, Domains & Retention", icon: "ph-globe-hemisphere-west" },
          {
            id: "system",
            label: "Maintenance & System",
            icon: "ph-wrench",
            badge: form.maintenanceMode ? "Active" : undefined,
          },
          { id: "integrations", label: "App Integrations", icon: "ph-plugs-connected" },
          { id: "media", label: "Media Gallery", icon: "ph-images" },
        ],
      },
    ],
    [form.maintenanceMode],
  );

  const INTEGRATIONS_REDIRECT_MAP: Record<string, string> = {
    payments: "payments",
    storage: "storage",
    "runtime-factories": "storage",
    smtp: "email",
    email: "email",
    messaging: "messaging",
    oauth: "oauth",
    pusher: "push",
    firebase: "push",
  };

  const [activeSection, setActiveSection] = useState<SuperSectionId>(
    searchParams.tab &&
      searchParams.tab !== "overview" &&
      searchParams.tab !== "media" &&
      !INTEGRATIONS_REDIRECT_MAP[searchParams.tab]
      ? (searchParams.tab as SuperSectionId)
      : "branding",
  );

  const scrollToSection = (id: SuperSectionId) => {
    if (id === "media") {
      navigate({ to: "/super/media" as any });
      return;
    }
    if (id === "integrations") {
      navigate({ to: "/super/integrations" as any });
      return;
    }
    setActiveSection(id);
    const el = document.getElementById(`settings-section-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Handle ?tab= deep links from sidebar or other pages
  useEffect(() => {
    if (searchParams.tab === "media") {
      navigate({ to: "/super/media" as any, replace: true });
      return;
    }
    if (searchParams.tab && INTEGRATIONS_REDIRECT_MAP[searchParams.tab]) {
      const cat = INTEGRATIONS_REDIRECT_MAP[searchParams.tab];
      navigate({ to: `/super/integrations?category=${cat}` as any, replace: true });
      return;
    }
    if (searchParams.tab && searchParams.tab !== "overview") {
      const target = searchParams.tab as SuperSectionId;
      setActiveSection(target);
      setTimeout(() => {
        const el = document.getElementById(`settings-section-${target}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 150);
    }
  }, [searchParams.tab, navigate]);

  const logoLightRef = useRef<HTMLInputElement>(null);
  const logoDarkRef = useRef<HTMLInputElement>(null);
  const faviconRef = useRef<HTMLInputElement>(null);

  // Password View/Hide Toggles
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [showRecaptchaSecret, setShowRecaptchaSecret] = useState(false);
  const [showGoogleSecret, setShowGoogleSecret] = useState(false);
  const [showLinkedinSecret, setShowLinkedinSecret] = useState(false);
  const [showFacebookSecret, setShowFacebookSecret] = useState(false);
  const [showAppleKey, setShowAppleKey] = useState(false);
  const [showPusherSecret, setShowPusherSecret] = useState(false);
  const [isTestingPusher, setIsTestingPusher] = useState(false);
  const [isTestingFirebase, setIsTestingFirebase] = useState(false);
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleTestSmtpHandshake() {
    setIsTestingSmtp(true);
    try {
      // 1. First ensure current form SMTP settings are saved to backend
      await api.put("/cms/pages/system-platform-settings", {
        title: "System Platform Settings",
        meta_description: "Global master configuration for currency, language, branding, SMTP, Pusher, and maintenance.",
        content: form,
        published: true,
      });
      // 2. Run SMTP connection verification probe
      const res: any = await api.post("/v1/settings/PLATFORM/email/test", {});
      if (res?.success) {
        toast.success("SMTP Handshake Succeeded!", {
          description: `${res.message || "Connection verified successfully."} (Latency: ${res.latencyMs || 0}ms)`,
        });
      } else {
        toast.error("SMTP Handshake Failed", {
          description: res?.error || "Unable to establish socket connection with configured SMTP host.",
        });
      }
    } catch (err: any) {
      toast.error("SMTP Test Error", {
        description: err?.response?.data?.error || err?.message || "Failed to reach SMTP test endpoint.",
      });
    } finally {
      setIsTestingSmtp(false);
    }
  }

  async function handleTestPusher() {
    setIsTestingPusher(true);
    try {
      await api.put("/v1/settings/PLATFORM/pusher", {
        "pusher.enabled": Boolean(form.pusherEnabled),
        "pusher.app_id": form.pusherAppId || "",
        "pusher.key": form.pusherKey || "",
        "pusher.cluster": form.pusherCluster || "ap2",
        ...(form.pusherSecret && !form.pusherSecret.includes("••••")
          ? { "pusher.secret": form.pusherSecret }
          : {}),
      }).catch(() => {});
      const res: any = await api.post("/pusher/test", {
        appId: form.pusherAppId,
        key: form.pusherKey,
        secret: form.pusherSecret,
        cluster: form.pusherCluster,
      });
      if (res?.success) {
        toast.success("Pusher Connection Verified!", {
          description: res.message || `Connected to cluster ${form.pusherCluster || "ap2"}.`,
        });
      } else {
        toast.error("Pusher Connection Failed", {
          description: res?.error || "Could not connect to Pusher with the provided credentials.",
        });
      }
    } catch (err: any) {
      toast.error("Pusher Test Error", {
        description: err?.response?.data?.error || err?.message || "Failed to reach Pusher test endpoint.",
      });
    } finally {
      setIsTestingPusher(false);
    }
  }


  async function handleTestFirebase() {
    setIsTestingFirebase(true);
    try {
      await api.put("/v1/settings/PLATFORM/firebase", {
        "firebase.enabled": Boolean(form.firebaseEnabled),
        "firebase.api_key": form.firebaseApiKey || "",
        "firebase.auth_domain": form.firebaseAuthDomain || "",
        "firebase.project_id": form.firebaseProjectId || "",
        "firebase.storage_bucket": form.firebaseStorageBucket || "",
        "firebase.messaging_sender_id": form.firebaseMessagingSenderId || "",
        "firebase.app_id": form.firebaseAppId || "",
        "firebase.measurement_id": form.firebaseMeasurementId || "",
        "firebase.vapid_key": form.firebaseVapidKey || "",
        ...(form.firebaseServiceAccountJson && !form.firebaseServiceAccountJson.includes("••••")
          ? { "firebase.service_account_json": form.firebaseServiceAccountJson }
          : {}),
      });
      const res: any = await api.post("/v1/settings/PLATFORM/firebase/test", {});
      if (res?.success) {
        toast.success("Firebase Configuration Verified!", {
          description: res.message || `Verified project ${form.firebaseProjectId}.`,
        });
      } else {
        toast.error("Firebase Verification Failed", {
          description: res?.error || "Invalid Firebase project or service account configuration.",
        });
      }
    } catch (err: any) {
      toast.error("Firebase Test Error", {
        description: err?.response?.data?.error || err?.message || "Failed to verify Firebase settings.",
      });
    } finally {
      setIsTestingFirebase(false);
    }
  }

  function copyToClipboard(text: string, keyName: string) {
    if (!text) return toast.error("No callback URL generated to copy");
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    toast.success(`${keyName} Callback URL copied to clipboard!`);
    setTimeout(() => setCopiedKey(null), 2500);
  }

  function handleAutoDetectDomain() {
    if (typeof window !== "undefined") {
      const origin = window.location.origin;
      const isDevFrontend = origin.includes(":8080");
      const backendDomain = isDevFrontend ? origin.replace(":8080", ":4000") : origin;
      setForm((prev) => ({
        ...prev,
        oauthBaseUrl: backendDomain,
        frontendBaseUrl: origin,
      }));
      toast.success(`Domain auto-detected: ${backendDomain}`);
    }
  }

  function copyAllCallbacks() {
    const base = (form.oauthBaseUrl || getDefaultOauthBaseUrl()).replace(/\/+$/, "");
    const bundle = [
      `=== Master HRMS OAuth Callback URLs for ${base} ===`,
      `Google:    ${base}/api/auth/oauth/google/callback`,
      `Apple:     ${base}/api/auth/oauth/apple/callback`,
      `LinkedIn:  ${base}/api/auth/oauth/linkedin/callback`,
      `Facebook:  ${base}/api/auth/oauth/facebook/callback`,
    ].join("\n");
    navigator.clipboard.writeText(bundle);
    setCopiedKey("ALL");
    toast.success("All 4 OAuth Callback URLs copied to clipboard!");
    setTimeout(() => setCopiedKey(null), 2500);
  }

  // Emergency Lockdown Confirmation State
  const [confirmMaintenanceLockdownOpen, setConfirmMaintenanceLockdownOpen] = useState(false);

  // Test Email Modal State
  const [isTestEmailModalOpen, setIsTestEmailModalOpen] = useState(false);
  const [testRecipientEmail, setTestRecipientEmail] = useState("");
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);

  // Super Admin Workspace & Tenant Company Profile Integration (Wave 2.1 Follow-Up)
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");

  // Query all tenant workspaces for the selector
  const { data: tenants = [], isLoading: isLoadingTenants } = useQuery({
    queryKey: ["super-tenants-list"],
    queryFn: async () => {
      const res = await api.get("/super/tenants");
      return Array.isArray(res) ? res : Array.isArray((res as any)?.data) ? (res as any).data : [];
    },
  });

  // Automatically select the first tenant once loaded if none is active
  useEffect(() => {
    if (!selectedTenantId && tenants.length > 0) {
      setSelectedTenantId(tenants[0].id);
    }
  }, [tenants, selectedTenantId]);

  // Selected tenant object
  const selectedTenant = tenants.find((t: any) => t.id === selectedTenantId);

  // Query authoritative CompanyProfile & GST for the selected tenant using the canonical query key
  const {
    data: tenantProfileData,
    isLoading: isLoadingTenantProfile,
    isRefetching: isRefetchingTenantProfile,
    refetch: refetchTenantProfile,
  } = useQuery({
    queryKey: ["company-profile", selectedTenantId],
    queryFn: async () => {
      if (!selectedTenantId) return null;
      const res: any = await api.get(`/v1/company-profile/tenant/${selectedTenantId}`);
      return res;
    },
    enabled: !!selectedTenantId,
  });

  const tenantCompanyProfile = tenantProfileData?.profile;
  const tenantGstRegistration = tenantProfileData?.primaryGst;

  // 1. REALTIME QUERY: Fetch platform settings from MySQL & Settings Service
  const {
    data: settingsData,
    isLoading,
    isError: isSettingsError,
    error: settingsError,
    refetch,
  } = useQuery({
    queryKey: ["realtime-platform-settings"],
    queryFn: async () => {
      try {
        const [brandingRes, paymentsRes, emailRes, pusherRes, firebaseRes, localeRes] = await Promise.all([
          api.get("/v1/settings/PLATFORM/branding").catch(() => null),
          api.get("/v1/settings/PLATFORM/payments").catch(() => null),
          api.get("/v1/settings/PLATFORM/email").catch(() => null),
          api.get("/v1/settings/PLATFORM/pusher").catch(() => null),
          api.get("/v1/settings/PLATFORM/firebase").catch(() => null),
          api.get("/v1/settings/PLATFORM/locale").catch(() => null),
        ]);
        let cmsContent: any = {};
        try {
          const page = await api.get("/cms/pages/system-platform-settings");
          if (page?.content) cmsContent = page.content;
        } catch {}

        const cleanCmsContent = Object.fromEntries(
          Object.entries(cmsContent || {}).filter(([, v]) => v !== null && v !== undefined)
        );
        const merged: SuperSettings = {
          ...DEFAULT_SETTINGS,
          ...cleanCmsContent,
        };

        // Overlay authoritative email from SettingsService if available
        if (emailRes?.values) {
          const ev = emailRes.values;
          if (ev["email.smtp_host"]) merged.smtpHost = ev["email.smtp_host"];
          if (ev["email.smtp_port"]) merged.smtpPort = String(ev["email.smtp_port"]);
          if (ev["email.smtp_user"]) merged.smtpUser = ev["email.smtp_user"];
          if (ev["email.smtp_encryption"]) merged.smtpEncryption = ev["email.smtp_encryption"];
          if (ev["email.from_name"]) merged.smtpFromName = ev["email.from_name"];
          if (ev["email.from_email"]) merged.smtpFromEmail = ev["email.from_email"];
          if (ev["email.reply_to"]) merged.smtpReplyTo = ev["email.reply_to"];
          if (ev["email.ignore_tls"] !== undefined) merged.smtpIgnoreTls = Boolean(ev["email.ignore_tls"]);
          if (ev["email.provider_type"]) merged.smtpProvider = ev["email.provider_type"];
          if (ev["email.smtp_password"]?.set) merged.smtpPass = "••••••••••••••••";
        }

        // Overlay authoritative Pusher from SettingsService if available
        if (pusherRes?.values) {
          const psv = pusherRes.values;
          if (psv["pusher.enabled"] !== undefined) merged.pusherEnabled = Boolean(psv["pusher.enabled"]);
          if (psv["pusher.app_id"]) merged.pusherAppId = String(psv["pusher.app_id"]);
          if (psv["pusher.key"]) merged.pusherKey = String(psv["pusher.key"]);
          if (psv["pusher.cluster"]) merged.pusherCluster = String(psv["pusher.cluster"]);
          if (psv["pusher.secret"]?.set) merged.pusherSecret = "••••••••••••••••";
        }

        // Overlay authoritative Firebase from SettingsService if available
        if (firebaseRes?.values) {
          const fbv = firebaseRes.values;
          if (fbv["firebase.enabled"] !== undefined) merged.firebaseEnabled = Boolean(fbv["firebase.enabled"]);
          if (fbv["firebase.api_key"]) merged.firebaseApiKey = String(fbv["firebase.api_key"]);
          if (fbv["firebase.auth_domain"]) merged.firebaseAuthDomain = String(fbv["firebase.auth_domain"]);
          if (fbv["firebase.project_id"]) merged.firebaseProjectId = String(fbv["firebase.project_id"]);
          if (fbv["firebase.storage_bucket"]) merged.firebaseStorageBucket = String(fbv["firebase.storage_bucket"]);
          if (fbv["firebase.messaging_sender_id"]) merged.firebaseMessagingSenderId = String(fbv["firebase.messaging_sender_id"]);
          if (fbv["firebase.app_id"]) merged.firebaseAppId = String(fbv["firebase.app_id"]);
          if (fbv["firebase.measurement_id"]) merged.firebaseMeasurementId = String(fbv["firebase.measurement_id"]);
          if (fbv["firebase.vapid_key"]) merged.firebaseVapidKey = String(fbv["firebase.vapid_key"]);
          if (fbv["firebase.service_account_json"]?.set) merged.firebaseServiceAccountJson = "••••••••••••••••";
        }

        // Overlay authoritative Locale from SettingsService if available
        if (localeRes?.values) {
          const lv = localeRes.values;
          if (lv["locale.default_currency"] && !cmsContent.defaultCurrency) merged.defaultCurrency = lv["locale.default_currency"];
          if (lv["locale.currency_symbol"] && !cmsContent.currencySymbol) merged.currencySymbol = lv["locale.currency_symbol"];
        }

        // Overlay authoritative payments from SettingsService if available
        if (paymentsRes?.values) {
          const pv = paymentsRes.values;
          if (pv["payments.razorpay_enabled"] !== undefined && cmsContent.razorpayEnabled === undefined) {
            merged.razorpayEnabled = Boolean(pv["payments.razorpay_enabled"]);
          }
          if (pv["payments.razorpay_key_id"] && !cmsContent.razorpayKeyId) {
            merged.razorpayKeyId = pv["payments.razorpay_key_id"];
          }
          if (pv["payments.razorpay_key_secret"]?.set && !cmsContent.razorpayKeySecret) {
            merged.razorpayKeySecret = "••••••••••••••••";
          }
          if (!cmsContent.razorpayMode) {
            merged.razorpayMode = String(merged.razorpayKeyId || "").startsWith("rzp_live_")
              ? "live"
              : "sandbox";
          }
          if (pv["payments.bank_transfer_enabled"] !== undefined && cmsContent.bankTransferEnabled === undefined) {
            merged.bankTransferEnabled = Boolean(pv["payments.bank_transfer_enabled"]);
          }
          if (pv["payments.bank_details"] && !cmsContent.bankTransferDetails) {
            merged.bankTransferDetails = pv["payments.bank_details"];
          }
          if (pv["payments.paypal_enabled"] !== undefined && cmsContent.paypalEnabled === undefined) {
            merged.paypalEnabled = Boolean(pv["payments.paypal_enabled"]);
          }
          if (pv["payments.paypal_client_id"] && !cmsContent.paypalClientId) {
            merged.paypalClientId = pv["payments.paypal_client_id"];
          }
          if (pv["payments.paypal_mode"] && !cmsContent.paypalMode) {
            merged.paypalMode = pv["payments.paypal_mode"];
          }
        }

        // Harmonize platform address fields from legacy/current cmsPage keys
        if (cmsContent.platformName || cmsContent.companyName) {
          merged.platformLegalName = cmsContent.platformLegalName || cmsContent.platformName || cmsContent.companyName;
        }
        if (cmsContent.companyAddress || cmsContent.address) {
          merged.platformAddress = cmsContent.platformAddress || cmsContent.companyAddress || cmsContent.address;
        }
        if (cmsContent.taxGstNumber || cmsContent.gstNumber) {
          merged.platformGstin = cmsContent.platformGstin || cmsContent.taxGstNumber || cmsContent.gstNumber;
        }
        if (cmsContent.contactNumber || cmsContent.contactPhone) {
          merged.platformPhone = cmsContent.platformPhone || cmsContent.contactNumber || cmsContent.contactPhone;
        }

        // Normalize Country, State, Postal Code & Dial-Code Phone for Flag dropdowns + numeric validation
        const resolvedCountry = getCountryByCode(
          cmsContent.platformCountryCode || merged.platformCountryCode || merged.platformCountry || "IN"
        );
        merged.platformCountryCode = resolvedCountry.code;
        merged.platformCountry = resolvedCountry.name;

        if (merged.platformState) {
          const cleanState = String(merged.platformState).replace(/\s*\(\d+\)\s*$/, "").trim();
          const matchedState = resolvedCountry.states.find(
            (st) => st.toLowerCase() === cleanState.toLowerCase()
          );
          if (matchedState) {
            merged.platformState = matchedState;
          }
        }

        if (merged.platformPostalCode) {
          merged.platformPostalCode = String(merged.platformPostalCode).replace(/\D/g, "");
        }

        const parsedPhone = parsePlatformPhone(
          merged.platformPhone,
          cmsContent.platformPhoneCountryCode || merged.platformPhoneCountryCode || resolvedCountry.code
        );
        merged.platformPhoneCountryCode = parsedPhone.phoneCountryCode;
        merged.platformPhoneDialCode = parsedPhone.phoneDialCode;
        merged.platformPhone = parsedPhone.phoneDigits;

        if (brandingRes?.values) {
          if (brandingRes.values["branding.app_name"]) merged.appName = brandingRes.values["branding.app_name"];
          if (brandingRes.values["branding.support_email"]) merged.supportEmail = brandingRes.values["branding.support_email"];
          if (brandingRes.values["branding.primary_color"]) merged.primaryThemeColor = brandingRes.values["branding.primary_color"];
          if (brandingRes.values["branding.footer_text"]) merged.footerText = brandingRes.values["branding.footer_text"];
          if (brandingRes.values["branding.logo_light_id"]) merged.logoLightId = brandingRes.values["branding.logo_light_id"];
          if (brandingRes.values["branding.logo_dark_id"]) merged.logoDarkId = brandingRes.values["branding.logo_dark_id"];
          if (brandingRes.values["branding.favicon_id"]) merged.faviconId = brandingRes.values["branding.favicon_id"];
          if (brandingRes.mediaUrls) {
            if (brandingRes.mediaUrls["branding.logo_light_id"]) merged.logoLightUrl = brandingRes.mediaUrls["branding.logo_light_id"];
            if (brandingRes.mediaUrls["branding.logo_dark_id"]) merged.logoDarkUrl = brandingRes.mediaUrls["branding.logo_dark_id"];
            if (brandingRes.mediaUrls["branding.favicon_id"]) merged.faviconUrl = brandingRes.mediaUrls["branding.favicon_id"];
          }
        }
        return merged;
      } catch (err) {
        throw err;
      }
    },
  });

  useEffect(() => {
    if (settingsData) {
      setForm({ ...DEFAULT_SETTINGS, ...(settingsData || {}) });
      applyPlatformAppearanceToDom(
        {
          primaryThemeColor: settingsData.primaryThemeColor,
          themeMode: settingsData.themeMode,
          layoutMode: settingsData.layoutMode,
          sidebarVariant: settingsData.sidebarVariant,
          sidebarStyle: settingsData.sidebarStyle,
          navbarStyle: settingsData.navbarStyle,
          layoutDirection: settingsData.layoutDirection,
        },
        { persist: true }
      );
    }
  }, [settingsData]);

  // Apply color, navbar, sidebar, layout, or theme mode immediately to DOM when toggled (outside state updater to avoid cross-component setState-in-render warnings)
  const updateAppearanceLive = (patch: Partial<SuperSettings>) => {
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    applyPlatformAppearanceToDom(
      {
        primaryThemeColor: next.primaryThemeColor,
        themeMode: next.themeMode,
        layoutMode: next.layoutMode,
        sidebarVariant: next.sidebarVariant,
        sidebarStyle: next.sidebarStyle,
        navbarStyle: next.navbarStyle,
        layoutDirection: next.layoutDirection,
      },
      { persist: true }
    );
  };

  // Keep left sticky nav active highlight synced while scrolling through stacked settings cards
  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined" || isLoading) return;
    const sectionIds: SuperSectionId[] = [
      "branding",
      "addresses",
      "currency",
      "security",
      "calling",
      "ai",
      "seo-provisioning",
      "system",
    ];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.id.replace("settings-section-", "") as SuperSectionId;
          setActiveSection(id);
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.01 },
    );
    sectionIds.forEach((id) => {
      const el = document.getElementById(`settings-section-${id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [isLoading]);

  // Track dirty state for sticky unsaved bar
  const isDirty = JSON.stringify(form) !== JSON.stringify(settingsData || DEFAULT_SETTINGS);

  // 2. REALTIME MUTATION: Save settings to MySQL & Settings Service
  const saveMutation = useMutation({
    mutationFn: async (updatedForm: SuperSettings) => {
      // 1. Save core platform branding & locale settings (third-party providers are managed on /super/integrations)
      await Promise.all([
        api.put("/v1/settings/PLATFORM/branding", {
          "branding.app_name": updatedForm.appName,
          "branding.support_email": updatedForm.supportEmail,
          "branding.primary_color": updatedForm.primaryThemeColor,
          "branding.logo_light_id": updatedForm.logoLightId || null,
          "branding.logo_dark_id": updatedForm.logoDarkId || null,
          "branding.favicon_id": updatedForm.faviconId || null,
          "branding.footer_text": updatedForm.footerText || "© 2026 Webfamily Tech Solutions. All rights reserved.",
        }),
        api.put("/v1/settings/PLATFORM/locale", {
          "locale.default_currency": updatedForm.defaultCurrency || "INR",
          "locale.currency_symbol": updatedForm.currencySymbol || "₹",
          "locale.date_format": updatedForm.dateFormat || "YYYY-MM-DD",
          "locale.time_format": updatedForm.timeFormat || "24h",
        }).catch((err) => console.warn("Failed to save locale settings:", err)),
      ]);

      // 2. Also keep CMS page updated for backward compatibility
      const savedCountry = getCountryByCode(updatedForm.platformCountryCode || updatedForm.platformCountry);
      const savedPhoneCountry = getCountryByCode(updatedForm.platformPhoneCountryCode || savedCountry.code);
      const cleanPhoneDigits = String(updatedForm.platformPhone || "").replace(/\D/g, "");
      const formattedPhone = cleanPhoneDigits
        ? `${savedPhoneCountry.dialCode} ${cleanPhoneDigits}`
        : "";
      await api.put("/cms/pages/system-platform-settings", {
        title: "System Platform Settings",
        meta_description:
          "Global master configuration for currency, language, branding, SMTP, Pusher, and maintenance.",
        content: {
          ...stripSettingsSecretsForCms(updatedForm as any),
          platformCountryCode: savedCountry.code,
          platformCountry: savedCountry.name,
          platformPostalCode: String(updatedForm.platformPostalCode || "").replace(/\D/g, ""),
          platformPhoneCountryCode: savedPhoneCountry.code,
          platformPhoneDialCode: savedPhoneCountry.dialCode,
          platformPhone: cleanPhoneDigits,
          platformGstin: String(updatedForm.platformGstin || "").trim().toUpperCase(),
          companyAddress: updatedForm.platformAddress,
          platformName: updatedForm.platformLegalName,
          companyName: updatedForm.platformLegalName,
          taxGstNumber: String(updatedForm.platformGstin || "").trim().toUpperCase(),
          contactPhone: formattedPhone,
          contactNumber: formattedPhone,
        },
        published: true,
      });
    },
    onSuccess: (_, updatedForm) => {
      toast.success("Settings saved and applied across portals.");
      qc.invalidateQueries({ queryKey: ["realtime-platform-settings"] });
      qc.invalidateQueries({ queryKey: ["app-config"] });
      qc.invalidateQueries({ queryKey: ["tenant-branding"] });
      qc.invalidateQueries({ queryKey: ["platform-media-library"] });
      qc.invalidateQueries({ queryKey: ["oauth-config"] });
      qc.invalidateQueries({ queryKey: ["company-profile"] });
      // Apply full platform appearance (color, navbar, sidebar, layout, theme mode) immediately in this tab
      applyPlatformAppearanceToDom(
        {
          primaryThemeColor: updatedForm.primaryThemeColor,
          themeMode: updatedForm.themeMode,
          layoutMode: updatedForm.layoutMode,
          sidebarVariant: updatedForm.sidebarVariant,
          sidebarStyle: updatedForm.sidebarStyle,
          navbarStyle: updatedForm.navbarStyle,
          layoutDirection: updatedForm.layoutDirection,
        },
        { persist: true }
      );
      if (updatedForm.primaryThemeColor) {
        applyThemeVariables(updatedForm.primaryThemeColor, { force: true });
      }
      // Broadcast to all other open tabs
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const bc = new BroadcastChannel("masterhrms_settings");
          bc.postMessage({ type: "settings_updated", primaryColor: updatedForm.primaryThemeColor });
          bc.close();
        }
      } catch {}
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const selectedPlatformCountry = getCountryByCode(form.platformCountryCode || form.platformCountry);
  const selectedPlatformPhoneCountry = getCountryByCode(
    form.platformPhoneCountryCode || selectedPlatformCountry.code
  );

  function validateCompanyDispatchForm(currentForm: SuperSettings) {
    const errs: Record<string, string> = {};
    const country = getCountryByCode(currentForm.platformCountryCode || currentForm.platformCountry);
    const phoneCountry = getCountryByCode(currentForm.platformPhoneCountryCode || country.code);

    const legalName = String(currentForm.platformLegalName || "").trim();
    const pincode = String(currentForm.platformPostalCode || "").trim();
    const phone = String(currentForm.platformPhone || "").trim();
    const emailVal = String(currentForm.supportEmail || "").trim();
    const gstinVal = String(currentForm.platformGstin || "").trim().toUpperCase();

    if (!legalName || legalName.length < 2) {
      errs.platformLegalName = "Platform Legal Entity Name is required (at least 2 characters).";
    }

    if (pincode) {
      const minZ = country.zipMin ?? 4;
      const maxZ = country.zipMax ?? 10;
      if (!/^\d+$/.test(pincode)) {
        errs.platformPostalCode = "Postal / PIN Code must contain numbers only.";
      } else if (pincode.length < minZ || pincode.length > maxZ) {
        errs.platformPostalCode =
          minZ === maxZ
            ? `Postal / PIN Code for ${country.name} must be exactly ${minZ} digits.`
            : `Postal / PIN Code for ${country.name} must be ${minZ}–${maxZ} digits.`;
      }
    }

    if (phone) {
      const minP = phoneCountry.phoneMin ?? 7;
      const maxP = phoneCountry.phoneMax ?? 15;
      if (!/^\d+$/.test(phone)) {
        errs.platformPhone = "Mobile / Contact Phone must contain numbers only.";
      } else if (phone.length < minP || phone.length > maxP) {
        errs.platformPhone =
          minP === maxP
            ? `Mobile number for ${phoneCountry.name} (${phoneCountry.dialCode}) must be exactly ${minP} digits.`
            : `Mobile number for ${phoneCountry.name} (${phoneCountry.dialCode}) must be ${minP}–${maxP} digits.`;
      }
    }

    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      errs.supportEmail = "Please enter a valid Official Support Email address.";
    }

    if (gstinVal) {
      if (country.code === "IN" && !/^[0-9A-Z]{15}$/.test(gstinVal)) {
        errs.platformGstin = "Indian GSTIN must be a valid 15-character alphanumeric identifier.";
      } else if (country.code !== "IN" && !/^[0-9A-Z-]{5,20}$/.test(gstinVal)) {
        errs.platformGstin = "Tax Registration ID must be 5–20 alphanumeric characters.";
      }
    }

    return errs;
  }

  function handleSave() {
    const errs = validateCompanyDispatchForm(form);
    setCompanyErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error(Object.values(errs)[0]);
      const addrEl = document.getElementById("settings-section-addresses");
      if (addrEl) {
        addrEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    const enablingLockdown = Boolean(form.maintenanceMode && !settingsData?.maintenanceMode);
    if (enablingLockdown) {
      setConfirmMaintenanceLockdownOpen(true);
      return;
    }
    saveMutation.mutate(form);
  }

  function handleResetCurrencySettings() {
    setForm({
      ...form,
      defaultCurrency: "INR",
      currencySymbol: "₹",
      decimalPlaces: 2,
      symbolPosition: "before",
      decimalSeparator: ".",
      thousandsSeparator: ",",
      showDecimals: true,
      addSpaceBetweenSymbol: true,
    });
    toast.info("Currency formatting reset to system defaults.");
  }

  function handleCurrencyChange(currCode: string) {
    let sym = "₹";
    if (currCode === "USD") sym = "$";
    if (currCode === "EUR") sym = "€";
    if (currCode === "GBP") sym = "£";
    if (currCode === "AED") sym = "AED";
    if (currCode === "CAD") sym = "$";

    setForm({
      ...form,
      defaultCurrency: currCode,
      currencySymbol: sym,
    });
  }

  async function handleExecuteSendTestEmail() {
    if (!testRecipientEmail) return toast.error("Please enter recipient email address");
    setIsSendingTestEmail(true);

    try {
      // 1. First ensure the current SMTP configuration is saved to the database
      await api.put("/cms/pages/system-platform-settings", {
        title: "System Platform Settings",
        meta_description:
          "Global master configuration for currency, language, branding, SMTP, Pusher, and maintenance.",
        content: stripSettingsSecretsForCms(form as any),
        published: true,
      });

      // 2. Execute real backend SMTP dispatch
      const res: any = await api.post("/super/smtp/test-otp-email", {
        toEmail: testRecipientEmail.trim(),
      });

      const timestamp = new Date().toLocaleString();
      const newLog: SmtpDeliveryLog = {
        id: `log-${Date.now()}`,
        timestamp,
        recipient: testRecipientEmail,
        subject: "Welcome Test Email",
        status: "delivered",
        error_details: `250 2.0.0 OK Test Email delivered via ${form.smtpHost}:${form.smtpPort} (ID: ${res.messageId || "sent"})`,
      };

      const updatedLogs = [newLog, ...(form.smtpLogs || [])];
      const updatedForm = { ...form, smtpLogs: updatedLogs };
      setForm(updatedForm);
      saveMutation.mutate(updatedForm);

      toast.success(
        res.message ||
          `Welcome Test Email delivered to ${testRecipientEmail} via ${form.smtpHost}:${form.smtpPort}!`,
      );
      setIsTestEmailModalOpen(false);
      setTestRecipientEmail("");
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.error || err?.message || `Cannot connect to ${form.smtpHost}:${form.smtpPort}`;
      const timestamp = new Date().toLocaleString();
      const newLog: SmtpDeliveryLog = {
        id: `log-${Date.now()}`,
        timestamp,
        recipient: testRecipientEmail,
        subject: "Welcome Test Email",
        status: "failed",
        error_details: `SMTP Failure: ${errMsg} (Host: ${form.smtpHost}:${form.smtpPort})`,
      };

      const updatedLogs = [newLog, ...(form.smtpLogs || [])];
      const updatedForm = { ...form, smtpLogs: updatedLogs };
      setForm(updatedForm);
      saveMutation.mutate(updatedForm);

      toast.error(`SMTP Delivery Error: ${errMsg}`);
    } finally {
      setIsSendingTestEmail(false);
    }
  }

  // Live Currency Sample Calculation
  const liveSampleAmount = formatSystemAmount(1234.56, {
    defaultCurrency: form.defaultCurrency,
    currencySymbol: form.currencySymbol,
    decimalPlaces: form.decimalPlaces,
    symbolPosition: form.symbolPosition,
    decimalSeparator: form.decimalSeparator,
    thousandsSeparator: form.thousandsSeparator,
    showDecimals: form.showDecimals,
    addSpaceBetweenSymbol: form.addSpaceBetweenSymbol,
  });

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      {/* Top Red Marquee Announcement Banner */}
      <MaintenanceMarqueeBanner />

      <PageHeader
        title="Settings"
        description="Manage platform branding, appearance, company dispatch identity, currency, security, calling, AI, and system controls."
        actions={
          <div className="flex items-center gap-2">
            <Link to="/super/integrations">
              <Button type="button" size="sm" variant="outline" className="gap-1.5">
                <i className="ph ph-plugs-connected" />
                App Integrations
              </Button>
            </Link>
            <Link to="/super/media">
              <Button type="button" size="sm" variant="outline" className="gap-1.5">
                <i className="ph ph-images" />
                Media Gallery
              </Button>
            </Link>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()} className="gap-1.5">
              <i className="ph ph-arrows-clockwise" />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={handleSave}
              className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              <i className={saveMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
              Save All Changes
            </Button>
          </div>
        }
      />

      {isSettingsError && (
        <Card className="p-4 border-destructive/40 bg-destructive/5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-destructive">
            <AlertTriangle className="size-4 shrink-0" />
            <span>Failed to load platform settings: {(settingsError as any)?.message || "Request failed."}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()} className="min-h-11 shrink-0">
            Retry
          </Button>
        </Card>
      )}

      {isLoading ? (
        <div className="p-16 text-center text-muted-foreground text-xs">
          <i className="ph ph-spinner-gap animate-spin text-2xl text-primary block mx-auto mb-2" />
          Loading platform settings from database...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Sidebar Navigation (1:1 Tenant Settings UI, cleanly grouped) */}
          <aside className="lg:col-span-3 lg:sticky lg:top-20">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-2 space-y-2.5 max-h-[calc(100vh-6rem)] overflow-y-auto">
                {SUPER_NAV_GROUPS.map((group) => (
                  <div key={group.groupLabel} className="space-y-0.5">
                    <div className="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/75">
                      {group.groupLabel}
                    </div>
                    {group.items.map((item) => {
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => scrollToSection(item.id)}
                          className={cn(
                            "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer",
                            active
                              ? "bg-muted text-foreground font-semibold"
                              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                          )}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <i className={cn("ph text-base shrink-0", item.icon)} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] px-1.5 py-0 h-4 shrink-0",
                                item.id === "system"
                                  ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                                  : item.badge === "Live"
                                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                    : "bg-amber-500/10 text-amber-600 border-amber-500/20",
                              )}
                            >
                              {item.badge}
                            </Badge>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </CardContent>
            </Card>
          </aside>

          {/* Right Stacked Settings Cards (1:1 Tenant Settings UI) */}
          <div className="lg:col-span-9 space-y-6">
            {/* SECTION: BRAND SETTINGS */}
            <Card id="settings-section-branding" className="border border-border/80 rounded-xl bg-card shadow-xs scroll-mt-20">
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-4">
                  <div className="flex items-start gap-2.5">
                    <i className="ph ph-palette text-xl text-primary mt-0.5 shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-foreground">Brand Settings</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Customize platform light/dark logos, favicon, primary accent theme color, and footer identity.</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={handleSave}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
                  >
                    <i className={saveMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                    Save Changes
                  </Button>
                </div>
                <div className="grid gap-5 xl:grid-cols-12 items-start">
            {/* Left 8 Columns: Logos, Theme/Color/Navbar Controls & Identity */}
            <div className="xl:col-span-8 space-y-5 min-w-0">
              {/* Logos Section */}
              <div className="space-y-3.5 min-w-0">
                <div>
                  <h3 className="font-bold text-sm flex items-center gap-2 text-foreground">
                    <ImageIcon className="size-4 text-primary shrink-0" /> Logos &amp; Favicon
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    Upload brand assets with instant preview and direct storage in the Media Library.
                  </p>
                </div>

                {/* Logos: equal-height side-by-side cards with zero overflow, Favicon full-width below */}
                <div className="grid gap-4 md:grid-cols-2 items-stretch">
                  <MediaImageUploader
                    label="Light Mode Logo"
                    description="Displayed on white/light surfaces."
                    currentUrl={form.logoLightUrl}
                    currentMediaId={form.logoLightId}
                    previewBg="light"
                    recommendedDims="240×60px PNG/SVG transparent"
                    onUploaded={({ id, url }) => {
                      setForm((prev) => ({
                        ...prev,
                        logoLightId: id,
                        logoLightUrl: url,
                      }));
                    }}
                    onRemove={() => {
                      setForm((prev) => ({
                        ...prev,
                        logoLightId: null,
                        logoLightUrl: "",
                      }));
                    }}
                  />

                  <MediaImageUploader
                    label="Dark Mode Logo"
                    description="Displayed on dark or colored sidebars & headers."
                    currentUrl={form.logoDarkUrl}
                    currentMediaId={form.logoDarkId}
                    previewBg="dark"
                    recommendedDims="240×60px PNG/SVG light lettering"
                    onUploaded={({ id, url }) => {
                      setForm((prev) => ({
                        ...prev,
                        logoDarkId: id,
                        logoDarkUrl: url,
                      }));
                    }}
                    onRemove={() => {
                      setForm((prev) => ({
                        ...prev,
                        logoDarkId: null,
                        logoDarkUrl: "",
                      }));
                    }}
                  />
                </div>

                <MediaImageUploader
                  label="Browser Favicon Icon"
                  description="Browser tab icon. Applied immediately on upload."
                  currentUrl={form.faviconUrl}
                  currentMediaId={form.faviconId}
                  previewBg="checker"
                  recommendedDims="32×32 or 64×64 PNG or ICO"
                  onUploaded={({ id, url }) => {
                    setForm((prev) => ({
                      ...prev,
                      faviconId: id,
                      faviconUrl: url,
                    }));
                    let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
                    if (link) link.href = url;
                  }}
                  onRemove={() => {
                    setForm((prev) => ({
                      ...prev,
                      faviconId: null,
                      faviconUrl: "",
                    }));
                  }}
                />
              </div>

              {/* Theme, Color Switch, Navbar & Sidebar Appearance Controls */}
              <Card className="p-5 border border-border/80 shadow-xs space-y-5 min-w-0">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <div>
                    <h3 className="font-bold text-sm flex items-center gap-2 text-foreground">
                      <Palette className="size-4 text-primary shrink-0" /> Theme Color, Navbar &amp; Sidebar Style
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Changes preview live across the entire console. Click Save Changes to persist as platform default.
                    </p>
                  </div>
                  <Badge variant="soft" className="text-[10px] shrink-0">Live Controls</Badge>
                </div>

                {/* 1. Primary Theme Accent Color */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Primary Theme Accent Color</Label>
                    <span className="text-[11px] font-mono text-muted-foreground uppercase">{form.primaryThemeColor}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { name: "Master Orange", hex: "#FF6B00" },
                      { name: "Royal Blue", hex: "#2563EB" },
                      { name: "Emerald Green", hex: "#10B981" },
                      { name: "Purple Indigo", hex: "#6366F1" },
                      { name: "Rose Ruby", hex: "#E11D48" },
                      { name: "Amber Gold", hex: "#F59E0B" },
                      { name: "Cyan Teal", hex: "#06B6D4" },
                    ].map((swatch) => {
                      const active = String(form?.primaryThemeColor || "#FF6B00").toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          data-testid={`super-color-swatch-${swatch.hex.replace('#', '')}`}
                          onClick={() => updateAppearanceLive({ primaryThemeColor: swatch.hex })}
                          className={cn(
                            "size-8 rounded-lg transition-all border flex items-center justify-center cursor-pointer",
                            active
                              ? "ring-2 ring-foreground ring-offset-2 scale-105 shadow-sm"
                              : "opacity-85 hover:opacity-100 hover:scale-105 border-border"
                          )}
                          style={{ backgroundColor: swatch.hex }}
                          title={swatch.name}
                          aria-label={`Select ${swatch.name} (${swatch.hex})`}
                        >
                          {active && <Check className="size-4 text-white drop-shadow-xs" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <input
                      type="color"
                      aria-label="Custom Primary Color Picker"
                      value={/^#[0-9a-fA-F]{6}$/.test(form.primaryThemeColor) ? form.primaryThemeColor : "#2563EB"}
                      onChange={(e) => updateAppearanceLive({ primaryThemeColor: e.target.value })}
                      className="size-9 rounded-lg cursor-pointer border p-0.5 bg-background shadow-xs shrink-0"
                    
  id="page-field-1"
  name="page-field-1" />
                    <Input
                      value={form.primaryThemeColor}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim())) {
                          updateAppearanceLive({ primaryThemeColor: val.trim() });
                        } else {
                          setForm((prev) => ({ ...prev, primaryThemeColor: val }));
                        }
                      }}
                      placeholder="#FF6B00"
                      className="text-xs font-mono max-w-[140px] h-9"
                    
  id="page-primarythemecolor"
  name="page-primarythemecolor"
  aria-label="Primary Theme Color" />
                  </div>
                </div>

                {/* 2. Top Navbar Style */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-browsers text-sm text-primary" />
                    Top Navbar Style
                  </Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { value: "default" as const, label: "Glass" },
                      { value: "solid" as const, label: "Solid" },
                      { value: "colored" as const, label: "Colored" },
                      { value: "dark" as const, label: "Dark" },
                    ].map((n) => {
                      const active = (form.navbarStyle || "default") === n.value;
                      return (
                        <button
                          key={n.value}
                          type="button"
                          data-testid={`super-navbar-style-${n.value}`}
                          onClick={() => updateAppearanceLive({ navbarStyle: n.value })}
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{n.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Workspace Layout / Navigation Mode */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-layout text-sm text-primary" />
                    Navigation Layout Mode
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: "full-width" as const, label: "Full Width" },
                      { value: "mini" as const, label: "Mini" },
                      { value: "hoverview" as const, label: "Hover View" },
                      { value: "hidden" as const, label: "Hidden" },
                      { value: "rtl" as const, label: "RTL" },
                    ].map((m) => {
                      const active = (form.layoutMode || "full-width") === m.value;
                      return (
                        <button
                          key={m.value}
                          type="button"
                          data-testid={`super-layout-mode-${m.value}`}
                          onClick={() =>
                            updateAppearanceLive({
                              layoutMode: m.value,
                              layoutDirection: m.value === "rtl" ? "rtl" : "ltr",
                            })
                          }
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{m.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Sidebar Variant */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-sidebar text-sm text-primary" />
                    Sidebar Variant
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: "inset" as const, label: "Inset" },
                      { value: "floating" as const, label: "Floating" },
                      { value: "minimal" as const, label: "Minimal" },
                    ].map((v) => {
                      const active = (form.sidebarVariant || "inset") === v.value;
                      return (
                        <button
                          key={v.value}
                          type="button"
                          data-testid={`super-sidebar-variant-${v.value}`}
                          onClick={() => updateAppearanceLive({ sidebarVariant: v.value })}
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{v.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5. Sidebar Style */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-paint-brush-broad text-sm text-primary" />
                    Sidebar Style
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: "plain" as const, label: "Plain" },
                      { value: "colored" as const, label: "Colored" },
                      { value: "gradient" as const, label: "Gradient" },
                    ].map((s) => {
                      const active = (form.sidebarStyle || "plain") === s.value;
                      return (
                        <button
                          key={s.value}
                          type="button"
                          data-testid={`super-sidebar-style-${s.value}`}
                          onClick={() => updateAppearanceLive({ sidebarStyle: s.value })}
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{s.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Theme Mode */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-moon text-sm text-primary" />
                    Theme Mode
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: "light" as const, label: "Light" },
                      { value: "dark" as const, label: "Dark" },
                      { value: "system" as const, label: "System" },
                    ].map((t) => {
                      const active = (form.themeMode || "light") === t.value;
                      return (
                        <button
                          key={t.value}
                          type="button"
                          data-testid={`super-theme-mode-${t.value}`}
                          onClick={() => updateAppearanceLive({ themeMode: t.value })}
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{t.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 7. Layout Direction */}
                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <i className="ph ph-text-align-left text-sm text-primary" />
                    Layout Direction
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: "ltr" as const, label: "Left-to-Right (LTR)" },
                      { value: "rtl" as const, label: "Right-to-Left (RTL)" },
                    ].map((d) => {
                      const active = (form.layoutDirection || "ltr") === d.value;
                      return (
                        <button
                          key={d.value}
                          type="button"
                          data-testid={`super-layout-dir-${d.value}`}
                          onClick={() => updateAppearanceLive({ layoutDirection: d.value })}
                          className={cn(
                            "h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:bg-muted/50"
                          )}
                        >
                          <span>{d.label}</span>
                          {active && <Check className="size-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>

              {/* Platform Identity, Footer & Social Section */}
              <Card className="p-5 border border-border/80 shadow-xs space-y-4 min-w-0">
                <h3 className="font-bold text-sm border-b border-border/60 pb-2.5 flex items-center gap-2 text-foreground">
                  <Type className="size-4 text-primary shrink-0" /> Platform Identity, Footer &amp; Social Links
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Application Display Name</Label>
                    <Input
                      value={form.appName}
                      onChange={(e) => setForm({ ...form, appName: e.target.value })}
                      placeholder="e.g. Master HRMS"
                      className="text-xs h-9"
                    
  id="page-appname"
  name="page-appname"
  aria-label="App Name" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">System Support Email</Label>
                    <Input
                      type="email"
                      value={form.supportEmail}
                      onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                      placeholder="support@company.com"
                      className="text-xs h-9"
                    
  id="page-supportemail"
  name="page-supportemail"
  aria-label="Support Email" />
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-border/60">
                  <Label className="text-xs font-semibold">Footer Copyright Text</Label>
                  <Input
                    value={form.footerText || ""}
                    onChange={(e) => setForm({ ...form, footerText: e.target.value })}
                    placeholder="© 2026 MasterHRMS by Webfamily Tech Solutions. All rights reserved."
                    className="text-xs"
                  
  id="page-footertext"
  name="page-footertext"
  aria-label="Footer Text" />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Public Website Footer Tagline</Label>
                  <Textarea
                    rows={2}
                    value={form.footerTagline || ""}
                    onChange={(e) => setForm({ ...form, footerTagline: e.target.value })}
                    placeholder="Enterprise HRMS, India Statutory Payroll, Biometric Attendance & Employee Self-Service..."
                    className="text-xs resize-none"
                  
  id="page-footertagline"
  name="page-footertagline"
  aria-label="Footer Tagline" />
                </div>

                <div className="space-y-3 pt-3 border-t">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <i className="ph-duotone ph-share-network text-primary text-sm" />
                        Public Footer Social Media Links
                      </Label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Links saved here appear directly in the public website Footer. Leave any URL blank to hide that icon.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">LinkedIn URL</Label>
                      <Input
                        value={form.socialLinkedin ?? ""}
                        onChange={(e) => setForm({ ...form, socialLinkedin: e.target.value })}
                        placeholder="https://www.linkedin.com/company/masterhrms"
                        className="text-xs h-8"
                      
  id="page-sociallinkedin"
  name="page-sociallinkedin"
  aria-label="Social Linkedin" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">X (Twitter) URL</Label>
                      <Input
                        value={form.socialTwitter ?? ""}
                        onChange={(e) => setForm({ ...form, socialTwitter: e.target.value })}
                        placeholder="https://x.com/masterhrms"
                        className="text-xs h-8"
                      
  id="page-socialtwitter"
  name="page-socialtwitter"
  aria-label="Social Twitter" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">YouTube URL</Label>
                      <Input
                        value={form.socialYoutube ?? ""}
                        onChange={(e) => setForm({ ...form, socialYoutube: e.target.value })}
                        placeholder="https://www.youtube.com/@masterhrms"
                        className="text-xs h-8"
                      
  id="page-socialyoutube"
  name="page-socialyoutube"
  aria-label="Social Youtube" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">Instagram URL</Label>
                      <Input
                        value={form.socialInstagram ?? ""}
                        onChange={(e) => setForm({ ...form, socialInstagram: e.target.value })}
                        placeholder="https://www.instagram.com/masterhrms"
                        className="text-xs h-8"
                      
  id="page-socialinstagram"
  name="page-socialinstagram"
  aria-label="Social Instagram" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">Facebook URL</Label>
                      <Input
                        value={form.socialFacebook ?? ""}
                        onChange={(e) => setForm({ ...form, socialFacebook: e.target.value })}
                        placeholder="https://www.facebook.com/masterhrms"
                        className="text-xs h-8"
                      
  id="page-socialfacebook"
  name="page-socialfacebook"
  aria-label="Social Facebook" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium">GitHub URL (Optional)</Label>
                      <Input
                        value={form.socialGithub ?? ""}
                        onChange={(e) => setForm({ ...form, socialGithub: e.target.value })}
                        placeholder="https://github.com/masterhrms"
                        className="text-xs h-8"
                      
  id="page-socialgithub"
  name="page-socialgithub"
  aria-label="Social Github" />
                    </div>
                  </div>
                </div>
              </Card>
            </div>

            {/* Right 4 Columns: Interactive Live Preview Dock */}
            <div className="xl:col-span-4 min-w-0">
              <LivePreviewDock
                appName={form.appName}
                primaryColor={form.primaryThemeColor}
                logoLightUrl={form.logoLightUrl}
                logoDarkUrl={form.logoDarkUrl}
                footerText={form.footerText}
                sidebarStyle={form.sidebarStyle}
                navbarStyle={form.navbarStyle}
                layoutMode={form.layoutMode}
                themeMode={form.themeMode}
              />
            </div>
          </div>
              </CardContent>
            </Card>

            {/* SECTION: COMPANY & DISPATCH SETTINGS */}
            <Card id="settings-section-addresses" className="border border-border/80 rounded-xl bg-card shadow-xs scroll-mt-20">
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-4">
                  <div className="flex items-start gap-2.5">
                    <i className="ph ph-buildings text-xl text-primary mt-0.5 shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-foreground">Company & Dispatch Settings</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Authoritative platform legal name, GSTIN, billing contact, and origin dispatch address.</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={handleSave}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
                  >
                    <i className={saveMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                    Save Changes
                  </Button>
                </div>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-card border shadow-xs">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                  <Building2 className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Dispatch & Invoicing Addresses
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Clear visual separation between Platform Origin (From Address) and Workspace Destination (To Address).
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12 items-start">
            {/* LEFT 6 COLS: FROM ADDRESS (PLATFORM / SUPER ADMIN) */}
            <div className="lg:col-span-6 space-y-6">
              <Card className="p-6 border shadow-xs space-y-5 bg-card">
                <div className="flex items-center justify-between border-b pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                        From Address
                      </span>
                      <h4 className="font-bold text-sm text-foreground">Platform / Service Provider</h4>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Authoritative legal identity of the SaaS platform used on commercial invoices and outgoing dispatch.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSave}
                    disabled={saveMutation.isPending}
                    className="gap-1.5 text-xs font-semibold h-8"
                  >
                    {saveMutation.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Save className="size-3.5 text-primary" />
                    )}
                    Save Platform Address
                  </Button>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Platform Legal Entity Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      data-testid="super-company-legal-name"
                      value={form.platformLegalName || ""}
                      onChange={(e) => {
                        setForm({ ...form, platformLegalName: e.target.value });
                        if (companyErrors.platformLegalName) {
                          setCompanyErrors((p) => ({ ...p, platformLegalName: "" }));
                        }
                      }}
                      placeholder="e.g. Master ERP Technologies Private Limited"
                      className={cn("text-xs font-medium h-9", companyErrors.platformLegalName && "border-rose-500 focus-visible:ring-rose-500/30")}
                    
  id="page-platformlegalname"
  name="page-platformlegalname"
  aria-label="Platform Legal Name" />
                    {companyErrors.platformLegalName && (
                      <p className="text-[11px] text-rose-600 font-medium">{companyErrors.platformLegalName}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Registered Street Address</Label>
                    <Textarea
                      value={form.platformAddress || ""}
                      onChange={(e) => setForm({ ...form, platformAddress: e.target.value })}
                      placeholder="e.g. DLF Cyber City, Tower B, 8th Floor, DLF Phase 2"
                      rows={2}
                      className="text-xs"
                    
  id="page-platformaddress"
  name="page-platformaddress"
  aria-label="Platform Address" />
                  </div>

                  {/* Country (Dropdown with Flag) & State / Province */}
                  <div className="grid sm:grid-cols-2 gap-3" data-no-translate="true">
                    <div className="space-y-1.5 min-w-0">
                      <Label className="text-xs font-semibold">Country</Label>
                      <Select
                        value={selectedPlatformCountry.code}
                        onValueChange={(code) => {
                          const nextCountry = getCountryByCode(code);
                          const currentPincode = String(form.platformPostalCode || "").replace(/\D/g, "");
                          const maxZip = nextCountry.zipMax ?? 10;
                          setForm({
                            ...form,
                            platformCountryCode: nextCountry.code,
                            platformCountry: nextCountry.name,
                            platformState: nextCountry.states.includes(form.platformState || "")
                              ? form.platformState
                              : "",
                            platformPostalCode: currentPincode.slice(0, maxZip),
                            platformPhoneCountryCode: nextCountry.code,
                            platformPhoneDialCode: nextCountry.dialCode,
                          });
                          setCompanyErrors((p) => ({
                            ...p,
                            platformPostalCode: "",
                            platformPhone: "",
                            platformGstin: "",
                          }));
                        }}
                      >
                        <SelectTrigger
                          data-testid="super-company-country-select"
                          className="h-9 text-xs font-medium w-full min-w-0 overflow-hidden"
                        >
                          <SelectValue>
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <img
                                src={`/assets/img/flags/${String(selectedPlatformCountry?.code || "IN").toLowerCase()}.svg`}
                                alt={selectedPlatformCountry.name}
                                className="w-5 h-3.5 rounded-[2px] object-cover border border-border/50 shrink-0"
                              />
                              <span className="truncate">{selectedPlatformCountry.name}</span>
                            </span>
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {COUNTRY_OPTIONS.map((c) => (
                            <SelectItem key={c.code} value={c.code}>
                              <span className="inline-flex items-center gap-2">
                                <img
                                  src={`/assets/img/flags/${String(c?.code || "IN").toLowerCase()}.svg`}
                                  alt={c.name}
                                  className="w-5 h-3.5 rounded-[2px] object-cover border border-border/50 shrink-0"
                                />
                                <span className="font-medium">{c.name}</span>
                                <span className="text-[11px] text-muted-foreground font-mono">{c.dialCode}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <Label className="text-xs font-semibold">State / Province</Label>
                      {selectedPlatformCountry.states.length > 0 ? (
                        <Select
                          value={form.platformState || "__none__"}
                          onValueChange={(v) =>
                            setForm({ ...form, platformState: v === "__none__" ? "" : v })
                          }
                        >
                          <SelectTrigger
                            data-testid="super-company-state-select"
                            className="h-9 text-xs font-medium w-full min-w-0 overflow-hidden [&>span]:truncate"
                          >
                            <SelectValue placeholder={`Select state in ${selectedPlatformCountry.name}`} />
                          </SelectTrigger>
                          <SelectContent className="max-h-72">
                            <SelectItem value="__none__">Select State / Province</SelectItem>
                            {form.platformState &&
                              !selectedPlatformCountry.states.includes(form.platformState) && (
                                <SelectItem value={form.platformState}>{form.platformState}</SelectItem>
                              )}
                            {selectedPlatformCountry.states.map((st) => (
                              <SelectItem key={st} value={st}>
                                {st}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          value={form.platformState || ""}
                          onChange={(e) => setForm({ ...form, platformState: e.target.value })}
                          placeholder="Enter state or province"
                          className="text-xs h-9"
                        
  id="page-platformstate"
  name="page-platformstate"
  aria-label="Platform State" />
                      )}
                    </div>
                  </div>

                  {/* City & Postal / PIN Code (Numbers Only) */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <Label className="text-xs font-semibold">City</Label>
                      <Input
                        value={form.platformCity || ""}
                        onChange={(e) => setForm({ ...form, platformCity: e.target.value })}
                        placeholder="e.g. Gurugram"
                        className="text-xs h-9"
                      
  id="page-platformcity"
  name="page-platformcity"
  aria-label="Platform City" />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <Label className="text-xs font-semibold">Postal / PIN Code</Label>
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                          {selectedPlatformCountry.zipMin === selectedPlatformCountry.zipMax
                            ? `${selectedPlatformCountry.zipMin} digits`
                            : `${selectedPlatformCountry.zipMin ?? 4}–${selectedPlatformCountry.zipMax ?? 10} digits`}
                        </span>
                      </div>
                      <Input
                        data-testid="super-company-pincode"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={selectedPlatformCountry.zipMax ?? 10}
                        value={form.platformPostalCode || ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const hasNonDigits = /\D/.test(raw);
                          const digitsOnly = raw.replace(/\D/g, "").slice(0, selectedPlatformCountry.zipMax ?? 10);
                          setForm({ ...form, platformPostalCode: digitsOnly });
                          if (hasNonDigits) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPostalCode: "Postal / PIN Code must contain numbers only.",
                            }));
                          } else {
                            setCompanyErrors((p) => ({ ...p, platformPostalCode: "" }));
                          }
                        }}
                        onBlur={() => {
                          const val = String(form.platformPostalCode || "").trim();
                          if (!val) {
                            setCompanyErrors((p) => ({ ...p, platformPostalCode: "" }));
                            return;
                          }
                          const minZ = selectedPlatformCountry.zipMin ?? 4;
                          const maxZ = selectedPlatformCountry.zipMax ?? 10;
                          if (!/^\d+$/.test(val)) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPostalCode: "Postal / PIN Code must contain numbers only.",
                            }));
                          } else if (val.length < minZ || val.length > maxZ) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPostalCode:
                                minZ === maxZ
                                  ? `Postal / PIN Code for ${selectedPlatformCountry.name} must be exactly ${minZ} digits.`
                                  : `Postal / PIN Code for ${selectedPlatformCountry.name} must be ${minZ}–${maxZ} digits.`,
                            }));
                          } else {
                            setCompanyErrors((p) => ({ ...p, platformPostalCode: "" }));
                          }
                        }}
                        placeholder={
                          selectedPlatformCountry.zipMin === selectedPlatformCountry.zipMax
                            ? `Numbers only (${selectedPlatformCountry.zipMin} digits)`
                            : "Numbers only (e.g. 122002)"
                        }
                        className={cn(
                          "text-xs h-9 font-mono",
                          companyErrors.platformPostalCode && "border-rose-500 focus-visible:ring-rose-500/30"
                        )}
                      
  id="page-platformpostalcode"
  name="page-platformpostalcode"
  aria-label="Platform Postal Code" />
                      {companyErrors.platformPostalCode && (
                        <p data-testid="super-company-pincode-error" className="text-[11px] text-rose-600 font-medium">
                          {companyErrors.platformPostalCode}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Platform GSTIN / Tax Registration */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Platform GSTIN / Tax Registration</Label>
                    <Input
                      data-testid="super-company-gstin"
                      maxLength={selectedPlatformCountry.code === "IN" ? 15 : 20}
                      value={form.platformGstin || ""}
                      onChange={(e) => {
                        setForm({ ...form, platformGstin: e.target.value.toUpperCase() });
                        if (companyErrors.platformGstin) {
                          setCompanyErrors((p) => ({ ...p, platformGstin: "" }));
                        }
                      }}
                      placeholder={
                        selectedPlatformCountry.code === "IN"
                          ? "e.g. 06AAACM1234F1Z8 (15-char GSTIN)"
                          : "Enter Tax / VAT / EIN Registration ID"
                      }
                      className={cn(
                        "text-xs h-9 uppercase tracking-wider font-mono",
                        companyErrors.platformGstin && "border-rose-500 focus-visible:ring-rose-500/30"
                      )}
                    
  id="page-platformgstin"
  name="page-platformgstin"
  aria-label="Platform Gstin" />
                    {companyErrors.platformGstin && (
                      <p className="text-[11px] text-rose-600 font-medium">{companyErrors.platformGstin}</p>
                    )}
                  </div>

                  {/* Official Support Email */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Official Support Email</Label>
                    <Input
                      data-testid="super-company-email"
                      type="email"
                      value={form.supportEmail || ""}
                      onChange={(e) => {
                        setForm({ ...form, supportEmail: e.target.value });
                        if (companyErrors.supportEmail) {
                          setCompanyErrors((p) => ({ ...p, supportEmail: "" }));
                        }
                      }}
                      onBlur={() => {
                        const val = String(form.supportEmail || "").trim();
                        if (val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
                          setCompanyErrors((p) => ({
                            ...p,
                            supportEmail: "Please enter a valid Official Support Email address.",
                          }));
                        } else {
                          setCompanyErrors((p) => ({ ...p, supportEmail: "" }));
                        }
                      }}
                      placeholder="support@masterhrms.com"
                      className={cn(
                        "text-xs h-9",
                        companyErrors.supportEmail && "border-rose-500 focus-visible:ring-rose-500/30"
                      )}
                    
  id="page-supportemail-2"
  name="page-supportemail-2"
  aria-label="Support Email" />
                    {companyErrors.supportEmail && (
                      <p className="text-[11px] text-rose-600 font-medium">{companyErrors.supportEmail}</p>
                    )}
                  </div>

                  {/* Support Contact Phone / Mobile Number (Country Flag Dial Code + Numbers Only) */}
                  <div className="space-y-1.5" data-no-translate="true">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-semibold">Support Contact Phone / Mobile Number</Label>
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {selectedPlatformPhoneCountry.phoneMin === selectedPlatformPhoneCountry.phoneMax
                          ? `Numbers only · ${selectedPlatformPhoneCountry.phoneMin} digits`
                          : `Numbers only · ${selectedPlatformPhoneCountry.phoneMin ?? 7}–${selectedPlatformPhoneCountry.phoneMax ?? 15} digits`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <Select
                        value={selectedPlatformPhoneCountry.code}
                        onValueChange={(code) => {
                          const nextPhoneCountry = getCountryByCode(code);
                          const currentDigits = String(form.platformPhone || "").replace(/\D/g, "");
                          setForm({
                            ...form,
                            platformPhoneCountryCode: nextPhoneCountry.code,
                            platformPhoneDialCode: nextPhoneCountry.dialCode,
                            platformPhone: currentDigits.slice(0, nextPhoneCountry.phoneMax ?? 15),
                          });
                          setCompanyErrors((p) => ({ ...p, platformPhone: "" }));
                        }}
                      >
                        <SelectTrigger
                          data-testid="super-company-phone-country-select"
                          className="h-9 w-[118px] shrink-0 text-xs font-medium px-2.5"
                        >
                          <SelectValue>
                            <span className="inline-flex items-center gap-1.5">
                              <img
                                src={`/assets/img/flags/${String(selectedPlatformPhoneCountry?.code || "IN").toLowerCase()}.svg`}
                                alt={selectedPlatformPhoneCountry.name}
                                className="w-4 h-3 rounded-[2px] object-cover border border-border/50 shrink-0"
                              />
                              <span className="font-mono">{selectedPlatformPhoneCountry.dialCode}</span>
                            </span>
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {COUNTRY_OPTIONS.map((c) => (
                            <SelectItem key={`super-dial-${c.code}`} value={c.code}>
                              <span className="inline-flex items-center gap-2">
                                <img
                                  src={`/assets/img/flags/${String(c?.code || "IN").toLowerCase()}.svg`}
                                  alt={c.name}
                                  className="w-5 h-3.5 rounded-[2px] object-cover border border-border/50 shrink-0"
                                />
                                <span className="font-semibold font-mono">{c.dialCode}</span>
                                <span className="text-muted-foreground truncate max-w-[130px]">{c.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        data-testid="super-company-phone"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={selectedPlatformPhoneCountry.phoneMax ?? 15}
                        value={form.platformPhone || ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const trimmed = raw.trim();
                          // Smart paste: if user pastes an international number starting with '+', auto-detect flag/dial code & extract local digits
                          if (trimmed.startsWith("+") && trimmed.length > 4 && /^[\+\d\s\-()]+$/.test(trimmed)) {
                            const parsed = parsePlatformPhone(trimmed, selectedPlatformPhoneCountry.code);
                            const matchedCountry = getCountryByCode(parsed.phoneCountryCode);
                            setForm({
                              ...form,
                              platformPhoneCountryCode: matchedCountry.code,
                              platformPhoneDialCode: matchedCountry.dialCode,
                              platformPhone: parsed.phoneDigits.slice(0, matchedCountry.phoneMax ?? 15),
                            });
                            setCompanyErrors((p) => ({ ...p, platformPhone: "" }));
                            return;
                          }
                          const hasNonDigits = /\D/.test(raw);
                          const digitsOnly = raw
                            .replace(/\D/g, "")
                            .slice(0, selectedPlatformPhoneCountry.phoneMax ?? 15);
                          setForm({ ...form, platformPhone: digitsOnly });
                          if (hasNonDigits) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPhone: "Mobile / Contact Phone must contain numbers only.",
                            }));
                          } else {
                            setCompanyErrors((p) => ({ ...p, platformPhone: "" }));
                          }
                        }}
                        onBlur={() => {
                          const val = String(form.platformPhone || "").trim();
                          if (!val) {
                            setCompanyErrors((p) => ({ ...p, platformPhone: "" }));
                            return;
                          }
                          const minP = selectedPlatformPhoneCountry.phoneMin ?? 7;
                          const maxP = selectedPlatformPhoneCountry.phoneMax ?? 15;
                          if (!/^\d+$/.test(val)) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPhone: "Mobile / Contact Phone must contain numbers only.",
                            }));
                          } else if (val.length < minP || val.length > maxP) {
                            setCompanyErrors((p) => ({
                              ...p,
                              platformPhone:
                                minP === maxP
                                  ? `Mobile number for ${selectedPlatformPhoneCountry.name} (${selectedPlatformPhoneCountry.dialCode}) must be exactly ${minP} digits.`
                                  : `Mobile number for ${selectedPlatformPhoneCountry.name} (${selectedPlatformPhoneCountry.dialCode}) must be ${minP}–${maxP} digits.`,
                            }));
                          } else {
                            setCompanyErrors((p) => ({ ...p, platformPhone: "" }));
                          }
                        }}
                        placeholder={`Enter ${selectedPlatformPhoneCountry.phoneMin ?? 10}-digit number`}
                        className={cn(
                          "text-xs h-9 flex-1 min-w-0 font-mono",
                          companyErrors.platformPhone && "border-rose-500 focus-visible:ring-rose-500/30"
                        )}
                      
  id="page-platformphone"
  name="page-platformphone"
  aria-label="Platform Phone" />
                    </div>
                    {companyErrors.platformPhone && (
                      <p data-testid="super-company-phone-error" className="text-[11px] text-rose-600 font-medium">
                        {companyErrors.platformPhone}
                      </p>
                    )}
                  </div>
                </div>

                {/* Live Preview Box for From Address */}
                <div className="p-4 rounded-xl border bg-muted/40 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground font-semibold">
                    <span className="flex items-center gap-1.5 text-foreground">
                      <FileText className="size-3.5 text-indigo-500" /> Letterhead / Dispatch Preview
                    </span>
                    <span className="text-[10px]">ORIGIN</span>
                  </div>
                  <div className="p-3 rounded-lg bg-card border text-xs space-y-1.5">
                    <div className="font-bold text-foreground">
                      {form.platformLegalName || form.appName || "Platform Legal Entity"}
                    </div>
                    <div className="text-muted-foreground text-[11px] leading-relaxed">
                      {form.platformAddress || "Platform Address Not Configured"}
                      {form.platformCity && `, ${form.platformCity}`}
                      {form.platformState && `, ${form.platformState}`}
                      {form.platformPostalCode && ` — ${form.platformPostalCode}`}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                      <img
                        src={`/assets/img/flags/${String(selectedPlatformCountry?.code || "IN").toLowerCase()}.svg`}
                        alt={selectedPlatformCountry.name}
                        className="w-4 h-3 rounded-[2px] object-cover border border-border/50 shrink-0"
                      />
                      <span>{selectedPlatformCountry.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground tabular-nums">
                      {form.platformGstin && (
                        <span>
                          <strong className="text-foreground">GSTIN:</strong> {form.platformGstin}
                        </span>
                      )}
                      {form.supportEmail && (
                        <span>
                          <strong className="text-foreground">Email:</strong> {form.supportEmail}
                        </span>
                      )}
                      {form.platformPhone && (
                        <span>
                          <strong className="text-foreground">Phone:</strong>{" "}
                          {selectedPlatformPhoneCountry.dialCode} {form.platformPhone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            </div>

            {/* RIGHT 6 COLS: TO ADDRESS (SELECTED WORKSPACE / TENANT) */}
            <div className="lg:col-span-6 space-y-6">
              <Card className="p-6 border shadow-xs space-y-5 bg-card">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                        To Address
                      </span>
                      <h4 className="font-bold text-sm text-foreground">Selected Workspace / Tenant</h4>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Normalized CompanyProfile & GST record consumed live from the selected tenant workspace.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => refetchTenantProfile()}
                      disabled={isRefetchingTenantProfile || !selectedTenantId}
                      className="gap-1.5 text-xs font-semibold h-8"
                      title="Refetch live tenant records from database"
                    >
                      <RefreshCw className={cn("size-3.5", (isRefetchingTenantProfile || isLoadingTenantProfile) && "animate-spin text-primary")} />
                      Refresh
                    </Button>
                    {selectedTenant && (
                      <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                        title="Open tenant workspace settings in new tab"
                      >
                        <a
                          href={getTenantWorkspaceUrl(selectedTenant, "/settings")}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Workspace Selection Toolbar */}
                <div className="space-y-2 p-3.5 rounded-xl border bg-secondary/30">
                  <Label className="text-xs font-semibold flex items-center justify-between">
                    <span>Select Workspace Tenant</span>
                    {isLoadingTenants && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Loader2 className="size-3 animate-spin" /> Loading workspaces...
                      </span>
                    )}
                  </Label>
                  <Select value={selectedTenantId} onValueChange={setSelectedTenantId}>
                    <SelectTrigger className="h-9 text-xs bg-background w-full min-w-0 overflow-hidden [&>span]:truncate">
                      <SelectValue placeholder="Choose a tenant workspace..." />
                    </SelectTrigger>
                    <SelectContent className="max-w-[360px]">
                      {tenants.map((t: any) => (
                        <SelectItem key={t.id} value={t.id}>
                          <div className="flex items-center gap-1.5 min-w-0 max-w-[300px]">
                            <span className="font-semibold truncate">{t.name}</span>
                            <span className="text-muted-foreground text-[11px] truncate shrink">
                              ({t.slug})
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Tenant Address Display State Machine */}
                {isLoadingTenantProfile ? (
                  <div className="flex flex-col items-center justify-center p-10 space-y-3 bg-muted/20 rounded-xl border">
                    <Loader2 className="size-6 animate-spin text-primary" />
                    <p className="text-xs text-muted-foreground font-medium">
                      Fetching authoritative CompanyProfile & GST statutory records...
                    </p>
                  </div>
                ) : !selectedTenantId ? (
                  <div className="p-8 text-center space-y-2 border border-dashed rounded-xl bg-muted/10">
                    <Building2 className="size-8 mx-auto text-muted-foreground/40" />
                    <p className="text-xs font-medium text-muted-foreground">
                      No tenant selected. Select a workspace from the dropdown above.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Legal Corporate Identity Card */}
                    <div className="p-4 rounded-xl border bg-card space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-muted-foreground uppercase">
                            Legal Entity Name
                          </div>
                          <div className="text-sm font-bold text-foreground">
                            {tenantCompanyProfile?.legalName || selectedTenant?.name || "Workspace Profile"}
                          </div>
                          {tenantCompanyProfile?.tradeName && (
                            <div className="text-xs text-muted-foreground mt-0.5">
                              Trade Name: <span className="text-foreground font-medium">{tenantCompanyProfile.tradeName}</span>
                            </div>
                          )}
                        </div>

                        <Badge variant="outline"className="text-[10px] uppercase bg-muted">
                          {tenantCompanyProfile?.constitutionOfBusiness
                            ? tenantCompanyProfile.constitutionOfBusiness.replace(/_/g, " ")
                            : "Private Limited"}
                        </Badge>
                      </div>

                      {/* PAN, TAN, CIN Identification */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t text-xs">
                        <div className="space-y-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase block">PAN</span>
                          <span className="font-bold text-[11px]">
                            {tenantCompanyProfile?.pan || "—"}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase block">TAN</span>
                          <span className="font-bold text-[11px]">
                            {tenantCompanyProfile?.tan || "—"}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          <span className="text-[10px] text-muted-foreground uppercase block">CIN</span>
                          <span className="font-bold text-[11px] truncate block"title={tenantCompanyProfile?.cin ||"—"}>
                            {tenantCompanyProfile?.cin || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Registered Office Address */}
                    <div className="p-4 rounded-xl border bg-card space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                        <MapPin className="size-3.5 text-emerald-600" />
                        <span>Registered Office Address</span>
                      </div>
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        {(tenantCompanyProfile?.registeredAddress || tenantCompanyProfile?.registeredAddressLine1) ? (
                          <>
                            <div>{tenantCompanyProfile.registeredAddress || tenantCompanyProfile.registeredAddressLine1}</div>
                            {tenantCompanyProfile.registeredAddressLine2 && (
                              <div>{tenantCompanyProfile.registeredAddressLine2}</div>
                            )}
                            <div>
                              {tenantCompanyProfile.registeredCity}, {tenantCompanyProfile.registeredState}{" "}
                              {tenantCompanyProfile.registeredPostalCode}
                            </div>
                            <div>{tenantCompanyProfile.registeredCountry || "India"}</div>
                          </>
                        ) : (
                          <span className="italic">No registered address specified by tenant yet.</span>
                        )}
                      </div>
                    </div>

                    {/* Billing Address */}
                    <div className="p-4 rounded-xl border bg-card space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Building className="size-3.5 text-blue-600" />
                          <span>Billing Address</span>
                        </div>
                        {(tenantCompanyProfile?.sameAsRegistered || tenantCompanyProfile?.sameAsRegisteredAddress) && (
                          <Badge variant="outline" className="text-[9px] bg-blue-500/10 text-blue-600 border-blue-500/20 font-medium">
                            Identical to Registered Office
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        {(tenantCompanyProfile?.sameAsRegistered || tenantCompanyProfile?.sameAsRegisteredAddress) ? (
                          <div>
                            {tenantCompanyProfile.registeredAddress || tenantCompanyProfile.registeredAddressLine1}, {tenantCompanyProfile.registeredCity},{" "}
                            {tenantCompanyProfile.registeredState} {tenantCompanyProfile.registeredPostalCode}
                          </div>
                        ) : (tenantCompanyProfile?.billingAddress || tenantCompanyProfile?.billingAddressLine1) ? (
                          <>
                            <div>{tenantCompanyProfile.billingAddress || tenantCompanyProfile.billingAddressLine1}</div>
                            {tenantCompanyProfile.billingAddressLine2 && (
                              <div>{tenantCompanyProfile.billingAddressLine2}</div>
                            )}
                            <div>
                              {tenantCompanyProfile.billingCity}, {tenantCompanyProfile.billingState}{" "}
                              {tenantCompanyProfile.billingPostalCode}
                            </div>
                            <div>{tenantCompanyProfile.billingCountry || "India"}</div>
                          </>
                        ) : (
                          <span className="italic">Defaulting to registered office address.</span>
                        )}
                      </div>
                    </div>

                    {/* Statutory GST Registration */}
                    <div className="p-4 rounded-xl border bg-card space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                          <span>GST Registration (Statutory)</span>
                        </span>
                        {tenantGstRegistration?.status === "ACTIVE" ? (
                          <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                            Active GSTIN
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            {tenantGstRegistration ? "Inactive" : "Unregistered"}
                          </Badge>
                        )}
                      </div>

                      {tenantGstRegistration ? (
                        <div className="space-y-2">
                          <div className="p-2.5 rounded-lg bg-muted/40 border tabular-nums text-xs flex items-center justify-between">
                            <span className="font-bold text-foreground tracking-wider">
                              {tenantGstRegistration.gstin}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {tenantGstRegistration.state} ({tenantGstRegistration.stateCode || tenantGstRegistration.gstin?.substring(0, 2)})
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>
                              Filing Preference: <strong className="text-foreground">{tenantGstRegistration.filingFrequency || "MONTHLY"}</strong>
                            </span>
                            <span>
                              Type: <strong className="text-foreground">{tenantGstRegistration.registrationType || "REGULAR"}</strong>
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400">
                          Tenant has no active GSTIN registered. B2C or Composition scheme applies.
                        </div>
                      )}
                    </div>

                    {/* Immutability & Authority Guard Notice */}
                    <div className="p-3 rounded-xl bg-muted/40 border text-[11px] text-muted-foreground flex items-start gap-2 leading-relaxed">
                      <ShieldCheck className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-foreground">Authoritative Data Isolation:</strong> This CompanyProfile is owned exclusively by the tenant at{" "}
                        <span className="text-[10px] text-foreground">
                          {getTenantWorkspaceUrl(selectedTenant, "/settings")}
                        </span>
                        . Super Admin consumes this record in read-only mode to prevent configuration drift.
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </div>
              </CardContent>
            </Card>

            {/* SECTION: CURRENCY & LOCALE SETTINGS */}
            <Card id="settings-section-currency" className="border border-border/80 rounded-xl bg-card shadow-xs scroll-mt-20">
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-4">
                  <div className="flex items-start gap-2.5">
                    <i className="ph ph-currency-inr text-xl text-primary mt-0.5 shrink-0" />
                    <div>
                      <h2 className="text-base font-bold text-foreground">Currency & Locale Settings</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Configure master currency code, symbol formatting, date/time preferences, and security.</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saveMutation.isPending}
                    onClick={handleSave}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
                  >
                    <i className={saveMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                    Save Changes
                  </Button>
                </div>
                <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 7 Columns: Currency & Live Preview */}
            <div className="lg:col-span-7 space-y-6">
              <Card className="p-6 border shadow-xs space-y-6">
                <div className="flex items-center justify-between border-b pb-4">
                  <div>
                    <h3 className="font-bold text-base flex items-center gap-2">
                      <Coins className="size-5 text-amber-500" /> Currency Settings
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Configure how currency values are displayed throughout the entire application
                      & CMS.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSave}
                    className="gap-1.5 text-xs font-semibold"
                  >
                    <Save className="size-3.5" /> Save Changes
                  </Button>
                </div>

                {/* Live Currency Preview Card */}
                <div className="p-5 rounded-2xl border bg-gradient-to-br from-amber-500/10 via-card to-primary/10 border-amber-500/30 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] tabular-nums uppercase tracking-wider text-muted-foreground font-bold">
                      Currency Preview
                    </div>
                    <div className="text-3xl font-bold tabular-nums text-foreground mt-1">
                      {liveSampleAmount}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {form.defaultCurrency} ({form.currencySymbol}) ·{" "}
                      {form.symbolPosition === "before" ? "Symbol Before" : "Symbol After"}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResetCurrencySettings}
                    className="gap-1.5 text-xs"
                  >
                    <RotateCcw className="size-3.5" /> Reset Defaults
                  </Button>
                </div>

                {/* Form Controls */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Default Currency</Label>
                    <Select value={form.defaultCurrency} onValueChange={handleCurrencyChange}>
                      <SelectTrigger className="h-10 text-xs w-full min-w-0 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INR">₹ · INR — Indian Rupee</SelectItem>
                        <SelectItem value="USD">$ · USD — US Dollar</SelectItem>
                        <SelectItem value="EUR">€ · EUR — Euro</SelectItem>
                        <SelectItem value="GBP">£ · GBP — British Pound</SelectItem>
                        <SelectItem value="AED">AED — UAE Dirham</SelectItem>
                        <SelectItem value="CAD">$ · CAD — Canadian Dollar</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Currency Symbol</Label>
                    <Input
                      value={form.currencySymbol}
                      onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                      className="text-xs h-10"
                    
  id="page-currencysymbol"
  name="page-currencysymbol"
  aria-label="Currency Symbol" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Decimal Places</Label>
                    <Select
                      value={String(form.decimalPlaces)}
                      onValueChange={(val) => setForm({ ...form, decimalPlaces: Number(val) })}
                    >
                      <SelectTrigger className="h-10 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2">2 (e.g., 1234.56)</SelectItem>
                        <SelectItem value="0">0 (e.g., 1235)</SelectItem>
                        <SelectItem value="3">3 (e.g., 1234.567)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Symbol Position</Label>
                    <Select
                      value={form.symbolPosition}
                      onValueChange={(val: any) => setForm({ ...form, symbolPosition: val })}
                    >
                      <SelectTrigger className="h-10 text-xs w-full min-w-0 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="before">Before ($100 / ₹100)</SelectItem>
                        <SelectItem value="after">After (100$ / 100₹)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Decimal Separator</Label>
                    <Select
                      value={form.decimalSeparator}
                      onValueChange={(val: any) => setForm({ ...form, decimalSeparator: val })}
                    >
                      <SelectTrigger className="h-10 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value=".">Dot (123.45)</SelectItem>
                        <SelectItem value=",">Comma (123,45)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Thousands Separator</Label>
                    <Select
                      value={form.thousandsSeparator}
                      onValueChange={(val: any) => setForm({ ...form, thousandsSeparator: val })}
                    >
                      <SelectTrigger className="h-10 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value=",">Comma (1,234.56)</SelectItem>
                        <SelectItem value=".">Dot (1.234,56)</SelectItem>
                        <SelectItem value=" ">Space (1 234.56)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t">
                  <div className="p-4 rounded-xl border bg-secondary/20 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-xs">Show Decimals</div>
                      <div className="text-[11px] text-muted-foreground">
                        Display decimal places in amounts
                      </div>
                    </div>
                    <Switch
                      checked={form.showDecimals}
                      onCheckedChange={(checked) => setForm({ ...form, showDecimals: checked })}
                    />
                  </div>

                  <div className="p-4 rounded-xl border bg-secondary/20 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-xs">Add Space</div>
                      <div className="text-[11px] text-muted-foreground">
                        Space between amount and symbol
                      </div>
                    </div>
                    <Switch
                      checked={form.addSpaceBetweenSymbol}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, addSpaceBetweenSymbol: checked })
                      }
                    />
                  </div>
                </div>
              </Card>
            </div>

            {/* Right 5 Columns: Localization & reCAPTCHA */}
            <div className="lg:col-span-5 space-y-6">
              {/* Default Language & Regional Formats */}
              <Card className="p-6 border shadow-xs space-y-4">
                <h3 className="font-bold text-sm border-b pb-2 flex items-center gap-2">
                  <Languages className="size-4 text-primary" /> Default Language & Formats
                </h3>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Default Language</Label>
                  <Select
                    value={form.defaultLanguage}
                    onValueChange={(val) => setForm({ ...form, defaultLanguage: val })}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="hi">Hindi (हिंदी)</SelectItem>
                      <SelectItem value="es">Spanish (Español)</SelectItem>
                      <SelectItem value="fr">French (Français)</SelectItem>
                      <SelectItem value="ar">Arabic (العربية - RTL)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Date Format</Label>
                  <Select
                    value={form.dateFormat}
                    onValueChange={(val) => setForm({ ...form, dateFormat: val })}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2024-01-15)</SelectItem>
                      <SelectItem value="DD/MM/YYYY">DD/MM/YYYY (15/01/2024)</SelectItem>
                      <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (01/15/2024)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Time Format</Label>
                  <Select
                    value={form.timeFormat}
                    onValueChange={(val) => setForm({ ...form, timeFormat: val })}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24h">24 Hour (13:30)</SelectItem>
                      <SelectItem value="12h">12 Hour (01:30 PM)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Calendar Start Day</Label>
                  <Select
                    value={form.calendarStartDay}
                    onValueChange={(val) => setForm({ ...form, calendarStartDay: val })}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monday">Monday</SelectItem>
                      <SelectItem value="sunday">Sunday</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </Card>

              {/* reCAPTCHA Security Suite */}
              <Card className="p-6 border shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <ShieldCheck className="size-4 text-emerald-600" /> Google reCAPTCHA Security
                  </h3>
                  <Switch
                    checked={form.recaptchaEnabled}
                    onCheckedChange={(checked) => setForm({ ...form, recaptchaEnabled: checked })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">reCAPTCHA Version</Label>
                  <Select
                    value={form.recaptchaVersion}
                    onValueChange={(val: any) => setForm({ ...form, recaptchaVersion: val })}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="v3">reCAPTCHA v3 (Invisible Score Based)</SelectItem>
                      <SelectItem value="v2">reCAPTCHA v2 (Checkbox "I'm not a robot")</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Site Key</Label>
                  <Input
                    value={form.recaptchaSiteKey}
                    onChange={(e) => setForm({ ...form, recaptchaSiteKey: e.target.value })}
                    className="text-xs"
                  
  id="page-recaptchasitekey"
  name="page-recaptchasitekey"
  aria-label="Recaptcha Site Key" />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Secret Key</Label>
                  <div className="relative">
                    <Input
                      type={showRecaptchaSecret ? "text" : "password"}
                      value={form.recaptchaSecretKey}
                      onChange={(e) => setForm({ ...form, recaptchaSecretKey: e.target.value })}
                      className="text-xs pr-9"
                    
  id="page-recaptchasecretkey"
  name="page-recaptchasecretkey"
  aria-label="Recaptcha Secret Key" />
                    <button
                      type="button"
                      onClick={() => setShowRecaptchaSecret(!showRecaptchaSecret)}
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                    >
                      {showRecaptchaSecret ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              </Card>
            </div>
          </div>
              </CardContent>
            </Card>

            {/* INTEGRATIONS RELOCATED NOTICE */}
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                    <i className="ph-duotone ph-plugs-connected text-xl" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground">External Providers &amp; Gateways Moved to App Integrations</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Configure SMTP, Resend, Razorpay, PayPal, Stripe, Cloudflare R2, AWS S3, GCS, SMS, WhatsApp, OAuth, Pusher, and Firebase individually with dedicated verification tools.
                    </p>
                  </div>
                </div>
                <Link to="/super/integrations" className="shrink-0">
                  <Button type="button" size="sm" className="gap-1.5">
                    <i className="ph ph-arrow-right" />
                    Open App Integrations
                  </Button>
                </Link>
              </CardContent>
            </Card>

            {/* SECTION: SECURITY, 2FA & ANTI-BOT (TURNSTILE) */}
            <SecurityAndTurnstileCard />

            {/* SECTION: WEBRTC CALLING (TURN / STUN) */}
            <CallingTurnCard />

            {/* SECTION: AI PLATFORM & QUOTAS */}
            <AiGovernanceCard />

            {/* SECTION: SEO, DOMAINS, PROVISIONING & RETENTION */}
            <SeoAndProvisioningCard />

            {/* SECTION: PLATFORM PROVIDER SETTINGS CARDS (Billing, Storage, Enterprise OAuth, Messaging) */}
            <section id="settings-section-providers" className="scroll-mt-20 space-y-6">
              <StripeAndBillingRulesCard />
              <StorageSettingsCard />
              <EnterpriseOAuthProvidersCard />
              <SmsAndWhatsappCard />
            </section>

            {/* SECTION: MAINTENANCE & SYSTEM SETTINGS */}
            <section id="settings-section-system" className="scroll-mt-20 space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
                <div className="flex items-start gap-2.5">
                  <i className="ph ph-wrench text-xl text-primary mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-base font-bold text-foreground">Maintenance & System Settings</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Control emergency maintenance mode, scheduled windows, and platform-wide announcement banners.</p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={saveMutation.isPending}
                  onClick={handleSave}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shrink-0"
                >
                  <i className={saveMutation.isPending ? "ph ph-spinner-gap animate-spin" : "ph ph-floppy-disk"} />
                  Save Changes
                </Button>
              </div>
              <Card className="p-6 border shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <AlertTriangle className="size-5 text-destructive" /> Platform Maintenance Controls
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Manage active maintenance lockdown, scheduled windows, and public downtime notices.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSave}
                className="gap-1.5 text-xs font-semibold"
              >
                <Save className="size-3.5" /> Save Changes
              </Button>
            </div>

            {/* Instant Emergency Lockdown Switch */}
            <div className="flex items-center justify-between p-4 rounded-xl border bg-muted/30">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold flex items-center gap-2">
                  <span>Emergency Maintenance Mode</span>
                  {form.maintenanceMode ? (
                    <Badge variant="destructive"className="text-[10px] uppercase">
                      Active Lockdown
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-500/30">
                      Normal Mode
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Immediately restricts tenant dashboards and non-super API access, redirecting users to /maintenance.
                </p>
              </div>
              <Switch
                checked={form.maintenanceMode}
                onCheckedChange={(checked) => setForm({ ...form, maintenanceMode: checked })}
              />
            </div>

            {/* Advance Scheduled Notice Switch */}
            <div className="flex items-center justify-between p-4 rounded-xl border bg-muted/30">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold flex items-center gap-2">
                  <span>Advance Scheduled Maintenance</span>
                  {form.maintenanceScheduled && (
                    <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-500/30">
                      Scheduled Window
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Enables scheduled downtime window. Displays countdown when estimated end time is specified.
                </p>
              </div>
              <Switch
                checked={form.maintenanceScheduled}
                onCheckedChange={(checked) => setForm({ ...form, maintenanceScheduled: checked })}
              />
            </div>

            {/* Start and End Timestamps */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Scheduled Start Time</Label>
                <Input
                  value={form.maintenanceStartTime}
                  onChange={(e) => setForm({ ...form, maintenanceStartTime: e.target.value })}
                  placeholder="e.g. 2026-10-15 02:00:00 UTC or Today at 02:00 AM UTC"
                  className="text-xs"
                
  id="page-maintenancestarttime"
  name="page-maintenancestarttime"
  aria-label="Maintenance Start Time" />
                <p className="text-[10px] text-muted-foreground">
                  When maintenance window begins. Leave empty if uncommitted.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Estimated Completion / End Time</Label>
                <Input
                  value={form.maintenanceEndTime}
                  onChange={(e) => setForm({ ...form, maintenanceEndTime: e.target.value })}
                  placeholder="e.g. 2026-10-15 04:00:00 UTC or Today at 04:00 AM UTC"
                  className="text-xs"
                
  id="page-maintenanceendtime"
  name="page-maintenanceendtime"
  aria-label="Maintenance End Time" />
                <p className="text-[10px] text-muted-foreground">
                  Required for countdown timer and Retry-After header. Leave blank if unknown.
                </p>
              </div>
            </div>

            {/* Custom Notice Message */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Public Downtime Notice Message</Label>
              <Textarea
                value={form.maintenanceNoticeMessage}
                onChange={(e) => setForm({ ...form, maintenanceNoticeMessage: e.target.value })}
                rows={3}
                placeholder="Enter informative message explaining the reason and scope of the maintenance..."
                className="text-xs"
              
  id="page-maintenancenoticemessage"
  name="page-maintenancenoticemessage"
  aria-label="Maintenance Notice Message" />
              <p className="text-[10px] text-muted-foreground">
                Displayed in the center of the /maintenance page and in the top marquee banner across public pages.
              </p>
            </div>
          </Card>
            </section>

          </div>
        </div>
      )}

      {/* Send Test Email Dialog */}
      <Dialog open={isTestEmailModalOpen} onOpenChange={setIsTestEmailModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send Test Email via Primary SMTP</DialogTitle>
            <DialogDescription>
              Validate SMTP server connectivity by sending a welcome test message.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label className="text-xs font-semibold">Recipient Email Address *</Label>
            <Input
              type="email"
              placeholder="admin@company.com"
              value={testRecipientEmail}
              onChange={(e) => setTestRecipientEmail(e.target.value)}
              className="text-xs"
            
  id="page-admin-company-com"
  name="page-admin-company-com"
  aria-label="admin@company.com" />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsTestEmailModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleExecuteSendTestEmail}
              disabled={isSendingTestEmail}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {isSendingTestEmail ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}{" "}
              Send Email
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Emergency Maintenance Lockdown Confirmation Dialog */}
      <ConfirmationDialog
        open={confirmMaintenanceLockdownOpen}
        onOpenChange={(open) => {
          if (!open && !saveMutation.isPending) setConfirmMaintenanceLockdownOpen(false);
        }}
        variant="destructive"
        title="Activate Emergency Maintenance Lockdown?"
        description="Activating Emergency Maintenance Mode immediately blocks all tenant portals and non-Super-Admin API requests across the entire platform, redirecting users to /maintenance."
        confirmLabel={saveMutation.isPending ? "Activating..." : "Confirm Lockdown & Save"}
        isLoading={saveMutation.isPending}
        onConfirm={() => {
          saveMutation.mutate(form, {
            onSettled: () => setConfirmMaintenanceLockdownOpen(false),
          });
        }}
      />

      {/* Floating Unsaved Changes Bar */}
      <UnsavedChangesBar
        isDirty={isDirty}
        isSaving={saveMutation.isPending}
        sectionTitle="Branding & System Configuration"
        onSave={handleSave}
        onDiscard={() => {
          if (settingsData) setForm(settingsData);
          toast.info("Unsaved changes discarded.");
        }}
      />
    </div>
  );
}

export default SuperSettingsAdmin;
