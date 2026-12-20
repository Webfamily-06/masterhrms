"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZoomProviderAdapter = exports.ZOOM_DESCRIPTOR = exports.ZOOM_CAPABILITIES = void 0;
const zoom_meeting_api_service_1 = require("../../zoom-meeting-api.service");
const conferencing_token_service_1 = require("../conferencing-token.service");
const types_1 = require("../types");
const adapter_utils_1 = require("./adapter-utils");
exports.ZOOM_CAPABILITIES = {
    supportsCreate: true,
    supportsGet: true,
    supportsUpdate: true,
    supportsCancel: true,
    supportsRecurrence: true,
    supportsExternalAttendees: true,
    supportsPasscode: true,
    supportsWaitingRoom: true,
    supportsAutoRecording: true,
    supportsHostSelection: true,
    supportsWebhook: true,
    supportsCalendarSync: true,
    supportsMuteOnEntry: true,
    oauthScopes: ["meeting:write", "meeting:read", "user:read"],
    webhookEvents: [
        "meeting.started",
        "meeting.ended",
        "meeting.participant_joined",
        "meeting.participant_left",
        "recording.completed",
    ],
};
exports.ZOOM_DESCRIPTOR = {
    id: "zoom",
    conferencingId: "zoom",
    oauthId: "zoom-meeting",
    addonSlug: "zoom",
    addonSlugs: ["zoom", "zoom-meeting"],
    platformVendorKey: "zoom",
    name: "Zoom Meeting",
    shortName: "Zoom",
    vendor: "Zoom Video Communications",
    icon: "/addons-icons/ZoomMeeting.png",
    tagline: "Enterprise Zoom Meetings with passcodes, waiting rooms, host controls, and live webhooks.",
    description: "Schedule, reschedule, cancel, and track live Zoom meetings across Recruitment Interviews, HR Meetings, Projects, CRM, Helpdesk, and Calendar.",
    oauthStrategyNote: "Zoom OAuth 2.0 or Tenant Server-to-Server OAuth with HMAC-SHA256 webhook verification.",
    capabilities: exports.ZOOM_CAPABILITIES,
    supportedModules: adapter_utils_1.DEFAULT_SUPPORTED_MODULES,
};
function formatZoomStartIso(iso) {
    // Zoom expects YYYY-MM-DDTHH:mm:ss when timezone is specified cleanly
    return iso.replace(/\.\d{3}Z$/, "").replace(/Z$/, "").slice(0, 19);
}
class ZoomProviderAdapter {
    descriptor = exports.ZOOM_DESCRIPTOR;
    getCapabilities() {
        return exports.ZOOM_CAPABILITIES;
    }
    async getConnectionStatus(tenantId) {
        return (0, adapter_utils_1.buildProviderConnectionStatus)(tenantId, this.descriptor);
    }
    async healthCheck(tenantId) {
        const checkedAt = new Date().toISOString();
        try {
            const { token, hostEmail } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
            const { data } = await (0, adapter_utils_1.providerFetchJson)({
                providerId: "zoom",
                url: "https://api.zoom.us/v2/users/me",
                init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
                operation: "health check",
            });
            return {
                providerId: "zoom",
                healthy: true,
                status: "healthy",
                message: "Zoom connection verified successfully.",
                checkedAt,
                accountEmail: data?.email || hostEmail || null,
            };
        }
        catch (err) {
            return {
                providerId: "zoom",
                healthy: false,
                status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
                message: err?.message || "Zoom connection check failed.",
                checkedAt,
            };
        }
    }
    async disconnect(tenantId, actorUserId) {
        await conferencing_token_service_1.ConferencingTokenService.disconnectProvider(tenantId, "zoom", actorUserId);
    }
    async refreshToken(tenantId) {
        await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
        return true;
    }
    async createMeeting(tenantId, input) {
        const hostTarget = input.hostEmail ? encodeURIComponent(input.hostEmail) : "me";
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
        const opts = input.options || {};
        const passcode = opts.passcode?.trim().slice(0, 10) || undefined;
        const payload = {
            topic: input.topic.slice(0, 200),
            type: 2,
            start_time: formatZoomStartIso(input.startIso),
            duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)),
            timezone: input.timezone || "UTC",
            ...(passcode ? { password: passcode } : {}),
            ...(input.description || opts.description
                ? { agenda: String(input.description || opts.description).slice(0, 2000) }
                : {}),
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
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoom",
            url: `https://api.zoom.us/v2/users/${hostTarget}/meetings`,
            init: {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            },
            operation: "create meeting",
        });
        if (!data?.id || !data?.join_url) {
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", "Zoom returned an incomplete meeting payload without ID or join_url.", 502, { providerId: "zoom", retryable: true });
        }
        const meetingId = String(data.id);
        const digits = meetingId.replace(/\D/g, "");
        return {
            externalMeetingId: meetingId,
            roomCode: digits.length >= 10
                ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
                : meetingId,
            joinUrl: String(data.join_url),
            hostUrl: String(data.start_url || data.join_url),
            passcode: data.password ? String(data.password) : passcode || null,
            providerStatus: String(data.status || "waiting"),
            readiness: "live",
            isSimulated: false,
            rawMetadata: { hostId: data.host_id, hostEmail: data.host_email },
        };
    }
    async getMeeting(tenantId, externalMeetingId) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
        const { ok, status, data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoom",
            url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(externalMeetingId)}`,
            init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
            operation: "get meeting",
            allow404: true,
        });
        if (!ok || status === 404 || !data?.id)
            return null;
        const meetingId = String(data.id);
        const digits = meetingId.replace(/\D/g, "");
        return {
            externalMeetingId: meetingId,
            roomCode: digits.length >= 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : meetingId,
            joinUrl: String(data.join_url || `https://zoom.us/j/${meetingId}`),
            hostUrl: data.start_url ? String(data.start_url) : null,
            passcode: data.password ? String(data.password) : null,
            providerStatus: String(data.status || "waiting"),
            readiness: "live",
            isSimulated: false,
        };
    }
    async updateMeeting(tenantId, input) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom");
        const opts = input.options || {};
        const patchBody = {
            ...(input.topic ? { topic: input.topic.slice(0, 200) } : {}),
            ...(input.startIso
                ? {
                    start_time: formatZoomStartIso(input.startIso),
                    timezone: input.timezone || "UTC",
                }
                : {}),
            ...(input.durationMinutes !== undefined
                ? { duration: Math.max(5, Math.min(1440, Number(input.durationMinutes) || 30)) }
                : {}),
            ...(opts.passcode ? { password: opts.passcode.trim().slice(0, 10) } : {}),
            ...(input.description !== undefined ? { agenda: String(input.description || "").slice(0, 2000) } : {}),
        };
        if (Object.keys(patchBody).length > 0) {
            await (0, adapter_utils_1.providerFetchJson)({
                providerId: "zoom",
                url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(input.externalMeetingId)}`,
                init: {
                    method: "PATCH",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(patchBody),
                },
                operation: "update meeting",
            });
        }
        const updated = await this.getMeeting(tenantId, input.externalMeetingId);
        if (!updated) {
            return {
                externalMeetingId: input.externalMeetingId,
                roomCode: input.externalMeetingId,
                joinUrl: "",
                providerStatus: "updated",
                readiness: "live",
                isSimulated: false,
            };
        }
        return updated;
    }
    async cancelMeeting(tenantId, externalMeetingId) {
        try {
            const ok = await zoom_meeting_api_service_1.ZoomMeetingApiService.deleteZoomApiMeeting(tenantId, externalMeetingId);
            if (!ok) {
                await (0, adapter_utils_1.providerFetchJson)({
                    providerId: "zoom",
                    url: `https://api.zoom.us/v2/meetings/${encodeURIComponent(externalMeetingId)}`,
                    init: {
                        method: "DELETE",
                        headers: {
                            Authorization: `Bearer ${(await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoom")).token}`,
                        },
                    },
                    operation: "cancel meeting",
                    allow404: true,
                });
            }
            return true;
        }
        catch (err) {
            if (err instanceof types_1.VideoConferenceError)
                throw err;
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", err?.message || "Failed to cancel Zoom meeting.", err?.statusCode || 502, { providerId: "zoom", retryable: true });
        }
    }
}
exports.ZoomProviderAdapter = ZoomProviderAdapter;
