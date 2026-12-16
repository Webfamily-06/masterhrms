"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarExportService = void 0;
const calendar_timezone_1 = require("../lib/calendar-timezone");
function stripInternalMeta(text) {
    if (!text)
        return "";
    return text.replace(/\r?\n?<!--META:[\s\S]*?-->\r?\n?/g, "").trim();
}
function stripControlChars(value) {
    if (!value)
        return "";
    return String(value).replace(/[\u0000-\u001F\u007F]/g, "");
}
function sanitizeIcsParamValue(value) {
    const clean = stripControlChars(value)
        .replace(/[\r\n";:]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    if (!clean)
        return "";
    return `"${clean}"`;
}
function sanitizeIcsUri(url) {
    if (!url)
        return "";
    const clean = stripControlChars(url).replace(/[\r\n]/g, "").trim();
    if (!clean)
        return "";
    try {
        const parsed = new URL(clean);
        if (!["http:", "https:", "mailto:", "webcal:"].includes(parsed.protocol.toLowerCase())) {
            return "";
        }
        return clean;
    }
    catch {
        return "";
    }
}
function sanitizeIcsRrule(rule) {
    if (!rule)
        return "";
    const clean = stripControlChars(rule).replace(/[\r\n]/g, "").trim().replace(/^RRULE:/i, "");
    if (!clean)
        return "";
    const rrulePattern = /^FREQ=(?:SECONDLY|MINUTELY|HOURLY|DAILY|WEEKLY|MONTHLY|YEARLY)(?:;[A-Z0-9-]+=[A-Z0-9,+_-]+)*$/i;
    if (!rrulePattern.test(clean)) {
        return "";
    }
    return clean.toUpperCase();
}
function sanitizeIcsEmail(email) {
    if (!email)
        return "";
    const clean = stripControlChars(email).replace(/[\r\n\s<>(),;:"\\]/g, "").trim();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        return "";
    }
    return clean;
}
/**
 * Folds an iCalendar content line at <=75 UTF-8 octets per RFC 5545 section 3.1
 * without splitting multi-byte UTF-8 characters.
 */
function foldIcsLine(line) {
    const cleanLine = line.replace(/\r|\n/g, "");
    if (Buffer.byteLength(cleanLine, "utf8") <= 75) {
        return cleanLine;
    }
    const chunks = [];
    let current = "";
    let currentBytes = 0;
    let limit = 75;
    for (const ch of cleanLine) {
        const chBytes = Buffer.byteLength(ch, "utf8");
        if (currentBytes + chBytes > limit && current.length > 0) {
            chunks.push(current);
            current = ` ${ch}`;
            currentBytes = 1 + chBytes;
            limit = 75;
        }
        else {
            current += ch;
            currentBytes += chBytes;
        }
    }
    if (current) {
        chunks.push(current);
    }
    return chunks.join("\r\n");
}
function isDateOnlyUtcProjection(ev) {
    if (ev?.preserveCalendarDate === true)
        return true;
    if (typeof ev?.id === "string" && /^(holiday|leave|todo|bday|anniv)-/.test(ev.id)) {
        return true;
    }
    if (typeof ev?.sourceDomain === "string" &&
        ["holiday", "leave", "birthday", "anniversary"].includes(ev.sourceDomain.toLowerCase())) {
        return true;
    }
    return false;
}
/**
 * Computes inclusive calendar start/end date parts and exclusive RFC 5545 DTEND parts
 * without shifting local-midnight or UTC-negative zoned all-day events backwards or
 * doubling single-day spans.
 */
function resolveAllDayIcsDateBounds(start, end, eventTimeZone, preserveUtcDate) {
    const startParts = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(start, eventTimeZone, preserveUtcDate);
    let effectiveEnd = end;
    if (end.getTime() > start.getTime()) {
        // If caller encoded an exclusive next-day 00:00:00 end boundary in eventTimeZone (or UTC for date-only),
        // subtract 1ms so inclusive last day matches the actual final calendar day.
        const endWall = preserveUtcDate
            ? {
                hour: end.getUTCHours(),
                minute: end.getUTCMinutes(),
                second: end.getUTCSeconds(),
            }
            : (0, calendar_timezone_1.getZonedWallClockParts)(end, eventTimeZone);
        if (endWall.hour === 0 && endWall.minute === 0 && endWall.second === 0) {
            effectiveEnd = new Date(end.getTime() - 1);
        }
    }
    let endParts = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(effectiveEnd, eventTimeZone, preserveUtcDate);
    const startKey = (0, calendar_timezone_1.formatCompactIcsDateParts)(startParts);
    const endKey = (0, calendar_timezone_1.formatCompactIcsDateParts)(endParts);
    if (endKey < startKey) {
        endParts = startParts;
    }
    const exclusiveEndParts = (0, calendar_timezone_1.addCalendarDays)(endParts.year, endParts.month, endParts.day, 1);
    return {
        dtStart: (0, calendar_timezone_1.formatCompactIcsDateParts)(startParts),
        dtEndExclusive: (0, calendar_timezone_1.formatCompactIcsDateParts)(exclusiveEndParts),
    };
}
class CalendarExportService {
    /**
     * Formats a Date object to RFC 5545 iCalendar UTC date-time string: YYYYMMDDTHHMMSSZ
     */
    static formatDateTimeUtc(date) {
        const pad = (n) => String(n).padStart(2, "0");
        return (date.getUTCFullYear() +
            pad(date.getUTCMonth() + 1) +
            pad(date.getUTCDate()) +
            "T" +
            pad(date.getUTCHours()) +
            pad(date.getUTCMinutes()) +
            pad(date.getUTCSeconds()) +
            "Z");
    }
    /**
     * Escapes special characters according to RFC 5545 section 3.3.11 and strips
     * unsafe ASCII control characters so CRLF/property injection is impossible.
     */
    static escapeText(text) {
        if (!text)
            return "";
        return String(text)
            .replace(/\\/g, "\\\\")
            .replace(/;/g, "\\;")
            .replace(/,/g, "\\,")
            .replace(/\r\n|\n|\r/g, "\\n")
            .replace(/[\u0000-\u001F\u007F]/g, "");
    }
    /**
     * Generates a complete RFC 5545 iCalendar (.ics) string for a list of events
     */
    static generateIcs(events, calendarTitleOrOptions = "MasterHRMS Calendar") {
        const opts = typeof calendarTitleOrOptions === "string"
            ? { calendarName: calendarTitleOrOptions }
            : calendarTitleOrOptions || {};
        const calendarTitle = opts.calendarName || "MasterHRMS Calendar";
        const firstEventTz = Array.isArray(events)
            ? events.find((e) => e?.timezone)?.timezone
            : undefined;
        const calendarTimezone = (0, calendar_timezone_1.resolveEffectiveTimezone)(opts.timezone, opts.defaultTimezone || firstEventTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const nowUtc = this.formatDateTimeUtc(new Date());
        const lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//MasterHRMS//SaaS Calendar 2.0//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            `X-WR-CALNAME:${this.escapeText(calendarTitle)}`,
            `X-WR-TIMEZONE:${calendarTimezone}`,
        ];
        for (const ev of events) {
            const start = new Date(ev.startDate);
            if (isNaN(start.getTime()))
                continue;
            const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
            const end = rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= start.getTime()
                ? rawEnd
                : ev.allDay
                    ? start
                    : new Date(start.getTime() + 3600000);
            const evTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(ev.timezone, calendarTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            const preserveUtc = isDateOnlyUtcProjection(ev);
            lines.push("BEGIN:VEVENT");
            const safeUid = stripControlChars(ev.id).replace(/[^a-zA-Z0-9._:@-]/g, "_") || "event";
            lines.push(`UID:${safeUid}@masterhrms.com`);
            lines.push(`DTSTAMP:${nowUtc}`);
            if (ev.allDay) {
                const { dtStart, dtEndExclusive } = resolveAllDayIcsDateBounds(start, end, evTz, preserveUtc);
                lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
                lines.push(`DTEND;VALUE=DATE:${dtEndExclusive}`);
            }
            else {
                lines.push(`DTSTART:${this.formatDateTimeUtc(start)}`);
                lines.push(`DTEND:${this.formatDateTimeUtc(end)}`);
            }
            lines.push(`SUMMARY:${this.escapeText(ev.title)}`);
            const cleanDesc = stripInternalMeta(ev.description);
            if (cleanDesc) {
                lines.push(`DESCRIPTION:${this.escapeText(cleanDesc)}`);
            }
            if (ev.location) {
                lines.push(`LOCATION:${this.escapeText(ev.location)}`);
            }
            const safeMeetingUrl = sanitizeIcsUri(ev.meetingLink);
            if (safeMeetingUrl) {
                lines.push(`URL:${safeMeetingUrl}`);
            }
            if (ev.status === "cancelled") {
                lines.push("STATUS:CANCELLED");
            }
            else if (ev.status === "tentative") {
                lines.push("STATUS:TENTATIVE");
            }
            else {
                lines.push("STATUS:CONFIRMED");
            }
            const safeRrule = sanitizeIcsRrule(ev.recurrenceRule);
            if (safeRrule) {
                lines.push(`RRULE:${safeRrule}`);
            }
            const safeOrgEmail = sanitizeIcsEmail(ev.organizerEmail);
            if (safeOrgEmail) {
                const orgParam = sanitizeIcsParamValue(ev.organizerName);
                const orgPrefix = orgParam ? `CN=${orgParam}:` : "";
                lines.push(`ORGANIZER;${orgPrefix}MAILTO:${safeOrgEmail}`);
            }
            lines.push("END:VEVENT");
        }
        lines.push("END:VCALENDAR");
        return lines.map((line) => foldIcsLine(line)).join("\r\n");
    }
    /**
     * Formats a Date as MM/DD/YYYY in the target IANA timezone for Google Calendar CSV import.
     */
    static formatGoogleCsvDate(date, timeZone, preserveUtcDate = false) {
        const parts = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(date, timeZone, preserveUtcDate);
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(parts.month)}/${pad(parts.day)}/${parts.year}`;
    }
    /**
     * Formats a Date as hh:mm AM/PM in the target IANA timezone for Google Calendar CSV import.
     */
    static formatGoogleCsvTime(date, timeZone) {
        const parts = (0, calendar_timezone_1.getZonedWallClockParts)(date, timeZone);
        const pad = (n) => String(n).padStart(2, "0");
        const h24 = parts.hour;
        const ampm = h24 >= 12 ? "PM" : "AM";
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        return `${pad(h12)}:${pad(parts.minute)} ${ampm}`;
    }
    static escapeCsvCell(value) {
        if (typeof value === "number" && Number.isFinite(value)) {
            return `"${String(value)}"`;
        }
        let raw = String(value ?? "");
        // Neutralize spreadsheet formula injection across leading formula triggers (=, +, -, @, tab, CR, LF)
        if (/^[=+\-@\t\r\n]/.test(raw) || /^[\u0000-\u0020]+[=+\-@]/.test(raw)) {
            raw = `'${raw}`;
        }
        return `"${raw.replace(/"/g, '""')}"`;
    }
    /**
     * Generates a Google Calendar compatible CSV (Subject,Start Date,Start Time,End Date,End Time,All Day Event,Description,Location,Private).
     */
    static generateGoogleCsv(events, options) {
        const defaultTz = typeof options === "string"
            ? (0, calendar_timezone_1.normalizeIanaTimezone)(options, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE)
            : (0, calendar_timezone_1.resolveEffectiveTimezone)(options?.timezone, options?.defaultTimezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const header = [
            "Subject",
            "Start Date",
            "Start Time",
            "End Date",
            "End Time",
            "All Day Event",
            "Description",
            "Location",
            "Private",
        ];
        const rows = [header.join(",")];
        for (const ev of events) {
            const start = new Date(ev.startDate);
            if (isNaN(start.getTime()))
                continue;
            const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
            const end = rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= start.getTime()
                ? rawEnd
                : ev.allDay
                    ? start
                    : new Date(start.getTime() + 3600000);
            const allDay = Boolean(ev.allDay);
            const evTz = (0, calendar_timezone_1.resolveEffectiveTimezone)(ev.timezone, defaultTz, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
            const preserveUtc = allDay && isDateOnlyUtcProjection(ev);
            const cleanDesc = stripInternalMeta(ev.description);
            const descriptionParts = [cleanDesc, ev.meetingLink ? `Meeting Link: ${ev.meetingLink}` : ""]
                .filter(Boolean)
                .join("\n");
            rows.push([
                this.escapeCsvCell(ev.title),
                this.escapeCsvCell(this.formatGoogleCsvDate(start, evTz, preserveUtc)),
                this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(start, evTz)),
                this.escapeCsvCell(this.formatGoogleCsvDate(end, evTz, preserveUtc)),
                this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(end, evTz)),
                allDay ? "True" : "False",
                this.escapeCsvCell(descriptionParts),
                this.escapeCsvCell(ev.location || ev.room?.name || ""),
                ev.visibility === "private" ? "True" : "False",
            ].join(","));
        }
        return rows.join("\r\n");
    }
}
exports.CalendarExportService = CalendarExportService;
