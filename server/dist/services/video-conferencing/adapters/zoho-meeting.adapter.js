"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZohoMeetingProviderAdapter = exports.ZOHO_MEETING_DESCRIPTOR = exports.ZOHO_MEETING_CAPABILITIES = void 0;
const conferencing_token_service_1 = require("../conferencing-token.service");
const types_1 = require("../types");
const adapter_utils_1 = require("./adapter-utils");
exports.ZOHO_MEETING_CAPABILITIES = {
    supportsCreate: true,
    supportsGet: true,
    supportsUpdate: true,
    supportsCancel: true,
    supportsRecurrence: false,
    supportsExternalAttendees: true,
    supportsPasscode: true,
    supportsWaitingRoom: false,
    supportsAutoRecording: false,
    supportsHostSelection: false,
    supportsWebhook: false,
    supportsCalendarSync: false,
    supportsMuteOnEntry: false,
    oauthScopes: ["ZohoMeeting.meeting.ALL", "ZohoMeeting.user.READ"],
    webhookEvents: [],
};
exports.ZOHO_MEETING_DESCRIPTOR = {
    id: "zoho-meeting",
    conferencingId: "zoho_meeting",
    oauthId: "zoho-meeting",
    addonSlug: "zoho",
    addonSlugs: ["zoho", "zoho-meeting"],
    platformVendorKey: "zoho",
    name: "Zoho Meeting",
    shortName: "Zoho Meeting",
    vendor: "Zoho Corporation",
    icon: "/addons-icons/ZohoMeeting.png",
    tagline: "Multi-region Zoho Meeting sessions (.com / .in / .eu / .com.au / .jp) for business calls.",
    description: "Provision regional Zoho Meeting sessions directly across interviews, HR reviews, projects, and CRM client demos with encrypted OAuth refresh.",
    oauthStrategyNote: "Zoho Accounts multi-DC OAuth v2 with org discovery (`user.json`) and regional session lifecycle APIs.",
    capabilities: exports.ZOHO_MEETING_CAPABILITIES,
    supportedModules: adapter_utils_1.DEFAULT_SUPPORTED_MODULES,
};
async function resolveZohoOrgUser(token, dc) {
    const { data } = await (0, adapter_utils_1.providerFetchJson)({
        providerId: "zoho-meeting",
        url: `https://meeting.zoho.${dc}/api/v2/user.json`,
        init: { method: "GET", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
        operation: "resolve user organization",
    });
    const zsoid = data?.userDetails?.zsoid;
    const zuid = data?.userDetails?.zuid;
    const email = data?.userDetails?.email || null;
    if (!zsoid) {
        throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", "Zoho Meeting user lookup succeeded without organization identifier (zsoid).", 502, { providerId: "zoho-meeting", retryable: true });
    }
    return { zsoid: String(zsoid), zuid, email };
}
class ZohoMeetingProviderAdapter {
    descriptor = exports.ZOHO_MEETING_DESCRIPTOR;
    getCapabilities() {
        return exports.ZOHO_MEETING_CAPABILITIES;
    }
    async getConnectionStatus(tenantId) {
        return (0, adapter_utils_1.buildProviderConnectionStatus)(tenantId, this.descriptor);
    }
    async healthCheck(tenantId) {
        const checkedAt = new Date().toISOString();
        try {
            const { token, dataCenter } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
            const dc = (0, conferencing_token_service_1.sanitizeZohoDataCenter)(dataCenter);
            const user = await resolveZohoOrgUser(token, dc);
            return {
                providerId: "zoho-meeting",
                healthy: true,
                status: "healthy",
                message: `Zoho Meeting (.${dc}) connection verified.`,
                checkedAt,
                accountEmail: user.email,
            };
        }
        catch (err) {
            return {
                providerId: "zoho-meeting",
                healthy: false,
                status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
                message: err?.message || "Zoho Meeting health check failed.",
                checkedAt,
            };
        }
    }
    async disconnect(tenantId, actorUserId) {
        await conferencing_token_service_1.ConferencingTokenService.disconnectProvider(tenantId, "zoho-meeting", actorUserId);
    }
    async refreshToken(tenantId) {
        await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
        return true;
    }
    async createMeeting(tenantId, input) {
        const { token, dataCenter } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
        const dc = (0, conferencing_token_service_1.sanitizeZohoDataCenter)(dataCenter);
        const { zsoid, zuid } = await resolveZohoOrgUser(token, dc);
        const participantEmails = (input.options?.attendeeEmails || [])
            .map((e) => String(e || "").trim())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
            .map((email) => ({ email }));
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoho-meeting",
            url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions.json`,
            init: {
                method: "POST",
                headers: {
                    Authorization: `Zoho-oauthtoken ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    session: {
                        topic: input.topic,
                        agenda: input.description || input.options?.description || input.topic,
                        presenter: zuid,
                        startTime: input.startIso,
                        duration: Math.max(15, Number(input.durationMinutes) || 60) * 60_000,
                        timezone: input.timezone || "UTC",
                        ...(participantEmails.length > 0 ? { participants: participantEmails } : {}),
                    },
                }),
            },
            operation: "create session",
        });
        const session = data?.session || data;
        const joinUrl = session?.joinLink;
        const meetingKey = String(session?.meetingKey || session?.sessionKey || "");
        if (!joinUrl || !meetingKey) {
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", "Zoho Meeting returned an incomplete session response without joinLink or meetingKey.", 502, { providerId: "zoho-meeting", retryable: true });
        }
        return {
            externalMeetingId: meetingKey,
            roomCode: meetingKey,
            joinUrl: String(joinUrl),
            hostUrl: String(session?.startLink || joinUrl),
            passcode: session?.pwd ? String(session.pwd) : null,
            providerStatus: "scheduled",
            readiness: "live",
            isSimulated: false,
            rawMetadata: { zsoid, dc },
        };
    }
    async getMeeting(tenantId, externalMeetingId) {
        const { token, dataCenter } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
        const dc = (0, conferencing_token_service_1.sanitizeZohoDataCenter)(dataCenter);
        const { zsoid } = await resolveZohoOrgUser(token, dc);
        const { ok, status, data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoho-meeting",
            url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(externalMeetingId)}.json`,
            init: { method: "GET", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
            operation: "get session",
            allow404: true,
        });
        if (!ok || status === 404 || !data)
            return null;
        const session = data?.session || data;
        if (!session?.joinLink && !session?.meetingKey)
            return null;
        const key = String(session.meetingKey || externalMeetingId);
        return {
            externalMeetingId: key,
            roomCode: key,
            joinUrl: String(session.joinLink || ""),
            hostUrl: session.startLink ? String(session.startLink) : null,
            providerStatus: String(session.status || "scheduled"),
            readiness: "live",
            isSimulated: false,
        };
    }
    async updateMeeting(tenantId, input) {
        const { token, dataCenter } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
        const dc = (0, conferencing_token_service_1.sanitizeZohoDataCenter)(dataCenter);
        const { zsoid, zuid } = await resolveZohoOrgUser(token, dc);
        const sessionPatch = {
            presenter: zuid,
            ...(input.topic ? { topic: input.topic } : {}),
            ...(input.description !== undefined ? { agenda: input.description } : {}),
            ...(input.startIso ? { startTime: input.startIso, timezone: input.timezone || "UTC" } : {}),
            ...(input.durationMinutes !== undefined
                ? { duration: Math.max(15, Number(input.durationMinutes) || 60) * 60_000 }
                : {}),
        };
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoho-meeting",
            url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(input.externalMeetingId)}.json`,
            init: {
                method: "PUT",
                headers: {
                    Authorization: `Zoho-oauthtoken ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ session: sessionPatch }),
            },
            operation: "update session",
        });
        const session = data?.session || data;
        const key = String(session?.meetingKey || input.externalMeetingId);
        return {
            externalMeetingId: key,
            roomCode: key,
            joinUrl: String(session?.joinLink || ""),
            hostUrl: session?.startLink ? String(session.startLink) : null,
            providerStatus: "updated",
            readiness: "live",
            isSimulated: false,
        };
    }
    async cancelMeeting(tenantId, externalMeetingId) {
        const { token, dataCenter } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "zoho-meeting");
        const dc = (0, conferencing_token_service_1.sanitizeZohoDataCenter)(dataCenter);
        const { zsoid } = await resolveZohoOrgUser(token, dc);
        await (0, adapter_utils_1.providerFetchJson)({
            providerId: "zoho-meeting",
            url: `https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(zsoid)}/sessions/${encodeURIComponent(externalMeetingId)}.json`,
            init: { method: "DELETE", headers: { Authorization: `Zoho-oauthtoken ${token}` } },
            operation: "cancel session",
            allow404: true,
        });
        return true;
    }
}
exports.ZohoMeetingProviderAdapter = ZohoMeetingProviderAdapter;
