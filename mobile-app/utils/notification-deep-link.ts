import type { MobileBootstrapManifest, UserSession } from '@/store/app-store';
import { resolveCalendarDeepLink } from '@/utils/calendar';
import { evaluateMobileRouteAccess } from '@/utils/navigation-registry';
import { isHrUser, isSuperAdminUser } from '@/utils/roles';

export interface AuthorizedDeepLinkResult {
  allowed: boolean;
  route: string;
  reason?: string;
}

const DEFAULT_FALLBACK_ROUTE = '/ess/notifications';
const DANGEROUS_SCHEME_RE = /^\s*(javascript|vbscript|data|blob|file|about):/i;

function normalizeInputToAppPath(rawUrl: string): { path: string | null; reason?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { path: null, reason: 'empty_url' };
  }

  if (/[\r\n\0]/.test(trimmed) || /^\/\\/.test(trimmed) || trimmed.startsWith('\\')) {
    return { path: null, reason: 'invalid_characters' };
  }

  if (DANGEROUS_SCHEME_RE.test(trimmed)) {
    return { path: null, reason: 'dangerous_scheme' };
  }

  if (trimmed.startsWith('//')) {
    return { path: null, reason: 'protocol_relative_blocked' };
  }

  // Allow custom app scheme (masterhrms:///path or masterhrms://path)
  if (/^masterhrms:\/\//i.test(trimmed)) {
    const stripped = trimmed.replace(/^masterhrms:\/\//i, '');
    const normalized = stripped.startsWith('/') ? stripped : `/${stripped}`;
    if (normalized.startsWith('//')) {
      return { path: null, reason: 'protocol_relative_blocked' };
    }
    return { path: normalized };
  }

  // Reject untrusted external http(s):// or unknown schemes inside mobile deep-link router
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return { path: null, reason: 'untrusted_external_scheme' };
  }

  if (!trimmed.startsWith('/')) {
    return { path: null, reason: 'non_relative_path' };
  }

  return { path: trimmed };
}

function translateWebRouteToMobile(pathWithQuery: string, canUseHrRoutes: boolean): string {
  const resolvedCal = resolveCalendarDeepLink(pathWithQuery, canUseHrRoutes);
  const [pathname, queryStr = ''] = resolvedCal.split('?');
  const lower = pathname.toLowerCase();
  const suffix = queryStr ? `?${queryStr}` : '';

  if (lower === '/me/notifications' || lower === '/notifications') {
    return `/ess/notifications${suffix}`;
  }
  if (lower === '/hr/notifications') {
    return '/ess/notifications';
  }
  if (lower.startsWith('/projects')) {
    const sp = new URLSearchParams(queryStr);
    const pid = sp.get('project');
    const tab = sp.get('tab');
    return pid
      ? `/apps/projects/${encodeURIComponent(pid)}${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`
      : '/apps/projects';
  }
  if (
    lower.startsWith('/project-dashboard') ||
    lower.startsWith('/milestones') ||
    lower.startsWith('/resource-allocation')
  ) {
    return '/apps/projects';
  }
  if (lower.startsWith('/timesheets') || lower.startsWith('/hr/attendance/timesheets')) {
    return canUseHrRoutes ? '/hr/timesheets' : '/ess/timesheet';
  }
  if (lower.startsWith('/me/payroll')) {
    return '/ess/payroll';
  }
  if (lower.startsWith('/me/leave')) {
    return '/ess/leave';
  }
  if (lower.startsWith('/me/attendance')) {
    return '/ess/timesheet';
  }
  if (lower.startsWith('/me/documents')) {
    return '/ess/documents';
  }
  if (lower.startsWith('/me/expenses')) {
    return '/ess/expenses';
  }
  if (
    lower === '/manager-hub' ||
    lower.startsWith('/manager-hub/') ||
    lower === '/me/team/hub' ||
    lower.startsWith('/me/team/hub/') ||
    lower === '/me/approvals' ||
    lower.startsWith('/me/approvals/')
  ) {
    return '/ess/manager-hub';
  }
  if (lower === '/me/team' || lower.startsWith('/me/team/')) {
    return '/ess/manager-hub?tab=team';
  }
  if (lower.startsWith('/me/leave/team-calendar')) {
    return '/ess/leave';
  }
  if (lower.startsWith('/me/performance')) {
    return '/ess/performance';
  }
  if (lower === '/hr/approvals' || lower.startsWith('/hr/approvals/')) {
    return canUseHrRoutes ? '/hr/approvals' : '/ess/manager-hub';
  }
  if (lower.startsWith('/me/chat')) {
    return resolvedCal.replace(/^\/me\/chat/i, '/chat');
  }

  return resolvedCal;
}

/**
 * Authoritative Mobile Notification Deep-Link Guard (P1-NOTIF-006 / GAP-M042):
 * 1. Validates `tenantContext` against `user.tenantId` (rejects cross-tenant deep links).
 * 2. Rejects dangerous / untrusted external schemes (`javascript:`, `data:`, `http(s)://`, `//`).
 * 3. Rejects `/super/*` routes (Super Admin is strictly prohibited on mobile).
 * 4. Evaluates `evaluateMobileRouteAccess` + `activeWorkspaceMode` for `/hr/*`, `/ess/*`, `/apps/*`,
 *    blocking ESS employees from HR routes and falling back cleanly to `/ess/notifications`.
 */
export function resolveAuthorizedMobileDeepLink(
  rawUrl: string | null | undefined,
  tenantContext: string | null | undefined,
  user: UserSession | null | undefined,
  activeWorkspaceMode?: 'ess' | 'hr' | string | null,
  manifest?: MobileBootstrapManifest | null
): AuthorizedDeepLinkResult {
  if (!user || isSuperAdminUser(user)) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: 'unauthenticated_or_super_admin',
    };
  }

  // 1. Strict tenant isolation check
  const cleanTenantCtx = typeof tenantContext === 'string' ? tenantContext.trim() : '';
  if (cleanTenantCtx && user.tenantId && cleanTenantCtx !== user.tenantId) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: 'cross_tenant_deep_link_blocked',
    };
  }

  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: 'empty_url',
    };
  }

  // 2. Scheme & path syntax validation
  const normalized = normalizeInputToAppPath(rawUrl);
  if (!normalized.path) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: normalized.reason || 'invalid_url',
    };
  }

  // 3. Super Admin routes are strictly blocked on mobile
  const rawBaseLower = normalized.path.split('?')[0].toLowerCase();
  if (rawBaseLower === '/super' || rawBaseLower.startsWith('/super/')) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: 'super_route_blocked',
    };
  }

  const canUseHrRoutes = activeWorkspaceMode === 'hr' && isHrUser(user);
  const translated = translateWebRouteToMobile(normalized.path, canUseHrRoutes);
  const basePath = translated.split('?')[0];
  const baseLower = basePath.toLowerCase();

  if (baseLower === '/super' || baseLower.startsWith('/super/')) {
    return {
      allowed: false,
      route: DEFAULT_FALLBACK_ROUTE,
      reason: 'super_route_blocked',
    };
  }

  // 4. Enforce HR portal mode + RBAC route access
  if (baseLower === '/hr' || baseLower.startsWith('/hr/')) {
    if (!canUseHrRoutes) {
      return {
        allowed: false,
        route: DEFAULT_FALLBACK_ROUTE,
        reason: 'hr_route_requires_hr_role_and_mode',
      };
    }
    const verdict = evaluateMobileRouteAccess(basePath, user, manifest);
    if (!verdict.allowed) {
      return {
        allowed: false,
        route: DEFAULT_FALLBACK_ROUTE,
        reason: verdict.reason || 'hr_route_rbac_denied',
      };
    }
  } else if (baseLower.startsWith('/ess/') || baseLower.startsWith('/apps/')) {
    const verdict = evaluateMobileRouteAccess(basePath, user, manifest);
    if (!verdict.allowed) {
      return {
        allowed: false,
        route: DEFAULT_FALLBACK_ROUTE,
        reason: verdict.reason || 'route_rbac_denied',
      };
    }
  }

  return {
    allowed: true,
    route: translated,
  };
}
