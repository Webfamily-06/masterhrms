import type { UserSession } from '@/store/app-store';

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
  // Standard 'Employee', 'Client', and reporting 'Manager' workspace roles carry self-service or
  // team-approval hrm.* permissions (e.g. hrm.leave.create, hrm.leave.approve) and must NEVER
  // automatically escalate into full HR Admin portal access without explicit HR Admin/Payroll perms.
  if (wsName && wsName !== 'employee' && wsName !== 'client' && !MANAGER_ROLES.has(wsName)) {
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

const MANAGER_ROLES = new Set([
  'manager',
  'teamlead',
  'deptmanager',
  'departmentmanager',
  'reportingmanager',
  'supervisor',
]);

/**
 * Matches Web `dreams-sidebar.tsx` dynamic MANAGER ONLY eligibility without elevating
 * standard Employees to HR Admin.
 */
export function isManagerUser(user?: UserSession | null): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (isHrUser(user)) return true;
  if (Array.isArray(user.roles) && user.roles.some((r) => MANAGER_ROLES.has(normalizeRole(r)))) {
    return true;
  }
  const wsName = normalizeRole(user.workspaceRole?.name || '');
  if (MANAGER_ROLES.has(wsName)) return true;
  if (Array.isArray(user.permissions)) {
    return user.permissions.some((p) => {
      const low = String(p).toLowerCase().trim();
      return (
        low === 'manager.team.view' ||
        low === 'hrm.leave.approve' ||
        low === 'hrm.attendance.approve'
      );
    });
  }
  return false;
}
