import { UserSession } from '@/store/app-store';

export function normalizeRole(role: string): string {
  return String(role || '')
    .toLowerCase()
    .replace(/[-_\s]/g, '');
}

const SUPER_ADMIN_ROLES = new Set(['superadmin', 'platformadmin', 'rootadmin']);

const HR_ROLES = new Set([
  'hr',
  'hradmin',
  'hrmanager',
  'hradministrator',
  'hrexecutive',
  'humanresources',
  'peopleops',
  'recruiter',
  'payrolladmin',
]);

const ADMIN_ROLES = new Set([
  'admin',
  'workspaceadmin',
  'tenantadmin',
  'organizationadmin',
  'owner',
]);

/**
 * Super Admin is strictly prohibited from accessing the Master HRMS mobile app.
 * Matches backend enforcement in server/src/routes/auth.routes.ts (SUPER_ADMIN_MOBILE_ACCESS_DENIED).
 */
export function isSuperAdminRoles(roles?: readonly string[] | null): boolean {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  return roles.some((r) => SUPER_ADMIN_ROLES.has(normalizeRole(r)));
}

export function isSuperAdminUser(user?: UserSession | null): boolean {
  if (!user) return false;
  if (isSuperAdminRoles(user.roles)) return true;
  const wsName = normalizeRole(user.workspaceRole?.name || '');
  return SUPER_ADMIN_ROLES.has(wsName);
}

export function isTenantAdminRoles(roles?: readonly string[] | null): boolean {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  if (isSuperAdminRoles(roles)) return false;
  return roles.some((r) => ADMIN_ROLES.has(normalizeRole(r)));
}

export function isHrAdminRoles(roles?: readonly string[] | null): boolean {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  if (isSuperAdminRoles(roles)) return false;
  return roles.some((r) => {
    const n = normalizeRole(r);
    return HR_ROLES.has(n) || ADMIN_ROLES.has(n) || n.includes('hradmin') || n.includes('hrmanager');
  });
}

export function isHrUser(user?: UserSession | null): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (isHrAdminRoles(user.roles)) return true;
  const wsName = normalizeRole(user.workspaceRole?.name || '');
  if (HR_ROLES.has(wsName) || ADMIN_ROLES.has(wsName)) return true;
  // Mirror server/src/middleware/hr-rbac.middleware.ts:71-80:
  // Standard 'Employee' / 'Client' workspace roles carry self-service hrm.* permissions
  // (e.g. hrm.leave.create, hrm.attendance.view) and must NEVER be elevated to HR access.
  if (wsName && wsName !== 'employee' && wsName !== 'client') {
    if (
      Array.isArray(user.permissions) &&
      user.permissions.some((p) => {
        const low = p.toLowerCase();
        return (
          low === '*' ||
          low.startsWith('hrm.') ||
          low.startsWith('hr.') ||
          low.startsWith('payroll.')
        );
      })
    ) {
      return true;
    }
  }
  // Never infer HR privilege from free-text job titles (designation);
  // HR authorization must come strictly from canonical roles, workspaceRole, or non-Employee RBAC permissions.
  return false;
}

/**
 * Authorized HR/Admin users who also have employee self-service access can switch
 * between HR Workspace mode and Employee ESS mode.
 */
export function canSwitchWorkspaceMode(user?: UserSession | null): boolean {
  return isHrUser(user);
}
