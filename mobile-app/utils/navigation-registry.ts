import type { MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import type { AppSymbolName } from '@/components/ui/app-symbol';
import type { MobileBootstrapManifest, UserSession } from '@/store/app-store';
import {
  canAccessEssModule,
  canAccessHrModule,
  canAccessSuperAppModule,
  type CanonicalCoreModuleKey,
  type EssMobileModuleKey,
  hasAnyPermission,
  hasPermission,
  type HrMobileModuleKey,
  isAddonEnabled,
  isCoreModuleEnabled,
  isWorkspaceAdmin,
} from '@/utils/permissions';
import { isHrUser, isManagerUser, isSuperAdminUser } from '@/utils/roles';

export type MobilePortalScope = 'hr' | 'me' | 'manager' | 'shared';

export type MobileNavType =
  | 'tab'
  | 'stack'
  | 'module_panel'
  | 'modal_sheet'
  | 'web_fallback';

export interface MobileCommonAppEntry {
  id: 'chat' | 'calendar' | 'tasks' | 'todo' | 'mail' | 'reminders';
  name: string;
  subtitle: string;
  route: string;
  asset: MasterHrmsAssetKey;
  symbol: AppSymbolName;
  portalEligibility: readonly MobilePortalScope[];
  priority: number;
  requiredPermission?: string;
  anyPermissions?: readonly string[];
  addonSlug?: string;
  coreModule?: CanonicalCoreModuleKey;
  breadcrumbTitle: string;
}

export interface MobileRouteEntry {
  screenId: string;
  screenName: string;
  route: string;
  portal: MobilePortalScope;
  parentMenu: string;
  navigationType: MobileNavType;
  requiredPermission?: string;
  anyPermissions?: readonly string[];
  coreModule?: CanonicalCoreModuleKey;
  addonSlug?: string;
  hrModuleKey?: HrMobileModuleKey;
  essModuleKey?: EssMobileModuleKey;
  deepLinkPrefix?: string;
  webRoutesMapped: readonly string[];
}

export interface WebFallbackDescriptor {
  id: string;
  title: string;
  webRoute: string;
  reason: string;
}

/**
 * Shared Common Apps Registry mirrored from Web `CMS/src/nav/common-apps.ts`.
 * Exposes Chat, Calendar, Tasks/To-do, Mail & Reminders to eligible Tenant/HR/Employee/Manager users.
 */
export const MOBILE_COMMON_APPS_REGISTRY: readonly MobileCommonAppEntry[] = [
  {
    id: 'chat',
    name: 'Chat',
    subtitle: 'Personal, group chats & WebRTC calls',
    route: '/apps/chat',
    asset: 'chat',
    symbol: 'bubble.and.bubble',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 1,
    breadcrumbTitle: 'Apps / Chat',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    subtitle: 'Events, rooms & team schedules',
    route: '/apps/calendar',
    asset: 'calendar',
    symbol: 'calendar',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 2,
    breadcrumbTitle: 'Apps / Calendar',
  },
  {
    id: 'tasks',
    name: 'Checklist',
    subtitle: 'Project & workspace task list',
    route: '/apps/tasks',
    asset: 'checklist',
    symbol: 'checklist',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 3,
    breadcrumbTitle: 'Apps / Tasks',
  },
  {
    id: 'todo',
    name: 'To-Do',
    subtitle: 'My To-Do & daily priorities',
    route: '/apps/todo',
    asset: 'clipboard',
    symbol: 'checkmark.square',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 4,
    breadcrumbTitle: 'Apps / To-Do',
  },
  {
    id: 'mail',
    name: 'Mail',
    subtitle: 'Workspace inbox & email accounts',
    route: '/apps/mail',
    asset: 'terms',
    symbol: 'envelope',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 5,
    breadcrumbTitle: 'Apps / Mail',
  },
  {
    id: 'reminders',
    name: 'Alerts',
    subtitle: 'Due-date & policy reminders',
    route: '/apps/reminders',
    asset: 'notification',
    symbol: 'bell.badge',
    portalEligibility: ['hr', 'me', 'manager', 'shared'],
    priority: 6,
    breadcrumbTitle: 'Apps / Alerts',
  },
];

/**
 * Web routes intentionally designated as desktop-only rich editors, bulk CSV imports,
 * or raw hardware configuration with explicit web-portal handover.
 */
export const WEB_FALLBACK_ROUTES: readonly WebFallbackDescriptor[] = [
  {
    id: 'bulk-import-employees',
    title: 'Bulk Employee CSV Importer',
    webRoute: '/hr/employees/import',
    reason: 'Multi-column CSV mapping and batch validation require desktop spreadsheet view.',
  },
  {
    id: 'certificate-canvas-designer',
    title: 'Certificate Canvas Designer',
    webRoute: '/hr/organization/certificate-designer/[templateId]',
    reason: 'Free-form visual drag-and-drop canvas coordinates are desktop-optimized.',
  },
  {
    id: 'rich-template-builders',
    title: 'Document, Contract & Offer Rich Editors',
    webRoute: '/hr/documents/templates/create',
    reason: 'Rich HTML variable token authoring uses full desktop editor; viewing & issuance are native on mobile.',
  },
  {
    id: 'biometric-hardware-setup',
    title: 'Biometric Hardware IP/SDK Config',
    webRoute: '/hr/attendance/devices',
    reason: 'LAN hardware device firmware/port setup runs via desktop admin portal.',
  },
  {
    id: 'payroll-ledger-setup',
    title: 'Payroll Tax & GL Rules Setup',
    webRoute: '/hr/payroll/setup',
    reason: 'Initial chart-of-accounts & statutory rule mapping requires desktop admin setup.',
  },
];

export function resolveMobileCommonApps(
  user: UserSession | null | undefined,
  portal: MobilePortalScope = 'me'
): MobileCommonAppEntry[] {
  if (!user || isSuperAdminUser(user) || !user.tenantId) return [];
  return MOBILE_COMMON_APPS_REGISTRY
    .filter((app) => app.portalEligibility.includes(portal))
    .filter((app) => {
      if (app.coreModule && !isCoreModuleEnabled(user, app.coreModule)) return false;
      if (app.addonSlug && !isAddonEnabled(user, app.addonSlug)) return false;
      if (app.requiredPermission && !hasPermission(user, app.requiredPermission)) return false;
      if (app.anyPermissions && !hasAnyPermission(user, app.anyPermissions)) return false;
      return true;
    })
    .sort((a, b) => a.priority - b.priority);
}

/**
 * Unified Mobile Screen Route Guard matching Web CommonAppRouteGuard & WorkspaceShell guards.
 * Covers /hr/*, /hr/payroll/*, /hr/settings/roles, /ess/*, and /apps/* deep links & direct navigation.
 */
export function evaluateMobileRouteAccess(
  pathname: string,
  user: UserSession | null | undefined,
  manifest?: MobileBootstrapManifest | null
): { allowed: boolean; reason?: string } {
  if (!user || isSuperAdminUser(user)) {
    return { allowed: false, reason: 'Super Admin accounts cannot access mobile workspace routes.' };
  }

  const clean = String(pathname || '').split('?')[0].replace(/\/+$/, '') || '/';

  if (clean.startsWith('/hr')) {
    if (clean === '/hr/settings/roles') {
      if (!isWorkspaceAdmin(user) && !hasPermission(user, 'tenant.roles.view')) {
        return { allowed: false, reason: 'Workspace Admin or tenant.roles.view permission required.' };
      }
      return { allowed: true };
    }
    if (!isHrUser(user) && !(clean === '/hr/timesheets' && isManagerUser(user))) {
      return { allowed: false, reason: 'HR workspace permission required.' };
    }
    if (clean.startsWith('/hr/payroll')) {
      if (!canAccessHrModule(user, 'payroll')) {
        return { allowed: false, reason: 'Missing payroll permission or denied by policy.' };
      }
      return { allowed: true };
    }
    if (clean.startsWith('/hr/settings') || clean.startsWith('/hr/organization')) {
      if (!canAccessHrModule(user, 'organization')) {
        return { allowed: false, reason: 'Missing organization administration permission.' };
      }
      return { allowed: true };
    }
    if (clean.startsWith('/hr/employees')) {
      if (!canAccessHrModule(user, 'employees')) {
        return { allowed: false, reason: 'Missing HR employee directory permission.' };
      }
      return { allowed: true };
    }
    if (clean === '/hr/timesheets') {
      if (!canAccessHrModule(user, 'timesheets') && !isManagerUser(user)) {
        return { allowed: false, reason: 'Missing timesheet approval permission.' };
      }
      return { allowed: true };
    }
    const modMatch = clean.match(/^\/hr\/([a-z0-9-]+)$/);
    if (modMatch) {
      const modKey = modMatch[1] as HrMobileModuleKey;
      if (!canAccessHrModule(user, modKey)) {
        return { allowed: false, reason: 'Missing HR permission or add-on entitlement for this module.' };
      }
    }
    return { allowed: true };
  }

  if (clean.startsWith('/ess/')) {
    const modKey = clean.replace('/ess/', '').split('/')[0];
    if (modKey === 'manager-hub' && !isManagerUser(user)) {
      return { allowed: false, reason: 'Manager or supervisor role required.' };
    }
    if (modKey !== 'payslip' && !canAccessEssModule(user, modKey as EssMobileModuleKey)) {
      return { allowed: false, reason: 'This optional add-on is not enabled for your organization.' };
    }
    return { allowed: true };
  }

  if (clean.startsWith('/apps/')) {
    const appSeg = clean.replace('/apps/', '').split('/')[0];
    if (appSeg === 'projects') {
      if (!canAccessSuperAppModule(user, 'projects', manifest)) {
        return { allowed: false, reason: 'Projects module is not enabled or permitted for this user.' };
      }
    } else if (appSeg === 'leads') {
      if (!canAccessSuperAppModule(user, 'leads', manifest)) {
        return { allowed: false, reason: 'CRM Leads module is not enabled or permitted for this user.' };
      }
    } else if (appSeg === 'sales') {
      if (!canAccessSuperAppModule(user, 'sales', manifest)) {
        return { allowed: false, reason: 'Field Sales / Commerce module is not enabled or permitted for this user.' };
      }
    } else if (appSeg === 'tickets' || appSeg === 'ticket-detail') {
      if (!canAccessSuperAppModule(user, 'tickets', manifest)) {
        return { allowed: false, reason: 'Support Tickets module is not enabled or permitted for this user.' };
      }
    } else {
      const portalScope: MobilePortalScope = isHrUser(user) ? 'hr' : isManagerUser(user) ? 'manager' : 'me';
      const commonApps = resolveMobileCommonApps(user, portalScope);
      const commonIds = new Set(commonApps.map((a) => String(a.id)));
      if (appSeg === 'mail' || appSeg === 'chat' || appSeg === 'calendar' || appSeg === 'tasks' || appSeg === 'todo' || appSeg === 'reminders') {
        if (!commonIds.has(appSeg)) {
          return { allowed: false, reason: `Common App "${appSeg}" is unavailable in your current tenant context.` };
        }
      }
    }
    return { allowed: true };
  }

  return { allowed: true };
}
