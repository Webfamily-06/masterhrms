import { getApiBaseUrl } from './env';
import { getSecureItem, STORAGE_KEYS } from './storage';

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
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'x-client-platform': 'mobile',
    'x-mobile-app': 'true',
    ...(options.headers || {}),
  };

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
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const msg =
        (parsed && typeof parsed.error === 'string' && parsed.error) ||
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        `Request failed (${response.status})`;
      const code = parsed && typeof parsed.code === 'string' ? parsed.code : undefined;
      throw new ApiError(msg, response.status, code, parsed);
    }

    return (parsed as T) ?? ({} as T);
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection.', 408, 'TIMEOUT');
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error. Unable to reach server.',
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
