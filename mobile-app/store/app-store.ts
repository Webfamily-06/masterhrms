import { create } from 'zustand';
import { resetObservedPermissionVersion } from '@/services/api';
import { hydrateRuntimeApiOrigin } from '@/services/env';
import { revokeDevicePushToken } from '@/services/push-notifications';
import { clearAllQueryCaches, registerQueryScopeResolver } from '@/services/query-client';
import {
  deleteSecureItem,
  getJsonItem,
  getSecureItem,
  removeItem,
  setJsonItem,
  setSecureItem,
  STORAGE_KEYS,
} from '@/services/storage';
import { ThemeMode } from '@/theme/tokens';
import { isHrUser, isSuperAdminUser } from '@/utils/roles';
import { resolveDeviceTimeZone } from '@/utils/calendar';
import {
  DEFAULT_MAX_OFFLINE_PUNCH_QUEUE,
  dedupeOfflinePunchQueue,
  enqueueOfflinePunch,
} from '@/utils/offline-punch-queue';

export interface WorkspaceRoleSummary {
  id?: string;
  name?: string;
  description?: string | null;
  isActive?: boolean;
  isSystem?: boolean;
}

export interface CoreModuleEntitlement {
  key: string;
  label?: string;
  effectiveEnabled?: boolean;
}

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  employeeCode: string;
  designation: string;
  department: string;
  managerName: string;
  phone: string;
  avatarUrl?: string | null;
  tenantId?: string | null;
  roles: string[];
  workspaceRole?: WorkspaceRoleSummary | null;
  permissions?: string[];
  deniedPermissions?: string[];
  permissionScopes?: Record<string, string>;
  permissionVersion?: number;
  coreModules?: CoreModuleEntitlement[];
  enabledModules?: string[];
  activeAddons?: string[];
  allowedDashboards?: string[];
  authContextHydrated?: boolean;
}

export interface TenantInfo {
  resolved: boolean;
  id?: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  primaryColor?: string;
  timezone?: string;
}

export type WorkspaceMode = 'employee' | 'hr';

export type SystemStatusMode =
  | 'session_expired'
  | 'subscription'
  | 'maintenance'
  | 'super_admin_blocked'
  | 'force_update'
  | 'minimum_version_block'
  | 'version_deprecated'
  | 'store_unavailable'
  | 'config_failure'
  | 'tenant_invalid'
  | 'role_missing'
  | 'access_denied'
  | 'rate_limited'
  | 'permission_denied';

export interface SystemStatusState {
  mode: SystemStatusMode;
  message?: string;
  code?: string;
  storeUrl?: string;
  latestVersion?: string;
  releaseNotes?: string[];
}

export interface MfaPendingState {
  mfaToken: string;
  email: string;
  maskedEmail: string;
  twoFactorMethod: 'EMAIL_OTP' | 'TOTP';
  isSetup?: boolean;
  /** Strictly populated only in __DEV__ builds from local backend `devOtp` response. */
  devOtp?: string;
}

export interface OfflinePunchItem {
  offlineClientUuid: string;
  punchType: 'check_in' | 'check_out';
  captureMode: 'offline_sync' | 'selfie_mobile' | 'field_gps' | 'office_gps' | 'wfh';
  punchTime: string;
  latitude: number | null;
  longitude: number | null;
  note?: string;
}

export type MobileSuperAppModuleKey =
  | 'attendance'
  | 'projects'
  | 'sales'
  | 'leads'
  | 'tickets'
  | 'ess'
  | 'approvals'
  | 'chat'
  | 'calendar';

export interface MobileSuperAppModuleDescriptor {
  key: MobileSuperAppModuleKey;
  label: string;
  route: string;
  enabled: boolean;
  canCreate: boolean;
  canApprove: boolean;
  badgeCount?: number;
  description?: string;
  icon?: string;
  workdoMobileApp?: boolean;
}

export interface MobileBootstrapBranding {
  tenantName?: string;
  name?: string;
  primaryColor?: string;
  timezone?: string;
  logoUrl?: string | null;
}

export interface MobileBootstrapOfflinePolicy {
  maxQueueSize: number;
  requireGpsOnFieldVisit: boolean;
}

export interface MobileBootstrapCounts {
  pendingApprovals: number;
  registeredDevices: number;
}

export interface MobileBootstrapManifest {
  tenantId: string;
  userId: string;
  generatedAt: string;
  branding: MobileBootstrapBranding;
  modules: MobileSuperAppModuleDescriptor[];
  enabledModuleKeys: MobileSuperAppModuleKey[];
  offlinePolicy?: MobileBootstrapOfflinePolicy;
  counts?: MobileBootstrapCounts;
}

let onSignOutCleanup: (() => void) | null = null;

export function registerSignOutCleanup(cb: () => void): void {
  onSignOutCleanup = cb;
}

interface AppState {
  hydrated: boolean;
  onboardingDone: boolean;
  permissionsDone: boolean;
  hasLoggedInBefore: boolean;
  token: string | null;
  refreshToken: string | null;
  sessionId: string | null;
  user: UserSession | null;
  tenant: TenantInfo;
  mobileBootstrap: MobileBootstrapManifest | null;
  activeWorkspaceMode: WorkspaceMode;
  systemStatus: SystemStatusState | null;
  isLocked: boolean;
  biometricEnabled: boolean;
  themeMode: ThemeMode;
  isOnline: boolean;
  mfaPending: MfaPendingState | null;
  pendingDeepLink: string | null;
  offlineQueue: OfflinePunchItem[];
  shiftState: {
    checkedIn: boolean;
    checkInTime: string | null;
    checkOutTime: string | null;
    mode: 'office_gps' | 'selfie_smart' | 'field_visit' | 'wfh';
  };

  hydrate: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  completePermissions: () => Promise<void>;
  resetPermissions: () => Promise<void>;
  setTenant: (tenant: TenantInfo) => Promise<void>;
  setMobileBootstrap: (manifest: MobileBootstrapManifest | null) => Promise<void>;
  setActiveWorkspaceMode: (mode: WorkspaceMode) => Promise<void>;
  setSystemStatus: (status: SystemStatusState | null) => void;
  setMfaPending: (mfa: MfaPendingState | null) => void;
  setPendingDeepLink: (path: string | null) => void;
  setSession: (payload: {
    token: string;
    refreshToken?: string;
    sessionId?: string;
    user: UserSession;
  }) => Promise<void>;
  mergeAuthMe: (payload: {
    roles?: string[];
    workspaceRole?: WorkspaceRoleSummary | null;
    permissions?: string[];
    deniedPermissions?: string[];
    permissionScopes?: Record<string, string>;
    permissionVersion?: number;
    coreModules?: CoreModuleEntitlement[];
    enabledModules?: string[];
    activeAddons?: string[];
    allowedDashboards?: string[];
    designation?: string;
    department?: string;
    fullName?: string;
    avatarUrl?: string | null;
    tenantId?: string | null;
    tenant?: Partial<TenantInfo> | null;
  }) => Promise<void>;
  unlockSession: () => void;
  lockSession: () => void;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setOnline: (online: boolean) => void;
  queueOfflinePunch: (item: OfflinePunchItem) => Promise<void>;
  setOfflineQueue: (items: OfflinePunchItem[]) => Promise<void>;
  clearOfflineQueue: () => Promise<void>;
  setShiftState: (patch: Partial<AppState['shiftState']>) => void;
  signOut: () => Promise<void>;
}

const INITIAL_TENANT: TenantInfo = {
  resolved: false,
  name: 'Master HRMS',
  slug: '',
  primaryColor: '#FF6B00',
  timezone: resolveDeviceTimeZone(),
};

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  onboardingDone: false,
  permissionsDone: false,
  hasLoggedInBefore: false,
  token: null,
  refreshToken: null,
  sessionId: null,
  user: null,
  tenant: INITIAL_TENANT,
  mobileBootstrap: null,
  activeWorkspaceMode: 'employee',
  systemStatus: null,
  isLocked: false,
  biometricEnabled: true,
  themeMode: 'light',
  isOnline: true,
  mfaPending: null,
  pendingDeepLink: null,
  offlineQueue: [],
  shiftState: {
    checkedIn: false,
    checkInTime: null,
    checkOutTime: null,
    mode: 'office_gps',
  },

  hydrate: async () => {
    try {
      await hydrateRuntimeApiOrigin();
      const [
        token,
        refreshToken,
        sessionId,
        user,
        tenant,
        onboardingRaw,
        permissionsRaw,
        hasLoggedInRaw,
        bioRaw,
        themeRaw,
        workspaceModeRaw,
        queue,
        mobileBootstrap,
      ] = await Promise.all([
        getSecureItem(STORAGE_KEYS.AUTH_TOKEN),
        getSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
        getSecureItem(STORAGE_KEYS.SESSION_ID),
        getJsonItem<UserSession>(STORAGE_KEYS.USER_PROFILE),
        getJsonItem<TenantInfo>(STORAGE_KEYS.TENANT_INFO),
        getSecureItem(STORAGE_KEYS.ONBOARDING_DONE),
        getSecureItem(STORAGE_KEYS.PERMISSIONS_DONE),
        getSecureItem(STORAGE_KEYS.HAS_LOGGED_IN_BEFORE),
        getSecureItem(STORAGE_KEYS.BIOMETRIC_ENABLED),
        getSecureItem(STORAGE_KEYS.THEME_MODE),
        getSecureItem(STORAGE_KEYS.WORKSPACE_MODE),
        getJsonItem<OfflinePunchItem[]>(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE),
        getJsonItem<MobileBootstrapManifest>(STORAGE_KEYS.MOBILE_BOOTSTRAP),
      ]);

      // Defense-in-depth: never hydrate a Super Admin session into the mobile app
      if (user && isSuperAdminUser(user)) {
        await Promise.all([
          deleteSecureItem(STORAGE_KEYS.AUTH_TOKEN),
          deleteSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
          deleteSecureItem(STORAGE_KEYS.SESSION_ID),
          deleteSecureItem(STORAGE_KEYS.USER_PROFILE),
          removeItem(STORAGE_KEYS.MOBILE_BOOTSTRAP),
          removeItem(STORAGE_KEYS.WORKSPACE_MODE),
        ]);
        clearAllQueryCaches();
        set({
          hydrated: true,
          onboardingDone: onboardingRaw === 'true',
          permissionsDone: permissionsRaw === 'true',
          hasLoggedInBefore: hasLoggedInRaw === 'true',
          token: null,
          refreshToken: null,
          sessionId: null,
          user: null,
          tenant: tenant || INITIAL_TENANT,
          mobileBootstrap: null,
          activeWorkspaceMode: 'employee',
          systemStatus: {
            mode: 'super_admin_blocked',
            code: 'SUPER_ADMIN_MOBILE_ACCESS_DENIED',
            message: 'Super Admin accounts are restricted to the MasterHRMS Web Portal.',
          },
          biometricEnabled: bioRaw !== 'false',
          isLocked: false,
          themeMode: (themeRaw as ThemeMode) || 'light',
          offlineQueue: [],
        });
        return;
      }

      const biometricEnabled = bioRaw !== 'false';
      const hasSession = Boolean(token && user);
      const validBootstrap =
        hasSession &&
        mobileBootstrap &&
        Array.isArray(mobileBootstrap.enabledModuleKeys)
          ? mobileBootstrap
          : null;

      const hrEligible = isHrUser(user);
      const resolvedWorkspaceMode: WorkspaceMode = hrEligible
        ? workspaceModeRaw === 'employee'
          ? 'employee'
          : 'hr'
        : 'employee';

      set({
        hydrated: true,
        onboardingDone: onboardingRaw === 'true',
        permissionsDone: permissionsRaw === 'true',
        hasLoggedInBefore: hasSession || hasLoggedInRaw === 'true',
        token,
        refreshToken,
        sessionId,
        user,
        tenant: tenant || INITIAL_TENANT,
        mobileBootstrap: validBootstrap,
        activeWorkspaceMode: resolvedWorkspaceMode,
        biometricEnabled,
        isLocked: hasSession && biometricEnabled,
        themeMode: (themeRaw as ThemeMode) || 'light',
        offlineQueue: Array.isArray(queue) ? queue : [],
      });
    } catch {
      set({ hydrated: true });
    }
  },

  completeOnboarding: async () => {
    await setSecureItem(STORAGE_KEYS.ONBOARDING_DONE, 'true');
    set({ onboardingDone: true });
  },

  resetOnboarding: async () => {
    await setSecureItem(STORAGE_KEYS.ONBOARDING_DONE, 'false');
    set({ onboardingDone: false });
  },

  completePermissions: async () => {
    await setSecureItem(STORAGE_KEYS.PERMISSIONS_DONE, 'true');
    set({ permissionsDone: true });
  },

  resetPermissions: async () => {
    await setSecureItem(STORAGE_KEYS.PERMISSIONS_DONE, 'false');
    set({ permissionsDone: false });
  },

  setTenant: async (tenant) => {
    await setJsonItem(STORAGE_KEYS.TENANT_INFO, tenant);
    set({ tenant });
  },

  setMobileBootstrap: async (manifest) => {
    if (manifest) {
      await setJsonItem(STORAGE_KEYS.MOBILE_BOOTSTRAP, manifest);
    } else {
      await removeItem(STORAGE_KEYS.MOBILE_BOOTSTRAP);
    }
    set({ mobileBootstrap: manifest });
  },

  setActiveWorkspaceMode: async (mode) => {
    const user = get().user;
    const safeMode: WorkspaceMode = mode === 'hr' && isHrUser(user) ? 'hr' : 'employee';
    await setSecureItem(STORAGE_KEYS.WORKSPACE_MODE, safeMode);
    set({ activeWorkspaceMode: safeMode });
  },

  setSystemStatus: (systemStatus) => set({ systemStatus }),

  setMfaPending: (mfaPending) => set({ mfaPending }),

  setPendingDeepLink: (pendingDeepLink) => set({ pendingDeepLink }),

  setSession: async ({ token, refreshToken, sessionId, user }) => {
    if (isSuperAdminUser(user)) {
      throw new Error('Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.');
    }

    const prevUser = get().user;
    const switchedIdentity =
      Boolean(prevUser) &&
      (prevUser?.id !== user.id || prevUser?.tenantId !== user.tenantId);
    if (switchedIdentity) {
      clearAllQueryCaches();
    }

    const prevBootstrap = get().mobileBootstrap;
    const nextBootstrap =
      prevBootstrap && prevBootstrap.userId === user.id ? prevBootstrap : null;

    const hrEligible = isHrUser(user);
    const nextWorkspaceMode: WorkspaceMode = hrEligible ? 'hr' : 'employee';

    await Promise.all([
      setSecureItem(STORAGE_KEYS.AUTH_TOKEN, token),
      refreshToken ? setSecureItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken) : Promise.resolve(),
      sessionId ? setSecureItem(STORAGE_KEYS.SESSION_ID, sessionId) : Promise.resolve(),
      setJsonItem(STORAGE_KEYS.USER_PROFILE, user),
      setSecureItem(STORAGE_KEYS.WORKSPACE_MODE, nextWorkspaceMode),
      setSecureItem(STORAGE_KEYS.HAS_LOGGED_IN_BEFORE, 'true'),
      setSecureItem(STORAGE_KEYS.ONBOARDING_DONE, 'true'),
      setSecureItem(STORAGE_KEYS.PERMISSIONS_DONE, 'true'),
      !nextBootstrap && prevBootstrap
        ? removeItem(STORAGE_KEYS.MOBILE_BOOTSTRAP)
        : Promise.resolve(),
    ]);
    set({
      token,
      refreshToken: refreshToken || null,
      sessionId: sessionId || null,
      user,
      mobileBootstrap: nextBootstrap,
      activeWorkspaceMode: nextWorkspaceMode,
      systemStatus: null,
      hasLoggedInBefore: true,
      onboardingDone: true,
      permissionsDone: true,
      mfaPending: null,
      isLocked: false,
    });
  },

  mergeAuthMe: async (payload) => {
    const current = get().user;
    if (!current) return;

    const mergedUser: UserSession = {
      ...current,
      roles: Array.isArray(payload.roles) && payload.roles.length > 0 ? payload.roles : current.roles,
      workspaceRole: payload.workspaceRole !== undefined ? payload.workspaceRole : current.workspaceRole,
      permissions: Array.isArray(payload.permissions) ? payload.permissions : current.permissions,
      deniedPermissions: Array.isArray(payload.deniedPermissions)
        ? payload.deniedPermissions
        : current.deniedPermissions,
      permissionScopes:
        payload.permissionScopes && typeof payload.permissionScopes === 'object'
          ? payload.permissionScopes
          : current.permissionScopes,
      permissionVersion:
        typeof payload.permissionVersion === 'number'
          ? payload.permissionVersion
          : current.permissionVersion,
      coreModules: Array.isArray(payload.coreModules) ? payload.coreModules : current.coreModules,
      enabledModules: Array.isArray(payload.enabledModules) ? payload.enabledModules : current.enabledModules,
      activeAddons: Array.isArray(payload.activeAddons) ? payload.activeAddons : current.activeAddons,
      allowedDashboards: Array.isArray(payload.allowedDashboards)
        ? payload.allowedDashboards
        : current.allowedDashboards,
      designation: payload.designation || current.designation,
      department: payload.department || current.department,
      fullName: payload.fullName || current.fullName,
      avatarUrl: payload.avatarUrl !== undefined ? payload.avatarUrl : current.avatarUrl,
      tenantId: payload.tenantId || current.tenantId,
      authContextHydrated: true,
    };

    // If /auth/me reveals Super Admin, immediately sign out and block
    if (isSuperAdminUser(mergedUser)) {
      await get().signOut();
      set({
        systemStatus: {
          mode: 'super_admin_blocked',
          code: 'SUPER_ADMIN_MOBILE_ACCESS_DENIED',
          message: 'Super Admin accounts are restricted to the MasterHRMS Web Portal.',
        },
      });
      return;
    }

    const currentTenant = get().tenant;
    const nextTenant: TenantInfo = payload.tenant
      ? {
          ...currentTenant,
          resolved: true,
          id: payload.tenant.id || mergedUser.tenantId || currentTenant.id,
          name: payload.tenant.name || currentTenant.name,
          slug: payload.tenant.slug || currentTenant.slug,
          logoUrl: payload.tenant.logoUrl !== undefined ? payload.tenant.logoUrl : currentTenant.logoUrl,
          primaryColor: payload.tenant.primaryColor || currentTenant.primaryColor,
          timezone: payload.tenant.timezone || currentTenant.timezone,
        }
      : currentTenant;

    const hrEligible = isHrUser(mergedUser);
    const currentMode = get().activeWorkspaceMode;
    const nextMode: WorkspaceMode = hrEligible ? currentMode : 'employee';

    await Promise.all([
      setJsonItem(STORAGE_KEYS.USER_PROFILE, mergedUser),
      payload.tenant ? setJsonItem(STORAGE_KEYS.TENANT_INFO, nextTenant) : Promise.resolve(),
      nextMode !== currentMode ? setSecureItem(STORAGE_KEYS.WORKSPACE_MODE, nextMode) : Promise.resolve(),
    ]);

    set({
      user: mergedUser,
      tenant: nextTenant,
      activeWorkspaceMode: nextMode,
    });
  },

  unlockSession: () => set({ isLocked: false }),
  lockSession: () => {
    if (get().token) set({ isLocked: true });
  },

  setBiometricEnabled: async (enabled) => {
    await setSecureItem(STORAGE_KEYS.BIOMETRIC_ENABLED, enabled ? 'true' : 'false');
    if (!enabled) {
      await deleteSecureItem(STORAGE_KEYS.BIOMETRIC_CREDENTIALS);
    }
    set({ biometricEnabled: enabled });
  },

  setThemeMode: async (themeMode) => {
    await setSecureItem(STORAGE_KEYS.THEME_MODE, themeMode);
    set({ themeMode });
  },

  setOnline: (isOnline) => set({ isOnline }),

  queueOfflinePunch: async (item) => {
    const maxSize = get().mobileBootstrap?.offlinePolicy?.maxQueueSize ?? DEFAULT_MAX_OFFLINE_PUNCH_QUEUE;
    const next = enqueueOfflinePunch(get().offlineQueue, item, maxSize);
    await setJsonItem(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE, next);
    set({ offlineQueue: next });
  },

  setOfflineQueue: async (items) => {
    const next = dedupeOfflinePunchQueue(items);
    await setJsonItem(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE, next);
    set({ offlineQueue: next });
  },

  clearOfflineQueue: async () => {
    await setJsonItem(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE, []);
    set({ offlineQueue: [] });
  },

  setShiftState: (patch) =>
    set((s) => ({ shiftState: { ...s.shiftState, ...patch } })),

  signOut: async () => {
    // P9-MOB-002: Reset permission-version tracker and revoke push token BEFORE deleting AUTH_TOKEN
    // (bounded by 3s timeout so offline sign-out never hangs).
    resetObservedPermissionVersion();
    await Promise.race([
      revokeDevicePushToken().catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);

    // Purge all in-memory TanStack Query caches and chat state so zero tenant/user data leaks across sessions
    clearAllQueryCaches();
    try {
      onSignOutCleanup?.();
    } catch {
      // ignore cleanup errors during sign-out
    }

    await Promise.all([
      deleteSecureItem(STORAGE_KEYS.AUTH_TOKEN),
      deleteSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
      deleteSecureItem(STORAGE_KEYS.SESSION_ID),
      deleteSecureItem(STORAGE_KEYS.BIOMETRIC_CREDENTIALS),
      deleteSecureItem(STORAGE_KEYS.USER_PROFILE),
      removeItem(STORAGE_KEYS.MOBILE_BOOTSTRAP),
      removeItem(STORAGE_KEYS.WORKSPACE_MODE),
      setJsonItem(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE, []),
    ]);
    set({
      token: null,
      refreshToken: null,
      sessionId: null,
      user: null,
      mobileBootstrap: null,
      activeWorkspaceMode: 'employee',
      mfaPending: null,
      pendingDeepLink: null,
      isLocked: false,
      offlineQueue: [],
      shiftState: {
        checkedIn: false,
        checkInTime: null,
        checkOutTime: null,
        mode: 'office_gps',
      },
    });
  },
}));

registerQueryScopeResolver(() => {
  const s = useAppStore.getState();
  return {
    tenantId: s.user?.tenantId || s.tenant.id || s.tenant.slug || 'anon',
    userId: s.user?.id || 'anon',
  };
});
