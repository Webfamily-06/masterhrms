import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import http from "node:http";
import { parseTodoMeta, serializeTodoMeta } from "../routes/todos.routes";

async function reqJson(app: express.Express, method: string, path: string, body?: any) {
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = (srv.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

describe("Calendar P1 Stage C — Test Matrix D: Event Rescheduling, CalendarSync Re-Arming & Todo Reminder Lifecycle", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("re-arms relative reminders cleanly when event moves earlier/later (both with and without reminders array), preserves absolute reminders, and cancels retryable rows on cancel", async () => {
    const tenantA = "tenant-resched";
    const ownerId = "owner-1";
    const initialStart = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const initialEnd = new Date(initialStart.getTime() + 60 * 60 * 1000);
    const fixedCustom = new Date(Date.now() + 2 * 60 * 60 * 1000);

    const events = new Map<string, any>([
      [
        "ev-resched",
        {
          id: "ev-resched",
          tenantId: tenantA,
          userId: ownerId,
          title: "Design Review",
          description: "",
          startDate: initialStart,
          endDate: initialEnd,
          allDay: false,
          category: "Meetings",
          status: "confirmed",
          visibility: "team",
          timezone: "UTC",
          roomId: null,
          shares: [],
          reminders: [],
        },
      ],
    ]);

    const remRows: any[] = [
      {
        id: "rem-rel",
        eventId: "ev-resched",
        minutesBefore: 15,
        channel: "both",
        status: "dispatched",
        retryCount: 1,
        dispatchedAt: new Date(),
        nextRetryAt: null,
        lastError: null,
        channelStatus: { in_app: "sent", email: "sent" },
        customScheduledAt: null,
        customLabel: null,
      },
      {
        id: "rem-abs",
        eventId: "ev-resched",
        minutesBefore: 180,
        channel: "in_app",
        status: "pending",
        retryCount: 0,
        dispatchedAt: null,
        nextRetryAt: null,
        lastError: null,
        channelStatus: null,
        customScheduledAt: fixedCustom,
        customLabel: "Absolute alert",
      },
    ];

    const attachReminders = (ev: any) =>
      ev ? { ...ev, reminders: remRows.filter((r) => r.eventId === ev.id) } : null;

    const mockPrisma: any = {
      tenant: { findUnique: vi.fn(async () => ({ id: tenantA, timezone: "UTC" })) },
      userRoleAssignment: { findUnique: vi.fn(async () => null) },
      userPermissionOverride: { findMany: vi.fn(async () => []) },
      calendarAuditLog: { create: vi.fn(async () => ({})) },
      calendarEvent: {
        findFirst: vi.fn(async ({ where }: any) => attachReminders(events.get(where?.id))),
        update: vi.fn(async ({ where, data }: any) => {
          const cur = events.get(where.id);
          Object.assign(cur, data);
          return attachReminders(cur);
        }),
      },
      calendarEventReminder: {
        deleteMany: vi.fn(async ({ where }: any) => {
          for (let i = remRows.length - 1; i >= 0; i--) {
            if (remRows[i].eventId === where?.eventId) remRows.splice(i, 1);
          }
          return { count: 1 };
        }),
        createMany: vi.fn(async ({ data }: any) => {
          for (const d of data || []) remRows.push({ ...d });
          return { count: (data || []).length };
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const r of remRows) {
            if (where?.eventId && r.eventId !== where.eventId) continue;
            if (where?.customScheduledAt === null && r.customScheduledAt !== null) continue;
            if (where?.status?.in && !where.status.in.includes(r.status)) continue;
            Object.assign(r, data);
            count++;
          }
          return { count };
        }),
      },
      calendarEventShare: { deleteMany: vi.fn(async () => ({ count: 0 })), upsert: vi.fn(async () => ({})) },
    };
    mockPrisma.$transaction = vi.fn(async (cb: any) => cb(mockPrisma));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { userId: ownerId, tenantId: tenantA, roles: ["employee"], email: "o@a.com" };
        next();
      },
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (_req: any, _res: any, next: any) => next(),
    }));
    vi.doMock("../services/calendar-conflict.service", () => ({
      CalendarConflictService: { checkConflicts: vi.fn(async () => ({ hasConflict: false })) },
    }));
    vi.doMock("../services/notification.service", () => ({
      NotificationService: { createNotification: vi.fn(async () => ({ id: "n1" })) },
    }));
    vi.doMock("../services/pusher.service", () => ({
      PusherService: { triggerUserEvent: vi.fn(async () => {}) },
    }));

    const { calendarRouter } = await import("../routes/calendar.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/calendar", calendarRouter);

    // 1. Move event LATER WITHOUT supplying `reminders` array -> relative reminder MUST re-arm to pending; absolute preserved!
    const laterStart = new Date(initialStart.getTime() + 4 * 60 * 60 * 1000);
    const laterEnd = new Date(laterStart.getTime() + 60 * 60 * 1000);
    const resLater = await reqJson(app, "PUT", "/api/calendar/events/ev-resched", {
      startDate: laterStart.toISOString(),
      endDate: laterEnd.toISOString(),
    });
    expect(resLater.status).toBe(200);
    expect(remRows.find((r) => r.id === "rem-rel")?.status).toBe("pending");
    expect(remRows.find((r) => r.id === "rem-rel")?.dispatchedAt).toBeNull();
    expect(remRows.find((r) => r.id === "rem-abs")?.customScheduledAt?.toISOString()).toBe(fixedCustom.toISOString());

    // Simulate rem-rel getting dispatched at old time / marked dispatched, then move event EARLIER WITH reminders array supplied
    remRows[0].status = "dispatched";
    remRows[0].dispatchedAt = new Date();
    const earlierStart = new Date(laterStart.getTime() - 2 * 60 * 60 * 1000);
    const earlierEnd = new Date(earlierStart.getTime() + 60 * 60 * 1000);
    const resEarlier = await reqJson(app, "PUT", "/api/calendar/events/ev-resched", {
      startDate: earlierStart.toISOString(),
      endDate: earlierEnd.toISOString(),
      reminders: [
        { id: "rem-rel", minutesBefore: 15, channel: "both" },
        { id: "rem-abs", minutesBefore: 180, channel: "in_app", customScheduledAt: fixedCustom.toISOString() },
      ],
    });
    expect(resEarlier.status).toBe(200);
    expect(remRows.find((r) => r.id === "rem-rel")?.status).toBe("pending");
    expect(remRows.find((r) => r.id === "rem-rel")?.dispatchedAt).toBeNull();

    // 3. Cancellation cancels pending AND retryable_failure reminders cleanly
    remRows[0].status = "retryable_failure";
    const resCancel = await reqJson(app, "POST", "/api/calendar/events/ev-resched/cancel", { reason: "Postponed" });
    expect(resCancel.status).toBe(200);
    expect(remRows.every((r) => r.status === "failed")).toBe(true);
  });

  it("re-arms CalendarSyncService linked reminder when deadline shifts, and enforces full WorkspaceTodo reminder lifecycle", async () => {
    const metaParsed = parseTodoMeta(
      serializeTodoMeta("Follow up vendor", {
        isTrash: true,
        isArchived: false,
        status: "open",
        starred: true,
        progress: 25,
      })
    );
    expect(metaParsed.isTrash).toBe(true);
    expect(metaParsed.cleanDescription).toBe("Follow up vendor");

    const now = new Date("2026-12-20T12:00:00.000Z");
    const dueTomorrow = new Date("2026-12-21T10:00:00.000Z");
    const dueRescheduled = new Date("2026-12-22T09:00:00.000Z");

    const todos: any[] = [
      {
        id: "todo-trashed",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Trashed Task",
        priority: "high",
        completed: false,
        dueDate: dueTomorrow,
        description: serializeTodoMeta("Hidden", { isTrash: true }),
      },
      {
        id: "todo-archived",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Archived Task",
        priority: "medium",
        completed: false,
        dueDate: dueTomorrow,
        description: serializeTodoMeta("Old", { isArchived: true }),
      },
      {
        id: "todo-cancelled",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Cancelled Task",
        priority: "medium",
        completed: false,
        dueDate: dueTomorrow,
        description: serializeTodoMeta("Drop", { status: "cancelled" }),
      },
      {
        id: "todo-completed",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Done Task",
        priority: "low",
        completed: true,
        dueDate: dueTomorrow,
        description: "Finished",
      },
      {
        id: "todo-invalid-date",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Invalid Date Task",
        priority: "low",
        completed: false,
        dueDate: new Date("invalid"),
        description: "Broken date",
      },
      {
        id: "todo-active",
        tenantId: "tenant-a",
        userId: "u1",
        title: "Prepare Payroll",
        priority: "high",
        completed: false,
        dueDate: dueTomorrow,
        description: serializeTodoMeta("Must finalize", { isTrash: true }), // Trashed first!
      },
    ];

    const notifications: any[] = [];
    let todoEmailFail = true;
    const emailSpy = vi.fn(async () => {
      if (todoEmailFail) throw new Error("Temporary SMTP timeout");
      return { success: true };
    });
    const pusherSpy = vi.fn(async () => {});

    const mockPrisma: any = {
      tenant: {
        findMany: vi.fn(async () => [{ id: "tenant-a", timezone: "America/New_York" }]),
        findUnique: vi.fn(async () => ({ id: "tenant-a", slug: "acme", timezone: "America/New_York" })),
      },
      workspaceTodo: {
        findMany: vi.fn(async ({ where }: any) =>
          todos.filter((t) => (where?.completed === false ? !t.completed : true))
        ),
      },
      notification: {
        findMany: vi.fn(async () => notifications.map((n) => ({ ...n }))),
        create: vi.fn(async ({ data }: any) => {
          const rec = { id: `ntf-${notifications.length + 1}`, createdAt: now, ...data };
          notifications.push(rec);
          return rec;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = notifications.findIndex((n) => n.id === where.id);
          if (idx >= 0) Object.assign(notifications[idx], data);
          return notifications[idx];
        }),
      },
      userRole: { findMany: vi.fn(async () => []) },
      user: { findUnique: vi.fn(async () => ({ email: "u1@acme.com", profile: { fullName: "Alice" } })) },
      employee: { findFirst: vi.fn(async () => null) },
      calendarEvent: { findMany: vi.fn(async () => []) },
      calendarEventReminder: { findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 0 })) },
    };
    mockPrisma.$transaction = vi.fn(async (cb: any) => cb(mockPrisma));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
    vi.doMock("../services/pusher.service", () => ({ PusherService: { triggerUserEvent: pusherSpy } }));
    vi.doMock("../lib/email", () => ({
      sendCalendarNotificationEmail: vi.fn(async () => ({ success: true })),
      sendTodoNotificationEmail: emailSpy,
    }));

    const { CalendarReminderScheduler } = await import("../services/calendar-reminder.scheduler");

    // Step 1: While trashed/archived/cancelled/completed/invalid -> ZERO notifications!
    const pass1 = await CalendarReminderScheduler.processDueTodoReminders("tenant-a", { now });
    expect(pass1.dispatchedCount).toBe(0);
    expect(notifications).toHaveLength(0);

    // Step 2: Restore todo-active from trash -> fires ONCE (In-App succeeds, Email fails)
    todos.find((t) => t.id === "todo-active").description = serializeTodoMeta("Must finalize", { isTrash: false });
    const pass2 = await CalendarReminderScheduler.processDueTodoReminders("tenant-a", { now });
    expect(pass2.dispatchedCount).toBe(1);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].metadataJson.emailStatus).toBe("failed");
    expect(notifications[0].metadataJson.idempotencyKey).toContain("2026-12-21");

    // Step 3: Repeat / retry after email recovers -> retries ONLY Email, ZERO duplicate Notification or Pusher!
    todoEmailFail = false;
    const retryTime = new Date(now.getTime() + 5 * 60_000);
    const pass3 = await CalendarReminderScheduler.processDueTodoReminders("tenant-a", { now: retryTime });
    expect(pass3.dispatchedCount).toBe(1);
    expect(notifications).toHaveLength(1); // Still 1 DB Notification!
    expect(pusherSpy).toHaveBeenCalledTimes(1); // Pusher NOT called again!
    expect(emailSpy).toHaveBeenCalledTimes(2);
    expect(notifications[0].metadataJson.emailStatus).toBe("sent");

    // Step 4: Trash again and restore again for SAME dueDate -> ZERO duplicates!
    todos.find((t) => t.id === "todo-active").description = serializeTodoMeta("Must finalize", { isTrash: false });
    const pass4 = await CalendarReminderScheduler.processDueTodoReminders("tenant-a", { now: retryTime });
    expect(pass4.dispatchedCount).toBe(0);
    expect(emailSpy).toHaveBeenCalledTimes(2);

    // Step 5: Reschedule dueDate to new date (Dec 22 -> due-2d window at Dec 20) -> new dueDateKey triggers cleanly!
    todos.find((t) => t.id === "todo-active").dueDate = dueRescheduled;
    const pass5 = await CalendarReminderScheduler.processDueTodoReminders("tenant-a", { now: retryTime });
    expect(pass5.dispatchedCount).toBe(1);
    expect(notifications).toHaveLength(2);
    expect(notifications[1].metadataJson.idempotencyKey).toContain("due-2d:2026-12-22");
  });

  it("re-arms CalendarSyncService linked reminder when deadline moves later", async () => {
    const syncRemRows: any[] = [
      {
        id: "sync-rem-1",
        eventId: "sync-ev-1",
        minutesBefore: 60,
        channel: "in_app",
        status: "dispatched",
        dispatchedAt: new Date(),
        retryCount: 1,
        nextRetryAt: null,
        lastError: null,
        customScheduledAt: new Date(Date.now() + 2 * 3600_000),
      },
    ];
    const mockDb: any = {
      tenant: { findUnique: vi.fn(async () => ({ id: "t-sync", timezone: "UTC" })) },
      profile: { findMany: vi.fn(async () => [{ userId: "u-sync" }]) },
      employee: { findMany: vi.fn(async () => []) },
      calendarEvent: {
        findFirst: vi.fn(async () => ({
          id: "sync-ev-1",
          tenantId: "t-sync",
          userId: "u-sync",
          title: "Task SLA",
          startDate: new Date(Date.now() + 3 * 3600_000),
          endDate: new Date(Date.now() + 4 * 3600_000),
        })),
        update: vi.fn(async ({ data }: any) => ({
          id: "sync-ev-1",
          tenantId: "t-sync",
          userId: "u-sync",
          ...data,
        })),
      },
      calendarEventReminder: {
        updateMany: vi.fn(async ({ data }: any) => {
          Object.assign(syncRemRows[0], data);
          return { count: 1 };
        }),
      },
      calendarEventShare: { deleteMany: vi.fn(async () => ({ count: 0 })), createMany: vi.fn(async () => ({ count: 0 })) },
    };
    mockDb.$transaction = vi.fn(async (cb: any) => cb(mockDb));

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId: "t-sync", db: mockDb }),
      getTenantDb: () => mockDb,
    }));
    vi.doMock("../socket", () => ({ broadcastToTenant: vi.fn(), broadcastToUser: vi.fn() }));
    vi.doMock("../services/pusher.service", () => ({ PusherService: { triggerUserEvent: vi.fn(async () => {}) } }));

    const { CalendarSyncService } = await import("../services/ecosystem/calendar-sync.service");
    const newDue = new Date(Date.now() + 10 * 3600_000);
    await CalendarSyncService.upsertLinkedCalendarEvent({
      tenantId: "t-sync",
      userId: "u-sync",
      sourceModule: "project_task",
      sourceId: "tk-sync-1",
      title: "Task SLA Rescheduled",
      dueDate: newDue,
    });

    expect(syncRemRows[0].status).toBe("pending");
    expect(syncRemRows[0].dispatchedAt).toBeNull();
    expect(syncRemRows[0].retryCount).toBe(0);
    expect(syncRemRows[0].customScheduledAt.getTime()).toBe(newDue.getTime() - 60 * 60_000);
  });
});
