import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma } = vi.hoisted(() => {
  const calendarEvents = new Map<string, any>();
  const calendarShares: any[] = [];
  const calendarReminders: any[] = [];
  const meetings: any[] = [];
  const employees = new Map<string, any>();
  const users = new Map<string, any>();
  const profiles = new Map<string, any>();
  const meetingRooms = new Map<string, any>();
  let currentAuthUser: any = null;
  let seq = 0;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: { findUnique: vi.fn(async () => ({ id: "t1", timezone: "UTC" })) },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    user: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        Array.from(users.values())
          .filter((u) => !where?.id?.in || where.id.in.includes(u.id))
          .map((u) => ({ ...clone(u), profile: clone(profiles.get(u.id) || null) }))
      ),
      findFirst: vi.fn(async () => null),
    },
    employee: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        Array.from(employees.values())
          .filter((e) => (!where?.tenantId || e.tenantId === where.tenantId) && (!where?.userId?.in || where.userId.in.includes(e.userId)))
          .map(clone)
      ),
      findFirst: vi.fn(async () => null),
    },
    meetingRoom: {
      findFirst: vi.fn(async ({ where }: any) => clone(meetingRooms.get(where?.id) || null)),
    },
    meeting: {
      findMany: vi.fn(async ({ where }: any) =>
        meetings
          .filter((m) => (!where?.tenantId || m.tenantId === where.tenantId) && new Date(m.startTime) < new Date(where.startTime.lt) && new Date(m.endTime) > new Date(where.endTime.gt))
          .map(clone)
      ),
      findFirst: vi.fn(async () => null),
    },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const out: any[] = [];
        for (const ev of calendarEvents.values()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.id?.not && ev.id === where.id.not) continue;
          if (where?.recurringSeriesId === null && ev.recurringSeriesId !== null) continue;
          if (where?.recurringSeriesId?.in && !where.recurringSeriesId.in.includes(ev.recurringSeriesId)) continue;
          if (where?.recurrenceRule?.not === null && !ev.recurrenceRule) continue;
          if (where?.status?.notIn && where.status.notIn.includes(ev.status)) continue;
          const evShares = calendarShares.filter((s) => s.eventId === ev.id);
          out.push({ ...clone(ev), shares: clone(evShares), reminders: clone(calendarReminders.filter((r) => r.eventId === ev.id)) });
        }
        return out;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        for (const ev of calendarEvents.values()) {
          if (where?.id && typeof where.id === "string" && ev.id !== where.id) continue;
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.recurringSeriesId && ev.recurringSeriesId !== where.recurringSeriesId) continue;
          if (where?.originalStartTime && new Date(ev.originalStartTime).getTime() !== new Date(where.originalStartTime).getTime()) continue;
          return {
            ...clone(ev),
            startDate: new Date(ev.startDate),
            endDate: new Date(ev.endDate),
            ...(ev.originalStartTime ? { originalStartTime: new Date(ev.originalStartTime) } : {}),
            shares: clone(calendarShares.filter((s) => s.eventId === ev.id)),
            reminders: clone(calendarReminders.filter((r) => r.eventId === ev.id)),
            user: { id: ev.userId, email: `${ev.userId}@t.local`, profile: { fullName: ev.userId } },
          };
        }
        return null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = data.id || `ce-${++seq}`;
        const rec = { id, createdAt: new Date(), updatedAt: new Date(), ...clone(data) };
        calendarEvents.set(id, rec);
        return clone(rec);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const cur = calendarEvents.get(where.id);
        const upd = { ...cur, ...clone(data), updatedAt: new Date() };
        calendarEvents.set(where.id, upd);
        return clone(upd);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [k, ev] of calendarEvents.entries()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.recurringSeriesId && ev.recurringSeriesId !== where.recurringSeriesId) continue;
          if (where?.originalStartTime?.gte && new Date(ev.originalStartTime).getTime() < new Date(where.originalStartTime.gte).getTime()) continue;
          calendarEvents.set(k, { ...ev, ...clone(data) });
          count++;
        }
        return { count };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const cur = calendarEvents.get(where.id);
        calendarEvents.delete(where.id);
        return clone(cur);
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        let count = 0;
        for (const [k, ev] of calendarEvents.entries()) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.recurringSeriesId && ev.recurringSeriesId !== where.recurringSeriesId) continue;
          if (where?.originalStartTime?.gte && new Date(ev.originalStartTime).getTime() < new Date(where.originalStartTime.gte).getTime()) continue;
          calendarEvents.delete(k);
          count++;
        }
        return { count };
      }),
    },
    calendarEventShare: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = where?.eventId_recipientId;
        const idx = calendarShares.findIndex((s) => s.eventId === k.eventId && s.recipientId === k.recipientId);
        if (idx >= 0) {
          calendarShares[idx] = { ...calendarShares[idx], ...clone(update) };
          return clone(calendarShares[idx]);
        }
        const rec = { id: `sh-${++seq}`, ...clone(create) };
        calendarShares.push(rec);
        return clone(rec);
      }),
      createMany: vi.fn(async ({ data }: any) => {
        for (const d of data) calendarShares.push({ id: `sh-${++seq}`, ...clone(d) });
        return { count: data.length };
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    calendarEventReminder: {
      createMany: vi.fn(async ({ data }: any) => {
        for (const d of data) calendarReminders.push(clone(d));
        return { count: data.length };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const r of calendarReminders) {
          if (where?.eventId && r.eventId !== where.eventId) continue;
          if (where?.status?.in && !where.status.in.includes(r.status)) continue;
          Object.assign(r, clone(data));
          count++;
        }
        return { count };
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  return {
    store: {
      calendarEvents,
      calendarShares,
      calendarReminders,
      meetings,
      employees,
      users,
      profiles,
      setAuth(u: any) {
        currentAuthUser = u;
      },
      getAuth() {
        return currentAuthUser;
      },
      reset() {
        calendarEvents.clear();
        calendarShares.length = 0;
        calendarReminders.length = 0;
        meetings.length = 0;
        employees.clear();
        users.clear();
        profiles.clear();
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = store.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/entitlements", () => ({
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../services/notification.service", () => ({
  NotificationService: { createNotification: vi.fn(async () => ({})) },
}));
vi.mock("../services/pusher.service", () => ({
  PusherService: { triggerUserEvent: vi.fn(async () => {}) },
}));

import { calendarRouter } from "../routes/calendar.routes";
import { CalendarConflictService } from "../services/calendar-conflict.service";
import { CalendarRecurrenceService } from "../services/calendar-recurrence.service";

async function reqJson(app: express.Express, method: string, path: string, body?: any) {
  return await new Promise<{ status: number; data: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const data = await r.json().catch(() => null);
        resolve({ status: r.status, data });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe("CAL-DEF-007 & 008: Recurrence Lifecycle Scope, Conflict Expansion & Exception Integrity", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    store.reset();
    store.users.set("u1", { id: "u1", email: "u1@t.local" });
    store.users.set("u2", { id: "u2", email: "u2@t.local" });
    store.profiles.set("u1", { userId: "u1", tenantId: "t1", fullName: "Owner One" });
    store.profiles.set("u2", { userId: "u2", tenantId: "t1", fullName: "Attendee Two" });
    store.employees.set("emp2", { id: "emp2", tenantId: "t1", userId: "u2", firstName: "Attendee", lastName: "Two", status: "active" });

    store.calendarEvents.set("series-1", {
      id: "series-1",
      tenantId: "t1",
      userId: "u1",
      title: "Weekly Standup",
      description: "",
      startDate: new Date("2026-07-06T09:00:00.000Z"),
      endDate: new Date("2026-07-06T10:00:00.000Z"),
      allDay: false,
      category: "meeting",
      status: "confirmed",
      visibility: "team",
      timezone: "UTC",
      recurrenceRule: "FREQ=WEEKLY;COUNT=5",
      recurrenceEndType: "count",
      recurrenceCount: 5,
      recurrenceUntil: null,
      recurringSeriesId: null,
      originalStartTime: null,
    });
    store.calendarShares.push({
      id: "sh-master",
      eventId: "series-1",
      recipientId: "u2",
      permission: "view",
      rsvpStatus: "pending",
      sharedBy: "u1",
    });
  });

  it("DELETE with this_occurrence deletes only that single virtual slot without destroying the series", async () => {
    store.setAuth({ userId: "u1", id: "u1", tenantId: "t1", roles: ["tenant_admin"], permissions: [] });
    const occ2Ts = new Date("2026-07-13T09:00:00.000Z").getTime();

    const delRes = await reqJson(app, "DELETE", `/api/calendar/events/rec-series-1-${occ2Ts}?recurrenceScope=this_occurrence`);
    expect(delRes.status).toBe(200);
    expect(delRes.data.deletedScope).toBe("this_occurrence");
    // Master still exists!
    expect(store.calendarEvents.has("series-1")).toBe(true);

    const exceptions = Array.from(store.calendarEvents.values()).filter((e) => e.recurringSeriesId === "series-1");
    expect(exceptions).toHaveLength(1);
    const expanded = CalendarRecurrenceService.expandSeries(
      store.calendarEvents.get("series-1"),
      new Date("2026-07-01T00:00:00.000Z"),
      new Date("2026-08-10T00:00:00.000Z"),
      exceptions
    );
    expect(expanded.map((o) => o.startDate)).not.toContain("2026-07-13T09:00:00.000Z");
    expect(expanded.length).toBe(4);
  });

  it("POST /rsvp on a virtual occurrence rec-* targets the occurrence exception cleanly without altering master", async () => {
    store.setAuth({ userId: "u2", id: "u2", tenantId: "t1", roles: ["employee"], permissions: [] });
    const occ2Ts = new Date("2026-07-13T09:00:00.000Z").getTime();

    const rsvpRes = await reqJson(app, "POST", `/api/calendar/events/rec-series-1-${occ2Ts}/rsvp`, {
      rsvpStatus: "accepted",
    });
    expect(rsvpRes.status).toBe(200);
    // Master share remains pending while occurrence share is accepted
    expect(store.calendarShares.find((s) => s.eventId === "series-1")?.rsvpStatus).toBe("pending");
    const occRow = Array.from(store.calendarEvents.values()).find((e) => e.recurringSeriesId === "series-1");
    expect(occRow).toBeDefined();
    expect(store.calendarShares.find((s) => s.eventId === occRow.id && s.recipientId === "u2")?.rsvpStatus).toBe("accepted");
  });

  it("POST /cancel this_occurrence invalidates occurrence reminders without cancelling unrelated occurrences", async () => {
    store.setAuth({ userId: "u1", id: "u1", tenantId: "t1", roles: ["tenant_admin"], permissions: [] });
    const occ2Iso = "2026-07-13T09:00:00.000Z";
    store.calendarEvents.set("exc-occ-2", {
      id: "exc-occ-2",
      tenantId: "t1",
      userId: "u1",
      title: "Weekly Standup",
      description: "",
      startDate: new Date(occ2Iso),
      endDate: new Date("2026-07-13T10:00:00.000Z"),
      allDay: false,
      status: "confirmed",
      visibility: "team",
      recurringSeriesId: "series-1",
      originalStartTime: new Date(occ2Iso),
    });
    store.calendarReminders.push(
      { id: "rem-series", eventId: "series-1", minutesBefore: 15, channel: "both", status: "pending" },
      { id: "rem-exc-2", eventId: "exc-occ-2", minutesBefore: 15, channel: "both", status: "pending" }
    );

    const cancelRes = await reqJson(app, "POST", `/api/calendar/events/series-1/cancel`, {
      recurrenceScope: "this_occurrence",
      occurrenceDate: occ2Iso,
    });
    expect(cancelRes.status).toBe(200);
    expect(store.calendarReminders.find((r) => r.id === "rem-exc-2")?.status).toBe("failed");
    expect(store.calendarReminders.find((r) => r.id === "rem-series")?.status).toBe("pending");
  });

  it("detects conflicts against expanded recurring occurrences and MeetingAttendees, and returns 400 on invalid dates", async () => {
    store.setAuth({ userId: "u1", id: "u1", tenantId: "t1", roles: ["employee"], permissions: [] });
    // Overlaps 3rd occurrence of series-1 (2026-07-20T09:00Z..10:00Z)
    const conflict = await CalendarConflictService.checkConflicts({
      tenantId: "t1",
      callerUserId: "u2",
      startDate: new Date("2026-07-20T09:15:00.000Z"),
      endDate: new Date("2026-07-20T09:45:00.000Z"),
      attendeeIds: ["u1"],
    });
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.attendeeConflicts[0]?.attendeeId).toBe("u1");

    // Meeting attendee overlap
    store.meetings.push({
      id: "mtg-99",
      tenantId: "t1",
      title: "Board Review",
      organizerId: "emp-other",
      startTime: new Date("2026-07-21T14:00:00.000Z"),
      endTime: new Date("2026-07-21T15:00:00.000Z"),
      status: "scheduled",
      attendees: [{ employeeId: "emp2", rsvpStatus: "accepted" }],
    });
    const mtgConflict = await CalendarConflictService.checkConflicts({
      tenantId: "t1",
      callerUserId: "u1",
      startDate: new Date("2026-07-21T14:30:00.000Z"),
      endDate: new Date("2026-07-21T15:15:00.000Z"),
      attendeeIds: ["u2"],
    });
    expect(mtgConflict.hasConflict).toBe(true);
    expect(mtgConflict.attendeeConflicts[0]?.conflictingEventTitle).toBe("Board Review");

    const badDateRes = await reqJson(app, "POST", "/api/calendar/check-conflicts", {
      startDate: "not-a-date",
      endDate: "2026-07-21T15:00:00.000Z",
    });
    expect(badDateRes.status).toBe(400);
  });
});
