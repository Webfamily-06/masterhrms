"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleMeetProviderAdapter = exports.GOOGLE_MEET_DESCRIPTOR = exports.GOOGLE_MEET_CAPABILITIES = void 0;
const conferencing_token_service_1 = require("../conferencing-token.service");
const types_1 = require("../types");
const adapter_utils_1 = require("./adapter-utils");
exports.GOOGLE_MEET_CAPABILITIES = {
    supportsCreate: true,
    supportsGet: true,
    supportsUpdate: true,
    supportsCancel: true,
    supportsRecurrence: true,
    supportsExternalAttendees: true,
    supportsPasscode: false,
    supportsWaitingRoom: false,
    supportsAutoRecording: false,
    supportsHostSelection: true,
    supportsWebhook: true,
    supportsCalendarSync: true,
    supportsMuteOnEntry: false,
    oauthScopes: [
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/calendar.readonly",
    ],
    webhookEvents: ["calendar.event.updated", "calendar.event.cancelled"],
};
exports.GOOGLE_MEET_DESCRIPTOR = {
    id: "google-meet",
    conferencingId: "google_meet",
    oauthId: "google-meet",
    addonSlug: "google-meet",
    addonSlugs: ["google-meet"],
    platformVendorKey: "google",
    name: "Google Meet",
    shortName: "Google Meet",
    vendor: "Google Workspace",
    icon: "/addons-icons/GoogleMeet.png",
    tagline: "Real Google Meet links provisioned via Google Calendar conferenceData with automatic invites.",
    description: "Create, reschedule, and cancel Google Meet sessions natively with Google Calendar conference binding across interviews, internal meetings, projects, and CRM.",
    oauthStrategyNote: "Google Calendar API v3 (`events?conferenceDataVersion=1`) creates real Hangouts Meet URIs, updates schedules, and removes events cleanly using `calendar.events`.",
    capabilities: exports.GOOGLE_MEET_CAPABILITIES,
    supportedModules: adapter_utils_1.DEFAULT_SUPPORTED_MODULES,
};
class GoogleMeetProviderAdapter {
    descriptor = exports.GOOGLE_MEET_DESCRIPTOR;
    getCapabilities() {
        return exports.GOOGLE_MEET_CAPABILITIES;
    }
    async getConnectionStatus(tenantId) {
        return (0, adapter_utils_1.buildProviderConnectionStatus)(tenantId, this.descriptor);
    }
    async healthCheck(tenantId) {
        const checkedAt = new Date().toISOString();
        try {
            const { token, stored, hostEmail } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
            const calendarId = encodeURIComponent(String(stored.calendarId || "primary").trim() || "primary");
            const { data } = await (0, adapter_utils_1.providerFetchJson)({
                providerId: "google-meet",
                url: `https://www.googleapis.com/calendar/v3/calendars/${calendarId}`,
                init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
                operation: "health check",
            });
            return {
                providerId: "google-meet",
                healthy: true,
                status: "healthy",
                message: "Google Meet Calendar connection verified.",
                checkedAt,
                accountEmail: data?.id && data.id !== "primary" ? data.id : hostEmail || null,
            };
        }
        catch (err) {
            return {
                providerId: "google-meet",
                healthy: false,
                status: err?.code === "PROVIDER_TOKEN_EXPIRED" ? "needs_reconnect" : "not_connected",
                message: err?.message || "Google Meet health check failed.",
                checkedAt,
            };
        }
    }
    async disconnect(tenantId, actorUserId) {
        await conferencing_token_service_1.ConferencingTokenService.disconnectProvider(tenantId, "google-meet", actorUserId);
    }
    async refreshToken(tenantId) {
        await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
        return true;
    }
    async createMeeting(tenantId, input) {
        const { token, stored } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
        const calendarId = encodeURIComponent(String(input.hostEmail || stored.calendarId || "primary").trim() || "primary");
        const requestId = `mhr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const attendeeEmails = (input.options?.attendeeEmails || [])
            .map((e) => String(e || "").trim())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
            .map((email) => ({ email }));
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "google-meet",
            url: `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?conferenceDataVersion=1&sendUpdates=none`,
            init: {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    summary: input.topic,
                    ...(input.description || input.options?.description
                        ? { description: input.description || input.options?.description }
                        : {}),
                    ...(attendeeEmails.length > 0 ? { attendees: attendeeEmails } : {}),
                    start: { dateTime: input.startIso, timeZone: input.timezone || "UTC" },
                    end: { dateTime: input.endIso, timeZone: input.timezone || "UTC" },
                    conferenceData: {
                        createRequest: {
                            requestId,
                            conferenceSolutionKey: { type: "hangoutsMeet" },
                        },
                    },
                }),
            },
            operation: "create meeting",
        });
        const meetUri = data?.hangoutLink ||
            data?.conferenceData?.entryPoints?.find((ep) => ep?.entryPointType === "video")?.uri;
        if (!meetUri) {
            throw new types_1.VideoConferenceError("PROVIDER_API_ERROR", "Google Calendar created the event but did not return a Google Meet link.", 502, { providerId: "google-meet", retryable: true });
        }
        const codeMatch = String(meetUri).match(/meet\.google\.com\/([a-z0-9-]+)/i);
        return {
            externalMeetingId: String(data?.id || requestId),
            roomCode: codeMatch?.[1] || requestId,
            joinUrl: String(meetUri),
            hostUrl: `${String(meetUri)}${String(meetUri).includes("?") ? "&" : "?"}authuser=0`,
            providerStatus: String(data?.status || "confirmed"),
            readiness: "live",
            isSimulated: false,
            rawMetadata: { calendarEventId: data?.id, htmlLink: data?.htmlLink },
        };
    }
    async getMeeting(tenantId, externalMeetingId) {
        const { token, stored } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
        const calendarId = encodeURIComponent(String(stored.calendarId || "primary").trim() || "primary");
        const { ok, status, data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "google-meet",
            url: `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(externalMeetingId)}`,
            init: { method: "GET", headers: { Authorization: `Bearer ${token}` } },
            operation: "get meeting",
            allow404: true,
        });
        if (!ok || status === 404 || !data?.id)
            return null;
        const meetUri = data?.hangoutLink ||
            data?.conferenceData?.entryPoints?.find((ep) => ep?.entryPointType === "video")?.uri ||
            "";
        const codeMatch = String(meetUri).match(/meet\.google\.com\/([a-z0-9-]+)/i);
        return {
            externalMeetingId: String(data.id),
            roomCode: codeMatch?.[1] || String(data.id),
            joinUrl: String(meetUri),
            hostUrl: meetUri ? `${String(meetUri)}?authuser=0` : null,
            providerStatus: String(data.status || "confirmed"),
            readiness: "live",
            isSimulated: false,
        };
    }
    async updateMeeting(tenantId, input) {
        const { token, stored } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
        const calendarId = encodeURIComponent(String(stored.calendarId || "primary").trim() || "primary");
        const patchBody = {
            ...(input.topic ? { summary: input.topic } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.startIso ? { start: { dateTime: input.startIso, timeZone: input.timezone || "UTC" } } : {}),
            ...(input.endIso ? { end: { dateTime: input.endIso, timeZone: input.timezone || "UTC" } } : {}),
            ...(input.options?.attendeeEmails
                ? {
                    attendees: input.options.attendeeEmails
                        .map((e) => String(e || "").trim())
                        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
                        .map((email) => ({ email })),
                }
                : {}),
        };
        const { data } = await (0, adapter_utils_1.providerFetchJson)({
            providerId: "google-meet",
            url: `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(input.externalMeetingId)}?conferenceDataVersion=1&sendUpdates=none`,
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
        const meetUri = data?.hangoutLink ||
            data?.conferenceData?.entryPoints?.find((ep) => ep?.entryPointType === "video")?.uri ||
            "";
        const codeMatch = String(meetUri).match(/meet\.google\.com\/([a-z0-9-]+)/i);
        return {
            externalMeetingId: String(data?.id || input.externalMeetingId),
            roomCode: codeMatch?.[1] || input.externalMeetingId,
            joinUrl: String(meetUri),
            hostUrl: meetUri ? `${String(meetUri)}?authuser=0` : null,
            providerStatus: String(data?.status || "confirmed"),
            readiness: "live",
            isSimulated: false,
        };
    }
    async cancelMeeting(tenantId, externalMeetingId) {
        const { token, stored } = await conferencing_token_service_1.ConferencingTokenService.getValidAccessToken(tenantId, "google-meet");
        const calendarId = encodeURIComponent(String(stored.calendarId || "primary").trim() || "primary");
        await (0, adapter_utils_1.providerFetchJson)({
            providerId: "google-meet",
            url: `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(externalMeetingId)}?sendUpdates=none`,
            init: { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
            operation: "cancel meeting",
            allow404: true,
        });
        return true;
    }
}
exports.GoogleMeetProviderAdapter = GoogleMeetProviderAdapter;
