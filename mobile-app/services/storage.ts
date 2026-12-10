import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'mhrms_auth_token',
  REFRESH_TOKEN: 'mhrms_refresh_token',
  SESSION_ID: 'mhrms_session_id',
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
} as const;

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(key, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(key).catch(() => {});
  } catch {
    // Fallback to AsyncStorage when Android KeyStore fails or value exceeds 2048 bytes
    await AsyncStorage.setItem(key, value);
  }
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(key);
  }
  try {
    const secureVal = await SecureStore.getItemAsync(key);
    if (secureVal !== null) return secureVal;
  } catch {
    // fall through to AsyncStorage fallback
  }
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(key);
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(key).catch(() => {}),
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
