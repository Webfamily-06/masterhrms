import { describe, expect, it, vi, beforeEach } from "vitest";

describe("Calendar P1 Stage C — Test Matrix B: PostgreSQL Xact Locks, Atomic Claims & Worker Crash Recovery", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("prevents concurrent invocations from double-claiming the same reminder while allowing independent reminders concurrently, supports rollback, and isolates tenants", async () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const reminders = [
      {
        id: "rem-race-1",
        eventId: "ev-race-1",
        minutesBefore: 10,
        channel: "both",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-race-1",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Race Meeting 1",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:05:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      {
        id: "rem-indep-2",
        eventId: "ev-indep-2",
        minutesBefore: 10,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-indep-2",
          tenantId: "tenant-a",
          userId: "u2",
          title: "Independent Meeting 2",
          description: "",
          startDate: new Date("2026-12-20T12:06:00.000Z"),
          endDate: new Date("2026-12-20T13:06:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u2", email: "u2@a.com", profile: { fullName: "U2" } },
        },
      },
      {
        id: "rem-tenant-b",
        eventId: "ev-b",
        minutesBefore: 10,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: null,
        updatedAt: now,
        event: {
          id: "ev-b",
          tenantId: "tenant-b",
          userId: "ub1",
          title: "Tenant B Call",
          description: "",
          startDate: new Date("2026-12-20T12:05:00.000Z"),
          endDate: new Date("2026-12-20T13:05:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "ub1", email: "ub@b.com", profile: { fullName: "UB" } },
        },
      },
    ];

    const sentNotifs: string[] = [];
    const sentEmails: string[] = [];
    const activeXactLocks = new Set<string>();
    let rollbackNextClaim = false;

    const makeMockDb = () => {
      const db: any = {
        tenant: { findMany: vi.fn(async () => [{ id: "tenant-a", timezone: "UTC" }]) },
        userRole: { findMany: vi.fn(async () => []) },
        user: {
          findMany: vi.fn(async ({ where }: any) => {
            const ids: string[] = where?.id?.in || [];
            return ids.map((id) => ({ id, email: `${id}@a.com`, profile: { fullName: id, tenantId: "tenant-a" } }));
          }),
        },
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
              Object.assign(r, data, { updatedAt: now });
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
        $transaction: async (cb: any) => {
          const txLocks: string[] = [];
          const snapshot = reminders.map((r) => ({ ...r, channelStatus: r.channelStatus }));
          const txDb: any = {
            ...db,
            $queryRawUnsafe: vi.fn(async (_sql: string, key: string) => {
              if (activeXactLocks.has(key)) {
                return [{ locked: false }];
              }
              activeXactLocks.add(key);
              txLocks.push(key);
              // Yield a microtask so concurrent racer hits the active lock
              await Promise.resolve();
              return [{ locked: true }];
            }),
            calendarEventReminder: {
              ...db.calendarEventReminder,
              updateMany: vi.fn(async (args: any) => {
                if (rollbackNextClaim && args.where?.id === "rem-indep-2") {
                  rollbackNextClaim = false;
                  throw new Error("Simulated TX failure after lock");
                }
                return db.calendarEventReminder.updateMany(args);
              }),
            },
          };
          try {
            return await cb(txDb);
          } catch (err) {
            // PostgreSQL TX rollback restores rows and releases xact locks cleanly
            for (let i = 0; i < reminders.length; i++) {
              reminders[i] = snapshot[i];
            }
            throw err;
          } finally {
            for (const k of txLocks) activeXactLocks.delete(k);
          }
        },
      };
      return db;
    };

    const mockDb = makeMockDb();
    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: {
        createNotification: vi.fn(async ({ metadata }: any) => {
          sentNotifs.push(metadata.reminderId);
          return { id: `notif-${metadata.reminderId}` };
        }),
      },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: vi.fn(async () => {}) },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: vi.fn(async ({ eventTitle }: any) => {
        sentEmails.push(eventTitle);
        return { success: true };
      }),
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    // Trigger transaction rollback on rem-indep-2 first, verify lock released cleanly & row still pending
    rollbackNextClaim = true;
    const txFailRun = await CalendarReminderScheduler.processDueReminders("tenant-a", { now });
    expect(activeXactLocks.size).toBe(0);
    expect(reminders.find((r) => r.id === "rem-indep-2")?.status).toBe("pending");
    expect(txFailRun.dispatchedCount).toBe(1); // rem-race-1 succeeded; rem-indep-2 rolled back cleanly

    // Reset rem-race-1 and race TWO concurrent workers for rem-race-1 + rem-indep-2
    reminders[0].status = "pending";
    reminders[0].channelStatus = null;
    sentNotifs.length = 0;
    sentEmails.length = 0;

    const [w1, w2] = await Promise.all([
      CalendarReminderScheduler.processDueReminders("tenant-a", { now }),
      CalendarReminderScheduler.processDueReminders("tenant-a", { now }),
    ]);

    expect(w1.dispatchedCount + w2.dispatchedCount).toBe(2); // total 2 unique reminders, ZERO duplicates!
    expect(w1.metrics.lockContentions + w2.metrics.lockContentions).toBeGreaterThanOrEqual(1);
    expect(sentNotifs.sort()).toEqual(["rem-indep-2", "rem-race-1"]);
    expect(sentEmails).toEqual(["Race Meeting 1"]);
    // Tenant B untouched cleanly
    expect(reminders.find((r) => r.id === "rem-tenant-b")?.status).toBe("pending");
  });

  it("recovers expired worker claims deterministically without losing prior channel checkpoints", async () => {
    const crashedAt = new Date("2026-12-20T11:40:00.000Z");
    const now = new Date("2026-12-20T12:00:00.000Z");

    const reminders = [
      {
        id: "rem-crashed",
        eventId: "ev-crashed",
        minutesBefore: 30,
        channel: "both",
        status: "processing",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        // Email already completed before crash; lease expired 15 min ago
        channelStatus: {
          claimToken: "dead-worker-token",
          claimedAt: crashedAt.toISOString(),
          claimExpiresAt: new Date("2026-12-20T11:45:00.000Z").toISOString(),
          email: "sent",
          deliveredEmailUserIds: ["u1"],
          in_app: "failed",
          deliveredInAppUserIds: [],
        },
        updatedAt: crashedAt,
        event: {
          id: "ev-crashed",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Recovered Event",
          description: "",
          startDate: new Date("2026-12-20T12:15:00.000Z"),
          endDate: new Date("2026-12-20T13:00:00.000Z"),
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          timezone: "UTC",
          shares: [],
          user: { id: "u1", email: "u1@a.com", profile: { fullName: "U1" } },
        },
      },
      // Active healthy processing worker on another reminder must NOT be stolen!
      {
        id: "rem-healthy-active",
        eventId: "ev-healthy",
        minutesBefore: 30,
        channel: "in_app",
        status: "processing",
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        customScheduledAt: null,
        channelStatus: {
          claimToken: "live-worker-token",
          claimedAt: now.toISOString(),
          claimExpiresAt: new Date(now.getTime() + 4 * 60_000).toISOString(),
        },
        updatedAt: now,
        event: {
          id: "ev-healthy",
          tenantId: "tenant-a",
          userId: "u1",
          title: "Live Processing Event",
          description: "",
          startDate: new Date("2026-12-20T12:15:00.000Z"),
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

    const emailSendSpy = vi.fn(async () => ({ success: true }));
    const inAppSpy = vi.fn(async () => ({ id: "notif-rec-1" }));

    const mockPrisma: any = {
      tenant: { findMany: vi.fn(async () => [{ id: "tenant-a", timezone: "UTC" }]) },
      userRole: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => [{ id: "u1", email: "u1@a.com", profile: { fullName: "U1", tenantId: "tenant-a" } }]) },
      calendarEvent: { findMany: vi.fn(async () => []), update: vi.fn(async () => ({})) },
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
      notification: { findMany: vi.fn(async () => []), create: vi.fn(async () => ({ id: "n" })) },
    };
    mockPrisma.$transaction = vi.fn(async (cb: any) => cb(mockPrisma));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: { createNotification: inAppSpy },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: vi.fn(async () => {}) },
    }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: emailSendSpy,
      sendTodoNotificationEmail: vi.fn(async () => ({ success: true })),
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    const res = await CalendarReminderScheduler.processDueReminders("tenant-a", { now });
    expect(res.metrics.recoveredClaimCount).toBe(1);
    expect(res.dispatchedCount).toBe(1);
    expect(inAppSpy).toHaveBeenCalledTimes(1);
    // Email was ALREADY sent before crash — recovery MUST NOT duplicate it!
    expect(emailSendSpy).not.toHaveBeenCalled();
    expect(reminders.find((r) => r.id === "rem-crashed")?.status).toBe("dispatched");
    // Healthy live worker claim was NOT stolen
    expect(reminders.find((r) => r.id === "rem-healthy-active")?.status).toBe("processing");
  });
});
