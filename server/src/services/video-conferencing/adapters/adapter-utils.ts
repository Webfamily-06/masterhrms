import { VERIFIED_CONFERENCING_MODULE_ROUTES } from "../provider-registry";
import { ConferencingTokenService } from "../conferencing-token.service";
import {
  ProviderConnectionStatus,
  VideoConferenceError,
  VideoConferenceProviderDescriptor,
  VideoProviderId,
} from "../types";

export type ConferencingFetchFn = typeof fetch;

let customConferencingFetch: ConferencingFetchFn | null = null;

export function setConferencingFetchTransport(fn: ConferencingFetchFn): void {
  customConferencingFetch = fn;
}

export function resetConferencingFetchTransport(): void {
  customConferencingFetch = null;
}

export function getConferencingFetchTransport(): ConferencingFetchFn {
  if (customConferencingFetch) return customConferencingFetch;
  return (...args: Parameters<typeof fetch>) => globalThis.fetch(...args);
}

export const DEFAULT_SUPPORTED_MODULES = VERIFIED_CONFERENCING_MODULE_ROUTES.map((m) => ({
  module: m.module,
  label: m.label,
  route: m.route,
}));

export async function buildProviderConnectionStatus(
  tenantId: string,
  descriptor: VideoConferenceProviderDescriptor,
): Promise<ProviderConnectionStatus> {
  const [{ stored, platformCfg }, hosts] = await Promise.all([
    ConferencingTokenService.getRawTenantAndPlatformSettings(tenantId, descriptor.id),
    ConferencingTokenService.listHostAccounts(tenantId, descriptor.id),
  ]);

  const platformReady = ConferencingTokenService.isPlatformConfigured(platformCfg, stored);
  const connected = Boolean(
    stored.authenticated && stored.enabled !== false && stored.accessTokenEnc?.ciphertext,
  );
  const tokenExpiresAt = stored.tokenExpiresAt ? String(stored.tokenExpiresAt) : null;
  const tokenExpired = Boolean(tokenExpiresAt && new Date(tokenExpiresAt).getTime() <= Date.now());
  const hasRefresh = Boolean(stored.refreshTokenEnc?.ciphertext || (descriptor.id === "zoom" && stored.accountId));

  let healthStatus: ProviderConnectionStatus["healthStatus"] = "not_connected";
  if (!platformReady && !connected) {
    healthStatus = "platform_unconfigured";
  } else if (connected && (stored.lastError || (tokenExpired && !hasRefresh))) {
    healthStatus = "needs_reconnect";
  } else if (connected) {
    healthStatus = "healthy";
  }

  const readiness: ProviderConnectionStatus["readiness"] =
    healthStatus === "healthy"
      ? "live"
      : healthStatus === "needs_reconnect"
        ? "needs_reconnect"
        : "unconfigured";

  return {
    providerId: descriptor.id,
    oauthId: descriptor.oauthId,
    name: descriptor.name,
    icon: descriptor.icon,
    platformReady,
    connected,
    readiness,
    isSimulated: false,
    connectionMode: stored.connectionMode === "platform" ? "platform" : stored.connectionMode ? "manual" : null,
    connectedAccountEmail: stored.connectedAccountEmail || null,
    tokenExpiresAt,
    tokenExpired,
    healthStatus,
    lastError: stored.lastError ? String(stored.lastError) : null,
    lastVerifiedAt: stored.lastVerifiedAt || stored.connectedAt || null,
    hosts,
    scopes: descriptor.capabilities.oauthScopes,
    dataCenter:
      descriptor.id === "zoho-meeting"
        ? stored.connectionMode === "platform"
          ? platformCfg.zohoRegion || "com"
          : stored.zohoRegion || "com"
        : null,
  };
}

export async function providerFetchJson(params: {
  providerId: VideoProviderId;
  url: string;
  init: RequestInit;
  operation: string;
  allow404?: boolean;
}): Promise<{ ok: boolean; status: number; data: any }> {
  const maxAttempts = params.init.method === "GET" ? 2 : 1;
  let lastErr: unknown = null;

  const fetchFn = getConferencingFetchTransport();
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchFn(params.url, params.init);
      const data: any = res.status === 204 ? null : await res.json().catch(() => null);

      if (res.status === 404 && params.allow404) {
        return { ok: false, status: 404, data };
      }

      if (res.ok) {
        return { ok: true, status: res.status, data };
      }

      const detail =
        data?.error?.message ||
        data?.message ||
        data?.reason ||
        data?.error_description ||
        `${params.providerId} ${params.operation} failed (HTTP ${res.status})`;

      if (res.status === 429) {
        throw new VideoConferenceError("PROVIDER_RATE_LIMITED", detail, 429, {
          providerId: params.providerId,
          retryable: true,
        });
      }
      if (res.status === 401) {
        throw new VideoConferenceError("PROVIDER_TOKEN_EXPIRED", detail, 422, {
          providerId: params.providerId,
          retryable: false,
        });
      }
      if (res.status === 403) {
        throw new VideoConferenceError("PROVIDER_PERMISSION_DENIED", detail, 403, {
          providerId: params.providerId,
          retryable: false,
        });
      }
      throw new VideoConferenceError(
        "PROVIDER_API_ERROR",
        detail,
        res.status >= 400 && res.status < 600 ? res.status : 502,
        {
          providerId: params.providerId,
          retryable: res.status >= 500,
        },
      );
    } catch (err: any) {
      if (err instanceof VideoConferenceError) {
        if (!err.retryable || attempt >= maxAttempts) throw err;
        lastErr = err;
      } else {
        lastErr = err;
        if (attempt >= maxAttempts) {
          throw new VideoConferenceError(
            "PROVIDER_NETWORK_ERROR",
            `${params.providerId} ${params.operation} network failure: ${err?.message || "unknown"}`,
            502,
            { providerId: params.providerId, retryable: true },
          );
        }
      }
      await new Promise((r) => setTimeout(r, 150 * attempt));
    }
  }

  throw lastErr;
}
