import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { CORE_MODULES, resolveCoreModuleKey, type CoreModuleKey } from "../lib/core-modules";
import {
  ensureHrmPermissionsSeeded,
  HR_DEFAULT_PERMISSION_CODES,
} from "../lib/hrm-permissions-catalog";
import { invalidateAuthCache } from "../middleware/auth";
import { invalidateWorkspacePolicyCache } from "./workspace-policy.service";

const defaultDb = (rawPrisma || proxiedPrisma) as any;

export const DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES: string[] = [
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
  "project.notifications.view",
  "project.notifications.manage",
];

export const DEFAULT_HR_PROJECT_PERMISSION_CODES: string[] = [
  "project.dashboard.view",
  "project.projects.view",
  "project.projects.create",
  "project.projects.edit",
  "project.tasks.view",
  "project.tasks.create",
  "project.tasks.edit",
  "project.discussions.view",
  "project.discussions.create",
  "project.members.view",
  "project.members.manage",
  "project.files.view",
  "project.files.create",
  "project.notifications.view",
  "project.notifications.manage",
];

export const DEFAULT_EMPLOYEE_PERMISSION_CODES: string[] = [
  "hrm.dashboard.view",
  "hrm.attendance.view",
  "hrm.attendance.create",
  "hrm.leave.view",
  "hrm.leave.create",
  ...DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES,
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
      const hrProjectSet = new Set(DEFAULT_HR_PROJECT_PERMISSION_CODES);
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

      const hrRoles = await db.workspaceRole.findMany({
        where: {
          tenantId,
          OR: [
            { name: { equals: "HR Manager", mode: "insensitive" } },
            { name: { equals: "HR Admin", mode: "insensitive" } },
            { name: { equals: "HR", mode: "insensitive" } },
          ],
        },
      });
      if (hrRoles.length > 0) {
        const hrPerms = allPerms.filter((p: any) => {
          const core = inferPermissionCoreModule(p.code, p.module);
          if (core === "hrms") {
            return hrDefaultSet.has(p.code) || p.module === "hrm" || p.code.startsWith("analytics.");
          }
          if (core === "projects") {
            return finalEnabledModules.has("projects") && (hrProjectSet.has(p.code) || p.code.endsWith(".view"));
          }
          return core ? finalEnabledModules.has(core) && p.code.endsWith(".view") : false;
        });
        if (hrPerms.length > 0) {
          for (const hrRole of hrRoles) {
            await db.rolePermission.createMany({
              data: hrPerms.map((p: any) => ({ roleId: hrRole.id, permissionId: p.id })),
              skipDuplicates: true,
            });
            rolesUpdated.push(hrRole.name);
          }
        }
      }

      const empRole = await db.workspaceRole.findFirst({
        where: { tenantId, name: { equals: "Employee", mode: "insensitive" } },
        include: { _count: { select: { permissions: true } } },
      });
      if (empRole) {
        const empPerms = allPerms.filter((p: any) => {
          if (!empDefaultSet.has(p.code)) return false;
          const core = inferPermissionCoreModule(p.code, p.module);
          return core ? finalEnabledModules.has(core) : true;
        });
        if (empPerms.length > 0) {
          await db.rolePermission.createMany({
            data: empPerms.map((p: any) => ({ roleId: empRole.id, permissionId: p.id })),
            skipDuplicates: true,
          });
          rolesUpdated.push(empRole.name);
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

/**
 * Idempotently ensures existing seeded tenants grant the standard Project Workspace
 * permissions to `Employee` and `HR Manager` / `HR Admin` / `HR` roles via additive
 * `createMany({ skipDuplicates: true })` without removing any custom permissions.
 */
export async function ensureTenantProjectRolePermissions(tenantId?: string): Promise<{
  employeeRolesUpdated: number;
  hrRolesUpdated: number;
}> {
  await ensureHrmPermissionsSeeded();

  const allNeededCodes = Array.from(
    new Set([...DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES, ...DEFAULT_HR_PROJECT_PERMISSION_CODES])
  );
  const permRows = await defaultDb.permission.findMany({
    where: { code: { in: allNeededCodes } },
    select: { id: true, code: true },
  });
  const permIdByCode = new Map<string, string>(permRows.map((p: any) => [p.code, p.id]));

  const empPermIds = DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES
    .map((c) => permIdByCode.get(c))
    .filter((id): id is string => Boolean(id));
  const hrPermIds = DEFAULT_HR_PROJECT_PERMISSION_CODES
    .map((c) => permIdByCode.get(c))
    .filter((id): id is string => Boolean(id));

  const [empRoles, hrRoles] = await Promise.all([
    defaultDb.workspaceRole.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        name: { equals: "Employee", mode: "insensitive" },
      },
      select: { id: true, tenantId: true },
    }),
    defaultDb.workspaceRole.findMany({
      where: {
        ...(tenantId ? { tenantId } : {}),
        OR: [
          { name: { equals: "HR Manager", mode: "insensitive" } },
          { name: { equals: "HR Admin", mode: "insensitive" } },
          { name: { equals: "HR", mode: "insensitive" } },
        ],
      },
      select: { id: true, tenantId: true },
    }),
  ]);

  const touchedTenants = new Set<string>();

  if (empPermIds.length > 0) {
    for (const role of empRoles) {
      await defaultDb.rolePermission.createMany({
        data: empPermIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates: true,
      });
      if (role.tenantId) touchedTenants.add(role.tenantId);
    }
  }

  if (hrPermIds.length > 0) {
    for (const role of hrRoles) {
      await defaultDb.rolePermission.createMany({
        data: hrPermIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        skipDuplicates: true,
      });
      if (role.tenantId) touchedTenants.add(role.tenantId);
    }
  }

  for (const tid of touchedTenants) {
    invalidateTenantCaches(tid);
  }

  return {
    employeeRolesUpdated: empRoles.length,
    hrRolesUpdated: hrRoles.length,
  };
}
