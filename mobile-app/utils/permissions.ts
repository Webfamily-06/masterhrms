import type { MobileBootstrapManifest, UserSession } from '@/store/app-store';
import { isHrUser, isManagerUser, isSuperAdminUser, isTenantAdminRoles, normalizeRole } from '@/utils/roles';

export type CanonicalCoreModuleKey =
  | 'hrms'
  | 'crm'
  | 'projects'
  | 'commerce'
  | 'finance'
  | 'support';

export type HrMobileModuleKey =
  | 'approvals'
  | 'employees'
  | 'attendance'
  | 'timesheets'
  | 'projects'
  | 'leave'
  | 'payroll'
  | 'compensation'
  | 'benefits'
  | 'recruitment'
  | 'preboarding'
  | 'performance'
  | 'succession-skills'
  | 'training'
  | 'lifecycle'
  | 'exit-intelligence'
  | 'assets'
  | 'documents'
  | 'organization'
  | 'engagement'
  | 'compliance'
  | 'field-ops'
  | 'plant-ops'
  | 'meetings'
  | 'whatsapp-bot'
  | 'enterprise-integrations'
  | 'people-ai'
  | 'ai-agents'
  | 'reports'
  | 'notifications';

export type EssMobileModuleKey =
  | 'manager-hub'
  | 'smart-punch'
  | 'field-ops'
  | 'daily-report'
  | 'timesheet'
  | 'leave'
  | 'payroll'
  | 'ewa'
  | 'expenses'
  | 'benefits'
  | 'performance'
  | 'career-skills'
  | 'training'
  | 'documents'
  | 'files'
  | 'meetings'
  | 'notes'
  | 'feedback'
  | 'engagement'
  | 'whatsapp-assistant'
  | 'assets'
  | 'people'
  | 'support'
  | 'lifecycle'
  | 'recruitment'
  | 'profile-requests'
  | 'permissions'
  | 'notifications';

function isWorkspaceAdmin(user?: UserSession | null): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (isTenantAdminRoles(user.roles)) return true;
  const wsName = normalizeRole(user.workspaceRole?.name || '');
  return wsName === 'workspaceadmin' || wsName === 'tenantadmin' || wsName === 'admin';
}

/**
 * Granular permission check mirroring server/src/routes/auth.routes.ts & CMS/src/lib/route-guards.ts.
 * Always returns false for Super Admin.
 */
export function hasPermission(user: UserSession | null | undefined, required: string): boolean {
  if (!user || isSuperAdminUser(user)) return false;

  const target = required.toLowerCase().trim();
  const denied = Array.isArray(user.deniedPermissions)
    ? user.deniedPermissions.map((p) => String(p).toLowerCase().trim())
    : [];
  const prefix = target.includes('.') ? target.split('.')[0] : target;
  if (denied.includes(target) || denied.includes(`${prefix}.*`) || denied.includes('*')) {
    return false;
  }

  if (isWorkspaceAdmin(user)) return true;

  const perms = user.permissions;
  if (!Array.isArray(perms) || perms.length === 0) {
    // Graceful fallback when /auth/me has not hydrated yet: allow broad HR check only for HR/Admin roles.
    if (!user.authContextHydrated) {
      return isHrUser(user);
    }
    return false;
  }

  const normalized = perms.map((p) => String(p).toLowerCase().trim());
  if (normalized.includes(`!${target}`)) return false;
  if (normalized.includes('*') || normalized.includes(target)) return true;

  if (normalized.includes(`${prefix}.*`) || normalized.includes(`${prefix}.manage`)) return true;

  // Match domain prefix when checking e.g. 'hrm.payroll' against 'hrm.payroll.view'
  if (normalized.some((p) => p.startsWith(`${target}.`))) return true;

  return false;
}

export function hasAnyPermission(
  user: UserSession | null | undefined,
  requiredList: readonly string[]
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (requiredList.length === 0) return true;
  return requiredList.some((code) => hasPermission(user, code));
}

/**
 * Layer-1 Core Module entitlement check (6 canonical modules: hrms, crm, projects, commerce, finance, support).
 */
export function isCoreModuleEnabled(
  user: UserSession | null | undefined,
  moduleKey: CanonicalCoreModuleKey
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (moduleKey === 'hrms') return true; // Core HRMS is always enabled on mobile

  if (Array.isArray(user.coreModules) && user.coreModules.length > 0) {
    const match = user.coreModules.find(
      (m) => String(m.key || '').toLowerCase() === moduleKey
    );
    if (match) return Boolean(match.effectiveEnabled ?? true);
  }

  if (Array.isArray(user.enabledModules) && user.enabledModules.length > 0) {
    const set = new Set(user.enabledModules.map((m) => String(m).toLowerCase()));
    if (set.has(moduleKey)) return true;
    if (moduleKey === 'commerce' && (set.has('pos') || set.has('sales') || set.has('ecommerce'))) {
      return true;
    }
    if (moduleKey === 'support' && (set.has('helpdesk') || set.has('tickets'))) {
      return true;
    }
    return false;
  }

  // Before /auth/me hydrates, do not prematurely hide modules that bootstrap may enable
  return !user.authContextHydrated;
}

/**
 * Layer-2 Optional Tenant Add-on check (from GET /api/v1/auth/me activeAddons[]).
 */
export function isAddonEnabled(
  user: UserSession | null | undefined,
  addonSlug: string
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  const slug = addonSlug.toLowerCase().trim();
  if (Array.isArray(user.activeAddons)) {
    if (user.activeAddons.some((a) => String(a).toLowerCase() === slug)) return true;
  }
  if (Array.isArray(user.enabledModules)) {
    if (user.enabledModules.some((m) => String(m).toLowerCase() === slug)) return true;
  }
  // If auth context has hydrated and slug is absent, the add-on is not installed for this tenant
  if (user.authContextHydrated) return false;
  // Before hydration completes, avoid false lockout
  return true;
}

const HR_MODULE_PERMS: Record<HrMobileModuleKey, { perms: string[]; addon?: string }> = {
  approvals: {
    perms: [
      'hrm.approvals',
      'hrm.leave.approve',
      'hrm.attendance.approve',
      'hrm.payroll.approve',
      'hrm.manage',
      'hr.manage',
    ],
  },
  employees: { perms: ['hrm.employees', 'hr.employees', 'hrm.manage', 'hrm.view'] },
  attendance: { perms: ['hrm.attendance', 'hr.attendance', 'hrm.manage'] },
  timesheets: { perms: ['hrm.attendance', 'hrm.attendance.approve', 'hrm.manage', 'project.dashboard.view'] },
  projects: { perms: ['project.projects.view', 'project.dashboard.view', 'hrm.manage'] },
  leave: { perms: ['hrm.leave', 'hr.leave', 'hrm.manage'] },
  payroll: { perms: ['payroll', 'hrm.payroll', 'hr.payroll'] },
  compensation: {
    perms: ['hrm.payroll', 'hrm.compensation', 'hr.payroll', 'hrm.manage'],
    addon: 'compensation-planning',
  },
  benefits: {
    perms: ['hrm.benefits', 'hrm.payroll', 'hrm.manage'],
    addon: 'benefits-admin',
  },
  recruitment: { perms: ['hrm.recruitment', 'hr.recruitment', 'recruitment', 'hrm.manage'] },
  preboarding: {
    perms: ['hrm.recruitment', 'hr.recruitment', 'hrm.manage'],
    addon: 'preboarding-bgv',
  },
  performance: { perms: ['hrm.performance', 'hr.performance', 'hrm.manage'] },
  'succession-skills': {
    perms: ['hrm.performance', 'hrm.talent', 'hrm.manage'],
    addon: 'succession-skills',
  },
  training: { perms: ['hrm.training', 'hr.training', 'hrm.manage'] },
  lifecycle: { perms: ['hrm.lifecycle', 'hr.lifecycle', 'hrm.employees', 'hrm.manage'] },
  'exit-intelligence': {
    perms: ['hrm.lifecycle', 'hrm.employees', 'hrm.manage'],
    addon: 'exit-intelligence',
  },
  assets: { perms: ['hrm.assets', 'hr.assets', 'assets', 'hrm.manage'] },
  documents: { perms: ['hrm.documents', 'hr.documents', 'documents', 'hrm.manage'] },
  organization: { perms: ['hrm.organization', 'company.manage', 'hrm.settings', 'hrm.manage'] },
  engagement: {
    perms: ['hrm.engagement', 'hrm.employees', 'hrm.manage'],
    addon: 'engagement-suite',
  },
  compliance: {
    perms: ['hrm.compliance', 'hr.compliance', 'hrm.posh', 'hrm.manage'],
    addon: 'posh-compliance',
  },
  'field-ops': {
    perms: ['hrm.attendance', 'hrm.field', 'hrm.manage'],
    addon: 'smart-attendance',
  },
  'plant-ops': {
    perms: ['hrm.operations', 'hrm.employees', 'hrm.manage'],
    addon: 'plant-operations',
  },
  meetings: { perms: ['hrm.meetings', 'hr.meetings', 'hrm.employees', 'hrm.manage'] },
  'whatsapp-bot': {
    perms: ['hrm.communications', 'hrm.settings', 'hrm.manage'],
    addon: 'whatsapp-ess-bot',
  },
  'enterprise-integrations': {
    perms: ['hrm.integrations', 'hrm.settings', 'hrm.manage'],
    addon: 'enterprise-integrations',
  },
  'people-ai': {
    perms: ['hrm.analytics', 'hrm.reports', 'hrm.manage'],
    addon: 'people-analytics-ai',
  },
  'ai-agents': {
    perms: ['ai.assistant', 'hrm.settings', 'hrm.manage'],
    addon: 'ai-assistant',
  },
  reports: { perms: ['hrm.reports', 'reports', 'hrm.analytics', 'hrm.dashboard', 'hrm.manage'] },
  notifications: { perms: ['hrm.dashboard', 'hrm.employees', 'hrm.approvals', 'hrm.manage'] },
};

export function canAccessHrModule(
  user: UserSession | null | undefined,
  moduleKey: HrMobileModuleKey
): boolean {
  if (!isHrUser(user)) return false;
  if (moduleKey === 'notifications') return true;
  const rule = HR_MODULE_PERMS[moduleKey];
  if (!rule) return isHrUser(user);
  if (rule.addon && !isAddonEnabled(user, rule.addon)) return false;
  if (isWorkspaceAdmin(user)) return true;
  if (!user?.authContextHydrated || !user.permissions?.length) {
    return isHrUser(user);
  }
  return hasAnyPermission(user, rule.perms);
}

const ESS_MODULE_ADDONS: Partial<Record<EssMobileModuleKey, string>> = {
  'smart-punch': 'smart-attendance',
  ewa: 'earned-wage-access',
  benefits: 'benefits-admin',
  engagement: 'engagement-suite',
  'whatsapp-assistant': 'whatsapp-ess-bot',
};

export function isEssSubTabEnabled(
  user: UserSession | null | undefined,
  addonSlug?: string
): boolean {
  if (!addonSlug) return true;
  return isAddonEnabled(user, addonSlug);
}

export function canAccessEssModule(
  user: UserSession | null | undefined,
  moduleKey: EssMobileModuleKey
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (moduleKey === 'manager-hub') {
    return isManagerUser(user);
  }
  const requiredAddon = ESS_MODULE_ADDONS[moduleKey];
  if (requiredAddon) {
    return isAddonEnabled(user, requiredAddon);
  }
  return true;
}

const SUPERAPP_TO_CORE: Record<string, CanonicalCoreModuleKey | null> = {
  attendance: 'hrms',
  ess: 'hrms',
  approvals: 'hrms',
  chat: null,
  calendar: null,
  projects: 'projects',
  leads: 'crm',
  sales: 'commerce',
  tickets: 'support',
};

export function canAccessSuperAppModule(
  user: UserSession | null | undefined,
  moduleKey: string,
  manifest?: MobileBootstrapManifest | null
): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  const coreKey = SUPERAPP_TO_CORE[moduleKey];
  if (coreKey && !isCoreModuleEnabled(user, coreKey)) return false;
  if (manifest && Array.isArray(manifest.enabledModuleKeys) && manifest.enabledModuleKeys.length > 0) {
    return manifest.enabledModuleKeys.includes(moduleKey as never);
  }
  return true;
}
