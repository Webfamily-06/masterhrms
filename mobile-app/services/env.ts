import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './storage';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const PRODUCTION_API_ORIGIN = 'https://www.masterhrms.com';
export const DEFAULT_BACKEND_PORT = 4000;
export const DEFAULT_WEB_PORT = 3000;

let runtimeApiOriginOverride: string | null = null;

const LOCAL_LOOPBACK_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;
const PRIVATE_LAN_PATTERN =
  /^https?:\/\/(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?(\/|$)/i;
const IPV4_HOST_PATTERN =
  /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

/**
 * Extracts the live LAN IP of the currently running Metro dev server (e.g. `10.135.249.209`)
 * so mobile dev builds automatically stay connected even when Wi-Fi / hotspot DHCP assigns a new IP.
 */
function getLiveDevHostIp(): string | null {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const h = window.location?.hostname || '';
      if (IPV4_HOST_PATTERN.test(h)) return h;
      return null;
    }
    const rawHostUri =
      Constants.expoConfig?.hostUri ||
      (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
        ?.manifest2?.extra?.expoClient?.hostUri ||
      (Constants as unknown as { manifest?: { debuggerHost?: string } })?.manifest?.debuggerHost ||
      '';
    if (!rawHostUri || typeof rawHostUri !== 'string') return null;
    const host = rawHostUri.replace(/^https?:\/\//i, '').split(':')[0]?.trim() || '';
    return IPV4_HOST_PATTERN.test(host) ? host : null;
  } catch {
    return null;
  }
}

function swapStaleLanHost(url: string, fallbackPort: number): string {
  if (!PRIVATE_LAN_PATTERN.test(url)) return url;
  const liveIp = getLiveDevHostIp();
  if (!liveIp) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== liveIp) {
      const port = parsed.port || String(fallbackPort);
      return `${parsed.protocol}//${liveIp}:${port}`;
    }
  } catch {
    return `http://${liveIp}:${fallbackPort}`;
  }
  return url;
}

export function normalizeApiOrigin(url: string): string {
  if (!url || typeof url !== 'string') return '';
  let cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/api/v1')) cleaned = cleaned.slice(0, -7);
  else if (cleaned.endsWith('/api')) cleaned = cleaned.slice(0, -4);
  return cleaned.replace(/\/+$/, '');
}

export function isAllowedRuntimeApiOrigin(url: string): boolean {
  const normalized = normalizeApiOrigin(url);
  if (!normalized) return false;
  if (resolveEnvironment() === 'production') {
    return /^https:\/\//i.test(normalized) && !LOCAL_LOOPBACK_PATTERN.test(normalized) && !PRIVATE_LAN_PATTERN.test(normalized);
  }
  return /^https?:\/\//i.test(normalized);
}

export function setRuntimeApiOrigin(url: string | null): void {
  const cleaned = url ? normalizeApiOrigin(url) : null;
  if (cleaned && !isAllowedRuntimeApiOrigin(cleaned)) {
    runtimeApiOriginOverride = null;
    void AsyncStorage.removeItem(STORAGE_KEYS.API_ORIGIN_OVERRIDE).catch(() => {});
    return;
  }
  runtimeApiOriginOverride = cleaned;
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
      const liveDevIp = getLiveDevHostIp();
      const isMismatchedDevLan =
        resolveEnvironment() === 'development' &&
        PRIVATE_LAN_PATTERN.test(normalized) &&
        Boolean(liveDevIp) &&
        !normalized.includes(`//${liveDevIp}`);
      // Clear any stale localhost/emulator override, stale DHCP LAN IP, or non-HTTPS/private LAN IP in production builds
      const isStaleDevOrigin =
        !isAllowedRuntimeApiOrigin(normalized) ||
        LOCAL_LOOPBACK_PATTERN.test(normalized) ||
        isMismatchedDevLan;
      if (isStaleDevOrigin) {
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
  if (runtimeApiOriginOverride) {
    return resolveEnvironment() === 'development'
      ? swapStaleLanHost(runtimeApiOriginOverride, DEFAULT_BACKEND_PORT)
      : runtimeApiOriginOverride;
  }

  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    const normalized = normalizeApiOrigin(envUrl);
    return resolveEnvironment() === 'development'
      ? swapStaleLanHost(normalized, DEFAULT_BACKEND_PORT)
      : normalized;
  }

  // During local development on a device/emulator, auto-target the live Metro host IP on port 4000
  if (resolveEnvironment() === 'development') {
    const liveIp = getLiveDevHostIp();
    if (liveIp) {
      return `http://${liveIp}:${DEFAULT_BACKEND_PORT}`;
    }
  }

  // During local Expo Web testing (http://localhost:8081), talk to local backend on port 4000
  // to avoid cross-origin CORS blocks against production and test local API changes cleanly.
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1')
  ) {
    return `http://${window.location.hostname}:${DEFAULT_BACKEND_PORT}`;
  }

  // Native iOS / Android builds & deployed web always default to live production domain
  return PRODUCTION_API_ORIGIN;
}

/**
 * Resolves the Master HRMS web origin that hosts static public assets like `/ui-assets/*`.
 * Defaults to live production domain `https://www.masterhrms.com`.
 */
export function getWebAppBaseUrl(): string {
  const envWebUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL;
  if (envWebUrl && envWebUrl.trim()) {
    const cleaned = envWebUrl.trim().replace(/\/+$/, '');
    return resolveEnvironment() === 'development'
      ? swapStaleLanHost(cleaned, DEFAULT_WEB_PORT)
      : cleaned;
  }

  // On local Expo Web, Next.js static assets (/ui-assets/*) live on port 3000
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1')
  ) {
    return `http://${window.location.hostname}:${DEFAULT_WEB_PORT}`;
  }

  return getApiBaseUrl();
}
