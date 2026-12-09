import { getApiBaseUrl, getWebAppBaseUrl } from '@/services/env';

const ABSOLUTE_URI_PATTERN = /^(https?:\/\/|data:|file:\/\/|content:\/\/)/i;
const WEB_STATIC_PREFIXES = ['/ui-assets/', '/images/', '/assets/'];
const PLACEHOLDER_PATHS = new Set(['/favicon.webp', 'favicon.webp', 'null', 'undefined']);

const TOP_LEVEL_AVATAR_KEYS = [
  'avatarUrl',
  'avatar',
  'senderAvatar',
  'senderAvatarUrl',
  'contactAvatarUrl',
  'callerAvatarUrl',
  'callerAvatar',
  'receiverAvatarUrl',
  'profileImage',
  'photoUrl',
  'image',
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Normalizes backend media/avatar paths into absolute URIs suitable for expo-image.
 * Preserves absolute http(s)/data/file/content URIs and rejects known broken placeholders.
 */
export function resolveMediaUrl(rawUrl?: string | null): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_PATHS.has(lower) || lower.endsWith('/favicon.webp')) {
    return null;
  }

  if (ABSOLUTE_URI_PATTERN.test(trimmed)) {
    // Rewrite static web assets mistakenly pointing at backend :4000 to the web origin
    if (/^https?:\/\/[^/]+:4000\/(ui-assets|images)\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        const webBase = getWebAppBaseUrl().replace(/\/+$/, '');
        return `${webBase}${parsed.pathname}${parsed.search}`;
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }

  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const isWebStatic = WEB_STATIC_PREFIXES.some((prefix) => normalizedPath.toLowerCase().startsWith(prefix));
  const base = (isWebStatic ? getWebAppBaseUrl() : getApiBaseUrl()).replace(/\/+$/, '');
  if (!base) return null;

  return `${base}${normalizedPath}`;
}

/**
 * Extracts and resolves the first valid avatar URL from heterogeneous backend payloads.
 */
export function extractAvatarUrl(
  record: Record<string, unknown> | object | null | undefined
): string | null {
  const root = asRecord(record);
  if (!root) return null;

  const candidates: unknown[] = [];

  for (const key of TOP_LEVEL_AVATAR_KEYS) {
    candidates.push(root[key]);
  }

  const profile = asRecord(root.profile);
  const user = asRecord(root.user);
  const userProfile = user ? asRecord(user.profile) : null;
  const sender = asRecord(root.sender);
  const employee = asRecord(root.employee);
  const employeeProfile = employee ? asRecord(employee.profile) : null;
  const employeeUser = employee ? asRecord(employee.user) : null;
  const requester = asRecord(root.requester);

  if (profile) candidates.push(profile.avatarUrl, profile.avatar, profile.photoUrl);
  if (user) candidates.push(user.avatarUrl, user.avatar);
  if (userProfile) candidates.push(userProfile.avatarUrl, userProfile.avatar);
  if (sender) candidates.push(sender.avatarUrl, sender.avatar);
  if (employee) candidates.push(employee.avatarUrl, employee.avatar, employee.photoUrl);
  if (employeeProfile) candidates.push(employeeProfile.avatarUrl);
  if (employeeUser) candidates.push(employeeUser.avatarUrl);
  if (requester) candidates.push(requester.avatarUrl, requester.avatar);
  candidates.push(root.requesterAvatarUrl);

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      const resolved = resolveMediaUrl(candidate);
      if (resolved) return resolved;
    }
  }

  return null;
}

/**
 * Produces deterministic 1-2 character initials from a display name.
 */
export function getInitials(name?: string | null): string {
  if (typeof name !== 'string') return '';
  const parts = name
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/^[^A-Za-z0-9\p{L}\p{N}]+/u, ''))
    .filter(Boolean);

  if (parts.length === 0) return '';
  if (parts.length === 1) {
    return Array.from(parts[0])[0]?.toUpperCase() || '';
  }

  const first = Array.from(parts[0])[0] || '';
  const last = Array.from(parts[parts.length - 1])[0] || '';
  return `${first}${last}`.toUpperCase();
}
