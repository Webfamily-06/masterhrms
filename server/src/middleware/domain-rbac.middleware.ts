import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth";
import { hasAnyMappedPermission, matchesPermissionCode } from "../lib/permission-matcher";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

const db = rawPrisma || proxiedPrisma;

const WORKSPACE_ADMIN_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "company_admin",
]);

const HR_ADMIN_ROLES = new Set([
  ...WORKSPACE_ADMIN_ROLES,
  "hr_admin",
  "hr_manager",
  "hr",
]);

const PAYROLL_FINANCE_ROLES = new Set([
  ...HR_ADMIN_ROLES,
  "payroll_admin",
  "payroll_manager",
  "payroll_officer",
  "finance_admin",
  "finance_manager",
  "finance",
  "accountant",
  "cfo",
]);

const OPS_FINANCE_ROLES = new Set([
  ...PAYROLL_FINANCE_ROLES,
  "procurement",
  "purchase_manager",
  "inventory_manager",
  "warehouse_manager",
  "operations_manager",
  "asset_manager",
  "it_admin",
  "store_manager",
]);

const RECRUITER_HR_ROLES = new Set([
  ...HR_ADMIN_ROLES,
  "recruiter",
  "talent_acquisition",
  "recruitment_manager",
  "hiring_manager",
  "manager",
]);

const MANAGER_APPROVER_ROLES = new Set([
  ...PAYROLL_FINANCE_ROLES,
  "manager",
  "team_lead",
  "department_head",
  "department_manager",
]);

const WORKSPACE_ADMIN_WS_NAMES = new Set([
  "workspace admin",
  "tenant admin",
  "organization admin",
  "administrator",
  "super admin",
  "owner",
]);

const HR_ADMIN_WS_NAMES = new Set([
  ...WORKSPACE_ADMIN_WS_NAMES,
  "hr admin",
  "hr manager",
  "hr administrator",
  "human resources",
  "people ops",
]);

const PAYROLL_FINANCE_WS_NAMES = new Set([
  ...HR_ADMIN_WS_NAMES,
  "payroll admin",
  "payroll manager",
  "payroll officer",
  "finance admin",
  "finance manager",
  "finance & payroll",
  "finance payroll",
  "accountant",
  "accounts manager",
]);

const MANAGER_WS_NAMES = new Set([
  ...PAYROLL_FINANCE_WS_NAMES,
  "manager",
  "team lead",
  "department head",
  "department manager",
  "recruiter",
  "recruitment manager",
]);

function extractNormalizedRoleContext(req: AuthRequest) {
  const user = req.user;
  const roles = new Set<string>(
    (user?.roles || []).map((r) => String(r).toLowerCase().trim()).filter(Boolean)
  );
  const wsRole = String((user as any)?.workspaceRole || "").toLowerCase().trim();
  const perms = (user?.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  return { user, roles, wsRole, perms };
}

function hasAnyPerm(perms: string[], allowedPermissions: string[]): boolean {
  if (!allowedPermissions.length) return false;
  const normalized = allowedPermissions.map((p) => p.toLowerCase());
  return (
    perms.some((p) => normalized.some((token) => p === token || p.startsWith(token))) ||
    hasAnyMappedPermission(allowedPermissions, perms)
  );
}

export function isWorkspaceAdminActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => WORKSPACE_ADMIN_ROLES.has(r))) return true;
  if (wsRole && WORKSPACE_ADMIN_WS_NAMES.has(wsRole)) return true;
  return hasAnyPerm(perms, allowedPermissions);
}

export function isHrAdminActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => HR_ADMIN_ROLES.has(r))) return true;
  if (wsRole && HR_ADMIN_WS_NAMES.has(wsRole)) return true;
  return hasAnyPerm(perms, allowedPermissions);
}

export function isPayrollOrFinanceActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => PAYROLL_FINANCE_ROLES.has(r))) return true;
  if (wsRole && PAYROLL_FINANCE_WS_NAMES.has(wsRole)) return true;
  return hasAnyPerm(perms, allowedPermissions);
}

export function isFinanceOrOpsActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => OPS_FINANCE_ROLES.has(r))) return true;
  if (wsRole && PAYROLL_FINANCE_WS_NAMES.has(wsRole)) return true;
  if (wsRole && (wsRole.includes("finance") || wsRole.includes("account") || wsRole.includes("purchase") || wsRole.includes("procurement") || wsRole.includes("asset") || wsRole.includes("inventory"))) {
    return true;
  }
  return hasAnyPerm(perms, allowedPermissions);
}

export function isRecruiterOrHrActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => RECRUITER_HR_ROLES.has(r))) return true;
  if (wsRole && (HR_ADMIN_WS_NAMES.has(wsRole) || wsRole.includes("recruit") || wsRole.includes("talent"))) {
    return true;
  }
  return hasAnyPerm(perms, allowedPermissions);
}

export function isManagerOrAboveActor(req: AuthRequest, allowedPermissions: string[] = []): boolean {
  const { user, roles, wsRole, perms } = extractNormalizedRoleContext(req);
  if (!user) return false;
  if (Array.from(roles).some((r) => MANAGER_APPROVER_ROLES.has(r))) return true;
  if (wsRole && MANAGER_WS_NAMES.has(wsRole)) return true;
  return hasAnyPerm(perms, allowedPermissions);
}

export interface DomainRbacGuardOptions {
  allowedRoles?: string[];
  allowedPermissions?: string[];
  allowReads?: boolean;
  allowSelfService?: Array<{ method: string; pattern: RegExp }>;
  deniedMessage?: string;
  code?: string;
}

function makeDomainGuard(
  checker: (req: AuthRequest, perms: string[]) => boolean,
  defaultMessage: string,
  defaultCode: string,
  options: DomainRbacGuardOptions = {}
) {
  const {
    allowedRoles = [],
    allowedPermissions = [],
    allowReads = false,
    allowSelfService = [],
    deniedMessage = defaultMessage,
    code = defaultCode,
  } = options;

  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === "OPTIONS") {
      return next();
    }
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (allowReads && (method === "GET" || method === "HEAD")) {
      return next();
    }
    if (checker(req, allowedPermissions)) {
      return next();
    }
    if (allowedRoles.length > 0) {
      const { roles, wsRole } = extractNormalizedRoleContext(req);
      const allowedSet = new Set(allowedRoles.map((r) => String(r).toLowerCase().trim()).filter(Boolean));
      if (Array.from(roles).some((r) => allowedSet.has(r)) || (wsRole && allowedSet.has(wsRole))) {
        return next();
      }
    }
    const reqPath = req.path || "";
    if (
      allowSelfService.some(
        (rule) => rule.method.toUpperCase() === method && rule.pattern.test(reqPath)
      )
    ) {
      return next();
    }
    return res.status(403).json({ error: deniedMessage, code });
  };
}

export function requirePayrollFinanceGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isPayrollOrFinanceActor,
    "Forbidden: Payroll, Finance, or Administrator privileges are required.",
    "PAYROLL_FINANCE_ROLE_REQUIRED",
    options
  );
}

export function requireFinanceOrOpsGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isFinanceOrOpsActor,
    "Forbidden: Finance, Operations, or Administrator privileges are required.",
    "FINANCE_OPS_ROLE_REQUIRED",
    options
  );
}

export function requireHrAdminGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isHrAdminActor,
    "Forbidden: HR Administrator or Workspace Admin privileges are required.",
    "HR_ADMIN_ROLE_REQUIRED",
    options
  );
}

export function requireRecruiterOrHrGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isRecruiterOrHrActor,
    "Forbidden: HR, Recruiter, or Manager privileges are required.",
    "RECRUITMENT_ROLE_REQUIRED",
    options
  );
}

export function requireManagerOrAboveGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isManagerOrAboveActor,
    "Forbidden: Manager, HR, or Administrator privileges are required.",
    "MANAGER_ROLE_REQUIRED",
    options
  );
}

export function requireWorkspaceAdminRoleGuard(options: DomainRbacGuardOptions = {}) {
  return makeDomainGuard(
    isWorkspaceAdminActor,
    "Forbidden: Workspace Administrator privileges are required.",
    "WORKSPACE_ADMIN_REQUIRED",
    options
  );
}

export async function resolveActorEmployee(
  tenantId: string,
  userId?: string | null
): Promise<{ id: string; userId: string | null } | null> {
  if (!tenantId || !userId) return null;
  try {
    return await db.employee.findFirst({
      where: { tenantId, userId },
      select: { id: true, userId: true },
    });
  } catch {
    return null;
  }
}
