"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workspaceBootstrapRouter = exports.workspaceBootstrapCache = exports.WorkspaceBootstrapCacheStore = exports.WORKSPACE_BOOTSTRAP_CACHE_MAX_ENTRIES = exports.WORKSPACE_BOOTSTRAP_CACHE_TTL_MS = void 0;
exports.invalidateWorkspaceBootstrapCache = invalidateWorkspaceBootstrapCache;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const prisma_1 = require("../prisma");
const auth_routes_1 = require("./auth.routes");
const addons_routes_1 = require("./addons.routes");
const workspace_routes_1 = require("./workspace.routes");
const auth_me_cache_1 = require("../lib/auth-me-cache");
const workspace_policy_service_1 = require("../services/workspace-policy.service");
const core_modules_1 = require("../lib/core-modules");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const settings_service_1 = require("../services/settings/settings.service");
const maintenance_1 = require("../middleware/maintenance");
const pusher_service_1 = require("../services/pusher.service");
const version_policy_service_1 = require("../services/common-flows/version-policy.service");
const workspace_host_1 = require("../lib/workspace-host");
exports.WORKSPACE_BOOTSTRAP_CACHE_TTL_MS = 20_000;
exports.WORKSPACE_BOOTSTRAP_CACHE_MAX_ENTRIES = 500;
class WorkspaceBootstrapCacheStore {
    store = new Map();
    ttlMs;
    maxEntries;
    hits = 0;
    misses = 0;
    constructor(options) {
        this.ttlMs = options?.ttlMs ?? exports.WORKSPACE_BOOTSTRAP_CACHE_TTL_MS;
        this.maxEntries = options?.maxEntries ?? exports.WORKSPACE_BOOTSTRAP_CACHE_MAX_ENTRIES;
    }
    buildKey(input) {
        const uid = String(input.userId || "").trim();
        const tid = String(input.tenantId || "platform").trim() || "platform";
        const host = String(input.host || "default").trim().toLowerCase();
        const ctx = String(input.brandingContext || "TENANT_APP").trim();
        const imp = input.isImpersonating
            ? `imp:${String(input.impersonatorEmail || "super").trim()}`
            : "std";
        const pqc = input.pqcVerified ? "pqc" : "nopqc";
        return `${uid}::${tid}::${host}::${ctx}::${imp}::${pqc}`;
    }
    get(key, now = Date.now()) {
        const entry = this.store.get(key);
        if (!entry) {
            this.misses++;
            return null;
        }
        if (now >= entry.expiresAt) {
            this.store.delete(key);
            this.misses++;
            return null;
        }
        // Refresh LRU order on cache hit
        this.store.delete(key);
        this.store.set(key, entry);
        this.hits++;
        return entry.payload;
    }
    set(key, meta, payload, now = Date.now(), ttlOverrideMs) {
        if (this.store.has(key)) {
            this.store.delete(key);
        }
        else if (this.store.size >= this.maxEntries) {
            this.pruneExpired(now);
            while (this.store.size >= this.maxEntries) {
                const oldestKey = this.store.keys().next().value;
                if (oldestKey === undefined)
                    break;
                this.store.delete(oldestKey);
            }
        }
        const ttl = ttlOverrideMs ?? this.ttlMs;
        const tid = String(meta.tenantId || "platform").trim() || "platform";
        const rTid = String(meta.resolvedTenantId || tid).trim() || tid;
        this.store.set(key, {
            userId: meta.userId,
            tenantId: tid,
            resolvedTenantId: rTid,
            payload,
            expiresAt: now + ttl,
        });
    }
    invalidate(userId, tenantId) {
        if (!userId && !tenantId) {
            const removed = this.store.size;
            this.store.clear();
            return removed;
        }
        let removed = 0;
        for (const [key, entry] of this.store.entries()) {
            const userMatches = !userId || entry.userId === userId;
            const tenantMatches = !tenantId || entry.tenantId === tenantId || entry.resolvedTenantId === tenantId;
            if (userMatches && tenantMatches) {
                this.store.delete(key);
                removed++;
            }
        }
        return removed;
    }
    pruneExpired(now = Date.now()) {
        let removed = 0;
        for (const [key, entry] of this.store.entries()) {
            if (now >= entry.expiresAt) {
                this.store.delete(key);
                removed++;
            }
        }
        return removed;
    }
    size() {
        return this.store.size;
    }
    stats() {
        return {
            size: this.store.size,
            maxEntries: this.maxEntries,
            ttlMs: this.ttlMs,
            hits: this.hits,
            misses: this.misses,
        };
    }
    clear() {
        this.store.clear();
        this.hits = 0;
        this.misses = 0;
    }
}
exports.WorkspaceBootstrapCacheStore = WorkspaceBootstrapCacheStore;
exports.workspaceBootstrapCache = new WorkspaceBootstrapCacheStore();
function invalidateWorkspaceBootstrapCache(userId, tenantId) {
    return exports.workspaceBootstrapCache.invalidate(userId, tenantId);
}
// Automatically invalidate bootstrap entries whenever auth/me or subscription/settings caches bust
(0, auth_me_cache_1.onAuthMeCacheInvalidate)((userId, tenantId) => {
    invalidateWorkspaceBootstrapCache(userId, tenantId);
});
(0, workspace_policy_service_1.onWorkspacePolicyInvalidate)((tenantId) => {
    invalidateWorkspaceBootstrapCache(undefined, tenantId || undefined);
});
const FREE_SYSTEM_ADDONS = [
    "two-factor-auth",
    "backup-restore",
    "internal-reminders",
    "public-api",
    "outbound-webhooks",
    "notice-board",
];
const SOVEREIGN_INCLUDED_ADDONS = [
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
async function resolveSlimEntitlements(tenantId, coreModules) {
    if (!tenantId)
        return [];
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const [tenantAddons, platformAddons, activeSub] = await Promise.all([
        typeof db?.tenantAddon?.findMany === "function"
            // @bounded-exception: internal-service-helper — Internal FN resolveSlimEntitlements (tenantAddon) requires complete scoped set for transactional/business integrity
            ? db.tenantAddon
                .findMany({
                where: { tenantId },
                select: {
                    addonSlug: true,
                    status: true,
                    plan: true,
                    trialEndsAt: true,
                    superAdminOverride: true,
                },
            })
                .catch(() => [])
            : Promise.resolve([]),
        typeof db?.addon?.findMany === "function"
            // @bounded-exception: internal-service-helper — Internal FN resolveSlimEntitlements (addon) requires complete scoped set for transactional/business integrity
            ? db.addon
                .findMany({
                where: { status: { not: "active" } },
                select: { slug: true },
            })
                .catch(() => [])
            : Promise.resolve([]),
        typeof db?.tenantSubscription?.findFirst === "function"
            ? db.tenantSubscription
                .findFirst({
                where: {
                    tenantId,
                    status: { in: ["active", "trial", "trialing"] },
                },
                select: {
                    status: true,
                    plan: {
                        select: {
                            name: true,
                            slug: true,
                            features: true,
                            includedAddonIds: true,
                        },
                    },
                },
            })
                .catch(() => null)
            : Promise.resolve(null),
    ]);
    const platformDisabledSet = new Set((platformAddons || []).map((a) => String(a.slug || "").toLowerCase()).filter(Boolean));
    const superAdminDisabledSet = new Set();
    const slimMap = new Map();
    const now = new Date();
    for (const e of tenantAddons || []) {
        const slug = String(e.addonSlug || "").trim();
        if (!slug)
            continue;
        const slugLower = slug.toLowerCase();
        const isExpired = Boolean(e.status === "trial" && e.trialEndsAt && now > new Date(e.trialEndsAt));
        const override = e.superAdminOverride || "inherit";
        const isPlatformDisabled = platformDisabledSet.has(slugLower) ||
            (0, addons_routes_1.getRelatedSlugs)(slugLower).some((r) => platformDisabledSet.has(r));
        const isSuperAdminDisabled = override === "force_disabled";
        const isSuperAdminForcedOn = !isPlatformDisabled && override === "force_enabled";
        if (isSuperAdminDisabled) {
            (0, addons_routes_1.getRelatedSlugs)(slugLower).forEach((r) => superAdminDisabledSet.add(r));
        }
        const enabled = !isPlatformDisabled &&
            !isSuperAdminDisabled &&
            (isSuperAdminForcedOn || (!isExpired && (e.status === "active" || e.status === "trial")));
        const status = isPlatformDisabled
            ? "platform_disabled"
            : isSuperAdminDisabled
                ? "super_admin_disabled"
                : isExpired
                    ? "expired"
                    : String(e.status || "inactive");
        slimMap.set(slugLower, {
            slug,
            enabled,
            status,
            planTier: e.plan ? String(e.plan) : null,
        });
    }
    for (const pSlug of platformDisabledSet) {
        if (!slimMap.has(pSlug)) {
            slimMap.set(pSlug, {
                slug: pSlug,
                enabled: false,
                status: "platform_disabled",
                planTier: null,
            });
        }
    }
    const isDisabledRelated = (slug) => {
        const related = (0, addons_routes_1.getRelatedSlugs)(slug);
        return (platformDisabledSet.has(slug) ||
            superAdminDisabledSet.has(slug) ||
            related.some((r) => {
                const existing = slimMap.get(r);
                return (platformDisabledSet.has(r) ||
                    superAdminDisabledSet.has(r) ||
                    existing?.status === "disabled" ||
                    existing?.status === "super_admin_disabled" ||
                    existing?.status === "platform_disabled");
            }));
    };
    if (activeSub?.plan) {
        const planName = String(activeSub.plan.name || "").toLowerCase();
        const planSlug = String(activeSub.plan.slug || "").toLowerCase();
        const planTierLabel = activeSub.plan.name ? String(activeSub.plan.name) : "included";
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
            for (const slug of SOVEREIGN_INCLUDED_ADDONS) {
                if (!slimMap.has(slug) && !isDisabledRelated(slug)) {
                    slimMap.set(slug, {
                        slug,
                        enabled: false,
                        status: "available_in_plan",
                        planTier: planTierLabel,
                    });
                }
            }
        }
        if (Array.isArray(activeSub.plan.includedAddonIds)) {
            for (const rawId of activeSub.plan.includedAddonIds) {
                const slug = String(rawId || "").toLowerCase().trim();
                if (slug && !slimMap.has(slug) && !isDisabledRelated(slug)) {
                    slimMap.set(slug, {
                        slug,
                        enabled: false,
                        status: "available_in_plan",
                        planTier: planTierLabel,
                    });
                }
            }
        }
    }
    for (const slug of FREE_SYSTEM_ADDONS) {
        if (!slimMap.has(slug) && !isDisabledRelated(slug)) {
            slimMap.set(slug, {
                slug,
                enabled: false,
                status: "available_in_plan",
                planTier: "free_tier",
            });
        }
    }
    // Suspend add-ons whose parent Core Module is disabled
    if (Array.isArray(coreModules) && coreModules.length > 0) {
        const activeCoreKeys = new Set(coreModules.filter((m) => m.effectiveEnabled).map((m) => String(m.key).toLowerCase()));
        for (const [key, item] of slimMap.entries()) {
            const parentCore = (0, core_modules_1.getAddonParentCoreModule)(item.slug);
            if (parentCore && !activeCoreKeys.has(parentCore)) {
                slimMap.set(key, {
                    ...item,
                    enabled: false,
                    status: "parent_core_disabled",
                });
            }
        }
    }
    return Array.from(slimMap.values());
}
async function resolveSubscriptionSummary(tenantId) {
    if (!tenantId)
        return null;
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const [policy, employees, users] = await Promise.all([
        (0, workspace_policy_service_1.getWorkspacePolicy)(tenantId).catch(() => null),
        typeof db?.employee?.count === "function"
            ? db.employee.count({ where: { tenantId } }).catch(() => 0)
            : Promise.resolve(0),
        typeof db?.profile?.count === "function"
            ? db.profile
                .count({ where: { tenantId, user: { roles: { none: { role: "super_admin" } } } } })
                .catch(() => 0)
            : Promise.resolve(0),
    ]);
    if (!policy)
        return null;
    return { ...policy, usage: { employees, users } };
}
async function resolvePublicSettingsSlice(tenantId, isSuperAdmin) {
    if (!tenantId) {
        if (isSuperAdmin) {
            const defaults = (0, workspace_routes_1.buildDefaultSystemSettings)(null);
            return {
                tenant: null,
                system: defaults.system,
                company: defaults.company,
                brand: defaults.brand,
                currency: defaults.currency,
                working_days: defaults.working_days,
                noc: defaults.noc,
                experience_certificate: defaults.experience_certificate,
                joining_letter: defaults.joining_letter,
                email_notifications: defaults.email_notifications,
            };
        }
        return null;
    }
    try {
        const { tenant, settings } = await (0, workspace_routes_1.loadTenantSystemSettings)(tenantId);
        return {
            tenant,
            system: settings.system,
            company: settings.company,
            brand: settings.brand,
            currency: settings.currency,
            working_days: settings.working_days,
            noc: settings.noc,
            experience_certificate: settings.experience_certificate,
            joining_letter: settings.joining_letter,
            email_notifications: settings.email_notifications,
        };
    }
    catch {
        return null;
    }
}
function buildWorkspaceSection(req, resolvedBranding, userTenant) {
    const hostContext = req.hostContext;
    if (hostContext?.type === "super") {
        return {
            resolved: false,
            isSuper: true,
            name: "Master HRMS Super Admin",
            baseDomain: (0, workspace_host_1.getBaseDomain)(),
            superAdminUrl: (0, workspace_host_1.getSuperAdminUrl)(),
        };
    }
    const tenant = req.resolvedTenant || userTenant || null;
    if (tenant && (hostContext?.type === "tenant" || hostContext?.type === "custom_domain" || Boolean(userTenant))) {
        const isCustomDomain = hostContext?.type === "custom_domain";
        const domain = isCustomDomain ? hostContext.domain : undefined;
        return {
            resolved: true,
            ...(isCustomDomain ? { isCustomDomain: true, customDomain: domain } : {}),
            id: tenant.id,
            tenantId: tenant.id,
            name: resolvedBranding?.appName || tenant.name,
            slug: tenant.slug,
            logoUrl: resolvedBranding?.logoLightUrl || tenant.logoUrl || null,
            logoDark: resolvedBranding?.logoDarkUrl || tenant.logoUrl || null,
            faviconUrl: resolvedBranding?.faviconUrl || null,
            primaryColor: resolvedBranding?.primaryColor || null,
            footerText: resolvedBranding?.footerText || null,
            timezone: resolvedBranding?.locale?.timezone || tenant.timezone || "Asia/Kolkata",
            currency: resolvedBranding?.locale?.defaultCurrency || "INR",
            currencySymbol: resolvedBranding?.locale?.currencySymbol || "₹",
            status: tenant.status || "active",
            baseDomain: hostContext?.baseDomain || (0, workspace_host_1.getBaseDomain)(),
            workspaceUrl: isCustomDomain && domain ? (0, workspace_host_1.getCustomDomainUrl)(domain) : (0, workspace_host_1.getWorkspaceUrl)(tenant.slug),
            ...(isCustomDomain ? { defaultWorkspaceUrl: (0, workspace_host_1.getWorkspaceUrl)(tenant.slug) } : {}),
        };
    }
    return {
        resolved: false,
        isRoot: true,
        name: "Master HRMS Platform",
        slug: "root",
        baseDomain: (0, workspace_host_1.getBaseDomain)(),
        rootUrl: (0, workspace_host_1.getRootUrl)(),
    };
}
exports.workspaceBootstrapRouter = (0, express_1.Router)();
/**
 * GET /api/v1/workspace/bootstrap
 * Collapses 6 overlapping mount APIs (`/auth/me`, `/public/workspace`, `/v1/public/app-config`,
 * `/addons/entitlements`, `/workspace/subscription`, `/workspace/system-settings/public`) into
 * a single parallel, 20s per-(userId, tenantId) LRU-cached call with slimmed entitlements.
 */
exports.workspaceBootstrapRouter.get("/", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const rawHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers);
        const requestedPath = req.query.pathname ||
            req.query.path ||
            req.headers["x-app-path"] ||
            "/";
        const isTenantHost = Boolean(req.resolvedTenant ||
            (req.hostContext && (req.hostContext.type === "tenant" || req.hostContext.type === "custom_domain")));
        const initialTenantId = req.user?.tenantId || req.tenantId || req.resolvedTenant?.id || null;
        const resolution = (0, branding_resolver_service_1.resolveBrandingContext)({
            host: rawHost,
            pathname: requestedPath,
            tenantId: initialTenantId,
            isTenantHost: isTenantHost || Boolean(initialTenantId),
        });
        const bypassCache = req.query.fresh === "1" || req.query.refresh === "1";
        const cacheKey = exports.workspaceBootstrapCache.buildKey({
            userId,
            tenantId: initialTenantId,
            host: rawHost,
            brandingContext: resolution.context,
            isImpersonating: Boolean(req.user?.isImpersonating),
            impersonatorEmail: req.user?.impersonatorEmail || null,
            pqcVerified: Boolean(req.user?.pqcVerified),
        });
        if (!bypassCache) {
            const cached = exports.workspaceBootstrapCache.get(cacheKey);
            if (cached) {
                res.setHeader("X-Bootstrap-Cache", "HIT");
                res.setHeader("Cache-Control", "private, no-cache");
                return res.json(cached);
            }
        }
        const requestedPlatform = String(req.query.platform || req.headers["x-client-platform"] || "web").toLowerCase();
        const versionPlatform = requestedPlatform === "android" || requestedPlatform === "ios" ? requestedPlatform : "web";
        const isSuperRoleHint = Boolean(req.user?.roles?.includes("super_admin") && !req.user?.isImpersonating);
        // Run all independent sections concurrently in one parallel wave
        const [authMeResult, resolvedBranding, maintConfig, userGroupResult, pusherConfigResult, firebaseGroupResult, versionPolicy, subscription, publicSettings,] = await Promise.all([
            (0, auth_routes_1.resolveAuthMePayload)(req, { bypassCache }),
            (0, branding_resolver_service_1.resolveBranding)({
                scope: resolution.scope,
                tenantId: resolution.scope === "TENANT" ? resolution.tenantId : null,
            }).catch(() => ({
                logoLightUrl: "/logo.webp",
                logoDarkUrl: "/white-logo.webp",
                faviconUrl: "/favicon.webp",
                primaryColor: "#2563EB",
                appName: "MasterHRMS",
                footerText: `© ${new Date().getFullYear()} MasterHRMS. All rights reserved.`,
                supportEmail: "support@masterhrms.com",
                locale: {
                    timezone: "Asia/Kolkata",
                    dateFormat: "DD/MM/YYYY",
                    timeFormat: "12h",
                    defaultCurrency: "INR",
                    currencySymbol: "₹",
                },
                version: 1,
            })),
            (0, maintenance_1.getPlatformMaintenanceConfig)().catch(() => ({
                maintenanceNoticeMessage: null,
                maintenanceStartTime: null,
                maintenanceEndTime: null,
                supportEmail: null,
            })),
            settings_service_1.SettingsService.getGroup("USER", userId, "user").catch(() => null),
            pusher_service_1.PusherService.getConfig().catch(() => null),
            settings_service_1.SettingsService.getGroup("PLATFORM", null, "firebase").catch(() => null),
            version_policy_service_1.VersionPolicyService.getPolicyForPlatform(versionPlatform).catch(() => null),
            resolveSubscriptionSummary(initialTenantId),
            resolvePublicSettingsSlice(initialTenantId, isSuperRoleHint),
        ]);
        if (!authMeResult) {
            return res.status(404).json({ error: "User not found" });
        }
        const userPayload = authMeResult.payload;
        const effectiveTenantId = userPayload?.tenantId || userPayload?.tenant_id || initialTenantId || null;
        // Resolve slimmed entitlements (and back-fill subscription/publicSettings only if tenantId was discovered via profile)
        const [entitlements, finalSubscription, finalPublicSettings] = await Promise.all([
            resolveSlimEntitlements(effectiveTenantId, userPayload?.coreModules || []),
            subscription !== null || !effectiveTenantId
                ? Promise.resolve(subscription)
                : resolveSubscriptionSummary(effectiveTenantId),
            publicSettings !== null || !effectiveTenantId
                ? Promise.resolve(publicSettings)
                : resolvePublicSettingsSlice(effectiveTenantId, Boolean(userPayload?.roles?.includes("super_admin") && !req.user?.isImpersonating)),
        ]);
        const isCmsOrAuth = resolution.context === "CMS" || resolution.context === "TENANT_LOGIN";
        const rawUserColor = !isCmsOrAuth && userGroupResult?.sources?.["user.primary_color"] === "USER"
            ? userGroupResult.values["user.primary_color"]
            : null;
        const userPrimaryColor = typeof rawUserColor === "string" && /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(rawUserColor.trim())
            ? rawUserColor.trim()
            : null;
        const rawUserTimezone = !isCmsOrAuth && userGroupResult?.sources?.["user.timezone"] === "USER"
            ? userGroupResult.values["user.timezone"]
            : "";
        const userTimezoneOverride = typeof rawUserTimezone === "string" && rawUserTimezone.trim().length > 0
            ? rawUserTimezone.trim()
            : null;
        const userDateFormatOverride = !isCmsOrAuth &&
            userGroupResult?.sources?.["user.date_format"] === "USER" &&
            userGroupResult.values["user.date_format"]
            ? String(userGroupResult.values["user.date_format"])
            : null;
        const userTimeFormatOverride = !isCmsOrAuth &&
            userGroupResult?.sources?.["user.time_format"] === "USER" &&
            userGroupResult.values["user.time_format"]
            ? String(userGroupResult.values["user.time_format"])
            : null;
        const effectivePrimaryColor = userPrimaryColor || resolvedBranding.primaryColor;
        const maintEvaluation = (0, maintenance_1.evaluateMaintenanceStatus)(maintConfig);
        const fbVals = firebaseGroupResult?.values || {};
        const fbApiKey = fbVals["firebase.api_key"] ||
            process.env.VITE_FIREBASE_API_KEY ||
            process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
            "";
        const fbProjectId = fbVals["firebase.project_id"] ||
            process.env.VITE_FIREBASE_PROJECT_ID ||
            process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
            "";
        const fbEnabled = firebaseGroupResult?.sources?.["firebase.enabled"] === "PLATFORM"
            ? Boolean(fbVals["firebase.enabled"])
            : Boolean(fbApiKey && fbProjectId);
        const branding = {
            logoLight: resolvedBranding.logoLightUrl,
            logoLightUrl: resolvedBranding.logoLightUrl,
            logoDark: resolvedBranding.logoDarkUrl,
            logoDarkUrl: resolvedBranding.logoDarkUrl,
            favicon: resolvedBranding.faviconUrl,
            faviconUrl: resolvedBranding.faviconUrl,
            primaryColor: effectivePrimaryColor,
            workspacePrimaryColor: resolvedBranding.primaryColor,
            userPrimaryColor,
            appName: resolvedBranding.appName,
            footerText: resolvedBranding.footerText,
            supportEmail: resolvedBranding.supportEmail,
        };
        const appConfig = {
            scope: resolution.scope,
            tenantId: resolution.tenantId || effectiveTenantId,
            context: resolution.context,
            branding,
            appName: resolvedBranding.appName,
            supportEmail: resolvedBranding.supportEmail,
            primaryColor: effectivePrimaryColor,
            workspacePrimaryColor: resolvedBranding.primaryColor,
            userPrimaryColor,
            logoLight: resolvedBranding.logoLightUrl,
            logoLightUrl: resolvedBranding.logoLightUrl,
            logoDark: resolvedBranding.logoDarkUrl,
            logoDarkUrl: resolvedBranding.logoDarkUrl,
            favicon: resolvedBranding.faviconUrl,
            faviconUrl: resolvedBranding.faviconUrl,
            footerText: resolvedBranding.footerText,
            locale: {
                ...resolvedBranding.locale,
                workspaceTimezone: resolvedBranding.locale.timezone,
                timezone: userTimezoneOverride || resolvedBranding.locale.timezone,
                dateFormat: userDateFormatOverride || resolvedBranding.locale.dateFormat,
                timeFormat: userTimeFormatOverride || resolvedBranding.locale.timeFormat,
            },
            userPreferences: {
                userId,
                primaryColor: userPrimaryColor,
                themeMode: userGroupResult?.values?.["user.theme_mode"] || "system",
                timezone: userTimezoneOverride,
                locale: userGroupResult?.values?.["user.locale"] || "en-US",
            },
            pusher: {
                enabled: Boolean(pusherConfigResult?.enabled),
                key: pusherConfigResult?.key || "",
                cluster: pusherConfigResult?.cluster || "ap2",
            },
            firebase: {
                enabled: fbEnabled,
                apiKey: fbApiKey,
                authDomain: fbVals["firebase.auth_domain"] ||
                    process.env.VITE_FIREBASE_AUTH_DOMAIN ||
                    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
                    "",
                projectId: fbProjectId,
                storageBucket: fbVals["firebase.storage_bucket"] ||
                    process.env.VITE_FIREBASE_STORAGE_BUCKET ||
                    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
                    "",
                messagingSenderId: fbVals["firebase.messaging_sender_id"] ||
                    process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
                    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
                    "",
                appId: fbVals["firebase.app_id"] ||
                    process.env.VITE_FIREBASE_APP_ID ||
                    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
                    "",
                measurementId: fbVals["firebase.measurement_id"] ||
                    process.env.VITE_FIREBASE_MEASUREMENT_ID ||
                    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ||
                    "",
                vapidKey: fbVals["firebase.vapid_key"] ||
                    process.env.VITE_FIREBASE_VAPID_KEY ||
                    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ||
                    process.env.VAPID_PUBLIC_KEY ||
                    "",
            },
            maintenance: {
                active: maintEvaluation.isActive,
                scheduled: maintEvaluation.isScheduled,
                status: maintEvaluation.status,
                message: maintConfig.maintenanceNoticeMessage || null,
                startTime: maintConfig.maintenanceStartTime || null,
                endTime: maintConfig.maintenanceEndTime || null,
                supportEmail: maintConfig.supportEmail || resolvedBranding.supportEmail,
            },
            versionPolicy,
            isWhiteLabeled: resolution.scope === "TENANT",
            version: Math.max(resolvedBranding.version || 1, userGroupResult?.version || 1),
            timestamp: new Date().toISOString(),
        };
        const workspace = buildWorkspaceSection(req, resolvedBranding, userPayload?.tenant || null);
        const payload = {
            user: userPayload,
            workspace,
            appConfig,
            entitlements,
            subscription: finalSubscription,
            publicSettings: finalPublicSettings,
        };
        exports.workspaceBootstrapCache.set(cacheKey, {
            userId,
            tenantId: initialTenantId,
            resolvedTenantId: effectiveTenantId,
        }, payload);
        res.setHeader("X-Bootstrap-Cache", "MISS");
        res.setHeader("Cache-Control", "private, no-cache");
        res.setHeader("Vary", "Host, Authorization, X-App-Path");
        return res.json(payload);
    }
    catch (err) {
        console.error("[GET /api/v1/workspace/bootstrap] Error:", err);
        return res.status(err?.status || 500).json({
            error: "Failed to load workspace bootstrap payload.",
            code: "WORKSPACE_BOOTSTRAP_ERROR",
        });
    }
});
