import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma } = vi.hoisted(() => {
  const calendarEvents = new Map<string, any>();
  const calendarShares: any[] = [];
  const employees = new Map<string, any>();
  const users = new Map<string, any>();
  const profiles = new Map<string, any>();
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
          .filter((u) => {
            if (where?.id?.in && !where.id.in.includes(u.id)) return false;
            const p = profiles.get(u.id);
            if (where?.profile?.tenantId && (!p || p.tenantId !== where.profile.tenantId)) return false;
            return true;
          })
          .map((u) => ({ ...clone(u), profile: clone(profiles.get(u.id) || null) }))
      ),
      findFirst: vi.fn(async () => null),
    },
    employee: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        Array.from(employees.values())
          .filter((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (where?.OR) {
              return where.OR.some(
                (c: any) => (c.id?.in && c.id.in.includes(e.id)) || (c.userId?.in && c.userId.in.includes(e.userId))
              );
            }
            return true;
          })
          .map(clone)
      ),
      findFirst: vi.fn(async () => null),
    },
    meetingRoom: { findFirst: vi.fn(async () => null) },
    meeting: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    calendarEvent: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async ({ where }: any) => {
        const ev = calendarEvents.get(where?.id);
        return ev && ev.tenantId === where?.tenantId ? { ...clone(ev), shares: [], reminders: [] } : null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `ce-${++seq}`;
        const rec = { id, ...clone(data), createdAt: new Date(), updatedAt: new Date() };
        calendarEvents.set(id, rec);
        return clone(rec);
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const upd = { ...calendarEvents.get(where.id), ...clone(data) };
        calendarEvents.set(where.id, upd);
        return clone(upd);
      }),
    },
    calendarEventShare: {
      createMany: vi.fn(async ({ data }: any) => {
        for (const d of data) calendarShares.push({ id: `sh-${++seq}`, ...clone(d) });
        return { count: data.length };
      }),
      upsert: vi.fn(async ({ create }: any) => {
        const rec = { id: `sh-${++seq}`, ...clone(create) };
        calendarShares.push(rec);
        return clone(rec);
      }),
    },
    calendarEventReminder: { createMany: vi.fn(async () => ({ count: 0 })) },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
    setting: { findFirst: vi.fn(async () => null) },
  };

  return {
    store: {
      calendarEvents,
      calendarShares,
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
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = store.getAuth();
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/tenant-context.middleware.js", () => ({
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
import { hrCollaborationRouter } from "../routes/hr-collaboration.routes";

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

describe("CAL-DEF-009: Canonical User.id Share Resolution & HR Collab Recipient Persistence", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);
  app.use("/api/v1/hr", hrCollaborationRouter);

  beforeEach(() => {
    store.reset();
    store.users.set("user-org", { id: "user-org", email: "org@t1.local" });
    store.users.set("user-rec", { id: "user-rec", email: "rec@t1.local" });
    store.profiles.set("user-org", { userId: "user-org", tenantId: "t1", fullName: "Organizer" });
    store.profiles.set("user-rec", { userId: "user-rec", tenantId: "t1", fullName: "Recipient User" });
    store.employees.set("emp-rec-id", { id: "emp-rec-id", tenantId: "t1", userId: "user-rec", status: "active" });

    store.users.set("user-t2", { id: "user-t2", email: "t2@t2.local" });
    store.profiles.set("user-t2", { userId: "user-t2", tenantId: "t2", fullName: "Foreign User" });
  });

  it("resolves Employee.id to canonical User.id on share and rejects ambiguous 'all' or cross-tenant IDs", async () => {
    store.setAuth({ userId: "user-org", id: "user-org", tenantId: "t1", roles: ["hr_admin"], permissions: [] });
    const futureStart = new Date(Date.now() + 86400000).toISOString();
    const futureEnd = new Date(Date.now() + 90000000).toISOString();

    const badAll = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Bad All Share",
      startDate: futureStart,
      endDate: futureEnd,
      sharedWith: ["all"],
    });
    expect(badAll.status).toBe(400);
    expect(badAll.data.code).toBe("INVALID_RECIPIENT");

    const badCross = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Bad Cross Share",
      startDate: futureStart,
      endDate: futureEnd,
      sharedWith: ["user-t2"],
    });
    expect(badCross.status).toBe(400);
    expect(badCross.data.code).toBe("CROSS_TENANT_SHARING_FORBIDDEN");

    const goodEmpResolve = await reqJson(app, "POST", "/api/calendar/events", {
      title: "Canonical Resolve",
      startDate: futureStart,
      endDate: futureEnd,
      sharedWith: ["emp-rec-id"],
    });
    expect(goodEmpResolve.status).toBe(201);
    expect(store.calendarShares.some((s) => s.recipientId === "user-rec")).toBe(true);
    expect(store.calendarShares.some((s) => s.recipientId === "emp-rec-id")).toBe(false);
  });

  it("POST /api/v1/hr/calendar/events persists recipientIds as canonical CalendarEventShare rows", async () => {
    store.setAuth({ userId: "user-org", id: "user-org", tenantId: "t1", roles: ["hr_admin"], permissions: [] });
    const start = new Date(Date.now() + 86400000).toISOString();
    const end = new Date(Date.now() + 90000000).toISOString();

    const hrCreate = await reqJson(app, "POST", "/api/v1/hr/calendar/events", {
      title: "HR Broadcast Share",
      startDate: start,
      endDate: end,
      recipientIds: ["emp-rec-id"],
    });
    expect(hrCreate.status).toBe(201);
    expect(store.calendarShares.some((s) => s.eventId === hrCreate.data.id && s.recipientId === "user-rec")).toBe(true);
  });
});
