import { create } from 'zustand';
import { hydrateRuntimeApiOrigin } from '@/services/env';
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
}

export interface TenantInfo {
  resolved: boolean;
  id?: string;
  name: string;
  slug: string;
  primaryColor?: string;
  timezone?: string;
}

export interface MfaPendingState {
  mfaToken: string;
  email: string;
  maskedEmail: string;
  twoFactorMethod: 'EMAIL_OTP' | 'TOTP';
  isSetup?: boolean;
}

export interface OfflinePunchItem {
  offlineClientUuid: string;
  punchType: 'check_in' | 'check_out';
  captureMode: 'offline_sync' | 'selfie_mobile' | 'field_gps';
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
  isLocked: boolean;
  biometricEnabled: boolean;
  themeMode: ThemeMode;
  isOnline: boolean;
  mfaPending: MfaPendingState | null;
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
  setMfaPending: (mfa: MfaPendingState | null) => void;
  setSession: (payload: {
    token: string;
    refreshToken?: string;
    sessionId?: string;
    user: UserSession;
  }) => Promise<void>;
  unlockSession: () => void;
  lockSession: () => void;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setOnline: (online: boolean) => void;
  queueOfflinePunch: (item: OfflinePunchItem) => Promise<void>;
  clearOfflineQueue: () => Promise<void>;
  setShiftState: (patch: Partial<AppState['shiftState']>) => void;
  signOut: () => Promise<void>;
}

const INITIAL_TENANT: TenantInfo = {
  resolved: false,
  name: 'Master HRMS',
  slug: '',
  primaryColor: '#FF6B00',
  timezone: 'Asia/Kolkata',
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
  isLocked: false,
  biometricEnabled: true,
  themeMode: 'system',
  isOnline: true,
  mfaPending: null,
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
        getJsonItem<OfflinePunchItem[]>(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE),
        getJsonItem<MobileBootstrapManifest>(STORAGE_KEYS.MOBILE_BOOTSTRAP),
      ]);

      const biometricEnabled = bioRaw !== 'false';
      const hasSession = Boolean(token && user);
      const validBootstrap =
        hasSession &&
        mobileBootstrap &&
        Array.isArray(mobileBootstrap.enabledModuleKeys)
          ? mobileBootstrap
          : null;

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
        biometricEnabled,
        isLocked: hasSession && biometricEnabled,
        themeMode: (themeRaw as ThemeMode) || 'system',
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

  setMfaPending: (mfaPending) => set({ mfaPending }),

  setSession: async ({ token, refreshToken, sessionId, user }) => {
    const prevBootstrap = get().mobileBootstrap;
    const nextBootstrap =
      prevBootstrap && prevBootstrap.userId === user.id ? prevBootstrap : null;
    await Promise.all([
      setSecureItem(STORAGE_KEYS.AUTH_TOKEN, token),
      refreshToken ? setSecureItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken) : Promise.resolve(),
      sessionId ? setSecureItem(STORAGE_KEYS.SESSION_ID, sessionId) : Promise.resolve(),
      setJsonItem(STORAGE_KEYS.USER_PROFILE, user),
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
      hasLoggedInBefore: true,
      onboardingDone: true,
      permissionsDone: true,
      mfaPending: null,
      isLocked: false,
    });
  },

  unlockSession: () => set({ isLocked: false }),
  lockSession: () => {
    if (get().token) set({ isLocked: true });
  },

  setBiometricEnabled: async (enabled) => {
    await setSecureItem(STORAGE_KEYS.BIOMETRIC_ENABLED, enabled ? 'true' : 'false');
    set({ biometricEnabled: enabled });
  },

  setThemeMode: async (themeMode) => {
    await setSecureItem(STORAGE_KEYS.THEME_MODE, themeMode);
    set({ themeMode });
  },

  setOnline: (isOnline) => set({ isOnline }),

  queueOfflinePunch: async (item) => {
    const next = [...get().offlineQueue, item];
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
    await Promise.all([
      deleteSecureItem(STORAGE_KEYS.AUTH_TOKEN),
      deleteSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
      deleteSecureItem(STORAGE_KEYS.SESSION_ID),
      deleteSecureItem(STORAGE_KEYS.USER_PROFILE),
      removeItem(STORAGE_KEYS.MOBILE_BOOTSTRAP),
      setJsonItem(STORAGE_KEYS.OFFLINE_PUNCH_QUEUE, []),
    ]);
    set({
      token: null,
      refreshToken: null,
      sessionId: null,
      user: null,
      mobileBootstrap: null,
      mfaPending: null,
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
