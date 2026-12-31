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

const RESOURCE_ALIAS_GROUPS: string[][] = [
  ['dashboard', 'hrm'],
  ['attendance', 'attendances', 'timesheets', 'attendance-regularizations', 'overtimes'],
  ['shifts', 'shift-swaps', 'attendance-policies'],
  ['biometric', 'biometric-devices'],
  ['leave', 'leaves', 'leave-applications', 'leave-types', 'leave-balance', 'leave-policies', 'leave-encashment'],
  ['payroll', 'payrolls', 'payslip', 'set-salary', 'allowances', 'allowance-types', 'deductions', 'deduction-types', 'loans', 'loan-types'],
  ['documents', 'hrm-documents', 'document-categories', 'contracts', 'acknowledgments', 'employee-document-types'],
  ['recruitment', 'job-postings', 'candidates', 'interviews', 'offers', 'preboarding', 'referrals'],
  ['onboarding', 'candidate-onboarding'],
  ['performance', 'appraisals', 'goals', 'reviews', 'feedback', 'pip', 'succession-skills'],
  ['training', 'training-programs', 'training-sessions', 'certifications'],
  ['assets', 'asset-types', 'asset-depreciation', 'asset-requests'],
  ['meetings', 'events', 'event-types', 'meeting-rooms', 'action-items', 'calendar', 'calendars'],
  ['todo', 'todos', 'tasks', 'collaboration'],
  ['organization', 'departments', 'designations', 'branches'],
  ['settings', 'hr-settings', 'company-policies'],
  ['reports', 'analytics'],
];

const RESOURCE_ALIAS_LOOKUP = new Map<string, Set<string>>();
for (const group of RESOURCE_ALIAS_GROUPS) {
  const set = new Set(group);
  for (const item of group) {
    RESOURCE_ALIAS_LOOKUP.set(item, set);
  }
}

const DEPRECATED_PERMISSION_ALIASES: Readonly<Record<string, string>> = {
  'hr:employee:sensitive:read': 'hrm.employees.view_sensitive',
  'hr:employee:sensitive:write': 'hrm.employees.edit_sensitive',
  'hr:sensitive:write': 'hrm.employees.edit_sensitive',
  'hr:employees:read': 'hrm.employees.view',
  'hr:employees:write': 'hrm.employees.edit',
  'hr:documents:verify': 'hrm.documents.verify',
  'hr:documents:delete': 'hrm.documents.delete',
  'documents:verify': 'hrm.documents.verify',
  'documents:delete': 'hrm.documents.delete',
  'hr:payroll:approve': 'hrm.payroll.approve',
  'hr:payroll:run': 'hrm.payroll.run',
  'hr:statutory:manage': 'hrm.payroll.manage_statutory',
  'hrm.sensitive.view': 'hrm.employees.view_sensitive',
  'hrm.sensitive.edit': 'hrm.employees.edit_sensitive',
  'meetings.view': 'hrm.meetings.view',
  'meetings.create': 'hrm.meetings.create',
  'meetings.edit': 'hrm.meetings.edit',
  'meetings.delete': 'hrm.meetings.delete',
  'meetings.manage': 'hrm.meetings.manage',
  'meetings.cancel': 'hrm.meetings.cancel',
  'meetings.manage_rooms': 'hrm.meetings.manage_rooms',
  'meetings.manage_attendees': 'hrm.meetings.manage_attendees',
};

const ADMIN_PERMISSION_ACTIONS = new Set(['manage', 'manage_all', 'write', 'admin', '*']);
const VIEW_EQUIVALENT_ACTIONS = new Set([
  'view',
  'view_all',
  'view_calendar',
  'manage',
  'manage_all',
  'manage_status',
  'manage_response',
  'create',
  'edit',
  'delete',
  'approve',
  'run',
  'pay',
  'download',
  'export',
  'verify',
]);
const SELF_ONLY_ACTIONS = new Set(['view_own', 'manage_own', 'clock_in', 'clock_out']);
const EXPLICIT_ACTION_SUFFIXES = new Set([
  'manage',
  'manage_all',
  'manage_own',
  'manage_status',
  'manage_response',
  'write',
  'edit',
  'delete',
  'create',
  'approve',
  'view',
  'view_all',
  'view_own',
  'read',
  'send',
  'run',
  'pay',
  'reimburse',
  'verify',
  'export',
  'download',
  'admin',
  '*',
]);

export function normalizeCanonicalPermissionCode(rawCode: string): string {
  const clean = String(rawCode || '').trim().toLowerCase();
  if (!clean) return '';
  if (DEPRECATED_PERMISSION_ALIASES[clean]) {
    return DEPRECATED_PERMISSION_ALIASES[clean];
  }
  if (clean.includes(':')) {
    const colonParts = clean.split(':').filter(Boolean);
    if (colonParts.length >= 3) {
      const modulePrefix = colonParts[0] === 'hr' ? 'hrm' : colonParts[0];
      return `${modulePrefix}.${colonParts[1]}.${colonParts.slice(2).join('_')}`;
    }
  }
  const dotParts = clean.split('.');
  if (dotParts.length === 2 && dotParts[0] === 'meetings') {
    return `hrm.meetings.${dotParts[1]}`;
  }
  if (dotParts.length >= 2 && dotParts[0] === 'hr') {
    return `hrm.${dotParts.slice(1).join('.')}`;
  }
  return clean;
}

function getEquivalentResources(resource: string): Set<string> {
  const clean = String(resource || '').toLowerCase().trim();
  return RESOURCE_ALIAS_LOOKUP.get(clean) || new Set([clean]);
}

function matchesPermissionPattern(
  requiredRaw: string,
  grantedList: readonly string[],
  options: { isDenyCheck?: boolean } = {}
): boolean {
  const target = normalizeCanonicalPermissionCode(requiredRaw);
  if (!target) return false;
  const normalized = Array.from(
    new Set(
      grantedList
        .flatMap((c) => {
          const raw = String(c || '').toLowerCase().trim();
          const norm = normalizeCanonicalPermissionCode(raw);
          return norm && norm !== raw ? [raw, norm] : raw ? [raw] : [];
        })
        .filter(Boolean)
    )
  );
  if (normalized.length === 0) return false;

  if (normalized.includes('*') || normalized.includes('admin') || normalized.includes(target)) {
    return true;
  }

  const parts = target.split('.');
  const reqMod = parts[0] || '';
  if (!reqMod) return false;

  if (
    normalized.includes(`${reqMod}.*`) ||
    normalized.includes(`${reqMod}.manage`) ||
    normalized.includes(`${reqMod}.manage_all`) ||
    normalized.includes(reqMod)
  ) {
    return true;
  }

  // 3+ part canonical token: <module>.<resource>.<action>
  if (parts.length >= 3) {
    const reqRes = parts[1];
    const reqAct = parts.slice(2).join('.');
    const equiv = getEquivalentResources(reqRes);
    const isAdminReq = ADMIN_PERMISSION_ACTIONS.has(reqAct);
    const isViewReq = reqAct === 'view' || reqAct === 'view_all';
    const isViewOwnReq = reqAct === 'view_own';
    const isApproveReq = reqAct === 'approve' || reqAct === 'manage_status';

    for (const g of normalized) {
      const gParts = g.split('.');
      const gMod = gParts[0] || '';
      const gRes = gParts[1] || '';
      const gAct = gParts.slice(2).join('.');
      if (gMod !== reqMod) continue;
      if (!gRes || gRes === '*') return true;

      const exactRes = gRes === reqRes;
      const aliasRes = equiv.has(gRes);
      if (!exactRes && !aliasRes) continue;

      // For explicit DENY checks, denying a 2-part resource (e.g. `hrm.payroll`) denies all actions under that resource
      if (options.isDenyCheck && !gAct) return true;
      if (gAct === '*' || gAct === reqAct) return true;

      if (isAdminReq) {
        if (exactRes && ADMIN_PERMISSION_ACTIONS.has(gAct)) return true;
        if (aliasRes && ADMIN_PERMISSION_ACTIONS.has(gAct)) return true;
        continue;
      }
      if (isViewOwnReq) {
        if (gAct === 'view_own' || VIEW_EQUIVALENT_ACTIONS.has(gAct)) return true;
        continue;
      }
      if (isViewReq) {
        // NEVER escalate self-service `.view_own` / `.manage_own` to tenant-wide `.view`
        if (SELF_ONLY_ACTIONS.has(gAct)) continue;
        if (VIEW_EQUIVALENT_ACTIONS.has(gAct)) return true;
        continue;
      }
      if (isApproveReq) {
        if (gAct === 'approve' || gAct === 'manage_status' || ADMIN_PERMISSION_ACTIONS.has(gAct)) {
          return true;
        }
        continue;
      }
      if (exactRes && ADMIN_PERMISSION_ACTIONS.has(gAct)) {
        return true;
      }
    }
    return false;
  }

  // 2-part token: <module>.<action> vs legacy <module>.<resource> (e.g. `hrm.payroll`)
  if (parts.length === 2) {
    const [p0, p1] = parts;
    if (EXPLICIT_ACTION_SUFFIXES.has(p1)) {
      if (ADMIN_PERMISSION_ACTIONS.has(p1)) {
        const equiv = getEquivalentResources(p0);
        for (const g of normalized) {
          const gp = g.split('.');
          if (
            (gp.length === 2 && equiv.has(gp[0]) && ADMIN_PERMISSION_ACTIONS.has(gp[1])) ||
            (gp.length >= 3 && equiv.has(gp[1]) && ADMIN_PERMISSION_ACTIONS.has(gp[2]))
          ) {
            return true;
          }
        }
      }
      return false;
    }

    // Legacy 2-part resource check (e.g. `hrm.payroll`, `hrm.attendance`):
    // NEVER escalate `.view`, `.view_own`, `.create`, `.manage_own` to broad resource authority!
    // Require explicit admin/write/wildcard action (`.manage`, `.manage_all`, `.write`, `.admin`, `.*`)
    const equiv = getEquivalentResources(p1);
    for (const g of normalized) {
      const gp = g.split('.');
      if (gp[0] !== p0) continue;
      if (gp.length === 2 && equiv.has(gp[1])) {
        return true;
      }
      if (gp.length >= 3 && (gp[1] === '*' || equiv.has(gp[1]))) {
        if (options.isDenyCheck && (ADMIN_PERMISSION_ACTIONS.has(gp[2]) || gp[2] === 'view' || gp[2] === 'view_all')) {
          return true;
        }
        if (ADMIN_PERMISSION_ACTIONS.has(gp[2])) {
          return true;
        }
      }
    }
    return false;
  }

  return false;
}

export function isWorkspaceAdmin(user?: UserSession | null): boolean {
  if (!user || isSuperAdminUser(user)) return false;
  if (isTenantAdminRoles(user.roles)) return true;
  const wsName = normalizeRole(user.workspaceRole?.name || '');
  return (
    wsName === 'workspaceadmin' ||
    wsName === 'tenantadmin' ||
    wsName === 'organizationadmin' ||
    wsName === 'companyadmin' ||
    wsName === 'administrator' ||
    wsName === 'admin' ||
    wsName === 'owner'
  );
}

/**
 * Granular permission check mirroring server/src/lib/permission-matcher.ts & hr-rbac.middleware.ts.
 * Always returns false for Super Admin.
 * Explicit DENY overrides are evaluated BEFORE Workspace Admin and role grants.
 * Never escalates narrow self-service permissions (e.g. `hrm.payroll.view_own`) to `hrm.payroll`.
 */
export function hasPermission(user: UserSession | null | undefined, required: string): boolean {
  if (!user || isSuperAdminUser(user)) return false;

  const target = normalizeCanonicalPermissionCode(required);
  if (!target) return false;

  const denied = Array.isArray(user.deniedPermissions)
    ? user.deniedPermissions.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
    : [];
  if (denied.length > 0 && matchesPermissionPattern(target, denied, { isDenyCheck: true })) {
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

  const normalized = perms.map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  if (normalized.includes(`!${target}`) || normalized.includes(`!${required.toLowerCase().trim()}`)) {
    return false;
  }

  return matchesPermissionPattern(target, normalized);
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
      'hrm.approvals.view',
      'hrm.approvals.manage',
      'hrm.leave.approve',
      'hrm.attendance.approve',
      'hrm.payroll.approve',
      'hrm.manage',
    ],
  },
  employees: { perms: ['hrm.employees.view', 'hrm.employees.manage', 'hrm.manage'] },
  attendance: { perms: ['hrm.attendance.view', 'hrm.attendance.manage', 'hrm.manage'] },
  timesheets: { perms: ['hrm.attendance.view', 'hrm.attendance.approve', 'hrm.timesheets.manage', 'hrm.manage', 'project.dashboard.view'] },
  projects: { perms: ['project.projects.view', 'project.dashboard.view', 'hrm.manage'] },
  leave: { perms: ['hrm.leave.view', 'hrm.leave.manage', 'hrm.manage'] },
  payroll: { perms: ['hrm.payroll.view', 'hrm.payroll.manage', 'hrm.payroll.run', 'hrm.payroll.approve', 'hrm.payroll'] },
  compensation: {
    perms: ['hrm.payroll.view', 'hrm.payroll.manage', 'hrm.compensation.view', 'hrm.manage'],
    addon: 'compensation-planning',
  },
  benefits: {
    perms: ['hrm.benefits.view', 'hrm.payroll.view', 'hrm.manage'],
    addon: 'benefits-admin',
  },
  recruitment: { perms: ['hrm.recruitment.view', 'hrm.recruitment.manage', 'hrm.manage'] },
  preboarding: {
    perms: ['hrm.recruitment.view', 'hrm.recruitment.manage', 'hrm.manage'],
    addon: 'preboarding-bgv',
  },
  performance: { perms: ['hrm.performance.view', 'hrm.performance.manage', 'hrm.manage'] },
  'succession-skills': {
    perms: ['hrm.performance.view', 'hrm.talent.view', 'hrm.manage'],
    addon: 'succession-skills',
  },
  training: { perms: ['hrm.training.view', 'hrm.training.manage', 'hrm.manage'] },
  lifecycle: { perms: ['hrm.lifecycle.view', 'hrm.lifecycle.manage', 'hrm.employees.view', 'hrm.manage'] },
  'exit-intelligence': {
    perms: ['hrm.lifecycle.view', 'hrm.employees.view', 'hrm.manage'],
    addon: 'exit-intelligence',
  },
  assets: { perms: ['hrm.assets.view', 'hrm.assets.manage', 'hrm.manage'] },
  documents: { perms: ['hrm.documents.view', 'hrm.documents.manage', 'hrm.manage'] },
  organization: { perms: ['hrm.organization.view', 'hrm.organization.manage', 'hrm.settings.view', 'hrm.settings.manage', 'hrm.manage'] },
  engagement: {
    perms: ['hrm.engagement.view', 'hrm.employees.view', 'hrm.manage'],
    addon: 'engagement-suite',
  },
  compliance: {
    perms: ['hrm.compliance.view', 'hrm.posh.view', 'hrm.manage'],
    addon: 'posh-compliance',
  },
  'field-ops': {
    perms: ['hrm.attendance.view', 'hrm.field.view', 'hrm.manage'],
    addon: 'smart-attendance',
  },
  'plant-ops': {
    perms: ['hrm.operations.view', 'hrm.employees.view', 'hrm.manage'],
    addon: 'plant-operations',
  },
  meetings: { perms: ['hrm.meetings.view', 'hrm.meetings.manage', 'hrm.employees.view', 'hrm.manage'] },
  'whatsapp-bot': {
    perms: ['hrm.communications.manage', 'hrm.settings.manage', 'hrm.manage'],
    addon: 'whatsapp-ess-bot',
  },
  'enterprise-integrations': {
    perms: ['hrm.integrations.manage', 'hrm.settings.manage', 'hrm.manage'],
    addon: 'enterprise-integrations',
  },
  'people-ai': {
    perms: ['hrm.analytics.view', 'hrm.reports.view', 'hrm.manage'],
    addon: 'people-analytics-ai',
  },
  'ai-agents': {
    perms: ['ai.assistant.view', 'hrm.settings.manage', 'hrm.manage'],
    addon: 'ai-assistant',
  },
  reports: { perms: ['hrm.reports.view', 'hrm.analytics.view', 'hrm.dashboard.view', 'hrm.manage'] },
  notifications: { perms: ['hrm.dashboard.view', 'hrm.employees.view', 'hrm.approvals.view', 'hrm.manage'] },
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
  // Delegate to hasAnyPermission BEFORE Workspace Admin shortcut so explicit DENY overrides always apply
  if (isWorkspaceAdmin(user)) {
    return hasAnyPermission(user, rule.perms);
  }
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
  feedback: 'suggestion-box',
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
