"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_EMPLOYEE_PERMISSION_CODES = exports.DEFAULT_HR_PROJECT_PERMISSION_CODES = exports.DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES = void 0;
exports.resolveDefaultSignupPlan = resolveDefaultSignupPlan;
exports.getConfiguredDefaultSignupPlanId = getConfiguredDefaultSignupPlanId;
exports.syncTenantEntitlementsAndRoles = syncTenantEntitlementsAndRoles;
exports.invalidateTenantCaches = invalidateTenantCaches;
exports.ensureTenantProjectRolePermissions = ensureTenantProjectRolePermissions;
const prisma_1 = require("../prisma");
const core_modules_1 = require("../lib/core-modules");
const hrm_permissions_catalog_1 = require("../lib/hrm-permissions-catalog");
const auth_1 = require("../middleware/auth");
const workspace_policy_service_1 = require("./workspace-policy.service");
const defaultDb = (prisma_1.rawPrisma || prisma_1.prisma);
exports.DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES = [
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
exports.DEFAULT_HR_PROJECT_PERMISSION_CODES = [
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
exports.DEFAULT_EMPLOYEE_PERMISSION_CODES = [
    "hrm.dashboard.view",
    "hrm.attendance.view",
    "hrm.attendance.create",
    "hrm.leave.view",
    "hrm.leave.create",
    ...exports.DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES,
    "support.tickets.view",
    "support.tickets.create",
    "support.kb.view",
];
/**
 * Resolves the authoritative default signup plan from Setting(key = "default_signup_plan_id"),
 * falling back to active trial or lowest-cost active subscription plan.
 */
async function resolveDefaultSignupPlan(txDb) {
    const db = txDb || defaultDb;
    let configuredDefaultPlanId = null;
    try {
        const setting = await db.setting.findFirst({
            where: { scope: "PLATFORM", group: "billing", key: "default_signup_plan_id" },
            select: { valueJson: true },
        });
        const val = setting?.valueJson;
        if (val?.planId) {
            configuredDefaultPlanId = String(val.planId);
            const found = await db.subscriptionPlan.findUnique({ where: { id: configuredDefaultPlanId } });
            if (found && found.status === "active") {
                return { plan: found, configuredDefaultPlanId };
            }
        }
    }
    catch { }
    const fallback = await db.subscriptionPlan.findFirst({
        where: { status: "active" },
        orderBy: [{ isTrial: "desc" }, { sortOrder: "asc" }, { priceMonthly: "asc" }],
    });
    return { plan: fallback || null, configuredDefaultPlanId };
}
/**
 * Returns the configured default signup plan ID stored in PLATFORM billing settings.
 */
async function getConfiguredDefaultSignupPlanId(txDb) {
    const db = txDb || defaultDb;
    try {
        const setting = await db.setting.findFirst({
            where: { scope: "PLATFORM", group: "billing", key: "default_signup_plan_id" },
            select: { valueJson: true },
        });
        return setting?.valueJson?.planId ? String(setting.valueJson.planId) : null;
    }
    catch {
        return null;
    }
}
/**
 * Normalizes permission module/code prefix to its parent CoreModuleKey (if module-scoped).
 */
function inferPermissionCoreModule(code, moduleName) {
    const prefix = String(code || "").split(".")[0]?.toLowerCase() || "";
    const mod = String(moduleName || "").toLowerCase();
    if (prefix === "hrm" || mod === "hrm" || code.startsWith("analytics."))
        return "hrms";
    if (prefix === "crm" || mod === "crm")
        return "crm";
    if (prefix === "project" || mod === "project" || mod === "projects")
        return "projects";
    if (["pos", "inventory", "procurement"].includes(prefix) || ["pos", "inventory", "procurement"].includes(mod)) {
        return "commerce";
    }
    if (prefix === "finance" || mod === "finance" || mod === "accounting")
        return "finance";
    if (prefix === "support" || mod === "support" || mod === "helpdesk")
        return "support";
    return null;
}
/**
 * Synchronizes a tenant's Core Modules (`TenantModule`), Plan-included Add-ons (`TenantAddon`),
 * and WorkspaceRole default permissions whenever a tenant signs up, changes plan, or gets updated
 * by Super Admin.
 */
async function syncTenantEntitlementsAndRoles(tenantId, options = {}) {
    const db = options.tx || defaultDb;
    let plan = null;
    if (options.planId) {
        plan = await db.subscriptionPlan.findUnique({ where: { id: options.planId } });
    }
    else {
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
        ? plan.includedCoreModules.map((k) => (0, core_modules_1.resolveCoreModuleKey)(String(k))).filter(Boolean)
        : [];
    const planCoreSet = new Set(rawIncludedCore.length > 0
        ? rawIncludedCore
        : core_modules_1.CORE_MODULES.map((m) => m.key));
    // HRMS core platform is always enabled unless overridden by Super Admin
    planCoreSet.add("hrms");
    const existingModules = await db.tenantModule.findMany({
        where: { tenantId },
    });
    const modMap = new Map(existingModules.map((m) => [m.moduleKey, m]));
    const finalEnabledModules = new Set();
    for (const modDef of core_modules_1.CORE_MODULES) {
        const isIncludedInPlan = planCoreSet.has(modDef.key);
        const existing = modMap.get(modDef.key);
        if (existing) {
            if (existing.superAdminOverride === "force_disabled")
                continue;
            if (existing.superAdminOverride === "force_enabled" || existing.source === "purchased") {
                if (existing.isEnabled)
                    finalEnabledModules.add(modDef.key);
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
            }
            else if (existing.source === "plan" || options.replacePlanModuleStates) {
                await db.tenantModule.update({
                    where: { id: existing.id },
                    data: { isEnabled: false, source: "plan" },
                });
            }
            else if (existing.isEnabled) {
                finalEnabledModules.add(modDef.key);
            }
        }
        else {
            await db.tenantModule.create({
                data: {
                    tenantId,
                    moduleKey: modDef.key,
                    isEnabled: isIncludedInPlan,
                    superAdminOverride: "inherit",
                    source: "plan",
                },
            });
            if (isIncludedInPlan)
                finalEnabledModules.add(modDef.key);
        }
    }
    // 2. Sync Plan-Included Add-ons (TenantAddon) cleanly
    const includedAddonSlugs = Array.isArray(plan?.includedAddonIds)
        ? Array.from(new Set(plan.includedAddonIds.map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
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
    const rolesUpdated = [];
    if (options.syncRoles !== false) {
        if (!options.tx) {
            await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
        }
        const allPerms = await db.permission.findMany({
            select: { id: true, code: true, module: true },
        });
        if (allPerms.length > 0) {
            const hrDefaultSet = new Set(hrm_permissions_catalog_1.HR_DEFAULT_PERMISSION_CODES);
            const hrProjectSet = new Set(exports.DEFAULT_HR_PROJECT_PERMISSION_CODES);
            const empDefaultSet = new Set(exports.DEFAULT_EMPLOYEE_PERMISSION_CODES);
            const adminRole = await db.workspaceRole.findFirst({
                where: { tenantId, name: "Workspace Admin" },
            });
            if (adminRole) {
                await db.rolePermission.createMany({
                    data: allPerms.map((p) => ({ roleId: adminRole.id, permissionId: p.id })),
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
                const hrPerms = allPerms.filter((p) => {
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
                            data: hrPerms.map((p) => ({ roleId: hrRole.id, permissionId: p.id })),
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
                const empPerms = allPerms.filter((p) => {
                    if (!empDefaultSet.has(p.code))
                        return false;
                    const core = inferPermissionCoreModule(p.code, p.module);
                    return core ? finalEnabledModules.has(core) : true;
                });
                if (empPerms.length > 0) {
                    await db.rolePermission.createMany({
                        data: empPerms.map((p) => ({ roleId: empRole.id, permissionId: p.id })),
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
function invalidateTenantCaches(tenantId) {
    try {
        (0, auth_1.invalidateAuthCache)(undefined, tenantId);
    }
    catch { }
    try {
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)(tenantId);
    }
    catch { }
}
/**
 * Idempotently ensures existing seeded tenants grant the standard Project Workspace
 * permissions to `Employee` and `HR Manager` / `HR Admin` / `HR` roles via additive
 * `createMany({ skipDuplicates: true })` without removing any custom permissions.
 */
async function ensureTenantProjectRolePermissions(tenantId) {
    await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
    const allNeededCodes = Array.from(new Set([...exports.DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES, ...exports.DEFAULT_HR_PROJECT_PERMISSION_CODES]));
    const permRows = await defaultDb.permission.findMany({
        where: { code: { in: allNeededCodes } },
        select: { id: true, code: true },
    });
    const permIdByCode = new Map(permRows.map((p) => [p.code, p.id]));
    const empPermIds = exports.DEFAULT_EMPLOYEE_PROJECT_PERMISSION_CODES
        .map((c) => permIdByCode.get(c))
        .filter((id) => Boolean(id));
    const hrPermIds = exports.DEFAULT_HR_PROJECT_PERMISSION_CODES
        .map((c) => permIdByCode.get(c))
        .filter((id) => Boolean(id));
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
    const touchedTenants = new Set();
    if (empPermIds.length > 0) {
        for (const role of empRoles) {
            await defaultDb.rolePermission.createMany({
                data: empPermIds.map((permissionId) => ({ roleId: role.id, permissionId })),
                skipDuplicates: true,
            });
            if (role.tenantId)
                touchedTenants.add(role.tenantId);
        }
    }
    if (hrPermIds.length > 0) {
        for (const role of hrRoles) {
            await defaultDb.rolePermission.createMany({
                data: hrPermIds.map((permissionId) => ({ roleId: role.id, permissionId })),
                skipDuplicates: true,
            });
            if (role.tenantId)
                touchedTenants.add(role.tenantId);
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
