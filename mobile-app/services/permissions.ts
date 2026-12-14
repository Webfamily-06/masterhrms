import { AppState, Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import type { NotificationPermissionsStatus } from 'expo-notifications';
import { getBiometricCapabilities, promptBiometricUnlock } from '@/services/biometric';
import { getSecureItem, setSecureItem, STORAGE_KEYS } from '@/services/storage';

export function isExpoGo(): boolean {
  if (Platform.OS === 'web') return false;
  const hasExpoGoModule = Boolean(
    (globalThis as { expo?: { modules?: { ExpoGo?: unknown } } }).expo?.modules?.ExpoGo
  );
  return (
    hasExpoGoModule ||
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Constants.appOwnership === 'expo'
  );
}

export function isAndroidExpoGo(): boolean {
  return Platform.OS === 'android' && isExpoGo();
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || isExpoGo()) return;
  try {
    const {
      AndroidImportance,
      AndroidNotificationVisibility,
      setNotificationChannelAsync,
    } = await import('expo-notifications');

    await setNotificationChannelAsync('default', {
      name: 'Master HRMS Alerts',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF6B00',
    });

    await setNotificationChannelAsync('incoming_calls', {
      name: 'Incoming Calls',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 500, 300, 500],
      lightColor: '#0D6EFD',
      bypassDnd: true,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
      enableVibrate: true,
      enableLights: true,
    });

    await setNotificationChannelAsync('ongoing_calls_live', {
      name: 'Active Calls',
      importance: AndroidImportance.DEFAULT,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      enableVibrate: false,
      enableLights: false,
      showBadge: false,
    });

    await setNotificationChannelAsync('chat_messages', {
      name: 'Chat Conversations & Bubbles',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#6C61FE',
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
      enableVibrate: true,
    });

    await setNotificationChannelAsync('live_activities', {
      name: 'Live Activities & Shift Status',
      importance: AndroidImportance.DEFAULT,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      enableVibrate: false,
      enableLights: false,
      showBadge: false,
    });

    await setNotificationChannelAsync('progress_updates', {
      name: 'Uploads & Workflow Progress',
      importance: AndroidImportance.DEFAULT,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      enableVibrate: false,
      enableLights: false,
      showBadge: false,
    });

    await setNotificationChannelAsync('announcements', {
      name: 'Platform Announcements & Wishes',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#0D6EFD',
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });

    await setNotificationChannelAsync('maintenance', {
      name: 'Maintenance Notices',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#F59E0B',
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });

    await setNotificationChannelAsync('emergency', {
      name: 'Critical & Emergency Alerts',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500],
      lightColor: '#E11D48',
      bypassDnd: true,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
      enableVibrate: true,
      enableLights: true,
    });
  } catch {
    // Ignore channel setup errors in restricted runtimes
  }
}

export type PermissionId = 'location' | 'camera' | 'microphone' | 'biometrics' | 'notifications' | 'media';

export type PermissionStatus = 'undetermined' | 'granted' | 'denied' | 'blocked' | 'unavailable';

export type PermissionTier = 'Required' | 'Recommended' | 'Optional';

export interface PermissionItemState {
  id: PermissionId;
  status: PermissionStatus;
  canAskAgain: boolean;
  detail?: string;
}

export type PermissionMap = Record<PermissionId, PermissionItemState>;

export interface PermissionDefinition {
  id: PermissionId;
  title: string;
  description: string;
  tier: PermissionTier;
}

export const PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  {
    id: 'location',
    title: 'Location Access',
    description: 'Verify office geofence & field visits',
    tier: 'Required',
  },
  {
    id: 'camera',
    title: 'Camera Access',
    description: 'Selfie attendance & receipt scans',
    tier: 'Required',
  },
  {
    id: 'microphone',
    title: 'Microphone Access',
    description: 'Voice notes, audio calls & speech dictation',
    tier: 'Recommended',
  },
  {
    id: 'biometrics',
    title: 'Face ID & Biometrics',
    description: 'Fast & secure workspace unlock',
    tier: 'Recommended',
  },
  {
    id: 'notifications',
    title: 'Push Notifications',
    description: 'Shift alerts, leaves & payslips',
    tier: 'Recommended',
  },
  {
    id: 'media',
    title: 'Photos & Files',
    description: 'Upload claims, IDs & HR documents',
    tier: 'Optional',
  },
] as const;

export const INITIAL_PERMISSION_MAP: PermissionMap = {
  location: { id: 'location', status: 'undetermined', canAskAgain: true },
  camera: { id: 'camera', status: 'undetermined', canAskAgain: true },
  microphone: { id: 'microphone', status: 'undetermined', canAskAgain: true },
  biometrics: { id: 'biometrics', status: 'undetermined', canAskAgain: true },
  notifications: { id: 'notifications', status: 'undetermined', canAskAgain: true },
  media: { id: 'media', status: 'undetermined', canAskAgain: true },
};

export function mapExpoPermission(
  id: PermissionId,
  res: {
    granted?: boolean;
    status?: string;
    canAskAgain?: boolean;
    accessPrivileges?: string;
  } | null
): PermissionItemState {
  if (!res) {
    return { id, status: 'undetermined', canAskAgain: true };
  }
  const isLimitedGranted = res.accessPrivileges === 'limited';
  if (res.granted || res.status === 'granted' || isLimitedGranted) {
    return {
      id,
      status: 'granted',
      canAskAgain: true,
      detail: isLimitedGranted ? 'Limited photo access enabled' : undefined,
    };
  }
  const canAskAgain = res.canAskAgain !== false;
  if (res.status === 'undetermined') {
    return { id, status: 'undetermined', canAskAgain: true };
  }
  return {
    id,
    status: canAskAgain ? 'denied' : 'blocked',
    canAskAgain,
  };
}

export function mapNotificationPermission(res: NotificationPermissionsStatus): PermissionItemState {
  const iosStatus = res.ios?.status;
  // IosAuthorizationStatus enum values: AUTHORIZED=2, PROVISIONAL=3, EPHEMERAL=4, DENIED=1, NOT_DETERMINED=0
  const iosGranted = iosStatus === 2 || iosStatus === 3 || iosStatus === 4;

  if (res.granted || res.status === 'granted' || iosGranted) {
    return { id: 'notifications', status: 'granted', canAskAgain: true };
  }

  if (iosStatus === 0 || res.status === 'undetermined') {
    return { id: 'notifications', status: 'undetermined', canAskAgain: true };
  }

  const canAskAgain = res.canAskAgain !== false && iosStatus !== 1;
  return {
    id: 'notifications',
    status: canAskAgain ? 'denied' : 'blocked',
    canAskAgain,
  };
}

function mapWebPermissionState(id: PermissionId, state: PermissionState): PermissionItemState {
  if (state === 'granted') {
    return { id, status: 'granted', canAskAgain: true };
  }
  if (state === 'denied') {
    return { id, status: 'blocked', canAskAgain: false };
  }
  return { id, status: 'undetermined', canAskAgain: true };
}

async function queryWebPermission(id: PermissionId, name: string): Promise<PermissionItemState | null> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return null;
  }
  try {
    const res = await navigator.permissions.query({ name: name as PermissionName });
    return mapWebPermissionState(id, res.state);
  } catch {
    return null;
  }
}

export async function checkPermission(id: PermissionId): Promise<PermissionItemState> {
  try {
    switch (id) {
      case 'location': {
        if (Platform.OS === 'web') {
          const queried = await queryWebPermission(id, 'geolocation');
          if (queried) return queried;
          if (typeof navigator === 'undefined' || !navigator.geolocation) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          return { id, status: 'undetermined', canAskAgain: true };
        }
        const res = await Location.getForegroundPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'camera': {
        if (Platform.OS === 'web') {
          const queried = await queryWebPermission(id, 'camera');
          if (queried) return queried;
          if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          return { id, status: 'undetermined', canAskAgain: true };
        }
        const res = await Camera.getCameraPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'microphone': {
        if (Platform.OS === 'web') {
          const queried = await queryWebPermission(id, 'microphone');
          if (queried) return queried;
          if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          return { id, status: 'undetermined', canAskAgain: true };
        }
        if (!requireOptionalNativeModule('ExpoAudio')) {
          return { id, status: 'unavailable', canAskAgain: false };
        }
        const { getRecordingPermissionsAsync } = await import('expo-audio');
        const res = await getRecordingPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'biometrics': {
        const caps = await getBiometricCapabilities();
        if (!caps.supported) {
          return { id, status: 'unavailable', canAskAgain: false };
        }
        if (!caps.enrolled) {
          return {
            id,
            status: 'denied',
            canAskAgain: true,
            detail: 'Enroll Face ID or Fingerprint in device settings',
          };
        }
        const verified = await getSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED);
        return {
          id,
          status: verified === 'true' ? 'granted' : 'undetermined',
          canAskAgain: true,
        };
      }

      case 'notifications': {
        if (Platform.OS === 'web') {
          if (typeof Notification === 'undefined') {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          if (Notification.permission === 'granted') {
            return { id, status: 'granted', canAskAgain: true };
          }
          if (Notification.permission === 'denied') {
            return { id, status: 'blocked', canAskAgain: false };
          }
          return { id, status: 'undetermined', canAskAgain: true };
        }
        if (isExpoGo()) {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Push notifications require a development build (in-app real-time alerts stay active in Expo Go).',
          };
        }
        const { getPermissionsAsync: getNotificationPermissionsAsync } = await import('expo-notifications');
        const res = await getNotificationPermissionsAsync();
        return mapNotificationPermission(res);
      }

      case 'media': {
        if (Platform.OS === 'web') {
          const optedIn = await getSecureItem(STORAGE_KEYS.WEB_MEDIA_PERMISSION_GRANTED);
          return {
            id,
            status: optedIn === 'true' ? 'granted' : 'undetermined',
            canAskAgain: true,
          };
        }
        if (isAndroidExpoGo()) {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Unavailable in Android Expo Go — use a development build for full media library access.',
          };
        }
        try {
          const MediaLibrary = await import('expo-media-library');
          const res = await MediaLibrary.getPermissionsAsync(false, ['photo']);
          return mapExpoPermission(id, res);
        } catch {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Unavailable in this runtime — use a development build for full media library access.',
          };
        }
      }
    }
  } catch {
    return { id, status: 'undetermined', canAskAgain: true };
  }
}

export async function checkAllPermissions(): Promise<PermissionMap> {
  const results = await Promise.all(
    PERMISSION_DEFINITIONS.map((item) => checkPermission(item.id))
  );
  const next: PermissionMap = { ...INITIAL_PERMISSION_MAP };
  for (const state of results) {
    next[state.id] = state;
  }
  return next;
}

export async function requestPermission(id: PermissionId): Promise<PermissionItemState> {
  try {
    switch (id) {
      case 'location': {
        if (Platform.OS === 'web') {
          if (typeof navigator === 'undefined' || !navigator.geolocation) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          const current = await queryWebPermission(id, 'geolocation');
          if (current?.status === 'granted') return current;
          if (current?.status === 'blocked') return current;

          return await new Promise<PermissionItemState>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              () => resolve({ id, status: 'granted', canAskAgain: true }),
              (err) => {
                if (err.code === err.PERMISSION_DENIED) {
                  resolve({ id, status: 'blocked', canAskAgain: false });
                } else {
                  resolve({ id, status: 'denied', canAskAgain: true });
                }
              },
              { timeout: 6000, maximumAge: 60000 }
            );
          });
        }
        const res = await Location.requestForegroundPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'camera': {
        if (Platform.OS === 'web') {
          if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          const current = await queryWebPermission(id, 'camera');
          if (current?.status === 'granted') return current;
          if (current?.status === 'blocked') return current;

          const res = await Camera.requestCameraPermissionsAsync();
          const mapped = mapExpoPermission(id, res);
          if (mapped.status !== 'granted') {
            const refreshed = await queryWebPermission(id, 'camera');
            if (refreshed) return refreshed;
          }
          return mapped;
        }
        const res = await Camera.requestCameraPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'microphone': {
        if (Platform.OS === 'web') {
          if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          const current = await queryWebPermission(id, 'microphone');
          if (current?.status === 'granted') return current;
          if (current?.status === 'blocked') return current;

          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach((track) => track.stop());
            return { id, status: 'granted', canAskAgain: true };
          } catch (err: unknown) {
            const refreshed = await queryWebPermission(id, 'microphone');
            if (refreshed && refreshed.status !== 'undetermined') return refreshed;
            const errName = err instanceof Error ? err.name : '';
            if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
              return { id, status: 'unavailable', canAskAgain: false };
            }
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
              return { id, status: 'blocked', canAskAgain: false };
            }
            return { id, status: 'denied', canAskAgain: true };
          }
        }
        if (!requireOptionalNativeModule('ExpoAudio')) {
          return { id, status: 'unavailable', canAskAgain: false };
        }
        const { requestRecordingPermissionsAsync } = await import('expo-audio');
        const res = await requestRecordingPermissionsAsync();
        return mapExpoPermission(id, res);
      }

      case 'biometrics': {
        const caps = await getBiometricCapabilities();
        if (!caps.supported) {
          return { id, status: 'unavailable', canAskAgain: false };
        }
        if (!caps.enrolled) {
          return {
            id,
            status: 'blocked',
            canAskAgain: false,
            detail: 'Set up Face ID or Fingerprint in device settings first',
          };
        }
        const auth = await promptBiometricUnlock('Enable Biometric Quick Unlock for Master HRMS');
        if (auth.success) {
          await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
          return { id, status: 'granted', canAskAgain: true };
        }
        return {
          id,
          status: 'denied',
          canAskAgain: true,
          detail: auth.error || 'Biometric verification cancelled',
        };
      }

      case 'notifications': {
        if (Platform.OS === 'web') {
          if (typeof Notification === 'undefined') {
            return { id, status: 'unavailable', canAskAgain: false };
          }
          if (Notification.permission === 'granted') {
            return { id, status: 'granted', canAskAgain: true };
          }
          if (Notification.permission === 'denied') {
            return { id, status: 'blocked', canAskAgain: false };
          }
          const result = await Notification.requestPermission();
          if (result === 'granted') {
            return { id, status: 'granted', canAskAgain: true };
          }
          if (result === 'denied') {
            return { id, status: 'blocked', canAskAgain: false };
          }
          return { id, status: 'denied', canAskAgain: true };
        }

        if (isExpoGo()) {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Push notifications require a development build (in-app real-time alerts stay active in Expo Go).',
          };
        }

        const {
          requestPermissionsAsync: requestNotificationPermissionsAsync,
        } = await import('expo-notifications');

        // Android 13+ requires creating notification channels before requesting runtime permission
        if (Platform.OS === 'android') {
          await ensureAndroidNotificationChannels();
        }
        const res = await requestNotificationPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
        return mapNotificationPermission(res);
      }

      case 'media': {
        if (Platform.OS === 'web') {
          await setSecureItem(STORAGE_KEYS.WEB_MEDIA_PERMISSION_GRANTED, 'true');
          return { id, status: 'granted', canAskAgain: true };
        }
        if (isAndroidExpoGo()) {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Media library permission is unavailable in Android Expo Go — create a development build to test.',
          };
        }
        try {
          const MediaLibrary = await import('expo-media-library');
          const res = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
          return mapExpoPermission(id, res);
        } catch {
          return {
            id,
            status: 'unavailable',
            canAskAgain: false,
            detail: 'Media library permission is unavailable in this runtime.',
          };
        }
      }
    }
  } catch {
    return { id, status: 'denied', canAskAgain: true };
  }
}

/**
 * Real-time subscription for OS and Browser permission state updates.
 * - Web: listens to navigator.permissions PermissionStatus.onchange + window focus/visibility
 * - iOS/Android: listens to AppState 'active' (returning from OS Settings)
 */
export function subscribePermissionChanges(
  onSingleChange: (id: PermissionId, state: PermissionItemState) => void,
  onFullRefresh: () => void
): () => void {
  const cleanups: (() => void)[] = [];
  let disposed = false;

  if (Platform.OS === 'web') {
    const webPairs: readonly (readonly [PermissionId, string])[] = [
      ['location', 'geolocation'],
      ['camera', 'camera'],
      ['microphone', 'microphone'],
      ['notifications', 'notifications'],
    ];

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      for (const [id, permName] of webPairs) {
        void navigator.permissions
          .query({ name: permName as PermissionName })
          .then((statusObj) => {
            if (disposed) return;
            const handleChange = () => {
              if (!disposed) {
                onSingleChange(id, mapWebPermissionState(id, statusObj.state));
              }
            };
            statusObj.addEventListener('change', handleChange);
            cleanups.push(() => statusObj.removeEventListener('change', handleChange));
          })
          .catch(() => {});
      }
    }

    if (typeof window !== 'undefined') {
      const handleFocus = () => {
        if (!disposed) onFullRefresh();
      };
      window.addEventListener('focus', handleFocus);
      cleanups.push(() => window.removeEventListener('focus', handleFocus));
    }

    if (typeof document !== 'undefined') {
      const handleVisibility = () => {
        if (!disposed && document.visibilityState === 'visible') {
          onFullRefresh();
        }
      };
      document.addEventListener('visibilitychange', handleVisibility);
      cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibility));
    }
  } else {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (!disposed && nextState === 'active') {
        onFullRefresh();
      }
    });
    cleanups.push(() => sub.remove());
  }

  return () => {
    disposed = true;
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore cleanup error
      }
    }
  };
}

export async function openAppPermissionSettings(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidNotificationSettings(
  target: 'default' | 'promoted' | 'bubbles' | 'channel' = 'default',
  channelId?: string
): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo()) return false;
  try {
    const mod = requireOptionalNativeModule<{
      openNotificationSettings?: (t: string, c: string | null) => Promise<boolean>;
    }>('MasterHrmsLiveActivity');
    if (mod?.openNotificationSettings) {
      return Boolean(await mod.openNotificationSettings(target, channelId || null));
    }
  } catch {
    // fallback below
  }
  return openAppPermissionSettings();
}
