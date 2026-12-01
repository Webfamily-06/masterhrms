import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const PRODUCTION_API_ORIGIN = 'https://www.masterhrms.com';
export const DEFAULT_BACKEND_PORT = 4000;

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
    const hostUri =
      Constants?.expoConfig?.hostUri ||
      (Constants?.manifest2 as { extra?: { expoGo?: { debuggerHost?: string } } } | null)?.extra?.expoGo
        ?.debuggerHost;
    if (hostUri) {
      const host = hostUri.split(':')[0];
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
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
