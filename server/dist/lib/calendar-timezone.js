"use strict";
/**
 * Canonical IANA timezone validation, wall-clock arithmetic, and DST-safe
 * conversion helpers shared across Calendar Recurrence, Export, Booking, and Routes.
 *
 * Uses native Intl.DateTimeFormat (no extra runtime dependencies) so UTC storage
 * remains unchanged while local wall-clock semantics are preserved across DST.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CALENDAR_TIMEZONE = void 0;
exports.isValidIanaTimezone = isValidIanaTimezone;
exports.normalizeIanaTimezone = normalizeIanaTimezone;
exports.resolveEffectiveTimezone = resolveEffectiveTimezone;
exports.getZonedWallClockParts = getZonedWallClockParts;
exports.getTimeZoneOffsetMs = getTimeZoneOffsetMs;
exports.zonedWallClockToUtcDate = zonedWallClockToUtcDate;
exports.zonedWallClockToUtcIso = zonedWallClockToUtcIso;
exports.formatDateKeyInTimeZone = formatDateKeyInTimeZone;
exports.formatDateKeyUtc = formatDateKeyUtc;
exports.getCalendarDatePartsInTimeZone = getCalendarDatePartsInTimeZone;
exports.daysInMonth = daysInMonth;
exports.addCalendarDays = addCalendarDays;
exports.diffCalendarDays = diffCalendarDays;
exports.formatCompactIcsDateParts = formatCompactIcsDateParts;
/**
 * Universal safe runtime fallback when neither an explicit/user/event timezone
 * nor a tenant timezone is supplied. Ensures Asia/Kolkata never silently overrides
 * UTC or user/tenant timezones.
 */
exports.DEFAULT_CALENDAR_TIMEZONE = "UTC";
const dtfCache = new Map();
function getWallClockFormatter(timeZone) {
    let fmt = dtfCache.get(timeZone);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat("en-US", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        });
        dtfCache.set(timeZone, fmt);
    }
    return fmt;
}
/**
 * Checks whether a value is a non-empty valid IANA timezone identifier
 * recognized by the JS Intl runtime.
 */
function isValidIanaTimezone(timezone) {
    if (typeof timezone !== "string")
        return false;
    const trimmed = timezone.trim();
    if (!trimmed || trimmed.length > 100)
        return false;
    // Reject bare numeric offsets like "+05:30" when canonical IANA zone is expected;
    // allow "UTC", "Etc/*", and Area/Location identifiers accepted by Intl.
    if (/^[+-]\d{1,2}(:\d{2})?$/.test(trimmed))
        return false;
    try {
        getWallClockFormatter(trimmed);
        return true;
    }
    catch {
        return false;
    }
}
/**
 * Normalizes a timezone candidate into a guaranteed-valid IANA timezone,
 * falling back cleanly without mutating valid names.
 */
function normalizeIanaTimezone(timezone, fallback = exports.DEFAULT_CALENDAR_TIMEZONE) {
    if (isValidIanaTimezone(timezone)) {
        return timezone.trim();
    }
    if (isValidIanaTimezone(fallback)) {
        return fallback.trim();
    }
    return "UTC";
}
/**
 * Resolves the effective timezone along the MasterHRMS hierarchy:
 * explicit preferred zone -> tenant timezone -> default fallback -> UTC.
 */
function resolveEffectiveTimezone(preferred, tenantTimezone, fallback = exports.DEFAULT_CALENDAR_TIMEZONE) {
    if (isValidIanaTimezone(preferred)) {
        return preferred.trim();
    }
    if (isValidIanaTimezone(tenantTimezone)) {
        return tenantTimezone.trim();
    }
    return normalizeIanaTimezone(fallback, "UTC");
}
/**
 * Extracts local wall-clock components (year, month 1-12, day, hour, minute, second, weekday)
 * for a given UTC Date inside the target IANA timezone.
 */
function getZonedWallClockParts(utcDate, timeZone) {
    const tz = normalizeIanaTimezone(timeZone, "UTC");
    const parts = getWallClockFormatter(tz).formatToParts(utcDate);
    const map = {};
    for (const part of parts) {
        if (part.type !== "literal") {
            map[part.type] = Number.parseInt(part.value, 10);
        }
    }
    const hour = map.hour === 24 ? 0 : map.hour;
    const weekday = new Date(Date.UTC(map.year, map.month - 1, map.day)).getUTCDay();
    return {
        year: map.year,
        month: map.month,
        day: map.day,
        hour,
        minute: map.minute,
        second: map.second,
        weekday,
    };
}
/**
 * Computes the signed millisecond offset `(localWallClockAsUtc - utcMs)`
 * for `utcDate` in `timeZone`. E.g. Asia/Kolkata => +19800000 (+05:30).
 */
function getTimeZoneOffsetMs(utcDate, timeZone) {
    const parts = getZonedWallClockParts(utcDate, timeZone);
    const wallAsUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const truncatedUtcMs = Math.floor(utcDate.getTime() / 1000) * 1000;
    return wallAsUtcMs - truncatedUtcMs;
}
/**
 * Converts a local wall-clock timestamp in an IANA timezone to an exact UTC Date,
 * converging across DST transitions via two-pass offset resolution.
 *
 * On DST fall-back repeated hours, converges deterministically on the first/standard-consistent offset;
 * on DST spring-forward skipped hours (e.g. 02:30 AM -> non-existent), shifts forward
 * natively into the post-transition wall-clock hour (03:30 AM) per RFC 5545 guidance.
 */
function zonedWallClockToUtcDate(year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0, timeZone = exports.DEFAULT_CALENDAR_TIMEZONE) {
    const tz = normalizeIanaTimezone(timeZone, "UTC");
    const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
    const offset1 = getTimeZoneOffsetMs(new Date(guessUtcMs), tz);
    let candidateMs = guessUtcMs - offset1;
    const offset2 = getTimeZoneOffsetMs(new Date(candidateMs), tz);
    if (offset2 !== offset1) {
        const adjustedMs = guessUtcMs - offset2;
        const check = getZonedWallClockParts(new Date(adjustedMs), tz);
        // Only take adjustedMs if that wall-clock actually resolves cleanly to the same calendar day/hour
        // or advance past spring-forward gap cleanly
        if (check.hour === hour && check.minute === minute && check.day === day) {
            candidateMs = adjustedMs;
        }
        else {
            // Spring-forward nonexistent hour: adjustedMs maps back before the gap;
            // keeping `guessUtcMs - offset1` maps naturally into the shifted wall hour after transition.
            const recheck = getZonedWallClockParts(new Date(candidateMs), tz);
            if (recheck.day !== day && offset2 > offset1) {
                candidateMs = adjustedMs;
            }
        }
    }
    return new Date(candidateMs);
}
/**
 * Converts a local wall-clock date (`YYYY-MM-DD`) and minute-of-day in an IANA
 * timezone to an exact UTC ISO-8601 timestamp (DST-aware).
 */
function zonedWallClockToUtcIso(year, month, day, minutesFromMidnight, timeZone) {
    const hour = Math.floor(minutesFromMidnight / 60);
    const minute = minutesFromMidnight % 60;
    return zonedWallClockToUtcDate(year, month, day, hour, minute, 0, 0, timeZone).toISOString();
}
/**
 * Formats a Date as `YYYY-MM-DD` in the target IANA timezone.
 */
function formatDateKeyInTimeZone(date, timeZone) {
    const p = getZonedWallClockParts(date, timeZone);
    return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
/**
 * Formats a Date as `YYYY-MM-DD` strictly in UTC (for `@db.Date` / date-only projections).
 */
function formatDateKeyUtc(date) {
    return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
/**
 * Extracts `YYYY-MM-DD` for an event boundary using either UTC (for `@db.Date` rows)
 * or the target IANA timezone.
 */
function getCalendarDatePartsInTimeZone(date, timeZone, preserveUtcDate = false) {
    if (preserveUtcDate) {
        return {
            year: date.getUTCFullYear(),
            month: date.getUTCMonth() + 1,
            day: date.getUTCDate(),
        };
    }
    const p = getZonedWallClockParts(date, timeZone);
    return { year: p.year, month: p.month, day: p.day };
}
/**
 * Pure Gregorian calendar helper returning number of days in `(year, month 1-12)`.
 */
function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
/**
 * Pure Gregorian calendar date addition (`deltaDays` may be negative).
 */
function addCalendarDays(year, month, day, deltaDays) {
    const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
    return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
    };
}
/**
 * Computes signed whole calendar days `(b - a)` between two date tuples.
 */
function diffCalendarDays(a, b) {
    const msA = Date.UTC(a.year, a.month - 1, a.day);
    const msB = Date.UTC(b.year, b.month - 1, b.day);
    return Math.round((msB - msA) / 86400000);
}
/**
 * Formats calendar date parts as compact RFC 5545 `YYYYMMDD`.
 */
function formatCompactIcsDateParts(parts) {
    return (String(parts.year).padStart(4, "0") +
        String(parts.month).padStart(2, "0") +
        String(parts.day).padStart(2, "0"));
}
