import { rawPrisma as prisma } from "../../prisma";
import { AudienceSelectionPayload } from "./types";

export interface ResolvedRecipient {
  userId: string;
  tenantId: string;
  tenantName: string;
  email: string;
  fullName: string;
  primaryRole: string;
  roles: string[];
  departmentId?: string | null;
  branchId?: string | null;
}

export interface AudiencePreviewResult {
  tenantCount: number;
  userCount: number;
  roleBreakdown: Record<string, number>;
  tenantBreakdown: Array<{ tenantId: string; tenantName: string; count: number }>;
  sampleRecipients: Array<{
    userId: string;
    tenantId: string;
    tenantName: string;
    fullName: string;
    email: string;
    primaryRole: string;
  }>;
}

function normRole(r: string): string {
  return String(r || "")
    .toLowerCase()
    .replace(/[-_\s]/g, "");
}

function isSuperAdminRoles(roles: string[]): boolean {
  return roles.some((r) => {
    const n = normRole(r);
    return n === "superadmin" || n === "platformadmin" || n === "rootadmin";
  });
}

function isHrRoleSet(roles: string[]): boolean {
  return roles.some((r) =>
    [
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
    ].includes(normRole(r))
  );
}

function isTenantAdminRoleSet(roles: string[]): boolean {
  return roles.some((r) =>
    ["admin", "tenantadmin", "workspaceadmin", "owner", "organizationadmin"].includes(normRole(r))
  );
}

function isEmployeeRoleSet(roles: string[]): boolean {
  return (
    roles.length === 0 ||
    roles.some((r) => ["employee", "staff", "manager", "teamleader", "user", "member"].includes(normRole(r)))
  );
}

/**
 * Server-authoritative audience resolver.
 * Never trusts arbitrary client user/tenant pairs — always validates relationships
 * against Prisma User, UserRole, UserRoleAssignment, Employee, Department, Branch, Tenant.
 */
export class AudienceResolverService {
  /**
   * Resolves all eligible recipients for a given audience configuration.
   * When `enforcedTenantId` is provided (e.g., delegated Tenant Admin/HR scope),
   * recipients are strictly restricted to that tenant regardless of input payload.
   */
  public static async resolveRecipients(
    audience: AudienceSelectionPayload,
    options?: { enforcedTenantId?: string | null }
  ): Promise<ResolvedRecipient[]> {
    const enforcedTenantId = options?.enforcedTenantId || null;

    // 1. Determine candidate tenant IDs
    let allowedTenantIds: string[] | null = null;
    if (enforcedTenantId) {
      allowedTenantIds = [enforcedTenantId];
    } else if (audience.mode === "tenant_plans" && audience.planIds && audience.planIds.length > 0) {
      const subs = await prisma.tenantSubscription.findMany({
        where: {
          planId: { in: audience.planIds },
          status: { in: ["active", "trialing", "ACTIVE", "TRIALING"] },
        },
        select: { tenantId: true },
      });
      allowedTenantIds = Array.from(new Set(subs.map((s) => s.tenantId).filter(Boolean)));
      if (allowedTenantIds.length === 0) return [];
    } else if (audience.tenantIds && audience.tenantIds.length > 0) {
      const validTenants = await prisma.tenant.findMany({
        where: { id: { in: audience.tenantIds } },
        select: { id: true },
      });
      allowedTenantIds = validTenants.map((t) => t.id);
      if (allowedTenantIds.length === 0) return [];
    }

    // Load tenant lookup map & exclude suspended/cancelled/inactive tenants (P1-NOTIF-003)
    const [tenants, allSubs] = await Promise.all([
      prisma.tenant.findMany({
        where: allowedTenantIds ? { id: { in: allowedTenantIds } } : undefined,
        select: { id: true, name: true },
      }),
      prisma.tenantSubscription
        ?.findMany?.({
          where: allowedTenantIds ? { tenantId: { in: allowedTenantIds } } : undefined,
          select: { tenantId: true, status: true },
        })
        .catch(() => []) ?? Promise.resolve([]),
    ]);

    const INACTIVE_SUB_STATUSES = new Set([
      "suspended",
      "cancelled",
      "canceled",
      "terminated",
      "inactive",
    ]);
    const subsByTenant = new Map<string, string[]>();
    for (const s of Array.isArray(allSubs) ? allSubs : []) {
      if (!s?.tenantId) continue;
      const list = subsByTenant.get(s.tenantId) || [];
      list.push(String(s.status || "").toLowerCase().trim());
      subsByTenant.set(s.tenantId, list);
    }

    const activeTenants = tenants.filter((t) => {
      const statuses = subsByTenant.get(t.id);
      if (!statuses || statuses.length === 0) return true;
      const hasAnyActive = statuses.some((st) => !INACTIVE_SUB_STATUSES.has(st));
      return hasAnyActive;
    });

    const tenantNameById = new Map(activeTenants.map((t) => [t.id, t.name]));
    const activeTenantIdSet = new Set(activeTenants.map((t) => t.id));
    if (activeTenantIdSet.size === 0) return [];

    // 2. If targeting mobile-only users, pre-fetch users with active native push tokens
    let mobileUserIdSet: Set<string> | null = null;
    if (audience.mode === "global_mobile_users") {
      const nativeRows = await prisma.setting.findMany({
        where: { scope: "USER", group: "native_push" },
        select: { scopeId: true, valueJson: true },
      });
      mobileUserIdSet = new Set<string>();
      for (const row of nativeRows) {
        const val = row.valueJson as any;
        if (row.scopeId && val && val.status === "active" && !val.revokedAt) {
          mobileUserIdSet.add(row.scopeId);
        }
      }
      // Also include users with recent mobile device sessions
      const mobileSessions = await prisma.deviceSession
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
      if (mobileUserIdSet.size === 0) return [];
    }

    // 3. Query UserRole records (authoritative user ↔ tenant bindings)
    const userRoleWhere: any = {
      tenantId: allowedTenantIds ? { in: allowedTenantIds } : { not: null },
    };
    if (audience.mode === "individual" && audience.userIds && audience.userIds.length > 0) {
      userRoleWhere.userId = { in: audience.userIds };
    }
    if (mobileUserIdSet) {
      userRoleWhere.userId = { in: Array.from(mobileUserIdSet) };
    }

    const userRoles = await prisma.userRole.findMany({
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
    const superAdminRows = await prisma.userRole.findMany({
      where: { role: "super_admin" },
      select: { userId: true },
    });
    const superAdminIds = new Set(superAdminRows.map((r) => r.userId));

    // Load WorkspaceRole assignments (actual RBAC roles!)
    const wsAssignments = await prisma.userRoleAssignment.findMany({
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

    // P1-NOTIF-003: Retain ALL assigned workspace roles per (tenantId, userId)
    const wsRoleByKey = new Map<string, { roleIds: Set<string>; roleNames: Set<string> }>();
    for (const a of wsAssignments) {
      const k = `${a.tenantId}:${a.userId}`;
      let entry = wsRoleByKey.get(k);
      if (!entry) {
        entry = { roleIds: new Set<string>(), roleNames: new Set<string>() };
        wsRoleByKey.set(k, entry);
      }
      if (a.roleId) entry.roleIds.add(a.roleId);
      if (a.role?.name) entry.roleNames.add(a.role.name);
    }

    // Load Employee records for department/branch filtering and display names
    const empWhere: any = {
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
    const employees = await prisma.employee.findMany({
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

    const empByKey = new Map<
      string,
      { fullName: string; departmentId: string | null; branchId: string | null; status: string }
    >();
    for (const e of employees) {
      if (!e.userId) continue;
      empByKey.set(`${e.tenantId}:${e.userId}`, {
        fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim(),
        departmentId: e.departmentId || null,
        branchId: e.branchId || null,
        status: String(e.status || "active"),
      });
    }

    const INACTIVE_EMPLOYEE_STATUSES = new Set([
      "terminated",
      "resigned",
      "exited",
      "inactive",
      "suspended",
      "separated",
      "offboarded",
    ]);

    // Group roles per (tenantId, userId)
    const grouped = new Map<
      string,
      {
        userId: string;
        tenantId: string;
        email: string;
        fullName: string;
        roles: Set<string>;
        workspaceRoleIds: Set<string>;
      }
    >();

    for (const ur of userRoles) {
      if (!ur.tenantId || !activeTenantIdSet.has(ur.tenantId)) continue;
      if (superAdminIds.has(ur.userId)) continue;
      const key = `${ur.tenantId}:${ur.userId}`;
      const ws = wsRoleByKey.get(key);
      const emp = empByKey.get(key);
      // P1-NOTIF-003: Exclude terminated / resigned / exited / inactive employees from campaign targeting
      if (emp && INACTIVE_EMPLOYEE_STATUSES.has(emp.status.toLowerCase().trim())) {
        continue;
      }
      let entry = grouped.get(key);
      if (!entry) {
        const displayName =
          emp?.fullName ||
          ur.user?.profile?.fullName ||
          ur.user?.email?.split("@")[0] ||
          "Member";
        entry = {
          userId: ur.userId,
          tenantId: ur.tenantId,
          email: ur.user?.email || "",
          fullName: displayName,
          roles: new Set<string>(),
          workspaceRoleIds: new Set<string>(ws ? Array.from(ws.roleIds) : []),
        };
        grouped.set(key, entry);
      }
      entry.roles.add(String(ur.role));
      if (ws) {
        for (const rId of ws.roleIds) entry.workspaceRoleIds.add(rId);
        for (const rName of ws.roleNames) entry.roles.add(rName);
      }
    }

    // Apply mode-specific filtering
    const normalizedTargetRoles = new Set((audience.roleNames || []).map(normRole));
    const targetWsRoleIds = new Set(audience.workspaceRoleIds || []);
    const targetDeptIds = new Set(audience.departmentIds || []);
    const targetBranchIds = new Set(audience.branchIds || []);
    const targetUserIds = new Set(audience.userIds || []);

    const results: ResolvedRecipient[] = [];
    for (const [key, item] of grouped.entries()) {
      const rolesArr = Array.from(item.roles);
      if (isSuperAdminRoles(rolesArr)) continue;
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
          } else {
            const matchesWs = Array.from(item.workspaceRoleIds).some((rid) =>
              targetWsRoleIds.has(rid)
            );
            const matchesName = rolesArr.some((r) => normalizedTargetRoles.has(normRole(r)));
            matches = matchesWs || matchesName;
          }
          break;
        case "department_based":
          if (!emp) {
            matches = false;
          } else {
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

      if (!matches) continue;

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
  public static async previewAudience(
    audience: AudienceSelectionPayload,
    options?: { enforcedTenantId?: string | null; sampleLimit?: number }
  ): Promise<AudiencePreviewResult> {
    const recipients = await this.resolveRecipients(audience, options);
    const roleBreakdown: Record<string, number> = {};
    const tenantCounts = new Map<string, { tenantId: string; tenantName: string; count: number }>();

    for (const r of recipients) {
      roleBreakdown[r.primaryRole] = (roleBreakdown[r.primaryRole] || 0) + 1;
      const existing = tenantCounts.get(r.tenantId);
      if (existing) {
        existing.count += 1;
      } else {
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
  public static async getTargetingCatalog(tenantId?: string) {
    const [tenants, plans, workspaceRoles, departments, branches] = await Promise.all([
      prisma.tenant.findMany({
        select: { id: true, name: true, slug: true, timezone: true },
        orderBy: { name: "asc" },
        take: 500,
      }),
      prisma.subscriptionPlan.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
        take: 100,
      }),
      prisma.workspaceRole.findMany({
        where: tenantId ? { tenantId, isActive: true } : { isActive: true },
        select: { id: true, name: true, tenantId: true, isSystem: true },
        orderBy: { name: "asc" },
        take: 500,
      }),
      prisma.department.findMany({
        where: tenantId ? { tenantId, status: "active" } : { status: "active" },
        select: { id: true, name: true, tenantId: true, branchId: true },
        orderBy: { name: "asc" },
        take: 500,
      }),
      prisma.branch.findMany({
        where: tenantId ? { tenantId } : undefined,
        select: { id: true, name: true, tenantId: true },
        orderBy: { name: "asc" },
        take: 500,
      }),
    ]);

    // Extract distinct RBAC role names across AppRole & WorkspaceRole
    const systemRoles = ["admin", "hr", "manager", "employee"];
    const distinctRoleNames = Array.from(
      new Set([...systemRoles, ...workspaceRoles.map((r) => r.name)])
    );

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
  public static async searchUsers(params: {
    query?: string;
    tenantId?: string;
    role?: string;
    limit?: number;
  }) {
    const q = (params.query || "").trim();
    const limit = Math.min(Math.max(params.limit || 25, 1), 100);

    const where: any = {
      tenantId: params.tenantId ? params.tenantId : { not: null },
      role: { not: "super_admin" },
    };

    if (params.role && params.role !== "all") {
      where.role = params.role as any;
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

    const rows = await prisma.userRole.findMany({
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

    const dedup = new Map<string, any>();
    for (const r of rows) {
      if (!r.tenantId || !r.user) continue;
      const key = `${r.tenantId}:${r.userId}`;
      if (dedup.has(key)) continue;
      const emp = r.user.employees.find((e) => e.tenantId === r.tenantId);
      dedup.set(key, {
        userId: r.userId,
        tenantId: r.tenantId,
        tenantName: r.tenant?.name || "Workspace",
        email: r.user.email,
        fullName:
          (emp ? `${emp.firstName} ${emp.lastName}`.trim() : "") ||
          r.user.profile?.fullName ||
          r.user.email.split("@")[0],
        employeeCode: emp?.employeeCode || null,
        role: String(r.role),
      });
    }

    return Array.from(dedup.values());
  }
}
