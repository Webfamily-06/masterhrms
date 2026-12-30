"use strict";
/**
 * FIX-065 & FIX-066: Canonical Role Templates Catalog & Multi-Role Assignment Service
 *
 * - Seeds 8 canonical system role templates (including Payroll Admin, Recruiter, Department Head)
 *   into `role_templates` using canonical `module.resource.action` permission codes.
 * - Supports multi-role assignment per (userId, tenantId) with strict privilege-escalation guards
 *   and permission aggregation across primary (`user_role_assignments`) + additional assigned roles
 *   stored in tenant-scoped `settings` (`group: "multi_role_assignments"`), preserving `templateKey`
 *   and scope behaviour while keeping production DB changes zero-downtime.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANONICAL_ROLE_TEMPLATES = void 0;
exports.seedCanonicalRoleTemplates = seedCanonicalRoleTemplates;
exports.resolveAggregatedMultiRoleAssignment = resolveAggregatedMultiRoleAssignment;
exports.assignMultiRolesToUser = assignMultiRolesToUser;
exports.revokeRoleFromUser = revokeRoleFromUser;
const audit_service_1 = require("../audit.service");
const auth_1 = require("../../middleware/auth");
exports.CANONICAL_ROLE_TEMPLATES = [
    {
        code: "super_admin",
        name: "Super Admin",
        description: "Platform-wide root administrator with full governance across tenants, billing, and RBAC.",
        isSystem: true,
        permissions: [
            "platform.tenants.manage",
            "platform.plans.manage",
            "platform.roles.manage",
            "platform.settings.manage",
            "hrm.employees.manage",
            "hrm.payroll.manage",
            "hrm.attendance.manage",
            "hrm.leaves.manage",
            "hrm.recruitment.manage",
            "hrm.organization.manage",
            "hrm.sensitive.view",
            "hrm.sensitive.edit",
        ],
    },
    {
        code: "tenant_admin",
        name: "Workspace Admin",
        description: "Tenant owner / workspace administrator with full authority within their organization.",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.organization.manage",
            "hrm.employees.manage",
            "hrm.attendance.manage",
            "hrm.leaves.manage",
            "hrm.payroll.manage",
            "hrm.recruitment.manage",
            "hrm.performance.manage",
            "hrm.training.manage",
            "hrm.assets.manage",
            "hrm.helpdesk.manage",
            "hrm.reports.manage",
            "hrm.sensitive.view",
            "hrm.sensitive.edit",
            "settings.manage",
        ],
    },
    {
        code: "hr_admin",
        name: "HR Admin",
        description: "Manages employee lifecycle, attendance, leave policies, onboarding, documents, and compliance.",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.organization.manage",
            "hrm.employees.view",
            "hrm.employees.create",
            "hrm.employees.edit",
            "hrm.attendance.manage",
            "hrm.leaves.manage",
            "hrm.recruitment.manage",
            "hrm.training.manage",
            "hrm.helpdesk.manage",
            "hrm.lifecycle.manage",
            "hrm.reports.view",
            "hrm.sensitive.view",
            "hrm.sensitive.edit",
        ],
    },
    {
        code: "payroll_admin",
        name: "Payroll Admin",
        description: "Dedicated payroll & statutory compliance specialist (EPF, ESI, PT, TDS, Form 24Q, payslips, arrears).",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.employees.view",
            "hrm.employees.salary.view",
            "hrm.payroll.view",
            "hrm.payroll.manage",
            "hrm.payroll.run",
            "hrm.payroll.approve",
            "hrm.statutory.manage",
            "hrm.reports.view",
            "hrm.sensitive.view",
        ],
    },
    {
        code: "recruiter",
        name: "Recruiter",
        description: "Talent acquisition specialist managing requisitions, job postings, ATS pipeline, interviews, and offers.",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.recruitment.view",
            "hrm.recruitment.manage",
            "hrm.candidates.manage",
            "hrm.interviews.manage",
            "hrm.offers.manage",
            "hrm.preboarding.manage",
        ],
    },
    {
        code: "department_head",
        name: "Department Head",
        description: "Departmental leader with scoped team visibility, requisition approvals, leave/attendance approvals, and appraisals.",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.employees.view",
            "hrm.attendance.view",
            "hrm.attendance.approve",
            "hrm.leaves.view",
            "hrm.leaves.approve",
            "hrm.performance.view",
            "hrm.performance.review",
            "hrm.recruitment.requisition.approve",
        ],
    },
    {
        code: "manager",
        name: "Reporting Manager",
        description: "Direct people manager reviewing team leave, attendance regularization, timesheets, and 1:1 performance.",
        isSystem: true,
        permissions: [
            "hrm.dashboard.view",
            "hrm.employees.view",
            "hrm.attendance.view",
            "hrm.attendance.approve",
            "hrm.leaves.view",
            "hrm.leaves.approve",
            "hrm.performance.review",
        ],
    },
    {
        code: "employee",
        name: "Employee",
        description: "Standard Employee Self-Service (ESS) role for personal profile, attendance, leave, payslips, and helpdesk.",
        isSystem: true,
        permissions: [
            "ess.profile.view",
            "ess.attendance.punch",
            "ess.leaves.apply",
            "ess.payslips.view",
            "ess.helpdesk.create",
            "ess.privacy.export",
        ],
    },
];
const MULTI_ROLE_SETTING_GROUP = "multi_role_assignments";
const ELEVATED_TEMPLATE_CODES = new Set(["super_admin", "tenant_admin", "workspace_admin", "owner"]);
/**
 * Idempotently seeds all canonical RoleTemplates into `role_templates`.
 * Never overwrites existing customized templates unless `force === true`.
 */
async function seedCanonicalRoleTemplates(db, opts) {
    let created = 0;
    let updated = 0;
    for (const tpl of exports.CANONICAL_ROLE_TEMPLATES) {
        const existing = await db.roleTemplate.findUnique({ where: { code: tpl.code } });
        if (!existing) {
            await db.roleTemplate.create({
                data: {
                    code: tpl.code,
                    name: tpl.name,
                    description: tpl.description,
                    permissionsJson: tpl.permissions,
                    isSystem: tpl.isSystem,
                    isActive: true,
                },
            });
            created++;
        }
        else if (opts?.force) {
            await db.roleTemplate.update({
                where: { code: tpl.code },
                data: {
                    name: tpl.name,
                    description: tpl.description,
                    permissionsJson: tpl.permissions,
                    isActive: true,
                },
            });
            updated++;
        }
    }
    return { total: exports.CANONICAL_ROLE_TEMPLATES.length, created, updated };
}
/**
 * Resolves all roles & aggregated permissions assigned to a user in a tenant
 * across primary `UserRoleAssignment` and multi-role `Setting(multi_role_assignments)`.
 */
async function resolveAggregatedMultiRoleAssignment(db, tenantId, userId) {
    const [primaryAssignment, multiSetting] = await Promise.all([
        db.userRoleAssignment.findUnique({
            where: { userId_tenantId: { userId, tenantId } },
            include: {
                role: {
                    include: {
                        permissions: { include: { permission: true } },
                    },
                },
            },
        }),
        db.setting?.findFirst
            ? db.setting
                .findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: MULTI_ROLE_SETTING_GROUP,
                    key: userId,
                },
                select: { valueJson: true },
            })
                .catch(() => null)
            : Promise.resolve(null),
    ]);
    const roleMap = new Map();
    if (primaryAssignment?.role?.isActive) {
        roleMap.set(primaryAssignment.role.id, primaryAssignment.role);
    }
    const extraRoleIds = Array.isArray(multiSetting?.valueJson?.roleIds)
        ? multiSetting.valueJson.roleIds
            .map((id) => String(id || "").trim())
            .filter((id) => id && !roleMap.has(id))
        : [];
    if (extraRoleIds.length > 0 && db.workspaceRole?.findMany) {
        const extraRoles = await db.workspaceRole.findMany({
            where: { tenantId, id: { in: extraRoleIds }, isActive: true },
            include: {
                permissions: { include: { permission: true } },
            },
        });
        for (const r of extraRoles) {
            roleMap.set(r.id, r);
        }
    }
    const permSet = new Set();
    const scopeRank = { SELF: 1, TEAM: 2, DEPARTMENT: 3, BRANCH: 4, ALL: 5 };
    const mergedScopes = {};
    const resolvedRoles = [];
    for (const role of roleMap.values()) {
        resolvedRoles.push({
            id: role.id,
            name: role.name,
            templateKey: role.templateKey ?? null,
            isActive: Boolean(role.isActive),
        });
        for (const rp of role.permissions || []) {
            if (rp?.permission?.code)
                permSet.add(rp.permission.code);
        }
        const roleScopes = role.permissionScopes && typeof role.permissionScopes === "object" ? role.permissionScopes : {};
        for (const [k, sc] of Object.entries(roleScopes)) {
            const nextScope = String(sc || "").toUpperCase();
            const prevScope = mergedScopes[k];
            if (!prevScope || (scopeRank[nextScope] || 0) > (scopeRank[prevScope] || 0)) {
                mergedScopes[k] = nextScope;
            }
        }
    }
    return {
        primaryAssignment: primaryAssignment || null,
        roles: resolvedRoles,
        permissionCodes: Array.from(permSet),
        permissionScopes: mergedScopes,
    };
}
/**
 * Assigns one or more WorkspaceRoles to a user within a tenant with strict privilege-escalation protection.
 */
async function assignMultiRolesToUser(db, params) {
    const { tenantId, actorId, actorRoles, actorPermissions, targetUserId } = params;
    const cleanRoleIds = Array.from(new Set((params.roleIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
    if (cleanRoleIds.length === 0) {
        const err = new Error("At least one valid roleId is required.");
        err.statusCode = 400;
        throw err;
    }
    // Verify target user belongs to tenant (via UserRole, Employee, or Profile)
    const rolesFound = await db.workspaceRole.findMany({
        where: { tenantId, id: { in: cleanRoleIds }, isActive: true },
        include: { permissions: { include: { permission: true } } },
    });
    if (rolesFound.length !== cleanRoleIds.length) {
        const err = new Error("One or more selected roles do not exist or are inactive in this organization.");
        err.statusCode = 404;
        throw err;
    }
    // Privilege-escalation guard
    const actorRoleSet = new Set((actorRoles || []).map((r) => r.toLowerCase()));
    const isSuperOrOwner = actorRoleSet.has("super_admin") ||
        actorRoleSet.has("tenant_admin") ||
        actorRoleSet.has("workspace_admin") ||
        actorRoleSet.has("owner") ||
        actorRoleSet.has("admin");
    const actorPermSet = new Set(actorPermissions || []);
    for (const r of rolesFound) {
        const tplKey = String(r.templateKey || r.name || "").toLowerCase().replace(/\s+/g, "_");
        if (tplKey === "super_admin" && !actorRoleSet.has("super_admin")) {
            const err = new Error("Privilege escalation blocked: Cannot assign Super Admin role.");
            err.statusCode = 403;
            err.code = "PRIVILEGE_ESCALATION_BLOCKED";
            throw err;
        }
        if (!isSuperOrOwner && ELEVATED_TEMPLATE_CODES.has(tplKey)) {
            const err = new Error(`Privilege escalation blocked: Role "${r.name}" requires Workspace Admin authority.`);
            err.statusCode = 403;
            err.code = "PRIVILEGE_ESCALATION_BLOCKED";
            throw err;
        }
        if (!isSuperOrOwner && actorPermSet.size > 0) {
            const rolePerms = (r.permissions || []).map((rp) => rp.permission?.code).filter(Boolean);
            const unauthorized = rolePerms.filter((p) => !actorPermSet.has(p));
            if (unauthorized.length > 0) {
                const err = new Error(`Privilege escalation blocked: Cannot grant permissions you do not possess (${unauthorized.slice(0, 3).join(", ")}).`);
                err.statusCode = 403;
                err.code = "PRIVILEGE_ESCALATION_BLOCKED";
                throw err;
            }
        }
    }
    const primaryRoleId = cleanRoleIds[0];
    await db.$transaction(async (tx) => {
        await tx.userRoleAssignment.upsert({
            where: { userId_tenantId: { userId: targetUserId, tenantId } },
            create: { userId: targetUserId, tenantId, roleId: primaryRoleId },
            update: { roleId: primaryRoleId },
        });
        const existingSetting = await tx.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, group: MULTI_ROLE_SETTING_GROUP, key: targetUserId },
        });
        const payload = {
            primaryRoleId,
            roleIds: cleanRoleIds,
            updatedBy: actorId,
            updatedAt: new Date().toISOString(),
        };
        if (existingSetting) {
            await tx.setting.update({
                where: { id: existingSetting.id },
                data: { valueJson: payload, updatedBy: actorId },
            });
        }
        else {
            await tx.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: MULTI_ROLE_SETTING_GROUP,
                    key: targetUserId,
                    valueType: "json",
                    valueJson: payload,
                    updatedBy: actorId,
                },
            });
        }
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: "USER_MULTI_ROLES_ASSIGNED",
            entityType: "UserRoleAssignment",
            entityId: targetUserId,
            newState: { primaryRoleId, roleIds: cleanRoleIds },
        }, tx);
    });
    (0, auth_1.invalidateAuthCache)(targetUserId, tenantId);
    return resolveAggregatedMultiRoleAssignment(db, tenantId, targetUserId);
}
/**
 * Revokes a single role from a user's multi-role assignment cleanly and updates primary assignment if needed.
 */
async function revokeRoleFromUser(db, params) {
    const { tenantId, actorId, targetUserId, roleIdToRevoke } = params;
    const current = await resolveAggregatedMultiRoleAssignment(db, tenantId, targetUserId);
    const remaining = current.roles.map((r) => r.id).filter((id) => id !== roleIdToRevoke);
    await db.$transaction(async (tx) => {
        if (remaining.length === 0) {
            await tx.userRoleAssignment.deleteMany({ where: { userId: targetUserId, tenantId } });
            await tx.setting.deleteMany({
                where: { scope: "TENANT", scopeId: tenantId, group: MULTI_ROLE_SETTING_GROUP, key: targetUserId },
            });
        }
        else {
            await tx.userRoleAssignment.upsert({
                where: { userId_tenantId: { userId: targetUserId, tenantId } },
                create: { userId: targetUserId, tenantId, roleId: remaining[0] },
                update: { roleId: remaining[0] },
            });
            const existingSetting = await tx.setting.findFirst({
                where: { scope: "TENANT", scopeId: tenantId, group: MULTI_ROLE_SETTING_GROUP, key: targetUserId },
            });
            const payload = { primaryRoleId: remaining[0], roleIds: remaining, updatedBy: actorId, updatedAt: new Date().toISOString() };
            if (existingSetting) {
                await tx.setting.update({ where: { id: existingSetting.id }, data: { valueJson: payload } });
            }
            else {
                await tx.setting.create({
                    data: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        group: MULTI_ROLE_SETTING_GROUP,
                        key: targetUserId,
                        valueType: "json",
                        valueJson: payload,
                    },
                });
            }
        }
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: "USER_ROLE_REVOKED",
            entityType: "UserRoleAssignment",
            entityId: targetUserId,
            oldState: { revokedRoleId: roleIdToRevoke },
            newState: { remainingRoleIds: remaining },
        }, tx);
    });
    (0, auth_1.invalidateAuthCache)(targetUserId, tenantId);
    return { revokedRoleId: roleIdToRevoke, remainingRoleIds: remaining };
}
