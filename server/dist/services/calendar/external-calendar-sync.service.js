"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExternalCalendarSyncService = exports.ExternalCalendarSyncError = exports.PROVIDER_SOURCE_MODULE = exports.PROVIDER_ADDON_SLUG = exports.EXTERNAL_SYNC_SETTING_GROUP = void 0;
exports.sanitizeSafeReturnPath = sanitizeSafeReturnPath;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../../prisma");
const tenant_context_1 = require("../../context/tenant-context");
const crypto_config_1 = require("../../lib/crypto-config");
const workspace_host_1 = require("../../lib/workspace-host");
const entitlements_1 = require("../../middleware/entitlements");
const settings_service_1 = require("../settings/settings.service");
const user_email_crypto_service_1 = require("../email/user-email-crypto.service");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
const calendar_timezone_1 = require("../../lib/calendar-timezone");
const calendar_feed_helpers_1 = require("../../lib/calendar-feed-helpers");
const calendar_export_service_1 = require("../calendar-export.service");
const ics_import_service_1 = require("./ics-import.service");
exports.EXTERNAL_SYNC_SETTING_GROUP = "calendar_external_sync";
exports.PROVIDER_ADDON_SLUG = {
    google: "google-calendar",
    outlook: "outlook-calendar",
    ios: "ios-calendar",
};
exports.PROVIDER_SOURCE_MODULE = {
    google: "google_calendar",
    outlook: "outlook_calendar",
    ios: "ios_caldav",
};
class ExternalCalendarSyncError extends Error {
    code;
    statusCode;
    provider;
    details;
    constructor(code, message, statusCode = 400, options) {
        super(message);
        this.name = "ExternalCalendarSyncError";
        this.code = code;
        this.statusCode = statusCode;
        this.provider = options?.provider;
        this.details = options?.details;
        Object.setPrototypeOf(this, ExternalCalendarSyncError.prototype);
    }
}
exports.ExternalCalendarSyncError = ExternalCalendarSyncError;
function getDb(customDb, tenantId) {
    if (customDb)
        return customDb;
    const activeTenantId = (0, tenant_context_1.getTenantContext)()?.tenantId;
    if (activeTenantId && (!tenantId || activeTenantId === tenantId)) {
        return (0, tenant_context_1.getTenantDb)();
    }
    return prisma_1.rawPrisma || prisma_1.prisma;
}
function getPlatformDb(customDb) {
    return customDb || prisma_1.rawPrisma || prisma_1.prisma;
}
const SAFE_RELATIVE_RETURN_PATH_REGEX = /^\/(?!\/|\\)[^\r\n\u0000-\u001F\u007F]*$/;
function sanitizeSafeReturnPath(raw) {
    if (typeof raw !== "string")
        return "/hr/calendar";
    const trimmed = raw.trim();
    if (!trimmed || !SAFE_RELATIVE_RETURN_PATH_REGEX.test(trimmed)) {
        return "/hr/calendar";
    }
    return trimmed;
}
function collectTrustedCallbackOrigins(req) {
    const origins = new Set();
    const addOrigin = (candidate) => {
        if (!candidate)
            return;
        try {
            const u = new URL(candidate.trim());
            if (u.protocol === "http:" || u.protocol === "https:") {
                origins.add(u.origin.toLowerCase());
            }
        }
        catch { }
    };
    addOrigin(process.env.CALENDAR_OAUTH_CALLBACK_ORIGIN);
    addOrigin(process.env.OAUTH_PUBLIC_ORIGIN);
    addOrigin(process.env.PUBLIC_APP_URL);
    addOrigin((0, workspace_host_1.getRootUrl)());
    addOrigin(resolveCallbackOrigin(req));
    return origins;
}
function resolveValidatedRedirectUri(params) {
    const defaultUrl = `${resolveCallbackOrigin(params.req)}${params.defaultCallbackPath}`;
    if (!params.requestedRedirectUri || !params.requestedRedirectUri.trim()) {
        return defaultUrl;
    }
    let parsed;
    try {
        parsed = new URL(params.requestedRedirectUri.trim());
    }
    catch {
        throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "redirectUri must be a valid HTTP(S) URL matching a trusted server callback origin.", 400, { provider: params.provider });
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "redirectUri must use http or https protocol.", 400, { provider: params.provider });
    }
    const trustedOrigins = collectTrustedCallbackOrigins(params.req);
    if (!trustedOrigins.has(parsed.origin.toLowerCase())) {
        throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", `Untrusted redirectUri origin '${parsed.origin}'. Callback URI must match a trusted server origin.`, 400, { provider: params.provider });
    }
    if (parsed.pathname !== params.defaultCallbackPath) {
        throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", `redirectUri path must be '${params.defaultCallbackPath}'.`, 400, { provider: params.provider });
    }
    return `${parsed.origin}${parsed.pathname}`;
}
function settingKeyFor(provider, userId) {
    // Max length: 7 + 7 + 1 + 36 = 51 <= 100 chars (Setting.key VarChar(100))
    return `extcal:${provider}:${String(userId).trim()}`;
}
function computeExternalSourceId(provider, userId, externalId) {
    const prefix = provider === "google" ? "gcal" : provider === "outlook" ? "msft" : "ical";
    const digest = crypto_1.default
        .createHash("sha256")
        .update(`${provider}:${String(userId).trim()}:${String(externalId).trim()}`)
        .digest("hex")
        .slice(0, 40);
    // 4 + 1 + 40 = 45 chars <= 64 chars (CalendarEvent.sourceId VarChar(64))
    return `${prefix}-${digest}`;
}
function safeDecryptSettingsSecret(blob) {
    if (!blob?.ciphertext || !blob?.iv || !blob?.authTag)
        return null;
    try {
        return (0, settings_service_1.decryptSecret)(blob.ciphertext, blob.iv, blob.authTag);
    }
    catch {
        return null;
    }
}
function resolveCallbackOrigin(req) {
    const configured = process.env.CALENDAR_OAUTH_CALLBACK_ORIGIN ||
        process.env.OAUTH_PUBLIC_ORIGIN ||
        process.env.PUBLIC_APP_URL;
    if (configured && configured.trim()) {
        return configured.trim().replace(/\/+$/, "");
    }
    if (req) {
        const xfProto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
        const proto = xfProto || req.protocol || "https";
        const xfHost = String(req.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
        const rawHost = xfHost || req.get?.("host") || "";
        if (rawHost) {
            return `${proto}://${rawHost}`.replace(/\/+$/, "");
        }
    }
    return (0, workspace_host_1.getRootUrl)().replace(/\/+$/, "");
}
function decodeXmlEntities(raw) {
    return raw
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}
function extractXmlTagContent(xml, localTagName) {
    const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localTagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localTagName}>`, "i");
    const m = re.exec(xml);
    return m ? decodeXmlEntities(m[1]).trim() : null;
}
function extractCaldavMultistatusResponses(xml) {
    const results = [];
    const respRegex = /<(?:[a-zA-Z0-9_-]+:)?response(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?response>/gi;
    let match;
    while ((match = respRegex.exec(xml)) !== null) {
        const block = match[1];
        const href = extractXmlTagContent(block, "href");
        const etagRaw = extractXmlTagContent(block, "getetag");
        const etag = etagRaw ? etagRaw.replace(/^W\//i, "").replace(/^"|"$/g, "") : null;
        const calendarData = extractXmlTagContent(block, "calendar-data");
        const status = extractXmlTagContent(block, "status");
        results.push({ href, etag, calendarData, status });
    }
    return results;
}
function parseGoogleEventDates(ev, fallbackTz) {
    const startObj = ev?.start || {};
    const endObj = ev?.end || {};
    if (startObj.date && !startObj.dateTime) {
        const start = new Date(`${String(startObj.date).slice(0, 10)}T00:00:00.000Z`);
        if (Number.isNaN(start.getTime()))
            return null;
        let end;
        if (endObj.date) {
            const exclEnd = new Date(`${String(endObj.date).slice(0, 10)}T00:00:00.000Z`);
            end =
                !Number.isNaN(exclEnd.getTime()) && exclEnd.getTime() > start.getTime()
                    ? new Date(exclEnd.getTime() - 1)
                    : new Date(start.getTime() + 86400_000 - 1);
        }
        else {
            end = new Date(start.getTime() + 86400_000 - 1);
        }
        return {
            startDate: start,
            endDate: end,
            allDay: true,
            timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(startObj.timeZone, fallbackTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
        };
    }
    if (startObj.dateTime) {
        const start = new Date(String(startObj.dateTime));
        if (Number.isNaN(start.getTime()))
            return null;
        const rawEnd = endObj.dateTime ? new Date(String(endObj.dateTime)) : null;
        const end = rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd.getTime() > start.getTime()
            ? rawEnd
            : new Date(start.getTime() + 3600_000);
        return {
            startDate: start,
            endDate: end,
            allDay: false,
            timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(startObj.timeZone, fallbackTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
        };
    }
    return null;
}
function parseGraphEventDates(ev, fallbackTz) {
    const startRaw = ev?.start?.dateTime;
    if (!startRaw)
        return null;
    const startStr = /[zZ]|[+-]\d{2}:\d{2}$/.test(String(startRaw)) ? String(startRaw) : `${startRaw}Z`;
    const start = new Date(startStr);
    if (Number.isNaN(start.getTime()))
        return null;
    const endRaw = ev?.end?.dateTime;
    const endStr = endRaw
        ? /[zZ]|[+-]\d{2}:\d{2}$/.test(String(endRaw))
            ? String(endRaw)
            : `${endRaw}Z`
        : null;
    const parsedEnd = endStr ? new Date(endStr) : null;
    const allDay = Boolean(ev?.isAllDay);
    const end = parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd.getTime() >= start.getTime()
        ? allDay && parsedEnd.getUTCHours() === 0 && parsedEnd.getUTCMinutes() === 0 && parsedEnd.getTime() > start.getTime()
            ? new Date(parsedEnd.getTime() - 1)
            : parsedEnd
        : allDay
            ? new Date(start.getTime() + 86400_000 - 1)
            : new Date(start.getTime() + 3600_000);
    return {
        startDate: start,
        endDate: end,
        allDay,
        timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(ev?.start?.timeZone, fallbackTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
    };
}
function formatGoogleEventBody(local) {
    const start = new Date(local.startDate);
    const end = new Date(local.endDate || start.getTime() + 3600_000);
    const tz = (0, calendar_timezone_1.resolveEffectiveTimezone)(local.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
    if (local.allDay) {
        const startYmd = start.toISOString().slice(0, 10);
        const exclEnd = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() + 1))
            .toISOString()
            .slice(0, 10);
        return {
            summary: String(local.title || "Untitled Event").slice(0, 255),
            ...(local.description ? { description: String(local.description).slice(0, 4000) } : {}),
            ...(local.location ? { location: String(local.location).slice(0, 255) } : {}),
            start: { date: startYmd },
            end: { date: exclEnd },
        };
    }
    return {
        summary: String(local.title || "Untitled Event").slice(0, 255),
        ...(local.description ? { description: String(local.description).slice(0, 4000) } : {}),
        ...(local.location ? { location: String(local.location).slice(0, 255) } : {}),
        start: { dateTime: start.toISOString(), timeZone: tz },
        end: { dateTime: end.toISOString(), timeZone: tz },
    };
}
function formatGraphEventBody(local) {
    const start = new Date(local.startDate);
    const end = new Date(local.endDate || start.getTime() + 3600_000);
    return {
        subject: String(local.title || "Untitled Event").slice(0, 255),
        body: {
            contentType: "text",
            content: String(local.description || "").slice(0, 4000),
        },
        isAllDay: Boolean(local.allDay),
        start: {
            dateTime: start.toISOString().replace(/Z$/, ""),
            timeZone: "UTC",
        },
        end: {
            dateTime: end.toISOString().replace(/Z$/, ""),
            timeZone: "UTC",
        },
        ...(local.location ? { location: { displayName: String(local.location).slice(0, 255) } } : {}),
    };
}
class ExternalCalendarSyncService {
    static customFetch = null;
    static customDnsLookup = null;
    static setFetchTransport(fn) {
        this.customFetch = fn;
    }
    static resetFetchTransport() {
        this.customFetch = null;
    }
    static getFetchTransport(override) {
        if (override)
            return override;
        if (this.customFetch)
            return this.customFetch;
        return (...args) => globalThis.fetch(...args);
    }
    static setSsrfDnsLookup(fn) {
        this.customDnsLookup = fn;
    }
    static resetSsrfDnsLookup() {
        this.customDnsLookup = null;
    }
    static async loadConnection(tenantId, userId, provider, db) {
        const client = getDb(db, tenantId);
        const key = settingKeyFor(provider, userId);
        const row = await client.setting
            ?.findFirst?.({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.EXTERNAL_SYNC_SETTING_GROUP,
                key,
            },
        })
            .catch(() => null);
        const raw = row?.valueJson || {};
        const state = {
            provider,
            connected: Boolean(raw.connected && raw.encryptedCredentials?.ciphertext),
            accountEmail: typeof raw.accountEmail === "string" ? raw.accountEmail : null,
            calendarId: typeof raw.calendarId === "string" && raw.calendarId ? raw.calendarId : "primary",
            calendarUrl: typeof raw.calendarUrl === "string" ? raw.calendarUrl : null,
            authority: typeof raw.authority === "string" ? raw.authority : null,
            encryptedCredentials: raw.encryptedCredentials || null,
            tokenExpiresAt: typeof raw.tokenExpiresAt === "string" ? raw.tokenExpiresAt : null,
            syncToken: typeof raw.syncToken === "string" ? raw.syncToken : null,
            deltaLink: typeof raw.deltaLink === "string" ? raw.deltaLink : null,
            lastSyncAt: typeof raw.lastSyncAt === "string" ? raw.lastSyncAt : null,
            lastError: typeof raw.lastError === "string" ? raw.lastError : null,
            needsReconnect: Boolean(raw.needsReconnect),
            eventLinks: raw.eventLinks && typeof raw.eventLinks === "object"
                ? { ...raw.eventLinks }
                : {},
            connectedAt: typeof raw.connectedAt === "string" ? raw.connectedAt : null,
            updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
        };
        return { rowId: row?.id || null, state };
    }
    static async saveConnection(tenantId, userId, provider, state, db) {
        const client = getDb(db, tenantId);
        const key = settingKeyFor(provider, userId);
        const payload = {
            ...state,
            provider,
            updatedAt: new Date().toISOString(),
        };
        const existing = await client.setting
            ?.findFirst?.({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.EXTERNAL_SYNC_SETTING_GROUP,
                key,
            },
        })
            .catch(() => null);
        if (existing?.id && typeof client.setting?.update === "function") {
            await client.setting.update({
                where: { id: existing.id },
                data: {
                    valueJson: payload,
                    updatedBy: userId,
                },
            });
        }
        else if (typeof client.setting?.upsert === "function") {
            await client.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key,
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.EXTERNAL_SYNC_SETTING_GROUP,
                    key,
                    valueType: "json",
                    isSecret: true,
                    valueJson: payload,
                    updatedBy: userId,
                },
                update: {
                    group: exports.EXTERNAL_SYNC_SETTING_GROUP,
                    valueJson: payload,
                    updatedBy: userId,
                },
            });
        }
        else if (typeof client.setting?.create === "function") {
            await client.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.EXTERNAL_SYNC_SETTING_GROUP,
                    key,
                    valueType: "json",
                    isSecret: true,
                    valueJson: payload,
                    updatedBy: userId,
                },
            });
        }
    }
    /**
     * Resolves OAuth client credentials cleanly without ever fabricating fake credentials.
     * Priority: tenant productivity OAuth -> platform productivity OAuth -> platform mail OAuth -> env vars.
     */
    static async resolveOAuthClientConfig(tenantId, provider, db) {
        const client = getDb(db, tenantId);
        const platformClient = getPlatformDb(db);
        const tenantOAuthKey = provider === "google" ? "google-calendar" : "outlook-calendar";
        const platformProdKey = provider === "google" ? "google" : "onenote";
        try {
            const tenantRow = await client.setting?.findFirst?.({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "tenant_productivity_oauth",
                    key: tenantOAuthKey,
                },
            });
            const tVal = tenantRow?.valueJson || {};
            if (tVal.connectionMode !== "platform" && tVal.clientId && tVal.clientSecretEnc) {
                const secret = safeDecryptSettingsSecret(tVal.clientSecretEnc);
                if (secret) {
                    return {
                        configured: true,
                        clientId: String(tVal.clientId).trim(),
                        clientSecret: secret,
                        authority: String(tVal.azureTenantId || "common").trim() || "common",
                    };
                }
            }
        }
        catch { }
        try {
            const platRow = await platformClient.setting?.findFirst?.({
                where: {
                    scope: "PLATFORM",
                    scopeId: null,
                    group: "platform_productivity_oauth",
                    key: platformProdKey,
                },
            });
            const pVal = platRow?.valueJson || {};
            if (pVal.enabled !== false && pVal.clientId && pVal.clientSecretEnc) {
                const secret = safeDecryptSettingsSecret(pVal.clientSecretEnc);
                if (secret) {
                    return {
                        configured: true,
                        clientId: String(pVal.clientId).trim(),
                        clientSecret: secret,
                        authority: String(pVal.azureTenantId || "common").trim() || "common",
                    };
                }
            }
        }
        catch { }
        try {
            const grp = await settings_service_1.SettingsService.getGroup("PLATFORM", null, "oauth", {
                decryptSecrets: true,
            }).catch(() => null);
            const v = grp?.values || {};
            const keyPrefix = provider === "google" ? "google" : "microsoft";
            const enabled = v[`oauth.${keyPrefix}_enabled`] !== false;
            const clientId = String(v[`oauth.${keyPrefix}_client_id`] || "").trim();
            const clientSecret = String(v[`oauth.${keyPrefix}_client_secret`] || "").trim();
            if (enabled && clientId && clientSecret) {
                return {
                    configured: true,
                    clientId,
                    clientSecret,
                    authority: String(v["oauth.microsoft_tenant_id"] || "common").trim() || "common",
                };
            }
        }
        catch { }
        if (provider === "google") {
            const cid = String(process.env.GOOGLE_CALENDAR_CLIENT_ID || "").trim();
            const csec = String(process.env.GOOGLE_CALENDAR_CLIENT_SECRET || "").trim();
            if (cid && csec) {
                return { configured: true, clientId: cid, clientSecret: csec, authority: "common" };
            }
        }
        else {
            const cid = String(process.env.OUTLOOK_CALENDAR_CLIENT_ID || process.env.MICROSOFT_CALENDAR_CLIENT_ID || "").trim();
            const csec = String(process.env.OUTLOOK_CALENDAR_CLIENT_SECRET ||
                process.env.MICROSOFT_CALENDAR_CLIENT_SECRET ||
                "").trim();
            const auth = String(process.env.OUTLOOK_CALENDAR_TENANT_ID || process.env.MICROSOFT_TENANT_ID || "common").trim();
            if (cid && csec) {
                return { configured: true, clientId: cid, clientSecret: csec, authority: auth || "common" };
            }
        }
        return { configured: false, clientId: "", clientSecret: "", authority: "common" };
    }
    /**
     * Returns real provider status for one external calendar provider (never fabricating connection or sync).
     */
    static async getProviderStatus(params) {
        const { tenantId, userId, provider, db } = params;
        const addonSlug = exports.PROVIDER_ADDON_SLUG[provider];
        let entitled;
        if (typeof params.entitledOverride === "boolean") {
            entitled = params.entitledOverride;
        }
        else {
            const check = await (0, entitlements_1.checkTenantEntitlement)(tenantId, addonSlug, Boolean(params.isSuperAdmin)).catch(() => ({ entitled: false }));
            entitled = Boolean(check.entitled);
        }
        const [oauthCfg, loaded] = await Promise.all([
            provider === "ios"
                ? Promise.resolve({ configured: true, clientId: "", clientSecret: "", authority: "common" })
                : this.resolveOAuthClientConfig(tenantId, provider, db),
            this.loadConnection(tenantId, userId, provider, db),
        ]);
        const conn = loaded.state;
        const connected = Boolean(conn.connected && conn.encryptedCredentials?.ciphertext);
        let status;
        if (!entitled) {
            status = "not_entitled";
        }
        else if (!oauthCfg.configured && provider !== "ios") {
            status = "not_configured";
        }
        else if (!connected) {
            status = "not_connected";
        }
        else if (conn.needsReconnect) {
            status = "needs_reconnect";
        }
        else if (conn.lastError) {
            status = "error";
        }
        else {
            status = "connected";
        }
        return {
            provider,
            addonSlug,
            entitled,
            oauthConfigured: oauthCfg.configured,
            connected,
            accountEmail: connected ? conn.accountEmail : null,
            lastSyncAt: conn.lastSyncAt,
            lastError: conn.lastError,
            status,
            ...(provider === "ios" ? { calendarUrl: connected ? conn.calendarUrl : null } : {}),
        };
    }
    /**
     * Unified status for all 3 external calendar providers (Google, Outlook, iOS CalDAV).
     */
    static async getAllProvidersStatus(params) {
        const providers = ["google", "outlook", "ios"];
        return Promise.all(providers.map((provider) => this.getProviderStatus({
            tenantId: params.tenantId,
            userId: params.userId,
            provider,
            isSuperAdmin: params.isSuperAdmin,
            db: params.db,
        })));
    }
    /**
     * Generates real Google Calendar v3 or Microsoft Graph OAuth authorize URL with signed CSRF state.
     * Fails closed with PROVIDER_NOT_CONFIGURED when tenant/platform OAuth client credentials are missing.
     */
    static async createOAuthConnectUrl(params) {
        const { tenantId, userId, provider, db } = params;
        const oauthCfg = await this.resolveOAuthClientConfig(tenantId, provider, db);
        if (!oauthCfg.configured) {
            throw new ExternalCalendarSyncError("PROVIDER_NOT_CONFIGURED", `${provider === "google" ? "Google Calendar" : "Outlook Calendar"} OAuth client credentials are not configured for this workspace.`, 422, { provider });
        }
        const defaultCallbackPath = provider === "google"
            ? "/api/calendar/google-sync/callback"
            : "/api/calendar/outlook-sync/callback";
        const callbackUrl = resolveValidatedRedirectUri({
            requestedRedirectUri: params.redirectUri,
            defaultCallbackPath,
            provider,
            req: params.req,
        });
        const returnPath = sanitizeSafeReturnPath(params.returnPath);
        const state = jsonwebtoken_1.default.sign({
            kind: "external_calendar_oauth",
            provider,
            tenantId,
            userId,
            redirectUri: callbackUrl,
            returnPath,
            authority: oauthCfg.authority,
            nonce: crypto_1.default.randomUUID(),
        }, (0, crypto_config_1.getJwtSecret)(), { algorithm: "HS256", expiresIn: "10m" });
        let authUrl;
        if (provider === "google") {
            const qs = new URLSearchParams({
                client_id: oauthCfg.clientId,
                redirect_uri: callbackUrl,
                response_type: "code",
                access_type: "offline",
                prompt: "consent",
                scope: "https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/calendar.events openid email profile",
                state,
            });
            authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`;
        }
        else {
            const qs = new URLSearchParams({
                client_id: oauthCfg.clientId,
                redirect_uri: callbackUrl,
                response_type: "code",
                response_mode: "query",
                prompt: "consent",
                scope: "offline_access Calendars.ReadWrite User.Read openid email profile",
                state,
            });
            authUrl = `https://login.microsoftonline.com/${encodeURIComponent(oauthCfg.authority || "common")}/oauth2/v2.0/authorize?${qs.toString()}`;
        }
        return {
            provider,
            authUrl,
            authorizeUrl: authUrl,
            callbackUrl,
            state,
        };
    }
    /**
     * Exchanges OAuth authorization code for tokens, fetches account email, encrypts tokens with AES-256-GCM,
     * and persists connection strictly scoped to (tenantId, userId).
     */
    static async handleOAuthCallback(params) {
        const { provider, code, state, db } = params;
        if (!code || !String(code).trim()) {
            throw new ExternalCalendarSyncError("OAUTH_EXCHANGE_FAILED", "Missing OAuth authorization code.", 400, { provider });
        }
        let decoded;
        try {
            decoded = jsonwebtoken_1.default.verify(String(state || ""), (0, crypto_config_1.getJwtSecret)(), { algorithms: ["HS256"] });
        }
        catch {
            throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "OAuth state token is invalid or expired.", 400, { provider });
        }
        if (!decoded ||
            decoded.kind !== "external_calendar_oauth" ||
            decoded.provider !== provider ||
            !decoded.tenantId ||
            !decoded.userId) {
            throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "OAuth state payload does not match this calendar provider.", 400, { provider });
        }
        if (params.expectedTenantId && decoded.tenantId !== params.expectedTenantId) {
            throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "OAuth state tenant mismatch.", 403, { provider });
        }
        if (params.expectedUserId && decoded.userId !== params.expectedUserId) {
            throw new ExternalCalendarSyncError("INVALID_OAUTH_STATE", "OAuth state user mismatch.", 403, { provider });
        }
        const tenantId = String(decoded.tenantId);
        const userId = String(decoded.userId);
        if (params.verifyEntitlement !== false) {
            const ent = await (0, entitlements_1.checkTenantEntitlement)(tenantId, exports.PROVIDER_ADDON_SLUG[provider], false);
            if (!ent.entitled) {
                throw new ExternalCalendarSyncError("ADDON_NOT_ENTITLED", `Add-on '${exports.PROVIDER_ADDON_SLUG[provider]}' is required for external calendar sync.`, 403, { provider, details: { requiredEntitlement: exports.PROVIDER_ADDON_SLUG[provider] } });
            }
        }
        const oauthCfg = await this.resolveOAuthClientConfig(tenantId, provider, db);
        if (!oauthCfg.configured) {
            throw new ExternalCalendarSyncError("PROVIDER_NOT_CONFIGURED", `${provider === "google" ? "Google Calendar" : "Outlook Calendar"} OAuth client credentials are not configured.`, 422, { provider });
        }
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const authority = String(decoded.authority || oauthCfg.authority || "common");
        const tokenEndpoint = provider === "google"
            ? "https://oauth2.googleapis.com/token"
            : `https://login.microsoftonline.com/${encodeURIComponent(authority)}/oauth2/v2.0/token`;
        const tokenRes = await fetchFn(tokenEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                code: String(code).trim(),
                client_id: oauthCfg.clientId,
                client_secret: oauthCfg.clientSecret,
                redirect_uri: String(decoded.redirectUri || ""),
                grant_type: "authorization_code",
            }).toString(),
        });
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson?.access_token) {
            throw new ExternalCalendarSyncError("OAUTH_EXCHANGE_FAILED", tokenJson?.error_description ||
                tokenJson?.error ||
                `Token exchange failed (HTTP ${tokenRes.status}).`, 422, { provider });
        }
        const accessToken = String(tokenJson.access_token);
        const refreshToken = tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined;
        const expiresInSec = Math.max(60, Number(tokenJson.expires_in) || 3600);
        const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();
        let accountEmail = null;
        try {
            if (provider === "google") {
                const meRes = await fetchFn("https://www.googleapis.com/oauth2/v2/userinfo", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                if (meRes.ok) {
                    const meJson = await meRes.json().catch(() => ({}));
                    if (meJson?.email)
                        accountEmail = String(meJson.email).trim().toLowerCase();
                }
            }
            else {
                const meRes = await fetchFn("https://graph.microsoft.com/v1.0/me", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                if (meRes.ok) {
                    const meJson = await meRes.json().catch(() => ({}));
                    const rawMail = meJson?.mail || meJson?.userPrincipalName;
                    if (rawMail)
                        accountEmail = String(rawMail).trim().toLowerCase();
                }
            }
        }
        catch {
            // Profile discovery failure is non-fatal when token exchange succeeded
        }
        const { state: prev } = await this.loadConnection(tenantId, userId, provider, db);
        const prevCreds = this.tryDecryptOAuth(prev.encryptedCredentials);
        const effectiveRefresh = refreshToken || prevCreds?.refreshToken;
        const encryptedCredentials = (0, user_email_crypto_service_1.encryptEmailSecret)(JSON.stringify({
            accessToken,
            ...(effectiveRefresh ? { refreshToken: effectiveRefresh } : {}),
        }));
        const nextState = {
            ...prev,
            provider,
            connected: true,
            accountEmail: accountEmail || prev.accountEmail,
            authority,
            encryptedCredentials,
            tokenExpiresAt,
            lastError: null,
            needsReconnect: false,
            connectedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        await this.saveConnection(tenantId, userId, provider, nextState, db);
        return {
            provider,
            connected: true,
            accountEmail: nextState.accountEmail,
            tokenExpiresAt,
            status: "connected",
            returnPath: sanitizeSafeReturnPath(decoded.returnPath),
        };
    }
    static tryDecryptOAuth(enc) {
        if (!enc?.ciphertext || !enc?.iv || !enc?.authTag)
            return null;
        try {
            const parsed = JSON.parse((0, user_email_crypto_service_1.decryptEmailSecret)(enc));
            if (parsed && typeof parsed.accessToken === "string" && parsed.accessToken) {
                return parsed;
            }
            return null;
        }
        catch {
            return null;
        }
    }
    static tryDecryptCaldav(enc) {
        if (!enc?.ciphertext || !enc?.iv || !enc?.authTag)
            return null;
        try {
            const parsed = JSON.parse((0, user_email_crypto_service_1.decryptEmailSecret)(enc));
            if (parsed &&
                typeof parsed.appleId === "string" &&
                typeof parsed.appSpecificPassword === "string") {
                return parsed;
            }
            return null;
        }
        catch {
            return null;
        }
    }
    /**
     * Obtains a valid OAuth access token, transparently rotating access & refresh tokens when expired.
     */
    static async resolveFreshOAuthToken(params) {
        const { tenantId, userId, provider, db } = params;
        const oauthCfg = await this.resolveOAuthClientConfig(tenantId, provider, db);
        const { state } = await this.loadConnection(tenantId, userId, provider, db);
        if (!oauthCfg.configured && !state.connected) {
            throw new ExternalCalendarSyncError("PROVIDER_NOT_CONFIGURED", `${provider === "google" ? "Google Calendar" : "Outlook Calendar"} OAuth client credentials are not configured.`, 422, { provider });
        }
        if (!state.connected || !state.encryptedCredentials) {
            throw new ExternalCalendarSyncError("ACCOUNT_NOT_CONNECTED", `No connected ${provider === "google" ? "Google Calendar" : "Outlook Calendar"} account found. Connect your account first.`, 422, { provider });
        }
        const creds = this.tryDecryptOAuth(state.encryptedCredentials);
        if (!creds?.accessToken) {
            state.needsReconnect = true;
            state.lastError = "Stored credentials could not be decrypted. Please reconnect.";
            await this.saveConnection(tenantId, userId, provider, state, db);
            throw new ExternalCalendarSyncError("TOKEN_REFRESH_FAILED", state.lastError, 422, { provider });
        }
        const expiresAtMs = state.tokenExpiresAt ? new Date(state.tokenExpiresAt).getTime() : 0;
        const needsRefresh = Boolean(params.forceRefresh) || (expiresAtMs > 0 && expiresAtMs - Date.now() <= 60_000);
        if (!needsRefresh) {
            return { accessToken: creds.accessToken, state };
        }
        if (!creds.refreshToken) {
            state.needsReconnect = true;
            state.lastError = "Access token expired and no refresh token is stored. Reconnect your account.";
            await this.saveConnection(tenantId, userId, provider, state, db);
            throw new ExternalCalendarSyncError("TOKEN_REFRESH_FAILED", state.lastError, 422, {
                provider,
            });
        }
        if (!oauthCfg.configured) {
            throw new ExternalCalendarSyncError("PROVIDER_NOT_CONFIGURED", `${provider === "google" ? "Google Calendar" : "Outlook Calendar"} OAuth client credentials are missing for token refresh.`, 422, { provider });
        }
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const authority = state.authority || oauthCfg.authority || "common";
        const tokenUrl = provider === "google"
            ? "https://oauth2.googleapis.com/token"
            : `https://login.microsoftonline.com/${encodeURIComponent(authority)}/oauth2/v2.0/token`;
        const refreshRes = await fetchFn(tokenUrl, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: creds.refreshToken,
                client_id: oauthCfg.clientId,
                client_secret: oauthCfg.clientSecret,
            }).toString(),
        });
        const refreshJson = await refreshRes.json().catch(() => ({}));
        if (!refreshRes.ok || !refreshJson?.access_token) {
            const errMsg = refreshJson?.error_description ||
                refreshJson?.error ||
                `Token refresh failed (HTTP ${refreshRes.status})`;
            state.needsReconnect = true;
            state.lastError = errMsg;
            await this.saveConnection(tenantId, userId, provider, state, db);
            throw new ExternalCalendarSyncError("TOKEN_REFRESH_FAILED", errMsg, 422, { provider });
        }
        const rotatedAccess = String(refreshJson.access_token);
        const rotatedRefresh = refreshJson.refresh_token
            ? String(refreshJson.refresh_token)
            : creds.refreshToken;
        const expiresInSec = Math.max(60, Number(refreshJson.expires_in) || 3600);
        state.encryptedCredentials = (0, user_email_crypto_service_1.encryptEmailSecret)(JSON.stringify({
            accessToken: rotatedAccess,
            refreshToken: rotatedRefresh,
        }));
        state.tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();
        state.needsReconnect = false;
        state.lastError = null;
        await this.saveConnection(tenantId, userId, provider, state, db);
        return { accessToken: rotatedAccess, state };
    }
    /**
     * Validates a CalDAV URL against SSRF rules (HTTPS-only, public IPs only, no embedded credentials).
     */
    static async validateCaldavUrl(rawUrl) {
        const candidate = String(rawUrl || "").trim();
        if (!candidate) {
            throw new ExternalCalendarSyncError("INVALID_CALDAV_URL", "CalDAV URL must be a valid HTTPS URL (e.g. https://caldav.icloud.com).", 400, { provider: "ios" });
        }
        try {
            const safe = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(candidate, {
                allowHttpInDev: false,
                dnsLookup: this.customDnsLookup || undefined,
            });
            return safe.url.replace(/\/+$/, "");
        }
        catch (err) {
            if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
                throw new ExternalCalendarSyncError("SSRF_BLOCKED", `CalDAV URL rejected by security policy: ${err.message}`, 400, { provider: "ios", details: { ssrfCode: err.code } });
            }
            throw new ExternalCalendarSyncError("INVALID_CALDAV_URL", err?.message || "Invalid CalDAV URL.", 400, { provider: "ios" });
        }
    }
    /**
     * Executes a CalDAV HTTP request with `redirect: "manual"` and strict SSRF re-validation
     * on every `3xx` hop (max 3 hops), stripping `Authorization` on cross-origin redirects.
     */
    static async caldavFetch(initialUrl, init, fetchFn) {
        const MAX_REDIRECTS = 3;
        let currentUrl = await this.validateCaldavUrl(initialUrl);
        let currentHeaders = {};
        if (init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)) {
            currentHeaders = { ...init.headers };
        }
        else if (init.headers instanceof Headers) {
            init.headers.forEach((v, k) => {
                currentHeaders[k] = v;
            });
        }
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            const res = await fetchFn(currentUrl, {
                ...init,
                headers: currentHeaders,
                redirect: "manual",
            });
            const isRedirect = res.status === 301 ||
                res.status === 302 ||
                res.status === 303 ||
                res.status === 307 ||
                res.status === 308;
            if (!isRedirect) {
                return res;
            }
            const location = res.headers?.get?.("location");
            if (!location) {
                throw new ExternalCalendarSyncError("SSRF_BLOCKED", `CalDAV server returned redirect HTTP ${res.status} without a valid Location header.`, 400, { provider: "ios" });
            }
            if (hop >= MAX_REDIRECTS) {
                throw new ExternalCalendarSyncError("SSRF_BLOCKED", "CalDAV redirect limit exceeded (max 3 validated hops).", 400, { provider: "ios" });
            }
            const nextRawUrl = new URL(location, `${currentUrl.replace(/\/+$/, "")}/`).toString();
            const validatedNextUrl = await this.validateCaldavUrl(nextRawUrl);
            // Strip credentials if redirect switches origin
            if (new URL(validatedNextUrl).origin !== new URL(currentUrl).origin) {
                const nextHeaders = {};
                for (const [k, v] of Object.entries(currentHeaders)) {
                    if (k.toLowerCase() !== "authorization" && k.toLowerCase() !== "cookie") {
                        nextHeaders[k] = v;
                    }
                }
                currentHeaders = nextHeaders;
            }
            currentUrl = validatedNextUrl;
        }
        throw new ExternalCalendarSyncError("SSRF_BLOCKED", "CalDAV redirect validation failed.", 400, { provider: "ios" });
    }
    /**
     * Connects Apple iCloud / CalDAV account using app-specific password with SSRF validation + live PROPFIND verification.
     */
    static async connectIosCaldav(params) {
        const { tenantId, userId, db } = params;
        const appleId = String(params.appleId || "").trim().toLowerCase();
        const appSpecificPassword = String(params.appSpecificPassword || "").trim();
        if (!appleId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appleId)) {
            throw new ExternalCalendarSyncError("INVALID_CALDAV_CREDENTIALS", "A valid Apple ID email address is required.", 400, { provider: "ios" });
        }
        if (!appSpecificPassword || appSpecificPassword.length < 8) {
            throw new ExternalCalendarSyncError("INVALID_CALDAV_CREDENTIALS", "A valid Apple app-specific password is required.", 400, { provider: "ios" });
        }
        const baseCaldavUrl = await this.validateCaldavUrl(params.caldavUrl || "https://caldav.icloud.com");
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const authHeader = `Basic ${Buffer.from(`${appleId}:${appSpecificPassword}`, "utf8").toString("base64")}`;
        const propfindBody = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop>
    <d:current-user-principal/>
    <c:calendar-home-set/>
    <d:resourcetype/>
    <d:displayname/>
  </d:prop>
</d:propfind>`;
        const propRes = await this.caldavFetch(baseCaldavUrl, {
            method: "PROPFIND",
            headers: {
                Authorization: authHeader,
                Depth: "0",
                "Content-Type": "application/xml; charset=utf-8",
            },
            body: propfindBody,
        }, fetchFn);
        if (propRes.status === 401 || propRes.status === 403) {
            throw new ExternalCalendarSyncError("CALDAV_AUTH_FAILED", "iCloud CalDAV authentication failed. Check your Apple ID and app-specific password.", 422, { provider: "ios" });
        }
        if (propRes.status !== 207 && !propRes.ok) {
            throw new ExternalCalendarSyncError("CALDAV_DISCOVERY_FAILED", `CalDAV server discovery failed (HTTP ${propRes.status}).`, 422, { provider: "ios" });
        }
        const xml = await propRes.text();
        let discoveredCalendarUrl = baseCaldavUrl;
        // Extract calendar-home-set href if returned directly, else current-user-principal
        const homeSetMatch = /<(?:[a-zA-Z0-9_-]+:)?calendar-home-set[^>]*>[\s\S]*?<(?:[a-zA-Z0-9_-]+:)?href[^>]*>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?href>/i.exec(xml);
        const principalMatch = /<(?:[a-zA-Z0-9_-]+:)?current-user-principal[^>]*>[\s\S]*?<(?:[a-zA-Z0-9_-]+:)?href[^>]*>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?href>/i.exec(xml);
        if (homeSetMatch?.[1]) {
            const candidate = new URL(homeSetMatch[1].trim(), `${baseCaldavUrl}/`).toString();
            discoveredCalendarUrl = await this.validateCaldavUrl(candidate);
        }
        else if (principalMatch?.[1]) {
            const principalUrl = await this.validateCaldavUrl(new URL(principalMatch[1].trim(), `${baseCaldavUrl}/`).toString());
            try {
                const homeRes = await this.caldavFetch(principalUrl, {
                    method: "PROPFIND",
                    headers: {
                        Authorization: authHeader,
                        Depth: "0",
                        "Content-Type": "application/xml; charset=utf-8",
                    },
                    body: `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>`,
                }, fetchFn);
                if (homeRes.status === 207 || homeRes.ok) {
                    const homeXml = await homeRes.text();
                    const nestedHome = /<(?:[a-zA-Z0-9_-]+:)?calendar-home-set[^>]*>[\s\S]*?<(?:[a-zA-Z0-9_-]+:)?href[^>]*>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?href>/i.exec(homeXml);
                    if (nestedHome?.[1]) {
                        const candidate = new URL(nestedHome[1].trim(), `${principalUrl}/`).toString();
                        discoveredCalendarUrl = await this.validateCaldavUrl(candidate);
                    }
                }
            }
            catch {
                // Keep baseCaldavUrl if nested discovery fails after verified auth
            }
        }
        const { state: prev } = await this.loadConnection(tenantId, userId, "ios", db);
        const encryptedCredentials = (0, user_email_crypto_service_1.encryptEmailSecret)(JSON.stringify({
            appleId,
            appSpecificPassword,
        }));
        const nextState = {
            ...prev,
            provider: "ios",
            connected: true,
            accountEmail: appleId,
            calendarUrl: discoveredCalendarUrl,
            encryptedCredentials,
            tokenExpiresAt: null,
            lastError: null,
            needsReconnect: false,
            connectedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        await this.saveConnection(tenantId, userId, "ios", nextState, db);
        return {
            provider: "ios",
            connected: true,
            accountEmail: appleId,
            calendarUrl: discoveredCalendarUrl,
            status: "connected",
        };
    }
    /**
     * Disconnects an external calendar provider and wipes all encrypted tokens/credentials cleanly.
     */
    static async disconnectProvider(params) {
        const { tenantId, userId, provider, db } = params;
        const cleanState = {
            provider,
            connected: false,
            accountEmail: null,
            calendarId: "primary",
            calendarUrl: null,
            authority: null,
            encryptedCredentials: null,
            tokenExpiresAt: null,
            syncToken: null,
            deltaLink: null,
            lastSyncAt: null,
            lastError: null,
            needsReconnect: false,
            eventLinks: {},
            connectedAt: null,
            updatedAt: new Date().toISOString(),
        };
        await this.saveConnection(tenantId, userId, provider, cleanState, db);
        return { provider, connected: false, status: "not_connected" };
    }
    /**
     * Dispatches real two-way sync (pull + conflict reconciliation + push create/update/delete)
     * for Google Calendar v3, Outlook / Microsoft Graph, or Apple iCloud CalDAV.
     */
    static async syncProvider(params) {
        if (params.provider === "google") {
            return this.syncGoogleCalendar(params);
        }
        if (params.provider === "outlook") {
            return this.syncOutlookCalendar(params);
        }
        if (params.provider === "ios") {
            return this.syncIosCaldav(params);
        }
        throw new ExternalCalendarSyncError("INVALID_PROVIDER", `Unsupported external calendar provider '${String(params.provider)}'.`, 400);
    }
    static async loadUserLocalEvents(tenantId, userId, db) {
        const client = getDb(db, tenantId);
        if (typeof client?.calendarEvent?.findMany !== "function")
            return [];
        const rows = await client.calendarEvent.findMany({
            where: { tenantId, userId },
            orderBy: { startDate: "asc" },
        });
        return Array.isArray(rows) ? rows : [];
    }
    static async upsertLocalCalendarEvent(params) {
        const { db, tenantId, userId, provider, existingLocal, externalId, data } = params;
        const sourceModule = exports.PROVIDER_SOURCE_MODULE[provider];
        const sourceId = computeExternalSourceId(provider, userId, externalId);
        if (existingLocal?.id) {
            if (typeof db.calendarEvent.update === "function") {
                return await db.calendarEvent.update({
                    where: { id: existingLocal.id },
                    data: {
                        title: data.title,
                        description: data.description,
                        startDate: data.startDate,
                        endDate: data.endDate,
                        allDay: data.allDay,
                        location: data.location,
                        meetingLink: data.meetingLink,
                        timezone: data.timezone,
                        status: data.status,
                        ...(data.recurrenceRule !== undefined ? { recurrenceRule: data.recurrenceRule } : {}),
                        updatedAt: new Date(),
                    },
                });
            }
            await db.calendarEvent.updateMany?.({
                where: { id: existingLocal.id, tenantId },
                data: {
                    title: data.title,
                    description: data.description,
                    startDate: data.startDate,
                    endDate: data.endDate,
                    allDay: data.allDay,
                    location: data.location,
                    meetingLink: data.meetingLink,
                    timezone: data.timezone,
                    status: data.status,
                },
            });
            return { ...existingLocal, ...data };
        }
        return await db.calendarEvent.create({
            data: {
                tenantId,
                userId,
                title: data.title,
                description: data.description,
                startDate: data.startDate,
                endDate: data.endDate,
                allDay: data.allDay,
                category: "event",
                location: data.location,
                meetingLink: data.meetingLink,
                sourceModule,
                sourceId,
                status: data.status,
                visibility: "team",
                timezone: data.timezone,
                recurrenceRule: data.recurrenceRule || null,
            },
        });
    }
    static async cancelLocalCalendarEvent(db, tenantId, localEventId) {
        if (typeof db.calendarEvent?.update === "function") {
            await db.calendarEvent
                .update({
                where: { id: localEventId },
                data: { status: "cancelled", cancelledAt: new Date() },
            })
                .catch(async () => {
                await db.calendarEvent?.updateMany?.({
                    where: { id: localEventId, tenantId },
                    data: { status: "cancelled", cancelledAt: new Date() },
                });
            });
        }
        else if (typeof db.calendarEvent?.updateMany === "function") {
            await db.calendarEvent.updateMany({
                where: { id: localEventId, tenantId },
                data: { status: "cancelled", cancelledAt: new Date() },
            });
        }
    }
    static decideConflictWinner(params) {
        if (params.strategy === "remote_wins")
            return "remote";
        if (params.strategy === "local_wins")
            return "local";
        return params.remoteUpdatedAtMs >= params.localUpdatedAtMs ? "remote" : "local";
    }
    // ─── Google Calendar v3 Two-Way Sync ────────────────────────────────────────
    static async syncGoogleCalendar(params) {
        const { tenantId, userId, db } = params;
        const client = getDb(db, tenantId);
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const strategy = params.conflictStrategy || "newest_wins";
        let { accessToken, state } = await this.resolveFreshOAuthToken({
            tenantId,
            userId,
            provider: "google",
            fetchImpl: fetchFn,
            db: client,
        });
        const calendarId = encodeURIComponent(state.calendarId || "primary");
        const baseUrl = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;
        const googleFetch = async (url, init) => {
            const res = await fetchFn(url, {
                ...init,
                headers: {
                    ...(init.headers || {}),
                    Authorization: `Bearer ${accessToken}`,
                },
            });
            if (res.status === 401) {
                const refreshed = await this.resolveFreshOAuthToken({
                    tenantId,
                    userId,
                    provider: "google",
                    forceRefresh: true,
                    fetchImpl: fetchFn,
                    db: client,
                });
                accessToken = refreshed.accessToken;
                state = refreshed.state;
                return fetchFn(url, {
                    ...init,
                    headers: {
                        ...(init.headers || {}),
                        Authorization: `Bearer ${accessToken}`,
                    },
                });
            }
            return res;
        };
        const pulled = { created: 0, updated: 0, deleted: 0 };
        const pushed = { created: 0, updated: 0, deleted: 0 };
        const conflicts = [];
        const nowIso = new Date().toISOString();
        const localEvents = await this.loadUserLocalEvents(tenantId, userId, client);
        const localById = new Map(localEvents.map((e) => [String(e.id), e]));
        const localBySourceId = new Map(localEvents.filter((e) => e.sourceId).map((e) => [String(e.sourceId), e]));
        const skipPushLocalIds = new Set();
        const forcePushExternalIds = new Set();
        const remotelyDeletedLocalIds = new Set();
        // 1. PULL via events.list (with syncToken delta + automatic 410 full resync fallback)
        const fetchAllRemotePages = async (useSyncToken) => {
            const items = [];
            let pageToken = null;
            let nextSyncToken = null;
            let pages = 0;
            do {
                pages++;
                const qs = new URLSearchParams({ maxResults: "250", showDeleted: "true" });
                if (useSyncToken && state.syncToken) {
                    qs.set("syncToken", state.syncToken);
                }
                if (pageToken) {
                    qs.set("pageToken", pageToken);
                }
                const res = await googleFetch(`${baseUrl}?${qs.toString()}`, { method: "GET" });
                if (res.status === 410 && useSyncToken) {
                    state.syncToken = null;
                    return fetchAllRemotePages(false);
                }
                const json = await res.json().catch(() => ({}));
                if (!res.ok) {
                    const msg = json?.error?.message || `Google Calendar events.list failed (HTTP ${res.status})`;
                    state.lastError = msg;
                    await this.saveConnection(tenantId, userId, "google", state, client);
                    throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", msg, 502, {
                        provider: "google",
                    });
                }
                if (Array.isArray(json.items)) {
                    items.push(...json.items);
                }
                pageToken = json.nextPageToken ? String(json.nextPageToken) : null;
                if (json.nextSyncToken) {
                    nextSyncToken = String(json.nextSyncToken);
                }
            } while (pageToken && pages < 20);
            return { items, nextSyncToken };
        };
        const { items: remoteItems, nextSyncToken } = await fetchAllRemotePages(Boolean(state.syncToken));
        for (const rEv of remoteItems) {
            const extId = String(rEv?.id || "").trim();
            if (!extId)
                continue;
            const link = state.eventLinks[extId];
            const sourceId = computeExternalSourceId("google", userId, extId);
            const existingLocal = (link ? localById.get(link.localEventId) : null) || localBySourceId.get(sourceId) || null;
            if (String(rEv.status || "").toLowerCase() === "cancelled") {
                if (existingLocal && existingLocal.status !== "cancelled") {
                    await this.cancelLocalCalendarEvent(client, tenantId, existingLocal.id);
                    existingLocal.status = "cancelled";
                    pulled.deleted += 1;
                    remotelyDeletedLocalIds.add(existingLocal.id);
                    skipPushLocalIds.add(existingLocal.id);
                }
                delete state.eventLinks[extId];
                continue;
            }
            const parsedDates = parseGoogleEventDates(rEv, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            if (!parsedDates)
                continue;
            const remoteUpdatedAt = rEv.updated ? new Date(rEv.updated).toISOString() : nowIso;
            const remoteUpdatedMs = new Date(remoteUpdatedAt).getTime();
            const localUpdatedMs = existingLocal?.updatedAt
                ? new Date(existingLocal.updatedAt).getTime()
                : 0;
            const lastSyncedMs = link?.lastSyncedAt ? new Date(link.lastSyncedAt).getTime() : 0;
            const localModifiedSinceSync = Boolean(existingLocal && lastSyncedMs > 0 && localUpdatedMs > lastSyncedMs);
            const remoteModifiedSinceSync = !link ||
                (rEv.etag && link.etag && String(rEv.etag) !== String(link.etag)) ||
                remoteUpdatedMs > lastSyncedMs;
            if (existingLocal && localModifiedSinceSync && remoteModifiedSinceSync) {
                const winner = this.decideConflictWinner({
                    strategy,
                    localUpdatedAtMs: localUpdatedMs,
                    remoteUpdatedAtMs: remoteUpdatedMs,
                });
                conflicts.push({
                    localEventId: existingLocal.id,
                    externalId: extId,
                    resolution: winner === "remote" ? "remote_applied" : "local_pushed",
                    localUpdatedAt: new Date(localUpdatedMs).toISOString(),
                    remoteUpdatedAt,
                });
                if (winner === "local") {
                    forcePushExternalIds.add(extId);
                    continue;
                }
            }
            const savedLocal = await this.upsertLocalCalendarEvent({
                db: client,
                tenantId,
                userId,
                provider: "google",
                existingLocal,
                externalId: extId,
                data: {
                    title: (0, ics_import_service_1.sanitizeCalendarText)(rEv.summary, 255) || "Untitled Event",
                    description: rEv.description ? (0, ics_import_service_1.sanitizeCalendarText)(rEv.description, 8000, true) || null : null,
                    startDate: parsedDates.startDate,
                    endDate: parsedDates.endDate,
                    allDay: parsedDates.allDay,
                    location: rEv.location ? (0, ics_import_service_1.sanitizeCalendarText)(rEv.location, 255) || null : null,
                    meetingLink: (0, ics_import_service_1.sanitizeCalendarUrl)(rEv.hangoutLink),
                    timezone: parsedDates.timezone,
                    status: rEv.status === "tentative" ? "tentative" : "confirmed",
                    recurrenceRule: Array.isArray(rEv.recurrence) && rEv.recurrence[0]
                        ? String(rEv.recurrence[0]).replace(/^RRULE:/i, "").slice(0, 255)
                        : undefined,
                },
            });
            const localId = String(savedLocal.id);
            localById.set(localId, savedLocal);
            skipPushLocalIds.add(localId);
            if (existingLocal)
                pulled.updated += 1;
            else
                pulled.created += 1;
            state.eventLinks[extId] = {
                localEventId: localId,
                externalId: extId,
                etag: rEv.etag ? String(rEv.etag) : null,
                lastSyncedAt: nowIso,
                lastLocalUpdatedAt: savedLocal.updatedAt
                    ? new Date(savedLocal.updatedAt).toISOString()
                    : nowIso,
                lastRemoteUpdatedAt: remoteUpdatedAt,
            };
        }
        // 2. PUSH local changes (create / update / delete)
        const linkedLocalToExt = new Map();
        for (const link of Object.values(state.eventLinks)) {
            linkedLocalToExt.set(link.localEventId, link);
        }
        // 2a. Detect locally hard-deleted events that were previously linked
        for (const [extId, link] of Object.entries(state.eventLinks)) {
            if (!localById.has(link.localEventId) && !remotelyDeletedLocalIds.has(link.localEventId)) {
                const delRes = await googleFetch(`${baseUrl}/${encodeURIComponent(extId)}`, {
                    method: "DELETE",
                });
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[extId];
                    pushed.deleted += 1;
                }
            }
        }
        // 2b. Push new or locally modified events
        for (const local of localById.values()) {
            const localId = String(local.id);
            if (skipPushLocalIds.has(localId))
                continue;
            const existingLink = linkedLocalToExt.get(localId);
            if (!existingLink) {
                if (local.status === "cancelled")
                    continue;
                // Skip events imported from other external providers to prevent cross-provider echo loops
                if (local.sourceModule &&
                    ["google_calendar", "outlook_calendar", "ios_caldav"].includes(local.sourceModule)) {
                    continue;
                }
                const createRes = await googleFetch(baseUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(formatGoogleEventBody(local)),
                });
                const createdJson = await createRes.json().catch(() => ({}));
                if (!createRes.ok || !createdJson?.id) {
                    throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", createdJson?.error?.message || `Google Calendar push create failed (HTTP ${createRes.status})`, 502, { provider: "google" });
                }
                const extId = String(createdJson.id);
                state.eventLinks[extId] = {
                    localEventId: localId,
                    externalId: extId,
                    etag: createdJson.etag ? String(createdJson.etag) : null,
                    lastSyncedAt: nowIso,
                    lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                    lastRemoteUpdatedAt: createdJson.updated
                        ? new Date(createdJson.updated).toISOString()
                        : nowIso,
                };
                pushed.created += 1;
                continue;
            }
            const localUpdatedMs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
            const lastSyncedMs = new Date(existingLink.lastSyncedAt).getTime();
            const shouldPush = forcePushExternalIds.has(existingLink.externalId) || localUpdatedMs > lastSyncedMs;
            if (!shouldPush)
                continue;
            if (local.status === "cancelled") {
                const delRes = await googleFetch(`${baseUrl}/${encodeURIComponent(existingLink.externalId)}`, { method: "DELETE" });
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[existingLink.externalId];
                    pushed.deleted += 1;
                }
                continue;
            }
            const patchRes = await googleFetch(`${baseUrl}/${encodeURIComponent(existingLink.externalId)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formatGoogleEventBody(local)),
            });
            const patchedJson = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
                throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", patchedJson?.error?.message || `Google Calendar push update failed (HTTP ${patchRes.status})`, 502, { provider: "google" });
            }
            state.eventLinks[existingLink.externalId] = {
                ...existingLink,
                etag: patchedJson?.etag ? String(patchedJson.etag) : existingLink.etag,
                lastSyncedAt: nowIso,
                lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                lastRemoteUpdatedAt: patchedJson?.updated
                    ? new Date(patchedJson.updated).toISOString()
                    : nowIso,
            };
            pushed.updated += 1;
        }
        if (nextSyncToken)
            state.syncToken = nextSyncToken;
        state.lastSyncAt = nowIso;
        state.lastError = null;
        await this.saveConnection(tenantId, userId, "google", state, client);
        await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
            tenantId,
            event: "calendar:synced",
            payload: { provider: "google", pulled, pushed },
            targetUserIds: [userId],
        }).catch(() => { });
        return {
            provider: "google",
            status: "synced",
            syncedAt: nowIso,
            pulled,
            pushed,
            conflicts,
            syncCursor: state.syncToken,
        };
    }
    // ─── Outlook / Microsoft Graph Calendar Two-Way Sync ────────────────────────
    static async syncOutlookCalendar(params) {
        const { tenantId, userId, db } = params;
        const client = getDb(db, tenantId);
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const strategy = params.conflictStrategy || "newest_wins";
        let { accessToken, state } = await this.resolveFreshOAuthToken({
            tenantId,
            userId,
            provider: "outlook",
            fetchImpl: fetchFn,
            db: client,
        });
        const graphFetch = async (url, init) => {
            const res = await fetchFn(url, {
                ...init,
                headers: {
                    ...(init.headers || {}),
                    Authorization: `Bearer ${accessToken}`,
                },
            });
            if (res.status === 401) {
                const refreshed = await this.resolveFreshOAuthToken({
                    tenantId,
                    userId,
                    provider: "outlook",
                    forceRefresh: true,
                    fetchImpl: fetchFn,
                    db: client,
                });
                accessToken = refreshed.accessToken;
                state = refreshed.state;
                return fetchFn(url, {
                    ...init,
                    headers: {
                        ...(init.headers || {}),
                        Authorization: `Bearer ${accessToken}`,
                    },
                });
            }
            return res;
        };
        const pulled = { created: 0, updated: 0, deleted: 0 };
        const pushed = { created: 0, updated: 0, deleted: 0 };
        const conflicts = [];
        const nowIso = new Date().toISOString();
        const localEvents = await this.loadUserLocalEvents(tenantId, userId, client);
        const localById = new Map(localEvents.map((e) => [String(e.id), e]));
        const localBySourceId = new Map(localEvents.filter((e) => e.sourceId).map((e) => [String(e.sourceId), e]));
        const skipPushLocalIds = new Set();
        const forcePushExternalIds = new Set();
        const remotelyDeletedLocalIds = new Set();
        // 1. PULL via Graph /me/calendarView/delta
        const buildInitialDeltaUrl = () => {
            const start = new Date(Date.now() - 90 * 86400_000).toISOString();
            const end = new Date(Date.now() + 365 * 86400_000).toISOString();
            return `https://graph.microsoft.com/v1.0/me/calendarView/delta?startDateTime=${encodeURIComponent(start)}&endDateTime=${encodeURIComponent(end)}`;
        };
        let nextUrl = state.deltaLink && state.deltaLink.startsWith("https://graph.microsoft.com/")
            ? state.deltaLink
            : buildInitialDeltaUrl();
        const remoteItems = [];
        let newDeltaLink = null;
        let pages = 0;
        while (nextUrl && pages < 20) {
            pages++;
            const res = await graphFetch(nextUrl, {
                method: "GET",
                headers: { Prefer: "odata.maxpagesize=50" },
            });
            if (res.status === 410 && state.deltaLink) {
                state.deltaLink = null;
                nextUrl = buildInitialDeltaUrl();
                continue;
            }
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                const msg = json?.error?.message || `Microsoft Graph calendarView/delta failed (HTTP ${res.status})`;
                state.lastError = msg;
                await this.saveConnection(tenantId, userId, "outlook", state, client);
                throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", msg, 502, {
                    provider: "outlook",
                });
            }
            if (Array.isArray(json.value)) {
                remoteItems.push(...json.value);
            }
            if (json["@odata.deltaLink"]) {
                newDeltaLink = String(json["@odata.deltaLink"]);
                nextUrl = null;
            }
            else if (json["@odata.nextLink"] &&
                String(json["@odata.nextLink"]).startsWith("https://graph.microsoft.com/")) {
                nextUrl = String(json["@odata.nextLink"]);
            }
            else {
                nextUrl = null;
            }
        }
        for (const rEv of remoteItems) {
            const extId = String(rEv?.id || "").trim();
            if (!extId)
                continue;
            const link = state.eventLinks[extId];
            const sourceId = computeExternalSourceId("outlook", userId, extId);
            const existingLocal = (link ? localById.get(link.localEventId) : null) || localBySourceId.get(sourceId) || null;
            if (rEv["@removed"] || rEv.isCancelled) {
                if (existingLocal && existingLocal.status !== "cancelled") {
                    await this.cancelLocalCalendarEvent(client, tenantId, existingLocal.id);
                    existingLocal.status = "cancelled";
                    pulled.deleted += 1;
                    remotelyDeletedLocalIds.add(existingLocal.id);
                    skipPushLocalIds.add(existingLocal.id);
                }
                delete state.eventLinks[extId];
                continue;
            }
            const parsedDates = parseGraphEventDates(rEv, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            if (!parsedDates)
                continue;
            const remoteUpdatedAt = rEv.lastModifiedDateTime
                ? new Date(rEv.lastModifiedDateTime).toISOString()
                : nowIso;
            const remoteUpdatedMs = new Date(remoteUpdatedAt).getTime();
            const localUpdatedMs = existingLocal?.updatedAt
                ? new Date(existingLocal.updatedAt).getTime()
                : 0;
            const lastSyncedMs = link?.lastSyncedAt ? new Date(link.lastSyncedAt).getTime() : 0;
            const localModifiedSinceSync = Boolean(existingLocal && lastSyncedMs > 0 && localUpdatedMs > lastSyncedMs);
            const remoteEtag = rEv["@odata.etag"] ? String(rEv["@odata.etag"]) : null;
            const remoteModifiedSinceSync = !link || (remoteEtag && link.etag && remoteEtag !== link.etag) || remoteUpdatedMs > lastSyncedMs;
            if (existingLocal && localModifiedSinceSync && remoteModifiedSinceSync) {
                const winner = this.decideConflictWinner({
                    strategy,
                    localUpdatedAtMs: localUpdatedMs,
                    remoteUpdatedAtMs: remoteUpdatedMs,
                });
                conflicts.push({
                    localEventId: existingLocal.id,
                    externalId: extId,
                    resolution: winner === "remote" ? "remote_applied" : "local_pushed",
                    localUpdatedAt: new Date(localUpdatedMs).toISOString(),
                    remoteUpdatedAt,
                });
                if (winner === "local") {
                    forcePushExternalIds.add(extId);
                    continue;
                }
            }
            const savedLocal = await this.upsertLocalCalendarEvent({
                db: client,
                tenantId,
                userId,
                provider: "outlook",
                existingLocal,
                externalId: extId,
                data: {
                    title: (0, ics_import_service_1.sanitizeCalendarText)(rEv.subject, 255) || "Untitled Event",
                    description: rEv.bodyPreview
                        ? (0, ics_import_service_1.sanitizeCalendarText)(rEv.bodyPreview, 8000, true) || null
                        : rEv.body?.content
                            ? (0, ics_import_service_1.sanitizeCalendarText)(rEv.body.content, 8000, true) || null
                            : null,
                    startDate: parsedDates.startDate,
                    endDate: parsedDates.endDate,
                    allDay: parsedDates.allDay,
                    location: rEv.location?.displayName
                        ? (0, ics_import_service_1.sanitizeCalendarText)(rEv.location.displayName, 255) || null
                        : null,
                    meetingLink: (0, ics_import_service_1.sanitizeCalendarUrl)(rEv.onlineMeeting?.joinUrl),
                    timezone: parsedDates.timezone,
                    status: "confirmed",
                },
            });
            const localId = String(savedLocal.id);
            localById.set(localId, savedLocal);
            skipPushLocalIds.add(localId);
            if (existingLocal)
                pulled.updated += 1;
            else
                pulled.created += 1;
            state.eventLinks[extId] = {
                localEventId: localId,
                externalId: extId,
                etag: remoteEtag,
                lastSyncedAt: nowIso,
                lastLocalUpdatedAt: savedLocal.updatedAt
                    ? new Date(savedLocal.updatedAt).toISOString()
                    : nowIso,
                lastRemoteUpdatedAt: remoteUpdatedAt,
            };
        }
        // 2. PUSH local changes via Graph /me/events
        const linkedLocalToExt = new Map();
        for (const link of Object.values(state.eventLinks)) {
            linkedLocalToExt.set(link.localEventId, link);
        }
        for (const [extId, link] of Object.entries(state.eventLinks)) {
            if (!localById.has(link.localEventId) && !remotelyDeletedLocalIds.has(link.localEventId)) {
                const delRes = await graphFetch(`https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(extId)}`, { method: "DELETE" });
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[extId];
                    pushed.deleted += 1;
                }
            }
        }
        for (const local of localById.values()) {
            const localId = String(local.id);
            if (skipPushLocalIds.has(localId))
                continue;
            const existingLink = linkedLocalToExt.get(localId);
            if (!existingLink) {
                if (local.status === "cancelled")
                    continue;
                if (local.sourceModule &&
                    ["google_calendar", "outlook_calendar", "ios_caldav"].includes(local.sourceModule)) {
                    continue;
                }
                const createRes = await graphFetch("https://graph.microsoft.com/v1.0/me/events", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(formatGraphEventBody(local)),
                });
                const createdJson = await createRes.json().catch(() => ({}));
                if (!createRes.ok || !createdJson?.id) {
                    throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", createdJson?.error?.message ||
                        `Microsoft Graph push create failed (HTTP ${createRes.status})`, 502, { provider: "outlook" });
                }
                const extId = String(createdJson.id);
                state.eventLinks[extId] = {
                    localEventId: localId,
                    externalId: extId,
                    etag: createdJson["@odata.etag"] ? String(createdJson["@odata.etag"]) : null,
                    lastSyncedAt: nowIso,
                    lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                    lastRemoteUpdatedAt: createdJson.lastModifiedDateTime
                        ? new Date(createdJson.lastModifiedDateTime).toISOString()
                        : nowIso,
                };
                pushed.created += 1;
                continue;
            }
            const localUpdatedMs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
            const lastSyncedMs = new Date(existingLink.lastSyncedAt).getTime();
            const shouldPush = forcePushExternalIds.has(existingLink.externalId) || localUpdatedMs > lastSyncedMs;
            if (!shouldPush)
                continue;
            if (local.status === "cancelled") {
                const delRes = await graphFetch(`https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(existingLink.externalId)}`, { method: "DELETE" });
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[existingLink.externalId];
                    pushed.deleted += 1;
                }
                continue;
            }
            const patchRes = await graphFetch(`https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(existingLink.externalId)}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formatGraphEventBody(local)),
            });
            const patchedJson = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
                throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", patchedJson?.error?.message ||
                    `Microsoft Graph push update failed (HTTP ${patchRes.status})`, 502, { provider: "outlook" });
            }
            state.eventLinks[existingLink.externalId] = {
                ...existingLink,
                etag: patchedJson?.["@odata.etag"] ? String(patchedJson["@odata.etag"]) : existingLink.etag,
                lastSyncedAt: nowIso,
                lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                lastRemoteUpdatedAt: patchedJson?.lastModifiedDateTime
                    ? new Date(patchedJson.lastModifiedDateTime).toISOString()
                    : nowIso,
            };
            pushed.updated += 1;
        }
        if (newDeltaLink)
            state.deltaLink = newDeltaLink;
        state.lastSyncAt = nowIso;
        state.lastError = null;
        await this.saveConnection(tenantId, userId, "outlook", state, client);
        await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
            tenantId,
            event: "calendar:synced",
            payload: { provider: "outlook", pulled, pushed },
            targetUserIds: [userId],
        }).catch(() => { });
        return {
            provider: "outlook",
            status: "synced",
            syncedAt: nowIso,
            pulled,
            pushed,
            conflicts,
            syncCursor: state.deltaLink,
        };
    }
    // ─── iOS / Apple iCloud CalDAV Two-Way Sync ─────────────────────────────────
    static async syncIosCaldav(params) {
        const { tenantId, userId, db } = params;
        const client = getDb(db, tenantId);
        const fetchFn = this.getFetchTransport(params.fetchImpl);
        const strategy = params.conflictStrategy || "newest_wins";
        const { state } = await this.loadConnection(tenantId, userId, "ios", client);
        if (!state.connected || !state.encryptedCredentials || !state.calendarUrl) {
            throw new ExternalCalendarSyncError("ACCOUNT_NOT_CONNECTED", "No connected iOS / Apple iCloud CalDAV account found. Connect with an Apple ID and app-specific password first.", 422, { provider: "ios" });
        }
        const creds = this.tryDecryptCaldav(state.encryptedCredentials);
        if (!creds) {
            state.needsReconnect = true;
            state.lastError = "Stored iCloud CalDAV credentials could not be decrypted. Reconnect your account.";
            await this.saveConnection(tenantId, userId, "ios", state, client);
            throw new ExternalCalendarSyncError("CALDAV_AUTH_FAILED", state.lastError, 422, {
                provider: "ios",
            });
        }
        const safeCalendarUrl = await this.validateCaldavUrl(state.calendarUrl);
        const authHeader = `Basic ${Buffer.from(`${creds.appleId}:${creds.appSpecificPassword}`, "utf8").toString("base64")}`;
        const pulled = { created: 0, updated: 0, deleted: 0 };
        const pushed = { created: 0, updated: 0, deleted: 0 };
        const conflicts = [];
        const nowIso = new Date().toISOString();
        const localEvents = await this.loadUserLocalEvents(tenantId, userId, client);
        const localById = new Map(localEvents.map((e) => [String(e.id), e]));
        const localBySourceId = new Map(localEvents.filter((e) => e.sourceId).map((e) => [String(e.sourceId), e]));
        const skipPushLocalIds = new Set();
        const forcePushExternalIds = new Set();
        const remotelyDeletedLocalIds = new Set();
        // 1. PULL via CalDAV REPORT calendar-query
        const reportXml = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop>
    <d:getetag/>
    <c:calendar-data/>
  </d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT"/>
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;
        const reportRes = await this.caldavFetch(safeCalendarUrl, {
            method: "REPORT",
            headers: {
                Authorization: authHeader,
                Depth: "1",
                "Content-Type": "application/xml; charset=utf-8",
            },
            body: reportXml,
        }, fetchFn);
        if (reportRes.status === 401 || reportRes.status === 403) {
            state.needsReconnect = true;
            state.lastError = "iCloud CalDAV authorization failed. Re-enter your app-specific password.";
            await this.saveConnection(tenantId, userId, "ios", state, client);
            throw new ExternalCalendarSyncError("CALDAV_AUTH_FAILED", state.lastError, 422, {
                provider: "ios",
            });
        }
        if (reportRes.status !== 207 && !reportRes.ok) {
            const msg = `CalDAV REPORT failed (HTTP ${reportRes.status}).`;
            state.lastError = msg;
            await this.saveConnection(tenantId, userId, "ios", state, client);
            throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", msg, 502, { provider: "ios" });
        }
        const responseXml = await reportRes.text();
        const responses = extractCaldavMultistatusResponses(responseXml);
        const seenRemoteUids = new Set();
        for (const item of responses) {
            if (!item.calendarData)
                continue;
            let parsedCal;
            try {
                parsedCal = ics_import_service_1.IcsImportService.parseIcsCalendar(item.calendarData, {
                    enforceLimit: false,
                });
            }
            catch {
                continue;
            }
            for (const rEv of parsedCal.events) {
                const extId = rEv.uid;
                seenRemoteUids.add(extId);
                const resolvedHref = item.href
                    ? new URL(item.href, `${safeCalendarUrl}/`).toString()
                    : `${safeCalendarUrl}/${encodeURIComponent(extId)}.ics`;
                const link = state.eventLinks[extId];
                const sourceId = computeExternalSourceId("ios", userId, extId);
                const existingLocal = (link ? localById.get(link.localEventId) : null) || localBySourceId.get(sourceId) || null;
                if (rEv.status === "cancelled") {
                    if (existingLocal && existingLocal.status !== "cancelled") {
                        await this.cancelLocalCalendarEvent(client, tenantId, existingLocal.id);
                        existingLocal.status = "cancelled";
                        pulled.deleted += 1;
                        remotelyDeletedLocalIds.add(existingLocal.id);
                        skipPushLocalIds.add(existingLocal.id);
                    }
                    delete state.eventLinks[extId];
                    continue;
                }
                const remoteUpdatedAt = rEv.lastModified ? rEv.lastModified.toISOString() : nowIso;
                const remoteUpdatedMs = new Date(remoteUpdatedAt).getTime();
                const localUpdatedMs = existingLocal?.updatedAt
                    ? new Date(existingLocal.updatedAt).getTime()
                    : 0;
                const lastSyncedMs = link?.lastSyncedAt ? new Date(link.lastSyncedAt).getTime() : 0;
                const localModifiedSinceSync = Boolean(existingLocal && lastSyncedMs > 0 && localUpdatedMs > lastSyncedMs);
                const remoteModifiedSinceSync = !link ||
                    (item.etag && link.etag && item.etag !== link.etag) ||
                    remoteUpdatedMs > lastSyncedMs;
                if (existingLocal && localModifiedSinceSync && remoteModifiedSinceSync) {
                    const winner = this.decideConflictWinner({
                        strategy,
                        localUpdatedAtMs: localUpdatedMs,
                        remoteUpdatedAtMs: remoteUpdatedMs,
                    });
                    conflicts.push({
                        localEventId: existingLocal.id,
                        externalId: extId,
                        resolution: winner === "remote" ? "remote_applied" : "local_pushed",
                        localUpdatedAt: new Date(localUpdatedMs).toISOString(),
                        remoteUpdatedAt,
                    });
                    if (winner === "local") {
                        forcePushExternalIds.add(extId);
                        continue;
                    }
                }
                const savedLocal = await this.upsertLocalCalendarEvent({
                    db: client,
                    tenantId,
                    userId,
                    provider: "ios",
                    existingLocal,
                    externalId: extId,
                    data: {
                        title: rEv.title,
                        description: rEv.description,
                        startDate: rEv.startDate,
                        endDate: rEv.endDate,
                        allDay: rEv.allDay,
                        location: rEv.location,
                        meetingLink: rEv.meetingLink,
                        timezone: rEv.timezone,
                        status: rEv.status,
                        recurrenceRule: rEv.recurrenceRule,
                    },
                });
                const localId = String(savedLocal.id);
                localById.set(localId, savedLocal);
                skipPushLocalIds.add(localId);
                if (existingLocal)
                    pulled.updated += 1;
                else
                    pulled.created += 1;
                state.eventLinks[extId] = {
                    localEventId: localId,
                    externalId: extId,
                    externalHref: resolvedHref,
                    etag: item.etag,
                    lastSyncedAt: nowIso,
                    lastLocalUpdatedAt: savedLocal.updatedAt
                        ? new Date(savedLocal.updatedAt).toISOString()
                        : nowIso,
                    lastRemoteUpdatedAt: remoteUpdatedAt,
                };
            }
        }
        // Detect remote deletions for previously synced CalDAV items missing from full REPORT
        for (const [extId, link] of Object.entries(state.eventLinks)) {
            if (!seenRemoteUids.has(extId)) {
                const existingLocal = localById.get(link.localEventId);
                if (existingLocal && existingLocal.status !== "cancelled") {
                    const localUpdatedMs = existingLocal.updatedAt
                        ? new Date(existingLocal.updatedAt).getTime()
                        : 0;
                    const lastSyncedMs = new Date(link.lastSyncedAt).getTime();
                    if (localUpdatedMs <= lastSyncedMs) {
                        await this.cancelLocalCalendarEvent(client, tenantId, existingLocal.id);
                        existingLocal.status = "cancelled";
                        pulled.deleted += 1;
                        remotelyDeletedLocalIds.add(existingLocal.id);
                        skipPushLocalIds.add(existingLocal.id);
                        delete state.eventLinks[extId];
                    }
                }
            }
        }
        // 2. PUSH local events via CalDAV PUT / DELETE
        const linkedLocalToExt = new Map();
        for (const link of Object.values(state.eventLinks)) {
            linkedLocalToExt.set(link.localEventId, link);
        }
        for (const [extId, link] of Object.entries(state.eventLinks)) {
            if (!localById.has(link.localEventId) && !remotelyDeletedLocalIds.has(link.localEventId)) {
                const targetHref = link.externalHref || `${safeCalendarUrl}/${encodeURIComponent(extId)}.ics`;
                const delRes = await this.caldavFetch(targetHref, {
                    method: "DELETE",
                    headers: { Authorization: authHeader },
                }, fetchFn);
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[extId];
                    pushed.deleted += 1;
                }
            }
        }
        for (const local of localById.values()) {
            const localId = String(local.id);
            if (skipPushLocalIds.has(localId))
                continue;
            const existingLink = linkedLocalToExt.get(localId);
            if (!existingLink) {
                if (local.status === "cancelled")
                    continue;
                if (local.sourceModule &&
                    ["google_calendar", "outlook_calendar", "ios_caldav"].includes(local.sourceModule)) {
                    continue;
                }
                const uid = `${localId}@masterhrms.com`;
                const targetUrl = `${safeCalendarUrl}/${encodeURIComponent(uid)}.ics`;
                const icsPayload = calendar_export_service_1.CalendarExportService.generateIcs([local], {
                    calendarName: "MasterHRMS",
                    tenantId,
                    timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(local.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
                });
                const putRes = await this.caldavFetch(targetUrl, {
                    method: "PUT",
                    headers: {
                        Authorization: authHeader,
                        "Content-Type": "text/calendar; charset=utf-8",
                    },
                    body: icsPayload,
                }, fetchFn);
                if (!putRes.ok && putRes.status !== 201 && putRes.status !== 204) {
                    throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", `CalDAV PUT create failed (HTTP ${putRes.status}).`, 502, { provider: "ios" });
                }
                const etag = putRes.headers?.get?.("etag")?.replace(/^W\//i, "").replace(/^"|"$/g, "") || null;
                state.eventLinks[uid] = {
                    localEventId: localId,
                    externalId: uid,
                    externalHref: targetUrl,
                    etag,
                    lastSyncedAt: nowIso,
                    lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                    lastRemoteUpdatedAt: nowIso,
                };
                pushed.created += 1;
                continue;
            }
            const localUpdatedMs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
            const lastSyncedMs = new Date(existingLink.lastSyncedAt).getTime();
            const shouldPush = forcePushExternalIds.has(existingLink.externalId) || localUpdatedMs > lastSyncedMs;
            if (!shouldPush)
                continue;
            const targetHref = existingLink.externalHref ||
                `${safeCalendarUrl}/${encodeURIComponent(existingLink.externalId)}.ics`;
            const validatedHref = await this.validateCaldavUrl(targetHref);
            if (local.status === "cancelled") {
                const delRes = await this.caldavFetch(validatedHref, {
                    method: "DELETE",
                    headers: { Authorization: authHeader },
                }, fetchFn);
                if (delRes.ok || delRes.status === 404 || delRes.status === 410) {
                    delete state.eventLinks[existingLink.externalId];
                    pushed.deleted += 1;
                }
                continue;
            }
            const icsPayload = calendar_export_service_1.CalendarExportService.generateIcs([local], {
                calendarName: "MasterHRMS",
                tenantId,
                timezone: (0, calendar_timezone_1.resolveEffectiveTimezone)(local.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE),
            });
            const putHeaders = {
                Authorization: authHeader,
                "Content-Type": "text/calendar; charset=utf-8",
            };
            if (existingLink.etag) {
                putHeaders["If-Match"] = `"${existingLink.etag}"`;
            }
            const putRes = await this.caldavFetch(validatedHref, {
                method: "PUT",
                headers: putHeaders,
                body: icsPayload,
            }, fetchFn);
            if (!putRes.ok && putRes.status !== 201 && putRes.status !== 204) {
                throw new ExternalCalendarSyncError("EXTERNAL_API_ERROR", `CalDAV PUT update failed (HTTP ${putRes.status}).`, 502, { provider: "ios" });
            }
            const nextEtag = putRes.headers?.get?.("etag")?.replace(/^W\//i, "").replace(/^"|"$/g, "") ||
                existingLink.etag;
            state.eventLinks[existingLink.externalId] = {
                ...existingLink,
                etag: nextEtag,
                lastSyncedAt: nowIso,
                lastLocalUpdatedAt: local.updatedAt ? new Date(local.updatedAt).toISOString() : nowIso,
                lastRemoteUpdatedAt: nowIso,
            };
            pushed.updated += 1;
        }
        state.lastSyncAt = nowIso;
        state.lastError = null;
        await this.saveConnection(tenantId, userId, "ios", state, client);
        await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
            tenantId,
            event: "calendar:synced",
            payload: { provider: "ios", pulled, pushed },
            targetUserIds: [userId],
        }).catch(() => { });
        return {
            provider: "ios",
            status: "synced",
            syncedAt: nowIso,
            pulled,
            pushed,
            conflicts,
            syncCursor: null,
        };
    }
}
exports.ExternalCalendarSyncService = ExternalCalendarSyncService;
