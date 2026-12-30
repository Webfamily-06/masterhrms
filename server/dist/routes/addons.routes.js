"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addonsRouter = void 0;
exports.getRelatedSlugs = getRelatedSlugs;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const super_audit_1 = require("../lib/super-audit");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const gateway_verification_service_1 = require("../services/gateway-verification.service");
const invoice_engine_service_1 = require("../services/invoice-engine.service");
const invoice_pdf_service_1 = require("../services/invoice-pdf.service");
const email_1 = require("../lib/email");
const whatsapp_template_service_1 = require("../services/whatsapp-template.service");
const socket_1 = require("../socket");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const settings_service_1 = require("../services/settings/settings.service");
const core_modules_1 = require("../lib/core-modules");
const core_modules_service_1 = require("../services/core-modules.service");
const unified_catalog_service_1 = require("../services/unified-catalog.service");
const pagination_1 = require("../lib/pagination");
exports.addonsRouter = (0, express_1.Router)();
async function resolveWorkspaceBillingContext(tenantId) {
    const scope = tenantId ? "TENANT" : "PLATFORM";
    const [branding, paymentsGroup] = await Promise.all([
        (0, branding_resolver_service_1.resolveBranding)({ scope, tenantId: tenantId || null }).catch(() => null),
        settings_service_1.SettingsService.getGroup(scope, tenantId || null, "payments").catch(() => null),
    ]);
    const pv = paymentsGroup?.values || {};
    const ps = paymentsGroup?.sources || {};
    const workspaceCurrency = branding?.locale?.defaultCurrency || "INR";
    const currency = (ps["payments.currency"] === "TENANT" || ps["payments.currency"] === "PLATFORM") && pv["payments.currency"]
        ? String(pv["payments.currency"]).toUpperCase()
        : workspaceCurrency.toUpperCase();
    const currencySymbol = branding?.locale?.currencySymbol || (currency === "USD" ? "$" : currency === "EUR" ? "€" : "₹");
    const rawKeyId = pv["payments.razorpay_key_id"] ||
        process.env.RAZORPAY_KEY_ID ||
        "rzp_test_MasterHRMSKey";
    const isNonProd = process.env.NODE_ENV !== "production";
    const keyId = isNonProd && String(rawKeyId).startsWith("rzp_live_") ? "rzp_test_MasterHRMSKey" : rawKeyId;
    const appName = branding?.appName || "Master HRMS & ERP";
    return { currency, currencySymbol, keyId, appName };
}
// Enforce authentication and request-scoped tenant context for all tenant addon routes
exports.addonsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function getRelatedSlugs(cleanSlug) {
    const normalized = cleanSlug.trim().toLowerCase();
    const set = new Set([normalized]);
    // Unified Enterprise Suite exact slug / suiteId expansion
    const exactSuite = (0, unified_catalog_service_1.getUnifiedSuiteByExactSlug)(normalized);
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
exports.addonsRouter.get("/entitlements", async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const [entitlements, platformAddons] = await Promise.all([
            // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /entitlements integrity
            db.tenantAddon.findMany({ where: { tenantId } }),
            db.addon.findMany({ select: { slug: true, status: true }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
        ]);
        const platformDisabledSet = new Set(platformAddons
            .filter((a) => String(a.status || "").toLowerCase() !== "active")
            .map((a) => a.slug.toLowerCase()));
        const superAdminDisabledSet = new Set();
        const entitlementMap = {};
        entitlements.forEach((e) => {
            const slugLower = e.addonSlug.toLowerCase();
            let isExpired = false;
            if (e.status === "trial" && e.trialEndsAt && new Date() > new Date(e.trialEndsAt)) {
                isExpired = true;
            }
            const override = e.superAdminOverride || "inherit";
            const isPlatformDisabled = platformDisabledSet.has(slugLower) ||
                getRelatedSlugs(slugLower).some((r) => platformDisabledSet.has(r));
            const isSuperAdminDisabled = override === "force_disabled";
            const isSuperAdminForcedOn = !isPlatformDisabled && override === "force_enabled";
            if (isSuperAdminDisabled) {
                getRelatedSlugs(slugLower).forEach((r) => superAdminDisabledSet.add(r));
            }
            const isInstalled = true;
            const isEnabled = !isPlatformDisabled &&
                !isSuperAdminDisabled &&
                (isSuperAdminForcedOn || (!isExpired && e.status !== "disabled"));
            const isActive = !isPlatformDisabled &&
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
                        ? e.superAdminOverrideReason || "Disabled for this organization by Platform Super Admin"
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
            const planSlug = (activeSub.plan.slug || "").toLowerCase();
            const features = Array.isArray(activeSub.plan.features) ? activeSub.plan.features : [];
            const isSovereignOrGrowth = planName.includes("sovereign") ||
                planName.includes("growth") ||
                planSlug.includes("sovereign") ||
                planSlug.includes("growth") ||
                features.some((f) => typeof f === "string" &&
                    (f.toLowerCase().includes("sovereign") ||
                        f.toLowerCase().includes("integration") ||
                        f.toLowerCase().includes("all add-on") ||
                        f.toLowerCase().includes("all-addon")));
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
                    const isExplicitlyDisabled = platformDisabledSet.has(slug) ||
                        superAdminDisabledSet.has(slug) ||
                        related.some((r) => platformDisabledSet.has(r) ||
                            superAdminDisabledSet.has(r) ||
                            entitlementMap[r]?.status === "disabled" ||
                            entitlementMap[r]?.status === "super_admin_disabled" ||
                            entitlementMap[r]?.status === "platform_disabled");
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
                    const isExplicitlyDisabled = platformDisabledSet.has(slug) ||
                        superAdminDisabledSet.has(slug) ||
                        related.some((r) => platformDisabledSet.has(r) ||
                            superAdminDisabledSet.has(r) ||
                            entitlementMap[r]?.status === "disabled" ||
                            entitlementMap[r]?.status === "super_admin_disabled" ||
                            entitlementMap[r]?.status === "platform_disabled");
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
            const isExplicitlyDisabled = platformDisabledSet.has(slug) ||
                superAdminDisabledSet.has(slug) ||
                related.some((r) => platformDisabledSet.has(r) ||
                    superAdminDisabledSet.has(r) ||
                    entitlementMap[r]?.status === "disabled" ||
                    entitlementMap[r]?.status === "super_admin_disabled" ||
                    entitlementMap[r]?.status === "platform_disabled");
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
        const coreModules = await (0, core_modules_service_1.resolveTenantCoreModules)(tenantId);
        const activeCoreKeys = new Set(coreModules.filter((m) => m.effectiveEnabled).map((m) => m.key));
        const coreModuleByKey = new Map(coreModules.map((m) => [m.key, m]));
        for (const [slug, ent] of Object.entries(entitlementMap)) {
            const parentCore = (0, core_modules_1.getAddonParentCoreModule)(slug);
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
            }
            else if (parentCore) {
                ent.parentCoreModule = parentCore;
            }
        }
        return res.json({ entitlements: entitlementMap, coreModules });
    }
    catch (err) {
        console.error("[addons/entitlements] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch entitlements." });
    }
});
/**
 * GET /api/addons/purchased
 * Returns all installed/purchased add-ons for the authenticated tenant,
 * joined with Addon catalog metadata and authoritative expiry/renewal dates.
 */
exports.addonsRouter.get("/purchased", async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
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
            const isExpired = (t.status === "trial" && t.trialEndsAt && now > new Date(t.trialEndsAt)) ||
                (t.renewsAt && now > new Date(t.renewsAt));
            // Find matching invoice if any
            const matchingInvoice = paidInvoices.find((inv) => inv.planId === `addon_${t.addonSlug}` ||
                inv.planId === t.addonSlug ||
                inv.invoiceNo?.toLowerCase().includes(t.addonSlug.toLowerCase()));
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
                install_url: catalog?.installUrl || catalog?.install_url || null,
                features: catalog?.features || t.features || [],
            };
        });
        return res.json(result);
    }
    catch (err) {
        console.error("[addons/purchased] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch purchased add-ons." });
    }
});
/**
 * GET /api/addons/catalog
 * Backward-compatible tenant-scoped add-on catalog endpoint delegating to UnifiedCatalogService.
 */
exports.addonsRouter.get("/catalog", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const category = typeof req.query.category === "string" ? req.query.category : undefined;
        const productType = typeof req.query.productType === "string" ? req.query.productType : undefined;
        const catalog = await unified_catalog_service_1.UnifiedCatalogService.getCatalog({
            tenantId,
            isPublicOnly: true,
            category,
            productType,
        });
        return res.json({
            success: true,
            ...catalog,
        });
    }
    catch (err) {
        console.error("[addons/catalog] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch add-on catalog." });
    }
});
/**
 * GET /api/addons/suites
 * Returns all 18 Unified Enterprise Platform Suites with tenant-scoped entitlement status,
 * consolidated sub-capabilities, readiness badges, and active connector toggles.
 */
exports.addonsRouter.get("/suites", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const domainFilter = typeof req.query.domain === "string" ? req.query.domain.trim() : "";
        const readinessFilter = typeof req.query.readiness === "string" ? req.query.readiness.trim().toLowerCase() : "";
        const data = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuitesForTenant(tenantId);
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
    }
    catch (err) {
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
exports.addonsRouter.patch("/suites/:suiteSlug/connectors", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { suiteSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const suite = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuiteForTenant(tenantId, suiteSlug);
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
        const nextState = {};
        const previousState = {};
        for (const c of suite.connectors) {
            previousState[c.key] = c.enabled;
            nextState[c.key] = c.enabled;
        }
        const body = req.body || {};
        const unknownKeys = [];
        if (body.connectors && typeof body.connectors === "object" && !Array.isArray(body.connectors)) {
            for (const [key, val] of Object.entries(body.connectors)) {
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
        }
        else if (Array.isArray(body.enabledConnectors)) {
            const enabledSet = new Set();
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
        }
        else {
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
        const settingKey = (0, unified_catalog_service_1.getUnifiedSuiteConnectorSettingKey)(suite.slug);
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
        settings_service_1.SettingsService.invalidateCache("TENANT", tenantId, settingKey);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            actorEmail: req.user?.email || null,
            action: "addon.suite_connectors_updated",
            entityType: "UnifiedSuite",
            entityId: suite.slug,
            oldState: previousState,
            newState: nextState,
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "addon:suite_connectors_updated", {
            suiteSlug: suite.slug,
            connectors: nextState,
        });
        const updatedSuite = await unified_catalog_service_1.UnifiedCatalogService.getUnifiedSuiteForTenant(tenantId, suite.slug);
        return res.json({
            success: true,
            message: `Connectors for "${suite.name}" updated successfully.`,
            suite: updatedSuite,
            connectors: updatedSuite?.connectors || [],
        });
    }
    catch (err) {
        console.error("[addons/suites/connectors:patch] error:", err);
        return res.status(500).json({ error: err.message || "Failed to update suite connectors." });
    }
});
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
exports.addonsRouter.post("/:addonSlug/install", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
        if (!parentCheck.active) {
            return res.status(403).json({
                error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
                code: "PARENT_CORE_MODULE_DISABLED",
                parentCoreModule: parentCheck.parentCoreModule,
            });
        }
        // 1. Resolve catalog record from DB (supporting unified suite slugs via installableSlug fallback)
        const matchedUnifiedSuite = (0, unified_catalog_service_1.getUnifiedSuiteByExactSlug)(cleanSlug);
        const catalogItem = (await db.addon.findUnique({ where: { slug: cleanSlug } })) ||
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
        // Check price (2FA and core-included foundation suite are completely free, otherwise check catalog)
        const isAlwaysFree = cleanSlug === "two-factor-auth" ||
            cleanSlug === "2fa" ||
            Boolean(matchedUnifiedSuite?.isCoreIncluded);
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
                if (activeSub.plan.includedAddonIds.map((id) => String(id).toLowerCase()).includes(cleanSlug)) {
                    isIncludedInPlan = true;
                }
            }
        }
        // 3. Paid protection: if price > 0 and NOT included in plan, require payment flow
        if (publishedPrice > 0 && !isIncludedInPlan) {
            // Check if an existing paid order exists for this addon
            const paidOrders = await db.commerceOrder.findMany({
                where: {
                    tenantId,
                    status: "PAID",
                },
                orderBy: { createdAt: "desc" },
                take: 20,
            });
            const paidOrder = paidOrders.find((ord) => {
                const snap = typeof ord.priceSnapshot === "string" ? JSON.parse(ord.priceSnapshot) : ord.priceSnapshot;
                const items = snap?.items || snap?.lineItems || [];
                return items.some((it) => String(it.slug || it.itemId || it.catalogItemId || it.addonSlug || "").toLowerCase() === cleanSlug ||
                    JSON.stringify(snap).toLowerCase().includes(cleanSlug));
            });
            if (!paidOrder) {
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
        const entitlement = await db.$transaction(async (tx) => {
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
                const count = await tx.billingInvoice.count({ where: { tenantId } });
                const invoiceNo = `ADDON-INV-${now.getFullYear()}-${String(count + 1).padStart(4, "0")}`;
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
        // 5. Audit & Outbox logging
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.installed",
            entityType: "TenantAddon",
            entityId: entitlement.id,
            newState: { addonSlug: cleanSlug, plan: entitlement.plan, price: publishedPrice, renewsAt },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "addon.installed",
            entityType: "TenantAddon",
            entityId: entitlement.id,
            actorId: userId || "SYSTEM",
            payload: { addonSlug: cleanSlug, plan: entitlement.plan },
        }).catch(() => { });
        (0, socket_1.broadcastToTenant)(tenantId, "addon:installed", {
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
    }
    catch (err) {
        console.error("[addons/install] error:", err);
        return res.status(500).json({ error: err.message || "Failed to install add-on." });
    }
});
/**
 * POST /api/addons/:addonSlug/checkout
 * Initiates checkout for a commercial add-on:
 * Creates BillingInvoice in "open" status, generates gateway order ID, and returns payment metadata.
 */
exports.addonsRouter.post("/:addonSlug/checkout", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        const { duration = "1_month", paymentMethod = "razorpay" } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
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
        const count = await db.billingInvoice.count({ where: { tenantId } });
        const invoiceNo = `ADDON-INV-${now.getFullYear()}-${String(count + 1).padStart(4, "0")}`;
        const orderId = `order_${crypto_1.default.randomBytes(8).toString("hex")}`;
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
            keyId: billingCtx.keyId,
            addonSlug: cleanSlug,
            addonName: catalogItem.name,
            periodEnd: periodEnd.toISOString(),
            duration: isAnnual ? "1_year" : "1_month",
        });
    }
    catch (err) {
        console.error("[addons/checkout] error:", err);
        return res.status(500).json({ error: err.message || "Failed to create checkout order." });
    }
});
/**
 * POST /api/addons/:addonSlug/verify-payment
 * Verifies gateway payment signature and activates add-on entitlement.
 */
exports.addonsRouter.post("/:addonSlug/verify-payment", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { addonSlug } = req.params;
        const { invoiceId, razorpay_order_id = req.body.razorpayOrderId || req.body.orderId, razorpay_payment_id = req.body.razorpayPaymentId || req.body.paymentId, razorpay_signature = req.body.razorpaySignature || req.body.signature, paypal_order_id = req.body.paypalOrderId, paypal_capture_id = req.body.paypalCaptureId, payment_intent_id = req.body.paymentIntentId, gateway = "razorpay", } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        if (!invoiceId) {
            return res.status(400).json({ error: "invoiceId is required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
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
        if (invoice.status === "paid") {
            return res.json({ success: true, message: "Invoice already verified and paid." });
        }
        const providerKey = (gateway || (paypal_order_id ? "paypal" : payment_intent_id ? "stripe" : "razorpay")).toLowerCase();
        let orderId = razorpay_order_id;
        let paymentId = razorpay_payment_id;
        if (providerKey === "paypal" || paypal_order_id) {
            const pOrderId = String(paypal_order_id || "");
            const result = await (0, gateway_verification_service_1.captureAndVerifyPayPalOrder)({
                orderId: pOrderId,
                expectedAmount: Number(invoice.amount),
                expectedCurrency: invoice.currency || "USD",
            });
            if (!result.verified) {
                return res.status(400).json({ error: result.error || "PayPal verification failed." });
            }
            orderId = result.orderId || pOrderId;
            paymentId = result.paymentId || paypal_capture_id || orderId;
        }
        else if (providerKey === "stripe" || payment_intent_id) {
            const result = await (0, gateway_verification_service_1.verifyStripePayment)({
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
        }
        else {
            // Default: Razorpay
            if (!razorpay_order_id || !razorpay_payment_id) {
                return res.status(400).json({ error: "Razorpay order ID and payment ID are required." });
            }
            const result = await (0, gateway_verification_service_1.verifyRazorpayPayment)({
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
        const entitlement = await db.$transaction(async (tx) => {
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
        }
        catch (gwErr) {
            console.warn("Could not upsert paymentGatewayTransaction on addon verify:", gwErr);
        }
        // Audit and outbox logging
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.purchased",
            entityType: "TenantAddon",
            entityId: entitlement.id,
            newState: { addonSlug: cleanSlug, plan: "paid_addon", renewsAt: invoice.periodEnd },
        }).catch(() => { });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "addon.purchased",
            entityType: "TenantAddon",
            entityId: entitlement.id,
            actorId: userId || "SYSTEM",
            payload: { addonSlug: cleanSlug, plan: "paid_addon", invoiceId: invoice.id },
        }).catch(() => { });
        // Broadcast real-time socket events
        (0, socket_1.broadcastToTenant)(tenantId, "addon:installed", {
            addonSlug: cleanSlug,
            status: "active",
            renewsAt: invoice.periodEnd.toISOString(),
        });
        (0, socket_1.broadcastToTenant)(tenantId, "payment:confirmed", {
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            status: "paid",
        });
        // Dispatch confirmation email with tax invoice PDF in background (non-blocking)
        (async () => {
            try {
                const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(invoice.id);
                if (canonical) {
                    const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
                    const invNo = invoice.invoiceNo || invoice.id;
                    const addonDisplayName = catalogItem?.name || cleanSlug;
                    const paymentMethodLabel = providerKey === "paypal" ? "PayPal" : providerKey === "stripe" ? "Stripe" : "Razorpay";
                    const totalDisplay = `${invoice.currency || "INR"} ${Number(invoice.amount).toLocaleString("en-IN")}`;
                    const renewsAtDisplay = invoice.periodEnd
                        ? new Date(invoice.periodEnd).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" })
                        : "Active";
                    const recipientEmail = req.user?.email || canonical.customer.email;
                    if (recipientEmail) {
                        const addonEmailRes = await (0, email_1.sendSubscriptionLifecycleEmail)({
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
                            await (0, email_1.sendPaymentConfirmationEmail)({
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
                    const waPhone = await whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(tenantId);
                    if (waPhone) {
                        await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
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
                        }).catch(() => { });
                    }
                }
            }
            catch (mailErr) {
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
    }
    catch (err) {
        console.error("[addons/verify-payment] error:", err);
        return res.status(500).json({ error: err.message || "Failed to verify add-on payment." });
    }
});
/**
 * POST /api/addons/:addonSlug/submit-offline-payment
 * Submits Bank Transfer proof for an add-on purchase.
 */
exports.addonsRouter.post("/:addonSlug/submit-offline-payment", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        const { invoiceId, duration = "1_month", referenceNo, receiptUrl, notes } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        if (!referenceNo || !String(referenceNo).trim()) {
            return res.status(400).json({ error: "Bank Transaction / UTR / Reference Number is required." });
        }
        if (!receiptUrl || typeof receiptUrl !== "string" || !receiptUrl.trim()) {
            return res.status(400).json({ error: "Payment proof receipt screenshot is required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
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
        let invoice = null;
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
            const count = await db.billingInvoice.count({ where: { tenantId } });
            const invoiceNo = `ADDON-INV-${now.getFullYear()}-${String(count + 1).padStart(4, "0")}`;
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
            let content = {};
            if (page?.content) {
                content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            const existingTransfers = Array.isArray(content.bankTransfers) ? content.bankTransfers : [];
            const newTransfer = {
                id: `bt-${Date.now()}`,
                tenant_id: tenantId,
                tenant_name: req.user?.name || req.user?.email || "Workspace Tenant",
                amount: Number(invoice.amount),
                currency: invoice.currency || "INR",
                reference_no: String(referenceNo).trim(),
                receipt_url: receiptUrl || null,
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
        }
        catch (cmsErr) {
            console.warn("Could not save to system-monetization-plans:", cmsErr);
        }
        return res.json({
            success: true,
            message: `Bank transfer payment proof submitted (Ref: ${referenceNo})! Super Admin will review your payment receipt and activate ${catalogItem.name}.`,
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            status: "open",
        });
    }
    catch (err) {
        console.error("[addons/submit-offline-payment] error:", err);
        return res.status(500).json({ error: err.message || "Failed to submit offline payment." });
    }
});
/**
 * POST /api/addons/:addonSlug/uninstall
 * Disables and uninstalls add-on from tenant workspace.
 */
exports.addonsRouter.post("/:addonSlug/uninstall", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        await db.$transaction(async (tx) => {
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
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.uninstalled",
            entityType: "TenantAddon",
            entityId: cleanSlug,
        }).catch(() => { });
        return res.json({
            success: true,
            message: `Add-on "${cleanSlug}" uninstalled successfully.`,
        });
    }
    catch (err) {
        console.error("[addons/uninstall] error:", err);
        return res.status(500).json({ error: err.message || "Failed to uninstall add-on." });
    }
});
/**
 * POST /api/addons/:addonSlug/disable
 * Explicitly disables an installed add-on for the tenant workspace.
 */
exports.addonsRouter.post("/:addonSlug/disable", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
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
        await db.$transaction(async (tx) => {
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
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.disabled",
            entityType: "TenantAddon",
            entityId: cleanSlug,
        }).catch(() => { });
        return res.json({
            success: true,
            status: "disabled",
            message: `Add-on "${cleanSlug}" disabled successfully.`,
        });
    }
    catch (err) {
        console.error("[addons/disable] error:", err);
        return res.status(500).json({ error: err.message || "Failed to disable add-on." });
    }
});
/**
 * POST /api/addons/:addonSlug/enable
 * Re-enables a previously disabled add-on for the tenant workspace.
 */
exports.addonsRouter.post("/:addonSlug/enable", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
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
        const existingEntitlement = (await db.tenantAddon.findUnique({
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
        if (existingEntitlement && existingEntitlement.superAdminOverride === "force_disabled") {
            return res.status(403).json({
                success: false,
                error: existingEntitlement.superAdminOverrideReason ||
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
        await db.$transaction(async (tx) => {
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
        (0, auth_1.invalidateAuthCache)(undefined, tenantId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.enabled",
            entityType: "TenantAddon",
            entityId: cleanSlug,
        }).catch(() => { });
        return res.json({
            success: true,
            status: "active",
            message: `Add-on "${cleanSlug}" enabled successfully.`,
        });
    }
    catch (err) {
        console.error("[addons/enable] error:", err);
        return res.status(500).json({ error: err.message || "Failed to enable add-on." });
    }
});
/**
 * POST /api/addons/:addonSlug/trial
 * Starts a 14-day free trial for an add-on.
 */
exports.addonsRouter.post("/:addonSlug/trial", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = String(addonSlug || "").trim().toLowerCase();
        if (cleanSlug === "icloud-mail" || ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"].includes(cleanSlug)) {
            return res.status(403).json({ error: "This add-on is not eligible for trial activation." });
        }
        const existing = await db.tenantAddon.findUnique({
            where: { tenantId_addonSlug: { tenantId, addonSlug } },
        });
        if (existing && existing.status === "active") {
            return res.status(400).json({ error: "Addon is already actively subscribed." });
        }
        const trialEndsAt = new Date();
        trialEndsAt.setDate(trialEndsAt.getDate() + 14); // 14 days trial
        const entitlement = await db.tenantAddon.upsert({
            where: { tenantId_addonSlug: { tenantId, addonSlug } },
            create: {
                tenantId,
                addonSlug,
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
        return res.json({
            message: `14-Day Free Trial activated for ${addonSlug}!`,
            entitlement,
        });
    }
    catch (err) {
        console.error("[addons/trial] error:", err);
        return res.status(500).json({ error: err.message || "Failed to activate trial." });
    }
});
/**
 * POST /api/addons/:addonSlug/subscribe
 * Activates full paid subscription for an add-on.
 * Validates server-side payment/order state before granting paid entitlement.
 */
exports.addonsRouter.post("/:addonSlug/subscribe", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        const { plan = "pro_annual", orderId } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
        if (!parentCheck.active) {
            return res.status(403).json({
                error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
                code: "PARENT_CORE_MODULE_DISABLED",
                parentCoreModule: parentCheck.parentCoreModule,
            });
        }
        const catalogItem = await db.addon.findUnique({ where: { slug: cleanSlug } });
        const price = catalogItem?.priceMonthly != null ? Number(catalogItem.priceMonthly) : 0;
        // Server-side payment validation for paid add-ons
        if (price > 0) {
            let hasValidPayment = false;
            if (orderId) {
                const order = await db.commerceOrder.findFirst({
                    where: { id: orderId, tenantId, status: "PAID" },
                });
                if (order)
                    hasValidPayment = true;
            }
            else {
                const paidOrders = await db.commerceOrder.findMany({
                    where: {
                        tenantId,
                        status: "PAID",
                    },
                    orderBy: { createdAt: "desc" },
                    take: 20,
                });
                const order = paidOrders.find((ord) => {
                    const snap = typeof ord.priceSnapshot === "string" ? JSON.parse(ord.priceSnapshot) : ord.priceSnapshot;
                    const items = snap?.items || snap?.lineItems || [];
                    return items.some((it) => String(it.slug || it.itemId || it.catalogItemId || it.addonSlug || "").toLowerCase() === cleanSlug ||
                        JSON.stringify(snap).toLowerCase().includes(cleanSlug));
                });
                if (order)
                    hasValidPayment = true;
            }
            if (!hasValidPayment) {
                return res.status(402).json({
                    error: "Valid paid order required before activating paid add-on subscription.",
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
        return res.json({
            message: `Successfully subscribed to ${cleanSlug}!`,
            entitlement,
        });
    }
    catch (err) {
        console.error("[addons/subscribe] error:", err);
        return res.status(500).json({ error: err.message || "Failed to subscribe to add-on." });
    }
});
/**
 * POST /api/addons/:addonSlug/cancel
 * Cancels add-on subscription (preserves data, marks inactive).
 */
exports.addonsRouter.post("/:addonSlug/cancel", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const entitlement = await db.tenantAddon.update({
            where: { tenantId_addonSlug: { tenantId, addonSlug } },
            data: {
                status: "cancelled",
            },
        });
        return res.json({
            message: `Subscription for ${addonSlug} cancelled. Historical records are preserved.`,
            entitlement,
        });
    }
    catch (err) {
        console.error("[addons/cancel] error:", err);
        return res.status(500).json({ error: err.message || "Failed to cancel subscription." });
    }
});
/**
 * GET /api/addons/:addonSlug/config
 * Retrieves configuration settings for an add-on in the tenant workspace.
 */
exports.addonsRouter.get("/:addonSlug/config", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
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
        const config = setting?.valueJson || entitlement?.features || {};
        return res.json({
            success: true,
            addonSlug: cleanSlug,
            status: entitlement?.status || "inactive",
            config,
        });
    }
    catch (err) {
        console.error("[addons/config:get] error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch add-on configuration." });
    }
});
/**
 * PUT /api/addons/:addonSlug/config
 * Updates configuration settings for an add-on in the tenant workspace.
 */
exports.addonsRouter.put("/:addonSlug/config", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        const { addonSlug } = req.params;
        const { config } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
        if (!parentCheck.active) {
            return res.status(403).json({
                error: parentCheck.reason || "Parent Core Module must be enabled before installing this add-on.",
                code: "PARENT_CORE_MODULE_DISABLED",
                parentCoreModule: parentCheck.parentCoreModule,
            });
        }
        const safeConfig = typeof config === "object" && config !== null ? config : {};
        await db.$transaction(async (tx) => {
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
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: userId || "SYSTEM",
            action: "addon.config_updated",
            entityType: "TenantAddon",
            entityId: cleanSlug,
        }).catch(() => { });
        return res.json({
            success: true,
            addonSlug: cleanSlug,
            message: `Configuration for "${cleanSlug}" saved successfully.`,
            config: safeConfig,
        });
    }
    catch (err) {
        console.error("[addons/config:put] error:", err);
        return res.status(500).json({ error: err.message || "Failed to update add-on configuration." });
    }
});
/**
 * POST /api/addons/:addonSlug/test-connection
 * Reports the REAL configuration/entitlement readiness of an add-on (no fabricated latency).
 */
exports.addonsRouter.post("/:addonSlug/test-connection", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { addonSlug } = req.params;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const cleanSlug = addonSlug.trim().toLowerCase();
        // Verify parent Core Module (if this add-on sharpens a Core Module) is enabled
        const parentCheck = await (0, core_modules_service_1.isAddonParentCoreModuleActive)(tenantId, cleanSlug);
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
        const config = configRow?.valueJson && typeof configRow.valueJson === "object" ? configRow.valueJson : {};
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
    }
    catch (err) {
        console.error("[addons/test-connection] error:", err);
        return res.status(500).json({ error: err.message || "Failed to test add-on connection." });
    }
});
