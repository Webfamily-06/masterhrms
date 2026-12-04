"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidateGlobalCoreModuleCache = invalidateGlobalCoreModuleCache;
exports.getGlobalCoreModuleSettings = getGlobalCoreModuleSettings;
exports.saveGlobalCoreModuleSettings = saveGlobalCoreModuleSettings;
exports.resolveTenantCoreModules = resolveTenantCoreModules;
exports.isAddonParentCoreModuleActive = isAddonParentCoreModuleActive;
exports.expandEnabledModuleKeys = expandEnabledModuleKeys;
const prisma_1 = require("../prisma");
const core_modules_1 = require("../lib/core-modules");
const CMS_GLOBAL_CORE_MODULES_SLUG = "system-core-modules";
const GLOBAL_CACHE_TTL_MS = 30_000;
let globalConfigCache = null;
function invalidateGlobalCoreModuleCache() {
    globalConfigCache = null;
}
function buildDefaultGlobalConfig() {
    const out = {};
    for (const mod of core_modules_1.CORE_MODULES) {
        out[mod.key] = {
            key: mod.key,
            globallyAvailable: true,
            defaultMode: mod.defaultMode,
            monthlyPrice: mod.defaultMonthlyPrice,
            annualPrice: mod.defaultAnnualPrice,
            currency: "INR",
        };
    }
    return out;
}
async function getGlobalCoreModuleSettings() {
    if (globalConfigCache && globalConfigCache.expiresAt > Date.now()) {
        return globalConfigCache.data;
    }
    const defaults = buildDefaultGlobalConfig();
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({
            where: { slug: CMS_GLOBAL_CORE_MODULES_SLUG },
        });
        const rawModules = page?.content?.modules;
        if (rawModules && typeof rawModules === "object") {
            for (const mod of core_modules_1.CORE_MODULES) {
                const entry = rawModules[mod.key];
                if (entry && typeof entry === "object") {
                    defaults[mod.key] = {
                        key: mod.key,
                        globallyAvailable: typeof entry.globallyAvailable === "boolean" ? entry.globallyAvailable : true,
                        defaultMode: entry.defaultMode === "plan_or_purchase" ? "plan_or_purchase" : "default_enabled",
                        monthlyPrice: entry.monthlyPrice !== undefined && !isNaN(Number(entry.monthlyPrice))
                            ? Math.max(0, Number(entry.monthlyPrice))
                            : mod.defaultMonthlyPrice,
                        annualPrice: entry.annualPrice !== undefined && !isNaN(Number(entry.annualPrice))
                            ? Math.max(0, Number(entry.annualPrice))
                            : mod.defaultAnnualPrice,
                        currency: typeof entry.currency === "string" && entry.currency.trim() ? entry.currency.trim() : "INR",
                    };
                }
            }
        }
    }
    catch {
        // Use defaults if CmsPage row is missing or unreachable
    }
    globalConfigCache = {
        data: defaults,
        expiresAt: Date.now() + GLOBAL_CACHE_TTL_MS,
    };
    return defaults;
}
async function saveGlobalCoreModuleSettings(updates, actorUserId) {
    const current = await getGlobalCoreModuleSettings();
    const next = { ...current };
    for (const mod of core_modules_1.CORE_MODULES) {
        const patch = updates[mod.key];
        if (!patch)
            continue;
        next[mod.key] = {
            key: mod.key,
            globallyAvailable: typeof patch.globallyAvailable === "boolean"
                ? patch.globallyAvailable
                : current[mod.key].globallyAvailable,
            defaultMode: patch.defaultMode === "plan_or_purchase"
                ? "plan_or_purchase"
                : patch.defaultMode === "default_enabled"
                    ? "default_enabled"
                    : current[mod.key].defaultMode,
            monthlyPrice: patch.monthlyPrice !== undefined && !isNaN(Number(patch.monthlyPrice))
                ? Math.max(0, Number(patch.monthlyPrice))
                : current[mod.key].monthlyPrice,
            annualPrice: patch.annualPrice !== undefined && !isNaN(Number(patch.annualPrice))
                ? Math.max(0, Number(patch.annualPrice))
                : current[mod.key].annualPrice,
            currency: typeof patch.currency === "string" && patch.currency.trim()
                ? patch.currency.trim()
                : current[mod.key].currency,
        };
    }
    await prisma_1.rawPrisma.cmsPage.upsert({
        where: { slug: CMS_GLOBAL_CORE_MODULES_SLUG },
        create: {
            slug: CMS_GLOBAL_CORE_MODULES_SLUG,
            title: "Platform Core Modules Configuration",
            published: false,
            updatedBy: actorUserId,
            content: { modules: next, updatedAt: new Date().toISOString() },
        },
        update: {
            updatedBy: actorUserId,
            content: { modules: next, updatedAt: new Date().toISOString() },
        },
    });
    invalidateGlobalCoreModuleCache();
    return next;
}
/**
 * Computes authoritative resolution for all 6 Core Modules on a given tenant.
 */
async function resolveTenantCoreModules(tenantId) {
    const [globalSettings, tenantMods, sub, tenantAddons] = await Promise.all([
        getGlobalCoreModuleSettings(),
        prisma_1.rawPrisma.tenantModule.findMany({ where: { tenantId } }),
        prisma_1.rawPrisma.tenantSubscription.findFirst({
            where: {
                tenantId,
                status: { in: ["active", "trialing", "trial"] },
            },
            orderBy: { createdAt: "desc" },
            include: { plan: true },
        }),
        prisma_1.rawPrisma.tenantAddon.findMany({
            where: {
                tenantId,
                status: { in: ["active", "trial"] },
            },
        }),
    ]);
    // Index TenantModule rows by canonical CoreModuleKey (preferring exact canonical match)
    const rowByCoreKey = new Map();
    for (const row of tenantMods) {
        const resolved = (0, core_modules_1.resolveCoreModuleKey)(row.moduleKey);
        if (!resolved)
            continue;
        const existing = rowByCoreKey.get(resolved);
        if (!existing || row.moduleKey.toLowerCase() === resolved) {
            rowByCoreKey.set(resolved, row);
        }
    }
    const isSubActive = Boolean(sub && (!sub.expiresAt || new Date(sub.expiresAt) > new Date()));
    const plan = isSubActive ? sub?.plan : null;
    const planNameLower = (plan?.name || "").toLowerCase();
    const isAllModulesPlan = planNameLower.includes("sovereign") || planNameLower.includes("growth enterprise");
    const rawPlanCoreModules = Array.isArray(plan?.includedCoreModules)
        ? plan.includedCoreModules.map((k) => (0, core_modules_1.resolveCoreModuleKey)(String(k)))
        : [];
    const planCoreSet = new Set(rawPlanCoreModules.filter((k) => Boolean(k)));
    const planFeatures = Array.isArray(plan?.features)
        ? plan.features.map((f) => String(f).toLowerCase())
        : [];
    const planIncludedAddons = Array.isArray(plan?.includedAddonIds)
        ? plan.includedAddonIds.map((a) => String(a).toLowerCase())
        : [];
    const activeAddonSlugs = new Set(tenantAddons
        .filter((a) => !a.trialEndsAt || new Date(a.trialEndsAt) > new Date())
        .map((a) => a.addonSlug.toLowerCase()));
    const isPlanFeatureMatch = (modKey) => {
        if (isAllModulesPlan)
            return true;
        if (planCoreSet.has(modKey))
            return true;
        const def = core_modules_1.CORE_MODULES.find((m) => m.key === modKey);
        if (def.aliases.some((alias) => planIncludedAddons.includes(alias)))
            return true;
        if (modKey === "hrms")
            return true;
        if (modKey === "crm")
            return planFeatures.some((f) => f.includes("crm"));
        if (modKey === "projects")
            return planFeatures.some((f) => f.includes("project"));
        if (modKey === "commerce")
            return planFeatures.some((f) => f.includes("pos") || f.includes("inventory") || f.includes("commerce"));
        if (modKey === "finance")
            return planFeatures.some((f) => f.includes("finance") || f.includes("accounting") || f.includes("ledger"));
        if (modKey === "support")
            return planFeatures.some((f) => f.includes("support") || f.includes("helpdesk"));
        return false;
    };
    return core_modules_1.CORE_MODULES.map((def) => {
        const gCfg = globalSettings[def.key];
        const row = rowByCoreKey.get(def.key);
        const rawOverride = String(row?.superAdminOverride || "inherit");
        const superAdminOverride = rawOverride === "force_enabled" || rawOverride === "force_disabled"
            ? rawOverride
            : "inherit";
        const rowSource = String(row?.source || "");
        const hasPurchasedAddon = def.aliases.some((alias) => activeAddonSlugs.has(alias));
        const isPurchased = rowSource === "purchased" ||
            hasPurchasedAddon ||
            (row?.isEnabled === true && rowSource === "purchased");
        const notExpired = !row?.expiresAt || new Date(row.expiresAt) > new Date();
        let entitled = false;
        let entitlementSource = "locked_unpurchased";
        if (!gCfg.globallyAvailable || superAdminOverride === "force_disabled") {
            entitled = false;
            entitlementSource = "disabled_by_superadmin";
        }
        else if (superAdminOverride === "force_enabled") {
            entitled = true;
            entitlementSource = "super_admin";
        }
        else if (isPurchased && notExpired) {
            entitled = true;
            entitlementSource = "purchased";
        }
        else if (isPlanFeatureMatch(def.key)) {
            entitled = true;
            entitlementSource = gCfg.defaultMode === "default_enabled" && !planCoreSet.has(def.key) ? "default" : "plan";
        }
        else if (gCfg.defaultMode === "default_enabled") {
            entitled = true;
            entitlementSource = "default";
        }
        const tenantToggleEnabled = row ? Boolean(row.isEnabled) : true;
        const effectiveEnabled = gCfg.globallyAvailable &&
            superAdminOverride !== "force_disabled" &&
            entitled &&
            (superAdminOverride === "force_enabled" ? tenantToggleEnabled : tenantToggleEnabled);
        const finalSource = !gCfg.globallyAvailable || superAdminOverride === "force_disabled"
            ? "disabled_by_superadmin"
            : !entitled
                ? "locked_unpurchased"
                : !tenantToggleEnabled
                    ? "disabled_by_tenant"
                    : entitlementSource;
        const canToggle = gCfg.globallyAvailable &&
            superAdminOverride !== "force_disabled" &&
            entitled;
        const canPurchase = gCfg.globallyAvailable &&
            superAdminOverride !== "force_disabled" &&
            !entitled;
        return {
            key: def.key,
            order: def.order,
            name: def.name,
            shortName: def.shortName,
            description: def.description,
            primaryRoute: def.primaryRoute,
            legacyRoutes: def.legacyRoutes,
            employeeRoute: def.employeeRoute,
            icon: def.icon,
            erpModuleKeys: def.erpModuleKeys,
            highlights: def.highlights,
            globallyAvailable: gCfg.globallyAvailable,
            defaultMode: gCfg.defaultMode,
            superAdminOverride,
            entitled,
            isEnabled: effectiveEnabled,
            effectiveEnabled,
            source: finalSource,
            canToggle,
            canPurchase,
            monthlyPrice: gCfg.monthlyPrice,
            annualPrice: gCfg.annualPrice,
            currency: gCfg.currency,
            purchasedAt: row?.purchasedAt ? new Date(row.purchasedAt).toISOString() : null,
            expiresAt: row?.expiresAt ? new Date(row.expiresAt).toISOString() : null,
        };
    });
}
/**
 * Checks whether an add-on's parent Core Module is currently enabled for a tenant.
 */
async function isAddonParentCoreModuleActive(tenantId, addonSlug) {
    const parent = (0, core_modules_1.getAddonParentCoreModule)(addonSlug);
    if (!parent) {
        return { active: true, parentCoreModule: null };
    }
    const modules = await resolveTenantCoreModules(tenantId);
    const found = modules.find((m) => m.key === parent);
    if (!found || !found.effectiveEnabled) {
        return {
            active: false,
            parentCoreModule: parent,
            reason: `Add-on '${addonSlug}' requires Core Module '${found?.name || parent}' to be enabled.`,
        };
    }
    return { active: true, parentCoreModule: parent };
}
/**
 * Expands active Core Modules into legacy + canonical enabledModules array keys
 * (e.g., "commerce" -> ["commerce", "pos", "inventory", "procurement"]).
 */
function expandEnabledModuleKeys(coreStates) {
    const out = new Set();
    for (const mod of coreStates) {
        if (!mod.effectiveEnabled)
            continue;
        out.add(mod.key);
        for (const erpKey of mod.erpModuleKeys) {
            out.add(erpKey);
        }
        if (mod.key === "projects")
            out.add("projects");
        if (mod.key === "commerce") {
            out.add("pos");
            out.add("ecommerce");
            out.add("inventory");
            out.add("procurement");
            out.add("sales");
        }
        if (mod.key === "finance")
            out.add("accounting");
        if (mod.key === "hrms") {
            out.add("hrms");
            out.add("hrm");
        }
    }
    // Keep analytics available by default alongside core analytics views
    out.add("analytics");
    return Array.from(out);
}
