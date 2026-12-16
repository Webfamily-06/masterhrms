import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  formatDateKeyInTimeZone,
  getTimeZoneOffsetMs,
  getZonedWallClockParts,
  isValidIanaTimezone,
  normalizeIanaTimezone,
  resolveEffectiveTimezone,
  zonedWallClockToUtcDate,
  zonedWallClockToUtcIso,
} from "../lib/calendar-timezone";
import { CalendarRecurrenceService } from "../services/calendar-recurrence.service";
import { CalendarExportService } from "../services/calendar-export.service";
import {
  BookingConferencingService,
  InMemoryBookingConferencingStore,
} from "../services/booking-conferencing.service";

describe("Calendar P1 Stage A — Timezone, DST Recurrence, Exception Matching, ICS Export & Booking Defaults", () => {
  describe("1-4 & 7. IANA Timezone Validation & Wall-Clock Conversions", () => {
    it("handles Asia/Kolkata (+05:30) wall-clock conversions accurately", () => {
      const utc = zonedWallClockToUtcDate(2026, 12, 16, 9, 30, 0, 0, "Asia/Kolkata");
      expect(utc.toISOString()).toBe("2026-12-16T04:00:00.000Z");

      const earlyMorning = zonedWallClockToUtcDate(2026, 12, 16, 1, 15, 0, 0, "Asia/Kolkata");
      expect(earlyMorning.toISOString()).toBe("2026-12-15T19:45:00.000Z");

      const parts = getZonedWallClockParts(earlyMorning, "Asia/Kolkata");
      expect(parts).toMatchObject({ year: 2026, month: 12, day: 16, hour: 1, minute: 15 });
      expect(formatDateKeyInTimeZone(earlyMorning, "Asia/Kolkata")).toBe("2026-12-16");
      expect(getTimeZoneOffsetMs(utc, "Asia/Kolkata")).toBe(19800000);
    });

    it("handles UTC wall-clock conversions accurately", () => {
      const utcIso = zonedWallClockToUtcIso(2026, 6, 15, 14 * 60 + 45, "UTC");
      expect(utcIso).toBe("2026-06-15T14:45:00.000Z");
      const parts = getZonedWallClockParts(new Date(utcIso), "UTC");
      expect(parts).toMatchObject({ year: 2026, month: 6, day: 15, hour: 14, minute: 45 });
      expect(getTimeZoneOffsetMs(new Date(utcIso), "UTC")).toBe(0);
    });

    it("handles America/New_York across both Spring-Forward (2026-03-08) and Fall-Back (2026-11-01) DST transitions", () => {
      // Before Spring-Forward: EST = UTC-5
      const winterMorning = zonedWallClockToUtcDate(2026, 3, 7, 9, 0, 0, 0, "America/New_York");
      expect(winterMorning.toISOString()).toBe("2026-03-07T14:00:00.000Z");

      // After Spring-Forward: EDT = UTC-4
      const summerMorning = zonedWallClockToUtcDate(2026, 3, 8, 9, 0, 0, 0, "America/New_York");
      expect(summerMorning.toISOString()).toBe("2026-03-08T13:00:00.000Z");
      expect(getZonedWallClockParts(summerMorning, "America/New_York")).toMatchObject({
        year: 2026,
        month: 3,
        day: 8,
        hour: 9,
        minute: 0,
      });

      // Skipped spring-forward 02:30 AM advances cleanly into 03:30 EDT instead of stalling/looping
      const springGap = zonedWallClockToUtcDate(2026, 3, 8, 2, 30, 0, 0, "America/New_York");
      expect(getZonedWallClockParts(springGap, "America/New_York")).toMatchObject({
        year: 2026,
        month: 3,
        day: 8,
        hour: 3,
        minute: 30,
      });

      // Fall-Back day 2026-11-01 09:00 AM is EST = UTC-5
      const fallMorning = zonedWallClockToUtcDate(2026, 11, 1, 9, 0, 0, 0, "America/New_York");
      expect(fallMorning.toISOString()).toBe("2026-11-01T14:00:00.000Z");
      expect(getZonedWallClockParts(fallMorning, "America/New_York")).toMatchObject({
        year: 2026,
        month: 11,
        day: 1,
        hour: 9,
        minute: 0,
      });
    });

    it("handles America/Los_Angeles (-08:00 PST / -07:00 PDT) conversions and late-evening day boundaries", () => {
      // 20:00 PST on Dec 15 = 04:00Z Dec 16 (next UTC day!)
      const pstEvening = zonedWallClockToUtcDate(2026, 12, 15, 20, 0, 0, 0, "America/Los_Angeles");
      expect(pstEvening.toISOString()).toBe("2026-12-16T04:00:00.000Z");
      expect(formatDateKeyInTimeZone(pstEvening, "America/Los_Angeles")).toBe("2026-12-15");

      // PDT summer 09:00 AM = 16:00Z
      const pdtMorning = zonedWallClockToUtcDate(2026, 7, 10, 9, 0, 0, 0, "America/Los_Angeles");
      expect(pdtMorning.toISOString()).toBe("2026-07-10T16:00:00.000Z");
    });

    it("rejects invalid IANA timezones cleanly and falls back without crashing", () => {
      expect(isValidIanaTimezone("Asia/Kolkata")).toBe(true);
      expect(isValidIanaTimezone("America/New_York")).toBe(true);
      expect(isValidIanaTimezone("UTC")).toBe(true);

      expect(isValidIanaTimezone("")).toBe(false);
      expect(isValidIanaTimezone("Mars/Olympus_Mons")).toBe(false);
      expect(isValidIanaTimezone("Invalid/Zone")).toBe(false);
      expect(isValidIanaTimezone("+05:30")).toBe(false);
      expect(isValidIanaTimezone(null)).toBe(false);

      expect(normalizeIanaTimezone("Not/A_Zone", "America/New_York")).toBe("America/New_York");
      expect(normalizeIanaTimezone("Bad/Zone", "Also/Bad")).toBe("UTC");
      expect(resolveEffectiveTimezone("Bad/Zone", "Europe/London")).toBe("Europe/London");
      expect(resolveEffectiveTimezone(undefined, undefined)).toBe(DEFAULT_CALENDAR_TIMEZONE);
    });
  });

  describe("5, 6 & 8. DST Recurrence, Monthly/Yearly Boundaries & Exception Matching", () => {
    it("preserves 09:00 AM America/New_York local wall-clock time across Spring-Forward DST in expandSeries & previewOccurrences", () => {
      // Weekly Monday 09:00 AM America/New_York from 2026-03-02 (EST, 14:00Z) across DST on 2026-03-08 -> 2026-03-09 (EDT, 13:00Z)
      const series = {
        id: "series-dst-ny",
        title: "NY Weekly Sync",
        description: "Standup<!--META:{\"shares\":[]}-->",
        startDate: new Date("2026-03-02T14:00:00.000Z"), // 09:00 EST
        endDate: new Date("2026-03-02T15:00:00.000Z"),   // 10:00 EST
        allDay: false,
        category: "Meetings",
        status: "confirmed",
        visibility: "team",
        timezone: "America/New_York",
        recurrenceRule: "FREQ=WEEKLY;COUNT=5",
      };

      const occs = CalendarRecurrenceService.expandSeries(
        series,
        new Date("2026-03-01T00:00:00.000Z"),
        new Date("2026-04-05T23:59:59.000Z"),
        []
      );

      expect(occs).toHaveLength(5);
      // Pre-DST: March 2 = 14:00Z (09:00 EST)
      expect(occs[0].startDate).toBe("2026-03-02T14:00:00.000Z");
      // Post-DST: March 9, 16, 23, 30 = 13:00Z (still 09:00 EDT!)
      expect(occs[1].startDate).toBe("2026-03-09T13:00:00.000Z");
      expect(occs[2].startDate).toBe("2026-03-16T13:00:00.000Z");
      expect(occs[3].startDate).toBe("2026-03-23T13:00:00.000Z");
      expect(occs[4].startDate).toBe("2026-03-30T13:00:00.000Z");

      for (const occ of occs) {
        const wall = getZonedWallClockParts(new Date(occ.startDate), "America/New_York");
        expect(wall.hour).toBe(9);
        expect(wall.minute).toBe(0);
        // Also verify internal META comment never leaks
        expect(occ.description).toBe("Standup");
      }

      // previewOccurrences matches identically
      const preview = CalendarRecurrenceService.previewOccurrences({
        startDate: series.startDate,
        endDate: series.endDate,
        recurrenceRule: series.recurrenceRule,
        timezone: "America/New_York",
        count: 5,
      });
      expect(preview.map((p) => p.startDate)).toEqual(occs.map((o) => o.startDate));
    });

    it("clamps Monthly (Jan 31 -> Feb 28 -> Mar 31) and Yearly (Feb 29 -> Feb 28 -> Feb 29) boundaries cleanly in target TZ", () => {
      // Monthly on the 31st in Asia/Kolkata (09:30 IST = 04:00Z)
      const monthly = CalendarRecurrenceService.previewOccurrences({
        startDate: new Date("2026-01-31T04:00:00.000Z"),
        recurrenceRule: "FREQ=MONTHLY;COUNT=4",
        timezone: "Asia/Kolkata",
        count: 4,
      });
      expect(monthly.map((m) => formatDateKeyInTimeZone(new Date(m.startDate), "Asia/Kolkata"))).toEqual([
        "2026-01-31",
        "2026-02-28",
        "2026-03-31",
        "2026-04-30",
      ]);

      // Yearly on Feb 29 leap year in America/New_York (09:00 EST = 14:00Z)
      const yearly = CalendarRecurrenceService.previewOccurrences({
        startDate: new Date("2024-02-29T14:00:00.000Z"),
        recurrenceRule: "FREQ=YEARLY;COUNT=5",
        timezone: "America/New_York",
        count: 5,
      });
      expect(yearly.map((y) => formatDateKeyInTimeZone(new Date(y.startDate), "America/New_York"))).toEqual([
        "2024-02-29",
        "2025-02-28",
        "2026-02-28",
        "2027-02-28",
        "2028-02-29",
      ]);
      // Ensure 09:00 wall-clock stays 09:00 EST across all 5 years
      for (const item of yearly) {
        const parts = getZonedWallClockParts(new Date(item.startDate), "America/New_York");
        expect(parts.hour).toBe(9);
        expect(parts.minute).toBe(0);
      }
    });

    it("attaches modified/cancelled exceptions cleanly (exact ISO and local calendar date fallback) without duplicates", () => {
      const series = {
        id: "series-exc-test",
        title: "Daily Review",
        description: "Base desc",
        startDate: new Date("2026-03-06T14:00:00.000Z"), // Mar 6 09:00 EST
        endDate: new Date("2026-03-06T14:30:00.000Z"),
        allDay: false,
        category: "Meetings",
        status: "confirmed",
        visibility: "team",
        timezone: "America/New_York",
        recurrenceRule: "FREQ=DAILY;COUNT=5",
      };

      const exceptions = [
        // Exact match on Mar 9 (post-DST 13:00Z)
        {
          id: "exc-mar9",
          recurringSeriesId: "series-exc-test",
          originalStartTime: new Date("2026-03-09T13:00:00.000Z"),
          title: "Daily Review (Rescheduled)",
          startDate: new Date("2026-03-09T15:00:00.000Z"),
          endDate: new Date("2026-03-09T15:30:00.000Z"),
          status: "confirmed",
          description: "Custom exc<!--META:{\"shares\":[]}-->",
        },
        // Pre-DST-bug legacy exception on Mar 10 stored with 14:00Z instead of 13:00Z (same local NY date 2026-03-10!)
        {
          id: "exc-mar10-legacy",
          recurringSeriesId: "series-exc-test",
          originalStartTime: new Date("2026-03-10T14:00:00.000Z"),
          title: "Cancelled Mar 10",
          startDate: new Date("2026-03-10T14:00:00.000Z"),
          endDate: new Date("2026-03-10T14:30:00.000Z"),
          status: "cancelled",
        },
        // Duplicate exception record referencing same date should never match twice
        {
          id: "exc-mar9",
          recurringSeriesId: "series-exc-test",
          originalStartTime: new Date("2026-03-09T13:00:00.000Z"),
          title: "Daily Review (Rescheduled)",
          status: "confirmed",
        },
      ];

      const expanded = CalendarRecurrenceService.expandSeries(
        series,
        new Date("2026-03-06T00:00:00.000Z"),
        new Date("2026-03-12T23:59:59.000Z"),
        exceptions
      );

      expect(expanded).toHaveLength(5);
      const ids = expanded.map((e) => e.id);
      expect(new Set(ids).size).toBe(5); // Zero duplicate occurrence IDs
      const mar9 = expanded.find((e) => e.id === "exc-mar9");
      expect(mar9?.title).toBe("Daily Review (Rescheduled)");
      expect(mar9?.description).toBe("Custom exc");
      const mar10 = expanded.find((e) => e.id === "exc-mar10-legacy");
      expect(mar10?.status).toBe("cancelled");
    });

    it("GET /api/calendar/events never duplicates an in-window recurring exception row (route regression)", async () => {
      const tenantId = "tenant-stage-a";
      const userId = "user-stage-a";
      const seriesRow = {
        id: "master-1",
        tenantId,
        userId,
        title: "Weekly Standup",
        description: "Weekly notes",
        startDate: new Date("2026-12-07T04:00:00.000Z"), // Dec 7 09:30 IST
        endDate: new Date("2026-12-07T04:30:00.000Z"),
        allDay: false,
        category: "Meetings",
        location: "Room A",
        meetingLink: null,
        status: "confirmed",
        visibility: "organization",
        timezone: "Asia/Kolkata",
        cancelledAt: null,
        cancelledById: null,
        recurrenceRule: "FREQ=WEEKLY;COUNT=3",
        recurringSeriesId: null,
        originalStartTime: null,
        roomId: null,
        room: null,
        shares: [],
        reminders: [],
        user: { id: userId, email: "u@a.com", profile: { fullName: "Alice", avatarUrl: null } },
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z"),
      };
      const exceptionRow = {
        ...seriesRow,
        id: "exc-dec14",
        title: "Dec 14 Moved",
        recurrenceRule: null,
        recurringSeriesId: "master-1",
        originalStartTime: new Date("2026-12-14T04:00:00.000Z"),
        startDate: new Date("2026-12-14T06:00:00.000Z"),
        endDate: new Date("2026-12-14T06:30:00.000Z"),
      };

      const mockDb = {
        tenant: { findUnique: vi.fn(async () => ({ id: tenantId, timezone: "Asia/Kolkata" })) },
        userRoleAssignment: { findUnique: vi.fn(async () => null) },
        userPermissionOverride: { findMany: vi.fn(async () => []) },
        employee: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
        calendarEvent: {
          // Both master AND exception match the window query!
          findMany: vi.fn(async ({ where }: any) => {
            if (where?.recurringSeriesId?.in) return [exceptionRow];
            return [seriesRow, exceptionRow];
          }),
        },
        workspaceTodo: { findMany: vi.fn(async () => []) },
        leaveRequest: { findMany: vi.fn(async () => []) },
        holiday: { findMany: vi.fn(async () => []) },
      };

      vi.resetModules();
      vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
      vi.doMock("../middleware/auth", () => ({
        requireAuth: (req: any, _res: any, next: any) => {
          req.user = { userId, tenantId, roles: ["employee"], email: "u@a.com" };
          next();
        },
      }));
      vi.doMock("../middleware/tenant-context.middleware", () => ({
        resolveTenantContext: (_req: any, _res: any, next: any) => next(),
      }));

      const { calendarRouter } = await import("../routes/calendar.routes");
      const app = express();
      app.use(express.json());
      app.use("/api/calendar", calendarRouter);

      const srv = http.createServer(app);
      await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
      const port = (srv.address() as any).port;
      let status = 0;
      let body: any = null;
      try {
        const res = await fetch(
          `http://127.0.0.1:${port}/api/calendar/events?startDate=2026-12-01T00:00:00.000Z&endDate=2026-12-31T23:59:59.000Z`
        );
        status = res.status;
        body = await res.json();
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
      }

      expect(status).toBe(200);
      const list = body.data as any[];
      const matchingExceptions = list.filter((e) => e.id === "exc-dec14");
      expect(matchingExceptions).toHaveLength(1);
      expect(matchingExceptions[0].organizerName).toBe("Alice");
      expect(list.some((e) => e.id === "master-1")).toBe(false);
      expect(list.filter((e) => e.recurringSeriesId === "master-1")).toHaveLength(3);
    });
  });

  describe("9 & 10. CalendarExportService ICS & CSV All-Day / Negative Timezone Export", () => {
    it("exports multi-day all-day Asia/Kolkata and date-only Holiday events with exact VALUE=DATE & dynamic X-WR-TIMEZONE", () => {
      const ics = CalendarExportService.generateIcs(
        [
          {
            id: "offsite-ist",
            title: "Annual Offsite",
            description: "All teams<!--META:{\"shares\":[]}-->",
            // Dec 16 00:00 IST (Dec 15 18:30Z) to Dec 18 23:59:59 IST (Dec 18 18:29:59Z) -> 3 days (16, 17, 18 -> exclusive DTEND Dec 19)
            startDate: new Date("2026-12-15T18:30:00.000Z"),
            endDate: new Date("2026-12-18T18:29:59.999Z"),
            allDay: true,
            timezone: "Asia/Kolkata",
            status: "confirmed",
          },
          {
            id: "holiday-xmas",
            title: "Christmas Day",
            sourceDomain: "holiday",
            startDate: new Date("2026-12-25T00:00:00.000Z"),
            endDate: new Date("2026-12-25T00:00:00.000Z"),
            allDay: true,
          },
        ],
        { calendarName: "India HQ", timezone: "Asia/Kolkata" }
      );

      expect(ics).toContain("X-WR-TIMEZONE:Asia/Kolkata");
      expect(ics).toContain("DTSTART;VALUE=DATE:20261216");
      expect(ics).toContain("DTEND;VALUE=DATE:20261219");
      expect(ics).toContain("DTSTART;VALUE=DATE:20261225");
      expect(ics).toContain("DTEND;VALUE=DATE:20261226");
      expect(ics).not.toContain("<!--META:");
    });

    it("exports UTC-negative America/New_York single-day & multi-day all-day events without shifting/doubling, and formats Google CSV in event TZ", () => {
      const ics = CalendarExportService.generateIcs(
        [
          {
            id: "ny-single",
            title: "NY Company Day",
            // Dec 16 00:00 EST (Dec 16 05:00Z) to Dec 16 23:59:59 EST (Dec 17 04:59:59.999Z)
            startDate: new Date("2026-12-16T05:00:00.000Z"),
            endDate: new Date("2026-12-17T04:59:59.999Z"),
            allDay: true,
            timezone: "America/New_York",
          },
          {
            id: "ny-exclusive-end",
            title: "NY 2-Day Summit",
            // Encoded with exclusive next-day 00:00 EST end (Dec 18 05:00Z for Dec 16-17 summit)
            startDate: new Date("2026-12-16T05:00:00.000Z"),
            endDate: new Date("2026-12-18T05:00:00.000Z"),
            allDay: true,
            timezone: "America/New_York",
          },
        ],
        { calendarName: "NY Office", timezone: "America/New_York" }
      );

      expect(ics).toContain("X-WR-TIMEZONE:America/New_York");
      expect(ics).not.toContain("X-WR-TIMEZONE:Asia/Kolkata");
      // Single day Dec 16 -> DTEND must be Dec 17 (previously buggy code produced Dec 18!)
      expect(ics).toContain("UID:ny-single@masterhrms.com\r\n");
      expect(ics).toContain("DTSTART;VALUE=DATE:20261216\r\nDTEND;VALUE=DATE:20261217");
      // 2-day exclusive end Dec 18 00:00 EST -> inclusive Dec 16..17 -> exclusive DTEND Dec 18
      expect(ics).toContain("DTSTART;VALUE=DATE:20261216\r\nDTEND;VALUE=DATE:20261218");

      const csv = CalendarExportService.generateGoogleCsv(
        [
          {
            id: "la-meeting",
            title: "LA Design Review",
            startDate: new Date("2026-12-16T04:00:00.000Z"), // Dec 15 08:00 PM PST!
            endDate: new Date("2026-12-16T05:00:00.000Z"),   // Dec 15 09:00 PM PST!
            allDay: false,
            timezone: "America/Los_Angeles",
            visibility: "private",
          },
        ],
        { timezone: "America/Los_Angeles" }
      );

      expect(csv).toContain('"12/15/2026","08:00 PM","12/15/2026","09:00 PM",False');
    });
  });

  describe("11. BookingConferencingService Shared Timezone Utilities & Tenant Defaults", () => {
    let memStore: InMemoryBookingConferencingStore;

    beforeEach(() => {
      memStore = new InMemoryBookingConferencingStore();
      BookingConferencingService.setStore(memStore);
    });

    it("defaults booking type timezone to Tenant.timezone instead of UTC and validates invalid IANA timezones", async () => {
      memStore.setTenantTimezone("t-ny", "America/New_York");

      const created = await BookingConferencingService.saveBookingType("t-ny", {
        title: "15m Discovery",
        slug: "discovery-15",
        hostName: "Jordan",
        durationMinutes: 30,
        weeklyAvailability: {
          0: [{ start: "09:00", end: "11:00" }],
          1: [{ start: "09:00", end: "11:00" }],
        },
      });

      expect(created.timezone).toBe("America/New_York");

      await expect(
        BookingConferencingService.saveBookingType("t-ny", {
          title: "Bad TZ",
          slug: "bad-tz",
          hostName: "Jordan",
          timezone: "Mars/Phobos",
        })
      ).rejects.toMatchObject({ code: "INVALID_TIMEZONE", statusCode: 400 });

      // Generate slots on DST Sunday March 8 in America/New_York (09:00 EDT = 13:00Z)
      const slots = await BookingConferencingService.computeAvailableSlots("t-ny", "discovery-15", "2026-03-08");
      expect(slots.timezone).toBe("America/New_York");
      expect(slots.slots[0]?.startIso).toBe("2026-03-08T13:00:00.000Z");
    });

    it("includes bookingType.timezone in generated appointment ICS invitation", async () => {
      memStore.setTenantTimezone("t-lon", "Europe/London");
      await BookingConferencingService.saveBookingType("t-lon", {
        title: "London HR Intro",
        slug: "london-intro",
        hostName: "Emma",
        durationMinutes: 30,
        weeklyAvailability: {
          3: [{ start: "09:00", end: "11:00" }],
        },
      });

      // July 8, 2026 is Wednesday in BST (UTC+1) -> 09:00 BST = 08:00Z
      const result = await BookingConferencingService.bookAppointment("t-lon", "london-intro", {
        dateYmd: "2026-07-08",
        startTime: "09:00",
        inviteeName: "Sam",
        inviteeEmail: "sam@example.com",
      });

      expect(result.booking.startIso).toBe("2026-07-08T08:00:00.000Z");
      expect(result.ics).toContain("X-WR-TIMEZONE:Europe/London");
      expect(result.ics).toContain("DTSTART:20260708T080000Z");
    });
  });
});
