import {
  DEFAULT_CALENDAR_TIMEZONE,
  addCalendarDays,
  formatCompactIcsDateParts,
  getCalendarDatePartsInTimeZone,
  getZonedWallClockParts,
  normalizeIanaTimezone,
  resolveEffectiveTimezone,
} from "../lib/calendar-timezone";

export interface IcsEventInput {
  id: string;
  title: string;
  description?: string | null;
  startDate: Date | string;
  endDate: Date | string;
  allDay?: boolean;
  timezone?: string | null;
  preserveCalendarDate?: boolean;
  sourceDomain?: string | null;
  location?: string | null;
  meetingLink?: string | null;
  status?: string;
  recurrenceRule?: string | null;
  organizerEmail?: string | null;
  organizerName?: string | null;
}

export interface GenerateIcsOptions {
  calendarName?: string;
  tenantId?: string;
  timezone?: string;
  defaultTimezone?: string;
}

function stripInternalMeta(text?: string | null): string {
  if (!text) return "";
  return text.replace(/\r?\n?<!--META:[\s\S]*?-->\r?\n?/g, "").trim();
}

function stripControlChars(value?: string | null): string {
  if (!value) return "";
  return String(value).replace(/[\u0000-\u001F\u007F]/g, "");
}

function sanitizeIcsParamValue(value?: string | null): string {
  const clean = stripControlChars(value)
    .replace(/[\r\n";:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  return `"${clean}"`;
}

function sanitizeIcsUri(url?: string | null): string {
  if (!url) return "";
  const clean = stripControlChars(url).replace(/[\r\n]/g, "").trim();
  if (!clean) return "";
  try {
    const parsed = new URL(clean);
    if (!["http:", "https:", "mailto:", "webcal:"].includes(parsed.protocol.toLowerCase())) {
      return "";
    }
    return clean;
  } catch {
    return "";
  }
}

function sanitizeIcsRrule(rule?: string | null): string {
  if (!rule) return "";
  const clean = stripControlChars(rule).replace(/[\r\n]/g, "").trim().replace(/^RRULE:/i, "");
  if (!clean) return "";
  const rrulePattern =
    /^FREQ=(?:SECONDLY|MINUTELY|HOURLY|DAILY|WEEKLY|MONTHLY|YEARLY)(?:;[A-Z0-9-]+=[A-Z0-9,+_-]+)*$/i;
  if (!rrulePattern.test(clean)) {
    return "";
  }
  return clean.toUpperCase();
}

function sanitizeIcsEmail(email?: string | null): string {
  if (!email) return "";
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
function foldIcsLine(line: string): string {
  const cleanLine = line.replace(/\r|\n/g, "");
  if (Buffer.byteLength(cleanLine, "utf8") <= 75) {
    return cleanLine;
  }
  const chunks: string[] = [];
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
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) {
    chunks.push(current);
  }
  return chunks.join("\r\n");
}

function isDateOnlyUtcProjection(ev: any): boolean {
  if (ev?.preserveCalendarDate === true) return true;
  if (typeof ev?.id === "string" && /^(holiday|leave|todo|bday|anniv)-/.test(ev.id)) {
    return true;
  }
  if (
    typeof ev?.sourceDomain === "string" &&
    ["holiday", "leave", "birthday", "anniversary"].includes(ev.sourceDomain.toLowerCase())
  ) {
    return true;
  }
  return false;
}

/**
 * Computes inclusive calendar start/end date parts and exclusive RFC 5545 DTEND parts
 * without shifting local-midnight or UTC-negative zoned all-day events backwards or
 * doubling single-day spans.
 */
function resolveAllDayIcsDateBounds(
  start: Date,
  end: Date,
  eventTimeZone: string,
  preserveUtcDate: boolean
): { dtStart: string; dtEndExclusive: string } {
  const startParts = getCalendarDatePartsInTimeZone(start, eventTimeZone, preserveUtcDate);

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
      : getZonedWallClockParts(end, eventTimeZone);
    if (endWall.hour === 0 && endWall.minute === 0 && endWall.second === 0) {
      effectiveEnd = new Date(end.getTime() - 1);
    }
  }

  let endParts = getCalendarDatePartsInTimeZone(effectiveEnd, eventTimeZone, preserveUtcDate);
  const startKey = formatCompactIcsDateParts(startParts);
  const endKey = formatCompactIcsDateParts(endParts);
  if (endKey < startKey) {
    endParts = startParts;
  }

  const exclusiveEndParts = addCalendarDays(endParts.year, endParts.month, endParts.day, 1);
  return {
    dtStart: formatCompactIcsDateParts(startParts),
    dtEndExclusive: formatCompactIcsDateParts(exclusiveEndParts),
  };
}

export class CalendarExportService {
  /**
   * Formats a Date object to RFC 5545 iCalendar UTC date-time string: YYYYMMDDTHHMMSSZ
   */
  private static formatDateTimeUtc(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      date.getUTCFullYear() +
      pad(date.getUTCMonth() + 1) +
      pad(date.getUTCDate()) +
      "T" +
      pad(date.getUTCHours()) +
      pad(date.getUTCMinutes()) +
      pad(date.getUTCSeconds()) +
      "Z"
    );
  }

  /**
   * Escapes special characters according to RFC 5545 section 3.3.11 and strips
   * unsafe ASCII control characters so CRLF/property injection is impossible.
   */
  private static escapeText(text?: string | null): string {
    if (!text) return "";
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
  public static generateIcs(
    events: any[],
    calendarTitleOrOptions: string | GenerateIcsOptions = "MasterHRMS Calendar"
  ): string {
    const opts: GenerateIcsOptions =
      typeof calendarTitleOrOptions === "string"
        ? { calendarName: calendarTitleOrOptions }
        : calendarTitleOrOptions || {};
    const calendarTitle = opts.calendarName || "MasterHRMS Calendar";
    const firstEventTz = Array.isArray(events)
      ? events.find((e) => e?.timezone)?.timezone
      : undefined;
    const calendarTimezone = resolveEffectiveTimezone(
      opts.timezone,
      opts.defaultTimezone || firstEventTz,
      DEFAULT_CALENDAR_TIMEZONE
    );

    const nowUtc = this.formatDateTimeUtc(new Date());

    const lines: string[] = [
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
      if (isNaN(start.getTime())) continue;
      const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
      const end =
        rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= start.getTime()
          ? rawEnd
          : ev.allDay
            ? start
            : new Date(start.getTime() + 3600000);

      const evTz = resolveEffectiveTimezone(ev.timezone, calendarTimezone, DEFAULT_CALENDAR_TIMEZONE);
      const preserveUtc = isDateOnlyUtcProjection(ev);

      lines.push("BEGIN:VEVENT");
      const safeUid = stripControlChars(ev.id).replace(/[^a-zA-Z0-9._:@-]/g, "_") || "event";
      lines.push(`UID:${safeUid}@masterhrms.com`);
      lines.push(`DTSTAMP:${nowUtc}`);

      if (ev.allDay) {
        const { dtStart, dtEndExclusive } = resolveAllDayIcsDateBounds(start, end, evTz, preserveUtc);
        lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
        lines.push(`DTEND;VALUE=DATE:${dtEndExclusive}`);
      } else {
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
      } else if (ev.status === "tentative") {
        lines.push("STATUS:TENTATIVE");
      } else {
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
  private static formatGoogleCsvDate(date: Date, timeZone: string, preserveUtcDate: boolean = false): string {
    const parts = getCalendarDatePartsInTimeZone(date, timeZone, preserveUtcDate);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(parts.month)}/${pad(parts.day)}/${parts.year}`;
  }

  /**
   * Formats a Date as hh:mm AM/PM in the target IANA timezone for Google Calendar CSV import.
   */
  private static formatGoogleCsvTime(date: Date, timeZone: string): string {
    const parts = getZonedWallClockParts(date, timeZone);
    const pad = (n: number) => String(n).padStart(2, "0");
    const h24 = parts.hour;
    const ampm = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${pad(h12)}:${pad(parts.minute)} ${ampm}`;
  }

  private static escapeCsvCell(value?: string | number | null): string {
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
  public static generateGoogleCsv(
    events: any[],
    options?: string | { timezone?: string; defaultTimezone?: string }
  ): string {
    const defaultTz =
      typeof options === "string"
        ? normalizeIanaTimezone(options, DEFAULT_CALENDAR_TIMEZONE)
        : resolveEffectiveTimezone(options?.timezone, options?.defaultTimezone, DEFAULT_CALENDAR_TIMEZONE);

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
    const rows: string[] = [header.join(",")];

    for (const ev of events) {
      const start = new Date(ev.startDate);
      if (isNaN(start.getTime())) continue;
      const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
      const end =
        rawEnd && !isNaN(rawEnd.getTime()) && rawEnd.getTime() >= start.getTime()
          ? rawEnd
          : ev.allDay
            ? start
            : new Date(start.getTime() + 3600000);

      const allDay = Boolean(ev.allDay);
      const evTz = resolveEffectiveTimezone(ev.timezone, defaultTz, DEFAULT_CALENDAR_TIMEZONE);
      const preserveUtc = allDay && isDateOnlyUtcProjection(ev);
      const cleanDesc = stripInternalMeta(ev.description);
      const descriptionParts = [cleanDesc, ev.meetingLink ? `Meeting Link: ${ev.meetingLink}` : ""]
        .filter(Boolean)
        .join("\n");

      rows.push(
        [
          this.escapeCsvCell(ev.title),
          this.escapeCsvCell(this.formatGoogleCsvDate(start, evTz, preserveUtc)),
          this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(start, evTz)),
          this.escapeCsvCell(this.formatGoogleCsvDate(end, evTz, preserveUtc)),
          this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(end, evTz)),
          allDay ? "True" : "False",
          this.escapeCsvCell(descriptionParts),
          this.escapeCsvCell(ev.location || ev.room?.name || ""),
          ev.visibility === "private" ? "True" : "False",
        ].join(",")
      );
    }

    return rows.join("\r\n");
  }
}
