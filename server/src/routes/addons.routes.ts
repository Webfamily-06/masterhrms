import { Router, Response } from "express";
import crypto from "crypto";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isTenantAdminRole } from "../lib/super-audit";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { TenantSequenceService } from "../services/tenant-sequence.service";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import {
  verifyRazorpayPayment,
  captureAndVerifyPayPalOrder,
  verifyStripePayment,
} from "../services/gateway-verification.service";
import { getAuthoritativeCanonicalInvoice } from "../services/invoice-engine.service";
import { generateInvoicePdf } from "../services/invoice-pdf.service";
import { sendPaymentConfirmationEmail, sendSubscriptionLifecycleEmail } from "../lib/email";
import { WhatsAppTemplateService } from "../services/whatsapp-template.service";
import { broadcastToTenant } from "../socket";
import { resolveBranding } from "../services/branding/branding-resolver.service";
import { SettingsService } from "../services/settings/settings.service";
import { getAddonParentCoreModule } from "../lib/core-modules";
import {
  resolveTenantCoreModules,
  isAddonParentCoreModuleActive,
} from "../services/core-modules.service";
import {
  UnifiedCatalogService,
  getUnifiedSuiteByExactSlug,
  getUnifiedSuiteConnectorSettingKey,
} from "../services/unified-catalog.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const addonsRouter = Router();

async function resolveWorkspaceBillingContext(tenantId?: string | null) {
  const scope = tenantId ? "TENANT" : "PLATFORM";
  const [branding, paymentsGroup] = await Promise.all([
    resolveBranding({ scope, tenantId: tenantId || null }).catch(() => null),
    SettingsService.getGroup(scope, tenantId || null, "payments").catch(() => null),
  ]);
  const pv = paymentsGroup?.values || {};
  const ps = paymentsGroup?.sources || {};
  const workspaceCurrency = branding?.locale?.defaultCurrency || "INR";
  const currency =
    (ps["payments.currency"] === "TENANT" || ps["payments.currency"] === "PLATFORM") && pv["payments.currency"]
      ? String(pv["payments.currency"]).toUpperCase()
      : workspaceCurrency.toUpperCase();
  const currencySymbol =
    branding?.locale?.currencySymbol || (currency === "USD" ? "$" : currency === "EUR" ? "€" : "₹");
  const rawKeyId =
    pv["payments.razorpay_key_id"] ||
    process.env.RAZORPAY_KEY_ID ||
    "rzp_test_MasterHRMSKey";
  const isNonProd = process.env.NODE_ENV !== "production";
  const keyId = isNonProd && String(rawKeyId).startsWith("rzp_live_") ? "rzp_test_MasterHRMSKey" : rawKeyId;
  const appName = branding?.appName || "Master HRMS & ERP";

  return { currency, currencySymbol, keyId, appName };
}

function requireAddonAdmin(req: AuthRequest, res: Response, next: Function) {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const denied = Array.isArray(req.user.deniedPermissions) ? req.user.deniedPermissions : [];
  if (
    denied.length > 0 &&
    (matchesPermissionCode("tenant.addons.manage", denied) ||
      matchesPermissionCode("addons.manage", denied) ||
      matchesPermissionCode("tenant.billing.manage", denied) ||
      matchesPermissionCode("billing.manage", denied))
  ) {
    return res.status(403).json({
      error: "Forbidden: Add-on management permission is explicitly denied for your account.",
      code: "RBAC_EXPLICIT_DENY",
    });
  }
  const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().trim();
  const perms = (req.user.permissions || []).map((p) => String(p).toLowerCase().trim());
  const isAdmin =
    isTenantAdminRole(req.user.roles) ||
    [
      "workspace admin",
      "tenant admin",
      "organization admin",
      "company admin",
      "administrator",
      "super admin",
      "owner",
      "admin",
    ].includes(wsRole) ||
    perms.includes("*") ||
    perms.includes("tenant.addons.manage") ||
    perms.includes("addons.manage") ||
    perms.includes("tenant.billing.manage") ||
    perms.includes("billing.manage");

  if (!isAdmin) {
    return res.status(403).json({
      error: "Forbidden: Workspace administrator permissions required.",
      code: "TENANT_ADMIN_REQUIRED",
    });
  }
  return next();
}

export function doesPaidOrderMatchAddonSlug(order: any, cleanSlug: string): boolean {
  if (!order) return false;
  const target = String(cleanSlug || "").trim().toLowerCase();
  if (!target) return false;
  const expectedPrefixed = `addon_${target}`;

  let snap: any = order.priceSnapshot;
  if (typeof snap === "string") {
    try {
      snap = JSON.parse(snap);
    } catch {
      return false;
    }
  }
  if (!snap || typeof snap !== "object") return false;

  const directSlug = String(snap.addonSlug || snap.slug || snap.itemSlug || "").trim().toLowerCase();
  if (directSlug === target || directSlug === expectedPrefixed) {
    return true;
  }

  const items = Array.isArray(snap.items)
    ? snap.items
    : Array.isArray(snap.lineItems)
      ? snap.lineItems
      : [];

  return items.some((it: any) => {
    if (!it || typeof it !== "object") return false;
    const candidates = [it.addonSlug, it.slug, it.itemSlug, it.itemId, it.catalogItemId, it.planId]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter(Boolean);
    return candidates.some((c) => c === target || c === expectedPrefixed);
  });
}

export function isValidOfflineReceiptUrl(rawUrl: unknown): { valid: boolean; reason?: string; code?: string } {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { valid: false, reason: "Payment proof receipt URL is required.", code: "RECEIPT_REQUIRED" };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) {
    return { valid: false, reason: "Invalid payment receipt URL length or characters.", code: "INVALID_RECEIPT_URL" };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("http://")
  ) {
    return {
      valid: false,
      reason: "Receipt URL must be a verified https:// URL or /uploads/ path.",
      code: "INVALID_RECEIPT_URL",
    };
  }
  if (
    lower.includes("unsplash.com") ||
    lower.includes("placeholder") ||
    lower.includes("dummy") ||
    lower.includes("example.com")
  ) {
    return {
      valid: false,
      reason: "Placeholder receipt URLs are not accepted as payment evidence.",
      code: "PLACEHOLDER_RECEIPT_REJECTED",
    };
  }
  if (trimmed.startsWith("/uploads/")) {
    if (trimmed.includes("..") || trimmed.includes("\\")) {
      return { valid: false, reason: "Invalid /uploads/ receipt path.", code: "INVALID_RECEIPT_URL" };
    }
    return { valid: true };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return {
        valid: false,
        reason: "Receipt URL must use https:// or /uploads/.",
        code: "INVALID_RECEIPT_URL",
      };
    }
    return { valid: true };
  } catch {
    return {
      valid: false,
      reason: "Receipt URL must be a valid https:// URL or /uploads/ path.",
      code: "INVALID_RECEIPT_URL",
    };
  }
}

async function createAddonRazorpayOrder(params: {
  tenantId: string;
  amountInPaise: number;
  currency: string;
  receipt: string;
  addonSlug: string;
  fallbackKeyId: string;
}): Promise<{
  ok: boolean;
  orderId?: string;
  keyId?: string;
  mode?: "razorpay" | "test_mock";
  status?: number;
  code?: string;
  error?: string;
}> {
  const [platformPayments, tenantPayments] = await Promise.all([
    SettingsService.getGroup("PLATFORM", null, "payments", { decryptSecrets: true }).catch(() => null),
    SettingsService.getGroup("TENANT", params.tenantId, "payments", { decryptSecrets: true }).catch(() => null),
  ]);
  const pv = platformPayments?.values || {};
  const tv = tenantPayments?.values || {};

  const rawKeyId = String(
    pv["payments.razorpay_key_id"] ||
      tv["payments.razorpay_key_id"] ||
      process.env.RAZORPAY_KEY_ID ||
      ""
  ).trim();
  const rawKeySecret = String(
    pv["payments.razorpay_key_secret"] ||
      tv["payments.razorpay_key_secret"] ||
      process.env.RAZORPAY_KEY_SECRET ||
      ""
  ).trim();

  const isNonProd = process.env.NODE_ENV !== "production";
  const isLiveKeyBlocked = isNonProd && rawKeyId.startsWith("rzp_live_");
  const isPlaceholderKey =
    !rawKeyId ||
    rawKeyId === "rzp_test_MasterHRMSKey" ||
    rawKeyId.includes("placeholder") ||
    rawKeyId.includes("xxxx");
  const isPlaceholderSecret =
    !rawKeySecret ||
    rawKeySecret.includes("••••") ||
    rawKeySecret.includes("placeholder") ||
    rawKeySecret.includes("xxxx");

  const isConfigured = !isLiveKeyBlocked && !isPlaceholderKey && !isPlaceholderSecret;

  if (isConfigured) {
    try {
      const authHeader = "Basic " + Buffer.from(`${rawKeyId}:${rawKeySecret}`).toString("base64");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const resp = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          amount: Math.max(100, Math.round(params.amountInPaise)),
          currency: String(params.currency || "INR").toUpperCase(),
          receipt: String(params.receipt || `addon_${Date.now()}`).slice(0, 40),
          notes: {
            tenantId: params.tenantId,
            addonSlug: params.addonSlug,
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data: any = await resp.json().catch(() => ({}));
      if (!resp.ok || typeof data?.id !== "string" || !data.id.trim()) {
        return {
          ok: false,
          status: 502,
          code: "PAYMENT_GATEWAY_ORDER_FAILED",
          error:
            data?.error?.description ||
            data?.error?.message ||
            `Razorpay order creation failed with HTTP ${resp.status}.`,
        };
      }

      return { ok: true, orderId: data.id.trim(), keyId: rawKeyId, mode: "razorpay" };
    } catch (err: any) {
      return {
        ok: false,
        status: 502,
        code: "PAYMENT_GATEWAY_UNREACHABLE",
        error: `Failed to create Razorpay order: ${err?.message || "Gateway network error"}`,
      };
    }
  }

  const isTestOrMock =
    process.env.NODE_ENV === "test" || process.env.RAZORPAY_MOCK_MODE === "true";
  if (isTestOrMock) {
    return {
      ok: true,
      orderId: `order_test_${crypto.randomBytes(8).toString("hex")}`,
      keyId: params.fallbackKeyId || "rzp_test_MasterHRMSKey",
      mode: "test_mock",
    };
  }

  return {
    ok: false,
    status: 503,
    code: "PAYMENT_GATEWAY_NOT_CONFIGURED",
    error: "Razorpay payment gateway credentials are not configured on this server.",
  };
}

// Enforce authentication and request-scoped tenant context for all tenant addon routes
addonsRouter.use(requireAuth, resolveTenantContext);

export function getRelatedSlugs(cleanSlug: string): string[] {
  const normalized = cleanSlug.trim().toLowerCase();
  const set = new Set<string>([normalized]);

  // Unified Enterprise Suite exact slug / suiteId expansion
  const exactSuite = getUnifiedSuiteByExactSlug(normalized);
  if (exactSuite) {
    set.add(exactSuite.slug.toLowerCase());
    exactSuite.consolidatedSlugs.forEach((s) => set.add(s.toLowerCase()));
  }

  if (normalized.includes("woocommerce")) {
    set.add("woocommerce");
    set.add("woocommerce-sync");
    set.add("woocommerce-hub");
  }
  if (normalized.includes("shopify")) {
    set.add("shopify");
    set.add("shopify-sync");
  }
  if (normalized.includes("google-workspace")) {
    set.add("google-workspace");
    set.add("google-workspace-integration");
  }
  if (normalized.includes("tally")) {
    set.add("tally");
    set.add("tally-importer");
  }
  if (normalized.includes("biometric")) {
    set.add("biometric");
    set.add("biometric-sync");
  }
  if (normalized.includes("okr")) {
    set.add("okr");
    set.add("okr-performance");
  }
  if (normalized.includes("asset")) {
    set.add("assets");
    set.add("asset-management");
  }
  if (normalized.includes("smart-reports") || normalized.includes("smart_reports")) {
    set.add("smart-reports");
    set.add("smart-reports-addon");
    set.add("addon_smart_reports");
    set.add("module-smart-reports");
  }
  if (normalized.includes("smart-dashboard") || normalized.includes("smart_dashboard")) {
    set.add("smart-dashboard");
    set.add("smart-dashboard-analytics");
    set.add("addon_smart_dashboard");
    set.add("module-smart-dashboard");
  }
  if (normalized.includes("ai-business-advisor") || normalized.includes("business-advisor")) {
    set.add("ai-business-advisor");
    set.add("business-advisor");
    set.add("addon_ai_business_advisor");
    set.add("module-ai-business-advisor");
  }
  if (normalized === "ai-studio" || normalized === "unified-ai-studio") {
    [
      "unified-ai-studio",
      "ai-studio",
      "ai-business-advisor",
      "business-advisor",
      "ai-assistant",
      "ai-document",
      "ai-image",
      "ai-ocr",
      "ai-configuration",
    ].forEach((s) => set.add(s));
  }
  if (normalized === "strategy-studio" || normalized === "executive-strategy-studio") {
    [
      "executive-strategy-studio",
      "strategy-studio",
      "planning",
      "business-plan",
      "marketing-plan",
      "business-model",
      "swot",
      "mckinsey-7s",
      "pestel",
      "pest",
      "porters-five-forces",
    ].forEach((s) => set.add(s));
  }
  if (normalized === "two-factor-auth" || normalized === "2fa" || normalized === "two_factor") {
    set.add("two-factor-auth");
    set.add("2fa");
    set.add("two_factor");
  }
  if (normalized === "backup-restore" || normalized === "backup") {
    set.add("backup-restore");
    set.add("backup");
    set.add("restore");
  }
  if (normalized === "outbound-webhooks" || normalized === "webhook" || normalized === "webhooks") {
    set.add("outbound-webhooks");
    set.add("webhook");
    set.add("webhooks");
  }
  if (normalized === "sms-gateway" || normalized === "twilio-sms") {
    set.add("sms-gateway");
    set.add("sms");
    set.add("twilio-sms");
  }
  if (normalized === "whatsapp-alerts" || normalized === "whatsapp_alerts") {
    set.add("whatsapp-alerts");
    set.add("whatsapp");
    set.add("whatsapp_alerts");
  }
  if (normalized === "razorpay-gateway" || normalized === "razorpay") {
    set.add("razorpay-gateway");
    set.add("razorpay");
  }
  if (normalized.includes("project")) {
    set.add("projects");
    set.add("project");
    set.add("project-workspace");
    set.add("project-management");
    set.add("projects-workspace-suite");
  }
  return Array.from(set);
}

/**
 * GET /api/addons/entitlements
 * Returns all active addon entitlements for the current tenant.
 */
addonsRouter.get("/entitlements", async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const [entitlements, platformAddons] = await Promise.all([
      // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /entitlements integrity
      db.tenantAddon.findMany({ where: { tenantId } }),
      db.addon.findMany({ select: { slug: true, status: true } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) }),
    ]);

    const platformDisabledSet = new Set(
      platformAddons
        .filter((a) => String(a.status || "").toLowerCase() !== "active")
        .map((a) => a.slug.toLowerCase())
    );
    const superAdminDisabledSet = new Set<string>();

    const entitlementMap: Record<string, any> = {};
    entitlements.forEach((e) => {
      const slugLower = e.addonSlug.toLowerCase();
      let isExpired = false;
      if (e.status === "trial" && e.trialEndsAt && new Date() > new Date(e.trialEndsAt)) {
        isExpired = true;
      }

      const override = (e as any).superAdminOverride || "inherit";
      const isPlatformDisabled =
        platformDisabledSet.has(slugLower) ||
        getRelatedSlugs(slugLower).some((r) => platformDisabledSet.has(r));
      const isSuperAdminDisabled = override === "force_disabled";
      const isSuperAdminForcedOn = !isPlatformDisabled && override === "force_enabled";

      if (isSuperAdminDisabled) {
        getRelatedSlugs(slugLower).forEach((r) => superAdminDisabledSet.add(r));
      }

      const isInstalled = true;
      const isEnabled =
        !isPlatformDisabled &&
        !isSuperAdminDisabled &&
        (isSuperAdminForcedOn || (!isExpired && e.status !== "disabled"));
      const isActive =
        !isPlatformDisabled &&
        !isSuperAdminDisabled &&
        (isSuperAdminForcedOn || (!isExpired && (e.status === "active" || e.status === "trial")));

      const resolvedStatus = isPlatformDisabled
        ? "platform_disabled"
        : isSuperAdminDisabled
          ? "super_admin_disabled"
          : isExpired
            ? "expired"
            : e.status;

      entitlementMap[e.addonSlug] = {
        id: e.id,
        addonSlug: e.addonSlug,
        status: resolvedStatus,
        plan: e.plan,
        trialEndsAt: e.trialEndsAt,
        renewsAt: e.renewsAt,
        features: e.features,
        superAdminOverride: override,
        superAdminDisabled: isSuperAdminDisabled,
        platformDisabled: isPlatformDisabled,
        reason: isPlatformDisabled
          ? "Disabled platform-wide by Platform Super Admin"
          : isSuperAdminDisabled
            ? (e as any).superAdminOverrideReason || "Disabled for this organization by Platform Super Admin"
            : undefined,
        isInstalled,
        isEnabled,
        isActive,
      };
    });

    // Ensure every platform-disabled slug explicitly resolves as disabled
    for (const pSlug of platformDisabledSet) {
      if (!entitlementMap[pSlug]) {
        entitlementMap[pSlug] = {
          id: `platform-disabled-${pSlug}`,
          addonSlug: pSlug,
          status: "platform_disabled",
          platformDisabled: true,
          isInstalled: false,
          isEnabled: false,
          isActive: false,
          reason: "Disabled platform-wide by Platform Super Admin",
        };
      }
    }

    // Check tenant active subscription for included add-ons
    const activeSub = await db.tenantSubscription.findFirst({
      where: {
        tenantId,
        status: { in: ["active", "trial", "trialing"] },
      },
      include: { plan: true },
    });

    if (activeSub?.plan) {
      const planName = (activeSub.plan.name || "").toLowerCase();
      const planSlug = ((activeSub.plan as any).slug || "").toLowerCase();
      const features = Array.isArray(activeSub.plan.features) ? activeSub.plan.features : [];
      const isSovereignOrGrowth =
        planName.includes("sovereign") ||
        planName.includes("growth") ||
        planSlug.includes("sovereign") ||
        planSlug.includes("growth") ||
        features.some(
          (f: any) =>
            typeof f === "string" &&
            (f.toLowerCase().includes("sovereign") ||
              f.toLowerCase().includes("integration") ||
              f.toLowerCase().includes("all add-on") ||
              f.toLowerCase().includes("all-addon"))
        );

      if (isSovereignOrGrowth) {
        const ALL_INTEGRATIONS = [
          "woocommerce-sync",
          "woocommerce-hub",
          "shopify-sync",
          "google-workspace-integration",
          "tally-importer",
          "whatsapp-alerts",
          "razorpay-gateway",
          "biometric-sync",
          "okr-performance",
          "asset-management",
          "two-factor-auth",
          "backup-restore",
          "activity-logs",
          "internal-reminders",
          "public-api",
          "notice-board",
          "outbound-webhooks",
          "sms-gateway",
          "procurement",
          "smart-reports",
          "smart-dashboard",
          "ai-business-advisor",
          "learning-lms",
          "contracts",
          "budget-planner",
          "swot",
          "pestel",
        ];
        for (const slug of ALL_INTEGRATIONS) {
          const related = getRelatedSlugs(slug);
          const isExplicitlyDisabled =
            platformDisabledSet.has(slug) ||
            superAdminDisabledSet.has(slug) ||
            related.some(
              (r) =>
                platformDisabledSet.has(r) ||
                superAdminDisabledSet.has(r) ||
                entitlementMap[r]?.status === "disabled" ||
                entitlementMap[r]?.status === "super_admin_disabled" ||
                entitlementMap[r]?.status === "platform_disabled"
            );
          if (!entitlementMap[slug]) {
            if (!isExplicitlyDisabled) {
              entitlementMap[slug] = {
                id: `plan-${slug}`,
                addonSlug: slug,
                status: "available_in_plan",
                plan: activeSub.plan.name || "included",
                isPlanIncluded: true,
                isInstalled: false,
                isEnabled: false,
                isActive: false,
              };
            }
          }
        }
      }

      if (Array.isArray(activeSub.plan.includedAddonIds)) {
        for (const addonId of activeSub.plan.includedAddonIds) {
          const slug = String(addonId).toLowerCase();
          const related = getRelatedSlugs(slug);
          const isExplicitlyDisabled =
            platformDisabledSet.has(slug) ||
            superAdminDisabledSet.has(slug) ||
            related.some(
              (r) =>
                platformDisabledSet.has(r) ||
                superAdminDisabledSet.has(r) ||
                entitlementMap[r]?.status === "disabled" ||
                entitlementMap[r]?.status === "super_admin_disabled" ||
                entitlementMap[r]?.status === "platform_disabled"
            );
          if (!entitlementMap[slug]) {
            if (!isExplicitlyDisabled) {
              entitlementMap[slug] = {
                id: `plan-${slug}`,
                addonSlug: slug,
                status: "available_in_plan",
                plan: activeSub.plan.name || "included",
                isPlanIncluded: true,
                isInstalled: false,
                isEnabled: false,
                isActive: false,
              };
            }
          }
        }
      }
    }

    // 2. Free system add-ons available to all tenants across every plan tier
    const FREE_SYSTEM_ADDONS = [
      "two-factor-auth",
      "backup-restore",
      "internal-reminders",
      "public-api",
      "outbound-webhooks",
      "notice-board",
    ];
    for (const slug of FREE_SYSTEM_ADDONS) {
      const related = getRelatedSlugs(slug);
      const isExplicitlyDisabled =
        platformDisabledSet.has(slug) ||
        superAdminDisabledSet.has(slug) ||
        related.some(
          (r) =>
            platformDisabledSet.has(r) ||
            superAdminDisabledSet.has(r) ||
            entitlementMap[r]?.status === "disabled" ||
            entitlementMap[r]?.status === "super_admin_disabled" ||
            entitlementMap[r]?.status === "platform_disabled"
        );
      if (!entitlementMap[slug] && !isExplicitlyDisabled) {
        entitlementMap[slug] = {
          id: `free-${slug}`,
          addonSlug: slug,
          status: "available_in_plan",
          plan: "free_tier",
          isPlanIncluded: true,
          isFree: true,
          isInstalled: false,
          isEnabled: false,
          isActive: false,
        };
      }
    }

    // 3. Evaluate parent Core Module dependencies so add-ons automatically suspend
    //    when their parent Core Module is disabled by Super Admin or Tenant Admin
    const coreModules = await resolveTenantCoreModules(tenantId);
    const activeCoreKeys = new Set(
      coreModules.filter((m) => m.effectiveEnabled).map((m) => m.key)
    );
    const coreModuleByKey = new Map(coreModules.map((m) => [m.key, m]));

    for (const [slug, ent] of Object.entries(entitlementMap)) {
      const parentCore = getAddonParentCoreModule(slug);
      if (parentCore && !activeCoreKeys.has(parentCore)) {
        const parentName = coreModuleByKey.get(parentCore)?.name || parentCore;
        entitlementMap[slug] = {
          ...ent,
          parentCoreModule: parentCore,
          parentCoreDisabled: true,
          isEnabled: false,
          isActive: false,
          status: "parent_core_disabled",
          reason: `Enable Core Module "${parentName}" to use this add-on.`,
        };
      } else if (parentCore) {
        ent.parentCoreModule = parentCore;
      }
    }

    return res.json({ entitlements: entitlementMap, coreModules });
  } catch (err: any) {
    console.error("[addons/entitlements] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch entitlements." });
  }
});

/**
 * GET /api/addons/purchased
 * Returns all installed/purchased add-ons for the authenticated tenant,
 * joined with Addon catalog metadata and authoritative expiry/renewal dates.
 */
addonsRouter.get("/purchased", async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /purchased integrity
    const tenantAddons = await db.tenantAddon.findMany({
      where: {
        tenantId,
        status: { in: ["active", "trial"] },
      },
      orderBy: { createdAt: "desc" },
    });

    const slugs = tenantAddons.map((t) => t.addonSlug);
    // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for addon in GET /purchased is bounded by parent ID set
    const catalogItems = await db.addon.findMany({
      where: { slug: { in: slugs } },
    });
    const catalogMap = new Map(catalogItems.map((c) => [c.slug, c]));

    const paidInvoices = await db.billingInvoice.findMany({
      where: {
        tenantId,
        status: "paid",
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const now = new Date();
    const result = tenantAddons.map((t) => {
      const catalog = catalogMap.get(t.addonSlug);
      const isExpired =
        (t.status === "trial" && t.trialEndsAt && now > new Date(t.trialEndsAt)) ||
        (t.renewsAt && now > new Date(t.renewsAt));

      // Find matching invoice if any
      const matchingInvoice = paidInvoices.find((inv) =>
        inv.planId === `addon_${t.addonSlug}` ||
        inv.planId === t.addonSlug ||
        inv.invoiceNo?.toLowerCase().includes(t.addonSlug.toLowerCase())
      );

      const price = catalog?.priceMonthly != null ? Number(catalog.priceMonthly) : 0;
      const effectiveExpiry = t.renewsAt || t.trialEndsAt || new Date(t.createdAt.getTime() + 365 * 24 * 60 * 60 * 1000);

      return {
        id: t.id,
        addonId: catalog?.id || t.id,
        addonSlug: t.addonSlug,
        name: catalog?.name || t.addonSlug,
        category: catalog?.category || "Extension",
        icon: catalog?.icon || null,
        price,
        status: isExpired ? "expired" : t.status,
        plan: t.plan,
        purchasedAt: t.createdAt.toISOString(),
        expiresAt: effectiveExpiry.toISOString(),
        renewsAt: t.renewsAt ? t.renewsAt.toISOString() : effectiveExpiry.toISOString(),
        trialEndsAt: t.trialEndsAt ? t.trialEndsAt.toISOString() : null,
        paymentMethod: matchingInvoice?.paymentMethod || (price === 0 ? "Free Included" : "Online Gateway"),
        paymentId: matchingInvoice?.gatewayPaymentId || matchingInvoice?.bankTransferRef || null,
        invoiceNo: matchingInvoice?.invoiceNo || null,
        install_url: (catalog as any)?.installUrl || (catalog as any)?.install_url || null,
        features: catalog?.features || t.features || [],
      };
    });

    return res.json(result);
  } catch (err: any) {
    console.error("[addons/purchased] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch purchased add-ons." });
  }
});

/**
 * GET /api/addons/catalog
 * Backward-compatible tenant-scoped add-on catalog endpoint delegating to UnifiedCatalogService.
 */
addonsRouter.get("/catalog", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const productType = typeof req.query.productType === "string" ? req.query.productType : undefined;

    const catalog = await UnifiedCatalogService.getCatalog({
      tenantId,
      isPublicOnly: true,
      category,
      productType,
    });

    return res.json({
      success: true,
      ...catalog,
    });
  } catch (err: any) {
    console.error("[addons/catalog] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch add-on catalog." });
  }
});

/**
 * GET /api/addons/suites
 * Returns all 18 Unified Enterprise Platform Suites with tenant-scoped entitlement status,
 * consolidated sub-capabilities, readiness badges, and active connector toggles.
 */
addonsRouter.get("/suites", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const domainFilter = typeof req.query.domain === "string" ? req.query.domain.trim() : "";
    const readinessFilter = typeof req.query.readiness === "string" ? req.query.readiness.trim().toLowerCase() : "";

    const data = await UnifiedCatalogService.getUnifiedSuitesForTenant(tenantId);

    let suites = data.suites;
    if (domainFilter && domainFilter.toLowerCase() !== "all" && domainFilter.toLowerCase() !== "all suites") {
      suites = suites.filter((s) => s.domain.toLowerCase() === domainFilter.toLowerCase());
    }
    if (readinessFilter === "live" || readinessFilter === "planned") {
      suites = suites.filter((s) => s.readiness === readinessFilter);
    }

    return res.json({
      success: true,
      tenantId: data.tenantId,
      domains: data.domains,
      summary: data.summary,
      suites,
    });
  } catch (err: any) {
    console.error("[addons/suites] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load Unified Enterprise Suites." });
  }
});

/**
 * PATCH /api/addons/suites/:suiteSlug/connectors
 * Updates per-suite enabled connector toggles for the authenticated tenant workspace.
 * Validates suite existence and live entitlement via UnifiedCatalogService, persists via Settings store,
 * invalidates SettingsService cache, and records an immutable AuditService entry.
 */
addonsRouter.patch(
  "/suites/:suiteSlug/connectors",
  requireAddonAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const db = rawPrisma || prisma;
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      const { suiteSlug } = req.params;

      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required." });
      }

      const suite = await UnifiedCatalogService.getUnifiedSuiteForTenant(tenantId, suiteSlug);
      if (!suite) {
        return res.status(404).json({
          success: false,
          code: "SUITE_NOT_FOUND",
          error: `Unified suite "${suiteSlug}" not found.`,
        });
      }

      if (!suite.isEnabled) {
        return res.status(403).json({
          success: false,
          code: "SUITE_NOT_ENTITLED",
          error: `Suite "${suite.name}" must be installed and active before configuring its connectors.`,
        });
      }

      const allowedKeys = new Set(suite.connectors.map((c) => c.key));
      const nextState: Record<string, boolean> = {};
      const previousState: Record<string, boolean> = {};
      for (const c of suite.connectors) {
        previousState[c.key] = c.enabled;
        nextState[c.key] = c.enabled;
      }

      const body = req.body || {};
      const unknownKeys: string[] = [];

      if (body.connectors && typeof body.connectors === "object" && !Array.isArray(body.connectors)) {
        for (const [key, val] of Object.entries(body.connectors as Record<string, unknown>)) {
          if (!allowedKeys.has(key)) {
            unknownKeys.push(key);
            continue;
          }
          if (typeof val !== "boolean") {
            return res.status(400).json({
              success: false,
              code: "INVALID_CONNECTOR_VALUE",
              error: `Connector "${key}" value must be a boolean.`,
            });
          }
          nextState[key] = val;
        }
      } else if (Array.isArray(body.enabledConnectors)) {
        const enabledSet = new Set<string>();
        for (const rawKey of body.enabledConnectors) {
          const k = String(rawKey).trim();
          if (!allowedKeys.has(k)) {
            unknownKeys.push(k);
            continue;
          }
          enabledSet.add(k);
        }
        for (const c of suite.connectors) {
          nextState[c.key] = enabledSet.has(c.key);
        }
      } else {
        return res.status(400).json({
          success: false,
          code: "INVALID_PAYLOAD",
          error: "Expected payload with 'connectors' (Record<string, boolean>) or 'enabledConnectors' (string[]).",
        });
      }

      if (unknownKeys.length > 0) {
        return res.status(400).json({
          success: false,
          code: "UNKNOWN_CONNECTOR_KEYS",
          error: `Unknown connector key(s) for suite "${suite.slug}": ${unknownKeys.join(", ")}.`,
        });
      }

      const settingKey = getUnifiedSuiteConnectorSettingKey(suite.slug);
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: settingKey,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "suite_connectors",
          key: settingKey,
          valueJson: nextState,
          valueType: "json",
          updatedBy: userId || null,
        },
        update: {
          group: "suite_connectors",
          valueJson: nextState,
          valueType: "json",
          updatedBy: userId || null,
        },
      });

      SettingsService.invalidateCache("TENANT", tenantId, settingKey);

      await AuditService.logMutation({
        tenantId,
        actorId: userId || "SYSTEM",
        actorEmail: req.user?.email || null,
        action: "addon.suite_connectors_updated",
        entityType: "UnifiedSuite",
        entityId: suite.slug,
        oldState: previousState,
        newState: nextState,
      }).catch(() => {});

      broadcastToTenant(tenantId, "addon:suite_connectors_updated", {
        suiteSlug: suite.slug,
        connectors: nextState,
      });

      const updatedSuite = await UnifiedCatalogService.getUnifiedSuiteForTenant(tenantId, suite.slug);

      return res.json({
        success: true,
        message: `Connectors for "${suite.name}" updated successfully.`,
        suite: updatedSuite,
        connectors: updatedSuite?.connectors || [],
      });
    } catch (err: any) {
      console.error("[addons/suites/connectors:patch] error:", err);
      return res.status(500).json({ error: err.message || "Failed to update suite connectors." });
    }
  }
);

/**
 * POST /api/addons/:addonSlug/install
 * Authoritative Addon Installation Rule:
 * 1. Resolves authoritative catalog price server-side (never trusts client).
 * 2. If free (price == 0) or included in active tenant subscription plan:
 *    - Enables addon for tenant workspace immediately.
 *    - Persists TenantAddon and Tenant.enabledModules transactionally.
 *    - Generates genuine $0 BillingInvoice (ADDON-INV-...) for tracking.
 *    - Sets renewsAt = 1 year ahead.
 * 3. If paid (price > 0) and not included:
 *    - Rejects with 402 Payment Required.
 */
addonsRouter.post("/:addonSlug/install", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }

    // 1. Resolve catalog record from DB (supporting unified suite slugs via installableSlug fallback)
    const matchedUnifiedSuite = getUnifiedSuiteByExactSlug(cleanSlug);
    const catalogItem =
      (await db.addon.findUnique({ where: { slug: cleanSlug } })) ||
      (matchedUnifiedSuite?.installableSlug
        ? await db.addon.findUnique({ where: { slug: matchedUnifiedSuite.installableSlug } })
        : null);

    if (["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"].includes(cleanSlug)) {
      return res.status(410).json({
        success: false,
        error: `"${cleanSlug}" is no longer a paid add-on and is freely configurable via IMAP/POP in /email.`,
        code: "ADDON_RETIRED_FREE_IMAP_POP",
      });
    }

    if (cleanSlug === "icloud-mail" || (catalogItem && ["coming_soon", "pre_booking"].includes(String(catalogItem.status || "").toLowerCase()))) {
      return res.status(403).json({
        success: false,
        error: `Add-on "${cleanSlug}" is currently in Pre-Booking (Coming Soon) and cannot be installed yet.`,
        code: "ADDON_COMING_SOON",
      });
    }

    if (catalogItem && String(catalogItem.status || "").toLowerCase() !== "active") {
      return res.status(403).json({
        success: false,
        error: `Add-on "${cleanSlug}" is currently disabled platform-wide by the Platform Administrator.`,
        code: "PLATFORM_ADDON_DISABLED",
      });
    }

    // Check price (2FA and core-included foundation suite are completely free, otherwise require known catalog entry)
    const isAlwaysFree =
      cleanSlug === "two-factor-auth" ||
      cleanSlug === "2fa" ||
      Boolean(matchedUnifiedSuite?.isCoreIncluded);

    if (!catalogItem && !isAlwaysFree) {
      return res.status(404).json({
        error: `Add-on "${cleanSlug}" not found in catalog.`,
        code: "ADDON_NOT_FOUND",
      });
    }

    const publishedPrice = isAlwaysFree ? 0 : (catalogItem?.priceMonthly != null ? Number(catalogItem.priceMonthly) : 0);

    // 2. Check if included in tenant plan
    const activeSub = await db.tenantSubscription.findFirst({
      where: {
        tenantId,
        status: { in: ["active", "trial", "trialing"] },
      },
      include: { plan: true },
    });

    let isIncludedInPlan = false;
    if (activeSub?.plan) {
      const planName = (activeSub.plan.name || "").toLowerCase();
      const isSovereign = planName.includes("sovereign") || planName.includes("growth");
      if (isSovereign) {
        isIncludedInPlan = true;
      }
      if (Array.isArray(activeSub.plan.includedAddonIds)) {
        if (activeSub.plan.includedAddonIds.map((id: any) => String(id).toLowerCase()).includes(cleanSlug)) {
          isIncludedInPlan = true;
        }
      }
    }

    // 3. Paid protection: if price > 0 and NOT included in plan, require exact verified paid order or invoice
    if (publishedPrice > 0 && !isIncludedInPlan) {
      const [paidOrders, paidInvoice] = await Promise.all([
        db.commerceOrder.findMany({
          where: {
            tenantId,
            status: "PAID",
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        db.billingInvoice.findFirst({
          where: {
            tenantId,
            status: "paid",
            planId: `addon_${cleanSlug}`,
          },
        }),
      ]);

      const paidOrder = paidOrders.find((ord: any) => doesPaidOrderMatchAddonSlug(ord, cleanSlug));

      if (!paidOrder && !paidInvoice) {
        return res.status(402).json({
          error: `Add-on "${catalogItem?.name || cleanSlug}" is a commercial add-on (₹${publishedPrice}/mo). Please complete payment through the marketplace checkout flow.`,
          paymentRequired: true,
          priceMonthly: publishedPrice,
          addonSlug: cleanSlug,
        });
      }
    }

    const now = new Date();
    const renewsAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year renewal

    // 4. Transactional install & enablement + $0 Invoice for audit & billing tracking
    const entitlement = await db.$transaction(async (tx: any) => {
      const ent = await tx.tenantAddon.upsert({
        where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
        create: {
          tenantId,
          addonSlug: cleanSlug,
          status: "active",
          plan: publishedPrice === 0 ? "free_tier" : isIncludedInPlan ? "plan_included" : "paid_addon",
          renewsAt,
          features: catalogItem?.features || ["full_access"],
        },
        update: {
          status: "active",
          plan: publishedPrice === 0 ? "free_tier" : isIncludedInPlan ? "plan_included" : "paid_addon",
          renewsAt,
        },
      });

      // Update tenant module enablement in TenantModule
      if (tx.tenantModule) {
        await tx.tenantModule.upsert({
          where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
          create: { tenantId, moduleKey: cleanSlug, isEnabled: true },
          update: { isEnabled: true },
        });
      }

      // Ensure a billing invoice exists so it appears in /tenant/billing
      const existingInvoice = await tx.billingInvoice.findFirst({
        where: {
          tenantId,
          planId: `addon_${cleanSlug}`,
        },
      });

      if (!existingInvoice) {
        const invoiceNo = await TenantSequenceService.nextFormattedCode(tenantId, "ADDON-INV", 4, tx);
        const billingCtx = await resolveWorkspaceBillingContext(tenantId);
        await tx.billingInvoice.create({
          data: {
            tenantId,
            invoiceNo,
            amount: 0,
            currency: billingCtx.currency,
            status: "paid",
            planId: `addon_${cleanSlug}`,
            billingCycle: "annual",
            pricingModel: "free_included",
            paymentMethod: publishedPrice === 0 ? "Free Tier" : "Plan Included",
            periodStart: now,
            periodEnd: renewsAt,
            paidAt: now,
          },
        });
      }

      return ent;
    });

    invalidateAuthCache(undefined, tenantId);

    // 5. Audit & Outbox logging
    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.installed",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      newState: { addonSlug: cleanSlug, plan: entitlement.plan, price: publishedPrice, renewsAt },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "addon.installed",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      actorId: userId || "SYSTEM",
      payload: { addonSlug: cleanSlug, plan: entitlement.plan },
    }).catch(() => {});

    broadcastToTenant(tenantId, "addon:installed", {
      addonSlug: cleanSlug,
      status: "active",
      renewsAt: renewsAt.toISOString(),
    });

    return res.json({
      success: true,
      message: `Add-on "${catalogItem?.name || cleanSlug}" installed and enabled successfully.`,
      entitlement: {
        ...entitlement,
        isActive: true,
        renewsAt,
      },
    });
  } catch (err: any) {
    console.error("[addons/install] error:", err);
    return res.status(500).json({ error: err.message || "Failed to install add-on." });
  }
});

/**
 * POST /api/addons/:addonSlug/checkout
 * Initiates checkout for a commercial add-on:
 * Creates BillingInvoice in "open" status, generates gateway order ID, and returns payment metadata.
 */
addonsRouter.post("/:addonSlug/checkout", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const { addonSlug } = req.params;
    const { duration = "1_month", paymentMethod = "razorpay" } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const catalogItem = await db.addon.findUnique({ where: { slug: cleanSlug } });
    if (!catalogItem || ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"].includes(cleanSlug)) {
      return res.status(404).json({ error: `Add-on "${cleanSlug}" not found in catalog.` });
    }
    if (cleanSlug === "icloud-mail" || ["coming_soon", "pre_booking"].includes(String(catalogItem.status || "").toLowerCase())) {
      return res.status(403).json({
        error: `Add-on "${cleanSlug}" is in Pre-Booking (Coming Soon) and is not available for purchase yet.`,
        code: "ADDON_COMING_SOON",
      });
    }

    const isAlwaysFree = cleanSlug === "two-factor-auth" || cleanSlug === "2fa";
    const priceMonthly = isAlwaysFree ? 0 : (catalogItem.priceMonthly != null ? Number(catalogItem.priceMonthly) : 0);
    if (priceMonthly <= 0) {
      return res.json({ requiresPayment: false, isFree: true, message: "Add-on is completely free." });
    }

    const isAnnual = duration === "1_year";
    const amount = isAnnual ? Math.round(priceMonthly * 12 * 0.85) : priceMonthly; // 15% annual discount

    const now = new Date();
    const periodStart = now;
    const periodEnd = isAnnual
      ? new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const billingCtx = await resolveWorkspaceBillingContext(tenantId);
    const invoiceNo = await TenantSequenceService.nextFormattedCode(tenantId, "ADDON-INV", 4);

    let orderId: string | null = null;
    let resolvedKeyId = billingCtx.keyId;
    if (String(paymentMethod || "razorpay").toLowerCase() === "razorpay") {
      const gatewayOrder = await createAddonRazorpayOrder({
        tenantId,
        amountInPaise: Math.round(amount * 100),
        currency: billingCtx.currency,
        receipt: invoiceNo,
        addonSlug: cleanSlug,
        fallbackKeyId: billingCtx.keyId,
      });
      if (!gatewayOrder.ok || !gatewayOrder.orderId) {
        return res.status(gatewayOrder.status || 503).json({
          error: gatewayOrder.error || "Payment gateway order creation failed.",
          code: gatewayOrder.code || "PAYMENT_GATEWAY_ERROR",
        });
      }
      orderId = gatewayOrder.orderId;
      resolvedKeyId = gatewayOrder.keyId || billingCtx.keyId;
    }

    const invoice = await db.billingInvoice.create({
      data: {
        tenantId,
        invoiceNo,
        amount,
        currency: billingCtx.currency,
        status: "open",
        planId: `addon_${cleanSlug}`,
        billingCycle: isAnnual ? "annual" : "monthly",
        pricingModel: "addon",
        paymentMethod,
        gatewayOrderId: orderId,
        periodStart,
        periodEnd,
      },
    });

    return res.status(201).json({
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      orderId,
      amount,
      currency: billingCtx.currency,
      currencySymbol: billingCtx.currencySymbol,
      keyId: resolvedKeyId,
      addonSlug: cleanSlug,
      addonName: catalogItem.name,
      periodEnd: periodEnd.toISOString(),
      duration: isAnnual ? "1_year" : "1_month",
    });
  } catch (err: any) {
    console.error("[addons/checkout] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create checkout order." });
  }
});

/**
 * POST /api/addons/:addonSlug/verify-payment
 * Verifies gateway payment signature and activates add-on entitlement.
 */
addonsRouter.post("/:addonSlug/verify-payment", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;
    const {
      invoiceId,
      razorpay_order_id = req.body.razorpayOrderId || req.body.orderId,
      razorpay_payment_id = req.body.razorpayPaymentId || req.body.paymentId,
      razorpay_signature = req.body.razorpaySignature || req.body.signature,
      paypal_order_id = req.body.paypalOrderId,
      paypal_capture_id = req.body.paypalCaptureId,
      payment_intent_id = req.body.paymentIntentId,
      gateway = "razorpay",
    } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }
    if (!invoiceId) {
      return res.status(400).json({ error: "invoiceId is required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const [invoice, catalogItem] = await Promise.all([
      db.billingInvoice.findFirst({
        where: { id: invoiceId, tenantId },
      }),
      db.addon.findUnique({ where: { slug: cleanSlug } }),
    ]);

    if (!invoice) {
      return res.status(404).json({ error: "Billing invoice not found." });
    }

    const expectedPlanId = `addon_${cleanSlug}`;
    if (String(invoice.planId || "").toLowerCase() !== expectedPlanId) {
      return res.status(400).json({
        error: `Invoice "${invoice.id}" does not belong to add-on "${cleanSlug}".`,
        code: "INVOICE_ADDON_MISMATCH",
      });
    }

    const providerKey = (gateway || (paypal_order_id ? "paypal" : payment_intent_id ? "stripe" : "razorpay")).toLowerCase();

    if (providerKey === "razorpay" || razorpay_order_id) {
      if (!razorpay_order_id || !invoice.gatewayOrderId || invoice.gatewayOrderId !== razorpay_order_id) {
        return res.status(400).json({
          error: "Razorpay order ID does not match this invoice's gateway order.",
          code: "ORDER_ID_MISMATCH",
        });
      }
    }

    if (invoice.status === "paid") {
      return res.json({ success: true, message: "Invoice already verified and paid." });
    }

    let orderId = razorpay_order_id;
    let paymentId = razorpay_payment_id;

    if (providerKey === "paypal" || paypal_order_id) {
      const pOrderId = String(paypal_order_id || "");
      const result = await captureAndVerifyPayPalOrder({
        orderId: pOrderId,
        expectedAmount: Number(invoice.amount),
        expectedCurrency: invoice.currency || "USD",
      });
      if (!result.verified) {
        return res.status(400).json({ error: result.error || "PayPal verification failed." });
      }
      orderId = result.orderId || pOrderId;
      paymentId = result.paymentId || paypal_capture_id || orderId;
    } else if (providerKey === "stripe" || payment_intent_id) {
      const result = await verifyStripePayment({
        paymentIntentId: payment_intent_id,
        sessionId: req.body.sessionId,
        expectedAmount: Number(invoice.amount),
        expectedCurrency: invoice.currency || "USD",
      });
      if (!result.verified) {
        return res.status(400).json({ error: result.error || "Stripe verification failed." });
      }
      orderId = result.orderId || payment_intent_id;
      paymentId = result.paymentId || payment_intent_id;
    } else {
      // Default: Razorpay
      if (!razorpay_order_id || !razorpay_payment_id) {
        return res.status(400).json({ error: "Razorpay order ID and payment ID are required." });
      }
      const result = await verifyRazorpayPayment({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
        expectedAmountPaise: Math.round(Number(invoice.amount) * 100),
        expectedCurrency: invoice.currency || "INR",
      });
      if (!result.verified) {
        return res.status(422).json({ error: result.error || "Razorpay signature verification failed." });
      }
    }

    const now = new Date();

    // Transactionally update invoice and activate tenant addon entitlement
    const entitlement = await db.$transaction(async (tx: any) => {
      await tx.billingInvoice.update({
        where: { id: invoice.id },
        data: {
          status: "paid",
          paidAt: now,
          paymentMethod: providerKey,
          gatewayOrderId: orderId || invoice.gatewayOrderId,
          gatewayPaymentId: paymentId,
        },
      });

      const ent = await tx.tenantAddon.upsert({
        where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
        create: {
          tenantId,
          addonSlug: cleanSlug,
          status: "active",
          plan: "paid_addon",
          renewsAt: invoice.periodEnd,
          features: catalogItem?.features || ["full_access"],
        },
        update: {
          status: "active",
          plan: "paid_addon",
          renewsAt: invoice.periodEnd,
        },
      });

      if (tx.tenantModule) {
        await tx.tenantModule.upsert({
          where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
          create: { tenantId, moduleKey: cleanSlug, isEnabled: true },
          update: { isEnabled: true },
        });
      }

      return ent;
    });

    invalidateAuthCache(undefined, tenantId);

    // Record PaymentGatewayTransaction ledger
    try {
      await db.paymentGatewayTransaction.upsert({
        where: {
          tenantId_provider_providerOrderId: {
            tenantId,
            provider: providerKey,
            providerOrderId: orderId || invoice.invoiceNo,
          },
        },
        create: {
          tenantId,
          provider: providerKey,
          providerOrderId: orderId || invoice.invoiceNo,
          providerPaymentId: paymentId || orderId,
          amount: invoice.amount,
          currency: invoice.currency || "INR",
          status: "captured",
          method: providerKey === "paypal" ? "PayPal" : providerKey === "stripe" ? "Stripe" : "Razorpay",
          verifiedAt: now,
          payload: { orderId, paymentId, invoiceId: invoice.id, verifiedBy: req.user?.email },
        },
        update: {
          providerPaymentId: paymentId || orderId,
          status: "captured",
          verifiedAt: now,
          payload: { orderId, paymentId, invoiceId: invoice.id, verifiedBy: req.user?.email },
        },
      });
    } catch (gwErr) {
      console.warn("Could not upsert paymentGatewayTransaction on addon verify:", gwErr);
    }

    // Audit and outbox logging
    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.purchased",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      newState: { addonSlug: cleanSlug, plan: "paid_addon", renewsAt: invoice.periodEnd },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "addon.purchased",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      actorId: userId || "SYSTEM",
      payload: { addonSlug: cleanSlug, plan: "paid_addon", invoiceId: invoice.id },
    }).catch(() => {});

    // Broadcast real-time socket events
    broadcastToTenant(tenantId, "addon:installed", {
      addonSlug: cleanSlug,
      status: "active",
      renewsAt: invoice.periodEnd.toISOString(),
    });
    broadcastToTenant(tenantId, "payment:confirmed", {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "paid",
    });

    // Dispatch confirmation email with tax invoice PDF in background (non-blocking)
    (async () => {
      try {
        const canonical = await getAuthoritativeCanonicalInvoice(invoice.id);
        if (canonical) {
          const pdfBuffer = await generateInvoicePdf(canonical);
          const invNo = invoice.invoiceNo || invoice.id;
          const addonDisplayName = catalogItem?.name || cleanSlug;
          const paymentMethodLabel = providerKey === "paypal" ? "PayPal" : providerKey === "stripe" ? "Stripe" : "Razorpay";
          const totalDisplay = `${invoice.currency || "INR"} ${Number(invoice.amount).toLocaleString("en-IN")}`;
          const renewsAtDisplay = invoice.periodEnd
            ? new Date(invoice.periodEnd).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" })
            : "Active";

          const recipientEmail = req.user?.email || canonical.customer.email;
          if (recipientEmail) {
            const addonEmailRes = await sendSubscriptionLifecycleEmail({
              toEmail: recipientEmail,
              templateId: "addon-purchased-invoice",
              tenantId,
              scope: "PLATFORM",
              variables: {
                admin_name: canonical.customer.name || "Workspace Administrator",
                company_name: canonical.customer.name || "Company Workspace",
                addon_name: addonDisplayName,
                invoice_number: invNo,
                billing_cycle: "Monthly Add-on",
                total_amount: totalDisplay,
                payment_method: paymentMethodLabel,
                renews_at: renewsAtDisplay,
                billing_url: "https://www.masterhrms.com/tenant/addon",
              },
              attachments: [
                {
                  filename: `Invoice-${invNo}.pdf`,
                  content: pdfBuffer,
                  contentType: "application/pdf",
                },
              ],
            }).catch(() => ({ success: false }));

            if (!addonEmailRes?.success) {
              await sendPaymentConfirmationEmail({
                toEmail: recipientEmail,
                customerName: canonical.customer.name,
                tenantSlug: canonical.customer.slug || undefined,
                tenantId,
                planName: `Add-on: ${addonDisplayName}`,
                amount: Number(invoice.amount),
                currency: invoice.currency || "INR",
                paymentMethod: paymentMethodLabel,
                transactionRef: paymentId,
                invoiceNo: invNo,
                paidAt: now,
                pdfBuffer,
              });
            }
          }

          // Also send dedicated WhatsApp Add-on Purchased Tax Invoice PDF
          const waPhone = await WhatsAppTemplateService.resolveTenantWhatsAppPhone(tenantId);
          if (waPhone) {
            await WhatsAppTemplateService.dispatchEventTemplate({
              eventKey: "billing.addon_purchased",
              toPhone: waPhone,
              variables: {
                admin_name: canonical.customer.name || "Workspace Administrator",
                addon_name: addonDisplayName,
                company_name: canonical.customer.name || "Company Workspace",
                invoice_number: invNo,
                total_amount: totalDisplay,
                renews_at: renewsAtDisplay,
              },
              documentBuffer: pdfBuffer,
              documentFilename: `Invoice-${invNo}.pdf`,
            }).catch(() => {});
          }
        }
      } catch (mailErr: any) {
        console.warn("Could not dispatch confirmation email for addon purchase:", mailErr?.message);
      }
    })();

    return res.json({
      success: true,
      message: `Add-on "${catalogItem?.name || cleanSlug}" purchased and activated successfully! Active until ${new Date(invoice.periodEnd).toLocaleDateString()}.`,
      entitlement: {
        ...entitlement,
        isInstalled: true,
        isActive: true,
        renewsAt: invoice.periodEnd,
      },
      invoice: {
        id: invoice.id,
        invoiceNo: invoice.invoiceNo,
        amount: invoice.amount,
        status: "paid",
        periodEnd: invoice.periodEnd,
      },
    });
  } catch (err: any) {
    console.error("[addons/verify-payment] error:", err);
    return res.status(500).json({ error: err.message || "Failed to verify add-on payment." });
  }
});

/**
 * POST /api/addons/:addonSlug/submit-offline-payment
 * Submits Bank Transfer proof for an add-on purchase.
 */
addonsRouter.post("/:addonSlug/submit-offline-payment", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;
    const { invoiceId, duration = "1_month", referenceNo, receiptUrl, notes } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }
    if (!referenceNo || !String(referenceNo).trim()) {
      return res.status(400).json({ error: "Bank Transaction / UTR / Reference Number is required." });
    }
    const receiptCheck = isValidOfflineReceiptUrl(receiptUrl);
    if (!receiptCheck.valid) {
      return res.status(400).json({
        error: receiptCheck.reason || "Invalid payment proof receipt URL.",
        code: receiptCheck.code || "INVALID_RECEIPT_URL",
      });
    }
    const cleanReceiptUrl = String(receiptUrl).trim();

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const catalogItem = await db.addon.findUnique({ where: { slug: cleanSlug } });
    if (!catalogItem || ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"].includes(cleanSlug)) {
      return res.status(404).json({ error: `Add-on "${cleanSlug}" not found in catalog.` });
    }
    if (cleanSlug === "icloud-mail" || ["coming_soon", "pre_booking"].includes(String(catalogItem.status || "").toLowerCase())) {
      return res.status(403).json({
        error: `Add-on "${cleanSlug}" is in Pre-Booking (Coming Soon) and is not available for purchase yet.`,
        code: "ADDON_COMING_SOON",
      });
    }

    const priceMonthly = catalogItem.priceMonthly != null ? Number(catalogItem.priceMonthly) : 0;
    const isAnnual = duration === "1_year";
    const amount = isAnnual ? Math.round(priceMonthly * 12 * 0.85) : priceMonthly;

    const now = new Date();
    const periodStart = now;
    const periodEnd = isAnnual
      ? new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000)
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    let invoice: any = null;
    if (invoiceId) {
      invoice = await db.billingInvoice.findFirst({
        where: { id: invoiceId, tenantId },
      });
      if (invoice) {
        invoice = await db.billingInvoice.update({
          where: { id: invoice.id },
          data: {
            paymentMethod: "bank_transfer",
            bankTransferRef: String(referenceNo).trim(),
            status: "open",
          },
        });
      }
    }

    if (!invoice) {
      const billingCtx = await resolveWorkspaceBillingContext(tenantId);
      const invoiceNo = await TenantSequenceService.nextFormattedCode(tenantId, "ADDON-INV", 4);

      invoice = await db.billingInvoice.create({
        data: {
          tenantId,
          invoiceNo,
          amount,
          currency: billingCtx.currency,
          status: "open",
          planId: `addon_${cleanSlug}`,
          billingCycle: isAnnual ? "annual" : "monthly",
          pricingModel: "addon",
          paymentMethod: "bank_transfer",
          bankTransferRef: String(referenceNo).trim(),
          periodStart,
          periodEnd,
        },
      });
    }

    // Persist to system-monetization-plans bank transfers list for Super Admin review
    try {
      const page = await db.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
      let content: any = {};
      if (page?.content) {
        content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
      }
      const existingTransfers = Array.isArray(content.bankTransfers) ? content.bankTransfers : [];
      const newTransfer = {
        id: `bt-${Date.now()}`,
        tenant_id: tenantId,
        tenant_name: (req.user as any)?.name || req.user?.email || "Workspace Tenant",
        amount: Number(invoice.amount),
        currency: invoice.currency || "INR",
        reference_no: String(referenceNo).trim(),
        receipt_url: cleanReceiptUrl,
        status: "pending",
        date: now.toISOString().slice(0, 10),
        item_type: "addon",
        item_id: cleanSlug,
        item_name: `Add-on: ${catalogItem.name}`,
        invoice_id: invoice.id,
        invoice_no: invoice.invoiceNo,
        notes: notes || null,
      };

      await db.cmsPage.upsert({
        where: { slug: "system-monetization-plans" },
        create: {
          slug: "system-monetization-plans",
          title: "System Monetization Plans",
          content: { ...content, bankTransfers: [newTransfer, ...existingTransfers] },
        },
        update: {
          content: { ...content, bankTransfers: [newTransfer, ...existingTransfers] },
        },
      });
    } catch (cmsErr) {
      console.warn("Could not save to system-monetization-plans:", cmsErr);
    }

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "addon.offline_payment_submitted",
      entityType: "BillingInvoice",
      entityId: invoice.id,
      newState: {
        addonSlug: cleanSlug,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        amount: Number(invoice.amount),
        referenceNo: String(referenceNo).trim(),
      },
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Bank transfer payment proof submitted (Ref: ${referenceNo})! Super Admin will review your payment receipt and activate ${catalogItem.name}.`,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "open",
    });
  } catch (err: any) {
    console.error("[addons/submit-offline-payment] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit offline payment." });
  }
});

/**
 * POST /api/addons/:addonSlug/uninstall
 * Disables and uninstalls add-on from tenant workspace.
 */
addonsRouter.post("/:addonSlug/uninstall", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    await db.$transaction(async (tx: any) => {
      await tx.tenantAddon.updateMany({
        where: { tenantId, addonSlug: cleanSlug },
        data: { status: "uninstalled" },
      });

      if (tx.tenantModule) {
        await tx.tenantModule.updateMany({
          where: { tenantId, moduleKey: cleanSlug },
          data: { isEnabled: false },
        });
      }
    });

    invalidateAuthCache(undefined, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.uninstalled",
      entityType: "TenantAddon",
      entityId: cleanSlug,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Add-on "${cleanSlug}" uninstalled successfully.`,
    });
  } catch (err: any) {
    console.error("[addons/uninstall] error:", err);
    return res.status(500).json({ error: err.message || "Failed to uninstall add-on." });
  }
});

/**
 * POST /api/addons/:addonSlug/disable
 * Explicitly disables an installed add-on for the tenant workspace.
 */
addonsRouter.post("/:addonSlug/disable", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    const CORE_MODULES = new Set([
      "core_platform",
      "platform-foundation-hub",
      "hrm",
      "hrms",
      "employees",
      "starter",
      "growth",
      "sovereign",
    ]);
    if (CORE_MODULES.has(cleanSlug)) {
      return res.status(400).json({ success: false, error: `Core platform modules cannot be disabled: ${cleanSlug}` });
    }

    const relatedSlugs = getRelatedSlugs(cleanSlug);

    await db.$transaction(async (tx: any) => {
      await tx.tenantAddon.upsert({
        where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
        create: {
          tenantId,
          addonSlug: cleanSlug,
          status: "disabled",
          plan: "custom",
          features: [],
        },
        update: {
          status: "disabled",
        },
      });

      await tx.tenantAddon.updateMany({
        where: { tenantId, addonSlug: { in: relatedSlugs } },
        data: { status: "disabled" },
      });

      if (tx.tenantModule) {
        await tx.tenantModule.upsert({
          where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
          create: { tenantId, moduleKey: cleanSlug, isEnabled: false },
          update: { isEnabled: false },
        });

        await tx.tenantModule.updateMany({
          where: { tenantId, moduleKey: { in: relatedSlugs } },
          data: { isEnabled: false },
        });
      }
    });

    invalidateAuthCache(undefined, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.disabled",
      entityType: "TenantAddon",
      entityId: cleanSlug,
    }).catch(() => {});

    return res.json({
      success: true,
      status: "disabled",
      message: `Add-on "${cleanSlug}" disabled successfully.`,
    });
  } catch (err: any) {
    console.error("[addons/disable] error:", err);
    return res.status(500).json({ error: err.message || "Failed to disable add-on." });
  }
});

/**
 * POST /api/addons/:addonSlug/enable
 * Re-enables a previously disabled add-on for the tenant workspace.
 */
addonsRouter.post("/:addonSlug/enable", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const relatedSlugs = getRelatedSlugs(cleanSlug);

    // Payment-bypass protection: /enable only RE-ENABLES an entitlement that already exists and was
    // previously disabled by the workspace. New or cancelled/expired entitlements must go through
    // /install (free / plan-included) or the paid checkout flow.
    const existingEntitlement =
      (await db.tenantAddon.findUnique({
        where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
      })) ||
      (await db.tenantAddon.findFirst({
        where: { tenantId, addonSlug: { in: relatedSlugs } },
      }));

    const catalogPlatformRow = await db.addon.findFirst({
      where: { slug: { in: [cleanSlug, ...relatedSlugs] } },
      select: { slug: true, status: true },
    });
    if (catalogPlatformRow && String(catalogPlatformRow.status || "").toLowerCase() !== "active") {
      return res.status(403).json({
        success: false,
        error: `Add-on "${cleanSlug}" has been disabled platform-wide by Platform Super Admin.`,
        code: "PLATFORM_ADDON_DISABLED",
      });
    }
    if (existingEntitlement && (existingEntitlement as any).superAdminOverride === "force_disabled") {
      return res.status(403).json({
        success: false,
        error:
          (existingEntitlement as any).superAdminOverrideReason ||
          `Add-on "${cleanSlug}" is disabled for your organization by Platform Super Admin.`,
        code: "SUPER_ADMIN_DISABLED",
      });
    }
    if (!existingEntitlement) {
      return res.status(402).json({
        success: false,
        error: `Add-on "${cleanSlug}" is not installed for this workspace. Install or purchase it first.`,
        code: "ADDON_NOT_ENTITLED",
      });
    }
    if (existingEntitlement.status !== "disabled") {
      if (existingEntitlement.status === "active") {
        return res.json({ success: true, status: "active", message: `Add-on "${cleanSlug}" is already active.` });
      }
      return res.status(402).json({
        success: false,
        error: `Add-on "${cleanSlug}" entitlement is ${existingEntitlement.status}. Renew or purchase it to re-activate.`,
        code: "ADDON_ENTITLEMENT_INACTIVE",
      });
    }

    await db.$transaction(async (tx: any) => {
      await tx.tenantAddon.update({
        where: { tenantId_addonSlug: { tenantId, addonSlug: existingEntitlement.addonSlug } },
        data: { status: "active" },
      });

      await tx.tenantAddon.updateMany({
        where: { tenantId, addonSlug: { in: relatedSlugs }, status: "disabled" },
        data: { status: "active" },
      });

      if (tx.tenantModule) {
        await tx.tenantModule.upsert({
          where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
          create: { tenantId, moduleKey: cleanSlug, isEnabled: true },
          update: { isEnabled: true },
        });

        await tx.tenantModule.updateMany({
          where: { tenantId, moduleKey: { in: relatedSlugs } },
          data: { isEnabled: true },
        });
      }
    });

    invalidateAuthCache(undefined, tenantId);
    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.enabled",
      entityType: "TenantAddon",
      entityId: cleanSlug,
    }).catch(() => {});

    return res.json({
      success: true,
      status: "active",
      message: `Add-on "${cleanSlug}" enabled successfully.`,
    });
  } catch (err: any) {
    console.error("[addons/enable] error:", err);
    return res.status(500).json({ error: err.message || "Failed to enable add-on." });
  }
});

/**
 * POST /api/addons/:addonSlug/trial
 * Starts a 14-day free trial for an add-on.
 */
addonsRouter.post("/:addonSlug/trial", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = String(addonSlug || "").trim().toLowerCase();
    if (cleanSlug === "icloud-mail" || ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"].includes(cleanSlug)) {
      return res.status(403).json({ error: "This add-on is not eligible for trial activation." });
    }

    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before activating a trial for this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }

    const matchedUnifiedSuite = getUnifiedSuiteByExactSlug(cleanSlug);
    const catalogItem =
      (await db.addon.findUnique({ where: { slug: cleanSlug } })) ||
      (matchedUnifiedSuite?.installableSlug
        ? await db.addon.findUnique({ where: { slug: matchedUnifiedSuite.installableSlug } })
        : null);

    if (!catalogItem && !matchedUnifiedSuite) {
      return res.status(404).json({
        error: `Add-on "${cleanSlug}" not found in catalog.`,
        code: "ADDON_NOT_FOUND",
      });
    }

    if (catalogItem && ["coming_soon", "pre_booking"].includes(String(catalogItem.status || "").toLowerCase())) {
      return res.status(403).json({
        error: `Add-on "${cleanSlug}" is in Pre-Booking (Coming Soon) and is not eligible for trial.`,
        code: "ADDON_COMING_SOON",
      });
    }

    if (catalogItem && String(catalogItem.status || "").toLowerCase() !== "active") {
      return res.status(403).json({
        error: `Add-on "${cleanSlug}" has been disabled platform-wide by the Platform Administrator.`,
        code: "PLATFORM_ADDON_DISABLED",
      });
    }

    const existing = await db.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
    });

    if (existing && (existing as any).superAdminOverride === "force_disabled") {
      return res.status(403).json({
        error:
          (existing as any).superAdminOverrideReason ||
          `Add-on "${cleanSlug}" is disabled for your organization by Platform Super Admin.`,
        code: "SUPER_ADMIN_DISABLED",
      });
    }

    if (existing && existing.status === "active") {
      return res.status(400).json({ error: "Addon is already actively subscribed." });
    }

    if (existing?.trialEndsAt) {
      return res.status(409).json({
        error: `A free trial for "${cleanSlug}" has already been used in this workspace.`,
        code: "TRIAL_ALREADY_USED",
      });
    }

    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + 14); // 14 days trial

    const entitlement = await db.tenantAddon.upsert({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
      create: {
        tenantId,
        addonSlug: cleanSlug,
        status: "trial",
        plan: "pro_trial",
        trialEndsAt,
        features: ["full_access"],
      },
      update: {
        status: "trial",
        trialEndsAt,
        plan: "pro_trial",
      },
    });

    if ((db as any).tenantModule) {
      await (db as any).tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
        create: { tenantId, moduleKey: cleanSlug, isEnabled: true },
        update: { isEnabled: true },
      }).catch(() => {});
    }

    invalidateAuthCache(undefined, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "addon.trial_activated",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      newState: { addonSlug: cleanSlug, status: "trial", trialEndsAt: trialEndsAt.toISOString() },
    }).catch(() => {});

    return res.json({
      message: `14-Day Free Trial activated for ${cleanSlug}!`,
      entitlement,
    });
  } catch (err: any) {
    console.error("[addons/trial] error:", err);
    return res.status(500).json({ error: err.message || "Failed to activate trial." });
  }
});

/**
 * POST /api/addons/:addonSlug/subscribe
 * Activates full paid subscription for an add-on.
 * Validates server-side payment/order state before granting paid entitlement.
 */
addonsRouter.post("/:addonSlug/subscribe", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;
    const { plan = "pro_annual", orderId } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const catalogItem = await db.addon.findUnique({ where: { slug: cleanSlug } });
    const isAlwaysFree = cleanSlug === "two-factor-auth" || cleanSlug === "2fa";
    if (!catalogItem && !isAlwaysFree) {
      return res.status(404).json({
        error: `Add-on "${cleanSlug}" not found in catalog.`,
        code: "ADDON_NOT_FOUND",
      });
    }
    if (catalogItem && String(catalogItem.status || "").toLowerCase() !== "active") {
      return res.status(403).json({
        error: `Add-on "${cleanSlug}" is not active in the platform catalog.`,
        code: "PLATFORM_ADDON_DISABLED",
      });
    }

    const price = isAlwaysFree ? 0 : (catalogItem?.priceMonthly != null ? Number(catalogItem.priceMonthly) : 0);

    // Server-side payment validation for paid add-ons — strictly verify the PAID order/invoice purchased cleanSlug
    if (price > 0) {
      let hasValidPayment = false;

      if (orderId) {
        const cleanOrderId = String(orderId).trim();
        const [order, paidInvoice] = await Promise.all([
          db.commerceOrder.findFirst({
            where: { id: cleanOrderId, tenantId, status: "PAID" },
          }),
          db.billingInvoice.findFirst({
            where: {
              tenantId,
              status: "paid",
              planId: `addon_${cleanSlug}`,
              OR: [{ id: cleanOrderId }, { gatewayOrderId: cleanOrderId }],
            },
          }),
        ]);
        if (order && doesPaidOrderMatchAddonSlug(order, cleanSlug)) {
          hasValidPayment = true;
        } else if (paidInvoice) {
          hasValidPayment = true;
        }
      } else {
        const [paidOrders, paidInvoice] = await Promise.all([
          db.commerceOrder.findMany({
            where: {
              tenantId,
              status: "PAID",
            },
            orderBy: { createdAt: "desc" },
            take: 50,
          }),
          db.billingInvoice.findFirst({
            where: {
              tenantId,
              status: "paid",
              planId: `addon_${cleanSlug}`,
            },
          }),
        ]);
        const matchedOrder = paidOrders.find((ord: any) => doesPaidOrderMatchAddonSlug(ord, cleanSlug));
        if (matchedOrder || paidInvoice) hasValidPayment = true;
      }

      if (!hasValidPayment) {
        return res.status(402).json({
          error: `Valid paid order or invoice for "${cleanSlug}" is required before activating this add-on subscription.`,
          code: "PAYMENT_REQUIRED_FOR_ADDON",
          paymentRequired: true,
        });
      }
    }

    const renewsAt = new Date();
    renewsAt.setFullYear(renewsAt.getFullYear() + 1); // 1 year renewal

    const entitlement = await db.tenantAddon.upsert({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
      create: {
        tenantId,
        addonSlug: cleanSlug,
        status: "active",
        plan,
        renewsAt,
        features: ["unlimited"],
      },
      update: {
        status: "active",
        plan,
        renewsAt,
      },
    });

    if ((db as any).tenantModule) {
      await (db as any).tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey: cleanSlug } },
        create: { tenantId, moduleKey: cleanSlug, isEnabled: true },
        update: { isEnabled: true },
      }).catch(() => {});
    }

    invalidateAuthCache(undefined, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "addon.subscribed",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      newState: { addonSlug: cleanSlug, plan, renewsAt: renewsAt.toISOString() },
    }).catch(() => {});

    return res.json({
      message: `Successfully subscribed to ${cleanSlug}!`,
      entitlement,
    });
  } catch (err: any) {
    console.error("[addons/subscribe] error:", err);
    return res.status(500).json({ error: err.message || "Failed to subscribe to add-on." });
  }
});

/**
 * POST /api/addons/:addonSlug/cancel
 * Cancels add-on subscription (preserves data, marks inactive).
 */
addonsRouter.post("/:addonSlug/cancel", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = String(addonSlug || "").trim().toLowerCase();
    const existing = await db.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
    });
    if (!existing) {
      return res.status(404).json({
        error: `Add-on subscription for "${cleanSlug}" was not found in this workspace.`,
        code: "ADDON_NOT_FOUND",
      });
    }

    const entitlement = await db.tenantAddon.update({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
      data: {
        status: "cancelled",
      },
    });

    if ((db as any).tenantModule) {
      await (db as any).tenantModule.updateMany({
        where: { tenantId, moduleKey: cleanSlug },
        data: { isEnabled: false },
      }).catch(() => {});
    }

    invalidateAuthCache(undefined, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "addon.cancelled",
      entityType: "TenantAddon",
      entityId: entitlement.id,
      oldState: { status: existing.status },
      newState: { addonSlug: cleanSlug, status: "cancelled" },
    }).catch(() => {});

    return res.json({
      message: `Subscription for ${cleanSlug} cancelled. Historical records are preserved.`,
      entitlement,
    });
  } catch (err: any) {
    if (err?.code === "P2025") {
      return res.status(404).json({ error: "Add-on subscription not found.", code: "ADDON_NOT_FOUND" });
    }
    console.error("[addons/cancel] error:", err);
    return res.status(500).json({ error: err.message || "Failed to cancel subscription." });
  }
});

/**
 * GET /api/addons/:addonSlug/config
 * Retrieves configuration settings for an add-on in the tenant workspace.
 */
addonsRouter.get("/:addonSlug/config", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();
    const entitlement = await db.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
    });

    const setting = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        key: `addon_config_${cleanSlug}`,
      },
    });

    const config = (setting?.valueJson as any) || (entitlement?.features as any) || {};

    return res.json({
      success: true,
      addonSlug: cleanSlug,
      status: entitlement?.status || "inactive",
      config,
    });
  } catch (err: any) {
    console.error("[addons/config:get] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch add-on configuration." });
  }
});

/**
 * PUT /api/addons/:addonSlug/config
 * Updates configuration settings for an add-on in the tenant workspace.
 */
addonsRouter.put("/:addonSlug/config", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { addonSlug } = req.params;
    const { config } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const safeConfig = typeof config === "object" && config !== null ? config : {};

    await db.$transaction(async (tx: any) => {
      await tx.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: `addon_config_${cleanSlug}`,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "addon_config",
          key: `addon_config_${cleanSlug}`,
          valueJson: safeConfig,
          valueType: "json",
          updatedBy: userId,
        },
        update: {
          valueJson: safeConfig,
          updatedBy: userId,
        },
      });

      const existing = await tx.tenantAddon.findUnique({
        where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
      });
      if (existing) {
        await tx.tenantAddon.update({
          where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } },
          data: {
            features: safeConfig,
          },
        });
      }
    });

    await AuditService.logMutation({
      tenantId,
      actorId: userId || "SYSTEM",
      action: "addon.config_updated",
      entityType: "TenantAddon",
      entityId: cleanSlug,
    }).catch(() => {});

    return res.json({
      success: true,
      addonSlug: cleanSlug,
      message: `Configuration for "${cleanSlug}" saved successfully.`,
      config: safeConfig,
    });
  } catch (err: any) {
    console.error("[addons/config:put] error:", err);
    return res.status(500).json({ error: err.message || "Failed to update add-on configuration." });
  }
});

/**
 * POST /api/addons/:addonSlug/test-connection
 * Reports the REAL configuration/entitlement readiness of an add-on (no fabricated latency).
 */
addonsRouter.post("/:addonSlug/test-connection", requireAddonAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const db = rawPrisma || prisma;
    const tenantId = req.user?.tenantId;
    const { addonSlug } = req.params;

    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required." });
    }

    const cleanSlug = addonSlug.trim().toLowerCase();

    // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
    const parentCheck = await isAddonParentCoreModuleActive(tenantId, cleanSlug);
    if (!parentCheck.active) {
      return res.status(403).json({
        error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
        code: "PARENT_CORE_MODULE_DISABLED",
        parentCoreModule: parentCheck.parentCoreModule,
      });
    }
    const startedAt = Date.now();

    const [entitlement, configRow] = await Promise.all([
      db.tenantAddon.findUnique({ where: { tenantId_addonSlug: { tenantId, addonSlug: cleanSlug } } }),
      db.setting.findUnique({
        where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key: `addon_config_${cleanSlug}` } },
      }),
    ]);

    const config: Record<string, unknown> =
      configRow?.valueJson && typeof configRow.valueJson === "object" ? (configRow.valueJson as Record<string, unknown>) : {};
    const configuredKeys = Object.entries(config)
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
      .map(([k]) => k);

    const latencyMs = Date.now() - startedAt;

    if (!entitlement || entitlement.status !== "active") {
      return res.json({
        success: false,
        addonSlug: cleanSlug,
        status: "not_entitled",
        latencyMs,
        message: `Add-on "${cleanSlug}" is not active for this workspace.`,
        timestamp: new Date().toISOString(),
      });
    }

    if (configuredKeys.length === 0) {
      return res.json({
        success: false,
        addonSlug: cleanSlug,
        status: "not_configured",
        latencyMs,
        message: `No credentials/configuration saved for "${cleanSlug}" yet.`,
        timestamp: new Date().toISOString(),
      });
    }

    return res.json({
      success: true,
      addonSlug: cleanSlug,
      status: "configured",
      verified: false,
      configuredKeys,
      latencyMs,
      message: `Configuration for "${cleanSlug}" is saved (${configuredKeys.length} field${configuredKeys.length === 1 ? "" : "s"}). Live provider verification runs on first sync.`,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[addons/test-connection] error:", err);
    return res.status(500).json({ error: err.message || "Failed to test add-on connection." });
  }
});
