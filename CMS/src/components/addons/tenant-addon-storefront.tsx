'use client';
import { Link } from "@/lib/router-compat";
import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSession, useCurrentProfile } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { formatSystemAmount } from "@/lib/currency";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { PlanGuard } from "@/components/plan-guard";
import { CORE_MODULES, getAddonParentCoreModule, resolveCoreModuleKey } from "@/lib/core-modules";
import { isWideAddonLogoUrl } from "@/components/addons/addon-marketplace-icons";
import { AddonConnectModalShowcase } from "@/components/addons/AddonConnectModalShowcase";
import { toast } from "sonner";

export type CatalogPriceDefinition = {
  id: string;
  productId: string;
  currency: string;
  billingInterval: "1_month" | "1_year";
  pricingModel: "FLAT" | "PER_SEAT" | "SEAT_BAND";
  basePrice: number;
  originalPrice?: number | null;
  taxIncluded: boolean;
  isDefault: boolean;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  productType: "BASE_PLAN" | "STANDALONE_PRODUCT" | "ADDON_FEATURE" | "ADDON_INTEGRATION";
  entitlementKey: string;
  targetEngine: "subscription" | "module" | "addon";
  description: string;
  category: string;
  isPublic: boolean;
  status: "ACTIVE" | "RETIRED" | "DRAFT" | "COMING_SOON";
  version: string;
  features: string[];
  prices: CatalogPriceDefinition[];
  eligibility?: {
    eligible: boolean;
    alreadyOwned?: boolean;
    isInstalled?: boolean;
    isPlanIncluded?: boolean;
    isEntitled?: boolean;
    isFree?: boolean;
    isEnabled?: boolean;
    canDisable?: boolean;
    canEnable?: boolean;
    lifecycleStatus?: "INSTALLED" | "PLAN_INCLUDED" | "AVAILABLE_FREE" | "AVAILABLE_PAID" | "RESTRICTED" | "disabled" | "enabled" | "available" | "coming_soon" | string;
    allowedAction?: "OPEN" | "INSTALL" | "PURCHASE" | "VIEW_PLAN" | "RESTRICTED" | "enable" | "disable" | "pre_book" | string;
    reason?: string;
  };
  icon?: string;
  image?: string;
  tagline?: string;
  long_description?: string;
  longDescription?: string;
  developer?: string;
  screenshots?: string[];
};

const SLUG_FALLBACK_ICONS: Record<string, string> = {
  pos: "/addons-icons/Inventory.png",
  crm: "/addons-icons/ContactManagement.png",
  finance: "/addons-icons/DoubleEntryAccounting.png",
  "notice-board": "/addons-icons/NoticeBoard.png",
  "ai-ocr": "/addons-icons/AIDocument.png",
  "tally-importer": "/addons-icons/DoubleEntryAccounting.png",
  "multi-currency": "/addons-icons/FinancialGoal.png",
  contracts: "/addons-icons/ContractTemplate.png",
  "razorpay-gateway": "/Payment/razorpay.png",
  "business-plan": "/addons-icons/BusinessModelCanvas.png",
  "appraisal-cycles": "/addons-icons/PerformanceManagement.png",
  "compensation-planning": "/addons-icons/BudgetPlanner.png",
  "preboarding-bgv": "/addons-icons/RecruitmentATS.png",
  "smart-attendance": "/addons-icons/BiometricAttendance.png",
  "whatsapp-ess-bot": "/addons-icons/WhatsAppChat.png",
  "engagement-suite": "/addons-icons/Feedback.png",
  "benefits-admin": "/addons-icons/GoogleWallet.png",
  "posh-compliance": "/addons-icons/DigitalCertificate.png",
  "exit-intelligence": "/addons-icons/RequestManagement.png",
  "clra-management": "/addons-icons/Rotas.png",
  "succession-skills": "/addons-icons/RoadmapCentral.png",
  "earned-wage-access": "/addons-icons/PettyCash.png",
  "people-analytics-ai": "/addons-icons/SmartDashboardAnalytics.png",
  "vernacular-kiosk": "/addons-icons/InnovationCenter.png",
  "enterprise-integrations": "/addons-icons/APIModule.png",
  "plant-operations": "/addons-icons/Assets.png",
  "email-box": "/addons-icons/Gmail.png",
  "outlook-mail": "/addons-icons/outlook.png",
  "zoho-mail": "/addons-icons/Zoho Mail Logo - Colored - zonalogo.com.svg",
  "icloud-mail": "/addons-icons/ICloud.svg",
  "google-calendar": "/addons-icons/GoogleCalendar.svg",
  "twilio-sms": "/addons-icons/Twilio Icon.svg",
  hubspot: "/addons-icons/hubspot.svg",
  salesforce: "/addons-icons/salesforce.svg",
  n8n: "/addons-icons/n8n.svg",
  "google-analytics": "/addons-icons/google_analytics.svg",
  onedrive: "/addons-icons/microsoft_onedrive.svg",
};

/**
 * Resolves any add-on image or icon asset URL (including `/addons-icons/*`,
 * `/Payment/*`, `/Integration/*`, `/uploads/*`, external URLs, or bare filenames).
 */
function resolveAddonImageUrl(product: Pick<CatalogProduct, "slug" | "image" | "icon">): string | null {
  const candidates = [product.image, product.icon, SLUG_FALLBACK_ICONS[(product.slug || "").toLowerCase()]];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (
      trimmed.startsWith("/addons-icons/") ||
      trimmed.startsWith("/Payment/") ||
      trimmed.startsWith("/Integration/") ||
      trimmed.startsWith("/uploads/") ||
      trimmed.startsWith("/images/") ||
      trimmed.startsWith("/assets/") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("data:") ||
      trimmed.startsWith("blob:")
    ) {
      return trimmed;
    }

    if (/\.(png|svg|jpg|jpeg|webp)$/i.test(trimmed)) {
      return trimmed.startsWith("/") ? trimmed : `/addons-icons/${trimmed}`;
    }
  }
  return null;
}

/**
 * Root UI Phosphor icon fallback class per category/product.
 */
function getCategoryPhosphorIcon(category?: string, productName?: string): string {
  const cat = (category || "").toLowerCase();
  const name = (productName || "").toLowerCase();

  if (cat.includes("message") || cat.includes("communication") || name.includes("whatsapp") || name.includes("slack"))
    return "ph-chat-circle-dots";
  if (cat.includes("hardware") || cat.includes("biometric") || name.includes("biometric") || name.includes("device"))
    return "ph-fingerprint";
  if (cat.includes("ai") || cat.includes("automation") || name.includes("ocr") || name.includes("neural"))
    return "ph-sparkle";
  if (cat.includes("commerce") || cat.includes("retail") || cat.includes("pos") || name.includes("pos"))
    return "ph-storefront";
  if (cat.includes("accounting") || name.includes("tally") || name.includes("bridge"))
    return "ph-stack";
  if (cat.includes("finance") || name.includes("ledger") || name.includes("currency") || name.includes("payroll"))
    return "ph-bank";
  if (cat.includes("operations") || cat.includes("asset") || name.includes("plant"))
    return "ph-cpu";
  if (cat.includes("payment") || name.includes("razorpay"))
    return "ph-credit-card";
  if (cat.includes("auth") || cat.includes("sso") || name.includes("google") || name.includes("oauth"))
    return "ph-lock-key";
  if (cat.includes("security") || cat.includes("compliance") || name.includes("posh"))
    return "ph-shield-check";
  if (cat.includes("strategy") || name.includes("swot") || name.includes("pestel") || name.includes("planning"))
    return "ph-compass";
  if (cat.includes("hr") || cat.includes("people") || name.includes("okr") || name.includes("appraisal"))
    return "ph-users-three";
  if (cat.includes("marketing") || cat.includes("social"))
    return "ph-megaphone";
  if (cat.includes("productivity") || cat.includes("project"))
    return "ph-kanban";
  return "ph-puzzle-piece";
}

function getCategoryAccentStyle(category?: string): string {
  const cat = (category || "").toLowerCase();
  if (cat.includes("communication")) return "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20";
  if (cat.includes("hardware") || cat.includes("biometric")) return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  if (cat.includes("ai") || cat.includes("automation")) return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
  if (cat.includes("commerce") || cat.includes("pos") || cat.includes("retail")) return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  if (cat.includes("finance") || cat.includes("accounting") || cat.includes("payment")) return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  if (cat.includes("security") || cat.includes("auth")) return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
  if (cat.includes("hr") || cat.includes("people")) return "bg-primary/10 text-primary border-primary/20";
  return "bg-primary/10 text-primary border-primary/20";
}

/**
 * Renders the add-on icon image with clean framing and automatic Phosphor fallback
 * if an asset URL fails to load.
 */
function AddonThumbnail({
  product,
  size = "md",
}: {
  product: CatalogProduct;
  size?: "md" | "lg";
}) {
  const resolvedUrl = resolveAddonImageUrl(product);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl, product.id]);

  const isWideLogo = isWideAddonLogoUrl(resolvedUrl);
  const boxClass = isWideLogo
    ? size === "lg"
      ? "h-14 w-44 rounded-xl px-3 py-1.5"
      : "h-12 w-36 rounded-xl px-2.5 py-1.5"
    : size === "lg"
      ? "size-14 rounded-xl p-1"
      : "size-12 rounded-xl p-1";
  const iconSizeClass = size === "lg" ? "text-2xl" : "text-xl";

  if (resolvedUrl && !imgFailed) {
    return (
      <div
        className={`${boxClass} border border-border/80 bg-background dark:bg-slate-900/70 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs`}
      >
        <img
          src={resolvedUrl}
          alt={product.name}
          className="w-full h-full object-contain"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} border ${getCategoryAccentStyle(product.category)} flex items-center justify-center shrink-0 shadow-2xs`}
    >
      <i className={`ph-duotone ${getCategoryPhosphorIcon(product.category, product.name)} ${iconSizeClass}`} />
    </div>
  );
}

const LAUNCH_URLS: Record<string, string> = {
  pos: "/pos",
  crm: "/crm",
  finance: "/accounting",
  "biometric-sync": "/tenant/biometric-sync",
  "google-workspace": "/google-workspace",
  "google-workspace-integration": "/google-workspace",
  "tally-importer": "/tally-importer",
  "tally-prime-sync": "/tally-importer",
  "asset-management": "/hr/assets",
  "okr-performance": "/okr",
  "appraisal-cycles": "/hr/performance/appraisals",
  "compensation-planning": "/hr/payroll/compensation",
  "preboarding-bgv": "/hr/recruitment/preboarding",
  "smart-attendance": "/hr/attendance/smart",
  "whatsapp-ess-bot": "/hr/communications/whatsapp-bot",
  "engagement-suite": "/hr/engagement",
  "benefits-admin": "/hr/benefits",
  "posh-compliance": "/hr/compliance/posh-calendar",
  "exit-intelligence": "/hr/lifecycle/exit-intelligence",
  "clra-management": "/hr/compliance/clra",
  "succession-skills": "/hr/talent/succession-skills",
  "earned-wage-access": "/hr/payroll/ewa",
  "people-analytics-ai": "/hr/analytics/people-ai",
  "vernacular-kiosk": "/me/settings",
  "enterprise-integrations": "/hr/integrations/enterprise",
  "plant-operations": "/hr/plant-operations",
  "whatsapp-alerts": "/whatsapp-alerts",
  "ai-ocr": "/ai-ocr",
  "two-factor-auth": "/profile",
  "backup-restore": "/backup-restore",
  "activity-logs": "/activity-logs",
  "internal-reminders": "/internal-reminders",
  "public-api": "/public-api",
  "notice-board": "/notice-board",
  "outbound-webhooks": "/addons/webhook/endpoints",
  "sms-gateway": "/sms-gateway",
  "woocommerce-sync": "/integrations",
  "woocommerce-hub": "/integrations",
  "shopify-sync": "/shopify",
  "smart-dashboard": "/smart-dashboard",
  "smart-reports": "/smart-reports",
  "ai-business-advisor": "/ai-business-advisor",
  support: "/support",
  documents: "/hr/documents",
  "custom-fields": "/custom-fields",
  "suggestion-box": "/suggestion-box",
  contracts: "/hr/documents/contracts",
  "ai-document": "/ai-writer",
  "ai-assistant": "/ai",
  "team-workload": "/timesheets",
  training: "/training",
  "learning-lms": "/training",
  procurement: "/purchases",
  "budget-planner": "/budgets",
  quickbooks: "/integrations",
  xero: "/integrations",
  "razorpay-gateway": "/razorpay-gateway",
  swot: "/strategy-studio",
  pestel: "/strategy-studio",
  "porters-five-forces": "/strategy-studio",
  pest: "/strategy-studio",
  "mckinsey-7s": "/strategy-studio",
  "business-model": "/strategy-studio",
  "business-plan": "/strategy-studio",
  "marketing-plan": "/strategy-studio",
  zatca: "/invoices",
  "einvoice-eu": "/invoices",
  plaid: "/accounting",
  "financial-goal": "/budgets",
  "multi-currency": "/currencies",
  "recruitment-ats": "/hr/recruitment",
  "time-tracker": "/timesheets",
  starter: "/subscription",
  growth: "/subscription",
  sovereign: "/subscription",
  "email-box": "/email",
  "outlook-mail": "/email?provider=outlook",
  "zoho-mail": "/email?provider=zoho",
  "icloud-mail": "/email?provider=icloud",
};

type StatusQuickFilter = "all" | "free" | "paid" | "installed" | "disabled" | "available" | "coming_soon";

function MarketplacePage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { data: profile } = useCurrentProfile();
  const tenantId = profile?.tenant_id || profile?.tenantId || "";

  const [search, setSearch] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("search") || "";
  });
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterCoreModule, setFilterCoreModule] = useState<string>(() => {
    if (typeof window === "undefined") return "all";
    return new URLSearchParams(window.location.search).get("coreModule") || "all";
  });
  const [statusFilter, setStatusFilter] = useState<StatusQuickFilter>("all");
  const [selectedProductForDetails, setSelectedProductForDetails] = useState<CatalogProduct | null>(null);
  const deepLinkedAddonHandledRef = useRef(false);
  const [installingSlug, setInstallingSlug] = useState<string | null>(null);
  const [actionLoadingSlug, setActionLoadingSlug] = useState<string | null>(null);
  const [preBookedSlugs, setPreBookedSlugs] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem("masterhrms:addon-prebookings");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // Dedicated Workspace Subscription Plan Query
  const { data: workspaceSub } = useQuery({
    queryKey: ["workspace-subscription", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/workspace/subscription");
        return res?.data || res || null;
      } catch (err) {
        console.error("Failed to load workspace subscription:", err);
        return null;
      }
    },
    enabled: !!tenantId,
    staleTime: 60 * 1000,
  });

  // Authoritative Checkout State
  const [checkoutProduct, setCheckoutProduct] = useState<CatalogProduct | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<
    "idle" | "creating_order" | "launching_gateway" | "verifying" | "fulfilling" | "settled" | "pending_settlement" | "failed" | "error"
  >("idle");
  const [createdOrder, setCreatedOrder] = useState<any | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Authoritative Commerce Catalog Query
  const { data: catalogData, isLoading: isCatalogLoading } = useQuery({
    queryKey: ["commerce-catalog", tenantId],
    queryFn: async () => {
      try {
        const queryParam = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
        const res: any = await api.get(`/commerce/catalog${queryParam}`);
        const payload = res?.data || res || {};
        return {
          success: payload.success ?? true,
          currency: payload.currency || "INR",
          totalProducts: payload.totalProducts || 0,
          summary: payload.summary,
          products: Array.isArray(payload.products) ? (payload.products as CatalogProduct[]) : [],
        };
      } catch (err) {
        console.error("Failed to load commerce catalog:", err);
        return { success: false, currency: "INR", totalProducts: 0, products: [] as CatalogProduct[] };
      }
    },
    enabled: !!tenantId,
    staleTime: 60 * 1000,
  });

  const { data: vcOverview } = useQuery({
    queryKey: ["vc-marketplace-overview", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/video-conferencing/marketplace");
        return res?.data || res || null;
      } catch {
        return null;
      }
    },
    enabled: !!tenantId,
    staleTime: 60 * 1000,
  });

  const { data: mailAccountsData } = useQuery({
    queryKey: ["storefront-email-accounts", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/user/email-accounts");
        return Array.isArray(res?.accounts) ? res.accounts : Array.isArray(res?.data?.accounts) ? res.data.accounts : [];
      } catch {
        return [];
      }
    },
    enabled: !!tenantId,
    staleTime: 60 * 1000,
    retry: false,
  });

  const mailStatusBySlug = useMemo(() => {
    const accounts: any[] = Array.isArray(mailAccountsData) ? mailAccountsData : [];
    const summaryFor = (matcher: (acc: any) => boolean) => {
      const matched = accounts.filter(matcher);
      const connected = matched.filter((a) => String(a.status || "").toUpperCase() === "CONNECTED");
      const reauth = matched.filter((a) => ["REAUTH_REQUIRED", "AUTH_EXPIRED"].includes(String(a.status || "").toUpperCase()));
      return { total: matched.length, connected: connected.length, reauth: reauth.length };
    };
    const map = new Map<string, { total: number; connected: number; reauth: number }>();
    map.set("email-box", summaryFor(() => true));
    map.set("outlook-mail", summaryFor((a) => String(a.provider || a.oauthProvider || "").toLowerCase().includes("microsoft") || String(a.provider || "").toLowerCase().includes("outlook")));
    map.set("zoho-mail", summaryFor((a) => String(a.provider || a.oauthProvider || "").toLowerCase().includes("zoho")));
    map.set("icloud-mail", summaryFor((a) => String(a.provider || "").toLowerCase().includes("icloud")));
    return map;
  }, [mailAccountsData]);

  const vcProviderBySlug = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of vcOverview?.providers || []) {
      map.set(String(p.id || "").toLowerCase(), p);
      map.set(String(p.addonSlug || "").toLowerCase(), p);
      for (const s of p.addonSlugs || []) {
        map.set(String(s).toLowerCase(), p);
      }
    }
    return map;
  }, [vcOverview]);

  // Strict Separation: Layer-2 Add-on Marketplace products ONLY
  // (exclude Layer-1 Core Application Modules & Base Plans; Core Modules live in /tenant/modules)
  const addOnProducts = useMemo(() => {
    const raw = catalogData?.products || [];
    const retiredMailSlugs = new Set(["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"]);
    return raw.filter((p: any) => {
      if (retiredMailSlugs.has(String(p.slug || "").toLowerCase())) return false;
      if (p.productType === "BASE_PLAN" || p.productType === "STANDALONE_PRODUCT") return false;
      if (p.layer === "core_module" || p.layer === "base_plan") return false;
      if (resolveCoreModuleKey(p.slug)) return false;
      return true;
    });
  }, [catalogData]);

  // Auto-open purchase / details modal when deep-linked from /tenant/integrations (?addon=<slug>)
  useEffect(() => {
    if (deepLinkedAddonHandledRef.current || addOnProducts.length === 0 || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const addonSlug = params.get("addon")?.trim().toLowerCase();
    if (!addonSlug) return;
    deepLinkedAddonHandledRef.current = true;

    const matched = addOnProducts.find((p) => (p.slug || "").toLowerCase() === addonSlug);
    if (matched) {
      setSelectedProductForDetails(matched);
    }
  }, [addOnProducts]);

  // Price Resolution
  function getProductMonthlyPrice(product: CatalogProduct): number {
    const monthly = product.prices?.find((p) => p.billingInterval === "1_month");
    if (monthly && typeof monthly.basePrice === "number") return monthly.basePrice;
    const defaultPrice = product.prices?.find((p) => p.isDefault);
    if (defaultPrice && typeof defaultPrice.basePrice === "number") return defaultPrice.basePrice;
    return 0;
  }

  function getProductYearlyPrice(product: CatalogProduct): number | null {
    const yearly = product.prices?.find((p) => p.billingInterval === "1_year");
    if (yearly && typeof yearly.basePrice === "number") return yearly.basePrice;
    const monthly = getProductMonthlyPrice(product);
    if (monthly > 0) return Math.round(monthly * 12 * 0.83);
    return null;
  }

  // Lifecycle & Entitlement Helpers
  function isProductComingSoon(product: CatalogProduct): boolean {
    const st = String(product.status || "").toUpperCase();
    const life = String(product.eligibility?.lifecycleStatus || "").toLowerCase();
    const act = String(product.eligibility?.allowedAction || "").toLowerCase();
    return st === "COMING_SOON" || life === "coming_soon" || act === "pre_book";
  }

  function handlePreBookAddon(product: CatalogProduct) {
    const slug = (product.slug || "").toLowerCase();
    setPreBookedSlugs((prev) => {
      const next = { ...prev, [slug]: true };
      try {
        window.localStorage.setItem("masterhrms:addon-prebookings", JSON.stringify(next));
      } catch {}
      return next;
    });
    toast.success(`${product.name} pre-booked! We will notify your workspace when it launches.`);
  }

  function isProductDisabled(product: CatalogProduct): boolean {
    if (isProductComingSoon(product)) return false;
    const status = String(product.eligibility?.lifecycleStatus || "").toLowerCase();
    if (status === "disabled") return true;
    if (product.eligibility?.isEnabled === false && product.eligibility?.isInstalled === true) return true;
    return false;
  }

  function isProductInstalled(product: CatalogProduct): boolean {
    if (isProductComingSoon(product)) return false;
    if (isProductDisabled(product)) return true;
    if (product.eligibility?.isInstalled === true || product.eligibility?.alreadyOwned === true) return true;
    const slug = (product.slug || "").toLowerCase();
    const enabledMods = profile?.enabledModules || [];
    if (enabledMods.includes(slug)) return true;
    if (enabledMods.includes(slug.replace("prod_", ""))) return true;
    if (enabledMods.includes(slug.replace("addon_", ""))) return true;
    return false;
  }

  function isProductEnabled(product: CatalogProduct): boolean {
    if (isProductDisabled(product)) return false;
    return isProductInstalled(product);
  }

  function canDisableProduct(product: CatalogProduct): boolean {
    if (product.eligibility?.canDisable !== undefined) return product.eligibility.canDisable;
    const slug = (product.slug || "").toLowerCase();
    const coreSlugs = ["starter", "growth", "sovereign", "core_platform", "hrm", "hrms", "employees"];
    return !coreSlugs.includes(slug) && isProductInstalled(product) && !isProductDisabled(product);
  }

  function isProductPlanIncluded(product: CatalogProduct): boolean {
    return product.eligibility?.isPlanIncluded === true;
  }

  function isProductFree(product: CatalogProduct): boolean {
    if (product.eligibility?.isFree === true) return true;
    return getProductMonthlyPrice(product) === 0;
  }

  function getLaunchUrl(product: CatalogProduct): string {
    const slug = (product.slug || "").toLowerCase();
    return LAUNCH_URLS[slug] || LAUNCH_URLS[slug.replace("prod_", "")] || "/dashboard";
  }

  // Free Add-on Direct Installation
  async function handleInstallFree(product: CatalogProduct) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }

    try {
      setInstallingSlug(product.slug);
      const res: any = await api.post(`/addons/${product.slug}/install`);
      const data = res?.data || res || {};
      if (data?.success) {
        toast.success(data.message || `Add-on "${product.name}" installed successfully.`);
        qc.invalidateQueries({ queryKey: ["commerce-catalog", tenantId] });
        qc.invalidateQueries({ queryKey: ["current-session-user"] });
        qc.invalidateQueries({ queryKey: ["workspace-subscription"] });
        qc.invalidateQueries({ queryKey: ["addon-entitlements"] });
        qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to install add-on.");
    } finally {
      setInstallingSlug(null);
    }
  }

  async function handleDisableAddon(product: CatalogProduct) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    try {
      setActionLoadingSlug(product.slug);
      const res: any = await api.post(`/addons/${product.slug}/disable`);
      const data = res?.data || res || {};
      if (data?.success) {
        toast.success(data.message || `Add-on "${product.name}" disabled.`);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["commerce-catalog"] }),
          qc.invalidateQueries({ queryKey: ["addon-entitlements"] }),
          qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] }),
          qc.invalidateQueries({ queryKey: ["current-session-user"] }),
        ]);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to disable add-on.");
    } finally {
      setActionLoadingSlug(null);
    }
  }

  async function handleEnableAddon(product: CatalogProduct) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    try {
      setActionLoadingSlug(product.slug);
      const res: any = await api.post(`/addons/${product.slug}/enable`);
      const data = res?.data || res || {};
      if (data?.success) {
        toast.success(data.message || `Add-on "${product.name}" enabled.`);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["commerce-catalog"] }),
          qc.invalidateQueries({ queryKey: ["addon-entitlements"] }),
          qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] }),
          qc.invalidateQueries({ queryKey: ["current-session-user"] }),
        ]);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to enable add-on.");
    } finally {
      setActionLoadingSlug(null);
    }
  }

  function handleStartCheckout(product: CatalogProduct) {
    if (!tenantId) {
      toast.error("Authenticated workspace context required.");
      return;
    }
    setCheckoutProduct(product);
    setCheckoutStep("idle");
    setCreatedOrder(null);
    setCheckoutError(null);
  }

  async function executeRazorpayCheckout() {
    if (!checkoutProduct || !tenantId) return;

    try {
      setCheckoutStep("creating_order");
      setCheckoutError(null);

      const idempotencyKey = `market_${tenantId}_${checkoutProduct.slug}_${Date.now()}`;
      const orderPayload = {
        items: [{ productSlug: checkoutProduct.slug, billingCycle: "1_month" }],
        idempotencyKey,
      };

      const orderRes: any = await api.post("/commerce/orders", orderPayload);
      const orderData = orderRes?.data || orderRes || {};
      if (!orderData?.success || !orderData.order) {
        throw new Error("Server failed to create commerce order.");
      }
      const order = orderData.order;
      setCreatedOrder(order);

      setCheckoutStep("launching_gateway");
      const initRes: any = await api.post("/commerce/checkout/initiate", { orderId: order.id });
      const initData = initRes?.data || initRes || {};

      if (!initData?.success || !initData.gatewayOrderId) {
        throw new Error("Failed to initialize gateway session.");
      }

      const rzpRes = await openRazorpayCheckout({
        amount: initData.amount / 100,
        name: checkoutProduct.name,
        description: checkoutProduct.description || `Monthly subscription for ${checkoutProduct.name}`,
        userName: profile?.full_name || user?.email || "Workspace Admin",
        userEmail: user?.email || "admin@workspace.com",
        tenantId,
        keyId: initData.keyId,
        orderId: initData.gatewayOrderId,
      });

      setCheckoutStep("verifying");
      toast.info(`Payment received by gateway (${rzpRes.razorpay_payment_id}). Awaiting server settlement...`);

      let finalState: "settled" | "pending_settlement" | "failed" = "pending_settlement";
      for (let attempt = 1; attempt <= 12; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        try {
          const pollRes: any = await api.get(`/commerce/orders/${order.id}`);
          const fetchedOrder = (pollRes?.data || pollRes)?.order;
          if (!fetchedOrder) continue;

          if (fetchedOrder.status === "FAILED" || fetchedOrder.status === "CANCELLED" || fetchedOrder.status === "EXPIRED") {
            finalState = "failed";
            setCheckoutError(`Order terminated with status: ${fetchedOrder.status}`);
            break;
          }

          if (fetchedOrder.status === "PAID") {
            if (fetchedOrder.fulfillmentStatus === "FULFILLED") {
              finalState = "settled";
              break;
            } else {
              setCheckoutStep("fulfilling");
            }
          }
        } catch {
          // Continue polling
        }
      }

      if (finalState === "settled") {
        setCheckoutStep("settled");
        qc.invalidateQueries({ queryKey: ["commerce-catalog", tenantId] });
        qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
        qc.invalidateQueries({ queryKey: ["current-session-user"] });
        toast.success(`Add-on "${checkoutProduct.name}" is now active on your workspace.`);
      } else if (finalState === "failed") {
        setCheckoutStep("failed");
        toast.error("Payment or order verification failed.");
      } else {
        setCheckoutStep("pending_settlement");
        qc.invalidateQueries({ queryKey: ["commerce-catalog", tenantId] });
        qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
        toast.info("Payment confirmed by gateway. Settlement is completing in the background.");
      }
    } catch (err: any) {
      console.error("[marketplace/checkout] error:", err);
      const errMsg = err?.message || "Checkout failed or was cancelled.";
      if (errMsg.toLowerCase().includes("closed") || errMsg.toLowerCase().includes("cancelled")) {
        toast.info("Checkout window was closed. Order remains open.");
        setCheckoutStep("idle");
      } else {
        setCheckoutError(errMsg);
        setCheckoutStep("error");
        toast.error(errMsg);
      }
    }
  }

  async function handleSimulateDevSettlement() {
    if (!createdOrder || !tenantId) return;
    try {
      setCheckoutStep("verifying");
      await api.post("/commerce/checkout/simulate", {
        orderId: createdOrder.id,
        outcome: "SUCCESS",
        notes: "Dev testing simulation via marketplace UI",
      });
      setCheckoutStep("settled");
      qc.invalidateQueries({ queryKey: ["commerce-catalog", tenantId] });
      qc.invalidateQueries({ queryKey: ["tenant-addon-entitlements"] });
      qc.invalidateQueries({ queryKey: ["current-session-user"] });
      toast.success("Sandbox settlement simulated successfully. Add-on is now active.");
    } catch (err: any) {
      toast.error(err.message || "Simulated settlement failed.");
      setCheckoutStep("idle");
    }
  }

  const dynamicCategories = useMemo(() => {
    const map = new Map<string, number>();
    addOnProducts.forEach((p) => {
      const rawCat = p.category ? p.category.trim() : "General";
      const cat = rawCat === "Communications" ? "Communication" : rawCat;
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [addOnProducts]);

  const summaryCounts = useMemo(() => {
    let installed = 0;
    let disabled = 0;
    let planIncluded = 0;
    let free = 0;
    let paid = 0;
    let available = 0;

    addOnProducts.forEach((p) => {
      const isDis = isProductDisabled(p);
      const isInst = isProductInstalled(p);
      const isInc = isProductPlanIncluded(p);
      const isFr = isProductFree(p);
      if (isDis) {
        disabled++;
      } else if (isInst) {
        installed++;
      } else {
        available++;
      }
      if (isInc) planIncluded++;
      if (isFr) free++;
      else paid++;
    });

    return {
      total: addOnProducts.length,
      installed,
      disabled,
      available,
      planIncluded,
      free,
      paid,
    };
  }, [addOnProducts, profile]);

  const filteredProducts = useMemo(() => {
    return addOnProducts.filter((p) => {
      const matchesSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.category || "").toLowerCase().includes(search.toLowerCase()) ||
        (p.description || "").toLowerCase().includes(search.toLowerCase());

      const rawCat = p.category ? p.category.trim() : "General";
      const cat = rawCat === "Communications" ? "Communication" : rawCat;
      const matchesCategory =
        filterCategory === "all" || cat.toLowerCase() === filterCategory.toLowerCase();

      const installed = isProductInstalled(p);
      const disabled = isProductDisabled(p);
      const enabled = isProductEnabled(p);
      const planIncluded = isProductPlanIncluded(p);
      const free = isProductFree(p);

      let matchesStatus = true;
      const comingSoon = isProductComingSoon(p);
      if (statusFilter === "installed") {
        matchesStatus = enabled;
      } else if (statusFilter === "disabled") {
        matchesStatus = disabled;
      } else if (statusFilter === "coming_soon") {
        matchesStatus = comingSoon;
      } else if (statusFilter === "free") {
        matchesStatus = free;
      } else if (statusFilter === "paid") {
        matchesStatus = !free && !planIncluded;
      } else if (statusFilter === "available") {
        matchesStatus = !installed && !comingSoon;
      }

      const parentCore = (p as any).parentCoreModule ?? getAddonParentCoreModule(p.slug);
      const matchesCoreModule =
        filterCoreModule === "all" ||
        (filterCoreModule === "cross" && !parentCore) ||
        parentCore === filterCoreModule;

      return matchesSearch && matchesCategory && matchesStatus && matchesCoreModule;
    });
  }, [addOnProducts, search, filterCategory, filterCoreModule, statusFilter, profile]);

  const hasActiveFilters =
    search.trim() !== "" || filterCategory !== "all" || filterCoreModule !== "all" || statusFilter !== "all";

  function handleResetFilters() {
    setSearch("");
    setFilterCategory("all");
    setFilterCoreModule("all");
    setStatusFilter("all");
  }

  return (
    <PlanGuard moduleName="Addons Marketplace" requiredPlan="free">
      <TooltipProvider delayDuration={150}>
        <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
          {/* A. ROOT PAGE HEADER */}
          <PageHeader
            title="Add-ons Marketplace"
            description="Discover, install, and manage modular HR, compliance, and enterprise extensions available for your workspace."
            actions={
              <Button size="sm" variant="outline" asChild>
                <Link to="/subscription">
                  <i className="ph ph-credit-card text-sm text-primary" />
                  <span>Manage Subscription</span>
                </Link>
              </Button>
            }
          />

          {/* A2. HYBRID MAIL CLARITY BANNER */}
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
              <i className="ph-duotone ph-envelope-simple text-base text-primary shrink-0" />
              <p className="text-muted-foreground leading-relaxed">
                <span className="font-semibold text-foreground">MasterHRMS Default Mail is included with every workspace</span> — basic business email and platform transactional notifications work without any add-on.
                {" "}<span className="font-medium text-foreground">Email Box</span> unlocks all external mailbox connections (Gmail, Outlook, Zoho, SMTP, IMAP, POP3); Outlook Mail, Zoho Mail and iCloud Mail add-ons unlock their specific provider.
              </p>
            </CardContent>
          </Card>

          {/* B. KPI SUMMARY METRICS ROW */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Catalog"
              value={<span className="tabular-nums">{summaryCounts.total}</span>}
              description={`${summaryCounts.available} available to activate`}
              icon={<i className="ph-duotone ph-storefront text-lg" />}
              variant="primary"
              isLoading={isCatalogLoading}
            />
            <StatCard
              title="Active Add-ons"
              value={<span className="tabular-nums">{summaryCounts.installed}</span>}
              description={summaryCounts.disabled > 0 ? `${summaryCounts.disabled} disabled` : "Running in workspace"}
              icon={<i className="ph-duotone ph-check-circle text-lg" />}
              variant="success"
              isLoading={isCatalogLoading}
            />
            <StatCard
              title="Included in Plan"
              value={<span className="tabular-nums">{summaryCounts.planIncluded}</span>}
              description="Bundled with base tier"
              icon={<i className="ph-duotone ph-crown-simple text-lg" />}
              variant="purple"
              isLoading={isCatalogLoading}
            />
            <StatCard
              title="Free / Paid Split"
              value={
                <span className="tabular-nums">
                  {summaryCounts.free} / {summaryCounts.paid}
                </span>
              }
              description="Free extensions vs Pro add-ons"
              icon={<i className="ph-duotone ph-tag text-lg" />}
              variant="info"
              isLoading={isCatalogLoading}
            />
          </div>

          {/* C. WORKSPACE SUBSCRIPTION SUMMARY CARD */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 lg:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="soft" className="gap-1.5">
                    <i className="ph ph-shield-check text-xs" />
                    <span>Workspace Subscription Plan</span>
                  </Badge>
                  <Badge variant={workspaceSub?.status === "active" ? "success" : "warning"} className="capitalize">
                    {workspaceSub?.status || "Active"}
                  </Badge>
                </div>

                <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap pt-0.5">
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    {workspaceSub?.planName || "Standard Plan"}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    Billing Cycle:{" "}
                    <strong className="font-semibold text-foreground capitalize">
                      {workspaceSub?.billingCycle || "Monthly"}
                    </strong>
                  </span>
                  {workspaceSub?.expiresAt && (
                    <span className="text-xs text-muted-foreground">
                      Valid Until:{" "}
                      <strong className="font-semibold text-foreground tabular-nums">
                        {new Date(workspaceSub.expiresAt).toLocaleDateString()}
                      </strong>
                    </span>
                  )}
                  {workspaceSub?.maxEmployees && (
                    <span className="text-xs text-muted-foreground">
                      Seat Capacity:{" "}
                      <strong className="font-semibold text-foreground tabular-nums">
                        {workspaceSub.usage?.employees ?? 0} / {workspaceSub.maxEmployees} employees
                      </strong>
                    </span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Your base HRMS subscription and employee seat capacities are billed separately from standalone add-on extensions below.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="soft" asChild>
                  <Link to="/subscription">
                    <i className="ph ph-sliders-horizontal text-sm" />
                    <span>Upgrade or Manage Plan</span>
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* D. MAIN WORKSPACE GRID: STRUCTURED FILTER SIDEBAR + ADD-ON CATALOG */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Filter Sidebar */}
            <Card className="lg:col-span-3 border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-4 space-y-5">
                {/* Search Input */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Search Extensions
                  </label>
                  <div className="relative">
                    <i className="ph ph-magnifying-glass text-sm text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by name or feature..."
                      className="pl-9 pr-8 h-9 text-sm rounded-lg"
                    />
                    {search && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => setSearch("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <i className="ph ph-x text-sm" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Sharpen Core Module Filter */}
                <div className="space-y-1.5 pt-3 border-t border-border/70">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Sharpen Core Module
                  </label>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setFilterCoreModule("all")}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                        filterCoreModule === "all"
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      All Modules
                    </button>
                    {CORE_MODULES.map((cm) => (
                      <button
                        key={cm.key}
                        type="button"
                        onClick={() => setFilterCoreModule(cm.key)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          filterCoreModule === cm.key
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        }`}
                      >
                        {cm.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Status Quick Filters */}
                <div className="space-y-1.5 pt-3 border-t border-border/70">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Filter by Status
                    </label>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="space-y-1">
                    {[
                      { id: "all", label: "All Add-ons", count: summaryCounts.total, icon: "ph-squares-four" },
                      { id: "installed", label: "Active & Installed", count: summaryCounts.installed, icon: "ph-check-circle" },
                      ...(summaryCounts.disabled > 0
                        ? [{ id: "disabled", label: "Disabled", count: summaryCounts.disabled, icon: "ph-pause-circle" }]
                        : []),
                      { id: "coming_soon", label: "Pre-Booking", count: addOnProducts.filter(isProductComingSoon).length, icon: "ph-clock" },
                      { id: "available", label: "Available", count: summaryCounts.available, icon: "ph-sparkle" },
                      { id: "free", label: "Free Extensions", count: summaryCounts.free, icon: "ph-gift" },
                      { id: "paid", label: "Pro Add-ons", count: summaryCounts.paid, icon: "ph-crown-simple" },
                    ].map((filter) => {
                      const active = statusFilter === filter.id;
                      return (
                        <button
                          key={filter.id}
                          type="button"
                          onClick={() => setStatusFilter(filter.id as StatusQuickFilter)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <i className={`ph ${filter.icon} text-sm shrink-0`} />
                            <span className="truncate">{filter.label}</span>
                          </span>
                          <span
                            className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                              active
                                ? "bg-primary-foreground/20 text-primary-foreground font-semibold"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {filter.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Categories */}
                <div className="space-y-1.5 pt-3 border-t border-border/70">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Categories
                  </label>
                  <div className="space-y-1 max-h-[420px] overflow-y-auto pr-1">
                    <button
                      type="button"
                      onClick={() => setFilterCategory("all")}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                        filterCategory === "all"
                          ? "bg-primary/10 text-primary font-semibold border border-primary/20"
                          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground font-medium border border-transparent"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <i className="ph ph-grid-four text-sm shrink-0" />
                        <span>All Categories</span>
                      </span>
                      <span className="text-[11px] tabular-nums bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md">
                        {summaryCounts.total}
                      </span>
                    </button>

                    {dynamicCategories.map(([cat, count]) => {
                      const active = filterCategory.toLowerCase() === cat.toLowerCase();
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFilterCategory(cat)}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            active
                              ? "bg-primary/10 text-primary font-semibold border border-primary/20"
                              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground font-medium border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <i className={`ph ${getCategoryPhosphorIcon(cat)} text-sm shrink-0 opacity-80`} />
                            <span className="truncate">{cat}</span>
                          </span>
                          <span className="text-[11px] tabular-nums bg-muted text-muted-foreground px-1.5 py-0.5 rounded-md shrink-0 ml-1">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Main Add-on Cards Column */}
            <div className="lg:col-span-9 min-w-0 space-y-4">
              {/* Active Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                  <span>
                    Showing{" "}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {filteredProducts.length}
                    </strong>{" "}
                    of{" "}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {summaryCounts.total}
                    </strong>{" "}
                    add-ons
                  </span>
                  {filterCategory !== "all" && (
                    <Badge variant="outline" className="gap-1.5 font-medium">
                      <span>Category: {filterCategory}</span>
                      <button
                        type="button"
                        aria-label="Remove category filter"
                        onClick={() => setFilterCategory("all")}
                        className="hover:text-destructive"
                      >
                        <i className="ph ph-x text-[11px]" />
                      </button>
                    </Badge>
                  )}
                  {statusFilter !== "all" && (
                    <Badge variant="outline" className="gap-1.5 font-medium capitalize">
                      <span>Status: {statusFilter}</span>
                      <button
                        type="button"
                        aria-label="Remove status filter"
                        onClick={() => setStatusFilter("all")}
                        className="hover:text-destructive"
                      >
                        <i className="ph ph-x text-[11px]" />
                      </button>
                    </Badge>
                  )}
                </div>

                {hasActiveFilters && (
                  <Button size="xs" variant="ghost" onClick={handleResetFilters}>
                    <i className="ph ph-arrow-counter-clockwise text-xs" />
                    <span>Clear Filters</span>
                  </Button>
                )}
              </div>

              {/* Loading / Empty / Cards Grid */}
              {isCatalogLoading ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="py-20 flex flex-col items-center justify-center gap-3">
                    <i className="ph ph-spinner-gap text-3xl text-primary animate-spin" />
                    <p className="text-sm text-muted-foreground">Loading marketplace catalog...</p>
                  </CardContent>
                </Card>
              ) : filteredProducts.length === 0 ? (
                <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                  <CardContent className="py-16 text-center space-y-3">
                    <div className="size-12 rounded-xl bg-muted/60 border border-border/80 flex items-center justify-center mx-auto text-muted-foreground">
                      <i className="ph-duotone ph-storefront text-2xl" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">No matching add-ons found</h3>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      No extensions match your current search or filters. Clear active filters to view all available modules.
                    </p>
                    <Button size="sm" variant="outline" onClick={handleResetFilters}>
                      Clear all filters
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredProducts.map((product) => {
                    const comingSoon = isProductComingSoon(product);
                    const isPreBooked = Boolean(preBookedSlugs[(product.slug || "").toLowerCase()]);
                    const disabled = isProductDisabled(product);
                    const installed = isProductInstalled(product);
                    const planIncluded = isProductPlanIncluded(product);
                    const isFree = isProductFree(product);
                    const monthlyVal = getProductMonthlyPrice(product);
                    const yearlyVal = getProductYearlyPrice(product);

                    return (
                      <Card
                        key={product.id}
                        className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-card shadow-xs hover:shadow-md transition-all duration-200 group ${
                          comingSoon
                            ? "border-violet-500/40"
                            : disabled
                            ? "border-amber-500/40"
                            : installed
                              ? "border-emerald-500/40"
                              : "border-border/80"
                        }`}
                      >
                        <CardContent className="p-4 flex-1 flex flex-col gap-3">
                          {/* Top Row: Add-on Image Thumbnail + Status & Tier Badges */}
                          <div className="flex items-start justify-between gap-3">
                            <div
                              className="cursor-pointer group-hover:scale-[1.03] transition-transform"
                              onClick={() => setSelectedProductForDetails(product)}
                            >
                              <AddonThumbnail product={product} size="md" />
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {comingSoon ? (
                                <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25 text-[10px]">
                                  Pre-Booking · Coming Soon
                                </Badge>
                              ) : planIncluded ? (
                                <Badge variant="purple" className="text-[10px]">
                                  Included
                                </Badge>
                              ) : isFree ? (
                                <Badge variant="info" className="text-[10px]">
                                  Free
                                </Badge>
                              ) : (
                                <Badge variant="soft" className="text-[10px]">
                                  Pro
                                </Badge>
                              )}

                              {!comingSoon && (installed || disabled ? (
                                <Switch
                                  checked={installed && !disabled}
                                  disabled={
                                    actionLoadingSlug === product.slug ||
                                    (installed && !disabled && !canDisableProduct(product))
                                  }
                                  onCheckedChange={(checked) => {
                                    if (checked && disabled) {
                                      handleEnableAddon(product);
                                    } else if (!checked && installed && canDisableProduct(product)) {
                                      handleDisableAddon(product);
                                    }
                                  }}
                                  aria-label={`Toggle ${product.name}`}
                                />
                              ) : (
                                  <Switch
                                    checked={false}
                                    onCheckedChange={() => setSelectedProductForDetails(product)}
                                    aria-label={`Connect ${product.name}`}
                                  />
                                ))}
                            </div>
                          </div>

                          {/* Category & Add-on Title */}
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {product.category || "Extension"}
                            </p>
                            <h3
                              className="text-base font-semibold text-foreground leading-snug line-clamp-1 group-hover:text-primary transition-colors cursor-pointer"
                              onClick={() => setSelectedProductForDetails(product)}
                              title={product.name}
                            >
                              {product.name}
                            </h3>
                          </div>

                          {/* Description */}
                          <p
                            className="text-xs text-muted-foreground leading-relaxed line-clamp-2 flex-1 cursor-pointer"
                            onClick={() => setSelectedProductForDetails(product)}
                          >
                            {product.description}
                          </p>

                          {(() => {
                            const vcState = vcProviderBySlug.get(String(product.slug || "").toLowerCase());
                            if (vcState) {
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                                  <Badge
                                    variant={
                                      vcState.connection?.connected
                                        ? vcState.connection?.healthStatus === "healthy"
                                          ? "success"
                                          : "destructive"
                                        : "secondary"
                                    }
                                  >
                                    {vcState.connection?.connected
                                      ? vcState.connection?.healthStatus === "healthy"
                                        ? "OAuth Connected"
                                        : "Reconnect Needed"
                                      : "OAuth Not Connected"}
                                  </Badge>
                                  <Link
                                    to={`/addons/${vcState.addonSlug}` as any}
                                    className="font-semibold text-primary hover:underline"
                                  >
                                    Manage &amp; Modules →
                                  </Link>
                                </div>
                              );
                            }

                            const slugKey = String(product.slug || "").toLowerCase();
                            const mailState = mailStatusBySlug.get(slugKey);
                            if (mailState) {
                              const badgeLabel = !installed
                                ? "Default Mail Still Works Free"
                                : mailState.connected > 0
                                  ? `Connected (${mailState.connected})`
                                  : mailState.reauth > 0
                                    ? "Reconnect Needed"
                                    : "Purchased · Not Connected";
                              const badgeVariant = !installed
                                ? "secondary"
                                : mailState.connected > 0
                                  ? "success"
                                  : mailState.reauth > 0
                                    ? "destructive"
                                    : "outline";
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                                  <Badge variant={badgeVariant as any}>{badgeLabel}</Badge>
                                  <Link
                                    to={(installed ? "/settings/email-accounts" : "/tenant/mail-settings") as any}
                                    className="font-semibold text-primary hover:underline"
                                  >
                                    {installed ? "Connect Mailbox →" : "Default Mail Settings →"}
                                  </Link>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          {/* Pricing Strip */}
                          <div className="pt-3 border-t border-border/70 flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground font-medium">Pricing</span>
                            <span className="font-semibold text-foreground tabular-nums text-right">
                              {planIncluded ? (
                                <span className="text-purple-600 dark:text-purple-400">Included in Plan</span>
                              ) : isFree || (monthlyVal === 0 && (yearlyVal === null || yearlyVal === 0)) ? (
                                <span className="text-sky-600 dark:text-sky-400">Free</span>
                              ) : (
                                <span className="inline-flex items-baseline gap-1.5 flex-wrap justify-end">
                                  <span>
                                    {formatSystemAmount(monthlyVal)}
                                    <span className="text-[11px] font-normal text-muted-foreground">/mo</span>
                                  </span>
                                  {yearlyVal !== null && (
                                    <span className="text-[11px] font-normal text-muted-foreground">
                                      ({formatSystemAmount(yearlyVal)}/yr)
                                    </span>
                                  )}
                                </span>
                              )}
                            </span>
                          </div>
                        </CardContent>

                        {/* Action Footer */}
                        <div className="px-4 pb-4 pt-0 flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0"
                            onClick={() => setSelectedProductForDetails(product)}
                          >
                            Details
                          </Button>

                          <div className="flex-1 min-w-0 flex items-center gap-1.5">
                            {comingSoon ? (
                              <Button
                                size="sm"
                                variant={isPreBooked ? "outline" : "soft"}
                                className="w-full"
                                onClick={() => handlePreBookAddon(product)}
                              >
                                <i className={`ph ${isPreBooked ? "ph-check-circle text-emerald-600" : "ph-clock"} text-sm`} />
                                <span>{isPreBooked ? "Pre-Booked" : "Pre-Book (Coming Soon)"}</span>
                              </Button>
                            ) : disabled ? (
                              <Button
                                size="sm"
                                variant="warning"
                                className="w-full"
                                disabled={actionLoadingSlug === product.slug}
                                onClick={() => handleEnableAddon(product)}
                              >
                                {actionLoadingSlug === product.slug ? (
                                  <i className="ph ph-spinner-gap text-sm animate-spin" />
                                ) : (
                                  <i className="ph ph-lightning text-sm" />
                                )}
                                <span>Enable</span>
                              </Button>
                            ) : installed ? (
                              <>
                                <Button size="sm" variant="soft" className="flex-1" asChild>
                                  <Link to={getLaunchUrl(product) as any}>
                                    <i className="ph ph-arrow-square-out text-sm" />
                                    <span>Open</span>
                                  </Link>
                                </Button>
                                {canDisableProduct(product) && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="px-2.5 text-muted-foreground hover:text-destructive hover:border-destructive/40 shrink-0"
                                    disabled={actionLoadingSlug === product.slug}
                                    onClick={() => handleDisableAddon(product)}
                                    title="Disable this add-on for your workspace"
                                  >
                                    {actionLoadingSlug === product.slug ? (
                                      <i className="ph ph-spinner-gap text-sm animate-spin" />
                                    ) : (
                                      <span>Disable</span>
                                    )}
                                  </Button>
                                )}
                              </>
                            ) : isFree || planIncluded ? (
                              <Button
                                size="sm"
                                variant="success"
                                className="w-full"
                                disabled={installingSlug === product.slug}
                                onClick={() => handleInstallFree(product)}
                              >
                                {installingSlug === product.slug ? (
                                  <>
                                    <i className="ph ph-spinner-gap text-sm animate-spin" />
                                    <span>Installing...</span>
                                  </>
                                ) : (
                                  <>
                                    <i className="ph ph-download-simple text-sm" />
                                    <span>Install</span>
                                  </>
                                )}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="primary"
                                className="w-full"
                                onClick={() => handleStartCheckout(product)}
                              >
                                <i className="ph ph-shopping-bag text-sm" />
                                <span>Purchase</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {(filterCategory === "all" || filterCategory.toLowerCase().includes("video")) &&
                Array.isArray(vcOverview?.futureProviders) &&
                vcOverview.futureProviders.length > 0 && (
                  <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-foreground">
                            Upcoming Video Conferencing Integrations (Coming Soon)
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Architected on our pluggable Video Conferencing Registry for seamless rollout into Recruitment, HR Meetings, Projects, CRM, and Helpdesk.
                          </p>
                        </div>
                        <Badge variant="outline">Roadmap</Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {vcOverview.futureProviders.map((fp: any) => (
                          <div key={fp.id} className="rounded-lg border border-border/70 bg-background p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-foreground truncate">{fp.name}</span>
                              <Badge variant="outline" className="text-[10px]">Coming Soon</Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-2">{fp.tagline}</p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
            </div>
          </div>

          {/* E. ADD-ON DETAILS MODAL */}
          <Dialog
            open={!!selectedProductForDetails}
            onOpenChange={(open) => !open && setSelectedProductForDetails(null)}
          >
            <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
              {selectedProductForDetails &&
                (() => {
                  const product = selectedProductForDetails;
                  const comingSoon = isProductComingSoon(product);
                  const isPreBooked = Boolean(preBookedSlugs[(product.slug || "").toLowerCase()]);
                  const disabled = isProductDisabled(product);
                  const installed = isProductInstalled(product);
                  const planIncluded = isProductPlanIncluded(product);
                  const isFree = isProductFree(product);
                  const monthlyVal = getProductMonthlyPrice(product);
                  const yearlyVal = getProductYearlyPrice(product);

                  return (
                    <div className="space-y-4">
                      {/* ── SCREENSHOT 2 PRESENTATION MODEL: [ORG LOGO] + [ADDON LOGO] ── */}
                      <AddonConnectModalShowcase
                        addonName={product.name}
                        description={product.longDescription || product.long_description || product.description}
                        addonImageUrl={resolveAddonImageUrl(product)}
                        addonLogo={
                          !resolveAddonImageUrl(product) ? (
                            <i
                              className={`ph-duotone ${getCategoryPhosphorIcon(product.category, product.name)} text-2xl text-primary`}
                            />
                          ) : undefined
                        }
                        permissions={
                          Array.isArray(product.features) && product.features.length > 0
                            ? product.features
                            : [
                                `Enable ${product.name} inside your organization workspace`,
                                "Apply role-based access controls and multi-tenant data isolation",
                                "Synchronize activity and audit logs for authorized members",
                              ]
                        }
                      />

                      {/* License Rate Summary */}
                      <div className="p-3.5 bg-muted/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-border/80">
                        <div>
                          <span className="text-xs text-muted-foreground">License Rate</span>
                          <div className="text-base font-bold text-primary tabular-nums mt-0.5">
                            {planIncluded ? (
                              "Included with Workspace Plan"
                            ) : isFree || (monthlyVal === 0 && (yearlyVal === null || yearlyVal === 0)) ? (
                              "Free (No Payment Required)"
                            ) : (
                              <div className="space-y-0.5">
                                <div>{formatSystemAmount(monthlyVal)} / month</div>
                                {yearlyVal !== null && (
                                  <div className="text-xs text-muted-foreground font-normal">
                                    {formatSystemAmount(yearlyVal)} / year (Annual Billing)
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div>
                          {comingSoon ? (
                            <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25">
                              Pre-Booking · Coming Soon
                            </Badge>
                          ) : disabled ? (
                            <Badge variant="warning">Disabled in Workspace</Badge>
                          ) : installed ? (
                            <Badge variant="success">Active in Workspace</Badge>
                          ) : (
                            <Badge variant="outline">Ready to Activate</Badge>
                          )}
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <DialogFooter className="flex justify-end items-center gap-2 w-full pt-3 border-t border-border/70">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedProductForDetails(null)}
                        >
                          Cancel
                        </Button>

                        <div className="flex items-center gap-2">
                          {comingSoon ? (
                            <Button
                              size="sm"
                              variant={isPreBooked ? "outline" : "primary"}
                              onClick={() => handlePreBookAddon(product)}
                            >
                              <i className={`ph ${isPreBooked ? "ph-check-circle text-emerald-600" : "ph-clock"} text-sm`} />
                              <span>{isPreBooked ? "Pre-Booked (Notified at Launch)" : "Pre-Book (Coming Soon)"}</span>
                            </Button>
                          ) : disabled ? (
                            <Button
                              size="sm"
                              variant="warning"
                              disabled={actionLoadingSlug === product.slug}
                              onClick={() => {
                                setSelectedProductForDetails(null);
                                handleEnableAddon(product);
                              }}
                            >
                              {actionLoadingSlug === product.slug ? (
                                <i className="ph ph-spinner-gap text-sm animate-spin" />
                              ) : (
                                <i className="ph ph-lightning text-sm" />
                              )}
                              <span>Enable Add-on</span>
                            </Button>
                          ) : installed ? (
                            <>
                              {canDisableProduct(product) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-destructive hover:bg-destructive/10 border-destructive/30"
                                  disabled={actionLoadingSlug === product.slug}
                                  onClick={() => {
                                    setSelectedProductForDetails(null);
                                    handleDisableAddon(product);
                                  }}
                                >
                                  {actionLoadingSlug === product.slug ? (
                                    <i className="ph ph-spinner-gap text-sm animate-spin" />
                                  ) : (
                                    <span>Disable Add-on</span>
                                  )}
                                </Button>
                              )}
                              <Button size="sm" variant="primary" asChild>
                                <Link to={getLaunchUrl(product) as any}>
                                  <span>Connect now</span>
                                </Link>
                              </Button>
                            </>
                          ) : isFree || planIncluded ? (
                            <Button
                              size="sm"
                              variant="success"
                              disabled={installingSlug === product.slug}
                              onClick={() => {
                                setSelectedProductForDetails(null);
                                handleInstallFree(product);
                              }}
                            >
                              {installingSlug === product.slug ? (
                                <>
                                  <i className="ph ph-spinner-gap text-sm animate-spin" />
                                  <span>Installing...</span>
                                </>
                              ) : (
                                <>
                                  <i className="ph ph-download-simple text-sm" />
                                  <span>Install Free</span>
                                </>
                              )}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                setSelectedProductForDetails(null);
                                handleStartCheckout(product);
                              }}
                            >
                              <i className="ph ph-shopping-bag text-sm" />
                              <span>Purchase &amp; Activate</span>
                            </Button>
                          )}
                        </div>
                      </DialogFooter>
                    </div>
                  );
                })()}
            </DialogContent>
          </Dialog>

          {/* F. CHECKOUT MODAL */}
          <Dialog
            open={!!checkoutProduct}
            onOpenChange={(open) => {
              if (
                !open &&
                checkoutStep !== "creating_order" &&
                checkoutStep !== "launching_gateway" &&
                checkoutStep !== "verifying" &&
                checkoutStep !== "fulfilling"
              ) {
                setCheckoutProduct(null);
                setCheckoutStep("idle");
                setCreatedOrder(null);
                setCheckoutError(null);
              }
            }}
          >
            <DialogContent className="sm:max-w-md">
              {checkoutProduct &&
                (() => {
                  const priceVal = getProductMonthlyPrice(checkoutProduct);
                  return (
                    <div className="space-y-4">
                      <DialogHeader>
                        <DialogTitle className="text-base font-semibold flex items-center gap-2">
                          <i className="ph-duotone ph-credit-card text-xl text-primary" />
                          <span>Checkout: {checkoutProduct.name}</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                          Server-authoritative payment powered by Razorpay.
                        </DialogDescription>
                      </DialogHeader>

                      {/* Order Summary */}
                      <div className="p-3.5 bg-muted/40 rounded-xl border border-border/80 space-y-2 text-xs">
                        <div className="flex justify-between items-center gap-2">
                          <span className="text-muted-foreground">Add-on</span>
                          <span className="font-semibold text-foreground text-right">{checkoutProduct.name}</span>
                        </div>
                        <div className="flex justify-between items-center gap-2">
                          <span className="text-muted-foreground">Billing Interval</span>
                          <Badge variant="outline" className="text-[11px]">1 Month</Badge>
                        </div>
                        <div className="flex justify-between items-center gap-2 pt-2 border-t border-border/70">
                          <span className="font-semibold text-foreground">Authoritative Amount</span>
                          <span className="text-base font-bold text-primary tabular-nums">
                            {formatSystemAmount(priceVal)}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Taxes are calculated and sealed server-side upon order creation.
                        </p>
                      </div>

                      {/* Checkout Status Alerts */}
                      {checkoutStep === "creating_order" && (
                        <Alert variant="info" className="text-xs">
                          <div className="flex items-center gap-2">
                            <i className="ph ph-spinner-gap text-base animate-spin shrink-0" />
                            <span>Creating immutable order snapshot on server...</span>
                          </div>
                        </Alert>
                      )}

                      {checkoutStep === "launching_gateway" && (
                        <Alert variant="info" className="text-xs">
                          <div className="flex items-center gap-2">
                            <i className="ph ph-spinner-gap text-base animate-spin shrink-0" />
                            <span>Opening Razorpay Checkout window...</span>
                          </div>
                        </Alert>
                      )}

                      {checkoutStep === "verifying" && (
                        <Alert variant="warning" className="text-xs">
                          <div className="flex items-start gap-2">
                            <i className="ph ph-spinner-gap text-base animate-spin shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Gateway Payment Received</p>
                              <p className="text-[11px]">Awaiting server webhook verification...</p>
                            </div>
                          </div>
                        </Alert>
                      )}

                      {checkoutStep === "fulfilling" && (
                        <Alert variant="info" className="text-xs">
                          <div className="flex items-start gap-2">
                            <i className="ph ph-spinner-gap text-base animate-spin shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Payment Settled (PAID)</p>
                              <p className="text-[11px]">Granting workspace add-on entitlements...</p>
                            </div>
                          </div>
                        </Alert>
                      )}

                      {checkoutStep === "settled" && (
                        <Alert variant="success" className="text-xs">
                          <div className="flex items-start gap-2">
                            <i className="ph-fill ph-check-circle text-base shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Payment Verified &amp; Settled</p>
                              <p className="text-[11px]">This add-on is now active in your workspace.</p>
                            </div>
                          </div>
                        </Alert>
                      )}

                      {checkoutStep === "pending_settlement" && (
                        <Alert variant="warning" className="text-xs">
                          <div className="flex items-start gap-2">
                            <i className="ph ph-clock text-base shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Settlement In Progress</p>
                              <p className="text-[11px]">
                                Payment confirmed by gateway. Entitlement will activate automatically once webhook processing completes.
                              </p>
                            </div>
                          </div>
                        </Alert>
                      )}

                      {(checkoutStep === "error" || checkoutStep === "failed") && (
                        <Alert variant="danger" className="text-xs">
                          <div className="flex items-start gap-2">
                            <i className="ph ph-warning-circle text-base shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Checkout Incomplete</p>
                              <p className="text-[11px]">
                                {checkoutError || "An error occurred during checkout or settlement."}
                              </p>
                            </div>
                          </div>
                        </Alert>
                      )}

                      {/* Security Footer Note */}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <i className="ph-fill ph-shield-check text-emerald-600 dark:text-emerald-400 text-sm shrink-0" />
                        <span>HMAC-SHA256 Webhook Verification • Server-Authoritative Pricing</span>
                      </div>

                      <DialogFooter className="flex justify-between sm:justify-between items-center pt-3 border-t border-border/70">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setCheckoutProduct(null);
                            setCheckoutStep("idle");
                          }}
                          disabled={checkoutStep === "creating_order" || checkoutStep === "launching_gateway"}
                        >
                          {checkoutStep === "settled"
                            ? "Done"
                            : checkoutStep === "pending_settlement"
                              ? "Close"
                              : "Cancel"}
                        </Button>

                        <div className="flex items-center gap-2">
                          {checkoutStep === "idle" && (
                            <Button size="sm" variant="primary" onClick={executeRazorpayCheckout}>
                              <i className="ph ph-credit-card text-sm" />
                              <span>Pay with Razorpay</span>
                            </Button>
                          )}

                          {(typeof process !== "undefined" ? process.env.NODE_ENV !== "production" : false) &&
                            createdOrder &&
                            checkoutStep !== "settled" && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={handleSimulateDevSettlement}
                              >
                                <i className="ph ph-arrows-clockwise text-sm" />
                                <span>Simulate Settlement</span>
                              </Button>
                            )}
                        </div>
                      </DialogFooter>
                    </div>
                  );
                })()}
            </DialogContent>
          </Dialog>
        </div>
      </TooltipProvider>
    </PlanGuard>
  );
}

export default MarketplacePage;
