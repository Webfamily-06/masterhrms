"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SsrfGuardError = exports.BookingConferencingService = exports.InMemoryBookingConferencingStore = exports.BookingConferencingError = exports.VIDEO_CONFERENCING_PROVIDER_MAP = exports.VIDEO_CONFERENCING_PROVIDERS = exports.VIDEO_CONFERENCING_PROVIDER_IDS = exports.BOOKING_APPOINTMENTS_SETTING_KEY = exports.BOOKING_TYPES_SETTING_KEY = exports.CONFERENCING_PROVIDERS_SETTING_KEY = exports.BOOKING_CONFERENCING_SETTING_GROUP = void 0;
exports.isValidVideoProviderId = isValidVideoProviderId;
exports.isValidIanaTimezone = isValidIanaTimezone;
exports.zonedWallClockToUtcIso = zonedWallClockToUtcIso;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const calendar_export_service_1 = require("./calendar-export.service");
const credential_vault_service_1 = require("./security/credential-vault.service");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
Object.defineProperty(exports, "SsrfGuardError", { enumerable: true, get: function () { return ssrf_guard_service_1.SsrfGuardError; } });
/**
 * MASTERHRMS — Appointment / Bookings Slot Engine & Unified 6-Provider Video Conferencing Hub
 *
 * Consolidates WorkDo's Appointment, Bookings, Meeting Hub, Zoom, Google Meet,
 * Jitsi, Zoho Meeting, Livestorm, and Whereby add-ons into:
 *  1. Unified 6-Provider Video Conferencing Hub with AES-256-GCM tenant-bound
 *     CredentialVaultService secret encryption, strictly masked reads, SSRF
 *     egress validation on custom server/webhook URLs, and deterministic room
 *     provisioning + RFC-5545 `.ics` invite generation.
 *  2. Timezone-safe Appointment / Booking Slot Engine with weekday availability
 *     windows, before/after buffer enforcement, daily capacity caps, HTTP 409
 *     double-booking locks, hashed cancellation tokens, and immediate slot
 *     release upon cancellation.
 */
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
exports.BOOKING_CONFERENCING_SETTING_GROUP = "booking_conferencing";
exports.CONFERENCING_PROVIDERS_SETTING_KEY = "conferencing_providers";
exports.BOOKING_TYPES_SETTING_KEY = "booking_types";
exports.BOOKING_APPOINTMENTS_SETTING_KEY = "booking_appointments";
// ─── Video Conferencing Provider Catalog (Exact 6 WorkDo Providers) ───────────
exports.VIDEO_CONFERENCING_PROVIDER_IDS = [
    "zoom",
    "google_meet",
    "jitsi",
    "zoho_meeting",
    "livestorm",
    "whereby",
];
const ZOHO_DATA_CENTERS = ["com", "eu", "in", "com.au", "jp", "ca", "sa", "com.cn"];
const WHEREBY_ROOM_MODES = ["normal", "group"];
const DEFAULT_JITSI_SERVER_URL = "https://meet.jit.si";
exports.VIDEO_CONFERENCING_PROVIDERS = [
    {
        id: "zoom",
        name: "Zoom Meetings",
        description: "Zoom Server-to-Server OAuth meetings with passcode and host join links.",
        authType: "oauth_s2s",
        supportsPasscode: true,
        supportsCustomServerUrl: false,
        fields: [
            { key: "accountId", label: "Account ID", type: "text", required: true, secret: false },
            { key: "clientId", label: "Client ID", type: "text", required: true, secret: false },
            { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
            { key: "webhookSecret", label: "Webhook Secret Token", type: "password", required: false, secret: true },
        ],
    },
    {
        id: "google_meet",
        name: "Google Meet",
        description: "Google Workspace Calendar & Meet conference room provisioning.",
        authType: "oauth2",
        supportsPasscode: false,
        supportsCustomServerUrl: false,
        fields: [
            { key: "clientId", label: "OAuth Client ID", type: "text", required: true, secret: false },
            { key: "clientSecret", label: "OAuth Client Secret", type: "password", required: true, secret: true },
            { key: "calendarId", label: "Calendar ID", type: "text", required: false, secret: false, defaultValue: "primary" },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
        ],
    },
    {
        id: "jitsi",
        name: "Jitsi Meet",
        description: "Hosted or self-hosted Jitsi Meet server with optional JWT authentication.",
        authType: "custom_server_jwt",
        supportsPasscode: true,
        supportsCustomServerUrl: true,
        fields: [
            {
                key: "serverUrl",
                label: "Jitsi Server URL",
                type: "url",
                required: true,
                secret: false,
                isCustomUrl: true,
                defaultValue: DEFAULT_JITSI_SERVER_URL,
                placeholder: "https://meet.jit.si",
            },
            { key: "jwtAppId", label: "JWT App ID", type: "text", required: false, secret: false },
            { key: "jwtSecret", label: "JWT Signing Secret", type: "password", required: false, secret: true },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
        ],
    },
    {
        id: "zoho_meeting",
        name: "Zoho Meeting",
        description: "Zoho Meeting regional rooms with OAuth credentials and data center routing.",
        authType: "oauth2",
        supportsPasscode: true,
        supportsCustomServerUrl: false,
        fields: [
            { key: "clientId", label: "Client ID", type: "text", required: true, secret: false },
            { key: "clientSecret", label: "Client Secret", type: "password", required: true, secret: true },
            { key: "orgId", label: "Organization ID", type: "text", required: true, secret: false },
            {
                key: "dataCenter",
                label: "Data Center",
                type: "select",
                required: false,
                secret: false,
                defaultValue: "com",
                options: ZOHO_DATA_CENTERS,
            },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
        ],
    },
    {
        id: "livestorm",
        name: "Livestorm Webinars",
        description: "Livestorm instant webinar and video engagement rooms via API token.",
        authType: "api_token",
        supportsPasscode: false,
        supportsCustomServerUrl: false,
        fields: [
            { key: "apiToken", label: "API Token", type: "password", required: true, secret: true },
            { key: "defaultOwnerEmail", label: "Default Owner Email", type: "email", required: true, secret: false },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
        ],
    },
    {
        id: "whereby",
        name: "Whereby Embedded Rooms",
        description: "Whereby browser-native video rooms supporting normal and group room modes.",
        authType: "api_key",
        supportsPasscode: false,
        supportsCustomServerUrl: false,
        fields: [
            { key: "apiKey", label: "API Key", type: "password", required: true, secret: true },
            {
                key: "roomMode",
                label: "Room Mode",
                type: "select",
                required: false,
                secret: false,
                defaultValue: "normal",
                options: WHEREBY_ROOM_MODES,
            },
            { key: "subdomain", label: "Workspace Subdomain", type: "text", required: false, secret: false },
            { key: "webhookUrl", label: "Webhook URL", type: "url", required: false, secret: false, isCustomUrl: true },
        ],
    },
];
exports.VIDEO_CONFERENCING_PROVIDER_MAP = Object.freeze(exports.VIDEO_CONFERENCING_PROVIDERS.reduce((acc, def) => {
    acc[def.id] = def;
    return acc;
}, {}));
class BookingConferencingError extends Error {
    statusCode;
    status;
    code;
    details;
    constructor(code, message, statusCode = 400, details) {
        super(message);
        this.name = "BookingConferencingError";
        this.code = code;
        this.statusCode = statusCode;
        this.status = statusCode;
        this.details = details;
        Object.setPrototypeOf(this, BookingConferencingError.prototype);
    }
}
exports.BookingConferencingError = BookingConferencingError;
function deepClone(val) {
    return JSON.parse(JSON.stringify(val));
}
class InMemoryBookingConferencingStore {
    providers = new Map();
    bookingTypes = new Map();
    appointments = new Map();
    async getProviderConfigs(tenantId) {
        return deepClone(this.providers.get(tenantId) || {});
    }
    async saveProviderConfigs(tenantId, configs) {
        this.providers.set(tenantId, deepClone(configs));
    }
    async getBookingTypes(tenantId) {
        return deepClone(this.bookingTypes.get(tenantId) || []);
    }
    async saveBookingTypes(tenantId, types) {
        this.bookingTypes.set(tenantId, deepClone(types));
    }
    async getAppointments(tenantId) {
        return deepClone(this.appointments.get(tenantId) || []);
    }
    async saveAppointments(tenantId, appointments) {
        this.appointments.set(tenantId, deepClone(appointments));
    }
    /** Inspection helper for tests verifying encrypted storage at rest. */
    getRawProviderConfigs(tenantId) {
        return deepClone(this.providers.get(tenantId) || {});
    }
    clear() {
        this.providers.clear();
        this.bookingTypes.clear();
        this.appointments.clear();
    }
}
exports.InMemoryBookingConferencingStore = InMemoryBookingConferencingStore;
class PrismaBookingConferencingStore {
    async readSetting(tenantId, key, fallback) {
        const db = getDb();
        const row = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.BOOKING_CONFERENCING_SETTING_GROUP,
                key,
            },
        });
        if (!row || row.valueJson === null || row.valueJson === undefined) {
            return fallback;
        }
        return deepClone(row.valueJson);
    }
    async writeSetting(tenantId, key, valueJson, isSecret, updatedBy) {
        const db = getDb();
        const payload = deepClone(valueJson);
        if (typeof db.setting.upsert === "function") {
            await db.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key,
                    },
                },
                update: {
                    group: exports.BOOKING_CONFERENCING_SETTING_GROUP,
                    valueJson: payload,
                    valueType: "JSON",
                    isSecret,
                    updatedBy: updatedBy || null,
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.BOOKING_CONFERENCING_SETTING_GROUP,
                    key,
                    valueJson: payload,
                    valueType: "JSON",
                    isSecret,
                    updatedBy: updatedBy || null,
                },
            });
            return;
        }
        const existing = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.BOOKING_CONFERENCING_SETTING_GROUP,
                key,
            },
        });
        if (existing) {
            await db.setting.update({
                where: { id: existing.id },
                data: {
                    valueJson: payload,
                    isSecret,
                    updatedBy: updatedBy || null,
                    updatedAt: new Date(),
                },
            });
        }
        else {
            await db.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.BOOKING_CONFERENCING_SETTING_GROUP,
                    key,
                    valueJson: payload,
                    valueType: "JSON",
                    isSecret,
                    updatedBy: updatedBy || null,
                },
            });
        }
    }
    async getProviderConfigs(tenantId) {
        return this.readSetting(tenantId, exports.CONFERENCING_PROVIDERS_SETTING_KEY, {});
    }
    async saveProviderConfigs(tenantId, configs, updatedBy) {
        await this.writeSetting(tenantId, exports.CONFERENCING_PROVIDERS_SETTING_KEY, configs, true, updatedBy);
    }
    async getBookingTypes(tenantId) {
        const rows = await this.readSetting(tenantId, exports.BOOKING_TYPES_SETTING_KEY, []);
        return Array.isArray(rows) ? rows : [];
    }
    async saveBookingTypes(tenantId, types, updatedBy) {
        await this.writeSetting(tenantId, exports.BOOKING_TYPES_SETTING_KEY, types, false, updatedBy);
    }
    async getAppointments(tenantId) {
        const rows = await this.readSetting(tenantId, exports.BOOKING_APPOINTMENTS_SETTING_KEY, []);
        return Array.isArray(rows) ? rows : [];
    }
    async saveAppointments(tenantId, appointments, updatedBy) {
        await this.writeSetting(tenantId, exports.BOOKING_APPOINTMENTS_SETTING_KEY, appointments, false, updatedBy);
    }
}
// ─── Time, Date & Validation Utilities ────────────────────────────────────────
const WEEKDAY_KEYS = [0, 1, 2, 3, 4, 5, 6];
const DATE_YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_HM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function requireTenantId(tenantId) {
    if (typeof tenantId !== "string" || !tenantId.trim() || tenantId.includes(":") || tenantId.includes("\0")) {
        throw new BookingConferencingError("INVALID_TENANT", "A valid tenantId is required.", 400);
    }
    return tenantId.trim();
}
function isValidVideoProviderId(value) {
    return (typeof value === "string" &&
        exports.VIDEO_CONFERENCING_PROVIDER_IDS.includes(value));
}
function isValidIanaTimezone(timezone) {
    if (typeof timezone !== "string" || !timezone.trim())
        return false;
    try {
        Intl.DateTimeFormat("en-US", { timeZone: timezone.trim() });
        return true;
    }
    catch {
        return false;
    }
}
function parseDateYmd(dateYmd) {
    if (typeof dateYmd !== "string") {
        throw new BookingConferencingError("INVALID_DATE", "date must be formatted as YYYY-MM-DD.", 400);
    }
    const match = DATE_YMD_REGEX.exec(dateYmd.trim());
    if (!match) {
        throw new BookingConferencingError("INVALID_DATE", `Invalid date '${dateYmd}'; expected YYYY-MM-DD.`, 400);
    }
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (Number.isNaN(probe.getTime()) ||
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day) {
        throw new BookingConferencingError("INVALID_DATE", `Date '${dateYmd}' is not a valid calendar date.`, 400);
    }
    return { year, month, day, weekday: probe.getUTCDay() };
}
function parseTimeToMinutes(timeHm, allow2400 = false) {
    if (typeof timeHm !== "string") {
        throw new BookingConferencingError("INVALID_TIME", "Time must be formatted as HH:mm.", 400);
    }
    const trimmed = timeHm.trim();
    if (allow2400 && trimmed === "24:00") {
        return 1440;
    }
    const match = TIME_HM_REGEX.exec(trimmed);
    if (!match) {
        throw new BookingConferencingError("INVALID_TIME", `Invalid time '${timeHm}'; expected 24-hour HH:mm.`, 400);
    }
    return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}
function minutesToTimeHm(totalMinutes) {
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}
function getTimeZoneOffsetMs(utcDate, timeZone) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    }).formatToParts(utcDate);
    const map = {};
    for (const part of parts) {
        if (part.type !== "literal") {
            map[part.type] = Number.parseInt(part.value, 10);
        }
    }
    const hour = map.hour === 24 ? 0 : map.hour;
    const wallAsUtcMs = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
    const truncatedUtcMs = Math.floor(utcDate.getTime() / 1000) * 1000;
    return wallAsUtcMs - truncatedUtcMs;
}
/**
 * Converts a local wall-clock date (`YYYY-MM-DD`) and minute-of-day in an IANA
 * timezone to an exact UTC ISO-8601 timestamp (DST-aware).
 */
function zonedWallClockToUtcIso(year, month, day, minutesFromMidnight, timeZone) {
    const hour = Math.floor(minutesFromMidnight / 60);
    const minute = minutesFromMidnight % 60;
    const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    const offset1 = getTimeZoneOffsetMs(new Date(guessUtcMs), timeZone);
    let candidateMs = guessUtcMs - offset1;
    const offset2 = getTimeZoneOffsetMs(new Date(candidateMs), timeZone);
    if (offset2 !== offset1) {
        candidateMs = guessUtcMs - offset2;
    }
    return new Date(candidateMs).toISOString();
}
function createDefaultWeeklyAvailability() {
    return {
        0: [],
        1: [{ start: "09:00", end: "17:00" }],
        2: [{ start: "09:00", end: "17:00" }],
        3: [{ start: "09:00", end: "17:00" }],
        4: [{ start: "09:00", end: "17:00" }],
        5: [{ start: "09:00", end: "17:00" }],
        6: [],
    };
}
function normalizeWeeklyAvailability(input) {
    if (!input) {
        return createDefaultWeeklyAvailability();
    }
    const normalized = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
    for (const dayKey of WEEKDAY_KEYS) {
        const rawWindows = input[dayKey] ?? input[String(dayKey)];
        if (!rawWindows)
            continue;
        if (!Array.isArray(rawWindows)) {
            throw new BookingConferencingError("INVALID_INPUT", `weeklyAvailability[${dayKey}] must be an array of { start, end } windows.`, 400);
        }
        const parsedWindows = rawWindows.map((win) => {
            if (!win || typeof win !== "object") {
                throw new BookingConferencingError("INVALID_INPUT", `Invalid availability window on weekday ${dayKey}.`, 400);
            }
            const startMin = parseTimeToMinutes(win.start, false);
            const endMin = parseTimeToMinutes(win.end, true);
            if (endMin <= startMin) {
                throw new BookingConferencingError("INVALID_INPUT", `Availability window end (${win.end}) must be after start (${win.start}).`, 400);
            }
            return { startMin, endMin, start: minutesToTimeHm(startMin), end: endMin === 1440 ? "24:00" : minutesToTimeHm(endMin) };
        });
        parsedWindows.sort((a, b) => a.startMin - b.startMin);
        normalized[dayKey] = parsedWindows.map(({ start, end }) => ({ start, end }));
    }
    return normalized;
}
function slugify(raw) {
    return raw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
}
function hashToken(token) {
    return crypto_1.default.createHash("sha256").update(token, "utf8").digest("hex");
}
function safeHashEquals(hexA, hexB) {
    if (hexA.length !== hexB.length)
        return false;
    try {
        return crypto_1.default.timingSafeEqual(Buffer.from(hexA, "hex"), Buffer.from(hexB, "hex"));
    }
    catch {
        return false;
    }
}
function isMaskedPlaceholder(value) {
    return value.startsWith("****") || value.includes("****...");
}
function sanitizeAppointmentView(record) {
    const { cancelTokenHash: _omit, ...view } = record;
    return view;
}
function toPublicBookingTypeView(record) {
    return {
        id: record.id,
        slug: record.slug,
        title: record.title,
        description: record.description,
        hostName: record.hostName,
        timezone: record.timezone,
        durationMinutes: record.durationMinutes,
        bufferBeforeMinutes: record.bufferBeforeMinutes,
        bufferAfterMinutes: record.bufferAfterMinutes,
        maxBookingsPerDay: record.maxBookingsPerDay,
        conferenceProvider: record.conferenceProvider,
        weeklyAvailability: deepClone(record.weeklyAvailability),
        isActive: record.isActive,
    };
}
function deterministicHex(seed) {
    return crypto_1.default.createHash("sha256").update(seed, "utf8").digest("hex");
}
function deterministicDigits(seed, length) {
    const hex = deterministicHex(seed);
    let digits = "";
    for (let i = 0; i < hex.length && digits.length < length; i += 2) {
        const byte = Number.parseInt(hex.slice(i, i + 2), 16);
        digits += String(byte % 10);
    }
    // Avoid leading zero for numeric meeting IDs
    if (digits.startsWith("0")) {
        digits = "8" + digits.slice(1);
    }
    return digits.slice(0, length);
}
function deterministicMeetCode(seed) {
    const alphabet = "abcdefghijkmnpqrstuvwxyz";
    const hex = deterministicHex(seed);
    let chars = "";
    for (let i = 0; i < 10; i++) {
        const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
        chars += alphabet[byte % alphabet.length];
    }
    return `${chars.slice(0, 3)}-${chars.slice(3, 7)}-${chars.slice(7, 10)}`;
}
// ─── Main Service ─────────────────────────────────────────────────────────────
class BookingConferencingService {
    static store = new PrismaBookingConferencingStore();
    static dnsLookupOverride = undefined;
    static tenantLocks = new Map();
    static setStore(customStore) {
        BookingConferencingService.store = customStore;
    }
    static resetStore() {
        BookingConferencingService.store = new PrismaBookingConferencingStore();
    }
    static setDnsLookup(fn) {
        BookingConferencingService.dnsLookupOverride = fn;
    }
    static resetDnsLookup() {
        BookingConferencingService.dnsLookupOverride = undefined;
    }
    /** Serializes mutating tenant writes to guarantee atomic double-booking locks. */
    static async withTenantLock(tenantId, fn) {
        const prev = BookingConferencingService.tenantLocks.get(tenantId) || Promise.resolve();
        let release;
        const current = new Promise((resolve) => {
            release = resolve;
        });
        const chained = prev.then(() => current);
        BookingConferencingService.tenantLocks.set(tenantId, chained);
        await prev;
        try {
            return await fn();
        }
        finally {
            release();
            if (BookingConferencingService.tenantLocks.get(tenantId) === chained) {
                BookingConferencingService.tenantLocks.delete(tenantId);
            }
        }
    }
    static vaultNamespace(providerId) {
        return `conferencing:${providerId}`;
    }
    static getSsrfOptions() {
        return BookingConferencingService.dnsLookupOverride
            ? { dnsLookup: BookingConferencingService.dnsLookupOverride }
            : {};
    }
    static decryptStoredSecrets(tenantId, providerId, stored) {
        if (!stored?.encryptedSecrets) {
            return {};
        }
        return credential_vault_service_1.CredentialVaultService.decryptJson(tenantId, BookingConferencingService.vaultNamespace(providerId), stored.encryptedSecrets);
    }
    static buildMaskedProviderView(tenantId, def, stored) {
        const publicConfig = {};
        for (const field of def.fields) {
            if (!field.secret) {
                const val = stored?.config?.[field.key] ?? field.defaultValue;
                if (typeof val === "string" && val.length > 0) {
                    publicConfig[field.key] = val;
                }
            }
        }
        const maskedSecrets = {};
        const hasSecrets = {};
        let decrypted = {};
        if (stored?.encryptedSecrets) {
            decrypted = BookingConferencingService.decryptStoredSecrets(tenantId, def.id, stored);
        }
        for (const field of def.fields) {
            if (field.secret) {
                const rawVal = decrypted[field.key];
                const present = typeof rawVal === "string" && rawVal.trim().length > 0;
                hasSecrets[field.key] = present;
                if (present) {
                    maskedSecrets[field.key] = credential_vault_service_1.CredentialVaultService.maskSecret(rawVal);
                }
            }
        }
        const allRequiredPresent = def.fields
            .filter((f) => f.required)
            .every((f) => (f.secret ? Boolean(hasSecrets[f.key]) : Boolean(publicConfig[f.key])));
        return {
            id: def.id,
            name: def.name,
            description: def.description,
            authType: def.authType,
            supportsPasscode: def.supportsPasscode,
            supportsCustomServerUrl: def.supportsCustomServerUrl,
            fields: def.fields,
            configured: Boolean(stored) && allRequiredPresent,
            enabled: Boolean(stored?.enabled) && allRequiredPresent,
            config: publicConfig,
            maskedSecrets,
            hasSecrets,
            updatedAt: stored?.updatedAt || null,
            updatedBy: stored?.updatedBy || null,
        };
    }
    // ─── 1. Video Conferencing Hub Methods ──────────────────────────────────────
    static async listProviders(tenantId) {
        const cleanTenantId = requireTenantId(tenantId);
        const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
        return exports.VIDEO_CONFERENCING_PROVIDERS.map((def) => BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, storedMap[def.id]));
    }
    static async saveProviderConfig(tenantId, providerIdRaw, input, actor) {
        const cleanTenantId = requireTenantId(tenantId);
        if (!isValidVideoProviderId(providerIdRaw)) {
            throw new BookingConferencingError("INVALID_PROVIDER", `Unsupported video conferencing provider '${providerIdRaw}'. Supported: ${exports.VIDEO_CONFERENCING_PROVIDER_IDS.join(", ")}.`, 400);
        }
        if (!input || typeof input !== "object") {
            throw new BookingConferencingError("INVALID_INPUT", "Provider configuration payload is required.", 400);
        }
        const def = exports.VIDEO_CONFERENCING_PROVIDER_MAP[providerIdRaw];
        // Collect candidate field values from nested `config`/`secrets` OR flat input properties
        const rawValues = {};
        const collectSource = (obj) => {
            if (!obj || typeof obj !== "object")
                return;
            for (const field of def.fields) {
                const val = obj[field.key];
                if (typeof val === "string") {
                    rawValues[field.key] = val.trim();
                }
            }
        };
        collectSource(input);
        collectSource(input.config);
        collectSource(input.secrets);
        // SSRF-validate every custom URL field (`serverUrl`, `webhookUrl`, etc.) BEFORE persisting
        for (const field of def.fields) {
            if (field.isCustomUrl) {
                const rawUrl = rawValues[field.key];
                if (rawUrl && rawUrl.length > 0) {
                    const validated = await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(rawUrl, BookingConferencingService.getSsrfOptions());
                    rawValues[field.key] = validated.url.replace(/\/+$/, "");
                }
            }
        }
        return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
            const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
            const existing = storedMap[def.id];
            const existingSecrets = BookingConferencingService.decryptStoredSecrets(cleanTenantId, def.id, existing);
            const clearSet = new Set(Array.isArray(input.clearSecrets) ? input.clearSecrets : []);
            const nextConfig = { ...(existing?.config || {}) };
            const nextSecrets = { ...existingSecrets };
            for (const field of def.fields) {
                const incoming = rawValues[field.key];
                if (field.secret) {
                    if (clearSet.has(field.key)) {
                        delete nextSecrets[field.key];
                    }
                    else if (incoming !== undefined && incoming.length > 0 && !isMaskedPlaceholder(incoming)) {
                        nextSecrets[field.key] = incoming;
                    }
                    // Strictly ensure secret field never resides in unencrypted public config
                    delete nextConfig[field.key];
                    continue;
                }
                if (incoming !== undefined) {
                    if (incoming.length === 0) {
                        if (field.defaultValue) {
                            nextConfig[field.key] = field.defaultValue;
                        }
                        else {
                            delete nextConfig[field.key];
                        }
                    }
                    else {
                        if (field.type === "select" && field.options && !field.options.includes(incoming)) {
                            throw new BookingConferencingError("INVALID_INPUT", `Invalid value '${incoming}' for ${field.key}. Allowed: ${field.options.join(", ")}.`, 400);
                        }
                        if (field.type === "email" && !EMAIL_REGEX.test(incoming)) {
                            throw new BookingConferencingError("INVALID_INPUT", `Invalid email address for ${field.key}.`, 400);
                        }
                        if (field.key === "subdomain" && !SUBDOMAIN_REGEX.test(incoming.toLowerCase())) {
                            throw new BookingConferencingError("INVALID_INPUT", "Whereby subdomain must contain only lowercase letters, numbers, and hyphens.", 400);
                        }
                        nextConfig[field.key] = field.key === "subdomain" ? incoming.toLowerCase() : incoming;
                    }
                }
                else if (!nextConfig[field.key] && field.defaultValue) {
                    nextConfig[field.key] = field.defaultValue;
                }
            }
            const enabled = typeof input.enabled === "boolean" ? input.enabled : existing?.enabled ?? true;
            if (enabled) {
                const missing = def.fields
                    .filter((f) => f.required)
                    .filter((f) => !(f.secret ? nextSecrets[f.key] : nextConfig[f.key]))
                    .map((f) => f.key);
                if (missing.length > 0) {
                    throw new BookingConferencingError("INVALID_INPUT", `Missing required fields for ${def.name}: ${missing.join(", ")}.`, 400, { missingFields: missing });
                }
            }
            const secretKeys = Object.keys(nextSecrets).filter((k) => nextSecrets[k].length > 0);
            const encryptedSecrets = secretKeys.length > 0
                ? credential_vault_service_1.CredentialVaultService.encryptJson(cleanTenantId, BookingConferencingService.vaultNamespace(def.id), nextSecrets)
                : null;
            const updatedRecord = {
                providerId: def.id,
                enabled,
                config: nextConfig,
                encryptedSecrets,
                secretKeys,
                updatedAt: new Date().toISOString(),
                updatedBy: actor || null,
            };
            storedMap[def.id] = updatedRecord;
            await BookingConferencingService.store.saveProviderConfigs(cleanTenantId, storedMap, actor || null);
            return BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, updatedRecord);
        });
    }
    static async provisionMeetingRoom(tenantId, input) {
        const cleanTenantId = requireTenantId(tenantId);
        if (!isValidVideoProviderId(input?.providerId)) {
            throw new BookingConferencingError("INVALID_PROVIDER", `Unsupported video conferencing provider '${String(input?.providerId)}'.`, 400);
        }
        const title = typeof input.title === "string" ? input.title.trim() : "";
        if (!title) {
            throw new BookingConferencingError("INVALID_INPUT", "Meeting title is required.", 400);
        }
        const startDate = new Date(input.startIso);
        if (!input.startIso || Number.isNaN(startDate.getTime())) {
            throw new BookingConferencingError("INVALID_DATE", "Valid ISO-8601 startIso is required.", 400);
        }
        const durationMinutes = Number(input.durationMinutes);
        if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
            throw new BookingConferencingError("INVALID_INPUT", "durationMinutes must be a number between 5 and 1440.", 400);
        }
        const endDate = new Date(startDate.getTime() + durationMinutes * 60_000);
        const startIso = startDate.toISOString();
        const endIso = endDate.toISOString();
        const def = exports.VIDEO_CONFERENCING_PROVIDER_MAP[input.providerId];
        const storedMap = await BookingConferencingService.store.getProviderConfigs(cleanTenantId);
        const stored = storedMap[def.id];
        const providerView = BookingConferencingService.buildMaskedProviderView(cleanTenantId, def, stored);
        const seed = [
            cleanTenantId,
            def.id,
            title,
            startIso,
            String(durationMinutes),
            input.referenceId || "",
        ].join("|");
        const hash = deterministicHex(seed);
        const passcodeProtected = input.passcodeProtected ?? def.supportsPasscode;
        const passcode = def.supportsPasscode && passcodeProtected ? hash.slice(0, 6).toUpperCase() : null;
        let joinUrl;
        let hostUrl;
        let roomCode;
        switch (def.id) {
            case "zoom": {
                const meetingNum = deterministicDigits(seed, 11);
                roomCode = `${meetingNum.slice(0, 3)}-${meetingNum.slice(3, 7)}-${meetingNum.slice(7)}`;
                const pwdQuery = passcode ? `?pwd=${passcode}` : "";
                joinUrl = `https://zoom.us/j/${meetingNum}${pwdQuery}`;
                hostUrl = `https://zoom.us/s/${meetingNum}?role=host${passcode ? `&pwd=${passcode}` : ""}`;
                break;
            }
            case "google_meet": {
                roomCode = deterministicMeetCode(seed);
                joinUrl = `https://meet.google.com/${roomCode}`;
                hostUrl = `https://meet.google.com/${roomCode}?authuser=0`;
                break;
            }
            case "jitsi": {
                const serverUrl = (stored?.config?.serverUrl || DEFAULT_JITSI_SERVER_URL).replace(/\/+$/, "");
                roomCode = `mhr-${hash.slice(0, 12)}`;
                joinUrl = `${serverUrl}/${roomCode}`;
                hostUrl = `${serverUrl}/${roomCode}#config.startWithAudioMuted=false`;
                break;
            }
            case "zoho_meeting": {
                const rawDc = stored?.config?.dataCenter || "com";
                const dc = ZOHO_DATA_CENTERS.includes(rawDc) ? rawDc : "com";
                const meetingKey = deterministicDigits(seed, 10);
                roomCode = meetingKey;
                joinUrl = `https://meeting.zoho.${dc}/meeting/join?key=${meetingKey}`;
                hostUrl = `https://meeting.zoho.${dc}/meeting/start?key=${meetingKey}`;
                break;
            }
            case "livestorm": {
                roomCode = `ls-${hash.slice(0, 12)}`;
                joinUrl = `https://app.livestorm.co/p/${roomCode}`;
                hostUrl = `https://app.livestorm.co/p/${roomCode}/live`;
                break;
            }
            case "whereby": {
                const rawSub = stored?.config?.subdomain;
                const sub = rawSub && SUBDOMAIN_REGEX.test(rawSub) ? rawSub : "rooms";
                roomCode = `wb-${hash.slice(0, 12)}`;
                joinUrl = `https://${sub}.whereby.com/${roomCode}`;
                hostUrl = `https://${sub}.whereby.com/${roomCode}?roomKey=host-${hash.slice(12, 20)}`;
                break;
            }
        }
        const descriptionLines = [
            `Video Provider: ${def.name}`,
            `Join URL: ${joinUrl}`,
            `Room Code: ${roomCode}`,
            ...(passcode ? [`Passcode: ${passcode}`] : []),
        ];
        const ics = calendar_export_service_1.CalendarExportService.generateIcs([
            {
                id: input.referenceId || `room-${def.id}-${hash.slice(0, 12)}`,
                title,
                description: descriptionLines.join("\n"),
                startDate: startIso,
                endDate: endIso,
                location: joinUrl,
                meetingLink: joinUrl,
                status: "confirmed",
                organizerEmail: input.hostEmail || stored?.config?.defaultOwnerEmail || undefined,
                organizerName: input.hostName || undefined,
            },
        ], { calendarName: `${def.name} - ${title}`, tenantId: cleanTenantId });
        return {
            providerId: def.id,
            providerName: def.name,
            providerConfigured: providerView.configured,
            title,
            startIso,
            endIso,
            durationMinutes,
            joinUrl,
            hostUrl,
            roomCode,
            passcode,
            ics,
        };
    }
    // ─── 2. Appointment / Booking Slot Engine Methods ───────────────────────────
    static async listBookingTypes(tenantId, options) {
        const cleanTenantId = requireTenantId(tenantId);
        const all = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
        const filtered = options?.activeOnly ? all.filter((bt) => bt.isActive) : all;
        return filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    static async getPublicBookingType(tenantId, slug) {
        const cleanTenantId = requireTenantId(tenantId);
        const cleanSlug = typeof slug === "string" ? slug.trim().toLowerCase() : "";
        if (!cleanSlug) {
            throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", "Booking page not found.", 404);
        }
        const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
        const found = types.find((bt) => bt.slug === cleanSlug && bt.isActive);
        if (!found) {
            throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", `Active booking page '${cleanSlug}' was not found.`, 404);
        }
        return toPublicBookingTypeView(found);
    }
    static async saveBookingType(tenantId, input, actor) {
        const cleanTenantId = requireTenantId(tenantId);
        if (!input || typeof input !== "object") {
            throw new BookingConferencingError("INVALID_INPUT", "Booking type payload is required.", 400);
        }
        return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
            const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
            const existingIdx = input.id ? types.findIndex((t) => t.id === input.id) : -1;
            const existing = existingIdx !== -1 ? types[existingIdx] : null;
            if (input.id && !existing) {
                throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", `Booking type '${input.id}' not found.`, 404);
            }
            const title = typeof input.title === "string" && input.title.trim()
                ? input.title.trim()
                : existing?.title || "";
            if (!title) {
                throw new BookingConferencingError("INVALID_INPUT", "Booking type title is required.", 400);
            }
            const hostName = typeof input.hostName === "string" && input.hostName.trim()
                ? input.hostName.trim()
                : existing?.hostName || "";
            if (!hostName) {
                throw new BookingConferencingError("INVALID_INPUT", "hostName is required.", 400);
            }
            const rawHostEmail = input.hostEmail !== undefined ? String(input.hostEmail || "").trim() : existing?.hostEmail || "";
            if (rawHostEmail && !EMAIL_REGEX.test(rawHostEmail)) {
                throw new BookingConferencingError("INVALID_INPUT", "hostEmail must be a valid email address.", 400);
            }
            const rawSlug = input.slug !== undefined && String(input.slug).trim().length > 0
                ? slugify(String(input.slug))
                : existing?.slug || slugify(title);
            if (!rawSlug || !SLUG_REGEX.test(rawSlug)) {
                throw new BookingConferencingError("INVALID_INPUT", "A valid URL-safe slug (lowercase alphanumeric and hyphens) is required.", 400);
            }
            const duplicate = types.find((t) => t.slug === rawSlug && t.id !== existing?.id);
            if (duplicate) {
                throw new BookingConferencingError("DUPLICATE_SLUG", `A booking type with slug '${rawSlug}' already exists in this tenant.`, 409);
            }
            const timezone = typeof input.timezone === "string" && input.timezone.trim()
                ? input.timezone.trim()
                : existing?.timezone || "UTC";
            if (!isValidIanaTimezone(timezone)) {
                throw new BookingConferencingError("INVALID_TIMEZONE", `Invalid IANA timezone '${timezone}'.`, 400);
            }
            const durationMinutes = input.durationMinutes !== undefined ? Number(input.durationMinutes) : existing?.durationMinutes ?? 30;
            if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 480) {
                throw new BookingConferencingError("INVALID_INPUT", "durationMinutes must be an integer between 5 and 480.", 400);
            }
            const bufferBeforeMinutes = input.bufferBeforeMinutes !== undefined
                ? Number(input.bufferBeforeMinutes)
                : existing?.bufferBeforeMinutes ?? 0;
            if (!Number.isInteger(bufferBeforeMinutes) || bufferBeforeMinutes < 0 || bufferBeforeMinutes > 240) {
                throw new BookingConferencingError("INVALID_INPUT", "bufferBeforeMinutes must be an integer between 0 and 240.", 400);
            }
            const bufferAfterMinutes = input.bufferAfterMinutes !== undefined
                ? Number(input.bufferAfterMinutes)
                : existing?.bufferAfterMinutes ?? 0;
            if (!Number.isInteger(bufferAfterMinutes) || bufferAfterMinutes < 0 || bufferAfterMinutes > 240) {
                throw new BookingConferencingError("INVALID_INPUT", "bufferAfterMinutes must be an integer between 0 and 240.", 400);
            }
            const maxBookingsPerDay = input.maxBookingsPerDay !== undefined
                ? Number(input.maxBookingsPerDay)
                : existing?.maxBookingsPerDay ?? 0;
            if (!Number.isInteger(maxBookingsPerDay) || maxBookingsPerDay < 0 || maxBookingsPerDay > 500) {
                throw new BookingConferencingError("INVALID_INPUT", "maxBookingsPerDay must be an integer between 0 and 500 (0 = unlimited).", 400);
            }
            let conferenceProvider = existing?.conferenceProvider ?? null;
            if (input.conferenceProvider !== undefined) {
                if (input.conferenceProvider === null || input.conferenceProvider === "") {
                    conferenceProvider = null;
                }
                else if (isValidVideoProviderId(input.conferenceProvider)) {
                    conferenceProvider = input.conferenceProvider;
                }
                else {
                    throw new BookingConferencingError("INVALID_PROVIDER", `Unsupported conferenceProvider '${String(input.conferenceProvider)}'.`, 400);
                }
            }
            const weeklyAvailability = input.weeklyAvailability !== undefined
                ? normalizeWeeklyAvailability(input.weeklyAvailability)
                : existing?.weeklyAvailability || createDefaultWeeklyAvailability();
            const nowIso = new Date().toISOString();
            const record = {
                id: existing?.id || `bt_${crypto_1.default.randomUUID()}`,
                tenantId: cleanTenantId,
                slug: rawSlug,
                title,
                description: input.description !== undefined ? String(input.description || "").trim() : existing?.description || "",
                hostName,
                hostEmail: rawHostEmail,
                timezone,
                durationMinutes,
                bufferBeforeMinutes,
                bufferAfterMinutes,
                maxBookingsPerDay,
                conferenceProvider,
                weeklyAvailability,
                isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing?.isActive ?? true,
                createdBy: existing?.createdBy ?? actor ?? null,
                createdAt: existing?.createdAt || nowIso,
                updatedAt: nowIso,
            };
            if (existingIdx !== -1) {
                types[existingIdx] = record;
            }
            else {
                types.push(record);
            }
            await BookingConferencingService.store.saveBookingTypes(cleanTenantId, types, actor || null);
            return deepClone(record);
        });
    }
    static async deleteBookingType(tenantId, idOrSlug, actor) {
        const cleanTenantId = requireTenantId(tenantId);
        const lookup = typeof idOrSlug === "string" ? idOrSlug.trim() : "";
        if (!lookup) {
            throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", "Booking type not found.", 404);
        }
        return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
            const types = await BookingConferencingService.store.getBookingTypes(cleanTenantId);
            const idx = types.findIndex((t) => t.id === lookup || t.slug === lookup.toLowerCase());
            if (idx === -1) {
                throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", `Booking type '${lookup}' not found.`, 404);
            }
            const [removed] = types.splice(idx, 1);
            await BookingConferencingService.store.saveBookingTypes(cleanTenantId, types, actor || null);
            return { deleted: true, id: removed.id, slug: removed.slug };
        });
    }
    static resolveBookingType(types, idOrSlug, publicOnly = false) {
        const cleanLookup = typeof idOrSlug === "string" ? idOrSlug.trim() : "";
        const lowerLookup = cleanLookup.toLowerCase();
        const found = types.find((bt) => (bt.id === cleanLookup || bt.slug === lowerLookup) && (!publicOnly || bt.isActive));
        if (!found) {
            throw new BookingConferencingError("BOOKING_TYPE_NOT_FOUND", `Booking type '${idOrSlug}' not found.`, 404);
        }
        return found;
    }
    static computeSlotsFromState(bookingType, appointments, dateYmd) {
        const { year, month, day, weekday } = parseDateYmd(dateYmd);
        const windows = bookingType.weeklyAvailability[weekday] || [];
        const confirmedOnDay = appointments.filter((appt) => appt.bookingTypeId === bookingType.id &&
            appt.dateYmd === dateYmd &&
            appt.status === "confirmed");
        const maxPerDay = bookingType.maxBookingsPerDay;
        const confirmedCount = confirmedOnDay.length;
        const dailyLimitReached = maxPerDay > 0 && confirmedCount >= maxPerDay;
        const remainingCapacity = maxPerDay > 0 ? Math.max(0, maxPerDay - confirmedCount) : null;
        if (dailyLimitReached || windows.length === 0) {
            return {
                bookingTypeId: bookingType.id,
                slug: bookingType.slug,
                dateYmd,
                weekday,
                timezone: bookingType.timezone,
                durationMinutes: bookingType.durationMinutes,
                bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
                bufferAfterMinutes: bookingType.bufferAfterMinutes,
                maxBookingsPerDay: maxPerDay,
                confirmedCount,
                dailyLimitReached,
                remainingCapacity,
                slots: [],
            };
        }
        // Build expanded blocked intervals from existing confirmed bookings:
        // [existingStart - bufferBeforeMinutes, existingEnd + bufferAfterMinutes]
        const blockedIntervals = confirmedOnDay.map((appt) => {
            const bStart = parseTimeToMinutes(appt.startTime, false);
            const bEnd = parseTimeToMinutes(appt.endTime, true);
            const effectiveBefore = Math.max(bookingType.bufferBeforeMinutes, appt.bufferBeforeMinutes || 0);
            const effectiveAfter = Math.max(bookingType.bufferAfterMinutes, appt.bufferAfterMinutes || 0);
            return {
                start: bStart - effectiveBefore,
                end: bEnd + effectiveAfter,
            };
        });
        const slots = [];
        const seenStartMins = new Set();
        for (const win of windows) {
            const winStart = parseTimeToMinutes(win.start, false);
            const winEnd = parseTimeToMinutes(win.end, true);
            for (let cursor = winStart; cursor + bookingType.durationMinutes <= winEnd; cursor += bookingType.durationMinutes) {
                if (seenStartMins.has(cursor))
                    continue;
                seenStartMins.add(cursor);
                const slotStart = cursor;
                const slotEnd = cursor + bookingType.durationMinutes;
                const overlaps = blockedIntervals.some((blocked) => slotStart < blocked.end && slotEnd > blocked.start);
                if (overlaps)
                    continue;
                const startIso = zonedWallClockToUtcIso(year, month, day, slotStart, bookingType.timezone);
                const endIso = new Date(new Date(startIso).getTime() + bookingType.durationMinutes * 60_000).toISOString();
                slots.push({
                    startTime: minutesToTimeHm(slotStart),
                    endTime: slotEnd === 1440 ? "24:00" : minutesToTimeHm(slotEnd),
                    startIso,
                    endIso,
                });
            }
        }
        return {
            bookingTypeId: bookingType.id,
            slug: bookingType.slug,
            dateYmd,
            weekday,
            timezone: bookingType.timezone,
            durationMinutes: bookingType.durationMinutes,
            bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
            bufferAfterMinutes: bookingType.bufferAfterMinutes,
            maxBookingsPerDay: maxPerDay,
            confirmedCount,
            dailyLimitReached,
            remainingCapacity,
            slots,
        };
    }
    static async computeAvailableSlots(tenantId, bookingTypeIdOrSlug, dateYmd, options) {
        const cleanTenantId = requireTenantId(tenantId);
        const [types, appointments] = await Promise.all([
            BookingConferencingService.store.getBookingTypes(cleanTenantId),
            BookingConferencingService.store.getAppointments(cleanTenantId),
        ]);
        const bookingType = BookingConferencingService.resolveBookingType(types, bookingTypeIdOrSlug, Boolean(options?.publicOnly));
        return BookingConferencingService.computeSlotsFromState(bookingType, appointments, dateYmd);
    }
    static async bookAppointment(tenantId, bookingTypeIdOrSlug, input, options) {
        const cleanTenantId = requireTenantId(tenantId);
        if (!input || typeof input !== "object") {
            throw new BookingConferencingError("INVALID_INPUT", "Booking details are required.", 400);
        }
        const inviteeName = typeof input.inviteeName === "string" ? input.inviteeName.trim() : "";
        const inviteeEmail = typeof input.inviteeEmail === "string" ? input.inviteeEmail.trim().toLowerCase() : "";
        if (!inviteeName) {
            throw new BookingConferencingError("INVALID_INPUT", "inviteeName is required.", 400);
        }
        if (!inviteeEmail || !EMAIL_REGEX.test(inviteeEmail)) {
            throw new BookingConferencingError("INVALID_INPUT", "A valid inviteeEmail is required.", 400);
        }
        const { year, month, day, weekday } = parseDateYmd(input.dateYmd);
        const normalizedDateYmd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const reqStartMin = parseTimeToMinutes(input.startTime, false);
        const normalizedStartTime = minutesToTimeHm(reqStartMin);
        return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
            const [types, appointments] = await Promise.all([
                BookingConferencingService.store.getBookingTypes(cleanTenantId),
                BookingConferencingService.store.getAppointments(cleanTenantId),
            ]);
            const bookingType = BookingConferencingService.resolveBookingType(types, bookingTypeIdOrSlug, Boolean(options?.publicOnly));
            const reqEndMin = reqStartMin + bookingType.durationMinutes;
            const windows = bookingType.weeklyAvailability[weekday] || [];
            const fitsAvailabilityWindow = windows.some((win) => {
                const wStart = parseTimeToMinutes(win.start, false);
                const wEnd = parseTimeToMinutes(win.end, true);
                return reqStartMin >= wStart && reqEndMin <= wEnd;
            });
            if (!fitsAvailabilityWindow) {
                throw new BookingConferencingError("SLOT_OUTSIDE_AVAILABILITY", `Slot ${normalizedStartTime} on ${normalizedDateYmd} is outside host availability windows.`, 400);
            }
            const confirmedOnDay = appointments.filter((appt) => appt.bookingTypeId === bookingType.id &&
                appt.dateYmd === normalizedDateYmd &&
                appt.status === "confirmed");
            if (bookingType.maxBookingsPerDay > 0 && confirmedOnDay.length >= bookingType.maxBookingsPerDay) {
                throw new BookingConferencingError("SLOT_ALREADY_BOOKED", `Daily booking limit (${bookingType.maxBookingsPerDay}) reached for ${normalizedDateYmd}.`, 409);
            }
            const overlappingExisting = confirmedOnDay.find((appt) => {
                const bStart = parseTimeToMinutes(appt.startTime, false);
                const bEnd = parseTimeToMinutes(appt.endTime, true);
                const effectiveBefore = Math.max(bookingType.bufferBeforeMinutes, appt.bufferBeforeMinutes || 0);
                const effectiveAfter = Math.max(bookingType.bufferAfterMinutes, appt.bufferAfterMinutes || 0);
                const blockedStart = bStart - effectiveBefore;
                const blockedEnd = bEnd + effectiveAfter;
                return reqStartMin < blockedEnd && reqEndMin > blockedStart;
            });
            if (overlappingExisting) {
                throw new BookingConferencingError("SLOT_ALREADY_BOOKED", `Slot ${normalizedStartTime} on ${normalizedDateYmd} conflicts with an existing booking or buffer window.`, 409, {
                    dateYmd: normalizedDateYmd,
                    startTime: normalizedStartTime,
                });
            }
            const startIso = zonedWallClockToUtcIso(year, month, day, reqStartMin, bookingType.timezone);
            const endIso = new Date(new Date(startIso).getTime() + bookingType.durationMinutes * 60_000).toISOString();
            const endTime = reqEndMin === 1440 ? "24:00" : minutesToTimeHm(reqEndMin);
            const bookingId = `bk_${crypto_1.default.randomUUID()}`;
            const cancelToken = crypto_1.default.randomBytes(24).toString("hex");
            const cancelTokenHash = hashToken(cancelToken);
            let provisionedRoom = null;
            if (bookingType.conferenceProvider) {
                provisionedRoom = await BookingConferencingService.provisionMeetingRoom(cleanTenantId, {
                    providerId: bookingType.conferenceProvider,
                    title: `${bookingType.title} — ${inviteeName}`,
                    startIso,
                    durationMinutes: bookingType.durationMinutes,
                    hostEmail: bookingType.hostEmail || undefined,
                    hostName: bookingType.hostName,
                    referenceId: bookingId,
                });
            }
            const notes = typeof input.notes === "string" ? input.notes.trim() : "";
            const nowIso = new Date().toISOString();
            const storedRecord = {
                id: bookingId,
                tenantId: cleanTenantId,
                bookingTypeId: bookingType.id,
                bookingTypeSlug: bookingType.slug,
                bookingTypeTitle: bookingType.title,
                dateYmd: normalizedDateYmd,
                startTime: normalizedStartTime,
                endTime,
                startIso,
                endIso,
                timezone: bookingType.timezone,
                durationMinutes: bookingType.durationMinutes,
                bufferBeforeMinutes: bookingType.bufferBeforeMinutes,
                bufferAfterMinutes: bookingType.bufferAfterMinutes,
                inviteeName,
                inviteeEmail,
                notes,
                status: "confirmed",
                conferenceProvider: bookingType.conferenceProvider,
                joinUrl: provisionedRoom?.joinUrl || null,
                roomCode: provisionedRoom?.roomCode || null,
                passcode: provisionedRoom?.passcode || null,
                cancelTokenHash,
                cancelledAt: null,
                cancellationReason: null,
                createdAt: nowIso,
                updatedAt: nowIso,
            };
            appointments.push(storedRecord);
            await BookingConferencingService.store.saveAppointments(cleanTenantId, appointments, null);
            const icsDescriptionLines = [
                `Appointment: ${bookingType.title}`,
                `Host: ${bookingType.hostName}`,
                `Invitee: ${inviteeName} (${inviteeEmail})`,
                ...(provisionedRoom
                    ? [
                        `Video Provider: ${provisionedRoom.providerName}`,
                        `Join URL: ${provisionedRoom.joinUrl}`,
                        `Room Code: ${provisionedRoom.roomCode}`,
                        ...(provisionedRoom.passcode ? [`Passcode: ${provisionedRoom.passcode}`] : []),
                    ]
                    : []),
                ...(notes ? [`Notes: ${notes}`] : []),
            ];
            const ics = calendar_export_service_1.CalendarExportService.generateIcs([
                {
                    id: bookingId,
                    title: `${bookingType.title} (${bookingType.hostName} / ${inviteeName})`,
                    description: icsDescriptionLines.join("\n"),
                    startDate: startIso,
                    endDate: endIso,
                    location: provisionedRoom?.joinUrl || bookingType.hostName,
                    meetingLink: provisionedRoom?.joinUrl || null,
                    status: "confirmed",
                    organizerName: bookingType.hostName,
                    organizerEmail: bookingType.hostEmail || undefined,
                },
            ], { calendarName: bookingType.title, tenantId: cleanTenantId });
            return {
                booking: sanitizeAppointmentView(storedRecord),
                joinUrl: provisionedRoom?.joinUrl || null,
                roomCode: provisionedRoom?.roomCode || null,
                passcode: provisionedRoom?.passcode || null,
                cancelToken,
                ics,
            };
        });
    }
    static async cancelAppointment(tenantId, bookingIdOrToken, reason, options) {
        const cleanTenantId = requireTenantId(tenantId);
        const lookup = typeof bookingIdOrToken === "string" ? bookingIdOrToken.trim() : "";
        if (!lookup) {
            throw new BookingConferencingError("BOOKING_NOT_FOUND", "Booking not found.", 404);
        }
        const tokenDigest = hashToken(lookup);
        return BookingConferencingService.withTenantLock(cleanTenantId, async () => {
            const appointments = await BookingConferencingService.store.getAppointments(cleanTenantId);
            const idx = appointments.findIndex((appt) => {
                const matchesToken = safeHashEquals(appt.cancelTokenHash, tokenDigest);
                if (options?.tokenOnly) {
                    return matchesToken;
                }
                return appt.id === lookup || matchesToken;
            });
            if (idx === -1) {
                throw new BookingConferencingError("BOOKING_NOT_FOUND", "Booking appointment not found or cancellation token is invalid.", 404);
            }
            const existing = appointments[idx];
            if (existing.status === "cancelled") {
                return {
                    booking: sanitizeAppointmentView(existing),
                    alreadyCancelled: true,
                    slotReleased: true,
                };
            }
            const nowIso = new Date().toISOString();
            const updated = {
                ...existing,
                status: "cancelled",
                cancelledAt: nowIso,
                cancellationReason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
                updatedAt: nowIso,
            };
            appointments[idx] = updated;
            await BookingConferencingService.store.saveAppointments(cleanTenantId, appointments, options?.actor || null);
            return {
                booking: sanitizeAppointmentView(updated),
                alreadyCancelled: false,
                slotReleased: true,
            };
        });
    }
    static async listBookings(tenantId, filters) {
        const cleanTenantId = requireTenantId(tenantId);
        const appointments = await BookingConferencingService.store.getAppointments(cleanTenantId);
        return appointments
            .filter((appt) => {
            if (filters?.status && filters.status !== "all" && appt.status !== filters.status) {
                return false;
            }
            if (filters?.dateYmd && appt.dateYmd !== filters.dateYmd) {
                return false;
            }
            if (filters?.bookingTypeId && appt.bookingTypeId !== filters.bookingTypeId) {
                return false;
            }
            if (filters?.bookingTypeSlug &&
                appt.bookingTypeSlug !== filters.bookingTypeSlug.trim().toLowerCase()) {
                return false;
            }
            return true;
        })
            .sort((a, b) => a.startIso.localeCompare(b.startIso))
            .map(sanitizeAppointmentView);
    }
}
exports.BookingConferencingService = BookingConferencingService;
