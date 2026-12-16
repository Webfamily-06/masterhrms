import { describe, expect, it, vi, beforeEach } from "vitest";

describe("Calendar P1 Stage C — Test Matrix C: Channel-Specific Delivery Idempotency, Partial Failure Isolation & Secret Redaction", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function setupHarness(initialReminders: any[], initialLegacy: any[] = []) {
    const reminders = initialReminders;
    const legacyEvents = initialLegacy;

    const mockPrisma: any = {
      tenant: { findMany: vi.fn(async () => [{ id: "tenant-a", timezone: "UTC" }]) },
      userRole: {
        findMany: vi.fn(async () => [
          { userId: "u-hr", role: "hr_admin" },
          { userId: "u-emp", role: "employee" },
        ]),
      },
      user: {
        findMany: vi.fn(async ({ where }: any = {}) => {
          const all = [
            { id: "u-hr", email: "hr@a.com", profile: { fullName: "HR Lead", tenantId: "tenant-a" } },
            { id: "u-emp", email: "emp@a.com", profile: { fullName: "Emp Two", tenantId: "tenant-a" } },
          ];
          const ids: string[] | undefined = where?.id?.in;
          return Array.isArray(ids) ? all.filter((u) => ids.includes(u.id)) : all;
        }),
      },
      calendarEvent: {
        findMany: vi.fn(async ({ where }: any = {}) => {
          if (where?.recurringSeriesId) return [];
          return legacyEvents;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const ev = legacyEvents.find((e) => e.id === where.id);
          if (ev) Object.assign(ev, data);
          return ev || {};
        }),
      },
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
    return { mockPrisma, reminders, legacyEvents };
  }

  it("handles email succeeds + Pusher fails, retrying ONLY Pusher without resending Email (persisted across worker restart)", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const reminders = [
      {
        id: "rem-both-1",
        eventId: "ev-1",
        minutesBefore: 15,
        channel: "both",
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
          userId: "u-hr",
          title: "Quarterly Review",
          description: "",
          startDate: new Date("2026-12-20T12:10:00.000Z"),
          endDate: new Date("2026-12-20T13:10:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [{ recipientId: "u-emp", permission: "view", rsvpStatus: "accepted" }],
          user: { id: "u-hr", email: "hr@a.com", profile: { fullName: "HR Lead" } },
        },
      },
    ];

    const { mockPrisma } = setupHarness(reminders);
    let pusherFail = true;
    const notifCalls: string[] = [];
    const pusherCalls: string[] = [];
    const emailCalls: string[] = [];

    const registerMocks = () => {
      vi.resetModules();
      vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
      vi.doMock("../services/notification.service", () => ({
        NotificationService: {
          createNotification: vi.fn(async ({ userId, actionUrl }: any) => {
            notifCalls.push(`${userId}:${actionUrl}`);
            return { id: `notif-${userId}` };
          }),
        },
      }));
      vi.doMock("../services/pusher.service", () => ({
        PusherService: {
          triggerUserEvent: vi.fn(async (_t: string, uid: string) => {
            if (pusherFail) throw new Error("Pusher ECONNREFUSED password=supersecret");
            pusherCalls.push(uid);
          }),
        },
      }));
      vi.doMock("../lib/email", () => ({
        sendCalendarNotificationEmail: vi.fn(async ({ toEmail }: any) => {
          emailCalls.push(toEmail);
          return { success: true };
        }),
        sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
      }));
    };

    registerMocks();
    const { CalendarReminderScheduler: Worker1 } = await import("../services/calendar-reminder.scheduler");

    // Attempt 1: Pusher fails, Email succeeds!
    const r1 = await Worker1.processDueReminders("tenant-a", { now });
    expect(r1.dispatchedCount).toBe(0);
    expect(emailCalls).toEqual(["hr@a.com", "emp@a.com"]);
    expect(reminders[0].status).toBe("retryable_failure");
    expect(reminders[0].retryCount).toBe(1);
    expect(reminders[0].channelStatus.email).toBe("sent");
    expect(reminders[0].channelStatus.in_app).toBe("failed");
    expect(reminders[0].channelStatus.deliveredEmailUserIds.sort()).toEqual(["u-emp", "u-hr"]);
    // Secrets redacted from lastError!
    expect(reminders[0].lastError).not.toContain("supersecret");

    // Simulate worker restart (re-import clean module state) after backoff
    pusherFail = false;
    registerMocks();
    const { CalendarReminderScheduler: Worker2 } = await import("../services/calendar-reminder.scheduler");
    const retryTime = new Date(now.getTime() + 5 * 60_000);

    const r2 = await Worker2.processDueReminders("tenant-a", { now: retryTime });
    expect(r2.dispatchedCount).toBe(1);
    expect(reminders[0].status).toBe("dispatched");
    expect(reminders[0].channelStatus.email).toBe("sent");
    expect(reminders[0].channelStatus.in_app).toBe("sent");
    // CRITICAL: Email was NOT sent a second time!
    expect(emailCalls).toHaveLength(2);
    // Pusher ran cleanly on retry, with role-specific links (/hr/calendar vs /me/calendar)
    expect(pusherCalls.sort()).toEqual(["u-emp", "u-hr"]);
    expect(notifCalls.some((x) => x.includes("u-hr:/hr/calendar"))).toBe(true);
    expect(notifCalls.some((x) => x.includes("u-emp:/me/calendar"))).toBe(true);

    // Attempt 3: Repeated invocation does nothing
    const r3 = await Worker2.processDueReminders("tenant-a", { now: retryTime });
    expect(r3.dispatchedCount).toBe(0);
  });

  it("handles partial multi-recipient email failure (emails only failed recipient on retry) & max-retry terminal failed state", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const reminders = [
      {
        id: "rem-partial-email",
        eventId: "ev-2",
        minutesBefore: 15,
        channel: "both",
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
          userId: "u-hr",
          title: "All Hands",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [{ recipientId: "u-emp", permission: "view", rsvpStatus: "accepted" }],
          user: { id: "u-hr", email: "hr@a.com", profile: { fullName: "HR Lead" } },
        },
      },
    ];

    const { mockPrisma } = setupHarness(reminders);
    let empEmailFails = true;
    const emailSends: string[] = [];
    const pusherSends: string[] = [];

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: { createNotification: vi.fn(async ({ userId }: any) => ({ id: `n-${userId}` })) },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: {
        triggerUserEvent: vi.fn(async (_t: string, uid: string) => {
          pusherSends.push(uid);
        }),
      },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: vi.fn(async ({ toEmail }: any) => {
        if (empEmailFails && toEmail === "emp@a.com") {
          throw new Error("SMTP 451 temporary mailbox error");
        }
        emailSends.push(toEmail);
        return { success: true };
      }),
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    // Run 1: In-App succeeds for both; Email succeeds for hr@a.com, fails for emp@a.com
    const res1 = await CalendarReminderScheduler.processDueReminders("tenant-a", { now });
    expect(res1.dispatchedCount).toBe(0);
    expect(reminders[0].status).toBe("retryable_failure");
    expect(reminders[0].channelStatus.in_app).toBe("sent");
    expect(reminders[0].channelStatus.email).toBe("failed");
    expect(reminders[0].channelStatus.deliveredEmailUserIds).toEqual(["u-hr"]);
    expect(emailSends).toEqual(["hr@a.com"]);

    // Run 2 (still failing): hits retryCount 2
    await CalendarReminderScheduler.processDueReminders("tenant-a", { now: new Date(now.getTime() + 10 * 60_000) });
    expect(reminders[0].retryCount).toBe(2);
    expect(reminders[0].status).toBe("retryable_failure");

    // Run 3 (succeeds now): ONLY emails emp@a.com; NEVER resends Pusher or hr@a.com email!
    empEmailFails = false;
    const res3 = await CalendarReminderScheduler.processDueReminders("tenant-a", {
      now: new Date(now.getTime() + 20 * 60_000),
    });
    expect(res3.dispatchedCount).toBe(1);
    expect(reminders[0].status).toBe("dispatched");
    expect(emailSends).toEqual(["hr@a.com", "emp@a.com"]);
    expect(pusherSends).toHaveLength(2); // Initial attempt only!

    // Verify permanent terminal failure on maxRetries exhaustion
    reminders.push({
      ...reminders[0],
      id: "rem-max-fail",
      status: "retryable_failure",
      retryCount: 2,
      maxRetries: 3,
      nextRetryAt: now,
      channelStatus: { in_app: "sent", email: "failed", deliveredEmailUserIds: ["u-hr"] },
    });
    empEmailFails = true;
    const resMax = await CalendarReminderScheduler.processDueReminders("tenant-a", {
      now: new Date(now.getTime() + 30 * 60_000),
    });
    expect(resMax.dispatchedCount).toBe(0);
    expect(reminders[1].status).toBe("failed");
    expect(reminders[1].retryCount).toBe(3);
    expect(reminders[1].lastError).toContain("SMTP 451");
  });

  it("handles email-only and in_app-only channels independently and skips email cleanly when recipient lacks email", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const reminders = [
      {
        id: "rem-email-only",
        eventId: "ev-e",
        minutesBefore: 15,
        channel: "email",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-e",
          tenantId: "tenant-a",
          userId: "u-hr",
          title: "Email Only Meeting",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u-hr", email: "hr@a.com", profile: { fullName: "HR Lead" } },
        },
      },
      {
        id: "rem-pusher-only",
        eventId: "ev-p",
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
          id: "ev-p",
          tenantId: "tenant-a",
          userId: "u-emp",
          title: "InApp Only Meeting",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u-emp", email: "emp@a.com", profile: { fullName: "Emp Two" } },
        },
      },
    ];

    const { mockPrisma } = setupHarness(reminders);
    const notifSpy = vi.fn(async ({ userId }: any) => ({ id: `n-${userId}` }));
    const pusherSpy = vi.fn(async () => {});
    const emailSpy = vi.fn(async () => ({ success: true }));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: { createNotification: notifSpy },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: pusherSpy },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: emailSpy,
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");
    const res = await CalendarReminderScheduler.processDueReminders("tenant-a", { now });
    expect(res.dispatchedCount).toBe(2);
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(notifSpy).toHaveBeenCalledTimes(1);
    expect(pusherSpy).toHaveBeenCalledTimes(1);
    expect(reminders[0].channelStatus.email).toBe("sent");
    expect(reminders[0].channelStatus.in_app).toBe("n/a");
    expect(reminders[1].channelStatus.in_app).toBe("sent");
    expect(reminders[1].channelStatus.email).toBe("n/a");
  });
});
