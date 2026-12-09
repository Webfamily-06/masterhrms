import { UserSession } from '@/store/app-store';

function normalizeRole(role: string): string {
  return String(role || '')
    .toLowerCase()
    .replace(/[-_\s]/g, '');
}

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
  'superadmin',
  'admin',
  'workspaceadmin',
  'tenantadmin',
  'organizationadmin',
  'owner',
]);

export function isHrAdminRoles(roles?: readonly string[] | null): boolean {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  return roles.some((r) => {
    const n = normalizeRole(r);
    return HR_ROLES.has(n) || ADMIN_ROLES.has(n) || n.includes('hradmin') || n.includes('hrmanager');
  });
}

export function isHrUser(user?: UserSession | null): boolean {
  if (!user) return false;
  if (isHrAdminRoles(user.roles)) return true;
  const desig = normalizeRole(user.designation || '');
  return desig.includes('hrmanager') || desig.includes('hradmin') || desig.includes('humanresources');
}
