import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma, sentNotifications } = vi.hoisted(() => {
  const calendarEvents = new Map<string, any>();
  const notifications: any[] = [];
  const employees: any[] = [];
  const users = new Map<string, any>();
  const profiles = new Map<string, any>();
  let currentAuthUser: any = null;
  let seq = 0;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: { findUnique: vi.fn(async () => ({ id: "t1", timezone: "UTC" })) },
    setting: { findFirst: vi.fn(async () => null) },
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
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => clone(employees)),
    },
    meeting: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    trainingSession: { findMany: vi.fn(async () => []) },
    leaveRequest: { findMany: vi.fn(async () => []) },
    holiday: { findMany: vi.fn(async () => []) },
    holidayType: { findMany: vi.fn(async () => []) },
    jobCandidateInterview: { findMany: vi.fn(async () => []) },
    candidateOnboarding: { findMany: vi.fn(async () => []) },
    workspaceTodo: { findMany: vi.fn(async () => []) },
    calendarEvent: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const id = `ce-${++seq}`;
        const rec = { id, ...clone(data), createdAt: new Date(), updatedAt: new Date() };
        calendarEvents.set(id, rec);
        return clone(rec);
      }),
    },
    calendarEventShare: { createMany: vi.fn(async () => ({ count: 1 })) },
    calendarEventReminder: { createMany: vi.fn(async () => ({ count: 0 })) },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  return {
    store: {
      calendarEvents,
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
        employees.length = 0;
        notifications.length = 0;
        users.clear();
        profiles.clear();
      },
    },
    sentNotifications: notifications,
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
  NotificationService: {
    createNotification: vi.fn(async (payload: any) => {
      sentNotifications.push(payload);
      return {};
    }),
  },
}));
vi.mock("../services/pusher.service", () => ({
  PusherService: { triggerUserEvent: vi.fn(async () => {}) },
}));

import { calendarRouter } from "../routes/calendar.routes";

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

describe("CAL-DEF-018: Input Validation, Category Compatibility & Notification Action URL", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    store.reset();
    store.users.set("u1", { id: "u1", email: "u1@t1.local" });
    store.users.set("u2", { id: "u2", email: "u2@t1.local" });
    store.profiles.set("u1", { userId: "u1", tenantId: "t1", fullName: "Owner" });
    store.profiles.set("u2", { userId: "u2", tenantId: "t1", fullName: "Invitee" });
    store.setAuth({ userId: "u1", id: "u1", tenantId: "t1", roles: ["employee"], permissions: [] });
  });

  it("rejects non-string title (400 instead of 500), invalid timezone/recurrenceUntil/allDay range, and accepts personal category with role-neutral notification actionUrl", async () => {
    const futureStart = new Date(Date.now() + 86400000).toISOString();
    const earlierEnd = new Date(Date.now() + 3600000).toISOString();
    const futureEnd = new Date(Date.now() + 90000000).toISOString();

    const nonStringTitle = await reqJson(app, "POST", "/api/calendar/events", {
      title: 12345,
      startDate: futureStart,
    });
    expect(nonStringTitle.status).toBe(400);

    const badAllDayRange = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Inverted All Day",
      startDate: futureStart,
      endDate: earlierEnd,
      allDay: true,
    });
    expect(badAllDayRange.status).toBe(400);
    expect(badAllDayRange.data.code).toBe("INVALID_TIME_RANGE");

    const badTz = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Bad TZ",
      startDate: futureStart,
      endDate: futureEnd,
      timezone: "Not/A_Zone",
    });
    expect(badTz.status).toBe(400);
    expect(badTz.data.code).toBe("INVALID_TIMEZONE");

    const badPreview = await reqJson(app, "POST", "/api/calendar/recurrence/preview", {
      startDate: futureStart,
      recurrenceRule: "INVALID_RULE",
      timezone: "Invalid/Zone",
    });
    expect(badPreview.status).toBe(400);

    const validPersonal = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Personal Dentist",
      startDate: futureStart,
      endDate: futureEnd,
      category: "personal",
      sharedWith: ["u2"],
    });
    expect(validPersonal.status).toBe(201);
    expect(sentNotifications.length).toBeGreaterThan(0);
    expect(sentNotifications[0].actionUrl).toMatch(/^\/calendar/);
    expect(sentNotifications[0].actionUrl).not.toContain("/hr/calendar");
  });
});
