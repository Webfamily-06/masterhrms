import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './storage';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const PRODUCTION_API_ORIGIN = 'https://www.masterhrms.com';
export const DEFAULT_BACKEND_PORT = 4000;
export const DEFAULT_WEB_PORT = 3000;

let runtimeApiOriginOverride: string | null = null;

const LOCAL_LOOPBACK_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;

export function normalizeApiOrigin(url: string): string {
  if (!url || typeof url !== 'string') return '';
  let cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/api/v1')) cleaned = cleaned.slice(0, -7);
  else if (cleaned.endsWith('/api')) cleaned = cleaned.slice(0, -4);
  return cleaned.replace(/\/+$/, '');
}

export function setRuntimeApiOrigin(url: string | null): void {
  runtimeApiOriginOverride = url ? normalizeApiOrigin(url) : null;
  if (runtimeApiOriginOverride) {
    void AsyncStorage.setItem(STORAGE_KEYS.API_ORIGIN_OVERRIDE, runtimeApiOriginOverride).catch(() => {});
  } else {
    void AsyncStorage.removeItem(STORAGE_KEYS.API_ORIGIN_OVERRIDE).catch(() => {});
  }
}

export async function hydrateRuntimeApiOrigin(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEYS.API_ORIGIN_OVERRIDE);
    if (saved && saved.trim()) {
      const normalized = normalizeApiOrigin(saved);
      // Clear any stale localhost/emulator override so phones always reach https://www.masterhrms.com
      if (LOCAL_LOOPBACK_PATTERN.test(normalized)) {
        runtimeApiOriginOverride = null;
        await AsyncStorage.removeItem(STORAGE_KEYS.API_ORIGIN_OVERRIDE).catch(() => {});
        return;
      }
      runtimeApiOriginOverride = normalized;
    }
  } catch {
    // ignore
  }
}

export function resolveEnvironment(): AppEnvironment {
  const explicit = (process.env.EXPO_PUBLIC_APP_ENV || '').toLowerCase().trim();
  if (explicit === 'development') return 'development';
  if (explicit === 'staging') return 'staging';
  return 'production';
}

export function getApiBaseUrl(): string {
  if (runtimeApiOriginOverride) return runtimeApiOriginOverride;

  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    return normalizeApiOrigin(envUrl);
  }

  // Always default to live production domain https://www.masterhrms.com (no localhost:3000 / localhost:4000)
  return PRODUCTION_API_ORIGIN;
}

/**
 * Resolves the Master HRMS web origin that hosts static public assets like `/ui-assets/*`.
 * Defaults to live production domain `https://www.masterhrms.com`.
 */
export function getWebAppBaseUrl(): string {
  const envWebUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL;
  if (envWebUrl && envWebUrl.trim()) {
    return envWebUrl.trim().replace(/\/+$/, '');
  }

  return getApiBaseUrl();
}
