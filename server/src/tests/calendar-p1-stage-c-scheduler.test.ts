import { describe, expect, it, vi, beforeEach } from "vitest";
import { ManagedScheduler } from "../services/scheduler/managed-scheduler.service";

describe("Calendar P1 Stage C — Test Matrix A & G: FIFO Scheduling, No Starvation & Managed Scheduler Lifecycle", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.VERCEL;
    delete process.env.AWS_LAMBDA_FUNCTION_NAME;
  });

  it("processes oldest due reminders strictly FIFO in bounded batches without starvation, excludes cancelled & expires >24h rows", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const reminders = [
      // Future non-due item at head of array (must NOT starve due items!)
      {
        id: "rem-future",
        eventId: "ev-future",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-future",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Future Meeting",
          description: "",
          startDate: new Date("2026-12-25T12:00:00.000Z"),
          endDate: new Date("2026-12-25T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      // Cancelled event (must transition to failed & never fire)
      {
        id: "rem-cancelled",
        eventId: "ev-cancelled",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-cancelled",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Cancelled Call",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "cancelled",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      // Expired > 24h non-recurring event (must expire cleanly as EXPIRED_WINDOW)
      {
        id: "rem-expired",
        eventId: "ev-expired",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-expired",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Old Meeting",
          description: "",
          startDate: new Date("2026-12-18T10:00:00.000Z"),
          endDate: new Date("2026-12-18T11:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      // 4 due items out of order + equal tie-breaker on id
      {
        id: "rem-due-3b",
        eventId: "ev-3b",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-3b",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Due Tie B",
          description: "",
          startDate: new Date("2026-12-20T12:12:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      {
        id: "rem-due-3a",
        eventId: "ev-3a",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-3a",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Due Tie A",
          description: "",
          startDate: new Date("2026-12-20T12:12:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      {
        id: "rem-due-1",
        eventId: "ev-1",
        minutesBefore: 30,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-1",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Oldest Due",
          description: "",
          startDate: new Date("2026-12-20T11:50:00.000Z"),
          endDate: new Date("2026-12-20T12:50:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      {
        id: "rem-due-2",
        eventId: "ev-2",
        minutesBefore: 15,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-2",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Second Due",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
    ];

    const mockPrisma: any = {
      tenant: { findMany: vi.fn(async () => [{ id: "tenant-a", timezone: "UTC" }]) },
      userRole: { findMany: vi.fn(async () => []) },
      calendarEvent: {
        findMany: vi.fn(async () => []),
        update: vi.fn(async () => ({})),
      },
      calendarEventReminder: {
        findMany: vi.fn(async ({ where }: any = {}) =>
          reminders.filter((r) => {
            if (where?.status === "processing") return r.status === "processing";
            if (where?.status?.in) return where.status.in.includes(r.status);
            return true;
          })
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
      notification: { findMany: vi.fn(async () => []), create: vi.fn(async () => ({ id: "n-1" })) },
    };
    mockPrisma.$transaction = vi.fn(async (cb: any) => cb(mockPrisma));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: { createNotification: vi.fn(async () => ({ id: "notif-1" })) },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: vi.fn(async () => {}) },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: vi.fn(async () => ({ success: true })),
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    // Batch 1 (limit=2): MUST pick oldest due first (rem-due-1 then rem-due-2)
    const run1 = await CalendarReminderScheduler.processDueReminders("tenant-a", {
      now,
      batchSize: 2,
      maxPerTick: 2,
    });
    expect(run1.dispatchedCount).toBe(2);
    expect(run1.details.map((d) => d.reminderId)).toEqual(["rem-due-1", "rem-due-2"]);
    expect(reminders.find((r) => r.id === "rem-cancelled")?.status).toBe("failed");
    expect(reminders.find((r) => r.id === "rem-cancelled")?.lastError).toBe("Event cancelled");
    expect(reminders.find((r) => r.id === "rem-expired")?.status).toBe("failed");
    expect(reminders.find((r) => r.id === "rem-expired")?.lastError).toBe("EXPIRED_WINDOW");
    expect(run1.metrics.expiredCount).toBe(1);
    expect(run1.metrics.oldestDueAgeMs).toBe(40 * 60_000); // 12:00 - (11:50 - 30m = 11:20) = 40m

    // Batch 2 (limit=2): Continues deterministically by tie-breaker ID (rem-due-3a then rem-due-3b)
    const run2 = await CalendarReminderScheduler.processDueReminders("tenant-a", {
      now,
      batchSize: 2,
      maxPerTick: 2,
    });
    expect(run2.dispatchedCount).toBe(2);
    expect(run2.details.map((d) => d.reminderId)).toEqual(["rem-due-3a", "rem-due-3b"]);
    expect(reminders.find((r) => r.id === "rem-future")?.status).toBe("pending");
  });

  it("registers cleanly on ManagedSchedulerService without duplicate timers or serverless interval startup", async () => {
    const scheduler = new ManagedScheduler();

    vi.resetModules();
    vi.doMock("../services/scheduler/managed-scheduler.service", async (importOriginal) => {
      const actual: any = await importOriginal();
      return {
        ...actual,
        ManagedSchedulerService: scheduler,
      };
    });

    const {
      CalendarReminderScheduler,
      CALENDAR_REMINDERS_JOB_KEY,
      registerCalendarReminderSchedule,
    } = await import("../services/calendar-reminder.scheduler");

    CalendarReminderScheduler.resetHealthForTest();
    vi.spyOn(CalendarReminderScheduler, "runScheduledTick").mockResolvedValue({
      events: {
        evaluatedCount: 1,
        dispatchedCount: 1,
        details: [],
        metrics: {
          queryDurationMs: 1,
          batchDurationMs: 2,
          totalDurationMs: 3,
          lockAcquisitions: 1,
          lockContentions: 0,
          claimedCount: 1,
          dispatchedCount: 1,
          emailSentCount: 0,
          emailFailedCount: 0,
          inAppSentCount: 1,
          inAppFailedCount: 0,
          retryScheduledCount: 0,
          recoveredClaimCount: 0,
          expiredCount: 0,
          oldestDueAgeMs: 0,
        },
      },
      todos: { evaluatedCount: 0, dispatchedCount: 0, details: [] },
    });

    registerCalendarReminderSchedule(scheduler);
    // Re-calling registration is idempotent (zero duplicate registration throw)
    registerCalendarReminderSchedule(scheduler);
    expect(scheduler.hasJob(CALENDAR_REMINDERS_JOB_KEY)).toBe(true);

    // Calling start() when managed avoids creating a competing setInterval
    const startRes = CalendarReminderScheduler.start();
    expect(startRes.started).toBe(false);
    expect(startRes.reason).toBe("managed_by_scheduler_service");

    // Manual trigger through ManagedSchedulerService executes cleanly
    const triggerRes = await scheduler.triggerJob(CALENDAR_REMINDERS_JOB_KEY, { triggerType: "manual" });
    expect(triggerRes.skipped).toBe(false);
    expect(triggerRes.run?.status).toBe("succeeded");

    // Serverless VERCEL=1 never starts local timers even on un-managed scheduler
    process.env.VERCEL = "1";
    const freshScheduler = new ManagedScheduler();
    const healthBefore = CalendarReminderScheduler.getHealthState();
    expect(healthBefore.serverlessMode).toBe(true);
    expect(healthBefore.registeredWithManagedScheduler).toBe(true);
    expect(freshScheduler.hasJob(CALENDAR_REMINDERS_JOB_KEY)).toBe(false);
    const vStart = CalendarReminderScheduler.start();
    expect(vStart.started).toBe(false);
    expect(vStart.reason).toBe("serverless_mode");

    scheduler.stopAll();
    CalendarReminderScheduler.stop();
  });
});
