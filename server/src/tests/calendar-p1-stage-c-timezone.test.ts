import { describe, expect, it, vi, beforeEach } from "vitest";
import { formatScheduleForTimeZone } from "../services/calendar-reminder.scheduler";

describe("Calendar P1 Stage C — Test Matrix F: Timezone Formatting & Recurring DST Reminders", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("formats schedule strings accurately across Asia/Kolkata, UTC, America/New_York, and America/Los_Angeles without OS timezone leakage", () => {
    // 2026-06-15 14:00:00Z
    const utcInstant = new Date("2026-06-15T14:00:00.000Z");
    const utcEnd = new Date("2026-06-15T15:00:00.000Z");

    const istFmt = formatScheduleForTimeZone(utcInstant, utcEnd, false, "Asia/Kolkata", null, 15);
    expect(istFmt.effectiveTimeZone).toBe("Asia/Kolkata");
    expect(istFmt.eventStartTime).toContain("07:30 PM");

    const utcFmt = formatScheduleForTimeZone(utcInstant, utcEnd, false, "UTC", null, 15);
    expect(utcFmt.effectiveTimeZone).toBe("UTC");
    expect(utcFmt.eventStartTime).toContain("02:00 PM UTC");

    const nySummer = formatScheduleForTimeZone(utcInstant, utcEnd, false, "America/New_York", null, 15);
    expect(nySummer.eventStartTime).toContain("10:00 AM EDT");

    const laSummer = formatScheduleForTimeZone(utcInstant, utcEnd, false, "America/Los_Angeles", null, 15);
    expect(laSummer.eventStartTime).toContain("07:00 AM PDT");
  });

  it("fires recurring master reminders across DST Spring-Forward and Fall-Back transitions preserving local wall-clock trigger and unique occurrence identities", async () => {
    // Master event starts Sun Mar 1 2026 at 09:00 America/New_York (14:00:00Z EST)
    // Occurrence 1 (Mar 1): 09:00 EST = 14:00Z -> reminder (15m before) due at 13:45Z
    // Occurrence 2 (Mar 8, Spring-Forward DST!): 09:00 EDT = 13:00Z -> reminder due at 12:45Z (NOT 13:45Z!)
    const reminders = [
      {
        id: "rem-dst-weekly",
        eventId: "master-ny",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: new Date("2026-03-01T12:00:00Z"),
        event: {
          id: "master-ny",
          tenantId: "tenant-ny",
          userId: "u-ny",
          title: "NY Weekly Ops",
          description: "",
          startDate: new Date("2026-03-01T14:00:00.000Z"),
          endDate: new Date("2026-03-01T15:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "America/New_York",
          recurrenceRule: "FREQ=WEEKLY;COUNT=3",
          recurringSeriesId: null,
          originalStartTime: null,
          shares: [],
          user: { id: "u-ny", email: "ny@a.com", profile: { fullName: "NY Lead" } },
        },
      },
      // Fall-Back DST master starting Nov 1 2026 09:00 EST (14:00Z)
      {
        id: "rem-fall-weekly",
        eventId: "master-fall",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: new Date("2026-10-25T12:00:00Z"),
        event: {
          id: "master-fall",
          tenantId: "tenant-ny",
          userId: "u-ny",
          title: "Fall Standup",
          description: "",
          startDate: new Date("2026-10-25T13:00:00.000Z"), // 09:00 EDT
          endDate: new Date("2026-10-25T14:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "America/New_York",
          recurrenceRule: "FREQ=WEEKLY;COUNT=2",
          recurringSeriesId: null,
          originalStartTime: null,
          shares: [],
          user: { id: "u-ny", email: "ny@a.com", profile: { fullName: "NY Lead" } },
        },
      },
    ];

    const sentMeta: any[] = [];
    const mockPrisma: any = {
      tenant: { findMany: vi.fn(async () => [{ id: "tenant-ny", timezone: "UTC" }]) },
      userRole: { findMany: vi.fn(async () => []) },
      calendarEvent: { findMany: vi.fn(async () => []), update: vi.fn(async () => ({})) },
      calendarEventReminder: {
        findMany: vi.fn(async ({ where }: any = {}) =>
          reminders
            .filter((r) => {
              if (where?.status === "processing") return r.status === "processing";
              if (where?.status?.in) return where.status.in.includes(r.status);
              return true;
            })
            .map((r) => ({ ...r }))
        ),
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const r of reminders) {
            if (where?.id && r.id !== where.id) continue;
            if (where?.status && typeof where.status === "string" && r.status !== where.status) continue;
            if (where?.status?.in && !where.status.in.includes(r.status)) continue;
            Object.assign(r, data);
            count++;
          }
          return { count };
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const r = reminders.find((x) => x.id === where.id)!;
          Object.assign(r, data);
          return r;
        }),
      },
      notification: { findMany: vi.fn(async () => []), create: vi.fn(async () => ({ id: "n" })) },
    };
    mockPrisma.$transaction = vi.fn(async (cb: any) => cb(mockPrisma));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: {
        createNotification: vi.fn(async ({ message, metadata }: any) => {
          sentMeta.push({ message, ...metadata });
          return { id: `ntf-${sentMeta.length}` };
        }),
      },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: vi.fn(async () => {}) },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: vi.fn(async () => ({ success: true })),
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    // 1. Mar 1 13:46Z -> Occurrence #1 due (13:45Z = 08:45 EST); re-arms master cleanly to pending!
    const runMar1 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-03-01T13:46:00.000Z"),
    });
    expect(runMar1.dispatchedCount).toBe(1);
    expect(reminders[0].status).toBe("pending"); // Re-armed for Occurrence #2!
    expect(sentMeta[0].occurrenceKey).toBe("master-ny:2026-03-01T14:00:00.000Z");
    expect(sentMeta[0].message).toContain("09:00 AM EST");

    // 2. Mar 8 12:46Z (Spring-Forward EDT!) -> Fires at 12:45Z (15m before 13:00Z = 09:00 EDT)!
    const runMar8 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-03-08T12:46:00.000Z"),
    });
    expect(runMar8.dispatchedCount).toBe(1);
    expect(reminders[0].status).toBe("pending"); // Still 1 occurrence left (Mar 15)
    expect(sentMeta[1].occurrenceKey).toBe("master-ny:2026-03-08T13:00:00.000Z");
    expect(sentMeta[1].message).toContain("09:00 AM EDT");

    // 3. Mar 15 12:46Z -> Final occurrence (COUNT=3 reached) marks series terminal dispatched!
    const runMar15 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-03-15T12:46:00.000Z"),
    });
    expect(runMar15.dispatchedCount).toBe(1);
    expect(reminders[0].status).toBe("dispatched");
    expect(sentMeta[2].occurrenceKey).toBe("master-ny:2026-03-15T13:00:00.000Z");

    // 4. Fall-Back transition: Oct 25 (12:46Z) -> Nov 1 (13:46Z EST, NOT 12:46Z!)
    const runOct25 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-10-25T12:46:00.000Z"),
    });
    expect(runOct25.dispatchedCount).toBe(1);
    expect(sentMeta[3].message).toContain("09:00 AM EDT");

    // At 12:46Z Nov 1 (08:46 EDT before 13:45Z trigger) it MUST NOT fire early!
    const tooEarlyNov1 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-11-01T12:46:00.000Z"),
    });
    expect(tooEarlyNov1.dispatchedCount).toBe(0);

    // At 13:46Z Nov 1 (08:46 EST, 15m before 09:00 EST = 14:00Z) it fires accurately!
    const onTimeNov1 = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-11-01T13:46:00.000Z"),
    });
    expect(onTimeNov1.dispatchedCount).toBe(1);
    expect(sentMeta[4].message).toContain("09:00 AM EST");
    expect(reminders[1].status).toBe("dispatched");

    // 5. Rescheduled single event across DST boundary (Feb EST 14:00Z -> Mar 9 EDT 13:00Z) fires at 12:45Z!
    reminders.push({
      id: "rem-resched-dst",
      eventId: "ev-resched-dst",
      minutesBefore: 15,
      channel: "in_app",
      status: "pending",
      retryCount: 0,
      maxRetries: 3,
      nextRetryAt: null,
      customScheduledAt: null,
      channelStatus: null,
      updatedAt: new Date("2026-03-01T12:00:00Z"),
      event: {
        id: "ev-resched-dst",
        tenantId: "tenant-ny",
        userId: "u-ny",
        title: "Rescheduled Across DST",
        description: "",
        startDate: new Date("2026-03-09T13:00:00.000Z"), // Moved to 09:00 AM EDT!
        endDate: new Date("2026-03-09T14:00:00.000Z"),
        allDay: false,
        category: "Meetings",
        status: "confirmed",
        timezone: "America/New_York",
        recurrenceRule: null,
        recurringSeriesId: null,
        originalStartTime: null,
        shares: [],
        user: { id: "u-ny", email: "ny@a.com", profile: { fullName: "NY Lead" } },
      },
    } as any);

    const runDstMove = await CalendarReminderScheduler.processDueReminders("tenant-ny", {
      now: new Date("2026-03-09T12:46:00.000Z"),
    });
    expect(runDstMove.dispatchedCount).toBe(1);
    expect(sentMeta[5].message).toContain("09:00 AM EDT");
  });
});
