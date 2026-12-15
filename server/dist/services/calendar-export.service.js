"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CalendarExportService = void 0;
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
     * Formats a Date object to RFC 5545 date string for all-day events: YYYYMMDD
     */
    static formatDateOnly(date) {
        const pad = (n) => String(n).padStart(2, "0");
        return date.getUTCFullYear() + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate());
    }
    /**
     * Escapes special characters according to RFC 5545 section 3.3.11
     */
    static escapeText(text) {
        if (!text)
            return "";
        return text
            .replace(/\\/g, "\\\\")
            .replace(/;/g, "\\;")
            .replace(/,/g, "\\,")
            .replace(/\r\n|\n|\r/g, "\\n");
    }
    /**
     * Generates a complete RFC 5545 iCalendar (.ics) string for a list of events
     */
    static generateIcs(events, calendarTitleOrOptions = "MasterHRMS Calendar") {
        const calendarTitle = typeof calendarTitleOrOptions === "string"
            ? calendarTitleOrOptions
            : calendarTitleOrOptions?.calendarName || "MasterHRMS Calendar";
        const nowUtc = this.formatDateTimeUtc(new Date());
        const lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//MasterHRMS//SaaS Calendar 2.0//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            `X-WR-CALNAME:${this.escapeText(calendarTitle)}`,
            "X-WR-TIMEZONE:Asia/Kolkata",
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
            lines.push("BEGIN:VEVENT");
            lines.push(`UID:${ev.id}@masterhrms.com`);
            lines.push(`DTSTAMP:${nowUtc}`);
            if (ev.allDay) {
                lines.push(`DTSTART;VALUE=DATE:${this.formatDateOnly(start)}`);
                // For iCal all-day events, DTEND is exclusive (next day)
                const nextDay = new Date(end.getTime() + 86400000);
                lines.push(`DTEND;VALUE=DATE:${this.formatDateOnly(nextDay)}`);
            }
            else {
                lines.push(`DTSTART:${this.formatDateTimeUtc(start)}`);
                lines.push(`DTEND:${this.formatDateTimeUtc(end)}`);
            }
            lines.push(`SUMMARY:${this.escapeText(ev.title)}`);
            if (ev.description) {
                lines.push(`DESCRIPTION:${this.escapeText(ev.description)}`);
            }
            if (ev.location) {
                lines.push(`LOCATION:${this.escapeText(ev.location)}`);
            }
            if (ev.meetingLink) {
                lines.push(`URL:${ev.meetingLink}`);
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
            if (ev.recurrenceRule) {
                lines.push(`RRULE:${ev.recurrenceRule}`);
            }
            if (ev.organizerEmail) {
                const orgName = ev.organizerName ? `CN=${this.escapeText(ev.organizerName)}:` : "";
                lines.push(`ORGANIZER;${orgName}MAILTO:${ev.organizerEmail}`);
            }
            lines.push("END:VEVENT");
        }
        lines.push("END:VCALENDAR");
        return lines.join("\r\n");
    }
    /**
     * Formats a Date as MM/DD/YYYY in UTC for Google Calendar CSV import.
     */
    static formatGoogleCsvDate(date) {
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())}/${date.getUTCFullYear()}`;
    }
    /**
     * Formats a Date as hh:mm AM/PM in UTC for Google Calendar CSV import.
     */
    static formatGoogleCsvTime(date) {
        const pad = (n) => String(n).padStart(2, "0");
        const h24 = date.getUTCHours();
        const ampm = h24 >= 12 ? "PM" : "AM";
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        return `${pad(h12)}:${pad(date.getUTCMinutes())} ${ampm}`;
    }
    static escapeCsvCell(value) {
        const raw = String(value ?? "");
        return `"${raw.replace(/"/g, '""')}"`;
    }
    /**
     * Generates a Google Calendar compatible CSV (Subject,Start Date,Start Time,End Date,End Time,All Day Event,Description,Location,Private).
     */
    static generateGoogleCsv(events) {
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
            const descriptionParts = [ev.description, ev.meetingLink ? `Meeting Link: ${ev.meetingLink}` : ""]
                .filter(Boolean)
                .join("\n");
            rows.push([
                this.escapeCsvCell(ev.title),
                this.escapeCsvCell(this.formatGoogleCsvDate(start)),
                this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(start)),
                this.escapeCsvCell(this.formatGoogleCsvDate(end)),
                this.escapeCsvCell(allDay ? "" : this.formatGoogleCsvTime(end)),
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
