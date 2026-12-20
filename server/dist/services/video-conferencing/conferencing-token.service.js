"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConferencingTokenService = void 0;
exports.sanitizeZohoDataCenter = sanitizeZohoDataCenter;
const prisma_1 = require("../../prisma");
const settings_service_1 = require("../settings/settings.service");
const token_helpers_1 = require("./token-helpers");
const types_1 = require("./types");
const adapter_utils_1 = require("./adapters/adapter-utils");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const PLATFORM_SETTING_GROUP = "platform_productivity_oauth";
const TENANT_SETTING_GROUP = "tenant_productivity_oauth";
function safeDecrypt(blob) {
    if (!blob?.ciphertext || !blob?.iv || !blob?.authTag)
        return null;
    try {
        return (0, settings_service_1.decryptSecret)(blob.ciphertext, blob.iv, blob.authTag);
    }
    catch {
        return null;
    }
}
function sanitizeZohoDataCenter(raw) {
    const cleaned = String(raw || "com").trim().toLowerCase();
    return ["com", "eu", "in", "com.au", "jp", "ca", "sa", "com.cn"].includes(cleaned)
        ? cleaned
        : "com";
}
function resolvePlatformVendorKey(providerId) {
    switch (providerId) {
        case "zoom":
            return "zoom";
        case "google-meet":
            return "google";
        case "zoho-meeting":
            return "zoho";
        case "microsoft-teams":
            return "onenote";
    }
}
function resolveOAuthSettingKey(providerId) {
    switch (providerId) {
        case "zoom":
            return "zoom-meeting";
        case "google-meet":
            return "google-meet";
        case "zoho-meeting":
            return "zoho-meeting";
        case "microsoft-teams":
            return "microsoft-teams";
    }
}
function buildTokenEndpoint(vendor, opts) {
    if (vendor === "zoom")
        return "https://zoom.us/oauth/token";
    if (vendor === "google")
        return "https://oauth2.googleapis.com/token";
    if (vendor === "onenote") {
        const azureTenant = String(opts.azureTenantId || "common").trim() || "common";
        return `https://login.microsoftonline.com/${encodeURIComponent(azureTenant)}/oauth2/v2.0/token`;
    }
    const dc = sanitizeZohoDataCenter(opts.zohoRegion);
    return `https://accounts.zoho.${dc}/oauth/v2/token`;
}
class ConferencingTokenService {
    static getOAuthSettingKey = resolveOAuthSettingKey;
    static getPlatformVendorKey = resolvePlatformVendorKey;
    static async getRawTenantAndPlatformSettings(tenantId, providerId) {
        const oauthKey = resolveOAuthSettingKey(providerId);
        const vendor = resolvePlatformVendorKey(providerId);
        const [tenantRow, platformRow] = await Promise.all([
            prisma.setting.findFirst({
                where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: oauthKey },
            }),
            prisma.setting.findFirst({
                where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: vendor },
            }),
        ]);
        const stored = (tenantRow?.valueJson || {});
        const platformCfg = (platformRow?.valueJson || {});
        return { tenantRow, platformRow, stored, platformCfg, oauthKey, vendor };
    }
    static isPlatformConfigured(platformCfg, stored) {
        const platReady = Boolean(platformCfg.enabled !== false && platformCfg.clientId && platformCfg.clientSecretEnc?.ciphertext);
        const manualReady = Boolean(stored &&
            stored.connectionMode !== "platform" &&
            stored.clientId &&
            (stored.clientSecretEnc?.ciphertext || stored.accountId));
        return platReady || manualReady;
    }
    static async listHostAccounts(tenantId, providerId) {
        const [{ stored }, extraRow] = await Promise.all([
            this.getRawTenantAndPlatformSettings(tenantId, providerId),
            prisma.setting
                .findFirst({
                where: { scope: "TENANT", scopeId: tenantId, group: token_helpers_1.PROVIDER_HOSTS_GROUP, key: providerId },
            })
                .catch(() => null),
        ]);
        const hosts = [];
        if (stored.authenticated && stored.enabled !== false && stored.accessTokenEnc?.ciphertext) {
            hosts.push({
                id: `primary:${providerId}`,
                providerId,
                email: String(stored.connectedAccountEmail || stored.defaultHostEmail || "connected-host@workspace"),
                displayName: stored.connectedAccountName || stored.hostName || "Primary Connected Host",
                accountLabel: stored.connectionMode === "platform" ? "Workspace OAuth" : "Custom OAuth App",
                isDefault: true,
                connected: true,
                lastVerifiedAt: stored.lastVerifiedAt || stored.connectedAt || null,
                tokenExpiresAt: stored.tokenExpiresAt || null,
            });
        }
        const extraList = Array.isArray(extraRow?.valueJson?.hosts)
            ? (extraRow?.valueJson).hosts
            : [];
        for (const item of extraList) {
            if (!item?.email)
                continue;
            if (hosts.some((h) => h.email.toLowerCase() === String(item.email).toLowerCase()))
                continue;
            hosts.push({
                id: String(item.id || `host:${item.email}`),
                providerId,
                email: String(item.email),
                displayName: item.displayName || item.email,
                accountLabel: item.accountLabel || "Configured Host",
                isDefault: Boolean(item.isDefault && hosts.length === 0),
                connected: Boolean(hosts.length > 0),
                lastVerifiedAt: item.lastVerifiedAt || null,
                tokenExpiresAt: null,
            });
        }
        return hosts;
    }
    static async upsertHostAccount(tenantId, providerId, input, actorUserId) {
        const email = String(input.email || "").trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new types_1.VideoConferenceError("VALIDATION_ERROR", "A valid host email address is required.", 400, { providerId });
        }
        const existing = await prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, group: token_helpers_1.PROVIDER_HOSTS_GROUP, key: providerId },
        });
        const currentHosts = Array.isArray(existing?.valueJson?.hosts)
            ? [...(existing?.valueJson).hosts]
            : [];
        const idx = currentHosts.findIndex((h) => String(h.email || "").toLowerCase() === email);
        const entry = {
            id: idx >= 0 ? currentHosts[idx].id : `host-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            email,
            displayName: input.displayName?.trim() || email,
            accountLabel: input.accountLabel?.trim() || "Delegate Host",
            isDefault: Boolean(input.isDefault),
            lastVerifiedAt: new Date().toISOString(),
        };
        if (entry.isDefault) {
            for (const h of currentHosts)
                h.isDefault = false;
        }
        if (idx >= 0)
            currentHosts[idx] = entry;
        else
            currentHosts.push(entry);
        if (existing) {
            await prisma.setting.update({
                where: { id: existing.id },
                data: { valueJson: { hosts: currentHosts, updatedBy: actorUserId || null } },
            });
        }
        else {
            await prisma.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: token_helpers_1.PROVIDER_HOSTS_GROUP,
                    key: providerId,
                    valueType: "json",
                    valueJson: { hosts: currentHosts, updatedBy: actorUserId || null },
                },
            });
        }
        return this.listHostAccounts(tenantId, providerId);
    }
    static async removeHostAccount(tenantId, providerId, hostId, actorUserId) {
        const existing = await prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, group: token_helpers_1.PROVIDER_HOSTS_GROUP, key: providerId },
        });
        const currentHosts = Array.isArray(existing?.valueJson?.hosts)
            ? (existing?.valueJson).hosts.filter((h) => String(h.id) !== String(hostId))
            : [];
        if (existing) {
            await prisma.setting.update({
                where: { id: existing.id },
                data: { valueJson: { hosts: currentHosts, updatedBy: actorUserId || null } },
            });
        }
        return this.listHostAccounts(tenantId, providerId);
    }
    static async getValidAccessToken(tenantId, providerId) {
        const { tenantRow, stored, platformCfg, vendor } = await this.getRawTenantAndPlatformSettings(tenantId, providerId);
        if (!stored.authenticated || stored.enabled === false) {
            throw new types_1.VideoConferenceError("PROVIDER_NOT_CONNECTED", `${providerId} is not connected for this workspace. Connect an authorized account first.`, 422, { providerId, retryable: false });
        }
        const dc = providerId === "zoho-meeting"
            ? sanitizeZohoDataCenter(stored.connectionMode === "platform" ? platformCfg.zohoRegion : stored.zohoRegion)
            : null;
        const existingAccess = safeDecrypt(stored.accessTokenEnc);
        const expiresAtMs = stored.tokenExpiresAt ? new Date(stored.tokenExpiresAt).getTime() : 0;
        if (existingAccess && (!expiresAtMs || expiresAtMs - Date.now() > 60_000)) {
            return {
                token: existingAccess,
                stored,
                platformCfg,
                hostEmail: stored.connectedAccountEmail || null,
                dataCenter: dc,
            };
        }
        const refreshToken = safeDecrypt(stored.refreshTokenEnc);
        const mode = stored.connectionMode === "platform" ? "platform" : "manual";
        const clientId = String(mode === "platform" ? platformCfg.clientId || "" : stored.clientId || "").trim();
        const clientSecret = mode === "platform" ? safeDecrypt(platformCfg.clientSecretEnc) : safeDecrypt(stored.clientSecretEnc);
        if (!refreshToken && !(providerId === "zoom" && stored.accountId && clientId && clientSecret)) {
            if (existingAccess && expiresAtMs > Date.now()) {
                return {
                    token: existingAccess,
                    stored,
                    platformCfg,
                    hostEmail: stored.connectedAccountEmail || null,
                    dataCenter: dc,
                };
            }
            throw new types_1.VideoConferenceError("PROVIDER_TOKEN_EXPIRED", `${providerId} access token has expired and no refresh token is available. Reconnect your account.`, 422, { providerId, retryable: false });
        }
        if (!clientId || !clientSecret) {
            throw new types_1.VideoConferenceError("PROVIDER_NOT_CONFIGURED", `${providerId} OAuth client credentials are missing on the server.`, 422, { providerId, retryable: false });
        }
        const tokenUrl = providerId === "zoom" && stored.accountId && !refreshToken
            ? `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(String(stored.accountId))}`
            : buildTokenEndpoint(vendor, {
                azureTenantId: mode === "platform" ? platformCfg.azureTenantId : stored.azureTenantId,
                zohoRegion: dc || undefined,
            });
        const headers = { "Content-Type": "application/x-www-form-urlencoded" };
        let bodyStr = "";
        if (providerId === "zoom") {
            headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
            bodyStr = refreshToken
                ? new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }).toString()
                : "";
        }
        else {
            bodyStr = new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshToken,
                client_id: clientId,
                client_secret: clientSecret,
            }).toString();
        }
        const tokenRes = await (0, adapter_utils_1.getConferencingFetchTransport)()(tokenUrl, {
            method: "POST",
            headers,
            ...(bodyStr ? { body: bodyStr } : {}),
        }).catch((err) => {
            throw new types_1.VideoConferenceError("PROVIDER_TOKEN_REFRESH_FAILED", `Network error refreshing ${providerId} token: ${err?.message || "unknown"}`, 502, { providerId, retryable: true });
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData?.access_token) {
            const errDetail = tokenData?.error_description || tokenData?.reason || tokenData?.error || `HTTP ${tokenRes.status}`;
            if (tenantRow) {
                await prisma.setting
                    .update({
                    where: { id: tenantRow.id },
                    data: {
                        valueJson: {
                            ...stored,
                            lastError: `Token refresh failed: ${errDetail}`,
                        },
                    },
                })
                    .catch(() => { });
            }
            throw new types_1.VideoConferenceError("PROVIDER_TOKEN_EXPIRED", `Failed to refresh ${providerId} token: ${errDetail}. Please reconnect the provider account.`, 422, { providerId, retryable: tokenRes.status >= 500 || tokenRes.status === 429 });
        }
        const nextValue = {
            ...stored,
            accessTokenEnc: (0, settings_service_1.encryptSecret)(String(tokenData.access_token)),
            ...(tokenData.refresh_token ? { refreshTokenEnc: (0, settings_service_1.encryptSecret)(String(tokenData.refresh_token)) } : {}),
            tokenExpiresAt: new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString(),
            lastError: null,
        };
        if (tenantRow) {
            await prisma.setting.update({
                where: { id: tenantRow.id },
                data: { valueJson: nextValue },
            });
        }
        return {
            token: String(tokenData.access_token),
            stored: nextValue,
            platformCfg,
            hostEmail: nextValue.connectedAccountEmail || null,
            dataCenter: dc,
        };
    }
    static async disconnectProvider(tenantId, providerId, actorUserId) {
        const { tenantRow, stored } = await this.getRawTenantAndPlatformSettings(tenantId, providerId);
        if (!tenantRow)
            return;
        const nextValue = {
            ...stored,
            authenticated: false,
            enabled: false,
            accessTokenEnc: null,
            refreshTokenEnc: null,
            tokenExpiresAt: null,
            connectedAccountEmail: null,
            disconnectedAt: new Date().toISOString(),
            disconnectedBy: actorUserId || null,
            lastError: null,
        };
        await prisma.setting.update({
            where: { id: tenantRow.id },
            data: { valueJson: nextValue },
        });
    }
    static normalizeProviderKey = token_helpers_1.normalizeProviderKey;
    static resolveBridgeKey(providerId) {
        return providerId === "zoom" ? "zoom" : providerId;
    }
}
exports.ConferencingTokenService = ConferencingTokenService;
