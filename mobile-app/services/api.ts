import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { getApiBaseUrl } from './env';
import { getOrCreateStableDeviceUid, getSecureItem, setSecureItem, STORAGE_KEYS } from './storage';
import {
  buildChallengeProofHeaders,
  buildStaticMobileAttestationHeaders,
  resolveTurnstileActionForPath,
} from '@/utils/mobile-attestation';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;
  retryAfterSeconds?: number;
  requestId?: string;

  constructor(
    message: string,
    status = 500,
    code?: string,
    data?: unknown,
    retryAfterSeconds?: number,
    requestId?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
    this.retryAfterSeconds = retryAfterSeconds;
    this.requestId = requestId;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  tenantSlug?: string;
  timeoutMs?: number;
  idempotencyKey?: string;
  _retried?: boolean;
}

export type SystemInterceptMode =
  | 'session_expired'
  | 'subscription'
  | 'maintenance'
  | 'super_admin_blocked';

type SystemInterceptHandler = (payload: {
  mode: SystemInterceptMode;
  message?: string;
  code?: string;
}) => void;

let systemInterceptHandler: SystemInterceptHandler | null = null;
let permissionVersionChangeHandler: ((version: string) => void) | null = null;
let lastObservedPermissionVersion: string | null = null;
let lastPermissionRefreshAt = 0;

export function registerSystemInterceptHandler(handler: SystemInterceptHandler | null): void {
  systemInterceptHandler = handler;
}

export function registerPermissionVersionChangeHandler(
  handler: ((version: string) => void) | null
): void {
  permissionVersionChangeHandler = handler;
}

export function resetObservedPermissionVersion(): void {
  lastObservedPermissionVersion = null;
}

function handlePermissionVersionHeader(
  headers: Headers | undefined,
  skipAuth?: boolean
): void {
  if (skipAuth || !headers) return;
  const pv = (headers.get('X-Permission-Version') || headers.get('x-permission-version') || '').trim();
  if (!pv) return;
  if (lastObservedPermissionVersion !== null && lastObservedPermissionVersion !== pv) {
    lastObservedPermissionVersion = pv;
    if (permissionVersionChangeHandler && Date.now() - lastPermissionRefreshAt > 1500) {
      lastPermissionRefreshAt = Date.now();
      permissionVersionChangeHandler(pv);
    }
  } else if (lastObservedPermissionVersion === null) {
    lastObservedPermissionVersion = pv;
  }
}

function notifySystemIntercept(status: number, code?: string, message?: string, skipAuth?: boolean): void {
  if (!systemInterceptHandler) return;
  if (code === 'SUPER_ADMIN_MOBILE_ACCESS_DENIED') {
    systemInterceptHandler({ mode: 'super_admin_blocked', code, message });
    return;
  }
  if (status === 402 || code === 'SUBSCRIPTION_EXPIRED' || code === 'SUBSCRIPTION_SUSPENDED') {
    systemInterceptHandler({ mode: 'subscription', code, message });
    return;
  }
  if (status === 503 && (code === 'MAINTENANCE_MODE' || /maintenance/i.test(message || ''))) {
    systemInterceptHandler({ mode: 'maintenance', code, message });
    return;
  }
  if (status === 403 && code === 'DEVICE_REVOKED') {
    systemInterceptHandler({ mode: 'session_expired', code, message });
    return;
  }
  if (status === 401 && !skipAuth && !String(code || '').startsWith('MAIL_')) {
    systemInterceptHandler({ mode: 'session_expired', code, message });
  }
}

let cachedDeviceUidHeader: string | null = null;

async function resolveCachedDeviceUid(): Promise<string | null> {
  if (cachedDeviceUidHeader) return cachedDeviceUidHeader;
  try {
    const uid = await getOrCreateStableDeviceUid();
    if (uid) {
      cachedDeviceUidHeader = uid;
      return uid;
    }
  } catch {
    // Non-fatal fallback
  }
  return null;
}

let inFlightRefresh: Promise<string | null> | null = null;

function generateCryptographicIdempotencyKey(): string {
  try {
    if (typeof Crypto?.randomUUID === 'function') {
      return `mob-${Crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to Web Crypto API
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    return `mob-${globalThis.crypto.randomUUID()}`;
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
  return `mob-${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function tryRefreshAuthToken(baseUrl: string = getApiBaseUrl()): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const [refreshToken, sessionId, deviceUid] = await Promise.all([
        getSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
        getSecureItem(STORAGE_KEYS.SESSION_ID),
        resolveCachedDeviceUid(),
      ]);
      if (!refreshToken || !sessionId) return null;
      const resp = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-client-platform': 'mobile',
          'x-mobile-app': 'true',
          ...(deviceUid ? { 'X-Device-Uid': deviceUid } : {}),
        },
        body: JSON.stringify({ refreshToken, sessionId }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      const nextToken = typeof data?.token === 'string' ? data.token : null;
      if (!nextToken) return null;
      await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, nextToken);
      if (typeof data?.refreshToken === 'string') {
        await setSecureItem(STORAGE_KEYS.REFRESH_TOKEN, data.refreshToken);
      }
      if (typeof data?.sessionId === 'string') {
        await setSecureItem(STORAGE_KEYS.SESSION_ID, data.sessionId);
      }
      return nextToken;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

async function resolveMobileAttestationHeaders(
  baseUrl: string,
  normalizedPath: string,
  method: string
): Promise<Record<string, string>> {
  if (method !== 'POST') return {};
  const action = resolveTurnstileActionForPath(normalizedPath);
  if (!action) return {};

  const staticKey = String(process.env.EXPO_PUBLIC_MOBILE_ATTESTATION_KEY || '').trim();
  if (staticKey) {
    return buildStaticMobileAttestationHeaders(staticKey, normalizedPath);
  }

  try {
    const resp = await fetch(`${baseUrl}/api/v1/auth/mobile-attestation/challenge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-client-platform': 'mobile',
        'x-mobile-app': 'true',
      },
      body: JSON.stringify({ action, path: normalizedPath }),
    });
    if (!resp.ok) return {};
    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (typeof data?.token === 'string' && typeof data?.challenge === 'string') {
      return buildChallengeProofHeaders(data.token, data.challenge, action);
    }
  } catch {
    // Non-fatal fallback for local dev or offline environments
  }
  return {};
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25000);

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const method = String(options.method || 'GET').toUpperCase();
  const attestationHeaders = await resolveMobileAttestationHeaders(baseUrl, normalizedPath, method);
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    Accept: 'application/json',
    'x-client-platform': 'mobile',
    'x-mobile-app': 'true',
    ...attestationHeaders,
    ...(options.headers || {}),
  };

  // CHK-07.06, P1-API-010 & P4-HR09-011: Auto-attach stable cryptographic Idempotency-Key on critical mutating mobile requests,
  // accept caller-owned `options.idempotencyKey` so retries reuse the same key, and preserve the exact key across 401 refresh retries.
  const existingIdempotencyKey =
    (typeof options.idempotencyKey === 'string' && options.idempotencyKey.trim()) ||
    headers['Idempotency-Key'] ||
    headers['X-Idempotency-Key'] ||
    headers['idempotency-key'] ||
    headers['x-idempotency-key'];
  const resolvedIdempotencyKey =
    existingIdempotencyKey ||
    ((method === 'POST' || method === 'PUT' || method === 'PATCH') &&
    /\/(payroll|disburse|billing|payments|ewa\/drawdown|sales|expenses|leave|assets|invoices|employees|addons|attendance|punch|regularization|profile|timesheet|wfh|shifts)/i.test(normalizedPath)
      ? generateCryptographicIdempotencyKey()
      : undefined);
  if (resolvedIdempotencyKey && !headers['Idempotency-Key'] && !headers['idempotency-key']) {
    headers['Idempotency-Key'] = resolvedIdempotencyKey;
  }

  if (options.tenantSlug) {
    headers['x-tenant-slug'] = options.tenantSlug;
  }

  if (!options.skipAuth) {
    const [token, deviceUid, tenantRaw] = await Promise.all([
      getSecureItem(STORAGE_KEYS.AUTH_TOKEN),
      resolveCachedDeviceUid(),
      getSecureItem(STORAGE_KEYS.TENANT_INFO),
    ]);
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (deviceUid && !headers['X-Device-Uid'] && !headers['x-device-uid']) {
      headers['X-Device-Uid'] = deviceUid;
    }
    if (tenantRaw) {
      try {
        const parsedTenant = JSON.parse(tenantRaw) as { slug?: string; id?: string };
        if (
          typeof parsedTenant?.slug === 'string' &&
          parsedTenant.slug.trim() &&
          !headers['x-tenant-slug'] &&
          !headers['X-Tenant-Slug']
        ) {
          headers['x-tenant-slug'] = parsedTenant.slug.trim();
        }
        if (
          typeof parsedTenant?.id === 'string' &&
          parsedTenant.id.trim() &&
          !headers['x-tenant-id'] &&
          !headers['X-Tenant-Id']
        ) {
          headers['x-tenant-id'] = parsedTenant.id.trim();
        }
      } catch {
        // Ignore malformed stored tenant metadata
      }
    }
  } else {
    const isCredentialAuthPath =
      /^\/api(?:\/v1)?\/auth\/(login|super-login|register|signup|forgot-password|reset-password|2fa\/|mobile-attestation\/)/i.test(
        normalizedPath
      );
    if (!isCredentialAuthPath) {
      const tenantRaw = await getSecureItem(STORAGE_KEYS.TENANT_INFO);
      if (tenantRaw) {
        try {
          const parsedTenant = JSON.parse(tenantRaw) as { slug?: string; id?: string };
          if (
            typeof parsedTenant?.slug === 'string' &&
            parsedTenant.slug.trim() &&
            !headers['x-tenant-slug'] &&
            !headers['X-Tenant-Slug']
          ) {
            headers['x-tenant-slug'] = parsedTenant.slug.trim();
          }
          if (
            typeof parsedTenant?.id === 'string' &&
            parsedTenant.id.trim() &&
            !headers['x-tenant-id'] &&
            !headers['X-Tenant-Id']
          ) {
            headers['x-tenant-id'] = parsedTenant.id.trim();
          }
        } catch {
          // Ignore malformed stored tenant metadata
        }
      }
    }
  }

  try {
    const response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body:
        options.body !== undefined
          ? isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body)
          : undefined,
      signal: controller.signal,
    });

    handlePermissionVersionHeader(response.headers, options.skipAuth);

    const text = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    const parsedCode = parsed && typeof parsed.code === 'string' ? parsed.code : '';
    if (response.status === 401 && !options.skipAuth && !options._retried && !parsedCode.startsWith('MAIL_')) {
      const refreshedToken = await tryRefreshAuthToken(baseUrl);
      if (refreshedToken) {
        return apiRequest<T>(path, {
          ...options,
          _retried: true,
          headers: {
            ...(options.headers || {}),
            ...(resolvedIdempotencyKey ? { 'Idempotency-Key': resolvedIdempotencyKey } : {}),
            Authorization: `Bearer ${refreshedToken}`,
          },
        });
      }
    }

    if (!response.ok) {
      const msg =
        (parsed && typeof parsed.error === 'string' && parsed.error) ||
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        `Request failed (${response.status})`;
      const code = parsed && typeof parsed.code === 'string' ? parsed.code : undefined;
      let retryAfterSeconds: number | undefined;
      if (response.status === 429) {
        const retryHeader = response.headers?.get('Retry-After') || response.headers?.get('retry-after');
        retryAfterSeconds = retryHeader ? Math.max(1, parseInt(retryHeader, 10) || 15) : 15;
      }
      const requestId =
        (parsed && typeof parsed.requestId === 'string' && parsed.requestId) ||
        response.headers?.get('X-Request-Id') ||
        response.headers?.get('x-request-id') ||
        undefined;
      notifySystemIntercept(response.status, code, msg, options.skipAuth);
      throw new ApiError(msg, response.status, code, parsed, retryAfterSeconds, requestId);
    }

    return (parsed as T) ?? ({} as T);
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(
        `Request timed out reaching ${baseUrl}. Check your Wi-Fi or API Server Endpoint.`,
        408,
        'TIMEOUT'
      );
    }
    throw new ApiError(
      `Unable to reach server (${baseUrl}). Check that your phone and server are on the same network.`,
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function getAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-platform': 'mobile',
    'x-mobile-app': 'true',
    ...(extra || {}),
  };
  const [token, deviceUid, tenantRaw] = await Promise.all([
    getSecureItem(STORAGE_KEYS.AUTH_TOKEN),
    resolveCachedDeviceUid(),
    getSecureItem(STORAGE_KEYS.TENANT_INFO),
  ]);
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (deviceUid && !headers['X-Device-Uid'] && !headers['x-device-uid']) {
    headers['X-Device-Uid'] = deviceUid;
  }
  if (tenantRaw) {
    try {
      const parsed = JSON.parse(tenantRaw) as { slug?: string; id?: string };
      if (typeof parsed?.slug === 'string' && parsed.slug.trim() && !headers['x-tenant-slug'] && !headers['X-Tenant-Slug']) {
        headers['x-tenant-slug'] = parsed.slug.trim();
      }
      if (typeof parsed?.id === 'string' && parsed.id.trim() && !headers['x-tenant-id'] && !headers['X-Tenant-Id']) {
        headers['x-tenant-id'] = parsed.id.trim();
      }
    } catch {
      // Ignore malformed stored tenant metadata
    }
  }
  return headers;
}

export interface ApiUploadOptions {
  method?: 'POST' | 'PUT' | 'PATCH';
  headers?: Record<string, string>;
  tenantSlug?: string;
  timeoutMs?: number;
  idempotencyKey?: string;
  onProgress?: (percent: number) => void;
  _retried?: boolean;
}

/**
 * Native iOS & Android multipart upload using React Native's native XMLHttpRequest.
 *
 * WHY: Expo SDK 55+ replaces `global.fetch` with `expo/fetch` (WinterCG), whose
 * `convertFormDataAsync()` throws `"Unsupported FormDataPart implementation"` on
 * React Native `{ uri, name, type }` file parts. Native `XMLHttpRequest` delegates
 * directly to `RCTNetworking` (iOS `NSURLSession`) and `NetworkingModule` (Android
 * `OkHttp`), streaming `file://` and `content://` files natively without loading
 * large videos/bulk images into Hermes JS memory AND exposing real upload progress.
 */
function nativeXhrUpload(
  url: string,
  method: string,
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs: number,
  onProgress?: (percent: number) => void
): Promise<{
  status: number;
  text: string;
  permissionVersion?: string | null;
  retryAfterHeader?: string | null;
  requestIdHeader?: string | null;
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = timeoutMs;

    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === 'content-type') continue;
      xhr.setRequestHeader(k, v);
    }

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100))));
        }
      };
    }

    xhr.onload = () => {
      onProgress?.(100);
      resolve({
        status: xhr.status,
        text: typeof xhr.responseText === 'string' ? xhr.responseText : '',
        permissionVersion: xhr.getResponseHeader('X-Permission-Version'),
        retryAfterHeader: xhr.getResponseHeader('Retry-After'),
        requestIdHeader: xhr.getResponseHeader('X-Request-Id'),
      });
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          `Network error during upload to ${url}. Check that your phone and server are reachable.`,
          0,
          'NETWORK_ERROR'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(new ApiError('Upload timed out. Please check your connection and try again.', 408, 'TIMEOUT'));
    };

    xhr.onabort = () => {
      reject(new ApiError('Upload was cancelled.', 499, 'ABORTED'));
    };

    xhr.send(formData as unknown as Document | XMLHttpRequestBodyInit);
  });
}

export async function apiUpload<T = unknown>(
  path: string,
  formData: FormData,
  options: ApiUploadOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;
  const method = options.method || 'POST';
  const timeoutMs = options.timeoutMs ?? 120000;

  // IMPORTANT: Never set Content-Type manually on FormData so XHR/fetch attaches the multipart boundary
  const headers = await getAuthHeaders({
    ...(options.tenantSlug ? { 'x-tenant-slug': options.tenantSlug } : {}),
    ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
    ...(options.headers || {}),
  });
  delete headers['Content-Type'];
  delete headers['content-type'];

  const handleUploadResponse = async (
    status: number,
    text: string,
    retryAfterHeader?: string | null,
    requestIdHeader?: string | null
  ): Promise<T> => {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (status === 401 && !options._retried) {
      const refreshedToken = await tryRefreshAuthToken(baseUrl);
      if (refreshedToken) {
        return apiUpload<T>(path, formData, {
          ...options,
          _retried: true,
          headers: {
            ...(options.headers || {}),
            Authorization: `Bearer ${refreshedToken}`,
          },
        });
      }
    }

    if (status < 200 || status >= 300) {
      const msg =
        (parsed && typeof parsed.error === 'string' && parsed.error) ||
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        `Upload failed (${status})`;
      const code = parsed && typeof parsed.code === 'string' ? parsed.code : undefined;
      const retryAfterSeconds =
        status === 429
          ? retryAfterHeader
            ? Math.max(1, parseInt(retryAfterHeader, 10) || 15)
            : 15
          : undefined;
      const requestId =
        (parsed && typeof parsed.requestId === 'string' && parsed.requestId) ||
        requestIdHeader ||
        undefined;
      notifySystemIntercept(status, code, msg, false);
      throw new ApiError(msg, status, code, parsed, retryAfterSeconds, requestId);
    }

    return (parsed as T) ?? ({} as T);
  };

  if (Platform.OS !== 'web') {
    const res = await nativeXhrUpload(url, method, headers, formData, timeoutMs, options.onProgress);
    if (res.permissionVersion) {
      handlePermissionVersionHeader(
        { get: (name: string) => (name.toLowerCase() === 'x-permission-version' ? res.permissionVersion || null : null) } as unknown as Headers,
        false
      );
    }
    return handleUploadResponse(res.status, res.text, res.retryAfterHeader, res.requestIdHeader);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: formData,
      signal: controller.signal,
    });
    handlePermissionVersionHeader(response.headers, false);

    const text = await response.text();
    options.onProgress?.(100);
    return await handleUploadResponse(
      response.status,
      text,
      response.headers.get('Retry-After') || response.headers.get('retry-after'),
      response.headers.get('X-Request-Id') || response.headers.get('x-request-id')
    );
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Upload timed out. Please check your connection.', 408, 'TIMEOUT');
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error during upload.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function unwrapData<T>(res: unknown, fallback: T): T {
  if (res && typeof res === 'object' && 'data' in res) {
    const d = (res as { data?: T }).data;
    return d !== undefined ? d : fallback;
  }
  return (res as T) ?? fallback;
}
