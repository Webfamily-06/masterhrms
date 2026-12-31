import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'mhrms_auth_token',
  REFRESH_TOKEN: 'mhrms_refresh_token',
  SESSION_ID: 'mhrms_session_id',
  DEVICE_UID: 'mhrms_device_uid',
  USER_PROFILE: 'mhrms_user_profile',
  TENANT_INFO: 'mhrms_tenant_info',
  ONBOARDING_DONE: 'mhrms_onboarding_v2_done',
  PERMISSIONS_DONE: 'mhrms_permissions_v1_done',
  HAS_LOGGED_IN_BEFORE: 'mhrms_has_logged_in_before',
  BIOMETRIC_PERMISSION_GRANTED: 'mhrms_biometric_perm_granted',
  BIOMETRIC_CREDENTIALS: 'mhrms_biometric_credentials',
  WEB_MEDIA_PERMISSION_GRANTED: 'mhrms_web_media_perm_granted',
  BIOMETRIC_ENABLED: 'mhrms_biometric_enabled',
  THEME_MODE: 'mhrms_theme_mode',
  OFFLINE_PUNCH_QUEUE: 'mhrms_offline_punch_queue',
  DASHBOARD_CACHE: 'mhrms_dashboard_cache',
  MOBILE_BOOTSTRAP: 'mhrms_mobile_bootstrap',
  API_ORIGIN_OVERRIDE: 'mhrms_api_origin_override',
  WORKSPACE_MODE: 'mhrms_workspace_mode',
  LAST_SIGN_IN_METHOD: 'mhrms_last_sign_in_method',
  REMEMBER_EMAIL: 'mhrms_remember_email',
  TRIAL_REMINDER: 'mhrms_trial_reminder_v1',
  USER_PRESENCE: 'mhrms_user_presence_v1',
} as const;

/**
 * Secrets & session credentials that MUST NEVER downgrade to unencrypted AsyncStorage on native iOS/Android.
 */
const STRICT_SECRET_KEYS = new Set<string>([
  STORAGE_KEYS.AUTH_TOKEN,
  STORAGE_KEYS.REFRESH_TOKEN,
  STORAGE_KEYS.SESSION_ID,
  STORAGE_KEYS.BIOMETRIC_CREDENTIALS,
]);

const SECURE_CHUNK_SIZE = 1800;
const CHUNK_META_PREFIX = '__mhrms_chunks__:';

async function clearSecureChunks(key: string): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    if (raw && raw.startsWith(CHUNK_META_PREFIX)) {
      const count = Number(raw.slice(CHUNK_META_PREFIX.length)) || 0;
      await Promise.all(
        Array.from({ length: count }, (_, idx) =>
          SecureStore.deleteItemAsync(`${key}__chunk_${idx}`).catch(() => {})
        )
      );
    }
  } catch {
    // ignore cleanup read errors
  }
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (STRICT_SECRET_KEYS.has(key) && typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
      await AsyncStorage.removeItem(key).catch(() => {});
      return;
    }
    await AsyncStorage.setItem(key, value);
    return;
  }

  try {
    await clearSecureChunks(key);
    if (value.length <= SECURE_CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } else {
      const totalChunks = Math.ceil(value.length / SECURE_CHUNK_SIZE);
      for (let idx = 0; idx < totalChunks; idx += 1) {
        const slice = value.slice(idx * SECURE_CHUNK_SIZE, (idx + 1) * SECURE_CHUNK_SIZE);
        await SecureStore.setItemAsync(`${key}__chunk_${idx}`, slice, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        });
      }
      await SecureStore.setItemAsync(key, `${CHUNK_META_PREFIX}${totalChunks}`, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
    await AsyncStorage.removeItem(key).catch(() => {});
  } catch (err) {
    // Never downgrade credentials or auth tokens to plain AsyncStorage on native devices.
    if (STRICT_SECRET_KEYS.has(key)) {
      await AsyncStorage.removeItem(key).catch(() => {});
      throw err instanceof Error ? err : new Error('Secure enclave storage unavailable');
    }
    await AsyncStorage.setItem(key, value);
  }
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (STRICT_SECRET_KEYS.has(key) && typeof window !== 'undefined' && window.sessionStorage) {
      const sessionVal = window.sessionStorage.getItem(key);
      if (sessionVal !== null) return sessionVal;
      // Purge any legacy persistent localStorage secret on read
      await AsyncStorage.removeItem(key).catch(() => {});
      return null;
    }
    return AsyncStorage.getItem(key);
  }
  try {
    const secureVal = await SecureStore.getItemAsync(key);
    if (secureVal !== null) {
      if (secureVal.startsWith(CHUNK_META_PREFIX)) {
        const count = Number(secureVal.slice(CHUNK_META_PREFIX.length)) || 0;
        const parts = await Promise.all(
          Array.from({ length: count }, (_, idx) =>
            SecureStore.getItemAsync(`${key}__chunk_${idx}`)
          )
        );
        if (parts.some((p) => p === null)) return null;
        return parts.join('');
      }
      return secureVal;
    }
  } catch {
    // Do not fall back to unencrypted AsyncStorage for strict secret keys
  }

  if (STRICT_SECRET_KEYS.has(key)) {
    // Clean up any legacy insecure copy if present from older builds
    await AsyncStorage.removeItem(key).catch(() => {});
    return null;
  }

  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
    await AsyncStorage.removeItem(key);
    return;
  }
  await Promise.all([
    clearSecureChunks(key).then(() => SecureStore.deleteItemAsync(key).catch(() => {})),
    AsyncStorage.removeItem(key).catch(() => {}),
  ]);
}

export async function setJsonItem<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function getJsonItem<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function removeItem(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}

let cachedStableDeviceUid: string | null = null;
let inFlightDeviceUidPromise: Promise<string> | null = null;

function generateCryptographicUuid(): string {
  try {
    if (typeof Crypto?.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // Fall through to Web Crypto API
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else if (typeof Crypto?.getRandomBytes === 'function') {
    bytes.set(Crypto.getRandomBytes(16));
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * P1-SESS-004 / GAP-M026: Returns a single stable per-installation Device UID persisted in
 * expo-secure-store (never regenerated from ephemeral timestamps).
 */
export async function getOrCreateStableDeviceUid(): Promise<string> {
  if (cachedStableDeviceUid) return cachedStableDeviceUid;
  if (inFlightDeviceUidPromise) return inFlightDeviceUidPromise;

  inFlightDeviceUidPromise = (async () => {
    try {
      const existing = await getSecureItem(STORAGE_KEYS.DEVICE_UID);
      if (existing && existing.trim().length >= 8) {
        cachedStableDeviceUid = existing.trim();
        return cachedStableDeviceUid;
      }
      const created = generateCryptographicUuid();
      await setSecureItem(STORAGE_KEYS.DEVICE_UID, created).catch(() => {});
      cachedStableDeviceUid = created;
      return created;
    } finally {
      inFlightDeviceUidPromise = null;
    }
  })();

  return inFlightDeviceUidPromise;
}
