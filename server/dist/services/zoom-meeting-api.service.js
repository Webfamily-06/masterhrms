"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZoomMeetingApiService = exports.ZoomApiError = void 0;
const prisma_1 = require("../prisma");
const settings_service_1 = require("./settings/settings.service");
const adapter_utils_1 = require("./video-conferencing/adapters/adapter-utils");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const PLATFORM_SETTING_GROUP = "platform_productivity_oauth";
const TENANT_SETTING_GROUP = "tenant_productivity_oauth";
const ZOOM_TENANT_KEY = "zoom-meeting";
const ZOOM_PLATFORM_KEY = "zoom";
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
class ZoomApiError extends Error {
    statusCode;
    constructor(message, statusCode = 502) {
        super(message);
        this.name = "ZoomApiError";
        this.statusCode = statusCode;
    }
}
exports.ZoomApiError = ZoomApiError;
async function loadZoomTenantSetting(tenantId) {
    const row = await prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: ZOOM_TENANT_KEY },
    });
    return { row, value: (row?.valueJson || {}) };
}
async function loadZoomPlatformSetting() {
    const row = await prisma.setting.findFirst({
        where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: ZOOM_PLATFORM_KEY },
    });
    return (row?.valueJson || {});
}
function formatZoomStartTime(startDate, startTime) {
    const datePart = String(startDate || "").trim().slice(0, 10);
    const parts = String(startTime || "10:00").trim().split(":");
    const hh = String(Math.min(23, Math.max(0, parseInt(parts[0] || "10", 10) || 0))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, parseInt(parts[1] || "0", 10) || 0))).padStart(2, "0");
    return `${datePart}T${hh}:${mm}:00`;
}
function sanitizeZoomPasscode(passcode) {
    if (!passcode)
        return undefined;
    // Zoom allows up to 10 characters [a-z A-Z 0-9 @ - _ *].
    const cleaned = String(passcode).replace(/[^a-zA-Z0-9@\-_*]/g, "").slice(0, 10);
    return cleaned || undefined;
}
class ZoomMeetingApiService {
    static async getConnectionStatus(tenantId) {
        const [{ value: stored }, platformCfg] = await Promise.all([
            loadZoomTenantSetting(tenantId),
            loadZoomPlatformSetting(),
        ]);
        const platformReady = Boolean(platformCfg.enabled &&
            String(platformCfg.clientId || "").trim() &&
            platformCfg.clientSecretEnc?.ciphertext);
        const authenticated = Boolean(stored.authenticated && stored.accessTokenEnc?.ciphertext);
        return {
            connected: authenticated && Boolean(stored.enabled !== false),
            enabled: Boolean(stored.enabled),
            platformReady,
            connectionMode: authenticated ? (stored.connectionMode === "platform" ? "platform" : "manual") : null,
            connectedAccountEmail: stored.connectedAccountEmail || null,
            connectedAccountName: stored.connectedAccountName || null,
            authenticatedAt: stored.authenticatedAt || null,
            lastError: stored.lastError || null,
        };
    }
    /**
     * Resolves a valid Zoom OAuth Bearer token for the tenant, automatically refreshing
     * via refresh_token (Platform or Manual OAuth) or Server-to-Server credentials when expired.
     */
    static async getValidAccessToken(tenantId) {
        const { row, value: stored } = await loadZoomTenantSetting(tenantId);
        if (!stored.authenticated || stored.enabled === false) {
            return null;
        }
        const existingAccess = safeDecrypt(stored.accessTokenEnc);
        const expiresAtMs = stored.tokenExpiresAt ? new Date(stored.tokenExpiresAt).getTime() : 0;
        const isFresh = Boolean(existingAccess && (!expiresAtMs || expiresAtMs - Date.now() > 60_000));
        if (isFresh && existingAccess) {
            return existingAccess;
        }
        const mode = stored.connectionMode === "platform" ? "platform" : "manual";
        let clientId = "";
        let clientSecret = null;
        if (mode === "platform") {
            const platformCfg = await loadZoomPlatformSetting();
            clientId = String(platformCfg.clientId || "").trim();
            clientSecret = safeDecrypt(platformCfg.clientSecretEnc);
        }
        else {
            clientId = String(stored.clientId || "").trim();
            clientSecret = safeDecrypt(stored.clientSecretEnc);
        }
        if (!clientId || !clientSecret) {
            return existingAccess;
        }
        const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
        const refreshToken = safeDecrypt(stored.refreshTokenEnc);
        let tokenRes;
        const fetchFn = (0, adapter_utils_1.getConferencingFetchTransport)();
        if (refreshToken) {
            tokenRes = await fetchFn("https://zoom.us/oauth/token", {
                method: "POST",
                headers: {
                    Authorization: `Basic ${basic}`,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({
                    grant_type: "refresh_token",
                    refresh_token: refreshToken,
                }),
            });
        }
        else if (stored.accountId) {
            tokenRes = await fetchFn(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(String(stored.accountId).trim())}`, {
                method: "POST",
                headers: { Authorization: `Basic ${basic}` },
            });
        }
        else {
            return existingAccess;
        }
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.access_token) {
            if (row) {
                await prisma.setting.update({
                    where: { id: row.id },
                    data: {
                        valueJson: {
                            ...stored,
                            lastError: tokenData.reason ||
                                tokenData.error_description ||
                                tokenData.error ||
                                "Zoom access token refresh failed. Reconnect Zoom in Integrations.",
                        },
                    },
                }).catch(() => { });
            }
            throw new ZoomApiError(tokenData.reason ||
                tokenData.error_description ||
                "Zoom session expired. Please reconnect Zoom Meeting in Integrations.", 401);
        }
        const nextAccessEnc = (0, settings_service_1.encryptSecret)(String(tokenData.access_token));
        const nextRefreshEnc = tokenData.refresh_token
            ? (0, settings_service_1.encryptSecret)(String(tokenData.refresh_token))
            : stored.refreshTokenEnc || null;
        const nextExpiresAt = new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString();
        if (row) {
            await prisma.setting.update({
                where: { id: row.id },
                data: {
                    valueJson: {
                        ...stored,
                        accessTokenEnc: nextAccessEnc,
                        refreshTokenEnc: nextRefreshEnc,
                        tokenExpiresAt: nextExpiresAt,
                        lastError: null,
                    },
                },
            }).catch(() => { });
        }
        return String(tokenData.access_token);
    }
    static async createZoomApiMeeting(tenantId, input) {
        const accessToken = await this.getValidAccessToken(tenantId);
        if (!accessToken)
            return null;
        const cleanPasscode = sanitizeZoomPasscode(input.passcode);
        const opts = input.meetingOptions || {};
        const body = {
            topic: input.topic.slice(0, 200),
            type: 2,
            start_time: formatZoomStartTime(input.startDate, input.startTime),
            duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)),
            timezone: input.timezone || "UTC",
            ...(cleanPasscode ? { password: cleanPasscode } : {}),
            ...(input.description ? { agenda: input.description.slice(0, 2000) } : {}),
            settings: {
                host_video: opts.hostVideo ?? true,
                participant_video: opts.participantVideo ?? true,
                join_before_host: opts.joinBeforeHost ?? false,
                waiting_room: opts.waitingRoom ?? true,
                mute_upon_entry: opts.muteOnEntry ?? false,
                ...(opts.autoRecording && opts.autoRecording !== "none"
                    ? { auto_recording: opts.autoRecording }
                    : {}),
            },
        };
        const res = await (0, adapter_utils_1.getConferencingFetchTransport)()("https://api.zoom.us/v2/users/me/meetings", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.id) {
            const msg = data?.message || data?.reason || `Zoom API meeting creation failed (HTTP ${res.status})`;
            throw new ZoomApiError(String(msg), res.status >= 400 && res.status < 500 ? res.status : 502);
        }
        return {
            zoomMeetingId: String(data.id),
            joinUrl: String(data.join_url || `https://zoom.us/j/${data.id}`),
            startUrl: String(data.start_url || data.join_url || `https://zoom.us/s/${data.id}`),
            passcode: String(data.password || cleanPasscode || ""),
        };
    }
    static async updateZoomApiMeeting(tenantId, zoomMeetingId, input) {
        if (!zoomMeetingId)
            return false;
        const accessToken = await this.getValidAccessToken(tenantId);
        if (!accessToken)
            return false;
        const cleanPasscode = sanitizeZoomPasscode(input.passcode);
        const patchBody = {
            ...(input.topic ? { topic: input.topic.slice(0, 200) } : {}),
            ...(input.startDate && input.startTime
                ? {
                    start_time: formatZoomStartTime(input.startDate, input.startTime),
                    timezone: input.timezone || "UTC",
                }
                : {}),
            ...(input.durationMinutes !== undefined
                ? { duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)) }
                : {}),
            ...(cleanPasscode ? { password: cleanPasscode } : {}),
            ...(input.description !== undefined ? { agenda: String(input.description || "").slice(0, 2000) } : {}),
        };
        if (Object.keys(patchBody).length === 0)
            return true;
        const res = await (0, adapter_utils_1.getConferencingFetchTransport)()(`https://api.zoom.us/v2/meetings/${encodeURIComponent(zoomMeetingId)}`, {
            method: "PATCH",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(patchBody),
        });
        if (res.status === 404)
            return false;
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new ZoomApiError(String(data?.message || `Zoom API update failed (HTTP ${res.status})`), res.status >= 400 && res.status < 500 ? res.status : 502);
        }
        return true;
    }
    static async deleteZoomApiMeeting(tenantId, zoomMeetingId) {
        if (!zoomMeetingId)
            return false;
        const accessToken = await this.getValidAccessToken(tenantId);
        if (!accessToken)
            return false;
        const res = await (0, adapter_utils_1.getConferencingFetchTransport)()(`https://api.zoom.us/v2/meetings/${encodeURIComponent(zoomMeetingId)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.status === 404)
            return false;
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new ZoomApiError(String(data?.message || `Zoom API delete failed (HTTP ${res.status})`), res.status >= 400 && res.status < 500 ? res.status : 502);
        }
        return true;
    }
}
exports.ZoomMeetingApiService = ZoomMeetingApiService;
