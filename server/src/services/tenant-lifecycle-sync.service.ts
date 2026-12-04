import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { CORE_MODULES, resolveCoreModuleKey, type CoreModuleKey } from "../lib/core-modules";
import {
  ensureHrmPermissionsSeeded,
  HR_DEFAULT_PERMISSION_CODES,
} from "../lib/hrm-permissions-catalog";
import { invalidateAuthCache } from "../middleware/auth";
import { invalidateWorkspacePolicyCache } from "./workspace-policy.service";

const defaultDb = (rawPrisma || proxiedPrisma) as any;

export const DEFAULT_EMPLOYEE_PERMISSION_CODES: string[] = [
  "hrm.dashboard.view",
  "hrm.attendance.view",
  "hrm.attendance.create",
  "hrm.leave.view",
  "hrm.leave.create",
  "project.dashboard.view",
  "project.projects.view",
  "project.tasks.view",
  "project.tasks.create",
  "project.tasks.edit",
  "project.discussions.view",
  "project.discussions.create",
  "project.members.view",
  "project.files.view",
  "project.files.create",
  "support.tickets.view",
  "support.tickets.create",
  "support.kb.view",
];

/**
 * Resolves the authoritative default signup plan from Setting(key = "default_signup_plan_id"),
 * falling back to active trial or lowest-cost active subscription plan.
 */
export async function resolveDefaultSignupPlan(txDb?: any): Promise<{
  plan: any | null;
  configuredDefaultPlanId: string | null;
}> {
  const db = txDb || defaultDb;
  let configuredDefaultPlanId: string | null = null;
  try {
    const setting = await db.setting.findFirst({
      where: { scope: "PLATFORM", group: "billing", key: "default_signup_plan_id" },
      select: { valueJson: true },
    });
    const val: any = setting?.valueJson;
    if (val?.planId) {
      configuredDefaultPlanId = String(val.planId);
      const found = await db.subscriptionPlan.findUnique({ where: { id: configuredDefaultPlanId } });
      if (found && found.status === "active") {
        return { plan: found, configuredDefaultPlanId };
      }
    }
  } catch {}

  const fallback = await db.subscriptionPlan.findFirst({
    where: { status: "active" },
    orderBy: [{ isTrial: "desc" }, { sortOrder: "asc" }, { priceMonthly: "asc" }],
  });
  return { plan: fallback || null, configuredDefaultPlanId };
}

/**
 * Returns the configured default signup plan ID stored in PLATFORM billing settings.
 */
export async function getConfiguredDefaultSignupPlanId(txDb?: any): Promise<string | null> {
  const db = txDb || defaultDb;
  try {
    const setting = await db.setting.findFirst({
      where: { scope: "PLATFORM", group: "billing", key: "default_signup_plan_id" },
      select: { valueJson: true },
    });
    return (setting?.valueJson as any)?.planId ? String((setting!.valueJson as any).planId) : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes permission module/code prefix to its parent CoreModuleKey (if module-scoped).
 */
function inferPermissionCoreModule(code: string, moduleName: string): CoreModuleKey | null {
  const prefix = String(code || "").split(".")[0]?.toLowerCase() || "";
  const mod = String(moduleName || "").toLowerCase();
  if (prefix === "hrm" || mod === "hrm" || code.startsWith("analytics.")) return "hrms";
  if (prefix === "crm" || mod === "crm") return "crm";
  if (prefix === "project" || mod === "project" || mod === "projects") return "projects";
  if (["pos", "inventory", "procurement"].includes(prefix) || ["pos", "inventory", "procurement"].includes(mod)) {
    return "commerce";
  }
  if (prefix === "finance" || mod === "finance" || mod === "accounting") return "finance";
  if (prefix === "support" || mod === "support" || mod === "helpdesk") return "support";
  return null;
}

export interface SyncTenantLifecycleOptions {
  /** Override planId instead of resolving from TenantSubscription / default_signup_plan_id */
  planId?: string | null;
  /** Transaction client if invoked inside prisma.$transaction */
  tx?: any;
  /** Whether to seed / top-up default WorkspaceRole permissions for active Core Modules */
  syncRoles?: boolean;
  /** Force overwrite vs only populate empty/missing default role permissions */
  replacePlanModuleStates?: boolean;
}

/**
 * Synchronizes a tenant's Core Modules (`TenantModule`), Plan-included Add-ons (`TenantAddon`),
 * and WorkspaceRole default permissions whenever a tenant signs up, changes plan, or gets updated
 * by Super Admin.
 */
export async function syncTenantEntitlementsAndRoles(
  tenantId: string,
  options: SyncTenantLifecycleOptions = {}
): Promise<{
  planId: string | null;
  enabledCoreModules: CoreModuleKey[];
  syncedAddonSlugs: string[];
  rolesUpdated: string[];
}> {
  const db = options.tx || defaultDb;
  let plan: any = null;

  if (options.planId) {
    plan = await db.subscriptionPlan.findUnique({ where: { id: options.planId } });
  } else {
    const sub = await db.tenantSubscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    });
    plan = sub?.plan || null;
  }

  if (!plan && !options.planId) {
    const def = await resolveDefaultSignupPlan(db);
    plan = def.plan;
  }

  // 1. Resolve Core Modules from SubscriptionPlan.includedCoreModules (fallback: CORE_MODULES defaults)
  const rawIncludedCore = Array.isArray(plan?.includedCoreModules)
    ? (plan.includedCoreModules as any[]).map((k) => resolveCoreModuleKey(String(k))).filter(Boolean)
    : [];

  const planCoreSet = new Set<CoreModuleKey>(
    rawIncludedCore.length > 0
      ? (rawIncludedCore as CoreModuleKey[])
      : CORE_MODULES.map((m) => m.key)
  );
  // HRMS core platform is always enabled unless overridden by Super Admin
  planCoreSet.add("hrms");

  const existingModules = await db.tenantModule.findMany({
    where: { tenantId },
  });
  const modMap = new Map<string, any>(existingModules.map((m: any) => [m.moduleKey, m]));
  const finalEnabledModules = new Set<CoreModuleKey>();

  for (const modDef of CORE_MODULES) {
    const isIncludedInPlan = planCoreSet.has(modDef.key);
    const existing = modMap.get(modDef.key);

    if (existing) {
      if (existing.superAdminOverride === "force_disabled") continue;
      if (existing.superAdminOverride === "force_enabled" || existing.source === "purchased") {
        if (existing.isEnabled) finalEnabledModules.add(modDef.key);
        continue;
      }
      // Existing row is "plan" or "default"
      if (isIncludedInPlan) {
        if (!existing.isEnabled || existing.source !== "plan") {
          await db.tenantModule.update({
            where: { id: existing.id },
            data: { isEnabled: true, source: "plan" },
          });
        }
        finalEnabledModules.add(modDef.key);
      } else if (existing.source === "plan" || options.replacePlanModuleStates) {
        await db.tenantModule.update({
          where: { id: existing.id },
          data: { isEnabled: false, source: "plan" },
        });
      } else if (existing.isEnabled) {
        finalEnabledModules.add(modDef.key);
      }
    } else {
      await db.tenantModule.create({
        data: {
          tenantId,
          moduleKey: modDef.key,
          isEnabled: isIncludedInPlan,
          superAdminOverride: "inherit",
          source: "plan",
        },
      });
      if (isIncludedInPlan) finalEnabledModules.add(modDef.key);
    }
  }

  // 2. Sync Plan-Included Add-ons (TenantAddon) cleanly
  const includedAddonSlugs: string[] = Array.isArray(plan?.includedAddonIds)
    ? Array.from(new Set((plan.includedAddonIds as any[]).map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
    : [];

  for (const slug of includedAddonSlugs) {
    await db.tenantAddon.upsert({
      where: { tenantId_addonSlug: { tenantId, addonSlug: slug } },
      create: {
        tenantId,
        addonSlug: slug,
        status: "active",
        plan: "plan_included",
      },
      update: {
        status: "active",
        plan: "plan_included",
      },
    });
  }

  // Downgrade cleanup: disable old plan_included addons not in new plan
  if (plan) {
    const oldPlanAddons = await db.tenantAddon.findMany({
      where: { tenantId, plan: "plan_included" },
    });
    for (const old of oldPlanAddons) {
      if (!includedAddonSlugs.includes(String(old.addonSlug).toLowerCase())) {
        await db.tenantAddon.update({
          where: { id: old.id },
          data: { status: "disabled" },
        });
      }
    }
  }

  // 3. Seed Permissions & RolePermissions scoped to active Core Modules
  const rolesUpdated: string[] = [];
  if (options.syncRoles !== false) {
    if (!options.tx) {
      await ensureHrmPermissionsSeeded();
    }
    const allPerms = await db.permission.findMany({
      select: { id: true, code: true, module: true },
    });

    if (allPerms.length > 0) {
      const hrDefaultSet = new Set(HR_DEFAULT_PERMISSION_CODES);
      const empDefaultSet = new Set(DEFAULT_EMPLOYEE_PERMISSION_CODES);

      const adminRole = await db.workspaceRole.findFirst({
        where: { tenantId, name: "Workspace Admin" },
      });
      if (adminRole) {
        await db.rolePermission.createMany({
          data: allPerms.map((p: any) => ({ roleId: adminRole.id, permissionId: p.id })),
          skipDuplicates: true,
        });
        rolesUpdated.push("Workspace Admin");
      }

      const hrRole = await db.workspaceRole.findFirst({
        where: { tenantId, name: "HR Manager" },
      });
      if (hrRole) {
        const hrPerms = allPerms.filter((p: any) => {
          const core = inferPermissionCoreModule(p.code, p.module);
          if (core === "hrms") {
            return hrDefaultSet.has(p.code) || p.module === "hrm" || p.code.startsWith("analytics.");
          }
          return core ? finalEnabledModules.has(core) && p.code.endsWith(".view") : false;
        });
        if (hrPerms.length > 0) {
          await db.rolePermission.createMany({
            data: hrPerms.map((p: any) => ({ roleId: hrRole.id, permissionId: p.id })),
            skipDuplicates: true,
          });
          rolesUpdated.push("HR Manager");
        }
      }

      const empRole = await db.workspaceRole.findFirst({
        where: { tenantId, name: "Employee" },
        include: { _count: { select: { permissions: true } } },
      });
      if (empRole) {
        const empPerms = allPerms.filter((p: any) => {
          if (!empDefaultSet.has(p.code)) return false;
          const core = inferPermissionCoreModule(p.code, p.module);
          return core ? finalEnabledModules.has(core) : true;
        });
        if (empPerms.length > 0 && (empRole._count?.permissions === 0 || options.syncRoles)) {
          await db.rolePermission.createMany({
            data: empPerms.map((p: any) => ({ roleId: empRole.id, permissionId: p.id })),
            skipDuplicates: true,
          });
          rolesUpdated.push("Employee");
        }
      }
    }
  }

  if (!options.tx) {
    invalidateTenantCaches(tenantId);
  }

  return {
    planId: plan?.id || null,
    enabledCoreModules: Array.from(finalEnabledModules),
    syncedAddonSlugs: includedAddonSlugs,
    rolesUpdated,
  };
}

export function invalidateTenantCaches(tenantId: string) {
  try {
    invalidateAuthCache(undefined, tenantId);
  } catch {}
  try {
    invalidateWorkspacePolicyCache(tenantId);
  } catch {}
}
