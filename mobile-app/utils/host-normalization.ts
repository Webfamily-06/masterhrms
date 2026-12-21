import type { UserSession } from '@/store/app-store';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const PRODUCTION_API_ORIGIN = 'https://www.masterhrms.com';
export const DEFAULT_BACKEND_PORT = 4000;
export const DEFAULT_WEB_PORT = 3000;

export const LOCAL_LOOPBACK_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;
export const PRIVATE_LAN_PATTERN =
  /^https?:\/\/(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?(\/|$)/i;
export const IPV4_HOST_PATTERN =
  /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

export function normalizeApiOrigin(url: unknown): string {
  if (typeof url !== 'string') return '';
  let cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (cleaned.toLowerCase().endsWith('/api/v1')) cleaned = cleaned.slice(0, -7);
  else if (cleaned.toLowerCase().endsWith('/api')) cleaned = cleaned.slice(0, -4);
  return cleaned.replace(/\/+$/, '');
}

export function extractHostFromDevUri(
  rawUri?: string | null,
  platformOs: string = 'ios'
): string | null {
  if (!rawUri || typeof rawUri !== 'string') return null;
  const trimmed = rawUri.trim();
  if (!trimmed) return null;
  const withoutScheme = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const hostPort = withoutScheme.split('/')[0] || '';
  const host = hostPort.split(':')[0]?.trim() || '';
  if (!host) return null;
  if (IPV4_HOST_PATTERN.test(host)) return host;
  if (host === 'localhost' || host === '127.0.0.1') {
    return platformOs === 'android' ? '10.0.2.2' : '127.0.0.1';
  }
  return null;
}

export function isLocalLoopbackOrigin(url: string): boolean {
  return LOCAL_LOOPBACK_PATTERN.test(normalizeApiOrigin(url));
}

export function isPrivateLanOrigin(url: string): boolean {
  return PRIVATE_LAN_PATTERN.test(normalizeApiOrigin(url));
}

export const ALLOWED_PRODUCTION_API_ROOT_DOMAIN = 'masterhrms.com';

export function isAllowedRuntimeApiOriginForEnv(
  url: unknown,
  env: AppEnvironment,
  extraAllowedHosts?: string[]
): boolean {
  const normalized = normalizeApiOrigin(url);
  if (!normalized) return false;
  if (env === 'production') {
    if (
      !/^https:\/\//i.test(normalized) ||
      LOCAL_LOOPBACK_PATTERN.test(normalized) ||
      PRIVATE_LAN_PATTERN.test(normalized)
    ) {
      return false;
    }
    try {
      const parsed = new URL(normalized);
      const host = parsed.hostname.toLowerCase();
      if (
        host === ALLOWED_PRODUCTION_API_ROOT_DOMAIN ||
        host.endsWith(`.${ALLOWED_PRODUCTION_API_ROOT_DOMAIN}`)
      ) {
        return true;
      }
      const envHosts = (
        extraAllowedHosts ??
        (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_ALLOWED_API_HOSTS
          ? process.env.EXPO_PUBLIC_ALLOWED_API_HOSTS.split(',')
          : [])
      )
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      return envHosts.some((allowed) =>
        allowed.startsWith('.')
          ? host.endsWith(allowed)
          : host === allowed
      );
    } catch {
      return false;
    }
  }
  return /^https?:\/\//i.test(normalized);
}

export function swapStaleLanHostWithLiveHost(
  url: string,
  liveHost: string | null,
  fallbackPort: number = DEFAULT_BACKEND_PORT
): string {
  if (!PRIVATE_LAN_PATTERN.test(url)) return url;
  if (!liveHost) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== liveHost) {
      const port = parsed.port || String(fallbackPort);
      return `${parsed.protocol}//${liveHost}:${port}`;
    }
  } catch {
    return `http://${liveHost}:${fallbackPort}`;
  }
  return url;
}

export function shouldClearPersistedRuntimeOrigin(
  savedUrl: string,
  env: AppEnvironment,
  liveDevIp: string | null
): boolean {
  const normalized = normalizeApiOrigin(savedUrl);
  if (!isAllowedRuntimeApiOriginForEnv(normalized, env)) return true;
  if (LOCAL_LOOPBACK_PATTERN.test(normalized)) return true;
  if (
    env === 'development' &&
    PRIVATE_LAN_PATTERN.test(normalized) &&
    Boolean(liveDevIp) &&
    !normalized.includes(`//${liveDevIp}`)
  ) {
    return true;
  }
  return false;
}

/**
 * Normalizes a tenant workspace slug entered by a user (supports plain slugs,
 * uppercase/whitespace inputs, or full tenant URLs like `https://acme.masterhrms.com`).
 */
export function normalizeTenantSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return '';

  // Strip protocol if a full workspace URL was pasted
  cleaned = cleaned.replace(/^https?:\/\//i, '');
  // Strip path/query/hash
  cleaned = cleaned.split(/[/?#]/)[0] || '';
  // Strip port if any
  cleaned = cleaned.split(':')[0] || '';
  // If user pasted `<slug>.masterhrms.com`, extract the subdomain label
  const domainMatch = /^([a-z0-9-]+)\.masterhrms\.com$/i.exec(cleaned);
  if (domainMatch?.[1] && domainMatch[1] !== 'www' && domainMatch[1] !== 'api') {
    cleaned = domainMatch[1];
  }

  return cleaned.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '');
}

/**
 * Maps heterogeneous backend login / `/auth/me` payloads into a canonical `UserSession`.
 */
export function mapLoginUserPayload(
  raw: Record<string, unknown>,
  fallbackEmail: string
): UserSession {
  const u = (raw.user as Record<string, unknown>) || {};
  const p = (u.profile as Record<string, unknown>) || {};
  const roles = Array.isArray(raw.roles)
    ? raw.roles.map(String)
    : Array.isArray(u.roles)
      ? u.roles.map(String)
      : ['employee'];

  return {
    id: String(u.id || ''),
    email: String(u.email || fallbackEmail).trim(),
    fullName: String(
      u.fullName ||
        u.name ||
        p.fullName ||
        p.full_name ||
        fallbackEmail.split('@')[0] ||
        'Employee'
    ),
    employeeCode: String(p.employeeCode || ''),
    designation: String(u.designation || p.designation || 'Employee'),
    department: String(p.department || ''),
    managerName: String(p.managerName || ''),
    phone: String(p.phone || ''),
    avatarUrl:
      typeof p.avatarUrl === 'string'
        ? p.avatarUrl
        : typeof u.avatarUrl === 'string'
          ? u.avatarUrl
          : null,
    tenantId:
      typeof u.tenantId === 'string'
        ? u.tenantId
        : typeof p.tenantId === 'string'
          ? p.tenantId
          : typeof raw.tenantId === 'string'
            ? raw.tenantId
            : null,
    roles,
  };
}
