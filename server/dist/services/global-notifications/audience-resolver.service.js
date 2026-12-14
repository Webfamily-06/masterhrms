"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AudienceResolverService = void 0;
const prisma_1 = require("../../prisma");
function normRole(r) {
    return String(r || "")
        .toLowerCase()
        .replace(/[-_\s]/g, "");
}
function isSuperAdminRoles(roles) {
    return roles.some((r) => {
        const n = normRole(r);
        return n === "superadmin" || n === "platformadmin" || n === "rootadmin";
    });
}
function isHrRoleSet(roles) {
    return roles.some((r) => [
        "hr",
        "hradmin",
        "hrmanager",
        "hrexecutive",
        "hradministrator",
        "peopleops",
        "payrolladmin",
        "admin",
        "tenantadmin",
        "workspaceadmin",
        "owner",
    ].includes(normRole(r)));
}
function isTenantAdminRoleSet(roles) {
    return roles.some((r) => ["admin", "tenantadmin", "workspaceadmin", "owner", "organizationadmin"].includes(normRole(r)));
}
function isEmployeeRoleSet(roles) {
    return (roles.length === 0 ||
        roles.some((r) => ["employee", "staff", "manager", "teamleader", "user", "member"].includes(normRole(r))));
}
/**
 * Server-authoritative audience resolver.
 * Never trusts arbitrary client user/tenant pairs — always validates relationships
 * against Prisma User, UserRole, UserRoleAssignment, Employee, Department, Branch, Tenant.
 */
class AudienceResolverService {
    /**
     * Resolves all eligible recipients for a given audience configuration.
     * When `enforcedTenantId` is provided (e.g., delegated Tenant Admin/HR scope),
     * recipients are strictly restricted to that tenant regardless of input payload.
     */
    static async resolveRecipients(audience, options) {
        const enforcedTenantId = options?.enforcedTenantId || null;
        // 1. Determine candidate tenant IDs
        let allowedTenantIds = null;
        if (enforcedTenantId) {
            allowedTenantIds = [enforcedTenantId];
        }
        else if (audience.mode === "tenant_plans" && audience.planIds && audience.planIds.length > 0) {
            const subs = await prisma_1.rawPrisma.tenantSubscription.findMany({
                where: {
                    planId: { in: audience.planIds },
                    status: { in: ["active", "trialing", "ACTIVE", "TRIALING"] },
                },
                select: { tenantId: true },
            });
            allowedTenantIds = Array.from(new Set(subs.map((s) => s.tenantId).filter(Boolean)));
            if (allowedTenantIds.length === 0)
                return [];
        }
        else if (audience.tenantIds && audience.tenantIds.length > 0) {
            const validTenants = await prisma_1.rawPrisma.tenant.findMany({
                where: { id: { in: audience.tenantIds } },
                select: { id: true },
            });
            allowedTenantIds = validTenants.map((t) => t.id);
            if (allowedTenantIds.length === 0)
                return [];
        }
        // Load tenant lookup map
        const tenants = await prisma_1.rawPrisma.tenant.findMany({
            where: allowedTenantIds ? { id: { in: allowedTenantIds } } : undefined,
            select: { id: true, name: true },
        });
        const tenantNameById = new Map(tenants.map((t) => [t.id, t.name]));
        const activeTenantIdSet = new Set(tenants.map((t) => t.id));
        if (activeTenantIdSet.size === 0)
            return [];
        // 2. If targeting mobile-only users, pre-fetch users with active native push tokens
        let mobileUserIdSet = null;
        if (audience.mode === "global_mobile_users") {
            const nativeRows = await prisma_1.rawPrisma.setting.findMany({
                where: { scope: "USER", group: "native_push" },
                select: { scopeId: true, valueJson: true },
            });
            mobileUserIdSet = new Set();
            for (const row of nativeRows) {
                const val = row.valueJson;
                if (row.scopeId && val && val.status === "active" && !val.revokedAt) {
                    mobileUserIdSet.add(row.scopeId);
                }
            }
            // Also include users with recent mobile device sessions
            const mobileSessions = await prisma_1.rawPrisma.deviceSession
                .findMany({
                where: { revoked: false },
                select: { userId: true, userAgent: true, deviceName: true },
                take: 5000,
            })
                .catch(() => []);
            for (const s of mobileSessions) {
                const ua = `${s.userAgent || ""} ${s.deviceName || ""}`.toLowerCase();
                if (ua.includes("mobile") || ua.includes("android") || ua.includes("ios") || ua.includes("expo")) {
                    mobileUserIdSet.add(s.userId);
                }
            }
            if (mobileUserIdSet.size === 0)
                return [];
        }
        // 3. Query UserRole records (authoritative user ↔ tenant bindings)
        const userRoleWhere = {
            tenantId: allowedTenantIds ? { in: allowedTenantIds } : { not: null },
        };
        if (audience.mode === "individual" && audience.userIds && audience.userIds.length > 0) {
            userRoleWhere.userId = { in: audience.userIds };
        }
        if (mobileUserIdSet) {
            userRoleWhere.userId = { in: Array.from(mobileUserIdSet) };
        }
        const userRoles = await prisma_1.rawPrisma.userRole.findMany({
            where: userRoleWhere,
            select: {
                userId: true,
                tenantId: true,
                role: true,
                user: {
                    select: {
                        id: true,
                        email: true,
                        profile: { select: { fullName: true } },
                    },
                },
            },
            take: 25000,
        });
        // Exclude users who hold super_admin role anywhere
        const superAdminRows = await prisma_1.rawPrisma.userRole.findMany({
            where: { role: "super_admin" },
            select: { userId: true },
        });
        const superAdminIds = new Set(superAdminRows.map((r) => r.userId));
        // Load WorkspaceRole assignments (actual RBAC roles!)
        const wsAssignments = await prisma_1.rawPrisma.userRoleAssignment.findMany({
            where: {
                tenantId: allowedTenantIds ? { in: allowedTenantIds } : undefined,
                ...(audience.mode === "individual" && audience.userIds?.length
                    ? { userId: { in: audience.userIds } }
                    : {}),
            },
            select: {
                userId: true,
                tenantId: true,
                roleId: true,
                role: { select: { id: true, name: true } },
            },
            take: 25000,
        });
        const wsRoleByKey = new Map();
        for (const a of wsAssignments) {
            wsRoleByKey.set(`${a.tenantId}:${a.userId}`, {
                roleId: a.roleId,
                roleName: a.role?.name || "",
            });
        }
        // Load Employee records for department/branch filtering and display names
        const empWhere = {
            tenantId: allowedTenantIds ? { in: allowedTenantIds } : undefined,
            userId: { not: null },
        };
        if (audience.mode === "department_based") {
            if (audience.departmentIds && audience.departmentIds.length > 0) {
                empWhere.departmentId = { in: audience.departmentIds };
            }
            if (audience.branchIds && audience.branchIds.length > 0) {
                empWhere.branchId = { in: audience.branchIds };
            }
        }
        const employees = await prisma_1.rawPrisma.employee.findMany({
            where: empWhere,
            select: {
                userId: true,
                tenantId: true,
                firstName: true,
                lastName: true,
                departmentId: true,
                branchId: true,
                status: true,
            },
            take: 25000,
        });
        const empByKey = new Map();
        for (const e of employees) {
            if (!e.userId)
                continue;
            empByKey.set(`${e.tenantId}:${e.userId}`, {
                fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim(),
                departmentId: e.departmentId || null,
                branchId: e.branchId || null,
                status: String(e.status || "active"),
            });
        }
        // Group roles per (tenantId, userId)
        const grouped = new Map();
        for (const ur of userRoles) {
            if (!ur.tenantId || !activeTenantIdSet.has(ur.tenantId))
                continue;
            if (superAdminIds.has(ur.userId))
                continue;
            const key = `${ur.tenantId}:${ur.userId}`;
            const ws = wsRoleByKey.get(key);
            const emp = empByKey.get(key);
            let entry = grouped.get(key);
            if (!entry) {
                const displayName = emp?.fullName ||
                    ur.user?.profile?.fullName ||
                    ur.user?.email?.split("@")[0] ||
                    "Member";
                entry = {
                    userId: ur.userId,
                    tenantId: ur.tenantId,
                    email: ur.user?.email || "",
                    fullName: displayName,
                    roles: new Set(),
                    workspaceRoleId: ws?.roleId,
                };
                grouped.set(key, entry);
            }
            entry.roles.add(String(ur.role));
            if (ws?.roleName)
                entry.roles.add(ws.roleName);
        }
        // Apply mode-specific filtering
        const normalizedTargetRoles = new Set((audience.roleNames || []).map(normRole));
        const targetWsRoleIds = new Set(audience.workspaceRoleIds || []);
        const targetDeptIds = new Set(audience.departmentIds || []);
        const targetBranchIds = new Set(audience.branchIds || []);
        const targetUserIds = new Set(audience.userIds || []);
        const results = [];
        for (const [key, item] of grouped.entries()) {
            const rolesArr = Array.from(item.roles);
            if (isSuperAdminRoles(rolesArr))
                continue;
            const emp = empByKey.get(key);
            let matches = false;
            switch (audience.mode) {
                case "global_all_tenants":
                case "global_all_users":
                case "global_mobile_users":
                case "tenant_selected":
                case "tenant_plans":
                    matches = true;
                    break;
                case "global_all_hr":
                case "tenant_hr":
                    matches = isHrRoleSet(rolesArr);
                    break;
                case "global_all_employees":
                case "tenant_employees":
                    matches = isEmployeeRoleSet(rolesArr);
                    break;
                case "tenant_admins":
                    matches = isTenantAdminRoleSet(rolesArr);
                    break;
                case "role_based":
                    if (targetWsRoleIds.size === 0 && normalizedTargetRoles.size === 0) {
                        matches = true;
                    }
                    else {
                        const matchesWs = Boolean(item.workspaceRoleId && targetWsRoleIds.has(item.workspaceRoleId));
                        const matchesName = rolesArr.some((r) => normalizedTargetRoles.has(normRole(r)));
                        matches = matchesWs || matchesName;
                    }
                    break;
                case "department_based":
                    if (!emp) {
                        matches = false;
                    }
                    else {
                        const deptOk = targetDeptIds.size === 0 || Boolean(emp.departmentId && targetDeptIds.has(emp.departmentId));
                        const branchOk = targetBranchIds.size === 0 || Boolean(emp.branchId && targetBranchIds.has(emp.branchId));
                        matches = deptOk && branchOk;
                    }
                    break;
                case "individual":
                    matches = targetUserIds.has(item.userId);
                    break;
                default:
                    matches = true;
            }
            if (!matches)
                continue;
            const primaryRole = rolesArr[0] || "employee";
            results.push({
                userId: item.userId,
                tenantId: item.tenantId,
                tenantName: tenantNameById.get(item.tenantId) || "Workspace",
                email: item.email,
                fullName: item.fullName,
                primaryRole,
                roles: rolesArr,
                departmentId: emp?.departmentId || null,
                branchId: emp?.branchId || null,
            });
        }
        return results;
    }
    /**
     * Produces a safe, aggregated recipient preview for the Create Notification wizard.
     */
    static async previewAudience(audience, options) {
        const recipients = await this.resolveRecipients(audience, options);
        const roleBreakdown = {};
        const tenantCounts = new Map();
        for (const r of recipients) {
            roleBreakdown[r.primaryRole] = (roleBreakdown[r.primaryRole] || 0) + 1;
            const existing = tenantCounts.get(r.tenantId);
            if (existing) {
                existing.count += 1;
            }
            else {
                tenantCounts.set(r.tenantId, {
                    tenantId: r.tenantId,
                    tenantName: r.tenantName,
                    count: 1,
                });
            }
        }
        const limit = Math.min(options?.sampleLimit || 15, 50);
        return {
            tenantCount: tenantCounts.size,
            userCount: recipients.length,
            roleBreakdown,
            tenantBreakdown: Array.from(tenantCounts.values())
                .sort((a, b) => b.count - a.count)
                .slice(0, 25),
            sampleRecipients: recipients.slice(0, limit).map((r) => ({
                userId: r.userId,
                tenantId: r.tenantId,
                tenantName: r.tenantName,
                fullName: r.fullName,
                email: r.email,
                primaryRole: r.primaryRole,
            })),
        };
    }
    /**
     * Returns metadata catalog for the Super Admin Audience Selector:
     * active tenants, plans, actual RBAC roles, departments, branches.
     */
    static async getTargetingCatalog(tenantId) {
        const [tenants, plans, workspaceRoles, departments, branches] = await Promise.all([
            prisma_1.rawPrisma.tenant.findMany({
                select: { id: true, name: true, slug: true, timezone: true },
                orderBy: { name: "asc" },
                take: 500,
            }),
            prisma_1.rawPrisma.subscriptionPlan.findMany({
                select: { id: true, name: true },
                orderBy: { name: "asc" },
                take: 100,
            }),
            prisma_1.rawPrisma.workspaceRole.findMany({
                where: tenantId ? { tenantId, isActive: true } : { isActive: true },
                select: { id: true, name: true, tenantId: true, isSystem: true },
                orderBy: { name: "asc" },
                take: 500,
            }),
            prisma_1.rawPrisma.department.findMany({
                where: tenantId ? { tenantId, status: "active" } : { status: "active" },
                select: { id: true, name: true, tenantId: true, branchId: true },
                orderBy: { name: "asc" },
                take: 500,
            }),
            prisma_1.rawPrisma.branch.findMany({
                where: tenantId ? { tenantId } : undefined,
                select: { id: true, name: true, tenantId: true },
                orderBy: { name: "asc" },
                take: 500,
            }),
        ]);
        // Extract distinct RBAC role names across AppRole & WorkspaceRole
        const systemRoles = ["admin", "hr", "manager", "employee"];
        const distinctRoleNames = Array.from(new Set([...systemRoles, ...workspaceRoles.map((r) => r.name)]));
        return {
            tenants,
            plans,
            roleNames: distinctRoleNames,
            workspaceRoles,
            departments,
            branches,
        };
    }
    /**
     * Search individual users across tenants (Super Admin) or within enforced tenant.
     */
    static async searchUsers(params) {
        const q = (params.query || "").trim();
        const limit = Math.min(Math.max(params.limit || 25, 1), 100);
        const where = {
            tenantId: params.tenantId ? params.tenantId : { not: null },
            role: { not: "super_admin" },
        };
        if (params.role && params.role !== "all") {
            where.role = params.role;
        }
        if (q) {
            where.user = {
                OR: [
                    { email: { contains: q, mode: "insensitive" } },
                    { profile: { fullName: { contains: q, mode: "insensitive" } } },
                    {
                        employees: {
                            some: {
                                OR: [
                                    { firstName: { contains: q, mode: "insensitive" } },
                                    { lastName: { contains: q, mode: "insensitive" } },
                                    { employeeCode: { contains: q, mode: "insensitive" } },
                                ],
                            },
                        },
                    },
                ],
            };
        }
        const rows = await prisma_1.rawPrisma.userRole.findMany({
            where,
            select: {
                userId: true,
                tenantId: true,
                role: true,
                tenant: { select: { id: true, name: true } },
                user: {
                    select: {
                        id: true,
                        email: true,
                        profile: { select: { fullName: true } },
                        employees: {
                            select: { firstName: true, lastName: true, employeeCode: true, tenantId: true },
                            take: 3,
                        },
                    },
                },
            },
            take: limit,
            orderBy: { createdAt: "desc" },
        });
        const dedup = new Map();
        for (const r of rows) {
            if (!r.tenantId || !r.user)
                continue;
            const key = `${r.tenantId}:${r.userId}`;
            if (dedup.has(key))
                continue;
            const emp = r.user.employees.find((e) => e.tenantId === r.tenantId);
            dedup.set(key, {
                userId: r.userId,
                tenantId: r.tenantId,
                tenantName: r.tenant?.name || "Workspace",
                email: r.user.email,
                fullName: (emp ? `${emp.firstName} ${emp.lastName}`.trim() : "") ||
                    r.user.profile?.fullName ||
                    r.user.email.split("@")[0],
                employeeCode: emp?.employeeCode || null,
                role: String(r.role),
            });
        }
        return Array.from(dedup.values());
    }
}
exports.AudienceResolverService = AudienceResolverService;
