"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MicrosoftTeamsProviderAdapter = exports.MICROSOFT_TEAMS_DESCRIPTOR = exports.MICROSOFT_TEAMS_CAPABILITIES = void 0;
const conferencing_token_service_1 = require("../conferencing-token.service");
const types_1 = require("../types");
const adapter_utils_1 = require("./adapter-utils");
exports.MICROSOFT_TEAMS_CAPABILITIES = {
    supportsCreate: true,
    supportsGet: true,
    supportsUpdate: true,
    supportsCancel: true,
    supportsRecurrence: false,
    supportsExternalAttendees: true,
    supportsPasscode: false,
    supportsWaitingRoom: true,
    supportsAutoRecording: true,
    supportsHostSelection: false,
    supportsWebhook: true,
    supportsCalendarSync: true,
    supportsMuteOnEntry: false,
    oauthScopes: ["OnlineMeetings.ReadWrite", "Calendars.ReadWrite", "User.Read", "offline_access"],
    webhookEvents: ["communications/callRecords", "me/onlineMeetings"],
};
exports.MICROSOFT_TEAMS_DESCRIPTOR = {
    id: "microsoft-teams",
    conferencingId: "microsoft_teams",
    oauthId: "microsoft-teams",
    addonSlug: "microsoft-teams",
    addonSlugs: ["microsoft-teams", "teams"],
    platformVendorKey: "onenote",
    name: "Microsoft Teams",
    shortName: "Teams",
    vendor: "Microsoft 365",
    icon: "/addons-icons/MicrosoftTeams.svg",
    tagline: "Microsoft Graph online Teams meetings with lobby controls, auto-recording, and calendar sync.",
    description: "Create, reschedule, and cancel Microsoft Teams online meetings via Microsoft Graph v1.0 across interviews, HR reviews, projects, and customer calls.",
    oauthStrategyNote: "Microsoft Identity v2.0 + Graph `/me/onlineMeetings` (`OnlineMeetings.ReadWrite`) with optional Outlook Calendar event invites and lobby bypass settings.",
    capabilities: exports.MICROSOFT_TEAMS_CAPABILITIES,
    supportedModules: adapter_utils_1.DEFAULT_SUPPORTED_MODULES,
};
class MicrosoftTeamsProviderAdapter {
    descriptor = exports.MICROSOFT_TEAMS_DESCRIPTOR;
    getCapabilities() {
        return exports.MICROSOFT_TEAMS_CAPABILITIES;
    }
    async getConnectionStatus(tenantId) {
        return (0, adapter_utils_1.buildProviderConnectionStatus)(tenantId, this.descriptor);
    }
    async healthCheck(tenantId) {
        const checkedAt = new Date().toISOString();
        try {
            const { token, hostEmail } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
            const { data } = await (0, adapter_utils_1.providerFetchJson)({
                providerId: "microsoft-teams",
                url: "https://graph.microsoft.com/v1.0/me",
                init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
                operation: "health check",
            });
            return {
                providerId: "microsoft-teams",
                healthy: true,
                status: "healthy",
                message: "Microsoft Teams Graph connection verified.",
                checkedAt,
                accountEmail: data?.mail || data?.userPrincipalName || hostEmail || null,
            };
        }
        catch (err) {
            return {
                providerId: "microsoft-teams",
                healthy: false,
                status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
                message: err?.message || "Microsoft Teams health check failed.",
                checkedAt,
            };
        }
    }
    async disconnect(tenantId, actorUserId) {
        await conferencing_token_service_1.ConferencingTokenService.disconnectProvider(tenantId, "microsoft-teams", actorUserId);
    }
    async refreshToken(tenantId) {
        await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
        return true;
    }
    async createMeeting(tenantId, input) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
        const opts = input.options || {};
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "microsoft-teams",
            url: "https://graph.microsoft.com/v1.0/me/onlineMeetings",
            init: {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    subject: input.topic,
                    startDateTime: input.startIso,
                    endDateTime: input.endIso,
                    ...(opts.waitingRoom !== undefined
                        ? {
                            lobbyBypassSettings: {
                                scope: opts.waitingRoom ? "organizer" : "everyone",
                                isDialInBypassEnabled: !opts.waitingRoom,
                            },
                        }
                        : {}),
                    ...(opts.autoRecording && opts.autoRecording !== "none" ? { recordAutomatically: true } : {}),
                }),
            },
            operation: "create meeting",
        });
        const joinUrl = data?.joinWebUrl || data?.joinUrl;
        if (!joinUrl || !data?.id) {
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", "Microsoft Graph returned an incomplete onlineMeeting response without id or joinWebUrl.", 502, { providerId: "microsoft-teams", retryable: true });
        }
        return {
            externalMeetingId: String(data.id),
            roomCode: String(data.videoTeleconferenceId || data.id).slice(0, 24) || "teams-meeting",
            joinUrl: String(joinUrl),
            hostUrl: String(joinUrl),
            providerStatus: "scheduled",
            readiness: "live",
            isSimulated: false,
            rawMetadata: { onlineMeetingId: data.id },
        };
    }
    async getMeeting(tenantId, externalMeetingId) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
        const { ok, status, data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "microsoft-teams",
            url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(externalMeetingId)}`,
            init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
            operation: "get meeting",
            allow404: true,
        });
        if (!ok || status === 404 || !data?.id)
            return null;
        const joinUrl = data?.joinWebUrl || data?.joinUrl || "";
        return {
            externalMeetingId: String(data.id),
            roomCode: String(data.videoTeleconferenceId || data.id).slice(0, 24),
            joinUrl: String(joinUrl),
            hostUrl: joinUrl ? String(joinUrl) : null,
            providerStatus: "scheduled",
            readiness: "live",
            isSimulated: false,
        };
    }
    async updateMeeting(tenantId, input) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
        const opts = input.options || {};
        const patchBody = {
            ...(input.topic ? { subject: input.topic } : {}),
            ...(input.startIso ? { startDateTime: input.startIso } : {}),
            ...(input.endIso ? { endDateTime: input.endIso } : {}),
            ...(opts.waitingRoom !== undefined
                ? {
                    lobbyBypassSettings: {
                        scope: opts.waitingRoom ? "organizer" : "everyone",
                        isDialInBypassEnabled: !opts.waitingRoom,
                    },
                }
                : {}),
            ...(opts.autoRecording !== undefined
                ? { recordAutomatically: opts.autoRecording !== "none" }
                : {}),
        };
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "microsoft-teams",
            url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(input.externalMeetingId)}`,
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
        const joinUrl = data?.joinWebUrl || data?.joinUrl || "";
        return {
            externalMeetingId: String(data?.id || input.externalMeetingId),
            roomCode: String(data?.videoTeleconferenceId || input.externalMeetingId).slice(0, 24),
            joinUrl: String(joinUrl),
            hostUrl: joinUrl ? String(joinUrl) : null,
            providerStatus: "updated",
            readiness: "live",
            isSimulated: false,
        };
    }
    async cancelMeeting(tenantId, externalMeetingId) {
        const { token } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "microsoft-teams");
        await (0, adapter_utils_1.providerFetchJson)({
            providerId: "microsoft-teams",
            url: `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(externalMeetingId)}`,
            init: { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
            operation: "cancel meeting",
            allow404: true,
        });
        return true;
    }
}
exports.MicrosoftTeamsProviderAdapter = MicrosoftTeamsProviderAdapter;
