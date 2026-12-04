import { rawPrisma } from "../prisma";
import {
  CORE_MODULES,
  CoreModuleKey,
  CoreModuleDefaultMode,
  SuperAdminModuleOverride,
  CoreModuleSource,
  resolveCoreModuleKey,
  getAddonParentCoreModule,
} from "../lib/core-modules";

export interface GlobalCoreModuleConfigEntry {
  key: CoreModuleKey;
  globallyAvailable: boolean;
  defaultMode: CoreModuleDefaultMode;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
}

export interface ResolvedCoreModuleState {
  key: CoreModuleKey;
  order: number;
  name: string;
  shortName: string;
  description: string;
  primaryRoute: string;
  legacyRoutes: string[];
  employeeRoute?: string;
  icon: string;
  erpModuleKeys: string[];
  highlights: string[];
  globallyAvailable: boolean;
  defaultMode: CoreModuleDefaultMode;
  superAdminOverride: SuperAdminModuleOverride;
  entitled: boolean;
  isEnabled: boolean;
  effectiveEnabled: boolean;
  source:
    | CoreModuleSource
    | "disabled_by_superadmin"
    | "disabled_by_tenant"
    | "locked_unpurchased";
  canToggle: boolean;
  canPurchase: boolean;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  purchasedAt?: string | null;
  expiresAt?: string | null;
}

const CMS_GLOBAL_CORE_MODULES_SLUG = "system-core-modules";
const GLOBAL_CACHE_TTL_MS = 30_000;

let globalConfigCache: {
  data: Record<CoreModuleKey, GlobalCoreModuleConfigEntry>;
  expiresAt: number;
} | null = null;

export function invalidateGlobalCoreModuleCache() {
  globalConfigCache = null;
}

function buildDefaultGlobalConfig(): Record<CoreModuleKey, GlobalCoreModuleConfigEntry> {
  const out = {} as Record<CoreModuleKey, GlobalCoreModuleConfigEntry>;
  for (const mod of CORE_MODULES) {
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

export async function getGlobalCoreModuleSettings(): Promise<
  Record<CoreModuleKey, GlobalCoreModuleConfigEntry>
> {
  if (globalConfigCache && globalConfigCache.expiresAt > Date.now()) {
    return globalConfigCache.data;
  }

  const defaults = buildDefaultGlobalConfig();
  try {
    const page = await rawPrisma.cmsPage.findUnique({
      where: { slug: CMS_GLOBAL_CORE_MODULES_SLUG },
    });
    const rawModules = (page?.content as any)?.modules;
    if (rawModules && typeof rawModules === "object") {
      for (const mod of CORE_MODULES) {
        const entry = rawModules[mod.key];
        if (entry && typeof entry === "object") {
          defaults[mod.key] = {
            key: mod.key,
            globallyAvailable:
              typeof entry.globallyAvailable === "boolean" ? entry.globallyAvailable : true,
            defaultMode:
              entry.defaultMode === "plan_or_purchase" ? "plan_or_purchase" : "default_enabled",
            monthlyPrice:
              entry.monthlyPrice !== undefined && !isNaN(Number(entry.monthlyPrice))
                ? Math.max(0, Number(entry.monthlyPrice))
                : mod.defaultMonthlyPrice,
            annualPrice:
              entry.annualPrice !== undefined && !isNaN(Number(entry.annualPrice))
                ? Math.max(0, Number(entry.annualPrice))
                : mod.defaultAnnualPrice,
            currency: typeof entry.currency === "string" && entry.currency.trim() ? entry.currency.trim() : "INR",
          };
        }
      }
    }
  } catch {
    // Use defaults if CmsPage row is missing or unreachable
  }

  globalConfigCache = {
    data: defaults,
    expiresAt: Date.now() + GLOBAL_CACHE_TTL_MS,
  };
  return defaults;
}

export async function saveGlobalCoreModuleSettings(
  updates: Partial<Record<CoreModuleKey, Partial<GlobalCoreModuleConfigEntry>>>,
  actorUserId?: string
): Promise<Record<CoreModuleKey, GlobalCoreModuleConfigEntry>> {
  const current = await getGlobalCoreModuleSettings();
  const next = { ...current };

  for (const mod of CORE_MODULES) {
    const patch = updates[mod.key];
    if (!patch) continue;
    next[mod.key] = {
      key: mod.key,
      globallyAvailable:
        typeof patch.globallyAvailable === "boolean"
          ? patch.globallyAvailable
          : current[mod.key].globallyAvailable,
      defaultMode:
        patch.defaultMode === "plan_or_purchase"
          ? "plan_or_purchase"
          : patch.defaultMode === "default_enabled"
          ? "default_enabled"
          : current[mod.key].defaultMode,
      monthlyPrice:
        patch.monthlyPrice !== undefined && !isNaN(Number(patch.monthlyPrice))
          ? Math.max(0, Number(patch.monthlyPrice))
          : current[mod.key].monthlyPrice,
      annualPrice:
        patch.annualPrice !== undefined && !isNaN(Number(patch.annualPrice))
          ? Math.max(0, Number(patch.annualPrice))
          : current[mod.key].annualPrice,
      currency:
        typeof patch.currency === "string" && patch.currency.trim()
          ? patch.currency.trim()
          : current[mod.key].currency,
    };
  }

  await rawPrisma.cmsPage.upsert({
    where: { slug: CMS_GLOBAL_CORE_MODULES_SLUG },
    create: {
      slug: CMS_GLOBAL_CORE_MODULES_SLUG,
      title: "Platform Core Modules Configuration",
      published: false,
      updatedBy: actorUserId,
      content: { modules: next, updatedAt: new Date().toISOString() } as any,
    },
    update: {
      updatedBy: actorUserId,
      content: { modules: next, updatedAt: new Date().toISOString() } as any,
    },
  });

  invalidateGlobalCoreModuleCache();
  return next;
}

/**
 * Computes authoritative resolution for all 6 Core Modules on a given tenant.
 */
export async function resolveTenantCoreModules(
  tenantId: string
): Promise<ResolvedCoreModuleState[]> {
  const [globalSettings, tenantMods, sub, tenantAddons] = await Promise.all([
    getGlobalCoreModuleSettings(),
    rawPrisma.tenantModule.findMany({ where: { tenantId } }),
    rawPrisma.tenantSubscription.findFirst({
      where: {
        tenantId,
        status: { in: ["active", "trialing", "trial"] },
      },
      orderBy: { createdAt: "desc" },
      include: { plan: true },
    }),
    rawPrisma.tenantAddon.findMany({
      where: {
        tenantId,
        status: { in: ["active", "trial"] },
      },
    }),
  ]);

  // Index TenantModule rows by canonical CoreModuleKey (preferring exact canonical match)
  const rowByCoreKey = new Map<CoreModuleKey, any>();
  for (const row of tenantMods) {
    const resolved = resolveCoreModuleKey(row.moduleKey);
    if (!resolved) continue;
    const existing = rowByCoreKey.get(resolved);
    if (!existing || row.moduleKey.toLowerCase() === resolved) {
      rowByCoreKey.set(resolved, row);
    }
  }

  const isSubActive = Boolean(sub && (!sub.expiresAt || new Date(sub.expiresAt) > new Date()));
  const plan = isSubActive ? sub?.plan : null;
  const planNameLower = (plan?.name || "").toLowerCase();
  const isAllModulesPlan =
    planNameLower.includes("sovereign") || planNameLower.includes("growth enterprise");

  const rawPlanCoreModules = Array.isArray((plan as any)?.includedCoreModules)
    ? ((plan as any).includedCoreModules as any[]).map((k) => resolveCoreModuleKey(String(k)))
    : [];
  const planCoreSet = new Set<CoreModuleKey>(
    rawPlanCoreModules.filter((k): k is CoreModuleKey => Boolean(k))
  );

  const planFeatures = Array.isArray(plan?.features)
    ? (plan!.features as any[]).map((f) => String(f).toLowerCase())
    : [];
  const planIncludedAddons = Array.isArray(plan?.includedAddonIds)
    ? (plan!.includedAddonIds as any[]).map((a) => String(a).toLowerCase())
    : [];

  const activeAddonSlugs = new Set(
    tenantAddons
      .filter((a) => !a.trialEndsAt || new Date(a.trialEndsAt) > new Date())
      .map((a) => a.addonSlug.toLowerCase())
  );

  const isPlanFeatureMatch = (modKey: CoreModuleKey): boolean => {
    if (isAllModulesPlan) return true;
    if (planCoreSet.has(modKey)) return true;
    const def = CORE_MODULES.find((m) => m.key === modKey)!;
    if (def.aliases.some((alias) => planIncludedAddons.includes(alias))) return true;
    if (modKey === "hrms") return true;
    if (modKey === "crm") return planFeatures.some((f) => f.includes("crm"));
    if (modKey === "projects") return planFeatures.some((f) => f.includes("project"));
    if (modKey === "commerce")
      return planFeatures.some((f) => f.includes("pos") || f.includes("inventory") || f.includes("commerce"));
    if (modKey === "finance")
      return planFeatures.some((f) => f.includes("finance") || f.includes("accounting") || f.includes("ledger"));
    if (modKey === "support") return planFeatures.some((f) => f.includes("support") || f.includes("helpdesk"));
    return false;
  };

  return CORE_MODULES.map((def) => {
    const gCfg = globalSettings[def.key];
    const row = rowByCoreKey.get(def.key);

    const rawOverride = String((row as any)?.superAdminOverride || "inherit");
    const superAdminOverride: SuperAdminModuleOverride =
      rawOverride === "force_enabled" || rawOverride === "force_disabled"
        ? rawOverride
        : "inherit";

    const rowSource = String((row as any)?.source || "");
    const hasPurchasedAddon = def.aliases.some((alias) => activeAddonSlugs.has(alias));
    const isPurchased =
      rowSource === "purchased" ||
      hasPurchasedAddon ||
      (row?.isEnabled === true && rowSource === "purchased");

    const notExpired = !(row as any)?.expiresAt || new Date((row as any).expiresAt) > new Date();

    let entitled = false;
    let entitlementSource: CoreModuleSource | "disabled_by_superadmin" | "disabled_by_tenant" | "locked_unpurchased" =
      "locked_unpurchased";

    if (!gCfg.globallyAvailable || superAdminOverride === "force_disabled") {
      entitled = false;
      entitlementSource = "disabled_by_superadmin";
    } else if (superAdminOverride === "force_enabled") {
      entitled = true;
      entitlementSource = "super_admin";
    } else if (isPurchased && notExpired) {
      entitled = true;
      entitlementSource = "purchased";
    } else if (isPlanFeatureMatch(def.key)) {
      entitled = true;
      entitlementSource = gCfg.defaultMode === "default_enabled" && !planCoreSet.has(def.key) ? "default" : "plan";
    } else if (gCfg.defaultMode === "default_enabled") {
      entitled = true;
      entitlementSource = "default";
    }

    const tenantToggleEnabled = row ? Boolean(row.isEnabled) : true;
    const effectiveEnabled =
      gCfg.globallyAvailable &&
      superAdminOverride !== "force_disabled" &&
      entitled &&
      (superAdminOverride === "force_enabled" ? tenantToggleEnabled : tenantToggleEnabled);

    const finalSource =
      !gCfg.globallyAvailable || superAdminOverride === "force_disabled"
        ? "disabled_by_superadmin"
        : !entitled
        ? "locked_unpurchased"
        : !tenantToggleEnabled
        ? "disabled_by_tenant"
        : entitlementSource;

    const canToggle =
      gCfg.globallyAvailable &&
      superAdminOverride !== "force_disabled" &&
      entitled;

    const canPurchase =
      gCfg.globallyAvailable &&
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
      purchasedAt: (row as any)?.purchasedAt ? new Date((row as any).purchasedAt).toISOString() : null,
      expiresAt: (row as any)?.expiresAt ? new Date((row as any).expiresAt).toISOString() : null,
    };
  });
}

/**
 * Checks whether an add-on's parent Core Module is currently enabled for a tenant.
 */
export async function isAddonParentCoreModuleActive(
  tenantId: string,
  addonSlug: string
): Promise<{ active: boolean; parentCoreModule: CoreModuleKey | null; reason?: string }> {
  const parent = getAddonParentCoreModule(addonSlug);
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
export function expandEnabledModuleKeys(coreStates: ResolvedCoreModuleState[]): string[] {
  const out = new Set<string>();
  for (const mod of coreStates) {
    if (!mod.effectiveEnabled) continue;
    out.add(mod.key);
    for (const erpKey of mod.erpModuleKeys) {
      out.add(erpKey);
    }
    if (mod.key === "projects") out.add("projects");
    if (mod.key === "commerce") {
      out.add("pos");
      out.add("ecommerce");
      out.add("inventory");
      out.add("procurement");
      out.add("sales");
    }
    if (mod.key === "finance") out.add("accounting");
    if (mod.key === "hrms") {
      out.add("hrms");
      out.add("hrm");
    }
  }
  // Keep analytics available by default alongside core analytics views
  out.add("analytics");
  return Array.from(out);
}
