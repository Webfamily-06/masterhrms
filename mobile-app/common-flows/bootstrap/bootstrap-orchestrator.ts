import { apiRequest, ApiError } from '@/services/api';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { isSuperAdminRoles } from '@/utils/roles';
import {
  checkVersionPolicy,
  getClientPlatform,
  getInstalledAppVersion,
  type VersionEvaluation,
} from '@/common-flows/version/version-controller';

export interface UnifiedBootstrapPayload {
  serverTimeUtc: string;
  version: VersionEvaluation;
  maintenance: {
    active: boolean;
    scheduled: boolean;
    status: string;
    message: string | null;
    startTime: string | null;
    endTime: string | null;
    supportEmail: string;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    currency: string;
    logoUrl: string | null;
    status: string;
  } | null;
  subscription: {
    status: string;
    lifecycle: string;
    planId: string | null;
    planName: string;
    currentPeriodEnd: string | null;
    trialEndsAt: string | null;
    daysUntilExpiry: number | null;
  };
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
  roles: string[];
  workspaceRole: string | null;
  permissions: string[];
  coreModules: string[];
  activeAddons: string[];
  featureFlags: Record<string, boolean>;
}

export type BootstrapOutcome =
  | { status: 'ready'; version: VersionEvaluation; subscriptionLifecycle: string; featureFlags: Record<string, boolean> }
  | { status: 'offline' }
  | { status: 'unauthenticated' }
  | { status: 'blocked'; mode: string; message?: string; version?: VersionEvaluation }
  | { status: 'error'; mode: 'config_failure' | 'session_expired' | 'tenant_invalid'; message: string };

let inFlightBootstrap: Promise<BootstrapOutcome> | null = null;

/**
 * Race-condition-safe 13-step Common Bootstrap Orchestrator:
 * 1. Version Policy (semver) -> Force Update / Min Version Block
 * 2. Maintenance Policy -> Full Maintenance Screen
 * 3. Session Validation -> Token/Auth check
 * 4. Tenant Resolution -> Valid active tenant check
 * 5. Subscription Validation -> Server-authoritative lifecycle
 * 6. Role, Permission & Feature Flag loading with safe fallback
 */
export async function runCommonBootstrap(): Promise<BootstrapOutcome> {
  if (inFlightBootstrap) return inFlightBootstrap;

  inFlightBootstrap = (async (): Promise<BootstrapOutcome> => {
    const state = useAppStore.getState();
    if (!state.isOnline) {
      return { status: 'offline' };
    }

    // Step 1: Version Policy (runs even before login)
    const versionEval = await checkVersionPolicy();
    if (versionEval.blocking) {
      return {
        status: 'blocked',
        mode: versionEval.decision,
        message: versionEval.message,
        version: versionEval,
      };
    }

    if (!state.token) {
      return { status: 'unauthenticated' };
    }

    // Step 2–6: Unified server bootstrap + existing auth/me & mobile bootstrap hydration
    const platform = getClientPlatform();
    const currentVersion = getInstalledAppVersion();
    try {
      const [commonRes, meRes, mobileBootRes] = await Promise.allSettled([
        apiRequest<{ data?: UnifiedBootstrapPayload }>(
          `/api/v1/common/bootstrap?platform=${encodeURIComponent(platform)}&currentVersion=${encodeURIComponent(currentVersion)}`,
          { timeoutMs: 15000 }
        ),
        hrmsApi.getAuthMe(),
        hrmsApi.getMobileBootstrap(),
      ]);

      // Check fatal server-side blocks first
      if (commonRes.status === 'rejected' && commonRes.reason instanceof ApiError) {
        const err = commonRes.reason;
        if (err.code === 'SUPER_ADMIN_MOBILE_ACCESS_DENIED') {
          await state.signOut();
          return { status: 'blocked', mode: 'super_admin_blocked', message: err.message };
        }
        if (err.code === 'TENANT_CONTEXT_INVALID') {
          return { status: 'error', mode: 'tenant_invalid', message: err.message };
        }
        if (err.status === 401) {
          return { status: 'error', mode: 'session_expired', message: 'Your session expired. Please sign in again.' };
        }
        if (err.status === 402) {
          return { status: 'blocked', mode: 'subscription', message: err.message };
        }
        if (err.status === 503) {
          return { status: 'blocked', mode: 'maintenance', message: err.message };
        }
      }

      if (meRes.status === 'fulfilled') {
        if (isSuperAdminRoles(meRes.value.roles)) {
          await state.signOut();
          return { status: 'blocked', mode: 'super_admin_blocked' };
        }
        await state.mergeAuthMe(meRes.value);
      } else if (meRes.reason instanceof ApiError) {
        const err = meRes.reason;
        if (err.status === 401) {
          return { status: 'error', mode: 'session_expired', message: 'Your session expired. Please sign in again.' };
        }
        if (err.status === 402) {
          return { status: 'blocked', mode: 'subscription', message: err.message };
        }
        if (err.status === 503) {
          return { status: 'blocked', mode: 'maintenance', message: err.message };
        }
      }

      if (mobileBootRes.status === 'fulfilled') {
        await state.setMobileBootstrap(mobileBootRes.value);
      }

      const commonData = commonRes.status === 'fulfilled' ? commonRes.value?.data : undefined;
      if (commonData?.maintenance?.active) {
        return {
          status: 'blocked',
          mode: 'maintenance',
          message: commonData.maintenance.message || undefined,
        };
      }

      const subLifecycle = commonData?.subscription?.lifecycle || 'active';
      if (subLifecycle === 'suspended' || subLifecycle === 'expired' || subLifecycle === 'trial_expired') {
        return {
          status: 'blocked',
          mode: 'subscription',
          message: `Your organization subscription status is ${subLifecycle.replace(/_/g, ' ')}. Contact your administrator to renew.`,
        };
      }

      // Fail closed if any essential bootstrap dependency (identity, tenant, permission/entitlement manifest) rejected
      if (
        commonRes.status !== 'fulfilled' ||
        meRes.status !== 'fulfilled' ||
        mobileBootRes.status !== 'fulfilled'
      ) {
        return {
          status: 'error',
          mode: 'config_failure',
          message:
            'Unable to verify complete workspace identity, permissions, and entitlements from the server. Retry or use Offline Mode.',
        };
      }

      return {
        status: 'ready',
        version: commonData?.version || versionEval,
        subscriptionLifecycle: subLifecycle,
        featureFlags: commonData?.featureFlags || {},
      };
    } catch (err: unknown) {
      return {
        status: 'error',
        mode: 'config_failure',
        message: err instanceof Error ? err.message : 'Workspace bootstrap failed.',
      };
    }
  })().finally(() => {
    inFlightBootstrap = null;
  });

  return inFlightBootstrap;
}
