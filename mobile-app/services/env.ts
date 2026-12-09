import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './storage';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const PRODUCTION_API_ORIGIN = 'https://www.masterhrms.com';
export const DEFAULT_BACKEND_PORT = 4000;
export const DEFAULT_WEB_PORT = 3000;

let runtimeApiOriginOverride: string | null = null;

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
      runtimeApiOriginOverride = normalizeApiOrigin(saved);
    }
  } catch {
    // ignore
  }
}

function extractHostFromCandidate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withScheme = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = parsed.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.exp.direct')) {
      return host;
    }
  } catch {
    const host = trimmed.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.exp.direct')) {
      return host;
    }
  }
  return null;
}

export function resolveEnvironment(): AppEnvironment {
  const explicit = (process.env.EXPO_PUBLIC_APP_ENV || '').toLowerCase().trim();
  if (explicit === 'production') return 'production';
  if (explicit === 'staging') return 'staging';
  if (explicit === 'development') return 'development';
  return typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production';
}

export function getApiBaseUrl(): string {
  if (runtimeApiOriginOverride) return runtimeApiOriginOverride;

  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    return normalizeApiOrigin(envUrl);
  }

  const env = resolveEnvironment();
  if (env === 'production') return PRODUCTION_API_ORIGIN;

  if (Platform.OS === 'web') {
    return `http://localhost:${DEFAULT_BACKEND_PORT}`;
  }

  try {
    const candidates: Array<string | undefined | null> = [
      Constants?.expoConfig?.hostUri,
      (Constants?.manifest2 as { extra?: { expoGo?: { debuggerHost?: string } } } | null)?.extra?.expoGo
        ?.debuggerHost,
      (Constants as unknown as { linkingUri?: string })?.linkingUri,
      (NativeModules?.SourceCode as { scriptURL?: string } | undefined)?.scriptURL,
    ];
    for (const candidate of candidates) {
      const host = extractHostFromCandidate(candidate);
      if (host) {
        return `http://${host}:${DEFAULT_BACKEND_PORT}`;
      }
    }
  } catch {
    // ignore
  }

  const isPhysical = Boolean(Device?.isDevice);
  if (!isPhysical && Platform.OS === 'android') {
    return `http://10.0.2.2:${DEFAULT_BACKEND_PORT}`;
  }

  return `http://localhost:${DEFAULT_BACKEND_PORT}`;
}

/**
 * Resolves the Master HRMS web origin that hosts static public assets like `/ui-assets/*`.
 * Matches the same LAN host / emulator host as the API origin in dev, and `PRODUCTION_API_ORIGIN` in prod.
 */
export function getWebAppBaseUrl(): string {
  const envWebUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL;
  if (envWebUrl && envWebUrl.trim()) {
    return envWebUrl.trim().replace(/\/+$/, '');
  }

  const env = resolveEnvironment();
  if (env === 'production') return PRODUCTION_API_ORIGIN;

  const apiBase = getApiBaseUrl();
  try {
    const parsed = new URL(apiBase);
    if (parsed.port === String(DEFAULT_BACKEND_PORT)) {
      parsed.port = String(DEFAULT_WEB_PORT);
      return parsed.origin;
    }
    return parsed.origin;
  } catch {
    return `http://localhost:${DEFAULT_WEB_PORT}`;
  }
}
