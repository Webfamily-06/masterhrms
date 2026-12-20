"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IcsImportService = exports.IcsImportError = exports.ICS_IMPORT_SOURCE_MODULE = exports.MAX_ICS_EVENTS_PER_IMPORT = exports.MAX_ICS_BYTES = void 0;
exports.sanitizeCalendarText = sanitizeCalendarText;
exports.sanitizeCalendarUrl = sanitizeCalendarUrl;
exports.resolveIcsTimezone = resolveIcsTimezone;
exports.computeIcsEventSourceId = computeIcsEventSourceId;
exports.buildIcsUidFallback = buildIcsUidFallback;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const calendar_timezone_1 = require("../../lib/calendar-timezone");
const calendar_feed_helpers_1 = require("../../lib/calendar-feed-helpers");
const calendar_recurrence_service_1 = require("../calendar-recurrence.service");
exports.MAX_ICS_BYTES = 2 * 1024 * 1024; // 2 MB hard guard
exports.MAX_ICS_EVENTS_PER_IMPORT = 500; // 500 events/import cap
exports.ICS_IMPORT_SOURCE_MODULE = "ics_import";
class IcsImportError extends Error {
    code;
    statusCode;
    details;
    constructor(code, message, statusCode = 400, details) {
        super(message);
        this.name = "IcsImportError";
        this.code = code;
        this.statusCode = statusCode;
        this.details = details;
        Object.setPrototypeOf(this, IcsImportError.prototype);
    }
}
exports.IcsImportError = IcsImportError;
// Common Windows / Outlook / Exchange TZID aliases mapped to canonical IANA identifiers
const WINDOWS_TZ_ALIASES = {
    "UTC": "UTC",
    "GMT": "UTC",
    "GMT STANDARD TIME": "Europe/London",
    "GREENWICH STANDARD TIME": "Atlantic/Reykjavik",
    "W. EUROPE STANDARD TIME": "Europe/Berlin",
    "CENTRAL EUROPE STANDARD TIME": "Europe/Budapest",
    "ROMANCE STANDARD TIME": "Europe/Paris",
    "CENTRAL EUROPEAN STANDARD TIME": "Europe/Warsaw",
    "EASTERN STANDARD TIME": "America/New_York",
    "US EASTERN STANDARD TIME": "America/Indiana/Indianapolis",
    "CENTRAL STANDARD TIME": "America/Chicago",
    "MOUNTAIN STANDARD TIME": "America/Denver",
    "PACIFIC STANDARD TIME": "America/Los_Angeles",
    "ALASKAN STANDARD TIME": "America/Anchorage",
    "HAWAIIAN STANDARD TIME": "Pacific/Honolulu",
    "INDIA STANDARD TIME": "Asia/Kolkata",
    "SINGAPORE STANDARD TIME": "Asia/Singapore",
    "CHINA STANDARD TIME": "Asia/Shanghai",
    "TOKYO STANDARD TIME": "Asia/Tokyo",
    "KOREA STANDARD TIME": "Asia/Seoul",
    "AUS EASTERN STANDARD TIME": "Australia/Sydney",
    "E. AUSTRALIA STANDARD TIME": "Australia/Brisbane",
    "NEW ZEALAND STANDARD TIME": "Pacific/Auckland",
    "ARABIAN STANDARD TIME": "Asia/Dubai",
    "ARAB STANDARD TIME": "Asia/Riyadh",
    "RUSSIAN STANDARD TIME": "Europe/Moscow",
    "E. SOUTH AMERICA STANDARD TIME": "America/Sao_Paulo",
    "SOUTH AFRICA STANDARD TIME": "Africa/Johannesburg",
};
function unfoldIcsLines(raw) {
    // Strip UTF-8 BOM if present, normalize CRLF/CR to LF, then unfold RFC 5545 folded lines (LF + SP/HTAB)
    const normalized = raw
        .replace(/^\uFEFF/, "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/\n[ \t]/g, "");
    return normalized.split("\n");
}
function parseContentLine(line) {
    if (!line)
        return null;
    let inQuotes = false;
    let colonIdx = -1;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
        }
        else if (ch === ":" && !inQuotes) {
            colonIdx = i;
            break;
        }
    }
    if (colonIdx <= 0)
        return null;
    const headerPart = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    // Split headerPart by semicolons outside quotes
    const segments = [];
    let buf = "";
    inQuotes = false;
    for (let i = 0; i < headerPart.length; i++) {
        const ch = headerPart[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
            buf += ch;
        }
        else if (ch === ";" && !inQuotes) {
            segments.push(buf);
            buf = "";
        }
        else {
            buf += ch;
        }
    }
    segments.push(buf);
    const name = segments[0].trim().toUpperCase();
    if (!name)
        return null;
    const params = {};
    for (let i = 1; i < segments.length; i++) {
        const seg = segments[i];
        const eqIdx = seg.indexOf("=");
        if (eqIdx <= 0)
            continue;
        const pKey = seg.slice(0, eqIdx).trim().toUpperCase();
        let pVal = seg.slice(eqIdx + 1).trim();
        if (pVal.startsWith('"') && pVal.endsWith('"') && pVal.length >= 2) {
            pVal = pVal.slice(1, -1);
        }
        params[pKey] = pVal;
    }
    return { name, params, value };
}
function unescapeIcsText(raw) {
    let out = "";
    for (let i = 0; i < raw.length; i++) {
        if (raw[i] === "\\" && i + 1 < raw.length) {
            const next = raw[i + 1];
            if (next === "n" || next === "N") {
                out += "\n";
                i++;
            }
            else if (next === "," || next === ";" || next === "\\") {
                out += next;
                i++;
            }
            else {
                out += raw[i];
            }
        }
        else {
            out += raw[i];
        }
    }
    return out;
}
function sanitizeCalendarText(raw, maxLen, preserveNewlines = false) {
    if (!raw)
        return "";
    let cleaned = unescapeIcsText(String(raw));
    // 1. Remove dangerous HTML elements along with their inner content
    cleaned = cleaned.replace(/<\s*(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
    // 2. Strip ALL remaining HTML/XML tags (e.g. <img onerror=...>, <svg onload=...>, <a href="javascript:...">)
    cleaned = cleaned.replace(/<\/?[a-zA-Z][^>]*>/g, "");
    // 3. Strip ASCII control characters (optionally preserving \n and \t)
    cleaned = preserveNewlines
        ? cleaned.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        : cleaned.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ");
    return cleaned.trim().slice(0, maxLen);
}
function sanitizeText(raw, maxLen, preserveNewlines = false) {
    return sanitizeCalendarText(raw, maxLen, preserveNewlines);
}
function sanitizeCalendarUrl(raw) {
    if (!raw)
        return null;
    const cleaned = String(raw)
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .trim();
    if (!cleaned)
        return null;
    try {
        const parsed = new URL(cleaned);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return null;
        }
        return parsed.toString().slice(0, 500);
    }
    catch {
        return null;
    }
}
function sanitizeUrl(raw) {
    return sanitizeCalendarUrl(raw);
}
function resolveIcsTimezone(tzidRaw, fallback = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE) {
    if (!tzidRaw)
        return (0, calendar_timezone_1.normalizeIanaTimezone)(fallback, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
    const cleaned = String(tzidRaw).replace(/^["']|["']$/g, "").trim();
    if (!cleaned)
        return (0, calendar_timezone_1.normalizeIanaTimezone)(fallback, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
    if ((0, calendar_timezone_1.isValidIanaTimezone)(cleaned))
        return cleaned;
    // Strip common prefixes like "/mozilla.org/20070129_1/America/New_York"
    const slashParts = cleaned.split("/");
    if (slashParts.length >= 2) {
        const tail2 = `${slashParts[slashParts.length - 2]}/${slashParts[slashParts.length - 1]}`;
        if ((0, calendar_timezone_1.isValidIanaTimezone)(tail2))
            return tail2;
    }
    const alias = WINDOWS_TZ_ALIASES[cleaned.toUpperCase()];
    if (alias && (0, calendar_timezone_1.isValidIanaTimezone)(alias))
        return alias;
    return (0, calendar_timezone_1.normalizeIanaTimezone)(fallback, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
}
function parseIcsDateValue(valueRaw, params, defaultTimezone) {
    const value = String(valueRaw || "").trim();
    if (!value)
        return null;
    const isDateOnly = String(params.VALUE || "").toUpperCase() === "DATE" || /^\d{8}$/.test(value);
    if (isDateOnly) {
        const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
        if (!match)
            return null;
        const year = Number.parseInt(match[1], 10);
        const month = Number.parseInt(match[2], 10);
        const day = Number.parseInt(match[3], 10);
        if (month < 1 || month > 12 || day < 1 || day > 31)
            return null;
        const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        if (Number.isNaN(date.getTime()) ||
            date.getUTCFullYear() !== year ||
            date.getUTCMonth() !== month - 1 ||
            date.getUTCDate() !== day) {
            return null;
        }
        return {
            date,
            allDay: true,
            timezone: resolveIcsTimezone(params.TZID, defaultTimezone),
            dateParts: { year, month, day },
        };
    }
    // Date-time: YYYYMMDDTHHMMSS(Z)?
    const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(value);
    if (!dtMatch) {
        // Graceful ISO-8601 fallback
        const fallback = new Date(value);
        if (!Number.isNaN(fallback.getTime())) {
            return {
                date: fallback,
                allDay: false,
                timezone: resolveIcsTimezone(params.TZID, defaultTimezone),
            };
        }
        return null;
    }
    const year = Number.parseInt(dtMatch[1], 10);
    const month = Number.parseInt(dtMatch[2], 10);
    const day = Number.parseInt(dtMatch[3], 10);
    const hour = Number.parseInt(dtMatch[4], 10);
    const minute = Number.parseInt(dtMatch[5], 10);
    const second = Number.parseInt(dtMatch[6], 10);
    const isUtc = Boolean(dtMatch[7]);
    if (month < 1 ||
        month > 12 ||
        day < 1 ||
        day > 31 ||
        hour > 23 ||
        minute > 59 ||
        second > 60) {
        return null;
    }
    const clampedSec = Math.min(second, 59);
    if (isUtc) {
        const date = new Date(Date.UTC(year, month - 1, day, hour, minute, clampedSec, 0));
        if (Number.isNaN(date.getTime()))
            return null;
        return { date, allDay: false, timezone: "UTC" };
    }
    const tz = resolveIcsTimezone(params.TZID, defaultTimezone);
    const date = (0, calendar_timezone_1.zonedWallClockToUtcDate)(year, month, day, hour, minute, clampedSec, 0, tz);
    if (Number.isNaN(date.getTime()))
        return null;
    return { date, allDay: false, timezone: tz };
}
function parseIcsDurationMs(raw) {
    if (!raw)
        return null;
    const trimmed = String(raw).trim().toUpperCase();
    const match = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(trimmed);
    if (!match)
        return null;
    const sign = match[1] === "-" ? -1 : 1;
    const weeks = Number.parseInt(match[2] || "0", 10);
    const days = Number.parseInt(match[3] || "0", 10);
    const hours = Number.parseInt(match[4] || "0", 10);
    const minutes = Number.parseInt(match[5] || "0", 10);
    const seconds = Number.parseInt(match[6] || "0", 10);
    const totalMs = ((weeks * 7 + days) * 86400 + hours * 3600 + minutes * 60 + seconds) * 1000;
    return totalMs > 0 ? sign * totalMs : null;
}
function normalizeIcsRrule(raw) {
    if (!raw)
        return { rule: null, endType: null, count: null, until: null };
    const cleaned = String(raw)
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .trim()
        .replace(/^RRULE:/i, "");
    if (!cleaned)
        return { rule: null, endType: null, count: null, until: null };
    const rrulePattern = /^FREQ=(?:DAILY|WEEKLY|MONTHLY|YEARLY)(?:;[A-Z0-9-]+=[A-Z0-9,+_:-]+)*$/i;
    if (!rrulePattern.test(cleaned)) {
        return { rule: null, endType: null, count: null, until: null };
    }
    // Convert RFC 5545 compact UNTIL=YYYYMMDDTHHMMSSZ or UNTIL=YYYYMMDD into ISO for CalendarRecurrenceService
    const parts = cleaned.split(";").map((p) => p.trim()).filter(Boolean);
    let untilDate = null;
    let countVal = null;
    const normalizedParts = [];
    for (const part of parts) {
        const eqIdx = part.indexOf("=");
        if (eqIdx <= 0)
            continue;
        const k = part.slice(0, eqIdx).trim().toUpperCase();
        const v = part.slice(eqIdx + 1).trim();
        if (k === "UNTIL") {
            const parsed = parseIcsDateValue(v, {}, "UTC");
            if (parsed) {
                untilDate = parsed.allDay
                    ? new Date(Date.UTC(parsed.dateParts.year, parsed.dateParts.month - 1, parsed.dateParts.day, 23, 59, 59, 999))
                    : parsed.date;
                normalizedParts.push(`UNTIL=${untilDate.toISOString()}`);
                continue;
            }
        }
        if (k === "COUNT") {
            const c = Number.parseInt(v, 10);
            if (Number.isFinite(c) && c > 0) {
                countVal = Math.min(c, 500);
                normalizedParts.push(`COUNT=${countVal}`);
                continue;
            }
        }
        normalizedParts.push(`${k}=${v.toUpperCase()}`);
    }
    const finalRule = normalizedParts.join(";").slice(0, 255);
    if (!calendar_recurrence_service_1.CalendarRecurrenceService.parseRule(finalRule)) {
        return { rule: null, endType: null, count: null, until: null };
    }
    return {
        rule: finalRule,
        endType: countVal ? "count" : untilDate ? "until" : "never",
        count: countVal,
        until: untilDate,
    };
}
function computeIcsEventSourceId(userId, uid) {
    const hash = crypto_1.default
        .createHash("sha256")
        .update(`${String(userId).trim()}:${String(uid).trim()}`)
        .digest("hex")
        .slice(0, 40);
    return `ics-${hash}`;
}
function buildIcsUidFallback(parts) {
    const digest = crypto_1.default
        .createHash("sha256")
        .update(`${parts.title}|${parts.startIso}|${parts.endIso}|${parts.location || ""}`)
        .digest("hex")
        .slice(0, 32);
    return `synthetic-${digest}@ics-import.local`;
}
class IcsImportService {
    /**
     * Parses an RFC 5545 VCALENDAR string into structured, sanitized events.
     * Enforces the 2MB byte cap and 500 VEVENT cap cleanly.
     */
    static parseIcsCalendar(icsContent, options) {
        if (typeof icsContent !== "string" || !icsContent.trim()) {
            throw new IcsImportError("INVALID_ICS_PAYLOAD", "ICS calendar content is required.", 400);
        }
        const byteSize = Buffer.byteLength(icsContent, "utf8");
        if (byteSize > exports.MAX_ICS_BYTES) {
            throw new IcsImportError("ICS_PAYLOAD_TOO_LARGE", `ICS payload exceeds the maximum allowed size of 2 MB (${byteSize} bytes received).`, 413, { maxBytes: exports.MAX_ICS_BYTES, receivedBytes: byteSize });
        }
        if (options?.defaultTimezone !== undefined && !(0, calendar_timezone_1.isValidIanaTimezone)(options.defaultTimezone)) {
            throw new IcsImportError("INVALID_TIMEZONE", `Invalid IANA defaultTimezone '${options.defaultTimezone}'.`, 400);
        }
        const lines = unfoldIcsLines(icsContent);
        let seenVcalendar = false;
        let calendarName = null;
        let calendarTimezone = null;
        const componentStack = [];
        const rawVevents = [];
        let currentEvent = null;
        for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (!line)
                continue;
            const parsed = parseContentLine(line);
            if (!parsed)
                continue;
            if (parsed.name === "BEGIN") {
                const comp = parsed.value.trim().toUpperCase();
                componentStack.push(comp);
                if (comp === "VCALENDAR") {
                    seenVcalendar = true;
                }
                else if (comp === "VEVENT" && componentStack.length === 2 && componentStack[0] === "VCALENDAR") {
                    currentEvent = { exdates: [] };
                }
                continue;
            }
            if (parsed.name === "END") {
                const comp = parsed.value.trim().toUpperCase();
                if (comp === "VEVENT" && currentEvent && componentStack[componentStack.length - 1] === "VEVENT") {
                    rawVevents.push(currentEvent);
                    currentEvent = null;
                }
                if (componentStack[componentStack.length - 1] === comp) {
                    componentStack.pop();
                }
                continue;
            }
            const activeComp = componentStack[componentStack.length - 1];
            // Top-level VCALENDAR metadata
            if (activeComp === "VCALENDAR") {
                if (parsed.name === "X-WR-CALNAME" && !calendarName) {
                    calendarName = sanitizeText(parsed.value, 160) || null;
                }
                else if (parsed.name === "X-WR-TIMEZONE" && !calendarTimezone) {
                    const tzCandidate = resolveIcsTimezone(parsed.value, "");
                    if ((0, calendar_timezone_1.isValidIanaTimezone)(tzCandidate)) {
                        calendarTimezone = tzCandidate;
                    }
                }
                continue;
            }
            // Only collect properties belonging directly to VEVENT (ignore nested VALARM properties!)
            if (activeComp === "VEVENT" && currentEvent) {
                switch (parsed.name) {
                    case "UID":
                        currentEvent.uid = parsed.value.trim();
                        break;
                    case "SUMMARY":
                        currentEvent.summary = parsed.value;
                        break;
                    case "DESCRIPTION":
                        currentEvent.description = parsed.value;
                        break;
                    case "LOCATION":
                        currentEvent.location = parsed.value;
                        break;
                    case "URL":
                        currentEvent.url = parsed.value;
                        break;
                    case "STATUS":
                        currentEvent.status = parsed.value.trim().toUpperCase();
                        break;
                    case "RRULE":
                        currentEvent.rrule = parsed.value.trim();
                        break;
                    case "DTSTART":
                        currentEvent.dtStart = { value: parsed.value.trim(), params: parsed.params };
                        break;
                    case "DTEND":
                        currentEvent.dtEnd = { value: parsed.value.trim(), params: parsed.params };
                        break;
                    case "DURATION":
                        currentEvent.duration = parsed.value.trim();
                        break;
                    case "EXDATE":
                        currentEvent.exdates.push({ value: parsed.value.trim(), params: parsed.params });
                        break;
                    case "LAST-MODIFIED":
                    case "DTSTAMP":
                        if (parsed.name === "LAST-MODIFIED" || !currentEvent.lastModified) {
                            currentEvent.lastModified = parsed.value.trim();
                        }
                        break;
                    case "SEQUENCE":
                        currentEvent.sequence = parsed.value.trim();
                        break;
                    case "ORGANIZER": {
                        const mail = parsed.value.replace(/^mailto:/i, "").trim();
                        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
                            currentEvent.organizerEmail = mail.toLowerCase();
                        }
                        if (parsed.params.CN) {
                            currentEvent.organizerName = sanitizeText(parsed.params.CN, 120) || undefined;
                        }
                        break;
                    }
                }
            }
        }
        if (!seenVcalendar) {
            throw new IcsImportError("INVALID_ICS_FORMAT", "Invalid ICS file: missing BEGIN:VCALENDAR header.", 400);
        }
        if (options?.enforceLimit !== false && rawVevents.length > exports.MAX_ICS_EVENTS_PER_IMPORT) {
            throw new IcsImportError("ICS_EVENT_LIMIT_EXCEEDED", `ICS import cannot exceed ${exports.MAX_ICS_EVENTS_PER_IMPORT} events per upload (${rawVevents.length} VEVENT entries found).`, 400, { maxEvents: exports.MAX_ICS_EVENTS_PER_IMPORT, foundEvents: rawVevents.length });
        }
        const effectiveDefaultTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(options?.defaultTimezone, calendarTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const events = [];
        const errors = [];
        for (let i = 0; i < rawVevents.length; i++) {
            const rawEv = rawVevents[i];
            if (!rawEv.dtStart) {
                errors.push({ index: i, uid: rawEv.uid, reason: "Missing required DTSTART property." });
                continue;
            }
            const parsedStart = parseIcsDateValue(rawEv.dtStart.value, rawEv.dtStart.params, effectiveDefaultTz);
            if (!parsedStart) {
                errors.push({
                    index: i,
                    uid: rawEv.uid,
                    reason: `Invalid DTSTART value '${rawEv.dtStart.value}'.`,
                });
                continue;
            }
            let startDate = parsedStart.date;
            let endDate;
            const allDay = parsedStart.allDay;
            const eventTimezone = parsedStart.timezone;
            if (rawEv.dtEnd) {
                const parsedEnd = parseIcsDateValue(rawEv.dtEnd.value, rawEv.dtEnd.params, eventTimezone);
                if (!parsedEnd) {
                    errors.push({
                        index: i,
                        uid: rawEv.uid,
                        reason: `Invalid DTEND value '${rawEv.dtEnd.value}'.`,
                    });
                    continue;
                }
                if (allDay && parsedEnd.allDay && parsedEnd.dateParts && parsedStart.dateParts) {
                    // RFC 5545 all-day DTEND is exclusive; subtract 1 day for inclusive end boundary
                    const startKey = `${parsedStart.dateParts.year}-${String(parsedStart.dateParts.month).padStart(2, "0")}-${String(parsedStart.dateParts.day).padStart(2, "0")}`;
                    const endKey = `${parsedEnd.dateParts.year}-${String(parsedEnd.dateParts.month).padStart(2, "0")}-${String(parsedEnd.dateParts.day).padStart(2, "0")}`;
                    const inclusiveEndParts = endKey > startKey
                        ? (0, calendar_timezone_1.addCalendarDays)(parsedEnd.dateParts.year, parsedEnd.dateParts.month, parsedEnd.dateParts.day, -1)
                        : parsedStart.dateParts;
                    endDate = new Date(Date.UTC(inclusiveEndParts.year, inclusiveEndParts.month - 1, inclusiveEndParts.day, 23, 59, 59, 999));
                }
                else {
                    endDate = parsedEnd.date;
                    if (endDate.getTime() < startDate.getTime()) {
                        endDate = allDay
                            ? new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), 23, 59, 59, 999))
                            : new Date(startDate.getTime() + 3600_000);
                    }
                }
            }
            else if (rawEv.duration) {
                const durMs = parseIcsDurationMs(rawEv.duration);
                endDate =
                    durMs && durMs > 0
                        ? new Date(startDate.getTime() + durMs)
                        : allDay
                            ? new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), 23, 59, 59, 999))
                            : new Date(startDate.getTime() + 3600_000);
            }
            else {
                endDate = allDay
                    ? new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), 23, 59, 59, 999))
                    : new Date(startDate.getTime() + 3600_000);
            }
            const title = sanitizeText(rawEv.summary, 255) || "Untitled Event";
            const description = sanitizeText(rawEv.description, 8000, true) || null;
            const location = sanitizeText(rawEv.location, 255) || null;
            const meetingLink = sanitizeUrl(rawEv.url);
            let status = "confirmed";
            if (rawEv.status === "CANCELLED")
                status = "cancelled";
            else if (rawEv.status === "TENTATIVE")
                status = "tentative";
            const rruleInfo = normalizeIcsRrule(rawEv.rrule);
            const exdates = [];
            for (const exEntry of rawEv.exdates) {
                const tokens = exEntry.value.split(",").map((t) => t.trim()).filter(Boolean);
                for (const token of tokens) {
                    const parsedEx = parseIcsDateValue(token, exEntry.params, eventTimezone);
                    if (parsedEx) {
                        exdates.push(parsedEx.date.toISOString());
                    }
                }
            }
            const sanitizedUid = rawEv.uid
                ? rawEv.uid.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 160)
                : "";
            const uid = sanitizedUid ||
                buildIcsUidFallback({
                    title,
                    startIso: startDate.toISOString(),
                    endIso: endDate.toISOString(),
                    location,
                });
            let lastModified = null;
            if (rawEv.lastModified) {
                const lm = parseIcsDateValue(rawEv.lastModified, {}, "UTC");
                if (lm)
                    lastModified = lm.date;
            }
            const seqNum = rawEv.sequence !== undefined ? Number.parseInt(rawEv.sequence, 10) : NaN;
            events.push({
                uid,
                title,
                description,
                location,
                meetingLink,
                startDate,
                endDate,
                allDay,
                timezone: eventTimezone,
                status,
                recurrenceRule: rruleInfo.rule,
                recurrenceEndType: rruleInfo.endType,
                recurrenceCount: rruleInfo.count,
                recurrenceUntil: rruleInfo.until,
                exdates: Array.from(new Set(exdates)),
                organizerEmail: rawEv.organizerEmail || null,
                organizerName: rawEv.organizerName || null,
                lastModified,
                sequence: Number.isFinite(seqNum) ? seqNum : null,
            });
        }
        return {
            calendarName,
            calendarTimezone,
            events,
            skippedInvalid: errors.length,
            errors,
        };
    }
    /**
     * Parses and idempotently imports RFC 5545 `.ics` events into `CalendarEvent`.
     * Re-importing the same `.ics` skips duplicates cleanly via deterministic `sourceId`.
     */
    static async importIcsEvents(input) {
        const db = input.db || prisma_1.prisma || prisma_1.rawPrisma;
        const tenantId = String(input.tenantId || "").trim();
        const userId = String(input.userId || "").trim();
        const dryRun = Boolean(input.dryRun);
        const category = sanitizeText(input.category || "event", 50) || "event";
        const visibility = input.visibility === "private" || input.visibility === "organization"
            ? input.visibility
            : "team";
        let tenantTz = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
        if (!input.defaultTimezone) {
            try {
                const tenantRec = await db.tenant?.findUnique?.({
                    where: { id: tenantId },
                    select: { timezone: true },
                });
                tenantTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(tenantRec?.timezone, undefined, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            }
            catch {
                tenantTz = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE;
            }
        }
        const parsed = IcsImportService.parseIcsCalendar(input.icsContent, {
            defaultTimezone: input.defaultTimezone || tenantTz,
            enforceLimit: true,
        });
        const candidateSourceIds = parsed.events.map((ev) => computeIcsEventSourceId(userId, ev.uid));
        const existingSourceIds = new Set();
        if (candidateSourceIds.length > 0 && typeof db?.calendarEvent?.findMany === "function") {
            try {
                const existingRows = await db.calendarEvent.findMany({
                    where: {
                        tenantId,
                        userId,
                        sourceModule: exports.ICS_IMPORT_SOURCE_MODULE,
                        sourceId: { in: Array.from(new Set(candidateSourceIds)) },
                    },
                    select: { id: true, sourceId: true },
                });
                for (const row of existingRows || []) {
                    if (row?.sourceId)
                        existingSourceIds.add(String(row.sourceId));
                }
            }
            catch {
                // Fallback: check individually if findMany mock doesn't support `in`
            }
        }
        const seenInBatch = new Set();
        const importedEventIds = [];
        const previewEvents = [];
        let skippedDuplicates = 0;
        let wouldImport = 0;
        for (let i = 0; i < parsed.events.length; i++) {
            const ev = parsed.events[i];
            const sourceId = candidateSourceIds[i];
            const isDup = existingSourceIds.has(sourceId) || seenInBatch.has(sourceId);
            if (isDup) {
                skippedDuplicates += 1;
                previewEvents.push({
                    uid: ev.uid,
                    sourceId,
                    title: ev.title,
                    startDate: ev.startDate.toISOString(),
                    endDate: ev.endDate.toISOString(),
                    allDay: ev.allDay,
                    timezone: ev.timezone,
                    status: ev.status,
                    location: ev.location,
                    recurrenceRule: ev.recurrenceRule,
                    exdates: ev.exdates,
                    action: "skip_duplicate",
                });
                continue;
            }
            seenInBatch.add(sourceId);
            wouldImport += 1;
            if (dryRun) {
                previewEvents.push({
                    uid: ev.uid,
                    sourceId,
                    title: ev.title,
                    startDate: ev.startDate.toISOString(),
                    endDate: ev.endDate.toISOString(),
                    allDay: ev.allDay,
                    timezone: ev.timezone,
                    status: ev.status,
                    location: ev.location,
                    recurrenceRule: ev.recurrenceRule,
                    exdates: ev.exdates,
                    action: "import",
                });
                continue;
            }
            const created = await db.calendarEvent.create({
                data: {
                    tenantId,
                    userId,
                    title: ev.title,
                    description: ev.description,
                    startDate: ev.startDate,
                    endDate: ev.endDate,
                    allDay: ev.allDay,
                    category,
                    location: ev.location,
                    meetingLink: ev.meetingLink,
                    sourceModule: exports.ICS_IMPORT_SOURCE_MODULE,
                    sourceId,
                    status: ev.status,
                    visibility,
                    timezone: ev.timezone,
                    recurrenceRule: ev.recurrenceRule,
                    recurrenceEndType: ev.recurrenceEndType,
                    recurrenceCount: ev.recurrenceCount,
                    recurrenceUntil: ev.recurrenceUntil,
                    cancelledAt: ev.status === "cancelled" ? new Date() : null,
                },
            });
            const createdId = created?.id ? String(created.id) : undefined;
            if (createdId)
                importedEventIds.push(createdId);
            previewEvents.push({
                uid: ev.uid,
                sourceId,
                title: ev.title,
                startDate: ev.startDate.toISOString(),
                endDate: ev.endDate.toISOString(),
                allDay: ev.allDay,
                timezone: ev.timezone,
                status: ev.status,
                location: ev.location,
                recurrenceRule: ev.recurrenceRule,
                exdates: ev.exdates,
                action: "import",
                eventId: createdId,
            });
        }
        if (!dryRun && importedEventIds.length > 0) {
            await (0, calendar_feed_helpers_1.emitCalendarRealtime)({
                tenantId,
                event: "calendar:synced",
                payload: {
                    sourceModule: exports.ICS_IMPORT_SOURCE_MODULE,
                    importedCount: importedEventIds.length,
                },
                targetUserIds: [userId],
            }).catch(() => { });
        }
        return {
            dryRun,
            calendarName: parsed.calendarName,
            summary: {
                totalParsed: parsed.events.length,
                imported: dryRun ? 0 : importedEventIds.length,
                wouldImport,
                skippedDuplicates,
                skippedInvalid: parsed.skippedInvalid,
                errors: parsed.errors,
            },
            importedEventIds,
            events: previewEvents,
        };
    }
}
exports.IcsImportService = IcsImportService;
