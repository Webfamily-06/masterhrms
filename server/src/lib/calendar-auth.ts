import crypto from "crypto";
import { NextFunction, Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma, rawPrisma } from "../prisma";
import {
  isEffectivePermissionGranted,
  matchesPermissionCode,
} from "./permission-matcher";
import {
  resolveUserSecurityContext,
  UserSecurityContext,
} from "./data-scope";

const db = (rawPrisma || prisma) as any;

const TENANT_ADMIN_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
]);

const HR_ADMIN_ROLES = new Set(["hr_admin", "hr_manager", "hr"]);

export interface CalendarActorContext {
  userId: string;
  tenantId: string;
  roles: string[];
  workspaceRole: string;
  roleName: string;
  isSuperAdmin: boolean;
  isTenantAdmin: boolean;
  isHrAdmin: boolean;
  isAdminOrHrAdmin: boolean;
  effectiveGranted: string[];
  effectiveDenied: string[];
  hasPermission: (permissionCode: string) => boolean;
  hasAnyPermission: (permissionCodes: readonly string[]) => boolean;
  isExplicitlyDenied: (permissionCode: string) => boolean;
}

/**
 * Resolves the caller's authoritative role assignments, custom tenant role permissions,
 * and active UserPermissionOverrides (with explicit DENY taking precedence over ALLOW and roles).
 */
export async function resolveCalendarActor(req: AuthRequest): Promise<CalendarActorContext> {
  const user = req.user;
  if (!user || !user.tenantId) {
    throw new Error("Unauthorized: active tenant context required");
  }

  const userId = String(user.userId || (user as any).id || "").trim();
  const tenantId = String(user.tenantId).trim();

  const roles = Array.from(
    new Set(
      [
        ...(Array.isArray(user.roles) ? user.roles : []),
        (user as any).role || "",
      ]
        .map((r) => String(r || "").toLowerCase().trim())
        .filter(Boolean)
    )
  );

  const workspaceRole = String((user as any).workspaceRole || "").toLowerCase().trim();
  const baseGranted = new Set<string>(
    (Array.isArray(user.permissions) ? user.permissions : [])
      .map((p) => String(p || "").toLowerCase().trim())
      .filter(Boolean)
  );
  const baseDenied = new Set<string>(
    (Array.isArray(user.deniedPermissions) ? user.deniedPermissions : [])
      .map((p) => String(p || "").toLowerCase().trim())
      .filter(Boolean)
  );

  let roleName = "";

  try {
    const [assignment, overrides] = await Promise.all([
      db.userRoleAssignment?.findUnique
        ? db.userRoleAssignment.findUnique({
            where: {
              userId_tenantId: { userId, tenantId },
            },
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          })
        : Promise.resolve(null),
      db.userPermissionOverride?.findMany
        ? db.userPermissionOverride.findMany({
            where: {
              userId,
              tenantId,
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
            include: { permission: true },
          })
        : Promise.resolve([]),
    ]);

    if (
      assignment &&
      assignment.role &&
      assignment.role.isActive &&
      assignment.tenantId === tenantId &&
      (!assignment.role.tenantId || assignment.role.tenantId === tenantId)
    ) {
      roleName = String(assignment.role.name || "").trim();
      const rolePerms = Array.isArray(assignment.role.permissions)
        ? assignment.role.permissions
        : [];
      for (const rp of rolePerms) {
        const code = String(rp?.permission?.code || "").toLowerCase().trim();
        if (code) baseGranted.add(code);
      }
    }

    if (Array.isArray(overrides)) {
      for (const ov of overrides) {
        const code = String(ov?.permission?.code || ov?.permissionCode || "")
          .toLowerCase()
          .trim();
        if (!code) continue;
        const effect = String(ov?.effect || "").toUpperCase().trim();
        if (effect === "DENY") {
          baseDenied.add(code);
        } else if (effect === "ALLOW") {
          baseGranted.add(code);
        }
      }
    }
  } catch {
    // When running in isolated/mocked unit environments without full RBAC tables,
    // gracefully honor the verified JWT/user context arrays resolved by requireAuth.
  }

  const effectiveGranted = Array.from(baseGranted);
  const effectiveDenied = Array.from(baseDenied);

  const normalizedRoleName = roleName.toLowerCase();
  const isSuperAdmin = roles.includes("super_admin");
  const isTenantAdmin =
    isSuperAdmin ||
    roles.some((r) => TENANT_ADMIN_ROLES.has(r)) ||
    workspaceRole === "workspace admin" ||
    workspaceRole === "tenant admin" ||
    normalizedRoleName === "workspace admin" ||
    normalizedRoleName === "tenant admin";

  const isHrAdmin =
    roles.some((r) => HR_ADMIN_ROLES.has(r)) ||
    workspaceRole === "hr admin" ||
    workspaceRole === "hr manager" ||
    normalizedRoleName === "hr admin" ||
    normalizedRoleName === "hr manager";

  const isExplicitlyDenied = (permissionCode: string) =>
    effectiveDenied.length > 0 && matchesPermissionCode(permissionCode, effectiveDenied);

  const hasPermission = (permissionCode: string) => {
    if (isExplicitlyDenied(permissionCode)) {
      return false;
    }
    if (isTenantAdmin) {
      return true;
    }
    return isEffectivePermissionGranted(permissionCode, effectiveGranted, effectiveDenied);
  };

  const hasAnyPermission = (permissionCodes: readonly string[]) => {
    if (permissionCodes.some((c) => isExplicitlyDenied(c))) {
      // Explicit DENY on all matching capability families blocks unless another un-denied permission grants it
      const unDenied = permissionCodes.filter((c) => !isExplicitlyDenied(c));
      if (unDenied.length === 0) return false;
      if (isTenantAdmin) return true;
      return unDenied.some((c) => isEffectivePermissionGranted(c, effectiveGranted, effectiveDenied));
    }
    if (isTenantAdmin) return true;
    return permissionCodes.some((c) =>
      isEffectivePermissionGranted(c, effectiveGranted, effectiveDenied)
    );
  };

  return {
    userId,
    tenantId,
    roles,
    workspaceRole,
    roleName,
    isSuperAdmin,
    isTenantAdmin,
    isHrAdmin,
    isAdminOrHrAdmin: isTenantAdmin || isHrAdmin,
    effectiveGranted,
    effectiveDenied,
    hasPermission,
    hasAnyPermission,
    isExplicitlyDenied,
  };
}

/**
 * Checks if caller can view a specific CalendarEvent under strict privacy and team data-scope rules:
 * - Own events: always visible
 * - Explicit share recipient: visible
 * - visibility === "private": strictly owner & explicit share recipients ONLY (never leaked to admins/HR)
 * - visibility === "organization" or org-wide non-private categories: visible across tenant
 * - visibility === "team": visible to Tenant/HR Admins, view_calendar permission holders,
 *   same-department colleagues, and manager/subordinate chains.
 */
export function canUserAccessCalendarEvent(params: {
  event: {
    userId: string;
    visibility?: string | null;
    category?: string | null;
    shares?: Array<{ recipientId: string; permission?: string | null }>;
  };
  metaShares?: Array<{ recipientId: string; permission?: string | null }>;
  actor: CalendarActorContext;
  teamMemberUserIds?: Set<string>;
}): boolean {
  const { event, metaShares = [], actor, teamMemberUserIds } = params;
  const userId = actor.userId;

  if (event.userId === userId) {
    return true;
  }

  const hasShare =
    Boolean(event.shares?.some((s) => s.recipientId === userId)) ||
    metaShares.some((s) => s.recipientId === userId);
  if (hasShare) {
    return true;
  }

  const visibility = String(event.visibility || "team").toLowerCase().trim();
  if (visibility === "private") {
    // Strictly private to owner and explicit recipients only (never leaked via admin/HR role)
    return false;
  }

  if (visibility === "organization") {
    return true;
  }

  const orgCategory = ["organization", "company", "all-hands", "holiday"].includes(
    String(event.category || "").toLowerCase().trim()
  );
  if (orgCategory) {
    return true;
  }

  // Team visibility: Admin/HR Admin or users with broad calendar view permission or matching team/dept scope
  if (
    actor.isAdminOrHrAdmin ||
    actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.view_calendar", "hrm.events.manage"])
  ) {
    return true;
  }

  if (teamMemberUserIds && teamMemberUserIds.has(event.userId)) {
    return true;
  }

  return false;
}

/**
 * Builds the set of userIds belonging to the caller's team/department/management hierarchy within the tenant.
 */
export async function resolveTeamMemberUserIds(
  tenantId: string,
  userId: string,
  roles: string[],
  customDb?: any
): Promise<{ securityCtx: UserSecurityContext; teamUserIds: Set<string> }> {
  const client = customDb || db;
  const securityCtx = await resolveUserSecurityContext(userId, tenantId, roles, client);
  const teamUserIds = new Set<string>([userId]);

  try {
    const teamEmployeeIds = new Set<string>([
      ...(securityCtx.employeeId ? [securityCtx.employeeId] : []),
      ...(securityCtx.managerId ? [securityCtx.managerId] : []),
      ...securityCtx.directReportEmployeeIds,
      ...securityCtx.allSubordinateEmployeeIds,
    ]);

    const orFilters: any[] = [];
    if (teamEmployeeIds.size > 0) {
      orFilters.push({ id: { in: Array.from(teamEmployeeIds) } });
    }
    if (securityCtx.departmentId) {
      orFilters.push({ departmentId: securityCtx.departmentId });
    }

    if (orFilters.length > 0 && client.employee?.findMany) {
      const peers = await client.employee.findMany({
        where: {
          tenantId,
          status: { notIn: ["terminated", "inactive"] },
          OR: orFilters,
        },
        select: { userId: true },
      });
      for (const peer of peers) {
        if (peer?.userId) teamUserIds.add(String(peer.userId));
      }
    }
  } catch {
    // Non-fatal fallback: caller still retains self access
  }

  return { securityCtx, teamUserIds };
}

/**
 * Checks whether caller can mutate (edit/cancel/delete/share) a specific CalendarEvent.
 */
export function canUserMutateCalendarEvent(params: {
  actor: CalendarActorContext;
  event: { userId: string; visibility?: string | null; shares?: Array<{ recipientId: string; permission?: string | null }> };
  metaShares?: Array<{ recipientId: string; permission?: string | null }>;
  action: "edit" | "delete" | "cancel" | "share" | "audit";
}): { allowed: boolean; reason?: string; code?: string } {
  const { actor, event, metaShares = [], action } = params;
  const isOwner = event.userId === actor.userId;

  const permActionMap: Record<typeof action, string[]> = {
    edit: ["hrm.events.edit", "hrm.events.manage", "hrm.events.manage_all"],
    delete: ["hrm.events.delete", "hrm.events.manage", "hrm.events.manage_all"],
    cancel: ["hrm.events.manage_status", "hrm.events.edit", "hrm.events.manage", "hrm.events.manage_all"],
    share: ["hrm.events.manage", "hrm.events.manage_all", "hrm.events.edit"],
    audit: ["hrm.events.view", "hrm.events.manage", "hrm.events.manage_all"],
  };

  const actionCodes = permActionMap[action];
  const deniedCode = actionCodes.find((code) => actor.isExplicitlyDenied(code));
  if (deniedCode) {
    return {
      allowed: false,
      code: "RBAC_EXPLICIT_DENY",
      reason: `Permission (${deniedCode}) is explicitly denied for your account.`,
    };
  }

  const relationalShare = event.shares?.find((s) => s.recipientId === actor.userId);
  const metaShare = metaShares.find((s) => s.recipientId === actor.userId);
  const sharePerm = relationalShare?.permission || metaShare?.permission;

  // Private events can only be mutated by owner (or explicitly shared 'edit' recipient for edit/audit),
  // never by admins blindly accessing someone else's private event.
  const isPrivate = String(event.visibility || "").toLowerCase().trim() === "private";
  if (isPrivate && !isOwner && sharePerm !== "edit") {
    return {
      allowed: false,
      code: "PRIVATE_EVENT_FORBIDDEN",
      reason: "Access Denied: Private calendar events can only be modified by the owner or edit-permitted invitees.",
    };
  }

  if (isOwner) {
    return { allowed: true };
  }

  // Tenant Admin & HR Admin parity across edit, cancel, delete, share, audit (non-private events)
  if (actor.isAdminOrHrAdmin) {
    return { allowed: true };
  }

  // Shared user with 'edit' permission can edit or inspect audit logs, NOT delete/cancel/manage shares
  if (sharePerm === "edit" && (action === "edit" || action === "audit")) {
    return { allowed: true };
  }

  // Custom tenant roles granted explicit manage_all or specific non-own permission
  if (
    actor.hasAnyPermission(["hrm.events.manage_all", "hrm.events.manage"]) ||
    (action === "delete" && actor.hasPermission("hrm.events.delete")) ||
    (action === "cancel" && actor.hasPermission("hrm.events.manage_status"))
  ) {
    return { allowed: true };
  }

  if (sharePerm === "view" && action === "edit") {
    return {
      allowed: false,
      code: "VIEW_ONLY_SHARE",
      reason: "Access Denied: You have view-only access to this shared event.",
    };
  }

  return {
    allowed: false,
    code: "CALENDAR_MUTATION_FORBIDDEN",
    reason: "Access Denied: You do not have permission to perform this calendar action.",
  };
}

/**
 * Constant-time secret equality using SHA-256 digests so secret length never leaks via timing.
 */
export function timingSafeSecretEqual(expected: string, provided: string): boolean {
  if (!expected || !provided) return false;
  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  const providedDigest = crypto.createHash("sha256").update(provided, "utf8").digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

/**
 * Evaluates internal cron credentials without trusting browser cookies or arbitrary client headers.
 * Checks `x-internal-cron-secret`, `x-cron-secret`, or `Authorization: Bearer <secret>` (matching server secret only).
 */
export function evaluateInternalCronAuth(req: AuthRequest): {
  isCronAttempt: boolean;
  authenticated: boolean;
  reason?: string;
} {
  const expectedSecrets = [
    process.env.INTERNAL_CRON_SECRET,
    process.env.CRON_SECRET,
  ]
    .map((s) => String(s || "").trim())
    .filter(Boolean);

  const explicitHeader = String(
    req.headers["x-internal-cron-secret"] || req.headers["x-cron-secret"] || ""
  ).trim();

  if (explicitHeader) {
    if (expectedSecrets.length === 0) {
      return {
        isCronAttempt: true,
        authenticated: false,
        reason: "Internal cron secret is not configured on the server.",
      };
    }
    const matched = expectedSecrets.some((sec) => timingSafeSecretEqual(sec, explicitHeader));
    return {
      isCronAttempt: true,
      authenticated: matched,
      reason: matched ? undefined : "Invalid internal cron secret.",
    };
  }

  // Support Vercel Cron standard `Authorization: Bearer <CRON_SECRET>` without intercepting normal JWTs
  const authHeader = String(req.headers["authorization"] || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ") && expectedSecrets.length > 0) {
    const token = authHeader.slice(7).trim();
    if (token && expectedSecrets.some((sec) => timingSafeSecretEqual(sec, token))) {
      return { isCronAttempt: true, authenticated: true };
    }
  }

  return { isCronAttempt: false, authenticated: false };
}

/**
 * Middleware guarding tenant-wide administrative Calendar endpoints (categories, bookings, conferencing secrets, reminders).
 */
export function requireCalendarAdmin(options: {
  permissions: string[];
  allowHrAdmin?: boolean;
  allowInternalCron?: boolean;
  deniedMessage?: string;
}) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (options.allowInternalCron) {
        const cronEval = evaluateInternalCronAuth(req);
        if (cronEval.authenticated) {
          (req as any).isInternalCron = true;
          return next();
        }
        if (cronEval.isCronAttempt) {
          return res.status(401).json({
            error: cronEval.reason || "Unauthorized internal cron request.",
            code: "INVALID_CRON_SECRET",
          });
        }
      }

      if (!req.user || !req.user.tenantId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const actor = await resolveCalendarActor(req);

      const deniedAdminPerm = options.permissions.find((perm) => actor.isExplicitlyDenied(perm));
      if (deniedAdminPerm) {
        return res.status(403).json({
          error: `Forbidden: Permission (${deniedAdminPerm}) is explicitly denied.`,
          code: "RBAC_EXPLICIT_DENY",
        });
      }

      if (actor.isTenantAdmin) {
        return next();
      }

      if (options.allowHrAdmin && actor.isHrAdmin) {
        return next();
      }

      if (actor.hasAnyPermission(options.permissions)) {
        return next();
      }

      return res.status(403).json({
        error:
          options.deniedMessage ||
          "Forbidden: Administrative calendar permissions are required for this action.",
        code: "CALENDAR_ADMIN_REQUIRED",
      });
    } catch (err: any) {
      return res.status(403).json({
        error: err?.message || "Forbidden: Unable to verify calendar permissions.",
        code: "CALENDAR_AUTH_ERROR",
      });
    }
  };
}
