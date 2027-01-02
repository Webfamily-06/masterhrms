/**
 * Backend API Client for Master HRMS (Node.js + Express + PostgreSQL)
 *
 * Security & Reliability Standards (Stage 3 Hardened):
 * - CHK-04.01/04.03: Relies on server-set HttpOnly cookies (`credentials: "include"`) and
 *   in-memory token cache instead of persisting JWTs in JS-readable localStorage or document.cookie.
 * - CHK-04.02: Single-flight silent 401 refresh via POST /api/v1/auth/refresh.
 * - CHK-07.06: Automatic UUID Idempotency-Key generation on critical mutating requests.
 * - CHK-10.03: Graceful HTTP 429 handling honoring Retry-After headers without retry storms.
 */

export const resolveServerApiUrl = (): string => {
  const envUrl =
    (typeof process !== "undefined" && process.env?.INTERNAL_API_URL) ||
    (typeof process !== "undefined" && process.env?.SERVER_URL) ||
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL);

  if (envUrl && typeof envUrl === "string" && envUrl.trim().length > 0) {
    const clean = envUrl.trim().replace(/\/+$/, "");
    return clean.endsWith("/api") ? clean : `${clean}/api`;
  }

  if (typeof process !== "undefined" && process.env?.NODE_ENV === "production") {
    throw new Error(
      "[MASTERHRMS Configuration Error] SSR execution requires an absolute backend API URL. " +
        "Please configure INTERNAL_API_URL, SERVER_URL, or NEXT_PUBLIC_API_URL in your deployment environment."
    );
  }

  return "http://127.0.0.1:4000/api";
};

export const API_URL =
  typeof window !== "undefined"
    ? "/api"
    : typeof process !== "undefined" &&
        process.env?.NODE_ENV === "production" &&
        !process.env?.INTERNAL_API_URL &&
        !process.env?.SERVER_URL &&
        !process.env?.NEXT_PUBLIC_API_URL
      ? ""
      : resolveServerApiUrl();

export const API_BASE =
  (typeof process !== "undefined" && process.env?.INTERNAL_API_URL
    ? `${process.env.INTERNAL_API_URL.replace(/\/+$/, "")}/api`
    : undefined) ||
  (typeof process !== "undefined" && process.env?.SERVER_URL
    ? `${process.env.SERVER_URL.replace(/\/+$/, "")}/api`
    : undefined) ||
  (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL) ||
  (typeof import.meta !== "undefined" && (import.meta as any)?.env?.VITE_API_URL) ||
  (typeof window !== "undefined"
    ? "/api"
    : typeof process !== "undefined" &&
        process.env?.NODE_ENV === "production" &&
        !process.env?.INTERNAL_API_URL &&
        !process.env?.SERVER_URL &&
        !process.env?.NEXT_PUBLIC_API_URL
      ? ""
      : resolveServerApiUrl());

export interface PqcTokenProof {
  alg?: string;
  keyId?: string;
  signatureB64u: string;
  tokenDigest?: string;
  sigHash?: string;
}

export const AUTH_SESSION_HINT_COOKIE = "hrms_session_present";

// Memory-only token holder (never written to localStorage or JS document.cookie per CHK-04.01/04.03)
let inMemoryAccessToken = "";
let inMemoryPqcProof: PqcTokenProof | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let refreshBlockedUntil = 0;
let lastSessionExpiredDispatchAt = 0;
let lastObservedPermissionVersion: string | null = null;
let lastPermissionVersionDispatchAt = 0;

export function resetObservedPermissionVersion() {
  lastObservedPermissionVersion = null;
}

/**
 * Checks the non-secret server-issued `hrms_session_present=1` indicator cookie
 * (contains zero JWT/PII) so client shells and hooks recognize active HttpOnly
 * cookie sessions across full-page reloads and tenant subdomains.
 */
export function hasSessionCookieHint(): boolean {
  if (typeof document === "undefined") return false;
  try {
    return document.cookie
      .split(";")
      .some((part) => part.trim() === `${AUTH_SESSION_HINT_COOKIE}=1`);
  } catch {
    return false;
  }
}

export function hasActiveAuthSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(getAuthToken() || hasSessionCookieHint());
}

function clearSessionCookieHint() {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  try {
    document.cookie = `${AUTH_SESSION_HINT_COOKIE}=; path=/; max-age=0`;
    const host = window.location.hostname.toLowerCase();
    const parts = host.split(".");
    if (parts.length >= 2 && host !== "localhost" && !/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && !host.endsWith(".vercel.app")) {
      const rootDomain = parts.slice(-2).join(".");
      document.cookie = `${AUTH_SESSION_HINT_COOKIE}=; path=/; domain=.${rootDomain}; max-age=0`;
    }
  } catch {}
}

function purgeLegacyBrowserTokenStorage() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("hrms_auth_token");
    localStorage.removeItem("auth_token");
    localStorage.removeItem("token");
    localStorage.removeItem("master_hrms_token");
    localStorage.removeItem("hrms_pqc_proof");
    localStorage.removeItem("hrms_super_admin_backup_token");
    localStorage.removeItem("hrms_tenant_admin_backup_token");
  } catch {}
}

export function getAuthToken(): string {
  if (typeof window === "undefined") return "";
  if (inMemoryAccessToken) return inMemoryAccessToken;
  // One-time read-only migration compatibility for pre-upgrade tabs; never persists back to localStorage
  try {
    const legacy =
      localStorage.getItem("hrms_auth_token") ||
      localStorage.getItem("auth_token") ||
      localStorage.getItem("token") ||
      "";
    if (legacy) {
      inMemoryAccessToken = legacy;
      purgeLegacyBrowserTokenStorage();
      return inMemoryAccessToken;
    }
  } catch {}
  return "";
}

function getToken(): string | null {
  const token = getAuthToken();
  return token || null;
}

export function getAuthHeaders(extraHeaders?: HeadersInit): HeadersInit {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (typeof window !== "undefined") {
    try {
      const activeStoreId = localStorage.getItem("masterhrms_active_store_id");
      if (activeStoreId && activeStoreId !== "all") {
        headers["X-Store-Id"] = activeStoreId;
      }
    } catch {}
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return {
    ...headers,
    ...extraHeaders,
  };
}

export function setToken(token: string, pqcProof?: PqcTokenProof | null) {
  inMemoryAccessToken = token || "";
  inMemoryPqcProof = pqcProof?.signatureB64u ? pqcProof : null;
  lastObservedPermissionVersion = null;
  if (token) {
    refreshBlockedUntil = 0;
  }

  if (typeof window !== "undefined") {
    // Purge legacy localStorage JWT keys so active sessions stay strictly HttpOnly cookie + memory
    purgeLegacyBrowserTokenStorage();
  }

  try {
    const parts = token.split(".");
    if (parts.length >= 2) {
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split("")
          .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
          .join("")
      );
      const payload = JSON.parse(jsonPayload);
      const existingRaw = typeof window !== "undefined" ? sessionStorage.getItem("hrms_user_meta") : null;
      let userObj = existingRaw ? JSON.parse(existingRaw) : {};
      userObj = {
        ...userObj,
        id: payload.userId || payload.id || userObj.id,
        userId: payload.userId || payload.id || userObj.userId,
        email: payload.email || userObj.email,
        tenantId: payload.tenantId || userObj.tenantId,
        roles: Array.isArray(payload.roles) ? payload.roles : userObj.roles || [],
      };
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem("hrms_user_meta", JSON.stringify(userObj));
          // Keep minimal non-secret UI display metadata only (no JWT, no permissions dump)
          localStorage.setItem("hrms_user", JSON.stringify(userObj));
        } catch {}
      }
    }
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("auth-token-changed"));
  }
}

export function clearToken() {
  inMemoryAccessToken = "";
  inMemoryPqcProof = null;
  lastObservedPermissionVersion = null;
  if (typeof window !== "undefined") {
    try {
      const rawUser = sessionStorage.getItem("hrms_user_meta") || localStorage.getItem("hrms_user");
      const user = rawUser ? JSON.parse(rawUser) : null;
      window.dispatchEvent(
        new CustomEvent("hrms:auth-logout", {
          detail: {
            tenantId: user?.tenantId,
            userId: user?.userId || user?.id,
          },
        })
      );
    } catch {}
    purgeLegacyBrowserTokenStorage();
    clearSessionCookieHint();
    try {
      localStorage.removeItem("hrms_user");
      sessionStorage.removeItem("hrms_user_meta");
      sessionStorage.removeItem("mfa_temp_token");
      sessionStorage.removeItem("mfa_dev_otp");
    } catch {}
    window.dispatchEvent(new Event("auth-token-changed"));
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: any,
    public retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function formatInventoryError(err: unknown, defaultMessage = "Inventory operation failed"): string {
  if (err instanceof ApiError) {
    if (err.status === 409 || err.code === "INSUFFICIENT_STOCK") {
      const details = err.details;
      if (details?.requested !== undefined && details?.available !== undefined) {
        return `Insufficient stock! Requested: ${details.requested}, Available: ${details.available}`;
      }
      return err.message || "Insufficient stock for this operation.";
    }
    return err.message;
  }

  if (err && typeof err === "object") {
    const anyErr = err as any;
    const data = anyErr.response?.data || anyErr.data || anyErr;
    if (data.status === 409 || data.code === "INSUFFICIENT_STOCK" || anyErr.status === 409) {
      const details = data.details || anyErr.details;
      if (details?.requested !== undefined && details?.available !== undefined) {
        return `Insufficient stock! Requested: ${details.requested}, Available: ${details.available}`;
      }
      if (data.error) return data.error;
    }
    if (anyErr.message) return anyErr.message;
    if (data.error) return data.error;
  }

  if (err instanceof Error) {
    return err.message;
  }
  return defaultMessage;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

const IDEMPOTENT_MUTATION_PATTERN =
  /\/(payroll|bank-disbursement|disburse|billing|payments|addons\/[^/]+\/(checkout|install|verify)|ewa\/drawdown|sales|expenses|leave|employees\/(import|quick-hire)|assets\/[^/]+\/(assign|allocate)|invoices)/i;

async function attemptSilentRefresh(base: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  // Prevent 401 refresh storms when logged out or already rate-limited
  if (Date.now() < refreshBlockedUntil) return false;
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${base}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        if (res.status === 429) {
          const retryHeader = res.headers.get("Retry-After");
          const retrySec = retryHeader ? Math.max(15, parseInt(retryHeader, 10) || 60) : 60;
          refreshBlockedUntil = Date.now() + retrySec * 1000;
        } else if (res.status === 401 || res.status === 403) {
          // No valid refresh cookie — pause further silent refresh calls and clear stale hint
          refreshBlockedUntil = Date.now() + 30_000;
          clearSessionCookieHint();
        } else {
          refreshBlockedUntil = Date.now() + 10_000;
        }
        return false;
      }
      const body = await res.json().catch(() => null);
      if (body?.token) {
        setToken(body.token);
      }
      refreshBlockedUntil = 0;
      return true;
    } catch {
      refreshBlockedUntil = Date.now() + 10_000;
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit & { _retriedAfterRefresh?: boolean } = {}
): Promise<T> {
  const { _retriedAfterRefresh, ...fetchOptions } = options;
  const method = String(fetchOptions.method || "GET").toUpperCase();
  const headers = new Headers(fetchOptions.headers || {});

  if (!headers.has("Content-Type") && !(fetchOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (typeof window !== "undefined" && !headers.has("X-Store-Id")) {
    try {
      const activeStoreId = localStorage.getItem("masterhrms_active_store_id");
      if (activeStoreId && activeStoreId !== "all") {
        headers.set("X-Store-Id", activeStoreId);
      }
    } catch {}
  }

  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    if (inMemoryPqcProof?.signatureB64u && !headers.has("X-PQC-Signature")) {
      headers.set("X-PQC-Signature", String(inMemoryPqcProof.signatureB64u));
    }
  }

  // CHK-07.06: Auto-attach stable UUID Idempotency-Key on critical mutating endpoints
  if (
    (method === "POST" || method === "PUT" || method === "PATCH") &&
    !headers.has("Idempotency-Key") &&
    !headers.has("X-Idempotency-Key") &&
    IDEMPOTENT_MUTATION_PATTERN.test(endpoint)
  ) {
    headers.set("Idempotency-Key", generateIdempotencyKey());
  }

  if (typeof window !== "undefined") {
    if (!headers.has("X-App-Host") && window.location.host) {
      headers.set("X-App-Host", window.location.host);
    }
    if (!headers.has("X-App-Path") && window.location.pathname) {
      headers.set("X-App-Path", window.location.pathname);
    }
  }

  const base = API_BASE || resolveServerApiUrl();
  let cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  if (base.endsWith("/api") && cleanEndpoint.startsWith("/api/")) {
    cleanEndpoint = cleanEndpoint.substring(4);
  }
  const url = `${base}${cleanEndpoint}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: fetchOptions.credentials ?? "include",
    });
  } catch (err: any) {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      window.dispatchEvent(new CustomEvent("network:offline"));
    }
    throw new ApiError(err?.message || "Network request failed. You may be offline.", 0);
  }

  // P1-RBAC-002: Detect live RBAC permission version changes and refresh session/bootstrap non-blockingly
  if (typeof window !== "undefined") {
    const serverPermVersion = response.headers.get("X-Permission-Version")?.trim();
    if (serverPermVersion) {
      if (
        lastObservedPermissionVersion !== null &&
        lastObservedPermissionVersion !== serverPermVersion
      ) {
        lastObservedPermissionVersion = serverPermVersion;
        if (Date.now() - lastPermissionVersionDispatchAt > 1000) {
          lastPermissionVersionDispatchAt = Date.now();
          window.dispatchEvent(
            new CustomEvent("hrms:permissions-updated", {
              detail: { permissionVersion: Number(serverPermVersion) || serverPermVersion },
            })
          );
        }
      } else if (lastObservedPermissionVersion === null) {
        lastObservedPermissionVersion = serverPermVersion;
      }
    }
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errCode = typeof data?.code === "string" ? data.code : "";

    // CHK-04.02: Attempt one silent HttpOnly cookie refresh on 401 before signaling session expiry
    if (
      response.status === 401 &&
      !_retriedAfterRefresh &&
      !errCode.startsWith("MAIL_") &&
      !cleanEndpoint.startsWith("/auth/login") &&
      !cleanEndpoint.startsWith("/auth/super-login") &&
      !cleanEndpoint.startsWith("/auth/register") &&
      !cleanEndpoint.startsWith("/auth/refresh") &&
      !cleanEndpoint.startsWith("/auth/logout")
    ) {
      const refreshed = await attemptSilentRefresh(base);
      if (refreshed) {
        const retryHeaders = new Headers(fetchOptions.headers || {});
        retryHeaders.delete("Authorization");
        return apiRequest<T>(endpoint, {
          ...fetchOptions,
          headers: retryHeaders,
          _retriedAfterRefresh: true,
        });
      }
      if (typeof window !== "undefined" && Date.now() - lastSessionExpiredDispatchAt > 3000) {
        lastSessionExpiredDispatchAt = Date.now();
        window.dispatchEvent(
          new CustomEvent("auth:session-expired", {
            detail: { path: window.location.pathname, message: data.error },
          })
        );
      }
    }

    // CHK-10.03: Graceful 429 rate-limit handling with Retry-After parsing
    if (response.status === 429) {
      const retryHeader = response.headers.get("Retry-After");
      const retryAfterSeconds = retryHeader ? Math.max(1, parseInt(retryHeader, 10) || 15) : 15;
      const friendlyMsg =
        data.error ||
        `Too many requests. Please wait ${retryAfterSeconds} seconds before trying again.`;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("api:rate-limited", {
            detail: { endpoint: cleanEndpoint, retryAfterSeconds, message: friendlyMsg },
          })
        );
      }
      throw new ApiError(friendlyMsg, 429, data.code || "RATE_LIMITED", data.details ?? data, retryAfterSeconds);
    }

    if (response.status === 403) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("auth:forbidden", {
            detail: { endpoint: cleanEndpoint, message: data.error },
          })
        );
      }
    }

    if (response.status === 503 && data?.code === "SYSTEM_MAINTENANCE") {
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/maintenance")) {
        window.location.href = "/maintenance";
      }
    }

    throw new ApiError(
      data.error || `Request failed with status ${response.status}`,
      response.status,
      data.code,
      data.details ?? data
    );
  }

  return data as T;
}

export async function apiRequestBlob(
  endpoint: string,
  options: RequestInit & { _retriedAfterRefresh?: boolean } = {}
): Promise<Blob> {
  const { _retriedAfterRefresh, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});

  if (typeof window !== "undefined" && !headers.has("X-Store-Id")) {
    try {
      const activeStoreId = localStorage.getItem("masterhrms_active_store_id");
      if (activeStoreId && activeStoreId !== "all") {
        headers.set("X-Store-Id", activeStoreId);
      }
    } catch {}
  }

  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    if (inMemoryPqcProof?.signatureB64u && !headers.has("X-PQC-Signature")) {
      headers.set("X-PQC-Signature", String(inMemoryPqcProof.signatureB64u));
    }
  }

  if (typeof window !== "undefined") {
    if (!headers.has("X-App-Host") && window.location.host) {
      headers.set("X-App-Host", window.location.host);
    }
    if (!headers.has("X-App-Path") && window.location.pathname) {
      headers.set("X-App-Path", window.location.pathname);
    }
  }

  const base = API_BASE || resolveServerApiUrl();
  let cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  if (base.endsWith("/api") && cleanEndpoint.startsWith("/api/")) {
    cleanEndpoint = cleanEndpoint.substring(4);
  }
  const url = `${base}${cleanEndpoint}`;

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
    credentials: fetchOptions.credentials ?? "include",
  });

  if (typeof window !== "undefined") {
    const serverPermVersion = response.headers.get("X-Permission-Version")?.trim();
    if (serverPermVersion) {
      if (
        lastObservedPermissionVersion !== null &&
        lastObservedPermissionVersion !== serverPermVersion
      ) {
        lastObservedPermissionVersion = serverPermVersion;
        if (Date.now() - lastPermissionVersionDispatchAt > 1000) {
          lastPermissionVersionDispatchAt = Date.now();
          window.dispatchEvent(
            new CustomEvent("hrms:permissions-updated", {
              detail: { permissionVersion: Number(serverPermVersion) || serverPermVersion },
            })
          );
        }
      } else if (lastObservedPermissionVersion === null) {
        lastObservedPermissionVersion = serverPermVersion;
      }
    }
  }

  if (response.status === 401 && !_retriedAfterRefresh) {
    const refreshed = await attemptSilentRefresh(base);
    if (refreshed) {
      const retryHeaders = new Headers(fetchOptions.headers || {});
      retryHeaders.delete("Authorization");
      return apiRequestBlob(endpoint, {
        ...fetchOptions,
        headers: retryHeaders,
        _retriedAfterRefresh: true,
      });
    }
  }

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    if (response.status === 429) {
      const retryHeader = response.headers.get("Retry-After");
      const retryAfterSeconds = retryHeader ? Math.max(1, parseInt(retryHeader, 10) || 15) : 15;
      const friendlyMsg =
        errJson.error ||
        `Too many requests. Please wait ${retryAfterSeconds} seconds before trying again.`;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("api:rate-limited", {
            detail: { endpoint: cleanEndpoint, retryAfterSeconds, message: friendlyMsg },
          })
        );
      }
      throw new ApiError(
        friendlyMsg,
        429,
        errJson.code || "RATE_LIMITED",
        errJson.details ?? errJson,
        retryAfterSeconds
      );
    }
    throw new ApiError(
      errJson.error || `Download failed with status ${response.status}`,
      response.status,
      errJson.code,
      errJson.details ?? errJson
    );
  }

  return response.blob();
}

export const api = {
  get: <T = any>(
    endpoint: string,
    options?: { params?: Record<string, any>; responseType?: "json" | "blob" }
  ): Promise<T> => {
    let url = endpoint;
    if (options?.params) {
      const searchParams = new URLSearchParams();
      Object.entries(options.params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          searchParams.append(key, String(val));
        }
      });
      const qs = searchParams.toString();
      if (qs) {
        url += (url.includes("?") ? "&" : "?") + qs;
      }
    }
    if (options?.responseType === "blob") {
      return apiRequestBlob(url, { method: "GET" }) as Promise<T>;
    }
    return apiRequest<T>(url, { method: "GET" });
  },
  post: <T = any>(endpoint: string, body?: any, extraHeaders?: HeadersInit) =>
    apiRequest<T>(endpoint, {
      method: "POST",
      headers: extraHeaders,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T = any>(endpoint: string, body?: any, extraHeaders?: HeadersInit) =>
    apiRequest<T>(endpoint, {
      method: "PUT",
      headers: extraHeaders,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T = any>(endpoint: string, body?: any, extraHeaders?: HeadersInit) =>
    apiRequest<T>(endpoint, {
      method: "PATCH",
      headers: extraHeaders,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: <T = any>(endpoint: string, options?: { data?: any }) =>
    apiRequest<T>(endpoint, {
      method: "DELETE",
      ...(options?.data ? { body: JSON.stringify(options.data) } : {}),
    }),
  upload: <T = any>(endpoint: string, formData: FormData) =>
    apiRequest<T>(endpoint, { method: "POST", body: formData }),
  getBlob: async (endpoint: string): Promise<Blob> => {
    let clean = endpoint.trim();
    let url = clean;
    if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      if (typeof window !== "undefined") {
        url = clean.startsWith("/") ? clean : `/${clean}`;
      } else {
        const base = (API_BASE || "").replace(/\/+$/, "");
        url = clean.startsWith("/api")
          ? `${base.replace(/\/api$/, "")}${clean}`
          : `${base}/${clean.replace(/^\/+/, "")}`;
      }
    }
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      try {
        const activeStoreId = localStorage.getItem("masterhrms_active_store_id");
        if (activeStoreId && activeStoreId !== "all") {
          headers["X-Store-Id"] = activeStoreId;
        }
      } catch {}
    }

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await fetch(url, {
      method: "GET",
      headers,
      credentials: "include",
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Download failed with HTTP ${res.status}`);
    }
    return res.blob();
  },
  download: async (endpoint: string, defaultFilename: string): Promise<void> => {
    const blob = await api.getBlob(endpoint);
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = defaultFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(downloadUrl);
  },
};

export function unwrapData<T = any>(res: any): T {
  if (res === null || res === undefined) return res;
  if (typeof res === "object" && !Array.isArray(res) && "data" in res && res.data !== undefined) {
    return res.data;
  }
  return res;
}

export function unwrapArray<T = any>(res: any): T[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}
