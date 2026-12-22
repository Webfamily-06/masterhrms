"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAddon = exports.requireProduct = void 0;
exports.checkTenantEntitlement = checkTenantEntitlement;
exports.requireCoreModule = requireCoreModule;
exports.requireEntitlement = requireEntitlement;
const prisma_1 = require("../prisma");
const core_modules_1 = require("../lib/core-modules");
const core_modules_service_1 = require("../services/core-modules.service");
const PRODUCT_KEYS = new Set([
    "product_crm", "crm",
    "product_pos", "pos",
    "product_inventory", "inventory",
    "product_finance", "finance", "product_accounting", "accounting",
    "product_hrms", "hrms",
    "product_projects", "projects", "project",
    "product_purchases", "purchases",
    "product_sales", "sales", "invoicing",
]);
function normalizeKey(key) {
    const lower = (key || "").trim().toLowerCase();
    const isProduct = lower.startsWith("product_") || PRODUCT_KEYS.has(lower);
    const normalized = lower.replace(/^product_/, "");
    return { normalized, isProduct };
}
function getCandidateModuleKeys(normalized, key) {
    const keys = new Set([normalized, key, `product_${normalized}`]);
    if (normalized === "finance" || normalized === "accounting") {
        keys.add("finance");
        keys.add("accounting");
        keys.add("product_finance");
        keys.add("product_accounting");
    }
    if (normalized === "pos") {
        keys.add("pos");
        keys.add("product_pos");
    }
    if (normalized === "inventory") {
        keys.add("inventory");
        keys.add("product_inventory");
    }
    if (normalized === "crm") {
        keys.add("crm");
        keys.add("product_crm");
    }
    if (normalized === "projects" || normalized === "project") {
        keys.add("projects");
        keys.add("project");
        keys.add("product_projects");
        keys.add("project-management");
    }
    if (normalized === "purchases" || normalized === "procurement" || normalized === "purchase") {
        keys.add("purchases");
        keys.add("procurement");
        keys.add("purchase");
        keys.add("purchase-orders");
        keys.add("product_purchases");
    }
    if (normalized === "sales" || normalized === "invoicing") {
        keys.add("sales");
        keys.add("invoicing");
        keys.add("product_sales");
    }
    return Array.from(keys);
}
/**
 * Checks whether a tenant workspace possesses active entitlement
 * to a specific product (CRM, POS, Finance, HRMS) or add-on (Biometrics, Assets, Google Workspace, etc.)
 */
async function checkTenantEntitlement(tenantId, key, isSuperAdmin = false) {
    const { normalized, isProduct } = normalizeKey(key);
    const type = isProduct ? "product" : "addon";
    // 1. Platform Super Admin bypass
    if (isSuperAdmin) {
        return {
            entitled: true,
            type,
            key,
            source: "super_admin_bypass",
            status: "active",
        };
    }
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    // 2. Canonical Core Module Resolution (HRMS, CRM, Projects, E-Commerce & POS, Finance, Support)
    const coreKey = (0, core_modules_1.resolveCoreModuleKey)(key);
    if (coreKey) {
        try {
            const resolved = await (0, core_modules_service_1.resolveTenantCoreModules)(tenantId);
            const match = resolved.find((m) => m.key === coreKey);
            if (match) {
                if (!match.globallyAvailable || match.superAdminOverride === "force_disabled") {
                    return {
                        entitled: false,
                        type: "product",
                        key,
                        source: "module",
                        status: "disabled",
                        reason: `${match.name} is disabled by Platform Administrator`,
                    };
                }
                if (match.effectiveEnabled) {
                    return {
                        entitled: true,
                        type: "product",
                        key,
                        source: match.source === "plan"
                            ? "plan"
                            : match.source === "default"
                                ? "core_platform"
                                : "module",
                        status: "active",
                    };
                }
                if (match.entitled && !match.isEnabled) {
                    return {
                        entitled: false,
                        type: "product",
                        key,
                        source: "module",
                        status: "disabled",
                        reason: `${match.name} is currently disabled for this workspace`,
                    };
                }
                return {
                    entitled: false,
                    type: "product",
                    key,
                    status: "inactive",
                    reason: `${match.name} requires purchase or plan inclusion`,
                };
            }
        }
        catch {
            // Fallback to legacy resolution below if needed
        }
    }
    // Build candidate lookup keys upfront so independent DB lookups run in parallel (cuts 4 sequential round-trips -> 1)
    const parentCore = !coreKey ? (0, core_modules_1.getAddonParentCoreModule)(normalized) : null;
    const candidateKeys = getCandidateModuleKeys(normalized, key);
    const candidateAddonSlugs = new Set([normalized, key]);
    if (normalized.includes("google-workspace")) {
        candidateAddonSlugs.add("google-workspace");
        candidateAddonSlugs.add("google-workspace-integration");
    }
    if (normalized.includes("woocommerce")) {
        candidateAddonSlugs.add("woocommerce");
        candidateAddonSlugs.add("woocommerce-sync");
        candidateAddonSlugs.add("woocommerce-hub");
    }
    if (normalized.includes("shopify")) {
        candidateAddonSlugs.add("shopify");
        candidateAddonSlugs.add("shopify-sync");
    }
    if (normalized.includes("razorpay")) {
        candidateAddonSlugs.add("razorpay");
        candidateAddonSlugs.add("razorpay-gateway");
    }
    if (normalized === "whatsapp" || normalized === "whatsapp-alerts") {
        candidateAddonSlugs.add("whatsapp");
        candidateAddonSlugs.add("whatsapp-alerts");
    }
    if (normalized.includes("tally")) {
        candidateAddonSlugs.add("tally");
        candidateAddonSlugs.add("tally-importer");
    }
    if (normalized.includes("biometric")) {
        candidateAddonSlugs.add("biometric");
        candidateAddonSlugs.add("biometric-sync");
    }
    if (normalized.includes("okr")) {
        candidateAddonSlugs.add("okr");
        candidateAddonSlugs.add("okr-performance");
    }
    if (normalized.includes("asset")) {
        candidateAddonSlugs.add("assets");
        candidateAddonSlugs.add("asset-management");
    }
    if (normalized.includes("smart-dashboard") || normalized.includes("smart_dashboard")) {
        candidateAddonSlugs.add("smart-dashboard");
        candidateAddonSlugs.add("smart-dashboard-analytics");
        candidateAddonSlugs.add("addon_smart_dashboard");
        candidateAddonSlugs.add("module-smart-dashboard");
    }
    if (normalized.includes("smart-reports") || normalized.includes("smart_reports")) {
        candidateAddonSlugs.add("smart-reports");
        candidateAddonSlugs.add("smart-reports-addon");
        candidateAddonSlugs.add("addon_smart_reports");
        candidateAddonSlugs.add("module-smart-reports");
    }
    if (normalized.includes("ai-business-advisor") || normalized.includes("business-advisor") || normalized.includes("ai_business_advisor")) {
        candidateAddonSlugs.add("ai-business-advisor");
        candidateAddonSlugs.add("business-advisor");
        candidateAddonSlugs.add("addon_ai_business_advisor");
        candidateAddonSlugs.add("module-ai-business-advisor");
    }
    if (normalized.includes("webhook") || normalized.includes("outbound")) {
        candidateAddonSlugs.add("webhook");
        candidateAddonSlugs.add("outbound-webhooks");
        candidateAddonSlugs.add("outbound_webhooks");
        candidateAddonSlugs.add("addon_outbound_webhooks");
    }
    if (normalized.includes("ai-assistant") || normalized.includes("ai_assistant")) {
        candidateAddonSlugs.add("ai-assistant");
        candidateAddonSlugs.add("ai_assistant");
        candidateAddonSlugs.add("universal-ai-assistant");
        candidateAddonSlugs.add("addon_ai_assistant");
    }
    if (normalized.includes("ai-document") || normalized.includes("ai_document")) {
        candidateAddonSlugs.add("ai-document");
        candidateAddonSlugs.add("ai_document");
        candidateAddonSlugs.add("ai-document-templates");
        candidateAddonSlugs.add("addon_ai_document");
    }
    if (normalized.includes("planning") || normalized.includes("strategic")) {
        candidateAddonSlugs.add("planning");
        candidateAddonSlugs.add("planning-strategy");
        candidateAddonSlugs.add("strategic-planning");
        candidateAddonSlugs.add("addon_planning");
    }
    if (normalized === "workflows" || normalized === "workflow" || normalized === "workflow-studio") {
        candidateAddonSlugs.add("workflows");
        candidateAddonSlugs.add("workflow");
        candidateAddonSlugs.add("workflow-studio");
        candidateAddonSlugs.add("workflow-dag");
    }
    if (normalized === "signature" || normalized === "esignature" || normalized === "e-signature") {
        candidateAddonSlugs.add("signature");
        candidateAddonSlugs.add("esignature");
        candidateAddonSlugs.add("e-signature");
    }
    const addonSlugList = Array.from(candidateAddonSlugs);
    const [resolvedCoreModules, tenantMod, platformCatalogRecords, addonRecord] = await Promise.all([
        (async () => (parentCore ? await (0, core_modules_service_1.resolveTenantCoreModules)(tenantId) : null))().catch(() => null),
        (async () => typeof db?.tenantModule?.findFirst === "function"
            ? await db.tenantModule.findFirst({
                where: {
                    tenantId,
                    moduleKey: { in: candidateKeys },
                },
                select: { isEnabled: true },
            })
            : null)().catch(() => null),
        (async () => typeof db?.addon?.findMany === "function"
            ? await db.addon.findMany({
                where: { slug: { in: addonSlugList } },
                select: { slug: true, status: true, name: true },
            })
            : [])().catch(() => []),
        (async () => typeof db?.tenantAddon?.findFirst === "function"
            ? await db.tenantAddon.findFirst({
                where: {
                    tenantId,
                    addonSlug: { in: addonSlugList },
                },
                select: {
                    status: true,
                    trialEndsAt: true,
                    superAdminOverride: true,
                    superAdminOverrideReason: true,
                },
            })
            : null)().catch(() => null),
    ]);
    // Layer-2 Add-on check: verify parent Core Module (if any) is active
    if (parentCore && resolvedCoreModules) {
        const parentState = resolvedCoreModules.find((m) => m.key === parentCore);
        if (parentState && !parentState.effectiveEnabled) {
            return {
                entitled: false,
                type: "addon",
                key,
                source: "module",
                status: "disabled",
                reason: `Requires Core Module '${parentState.name}' to be enabled first`,
            };
        }
    }
    // 2b. Check explicitly provisioned legacy TenantModule rows
    if (tenantMod) {
        if (tenantMod.isEnabled) {
            return {
                entitled: true,
                type,
                key,
                source: "module",
                status: "active",
            };
        }
        else {
            return {
                entitled: false,
                type,
                key,
                source: "module",
                status: "disabled",
                reason: `Module '${normalized}' is explicitly disabled for this workspace`,
            };
        }
    }
    // 3a. Platform-level Add-on availability check (Super Admin Master Control)
    if (platformCatalogRecords.length > 0 &&
        !platformCatalogRecords.some((a) => String(a.status || "").toLowerCase() === "active")) {
        return {
            entitled: false,
            type: "addon",
            key,
            source: "addon",
            status: "platform_disabled",
            reason: `Add-on '${key}' has been disabled platform-wide by Platform Super Admin`,
        };
    }
    if (addonRecord) {
        // 3b. Organization-level Super Admin Override (non-destructive lock/grant)
        const override = addonRecord.superAdminOverride || "inherit";
        if (override === "force_disabled") {
            return {
                entitled: false,
                type: "addon",
                key,
                source: "addon",
                status: "super_admin_disabled",
                reason: addonRecord.superAdminOverrideReason ||
                    `Add-on '${key}' has been disabled for this organization by Platform Super Admin`,
            };
        }
        if (override === "force_enabled") {
            return {
                entitled: true,
                type: "addon",
                key,
                source: "addon",
                status: "active",
            };
        }
        if (addonRecord.status === "active") {
            return {
                entitled: true,
                type: "addon",
                key,
                source: "addon",
                status: "active",
            };
        }
        if (addonRecord.status === "trial") {
            if (addonRecord.trialEndsAt && new Date() > new Date(addonRecord.trialEndsAt)) {
                return {
                    entitled: false,
                    type: "addon",
                    key,
                    source: "addon",
                    status: "expired",
                    reason: `Add-on '${key}' trial has expired`,
                };
            }
            return {
                entitled: true,
                type: "addon",
                key,
                source: "addon",
                status: "trial",
            };
        }
        if (["suspended", "cancelled", "expired", "disabled"].includes(addonRecord.status)) {
            return {
                entitled: false,
                type: "addon",
                key,
                source: "addon",
                status: addonRecord.status,
                reason: `Add-on '${key}' is ${addonRecord.status}`,
            };
        }
    }
    // If this is an optional add-on and no active TenantAddon row exists, it is not installed
    if (type === "addon") {
        // Two-factor authentication is a completely free system add-on available to all workspaces
        if (normalized === "two-factor-auth" || normalized === "2fa") {
            return {
                entitled: true,
                type: "addon",
                key,
                source: "free_system_addon",
                status: "active",
            };
        }
        return {
            entitled: false,
            type: "addon",
            key,
            status: "not_installed",
            reason: `Add-on '${key}' is not installed for this workspace`,
        };
    }
    // 4. For standalone products (POS, CRM, Finance, Projects, Procurement): Check TenantSubscription and SubscriptionPlan
    try {
        const sub = await db.tenantSubscription.findFirst({
            where: {
                tenantId,
                status: { in: ["active", "trialing", "trial"] },
            },
            orderBy: { createdAt: "desc" },
            include: { plan: true },
        });
        if (sub && sub.plan) {
            const planName = (sub.plan.name || "").toLowerCase();
            const planId = (sub.plan.id || "").toLowerCase();
            // Top-tier enterprise / sovereign / growth plans include standalone ERP suites
            if (planId === "sovereign" ||
                planId === "growth" ||
                planName.includes("sovereign") ||
                planName.includes("growth enterprise")) {
                return {
                    entitled: true,
                    type: "product",
                    key,
                    source: "plan",
                    status: "active",
                };
            }
            // Feature array verification for standalone products
            const rawFeatures = Array.isArray(sub.plan.features) ? sub.plan.features : [];
            const features = rawFeatures.map((f) => String(f));
            const featureMatches = features.some((f) => {
                const lf = f.toLowerCase();
                if (normalized === "crm")
                    return lf.includes("crm");
                if (normalized === "pos")
                    return lf.includes("pos") || lf.includes("point of sale");
                if (normalized === "inventory")
                    return lf.includes("inventory") || lf.includes("stock") || lf.includes("warehouse");
                if (normalized === "finance" || normalized === "accounting")
                    return lf.includes("financial") || lf.includes("ledger") || lf.includes("accounting") || lf.includes("finance");
                if (normalized === "hrms" || normalized === "hrm")
                    return lf.includes("hrm") || lf.includes("payroll") || lf.includes("attendance");
                if (normalized === "projects" || normalized === "project")
                    return lf.includes("project");
                if (normalized === "purchases" || normalized === "procurement" || normalized === "purchase")
                    return lf.includes("purchase") || lf.includes("procurement") || lf.includes("vendor");
                if (normalized === "sales" || normalized === "invoicing")
                    return lf.includes("sale") || lf.includes("invoice");
                return false;
            });
            if (featureMatches) {
                return {
                    entitled: true,
                    type: "product",
                    key,
                    source: "plan",
                    status: "active",
                };
            }
        }
    }
    catch (err) {
        // Non-fatal
    }
    // 5. Default base HRMS allowance (Core platform features)
    if (normalized === "hrms" || key === "product_hrms") {
        return {
            entitled: true,
            type: "product",
            key,
            source: "core_platform",
            status: "active",
        };
    }
    // Otherwise not entitled
    return {
        entitled: false,
        type,
        key,
        status: "inactive",
        reason: isProduct
            ? `Product '${key}' is not included in workspace subscription`
            : `Add-on '${key}' is not active on this workspace`,
    };
}
/**
 * Route-level enforcement middleware for any of the 6 Core Application Modules.
 */
function requireCoreModule(moduleKey) {
    return requireEntitlement(moduleKey);
}
/**
 * Express middleware to enforce unified product and add-on entitlements.
 */
function requireEntitlement(entitlementKey) {
    return async (req, res, next) => {
        try {
            const isSuper = req.user?.roles?.includes("super_admin") || false;
            if (isSuper) {
                const { isProduct } = normalizeKey(entitlementKey);
                req.entitlement = {
                    entitled: true,
                    type: isProduct ? "product" : "addon",
                    key: entitlementKey,
                    source: "super_admin_bypass",
                    status: "active",
                };
                req.addonEntitlement = req.entitlement;
                return next();
            }
            const tenantId = req.user?.tenantId || req.tenantId;
            if (!tenantId) {
                return res.status(400).json({
                    error: "Tenant context required for entitlement verification.",
                    code: "TENANT_REQUIRED",
                });
            }
            const result = await checkTenantEntitlement(tenantId, entitlementKey, isSuper);
            if (result.entitled) {
                req.entitlement = result;
                req.addonEntitlement = result; // backward compatibility
                return next();
            }
            if (result.status === "expired") {
                if (req.method === "GET" || req.method === "HEAD") {
                    // Grace Period: Permit reading existing data in read-only mode
                    req.entitlement = {
                        ...result,
                        isReadOnly: true,
                    };
                    req.addonEntitlement = req.entitlement;
                    res.setHeader("X-Subscription-Expired", "true");
                    res.setHeader("X-Addon-Read-Only", "true");
                    return next();
                }
                return res.status(403).json({
                    error: `Your subscription/trial for '${entitlementKey}' has expired. Workspace is in Read-Only mode. Please upgrade or renew to modify or create records.`,
                    code: result.type === "product" ? "PRODUCT_EXPIRED_READ_ONLY" : "ADDON_EXPIRED_READ_ONLY",
                    key: entitlementKey,
                    addonSlug: entitlementKey,
                    requiresSubscription: true,
                    status: "expired",
                    readOnly: true,
                });
            }
            const isProduct = result.type === "product";
            return res.status(403).json({
                success: false,
                error: isProduct
                    ? `Product '${entitlementKey}' is not included in this workspace's subscription.`
                    : `Add-on '${entitlementKey}' is not active on this workspace.`,
                code: isProduct ? "PRODUCT_NOT_SUBSCRIBED" : "ADDON_REQUIRED",
                key: entitlementKey,
                addonSlug: entitlementKey,
                requiresSubscription: true,
                status: result.status || "inactive",
            });
        }
        catch (err) {
            console.error(`[requireEntitlement:${entitlementKey}] error:`, err);
            return res.status(500).json({ error: "Failed to verify workspace entitlement." });
        }
    };
}
const requireProduct = (productKey) => requireEntitlement(productKey);
exports.requireProduct = requireProduct;
const requireAddon = (addonSlug) => requireEntitlement(addonSlug);
exports.requireAddon = requireAddon;
