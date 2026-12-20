import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth.js";
import { hasAnyMappedPermission, matchesPermissionCode } from "../lib/permission-matcher.js";

export const HR_ADMIN_ROLE_TOKENS = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "hr",
];

const HR_ADMIN_WORKSPACE_ROLE_NAMES = [
  "workspace admin",
  "tenant admin",
  "hr admin",
  "hr manager",
  "administrator",
  "super admin",
  "owner",
];

export interface HrRbacOptions {
  /** Optional permission prefixes or substrings that also grant access (e.g. ["hrm.recruitment", "recruitment.manage"]) */
  allowedPermissions?: string[];
  /** Optional scoped role tokens (e.g. ["recruiter"], ["payroll_admin"], ["manager"]) permitted on this specific router */
  allowedRoles?: string[];
  /** Optional custom message when denied */
  deniedMessage?: string;
  /** Allow read-only HTTP methods (GET, HEAD, OPTIONS) for all authenticated tenant users */
  allowReads?: boolean;
  /** Optional allowlist of self-service route matchers permitted for non-HR employees */
  allowSelfService?: Array<{ method: string; pattern: RegExp }>;
}

/**
 * Checks whether the authenticated user carries HR Administrator, Tenant Admin, or Super Admin authority,
 * or explicitly matches router-scoped allowedRoles / allowedPermissions.
 */
export function isHrOrAdminUser(
  req: AuthRequest,
  allowedPermissions: string[] = [],
  allowedRoles: string[] = []
): boolean {
  const user = req.user;
  if (!user) return false;

  const roles = (user.roles || []).map((r) => String(r).toLowerCase().trim());
  const singleRole = String((user as any).role || "").toLowerCase().trim();
  if (singleRole) roles.push(singleRole);

  const wsRole = String((user as any).workspaceRole || "").toLowerCase().trim();
  const perms = (user.permissions || []).map((p) => String(p).toLowerCase().trim());

  if (roles.some((r) => HR_ADMIN_ROLE_TOKENS.includes(r))) {
    return true;
  }
  if (wsRole && HR_ADMIN_WORKSPACE_ROLE_NAMES.includes(wsRole)) {
    return true;
  }
  if (allowedRoles.length > 0) {
    const normalizedAllowed = allowedRoles.map((r) => String(r).toLowerCase().trim()).filter(Boolean);
    const wsRoleUnderscored = wsRole.replace(/\s+/g, "_");
    if (
      roles.some((r) => normalizedAllowed.includes(r)) ||
      (wsRole && (normalizedAllowed.includes(wsRole) || normalizedAllowed.includes(wsRoleUnderscored)))
    ) {
      return true;
    }
  }
  if (allowedPermissions.length > 0) {
    const normalized = allowedPermissions.map((p) => p.toLowerCase());
    if (
      perms.some((p) => normalized.some((token) => p.includes(token))) ||
      hasAnyMappedPermission(allowedPermissions, perms)
    ) {
      return true;
    }
  }
  // Custom non-Employee WorkspaceRole mapped with explicit HRM/Tenant dashboard or module permissions
  if (
    wsRole &&
    wsRole !== "employee" &&
    wsRole !== "client" &&
    (matchesPermissionCode("hrm.dashboard.view", perms) ||
      matchesPermissionCode("tenant.dashboard.view", perms) ||
      perms.some((p) => p.startsWith("hrm.")))
  ) {
    return true;
  }
  return false;
}

/**
 * Express middleware enforcing HR/Admin RBAC on HR module routers (DEFECT-041 / Wave 2.4 narrowed global tokens).
 */
export function requireHrOrAdmin(options: HrRbacOptions = {}) {
  const {
    allowedPermissions = [],
    allowedRoles = [],
    deniedMessage = "Access denied: HR Administrator privileges are required for this action.",
    allowReads = false,
    allowSelfService = [],
  } = options;

  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === "OPTIONS" || method === "HEAD") {
      return next();
    }
    if (allowReads && method === "GET") {
      return next();
    }

    if (isHrOrAdminUser(req, allowedPermissions, allowedRoles)) {
      return next();
    }

    const reqPath = req.path || "";
    if (
      allowSelfService.some(
        (rule) => rule.method.toUpperCase() === method && rule.pattern.test(reqPath)
      )
    ) {
      return next();
    }

    return res.status(403).json({
      error: deniedMessage,
      code: "HR_ROLE_REQUIRED",
    });
  };
}
