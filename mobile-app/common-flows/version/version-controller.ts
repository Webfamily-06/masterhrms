import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import { apiRequest } from '@/services/api';

export type VersionDecision =
  | 'latest'
  | 'optional_update'
  | 'version_deprecated'
  | 'force_update'
  | 'minimum_version_block';

export interface PlatformVersionPolicy {
  platform: 'android' | 'ios' | 'web';
  latestVersion: string;
  minimumSupportedVersion: string;
  recommendedVersion: string;
  forceUpdate: boolean;
  deprecatedVersions: string[];
  releaseNotes: string[];
  storeUrl: string;
  androidPackageId?: string;
  updateDeadline: string | null;
  rolloutPercentage: number;
  policyUpdatedAt: string;
}

export interface VersionEvaluation {
  decision: VersionDecision;
  blocking: boolean;
  currentVersion: string;
  policy: PlatformVersionPolicy | null;
  message: string;
  fallbackUsed?: boolean;
}

export function getInstalledAppVersion(): string {
  return Constants.expoConfig?.version || '2.0.6';
}

export function getClientPlatform(): 'android' | 'ios' | 'web' {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  return 'web';
}

/**
 * Semantic version parser — NEVER compare version strings lexicographically.
 */
export function parseSemver(raw?: string | null): [number, number, number] | null {
  if (!raw) return null;
  const m = String(raw).trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Fetches server-defined version policy and evaluates the installed client version.
 * Safe fallback: if version API is temporarily unreachable, NEVER permanently locks out users.
 */
export async function checkVersionPolicy(): Promise<VersionEvaluation> {
  const currentVersion = getInstalledAppVersion();
  const platform = getClientPlatform();
  try {
    const res = await apiRequest<{ data?: VersionEvaluation } & Partial<VersionEvaluation>>(
      `/api/v1/public/version-policy?platform=${encodeURIComponent(platform)}&currentVersion=${encodeURIComponent(currentVersion)}`,
      { skipAuth: true, timeoutMs: 8000 }
    );
    const data = (res?.data || res) as VersionEvaluation;
    if (data && data.decision) {
      return {
        ...data,
        currentVersion: data.currentVersion || currentVersion,
      };
    }
  } catch {
    // Documented safe fallback on transient network failure — never brick active users
  }
  return {
    decision: 'latest',
    blocking: false,
    currentVersion,
    policy: null,
    message: 'Version check deferred (offline or policy endpoint temporarily unreachable).',
    fallbackUsed: true,
  };
}

/**
 * Platform-specific store redirect adapter.
 * - Android: attempts Play Store `market://details?id=...` then HTTPS Play Store fallback.
 * - iOS: opens configured App Store URL.
 * - Web: performs guarded reload (max 1 per version per session to prevent infinite reload loops).
 * Returns `{ opened: false, storeUnavailable: true }` when no store handler can open.
 */
export async function openPlatformStore(policy?: PlatformVersionPolicy | null): Promise<{
  opened: boolean;
  storeUnavailable: boolean;
  reason?: string;
}> {
  const platform = getClientPlatform();

  if (platform === 'web') {
    try {
      const targetVersion = policy?.latestVersion || 'latest';
      const guardKey = `mhrms_web_reloaded_${targetVersion}`;
      if (typeof window !== 'undefined') {
        if (window.sessionStorage.getItem(guardKey) === '1') {
          return {
            opened: false,
            storeUnavailable: false,
            reason: 'Already refreshed for this release in this session.',
          };
        }
        window.sessionStorage.setItem(guardKey, '1');
        window.location.reload();
        return { opened: true, storeUnavailable: false };
      }
    } catch {
      return { opened: false, storeUnavailable: true, reason: 'Unable to reload browser tab.' };
    }
    return { opened: false, storeUnavailable: true };
  }

  if (platform === 'android') {
    const pkg = policy?.androidPackageId || 'com.masterhrms.app';
    const marketUri = `market://details?id=${encodeURIComponent(pkg)}`;
    const httpsFallback =
      policy?.storeUrl || `https://play.google.com/store/apps/details?id=${encodeURIComponent(pkg)}`;

    try {
      if (await Linking.canOpenURL(marketUri)) {
        await Linking.openURL(marketUri);
        return { opened: true, storeUnavailable: false };
      }
    } catch {
      // Fall through to HTTPS Play Store URL
    }

    try {
      if (await Linking.canOpenURL(httpsFallback)) {
        await Linking.openURL(httpsFallback);
        return { opened: true, storeUnavailable: false };
      }
    } catch {
      // Store unavailable
    }
    return {
      opened: false,
      storeUnavailable: true,
      reason: 'Google Play Store is unavailable on this device.',
    };
  }

  // iOS App Store
  const iosUrl = policy?.storeUrl || 'https://apps.apple.com/app/master-hrms/id6740000000';
  try {
    if (await Linking.canOpenURL(iosUrl)) {
      await Linking.openURL(iosUrl);
      return { opened: true, storeUnavailable: false };
    }
  } catch {
    // Store unavailable
  }
  return {
    opened: false,
    storeUnavailable: true,
    reason: 'Apple App Store could not be opened on this device.',
  };
}
