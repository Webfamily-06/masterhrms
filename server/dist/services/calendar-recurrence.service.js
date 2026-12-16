"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarRecurrenceService = void 0;
const calendar_timezone_1 = require("../lib/calendar-timezone");
const DAY_MAP = {
    SU: 0,
    MO: 1,
    TU: 2,
    WE: 3,
    TH: 4,
    FR: 5,
    SA: 6,
};
function stripInternalCalendarMeta(desc) {
    if (desc === null || desc === undefined)
        return desc;
    return desc.replace(/\r?\n?<!--META:[\s\S]*?-->\r?\n?/g, "").trim();
}
class CalendarRecurrenceService {
    /**
     * Parse an RRULE-compatible string like:
     * "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR;COUNT=10"
     * or "FREQ=MONTHLY;INTERVAL=1;UNTIL=2026-12-31T23:59:59Z"
     */
    static parseRule(ruleStr) {
        if (!ruleStr || typeof ruleStr !== "string")
            return null;
        const parts = ruleStr.split(";").map((p) => p.trim());
        let frequency = "DAILY";
        let interval = 1;
        let byDays;
        let count;
        let until;
        for (const part of parts) {
            const [key, value] = part.split("=").map((s) => s?.trim());
            if (!key || !value)
                continue;
            switch (key.toUpperCase()) {
                case "FREQ":
                    if (["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(value.toUpperCase())) {
                        frequency = value.toUpperCase();
                    }
                    break;
                case "INTERVAL":
                    const parsedInterval = parseInt(value, 10);
                    if (!isNaN(parsedInterval) && parsedInterval > 0) {
                        interval = Math.min(parsedInterval, 365);
                    }
                    break;
                case "BYDAY":
                    byDays = value
                        .split(",")
                        .map((d) => d.trim().toUpperCase())
                        .filter((d) => DAY_MAP[d] !== undefined);
                    break;
                case "COUNT":
                    const parsedCount = parseInt(value, 10);
                    if (!isNaN(parsedCount) && parsedCount > 0) {
                        count = Math.min(parsedCount, 500); // Guard limit
                    }
                    break;
                case "UNTIL":
                    const parsedUntil = new Date(value);
                    if (!isNaN(parsedUntil.getTime())) {
                        until = parsedUntil;
                    }
                    break;
            }
        }
        return { frequency, interval, byDays, count, until };
    }
    /**
     * Builds an RRULE string from structured input
     */
    static buildRule(params) {
        const parts = [`FREQ=${params.frequency.toUpperCase()}`];
        const interval = params.interval && params.interval > 0 ? params.interval : 1;
        if (interval > 1) {
            parts.push(`INTERVAL=${interval}`);
        }
        if (params.byDays && params.byDays.length > 0) {
            parts.push(`BYDAY=${params.byDays.join(",")}`);
        }
        if (params.count && params.count > 0) {
            parts.push(`COUNT=${params.count}`);
        }
        if (params.until) {
            const untilDate = typeof params.until === "string" ? new Date(params.until) : params.until;
            if (!isNaN(untilDate.getTime())) {
                parts.push(`UNTIL=${untilDate.toISOString()}`);
            }
        }
        return parts.join(";");
    }
    /**
     * Previews upcoming occurrences for a given rule before saving
     */
    static previewOccurrences(startDateOrParams, endDate, ruleStr, maxLimit = 20, timezone) {
        let start;
        let end;
        let ruleString;
        let limit;
        let resolvedTz;
        if (startDateOrParams instanceof Date) {
            start = startDateOrParams;
            end = endDate || new Date(start.getTime() + 3600000);
            ruleString = ruleStr || "";
            limit = maxLimit;
            resolvedTz = (0, calendar_timezone_1.normalizeIanaTimezone)(timezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        }
        else {
            start = startDateOrParams.startDate;
            end = startDateOrParams.endDate || new Date(start.getTime() + 3600000);
            ruleString = startDateOrParams.recurrenceRule || "";
            limit = startDateOrParams.count || 20;
            resolvedTz = (0, calendar_timezone_1.normalizeIanaTimezone)(startDateOrParams.timezone || timezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        }
        const rule = this.parseRule(ruleString);
        if (!rule)
            return [{ startDate: start.toISOString(), endDate: end.toISOString() }];
        const durationMs = Math.max(0, end.getTime() - start.getTime());
        const results = [];
        let effectiveCount = limit;
        if (typeof startDateOrParams === "object" && !(startDateOrParams instanceof Date)) {
            if (startDateOrParams.recurrenceCount && startDateOrParams.recurrenceCount > 0) {
                effectiveCount = Math.min(effectiveCount, startDateOrParams.recurrenceCount);
            }
        }
        if (rule.count && rule.count > 0) {
            effectiveCount = Math.min(effectiveCount, rule.count);
        }
        const previewHorizonDays = (rule.frequency === "YEARLY" || (rule.count && rule.count > 0)) ? 3652 : 730;
        let effectiveUntil = new Date(start.getTime() + previewHorizonDays * 24 * 60 * 60 * 1000);
        if (typeof startDateOrParams === "object" && !(startDateOrParams instanceof Date)) {
            if (startDateOrParams.recurrenceUntil && startDateOrParams.recurrenceUntil.getTime() < effectiveUntil.getTime()) {
                effectiveUntil = startDateOrParams.recurrenceUntil;
            }
        }
        if (rule.until && rule.until.getTime() < effectiveUntil.getTime()) {
            effectiveUntil = rule.until;
        }
        const occurrences = this.calculateDates(start, effectiveUntil, rule, effectiveCount, resolvedTz);
        for (const occStart of occurrences) {
            const occEnd = new Date(occStart.getTime() + durationMs);
            results.push({
                startDate: occStart.toISOString(),
                endDate: occEnd.toISOString(),
            });
        }
        return results;
    }
    /**
     * Generates occurrences for a recurring event series within the requested window,
     * applying any exception records (modified/cancelled single occurrences) without duplicates
     * and preserving local wall-clock time across DST transitions in the series timezone.
     */
    static expandSeries(seriesEvent, windowStart, windowEnd, exceptions = [], options) {
        if (!seriesEvent?.recurrenceRule)
            return [];
        const rule = this.parseRule(seriesEvent.recurrenceRule);
        if (!rule)
            return [];
        const tz = (0, calendar_timezone_1.normalizeIanaTimezone)(seriesEvent.timezone || options?.timezone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const seriesStart = new Date(seriesEvent.startDate);
        if (isNaN(seriesStart.getTime()))
            return [];
        const seriesEnd = seriesEvent.endDate ? new Date(seriesEvent.endDate) : seriesStart;
        const validEnd = isNaN(seriesEnd.getTime()) ? seriesStart : seriesEnd;
        const durationMs = Math.max(0, validEnd.getTime() - seriesStart.getTime());
        // Precompute wall-clock day span & end wall time for allDay DST safety
        const isAllDaySeries = Boolean(seriesEvent.allDay);
        const startCalParts = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(seriesStart, tz);
        const endCalParts = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(validEnd, tz);
        const endWallParts = (0, calendar_timezone_1.getZonedWallClockParts)(validEnd, tz);
        const allDaySpanDays = isAllDaySeries ? Math.max(0, (0, calendar_timezone_1.diffCalendarDays)(startCalParts, endCalParts)) : 0;
        // Build maps of exceptions keyed by exact originalStartTime ISO AND local calendar date fallback
        const exactIsoMap = new Map();
        const dateKeyMap = new Map();
        const registeredExceptionIds = new Set();
        for (const exc of exceptions) {
            if (!exc?.originalStartTime)
                continue;
            if (exc.id && registeredExceptionIds.has(exc.id))
                continue;
            const origDate = new Date(exc.originalStartTime);
            if (isNaN(origDate.getTime()))
                continue;
            if (exc.id)
                registeredExceptionIds.add(exc.id);
            const exactKey = origDate.toISOString();
            if (!exactIsoMap.has(exactKey)) {
                exactIsoMap.set(exactKey, exc);
            }
            const dayKey = (0, calendar_timezone_1.formatDateKeyInTimeZone)(origDate, tz);
            const bucket = dateKeyMap.get(dayKey);
            if (bucket)
                bucket.push(exc);
            else
                dateKeyMap.set(dayKey, [exc]);
        }
        const consumedExceptionIds = new Set();
        // Determine effective end bound: minimum of windowEnd, seriesEvent.recurrenceUntil, and rule.until
        let effectiveUntil = windowEnd;
        if (seriesEvent.recurrenceUntil) {
            const rUntil = new Date(seriesEvent.recurrenceUntil);
            if (!isNaN(rUntil.getTime()) && rUntil.getTime() < effectiveUntil.getTime()) {
                effectiveUntil = rUntil;
            }
        }
        if (rule.until && rule.until.getTime() < effectiveUntil.getTime()) {
            effectiveUntil = rule.until;
        }
        const maxCount = options?.maxCountOverride ?? rule.count ?? seriesEvent.recurrenceCount ?? 200;
        const generatedDates = this.calculateDates(seriesStart, effectiveUntil, rule, maxCount, tz);
        const occurrences = [];
        const seenOccurrenceKeys = new Set();
        const cleanSeriesDescription = stripInternalCalendarMeta(seriesEvent.description);
        for (const occStart of generatedDates) {
            const occKey = occStart.toISOString();
            if (seenOccurrenceKeys.has(occKey))
                continue;
            seenOccurrenceKeys.add(occKey);
            let occEnd;
            if (isAllDaySeries) {
                const occCal = (0, calendar_timezone_1.getCalendarDatePartsInTimeZone)(occStart, tz);
                const endCal = (0, calendar_timezone_1.addCalendarDays)(occCal.year, occCal.month, occCal.day, allDaySpanDays);
                occEnd = (0, calendar_timezone_1.zonedWallClockToUtcDate)(endCal.year, endCal.month, endCal.day, endWallParts.hour, endWallParts.minute, endWallParts.second, validEnd.getUTCMilliseconds(), tz);
                if (occEnd.getTime() < occStart.getTime()) {
                    occEnd = new Date(occStart.getTime() + durationMs);
                }
            }
            else {
                occEnd = new Date(occStart.getTime() + durationMs);
            }
            // Check exact match first, then same local calendar date in series timezone (each exception consumed once)
            let matchedExc;
            const exactCandidate = exactIsoMap.get(occKey);
            if (exactCandidate && (!exactCandidate.id || !consumedExceptionIds.has(exactCandidate.id))) {
                matchedExc = exactCandidate;
            }
            else {
                const dayCandidates = dateKeyMap.get((0, calendar_timezone_1.formatDateKeyInTimeZone)(occStart, tz)) || [];
                matchedExc = dayCandidates.find((c) => !c.id || !consumedExceptionIds.has(c.id));
            }
            if (matchedExc) {
                if (matchedExc.id)
                    consumedExceptionIds.add(matchedExc.id);
                // Deleted single occurrences suppress the virtual recurrence slot completely
                if (matchedExc.status === "deleted" ||
                    (typeof matchedExc.description === "string" && matchedExc.description.includes("<!--EXDATE:deleted-->"))) {
                    continue;
                }
                const excStart = matchedExc.startDate ? new Date(matchedExc.startDate) : occStart;
                const excEnd = matchedExc.endDate ? new Date(matchedExc.endDate) : occEnd;
                // Include if either original slot or rescheduled exception overlaps the requested query window
                const origOverlaps = occEnd >= windowStart && occStart <= windowEnd;
                const excOverlaps = excEnd >= windowStart && excStart <= windowEnd;
                if (!origOverlaps && !excOverlaps) {
                    continue;
                }
                const cleanExcDesc = matchedExc.description !== undefined
                    ? stripInternalCalendarMeta(matchedExc.description)
                    : cleanSeriesDescription;
                occurrences.push({
                    id: matchedExc.id,
                    isRecurringInstance: true,
                    recurringSeriesId: seriesEvent.id,
                    originalStartTime: occKey,
                    title: matchedExc.title || seriesEvent.title,
                    description: cleanExcDesc,
                    startDate: excStart.toISOString(),
                    endDate: excEnd.toISOString(),
                    allDay: matchedExc.allDay !== undefined ? matchedExc.allDay : seriesEvent.allDay,
                    category: matchedExc.category || seriesEvent.category,
                    location: matchedExc.location !== undefined ? matchedExc.location : seriesEvent.location,
                    meetingLink: matchedExc.meetingLink !== undefined ? matchedExc.meetingLink : seriesEvent.meetingLink,
                    status: matchedExc.status || "confirmed",
                    visibility: matchedExc.visibility || seriesEvent.visibility,
                    timezone: matchedExc.timezone || tz,
                    cancelledAt: matchedExc.cancelledAt ? new Date(matchedExc.cancelledAt).toISOString() : null,
                    cancelledById: matchedExc.cancelledById || null,
                    roomId: matchedExc.roomId !== undefined ? matchedExc.roomId : seriesEvent.roomId,
                    shares: matchedExc.shares && matchedExc.shares.length > 0 ? matchedExc.shares : seriesEvent.shares,
                    reminders: matchedExc.reminders && matchedExc.reminders.length > 0
                        ? matchedExc.reminders
                        : seriesEvent.reminders,
                });
            }
            else {
                // Normal occurrence derived from series root
                if (occEnd < windowStart || occStart > windowEnd) {
                    continue;
                }
                occurrences.push({
                    id: `rec-${seriesEvent.id}-${occStart.getTime()}`,
                    isRecurringInstance: true,
                    recurringSeriesId: seriesEvent.id,
                    originalStartTime: occKey,
                    title: seriesEvent.title,
                    description: cleanSeriesDescription,
                    startDate: occStart.toISOString(),
                    endDate: occEnd.toISOString(),
                    allDay: seriesEvent.allDay,
                    category: seriesEvent.category,
                    location: seriesEvent.location,
                    meetingLink: seriesEvent.meetingLink,
                    status: seriesEvent.status,
                    visibility: seriesEvent.visibility,
                    timezone: tz,
                    cancelledAt: seriesEvent.cancelledAt ? new Date(seriesEvent.cancelledAt).toISOString() : null,
                    cancelledById: seriesEvent.cancelledById,
                    roomId: seriesEvent.roomId,
                    shares: seriesEvent.shares,
                    reminders: seriesEvent.reminders,
                });
            }
        }
        return occurrences;
    }
    /**
     * Computes occurrence start timestamps using Gregorian calendar arithmetic in `timeZone`
     * converted via two-pass IANA offset resolution, preserving wall-clock time across DST.
     */
    static calculateDates(startDate, untilDate, rule, maxCount, timeZone = calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE) {
        const dates = [];
        const interval = Math.max(1, rule.interval);
        const startMs = startDate.getTime();
        const untilMs = untilDate.getTime();
        if (untilMs < startMs || maxCount <= 0)
            return dates;
        const tz = (0, calendar_timezone_1.normalizeIanaTimezone)(timeZone, calendar_timezone_1.DEFAULT_CALENDAR_TIMEZONE);
        const startWall = (0, calendar_timezone_1.getZonedWallClockParts)(startDate, tz);
        const startMillis = startDate.getUTCMilliseconds();
        const makeZonedDate = (y, m, d) => (0, calendar_timezone_1.zonedWallClockToUtcDate)(y, m, d, startWall.hour, startWall.minute, startWall.second, startMillis, tz);
        // DAILY
        if (rule.frequency === "DAILY") {
            let step = 0;
            while (dates.length < maxCount) {
                const cal = (0, calendar_timezone_1.addCalendarDays)(startWall.year, startWall.month, startWall.day, step * interval);
                const candidate = makeZonedDate(cal.year, cal.month, cal.day);
                if (candidate.getTime() > untilMs)
                    break;
                if (candidate.getTime() >= startMs) {
                    dates.push(candidate);
                }
                step++;
            }
            return dates;
        }
        // WEEKLY
        if (rule.frequency === "WEEKLY") {
            const byDays = rule.byDays && rule.byDays.length > 0
                ? rule.byDays.map((d) => DAY_MAP[d]).filter((n) => n !== undefined)
                : [startWall.weekday];
            // Anchor to Sunday of startDate's local week in `tz`
            const weekZeroSunday = (0, calendar_timezone_1.addCalendarDays)(startWall.year, startWall.month, startWall.day, -startWall.weekday);
            let weekIndex = 0;
            while (dates.length < maxCount) {
                const weekSunday = (0, calendar_timezone_1.addCalendarDays)(weekZeroSunday.year, weekZeroSunday.month, weekZeroSunday.day, weekIndex * 7 * interval);
                const weekStartCheck = makeZonedDate(weekSunday.year, weekSunday.month, weekSunday.day);
                // Stop cleanly once even Sunday of this week exceeds untilDate (taking max +2h safety margin for DST jump)
                if (weekStartCheck.getTime() > untilMs + 2 * 3600000 && weekIndex > 0) {
                    break;
                }
                let exceededUntil = false;
                for (const dayOfWeek of [0, 1, 2, 3, 4, 5, 6]) {
                    if (!byDays.includes(dayOfWeek))
                        continue;
                    const cal = (0, calendar_timezone_1.addCalendarDays)(weekSunday.year, weekSunday.month, weekSunday.day, dayOfWeek);
                    const candidate = makeZonedDate(cal.year, cal.month, cal.day);
                    const candMs = candidate.getTime();
                    if (candMs > untilMs) {
                        exceededUntil = true;
                        continue;
                    }
                    if (candMs >= startMs) {
                        dates.push(candidate);
                        if (dates.length >= maxCount)
                            break;
                    }
                }
                if (exceededUntil && dates.length > 0 && weekStartCheck.getTime() >= untilMs) {
                    break;
                }
                weekIndex++;
            }
            return dates;
        }
        // MONTHLY
        if (rule.frequency === "MONTHLY") {
            const baseMonthIndex = startWall.year * 12 + (startWall.month - 1);
            let step = 0;
            while (dates.length < maxCount) {
                const targetTotalMonths = baseMonthIndex + step * interval;
                const targetYear = Math.floor(targetTotalMonths / 12);
                const targetMonth = (targetTotalMonths % 12) + 1;
                const targetDay = Math.min(startWall.day, (0, calendar_timezone_1.daysInMonth)(targetYear, targetMonth));
                const candidate = makeZonedDate(targetYear, targetMonth, targetDay);
                if (candidate.getTime() > untilMs)
                    break;
                if (candidate.getTime() >= startMs) {
                    dates.push(candidate);
                }
                step++;
            }
            return dates;
        }
        // YEARLY
        if (rule.frequency === "YEARLY") {
            let step = 0;
            while (dates.length < maxCount) {
                const targetYear = startWall.year + step * interval;
                const targetMonth = startWall.month;
                const targetDay = Math.min(startWall.day, (0, calendar_timezone_1.daysInMonth)(targetYear, targetMonth));
                const candidate = makeZonedDate(targetYear, targetMonth, targetDay);
                if (candidate.getTime() > untilMs)
                    break;
                if (candidate.getTime() >= startMs) {
                    dates.push(candidate);
                }
                step++;
            }
            return dates;
        }
        return dates;
    }
}
exports.CalendarRecurrenceService = CalendarRecurrenceService;
