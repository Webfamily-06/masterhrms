"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SUPPORTED_MODULES = void 0;
exports.setConferencingFetchTransport = setConferencingFetchTransport;
exports.resetConferencingFetchTransport = resetConferencingFetchTransport;
exports.getConferencingFetchTransport = getConferencingFetchTransport;
exports.buildProviderConnectionStatus = buildProviderConnectionStatus;
exports.providerFetchJson = providerFetchJson;
const provider_registry_1 = require("../provider-registry");
const conferencing_token_service_1 = require("../conferencing-token.service");
const types_1 = require("../types");
let customConferencingFetch = null;
function setConferencingFetchTransport(fn) {
    customConferencingFetch = fn;
}
function resetConferencingFetchTransport() {
    customConferencingFetch = null;
}
function getConferencingFetchTransport() {
    if (customConferencingFetch)
        return customConferencingFetch;
    return (...args) => globalThis.fetch(...args);
}
exports.DEFAULT_SUPPORTED_MODULES = provider_registry_1.VERIFIED_CONFERENCING_MODULE_ROUTES.map((m) => ({
    module: m.module,
    label: m.label,
    route: m.route,
}));
async function buildProviderConnectionStatus(tenantId, descriptor) {
    const [{ stored, platformCfg }, hosts] = await Promise.all([
        conferencing_token_service_1.ConferencingTokenService.getRawTenantAndPlatformSettings(tenantId, descriptor.id),
        conferencing_token_service_1.ConferencingTokenService.listHostAccounts(tenantId, descriptor.id),
    ]);
    const platformReady = conferencing_token_service_1.ConferencingTokenService.isPlatformConfigured(platformCfg, stored);
    const connected = Boolean(stored.authenticated && stored.enabled !== false && stored.accessTokenEnc?.ciphertext);
    const tokenExpiresAt = stored.tokenExpiresAt ? String(stored.tokenExpiresAt) : null;
    const tokenExpired = Boolean(tokenExpiresAt && new Date(tokenExpiresAt).getTime() <= Date.now());
    const hasRefresh = Boolean(stored.refreshTokenEnc?.ciphertext || (descriptor.id === "zoom" && stored.accountId));
    let healthStatus = "not_connected";
    if (!platformReady && !connected) {
        healthStatus = "platform_unconfigured";
    }
    else if (connected && (stored.lastError || (tokenExpired && !hasRefresh))) {
        healthStatus = "needs_reconnect";
    }
    else if (connected) {
        healthStatus = "healthy";
    }
    const readiness = healthStatus === "healthy"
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
        dataCenter: descriptor.id === "zoho-meeting"
            ? stored.connectionMode === "platform"
                ? platformCfg.zohoRegion || "com"
                : stored.zohoRegion || "com"
            : null,
    };
}
async function providerFetchJson(params) {
    const maxAttempts = params.init.method === "GET" ? 2 : 1;
    let lastErr = null;
    const fetchFn = getConferencingFetchTransport();
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const res = await fetchFn(params.url, params.init);
            const data = res.status === 204 ? null : await res.json().catch(() => null);
            if (res.status === 404 && params.allow404) {
                return { ok: false, status: 404, data };
            }
            if (res.ok) {
                return { ok: true, status: res.status, data };
            }
            const detail = data?.error?.message ||
                data?.message ||
                data?.reason ||
                data?.error_description ||
                `${params.providerId} ${params.operation} failed (HTTP ${res.status})`;
            if (res.status === 429) {
                throw new types_1.VideoConferenceError("PROVIDER_RATE_LIMITED", detail, 429, {
                    providerId: params.providerId,
                    retryable: true,
                });
            }
            if (res.status === 401) {
                throw new types_1.VideoConferenceError("PROVIDER_TOKEN_EXPIRED", detail, 422, {
                    providerId: params.providerId,
                    retryable: false,
                });
            }
            if (res.status === 403) {
                throw new types_1.VideoConferenceError("PROVIDER_PERMISSION_DENIED", detail, 403, {
                    providerId: params.providerId,
                    retryable: false,
                });
            }
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", detail, res.status >= 400 && res.status < 600 ? res.status : 502, {
                providerId: params.providerId,
                retryable: res.status >= 500,
            });
        }
        catch (err) {
            if (err instanceof types_1.VideoConferenceError) {
                if (!err.retryable || attempt >= maxAttempts)
                    throw err;
                lastErr = err;
            }
            else {
                lastErr = err;
                if (attempt >= maxAttempts) {
                    throw new types_1.VideoConferenceError("PROVIDER_NETWORK_ERROR", `${params.providerId} ${params.operation} network failure: ${err?.message || "unknown"}`, 502, { providerId: params.providerId, retryable: true });
                }
            }
            await new Promise((r) => setTimeout(r, 150 * attempt));
        }
    }
    throw lastErr;
}
