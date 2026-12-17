"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MeetingOAuthBridgeService = exports.MEETING_ADDON_CATALOG = void 0;
const prisma_1 = require("../prisma");
const settings_service_1 = require("./settings/settings.service");
const zoom_meeting_api_service_1 = require("./zoom-meeting-api.service");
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
exports.MEETING_ADDON_CATALOG = [
    {
        conferencingId: "zoom",
        oauthId: "zoom-meeting",
        addonSlug: "zoom",
        requiredSlugs: ["zoom", "zoom-meeting"],
        platformVendorKey: "zoom",
        name: "Zoom Meeting",
        icon: "/addons-icons/ZoomMeeting.png",
        supportsPasscode: true,
    },
    {
        conferencingId: "zoho_meeting",
        oauthId: "zoho-meeting",
        addonSlug: "zoho",
        requiredSlugs: ["zoho", "zoho-meeting"],
        platformVendorKey: "zoho",
        name: "Zoho Meeting",
        icon: "/addons-icons/ZohoMeeting.png",
        supportsPasscode: true,
    },
    {
        conferencingId: "microsoft_teams",
        oauthId: "microsoft-teams",
        addonSlug: "microsoft-teams",
        requiredSlugs: ["microsoft-teams", "teams"],
        platformVendorKey: "onenote",
        name: "Microsoft Teams",
        icon: "/addons-icons/MicrosoftTeams.svg",
        supportsPasscode: false,
    },
    {
        conferencingId: "google_meet",
        oauthId: "google-meet",
        addonSlug: "google-meet",
        requiredSlugs: ["google-meet"],
        platformVendorKey: "google",
        name: "Google Meet",
        icon: "/addons-icons/GoogleMeet.png",
        supportsPasscode: false,
    },
];
const PROVIDER_TO_VENDOR = {
    "google-meet": "google",
    "microsoft-teams": "onenote",
    "zoho-meeting": "zoho",
};
const CONFERENCING_TO_OAUTH = {
    zoom: "zoom-meeting",
    zoho_meeting: "zoho-meeting",
    microsoft_teams: "microsoft-teams",
    google_meet: "google-meet",
};
function sanitizeZohoDc(raw) {
    const cleaned = String(raw || "com").trim().toLowerCase();
    return ["com", "eu", "in", "com.au", "jp", "ca", "sa", "com.cn"].includes(cleaned)
        ? cleaned
        : "com";
}
function buildTokenEndpoint(vendor, opts) {
    if (vendor === "google")
        return "https://oauth2.googleapis.com/token";
    if (vendor === "onenote") {
        const azureTenant = String(opts.azureTenantId || "common").trim() || "common";
        return `https://login.microsoftonline.com/${encodeURIComponent(azureTenant)}/oauth2/v2.0/token`;
    }
    const dc = sanitizeZohoDc(opts.zohoRegion);
    return `https://accounts.zoho.${dc}/oauth/v2/token`;
}
async function getValidBridgeAccessToken(tenantId, providerId) {
    const vendor = PROVIDER_TO_VENDOR[providerId];
    const [tenantRow, platformRow] = await Promise.all([
        prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: providerId },
        }),
        prisma.setting.findFirst({
            where: { scope: "PLATFORM", scopeId: null, group: PLATFORM_SETTING_GROUP, key: vendor },
        }),
    ]);
    const stored = (tenantRow?.valueJson || {});
    const platformCfg = (platformRow?.valueJson || {});
    if (!stored.authenticated || stored.enabled === false) {
        return null;
    }
    const existingAccess = safeDecrypt(stored.accessTokenEnc);
    const expiresAtMs = stored.tokenExpiresAt ? new Date(stored.tokenExpiresAt).getTime() : 0;
    if (existingAccess && (!expiresAtMs || expiresAtMs - Date.now() > 60_000)) {
        return { token: existingAccess, stored, platformCfg };
    }
    const refreshToken = safeDecrypt(stored.refreshTokenEnc);
    if (!refreshToken) {
        return existingAccess ? { token: existingAccess, stored, platformCfg } : null;
    }
    const mode = stored.connectionMode === "platform" ? "platform" : "manual";
    const clientId = String(mode === "platform" ? platformCfg.clientId || "" : stored.clientId || "").trim();
    const clientSecret = mode === "platform" ? safeDecrypt(platformCfg.clientSecretEnc) : safeDecrypt(stored.clientSecretEnc);
    if (!clientId || !clientSecret) {
        return null;
    }
    const tokenUrl = buildTokenEndpoint(vendor, {
        azureTenantId: mode === "platform" ? platformCfg.azureTenantId : stored.azureTenantId,
        zohoRegion: mode === "platform" ? platformCfg.zohoRegion : stored.zohoRegion,
    });
    const body = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
    });
    const tokenRes = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
    }).catch(() => null);
    if (!tokenRes?.ok) {
        return null;
    }
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenData?.access_token) {
        return null;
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
    return { token: String(tokenData.access_token), stored: nextValue, platformCfg };
}
class MeetingOAuthBridgeService {
    /**
     * Checks whether a tenant has purchased / activated one of the 4 Meeting Add-ons.
     */
    static async isMeetingAddonEntitled(tenantId, conferencingId) {
        const spec = exports.MEETING_ADDON_CATALOG.find((m) => m.conferencingId === conferencingId);
        if (!spec)
            return false;
        const catalogRows = await prisma.addon.findMany({
            where: { slug: { in: spec.requiredSlugs } },
            select: { slug: true, status: true },
        });
        if (catalogRows.length > 0 &&
            catalogRows.some((c) => String(c.status || "").toLowerCase() === "disabled")) {
            return false;
        }
        const rows = await prisma.tenantAddon.findMany({
            where: {
                tenantId,
                addonSlug: { in: spec.requiredSlugs },
            },
            select: { status: true, trialEndsAt: true, superAdminOverride: true },
        });
        if (rows.some((r) => r.superAdminOverride === "force_disabled")) {
            return false;
        }
        if (rows.some((r) => r.superAdminOverride === "force_enabled")) {
            return true;
        }
        const now = new Date();
        return rows.some((row) => {
            if (row.status === "active")
                return true;
            if (row.status === "trial") {
                return !(row.trialEndsAt && now > new Date(row.trialEndsAt));
            }
            return false;
        });
    }
    /**
     * Returns true if the tenant has an active OAuth session stored for the given conferencing provider.
     */
    static async hasConnectedOAuthProvider(tenantId, conferencingId) {
        const oauthKey = CONFERENCING_TO_OAUTH[conferencingId];
        if (!oauthKey)
            return false;
        const row = await prisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, group: TENANT_SETTING_GROUP, key: oauthKey },
            select: { valueJson: true },
        });
        const val = row?.valueJson || {};
        return Boolean(val.authenticated && val.enabled !== false && val.accessTokenEnc?.ciphertext);
    }
    /**
     * Returns non-secret availability & entitlement state for all 4 Meeting Add-ons.
     */
    static async getMeetingAddonsAvailability(tenantId, options) {
        const allSlugs = exports.MEETING_ADDON_CATALOG.flatMap((m) => m.requiredSlugs);
        const [catalogRows, tenantAddonRows, tenantOAuthRows, platformRows] = await Promise.all([
            prisma.addon.findMany({
                where: { slug: { in: allSlugs } },
                select: { slug: true, status: true },
            }),
            prisma.tenantAddon.findMany({
                where: { tenantId, addonSlug: { in: allSlugs } },
                select: { addonSlug: true, status: true, trialEndsAt: true, superAdminOverride: true },
            }),
            prisma.setting.findMany({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: TENANT_SETTING_GROUP,
                    key: { in: exports.MEETING_ADDON_CATALOG.map((m) => m.oauthId) },
                },
            }),
            prisma.setting.findMany({
                where: {
                    scope: "PLATFORM",
                    scopeId: null,
                    group: PLATFORM_SETTING_GROUP,
                    key: { in: ["zoom", "zoho", "onenote", "google"] },
                },
            }),
        ]);
        const oauthByKey = new Map();
        for (const r of tenantOAuthRows) {
            if (r.key && r.valueJson && typeof r.valueJson === "object") {
                oauthByKey.set(r.key, r.valueJson);
            }
        }
        const platformByKey = new Map();
        for (const r of platformRows) {
            if (r.key && r.valueJson && typeof r.valueJson === "object") {
                platformByKey.set(r.key, r.valueJson);
            }
        }
        const now = new Date();
        return exports.MEETING_ADDON_CATALOG.map((spec) => {
            const catDisabled = catalogRows
                .filter((c) => spec.requiredSlugs.includes(c.slug))
                .some((c) => String(c.status || "").toLowerCase() === "disabled");
            const matchingAddons = tenantAddonRows.filter((r) => spec.requiredSlugs.includes(r.addonSlug));
            const entitled = !catDisabled &&
                !matchingAddons.some((r) => r.superAdminOverride === "force_disabled") &&
                (matchingAddons.some((r) => r.superAdminOverride === "force_enabled") ||
                    matchingAddons.some((r) => r.status === "active" || (r.status === "trial" && !(r.trialEndsAt && now > new Date(r.trialEndsAt)))));
            const pCfg = platformByKey.get(spec.platformVendorKey) || {};
            const platformReady = Boolean(pCfg.enabled && String(pCfg.clientId || "").trim() && pCfg.clientSecretEnc?.ciphertext);
            const tCfg = oauthByKey.get(spec.oauthId) || {};
            const manualReady = Boolean(String(tCfg.clientId || "").trim() && tCfg.clientSecretEnc?.ciphertext);
            const oauthConnected = Boolean(tCfg.authenticated && tCfg.enabled !== false && tCfg.accessTokenEnc?.ciphertext);
            const hubConfigured = Boolean(options?.hubConfiguredMap?.[spec.conferencingId]);
            const connected = entitled && (oauthConnected || hubConfigured);
            return {
                conferencingId: spec.conferencingId,
                oauthId: spec.oauthId,
                addonSlug: spec.addonSlug,
                name: spec.name,
                icon: spec.icon,
                supportsPasscode: spec.supportsPasscode,
                entitled,
                platformReady,
                manualReady,
                oauthConnected,
                hubConfigured,
                connected,
                connectedAccountEmail: oauthConnected ? (tCfg.connectedAccountEmail || null) : null,
                connectedAccountName: oauthConnected ? (tCfg.connectedAccountName || null) : null,
                lastError: tCfg.lastError || null,
                canConnect: entitled && (platformReady || manualReady),
                isAdmin: Boolean(options?.isAdmin),
            };
        });
    }
    /**
     * Attempts to create a live meeting room through the connected tenant OAuth token
     * for any of the 4 supported providers: Zoom, Zoho Meeting, Microsoft Teams, Google Meet.
     */
    static async createLiveMeetingRoom(tenantId, providerId, input) {
        if (providerId === "zoom") {
            const liveZoom = await zoom_meeting_api_service_1.ZoomMeetingApiService.createZoomApiMeeting(tenantId, {
                topic: input.topic,
                startDate: input.startIso.slice(0, 10),
                startTime: input.startIso.slice(11, 16),
                durationMinutes: input.durationMinutes,
                timezone: input.timezone || "UTC",
                passcode: input.passcode,
                description: input.meetingOptions?.description,
                meetingOptions: input.meetingOptions,
            }).catch(() => null);
            if (!liveZoom)
                return null;
            const digits = liveZoom.zoomMeetingId.replace(/\D/g, "");
            return {
                externalMeetingId: liveZoom.zoomMeetingId,
                roomCode: digits.length >= 10
                    ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
                    : liveZoom.zoomMeetingId,
                joinUrl: liveZoom.joinUrl,
                hostUrl: liveZoom.startUrl,
            };
        }
        if (providerId === "google_meet") {
            return MeetingOAuthBridgeService.createGoogleMeetRoom(tenantId, input).catch(() => null);
        }
        if (providerId === "microsoft_teams") {
            return MeetingOAuthBridgeService.createMicrosoftTeamsRoom(tenantId, input).catch(() => null);
        }
        if (providerId === "zoho_meeting") {
            return MeetingOAuthBridgeService.createZohoMeetingRoom(tenantId, input).catch(() => null);
        }
        return null;
    }
    static async createGoogleMeetRoom(tenantId, input) {
        const auth = await getValidBridgeAccessToken(tenantId, "google-meet");
        if (!auth)
            return null;
        const requestId = `mhr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const calendarId = encodeURIComponent(String(auth.stored.calendarId || "primary").trim() || "primary");
        const attendeeList = Array.isArray(input.meetingOptions?.attendeeEmails)
            ? input.meetingOptions.attendeeEmails
                .map((e) => String(e || "").trim())
                .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
                .map((email) => ({ email }))
            : undefined;
        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?conferenceDataVersion=1`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${auth.token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                summary: input.topic,
                ...(input.meetingOptions?.description ? { description: input.meetingOptions.description } : {}),
                ...(attendeeList && attendeeList.length > 0 ? { attendees: attendeeList } : {}),
                start: {
                    dateTime: input.startIso,
                    timeZone: input.timezone || "UTC",
                },
                end: {
                    dateTime: input.endIso,
                    timeZone: input.timezone || "UTC",
                },
                conferenceData: {
                    createRequest: {
                        requestId,
                        conferenceSolutionKey: { type: "hangoutsMeet" },
                    },
                },
            }),
        });
        if (!res.ok)
            return null;
        const data = await res.json().catch(() => null);
        const meetUri = data?.hangoutLink ||
            data?.conferenceData?.entryPoints?.find((ep) => ep?.entryPointType === "video")?.uri;
        if (!meetUri)
            return null;
        const codeMatch = String(meetUri).match(/meet\.google\.com\/([a-z0-9-]+)/i);
        return {
            externalMeetingId: String(data?.id || requestId),
            roomCode: codeMatch?.[1] || requestId,
            joinUrl: String(meetUri),
            hostUrl: `${String(meetUri)}${String(meetUri).includes("?") ? "&" : "?"}authuser=0`,
        };
    }
    static async createMicrosoftTeamsRoom(tenantId, input) {
        const auth = await getValidBridgeAccessToken(tenantId, "microsoft-teams");
        if (!auth)
            return null;
        const opts = input.meetingOptions || {};
        const res = await fetch("https://graph.microsoft.com/v1.0/me/onlineMeetings", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${auth.token}`,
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
        });
        if (!res.ok)
            return null;
        const data = await res.json().catch(() => null);
        const joinUrl = data?.joinWebUrl || data?.joinUrl;
        if (!joinUrl)
            return null;
        return {
            externalMeetingId: String(data?.id || ""),
            roomCode: String(data?.videoTeleconferenceId || data?.id || "").slice(0, 24) || "teams-meeting",
            joinUrl: String(joinUrl),
            hostUrl: String(joinUrl),
        };
    }
    static async createZohoMeetingRoom(tenantId, input) {
        const auth = await getValidBridgeAccessToken(tenantId, "zoho-meeting");
        if (!auth)
            return null;
        const dc = sanitizeZohoDc(auth.stored.connectionMode === "platform" ? auth.platformCfg.zohoRegion : auth.stored.zohoRegion);
        const userRes = await fetch(`https://meeting.zoho.${dc}/api/v2/user.json`, {
            headers: { Authorization: `Zoho-oauthtoken ${auth.token}` },
        }).catch(() => null);
        const userJson = await userRes?.json().catch(() => null);
        const zsoid = userJson?.userDetails?.zsoid;
        const zuid = userJson?.userDetails?.zuid;
        if (!zsoid)
            return null;
        const sessionRes = await fetch(`https://meeting.zoho.${dc}/api/v2/${encodeURIComponent(String(zsoid))}/sessions.json`, {
            method: "POST",
            headers: {
                Authorization: `Zoho-oauthtoken ${auth.token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                session: {
                    topic: input.topic,
                    agenda: input.meetingOptions?.description || input.topic,
                    presenter: zuid,
                    startTime: input.startIso,
                    duration: Math.max(15, Number(input.durationMinutes) || 60) * 60_000,
                    timezone: input.timezone || "UTC",
                },
            }),
        }).catch(() => null);
        if (!sessionRes?.ok)
            return null;
        const data = await sessionRes.json().catch(() => null);
        const session = data?.session || data;
        const joinUrl = session?.joinLink;
        const hostUrl = session?.startLink || joinUrl;
        const meetingKey = String(session?.meetingKey || "");
        if (!joinUrl || !meetingKey)
            return null;
        return {
            externalMeetingId: meetingKey,
            roomCode: meetingKey,
            joinUrl: String(joinUrl),
            hostUrl: String(hostUrl),
        };
    }
}
exports.MeetingOAuthBridgeService = MeetingOAuthBridgeService;
