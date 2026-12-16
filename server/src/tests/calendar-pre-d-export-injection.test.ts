import { describe, it, expect } from "vitest";
import { CalendarExportService } from "../services/calendar-export.service";

describe("CAL-DEF-003: ICS CRLF Injection & Google CSV Formula Neutralization", () => {
  it("neutralizes CRLF and VALARM property injection across SUMMARY, DESCRIPTION, LOCATION, URL, RRULE, and ORGANIZER", () => {
    const ics = CalendarExportService.generateIcs(
      [
        {
          id: "ev-inj-1\r\nBEGIN:VALARM",
          title: "Meeting\r\nATTENDEE:MAILTO:attacker@evil.com\r\nTRIGGER:-PT0M",
          description: "Line 1\nLine 2\r\nEND:VEVENT\r\nBEGIN:VALARM",
          location: "Room 1\r\nX-EVIL:1",
          meetingLink: "https://meet.example.com/abc\r\nBEGIN:VALARM\r\nACTION:DISPLAY",
          recurrenceRule: "FREQ=WEEKLY\r\nX-BAD:INJECT",
          organizerName: "Bob\r\nMAILTO:evil@evil.com;ROLE=REQ",
          organizerEmail: "alice@example.com\r\nCC:evil@evil.com",
          startDate: "2026-06-15T10:00:00.000Z",
          endDate: "2026-06-15T11:00:00.000Z",
          allDay: false,
        },
        {
          id: "ev-bad-scheme",
          title: "Unicode 🎉 会議",
          meetingLink: "javascript:alert(1)",
          recurrenceRule: "BADRULE;INJECT=1",
          organizerEmail: "not-an-email\r\nX-BAD:1",
          startDate: "2026-06-16T00:00:00.000Z",
          endDate: "2026-06-16T23:59:59.000Z",
          allDay: true,
        },
      ],
      { calendarName: "Test\r\nX-CAL:BAD", timezone: "UTC" }
    );

    // Zero injected VALARM / ATTENDEE / CC / X-BAD lines (note folded lines start with space)
    const rawLines = ics.split("\r\n");
    expect(rawLines.some((l) => /^BEGIN:VALARM/i.test(l))).toBe(false);
    expect(rawLines.some((l) => /^ATTENDEE:/i.test(l))).toBe(false);
    expect(rawLines.some((l) => /^X-BAD:/i.test(l))).toBe(false);
    expect(rawLines.some((l) => /^X-CAL:/i.test(l))).toBe(false);
    expect(ics).not.toContain("javascript:alert(1)");
    // Preserves escaped multiline descriptions as \\n per RFC 5545
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DESCRIPTION:Line 1\\nLine 2\\nEND:VEVENT\\nBEGIN:VALARM");
    expect(unfolded).toContain("SUMMARY:Unicode 🎉 会議");
  });

  it("neutralizes spreadsheet formula injection in Google CSV while preserving legitimate dates, commas, quotes, and Unicode", () => {
    const csv = CalendarExportService.generateGoogleCsv(
      [
        {
          id: "csv-1",
          title: '=HYPERLINK("http://evil.local","Click")',
          description: '+cmd|" /C calc"!A0',
          location: '-2+3@SUM(1,2)',
          startDate: "2026-06-15T10:00:00.000Z",
          endDate: "2026-06-15T11:00:00.000Z",
          allDay: false,
        },
        {
          id: "csv-2",
          title: '@SUM(A1:A2)',
          description: '\t=1+1',
          location: 'Building "A", Floor 3 — 東京',
          startDate: "2026-06-16T09:00:00.000Z",
          endDate: "2026-06-16T10:00:00.000Z",
          allDay: false,
        },
        {
          id: "csv-3",
          title: 'Normal Title',
          location: '\t=CMD()',
          startDate: "2026-06-17T09:00:00.000Z",
          endDate: "2026-06-17T10:00:00.000Z",
          allDay: false,
        },
      ],
      { timezone: "UTC" }
    );

    expect(csv).toContain(`"'=HYPERLINK(""http://evil.local"",""Click"")"`);
    expect(csv).toContain(`"'+cmd|"" /C calc""!A0"`);
    expect(csv).toContain(`"'-2+3@SUM(1,2)"`);
    expect(csv).toContain(`"'@SUM(A1:A2)"`);
    expect(csv).toContain(`"'=1+1"`);
    expect(csv).toContain(`"'\t=CMD()"`);
    expect(csv).toContain(`"Building ""A"", Floor 3 — 東京"`);
    expect(csv).toContain(`"06/15/2026"`);
    expect(csv).toContain(`"10:00 AM"`);
  });
});
