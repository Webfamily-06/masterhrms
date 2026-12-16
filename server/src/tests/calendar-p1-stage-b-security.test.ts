import { describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

async function reqHttp(
  app: express.Express,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: any
) {
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const port = (srv.address() as any).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

describe("Calendar P1 Stage B — Test Matrix C: HR & Employee Collaboration Security Hardening", () => {
  it("enforces role permissions, blocks overbroad hrm.todo.view escalation, rejects cross-tenant injection, invalid dates/tz, missing tenant, and protects private events", async () => {
    const tenantA = "tenant-sec-a";
    let authUser: any = {
      userId: "user-hr-1",
      tenantId: tenantA,
      roles: ["hr_manager"],
      permissions: ["hrm.events.view_calendar", "hrm.events.create"],
      deniedPermissions: [],
      email: "hr@a.com",
    };

    const storedEvents = new Map<string, any>([
      [
        "priv-emp-2",
        {
          id: "priv-emp-2",
          tenantId: tenantA,
          userId: "emp-2",
          title: "Private Doctor Visit",
          description: "",
          startDate: new Date("2026-12-22T10:00:00Z"),
          endDate: new Date("2026-12-22T11:00:00Z"),
          allDay: false,
          category: "personal",
          visibility: "private",
          status: "confirmed",
          shares: [],
        },
      ],
      [
        "own-emp-1",
        {
          id: "own-emp-1",
          tenantId: tenantA,
          userId: "emp-1",
          title: "Emp 1 Focus Block",
          description: "",
          startDate: new Date("2026-12-22T14:00:00Z"),
          endDate: new Date("2026-12-22T15:00:00Z"),
          allDay: false,
          category: "personal",
          visibility: "private",
          status: "confirmed",
          shares: [],
        },
      ],
    ]);

    const getEventsSpy = vi.fn(async (_t: string, opts: any) => [
      { id: "sample", isHRPassed: opts.isHR },
    ]);

    const mockDb = {
      tenant: { findUnique: vi.fn(async () => ({ id: tenantA, timezone: "UTC" })) },
      userRoleAssignment: { findUnique: vi.fn(async () => null) },
      userPermissionOverride: { findMany: vi.fn(async () => []) },
      employee: {
        findFirst: vi.fn(async ({ where }: any) =>
          where?.userId === "emp-1" ? { id: "emp-rec-1", userId: "emp-1", departmentId: "d1" } : null
        ),
        findMany: vi.fn(async ({ where }: any) => {
          const ids: string[] = where?.userId?.in || [];
          return ids.includes("emp-1") ? [{ userId: "emp-1" }] : [];
        }),
      },
      user: {
        findMany: vi.fn(async ({ where }: any) => {
          const ids: string[] = where?.id?.in || [];
          return ids.includes("emp-1") ? [{ id: "emp-1" }] : [];
        }),
      },
      calendarAuditLog: { create: vi.fn(async () => ({})) },
      calendarEvent: {
        findFirst: vi.fn(async ({ where }: any) => {
          const ev = storedEvents.get(where?.id);
          if (!ev || (where?.tenantId && ev.tenantId !== where.tenantId)) return null;
          return ev;
        }),
        create: vi.fn(async ({ data }: any) => {
          const row = { id: `ce-${storedEvents.size + 1}`, ...data };
          storedEvents.set(row.id, row);
          return row;
        }),
        delete: vi.fn(async ({ where }: any) => {
          const ev = storedEvents.get(where.id);
          storedEvents.delete(where.id);
          return ev;
        }),
      },
    };

    vi.resetModules();
    vi.doMock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
    vi.doMock("../context/tenant-context", () => ({
      getTenantContext: () => ({ tenantId: authUser.tenantId, userId: authUser.userId, db: mockDb }),
      getTenantDb: () => mockDb,
      requireTenantDb: () => mockDb,
    }));
    vi.doMock("../context/tenant-context.js", () => ({
      getTenantContext: () => ({ tenantId: authUser.tenantId, userId: authUser.userId, db: mockDb }),
      getTenantDb: () => mockDb,
      requireTenantDb: () => mockDb,
    }));
    vi.doMock("../middleware/auth", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...authUser };
        next();
      },
    }));
    vi.doMock("../middleware/auth.js", () => ({
      requireAuth: (req: any, _res: any, next: any) => {
        req.user = { ...authUser };
        next();
      },
    }));
    vi.doMock("../middleware/tenant-context.middleware", () => ({
      resolveTenantContext: (req: any, res: any, next: any) => {
        if (!req.user?.tenantId) return res.status(403).json({ error: "Tenant context required" });
        next();
      },
    }));
    vi.doMock("../middleware/tenant-context.middleware.js", () => ({
      resolveTenantContext: (req: any, res: any, next: any) => {
        if (!req.user?.tenantId) return res.status(403).json({ error: "Tenant context required" });
        next();
      },
    }));

    // Mock CalendarService partially preserving real createEvent & deleteEvent while spying getEvents
    const actualCalSvc = await vi.importActual<any>("../services/calendar.service");
    vi.doMock("../services/calendar.service", () => ({
      CalendarService: {
        ...actualCalSvc.CalendarService,
        getEvents: getEventsSpy,
        createEvent: actualCalSvc.CalendarService.createEvent,
        deleteEvent: actualCalSvc.CalendarService.deleteEvent,
      },
    }));
    vi.doMock("../services/calendar.service.js", () => ({
      CalendarService: {
        ...actualCalSvc.CalendarService,
        getEvents: getEventsSpy,
        createEvent: actualCalSvc.CalendarService.createEvent,
        deleteEvent: actualCalSvc.CalendarService.deleteEvent,
      },
    }));

    const { hrCollaborationRouter } = await import("../routes/hr-collaboration.routes");
    const { meCollaborationRouter } = await import("../routes/me-collaboration.routes");
    const app = express();
    app.use(express.json());
    app.use("/api/v1/hr", hrCollaborationRouter);
    app.use("/api/v1/me", meCollaborationRouter);

    // 1. HR with valid hrm.events.view_calendar succeeds and gets effectiveIsHR=true
    const hrOk = await reqHttp(app, "GET", "/api/v1/hr/calendar/events");
    expect(hrOk.status).toBe(200);
    expect(getEventsSpy).toHaveBeenLastCalledWith(tenantA, expect.objectContaining({ isHR: true }));

    // 2. User with ONLY hrm.todo.view is blocked from /hr/calendar/events (403, NOT escalated!)
    authUser = {
      userId: "todo-only-user",
      tenantId: tenantA,
      roles: ["employee"],
      permissions: ["hrm.todo.view"],
      deniedPermissions: [],
    };
    const todoOnly = await reqHttp(app, "GET", "/api/v1/hr/calendar/events");
    expect(todoOnly.status).toBe(403);
    expect(todoOnly.data.code).toBe("CALENDAR_VIEW_FORBIDDEN");

    // 3. Manager with plain hrm.events.view gets manager access with effectiveIsHR=false (not admin!)
    authUser = {
      userId: "mgr-1",
      tenantId: tenantA,
      roles: ["manager"],
      permissions: ["hrm.events.view"],
      deniedPermissions: [],
    };
    const mgrOk = await reqHttp(app, "GET", "/api/v1/hr/calendar/events");
    expect(mgrOk.status).toBe(200);
    expect(getEventsSpy).toHaveBeenLastCalledWith(tenantA, expect.objectContaining({ isHR: false }));

    // 4. HR Admin CANNOT delete another employee's private event via DELETE /hr/calendar/events/:id
    authUser = { userId: "hr-admin-1", tenantId: tenantA, roles: ["hr_admin"], permissions: [], deniedPermissions: [] };
    const delPriv = await reqHttp(app, "DELETE", "/api/v1/hr/calendar/events/priv-emp-2");
    expect(delPriv.status).toBe(403);
    expect(storedEvents.has("priv-emp-2")).toBe(true);

    // 5. Cross-tenant recipient injection on POST /hr/calendar/events blocked with 400
    const crossShareRes = await reqHttp(app, "POST", "/api/v1/hr/calendar/events", {
      title: "Team Lunch",
      startDate: "2026-12-23T12:00:00Z",
      endDate: "2026-12-23T13:00:00Z",
      recipientIds: ["foreign-tenant-user"],
    });
    expect(crossShareRes.status).toBe(400);
    expect(crossShareRes.data.code).toBe("CROSS_TENANT_SHARING_FORBIDDEN");

    // 6. Invalid date, >730-day window, invalid timezone & invalid recurrence ref rejected cleanly
    expect(
      (await reqHttp(app, "GET", "/api/v1/hr/calendar/events?startDate=not-a-date")).status
    ).toBe(400);
    expect(
      (
        await reqHttp(
          app,
          "GET",
          "/api/v1/hr/calendar/events?startDate=2020-01-01T00:00:00Z&endDate=2026-12-31T00:00:00Z"
        )
      ).status
    ).toBe(400);
    expect(
      (
        await reqHttp(app, "POST", "/api/v1/hr/calendar/events", {
          title: "Bad TZ",
          startDate: "2026-12-23T12:00:00Z",
          endDate: "2026-12-23T13:00:00Z",
          timezone: "Invalid/Zone",
        })
      ).status
    ).toBe(400);
    expect((await reqHttp(app, "DELETE", "/api/v1/hr/calendar/events/rec-badid")).status).toBe(400);

    // 7. Employee /me routes: own delete succeeds, deleting another employee's private event fails (403)
    authUser = { userId: "emp-1", tenantId: tenantA, roles: ["employee"], permissions: [], deniedPermissions: [] };
    expect((await reqHttp(app, "GET", "/api/v1/me/calendar/events")).status).toBe(200);
    expect(
      (await reqHttp(app, "POST", "/api/v1/me/calendar/events", {
        title: "Dentist",
        startDate: "2026-12-24T09:00:00Z",
        endDate: "2026-12-24T10:00:00Z",
        visibility: "organization", // employee cannot escalate to org broadcast on /me!
      })).data.visibility
    ).toBe("team");
    expect((await reqHttp(app, "DELETE", "/api/v1/me/calendar/events/priv-emp-2")).status).toBe(403);
    expect((await reqHttp(app, "DELETE", "/api/v1/me/calendar/events/own-emp-1")).status).toBe(200);

    // 8. Missing tenant context rejected cleanly
    authUser = { userId: "emp-no-tenant", tenantId: undefined, roles: ["employee"], permissions: [] };
    expect((await reqHttp(app, "GET", "/api/v1/me/calendar/events")).status).toBe(403);
    expect((await reqHttp(app, "GET", "/api/v1/hr/calendar/events")).status).toBe(403);
  });
});
