import { Platform } from 'react-native';
import { getApiBaseUrl } from './env';
import { getSecureItem, setSecureItem, STORAGE_KEYS } from './storage';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status = 500, code?: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  tenantSlug?: string;
  timeoutMs?: number;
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

export function registerSystemInterceptHandler(handler: SystemInterceptHandler | null): void {
  systemInterceptHandler = handler;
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
  if (status === 401 && !skipAuth && !String(code || '').startsWith('MAIL_')) {
    systemInterceptHandler({ mode: 'session_expired', code, message });
  }
}

let inFlightRefresh: Promise<string | null> | null = null;

async function tryRefreshAuthToken(baseUrl: string): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const [refreshToken, sessionId] = await Promise.all([
        getSecureItem(STORAGE_KEYS.REFRESH_TOKEN),
        getSecureItem(STORAGE_KEYS.SESSION_ID),
      ]);
      if (!refreshToken || !sessionId) return null;
      const resp = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-client-platform': 'mobile',
          'x-mobile-app': 'true',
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
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    Accept: 'application/json',
    'x-client-platform': 'mobile',
    'x-mobile-app': 'true',
    ...(options.headers || {}),
  };

  // CHK-07.06: Auto-attach stable Idempotency-Key on critical mutating mobile requests (preserved across 401 refresh retries)
  if (
    (method === 'POST' || method === 'PUT' || method === 'PATCH') &&
    !headers['Idempotency-Key'] &&
    !headers['X-Idempotency-Key'] &&
    /\/(payroll|disburse|billing|payments|ewa\/drawdown|sales|expenses|leave|assets|invoices)/i.test(normalizedPath)
  ) {
    headers['Idempotency-Key'] = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  if (options.tenantSlug) {
    headers['x-tenant-slug'] = options.tenantSlug;
  }

  if (!options.skipAuth) {
    const token = await getSecureItem(STORAGE_KEYS.AUTH_TOKEN);
    if (token) {
      headers.Authorization = `Bearer ${token}`;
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
      notifySystemIntercept(response.status, code, msg, options.skipAuth);
      throw new ApiError(msg, response.status, code, parsed);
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
  const token = await getSecureItem(STORAGE_KEYS.AUTH_TOKEN);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface ApiUploadOptions {
  method?: 'POST' | 'PUT' | 'PATCH';
  headers?: Record<string, string>;
  timeoutMs?: number;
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
): Promise<{ status: number; text: string }> {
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
  const headers = await getAuthHeaders(options.headers);
  delete headers['Content-Type'];
  delete headers['content-type'];

  const handleUploadResponse = async (status: number, text: string): Promise<T> => {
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
      notifySystemIntercept(status, code, msg, false);
      throw new ApiError(msg, status, code, parsed);
    }

    return (parsed as T) ?? ({} as T);
  };

  if (Platform.OS !== 'web') {
    const res = await nativeXhrUpload(url, method, headers, formData, timeoutMs, options.onProgress);
    return handleUploadResponse(res.status, res.text);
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
    const text = await response.text();
    options.onProgress?.(100);
    return await handleUploadResponse(response.status, text);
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
