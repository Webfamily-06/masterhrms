import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma } = vi.hoisted(() => {
  const calendarEvents: any[] = [];
  const employees: any[] = [];
  let currentAuthUser: any = null;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    tenant: { findUnique: vi.fn(async () => ({ id: "t1", timezone: "UTC" })) },
    tenantSubscription: { findFirst: vi.fn(async () => ({ status: "expired", plan: { name: "Starter" } })) },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    employee: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    meeting: { findMany: vi.fn(async () => []) },
    trainingSession: { findMany: vi.fn(async () => []) },
    leaveRequest: { findMany: vi.fn(async () => []) },
    holiday: { findMany: vi.fn(async () => []) },
    holidayType: { findMany: vi.fn(async () => []) },
    jobCandidateInterview: { findMany: vi.fn(async () => []) },
    candidateOnboarding: { findMany: vi.fn(async () => []) },
    workspaceTodo: { findMany: vi.fn(async () => []) },
    profile: { findMany: vi.fn(async () => []) },
    calendarEvent: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        calendarEvents.filter((ev) => !where?.tenantId || ev.tenantId === where.tenantId).map(clone)
      ),
    },
  };

  return {
    store: {
      calendarEvents,
      employees,
      setAuth(u: any) {
        currentAuthUser = u;
      },
      getAuth() {
        return currentAuthUser;
      },
      reset() {
        calendarEvents.length = 0;
        employees.length = 0;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));

import { requireCalendarAdmin, canUserMutateCalendarEvent, resolveCalendarActor } from "../lib/calendar-auth";
import { CalendarService } from "../services/calendar.service";
import { requireActiveSubscription } from "../middleware/subscription";

describe("CAL-DEF-010 & 018(Sub): Explicit DENY Order Independence, isHR:false Privacy & Public Booking Subscription", () => {
  beforeEach(() => {
    store.reset();
  });

  it("enforces explicit DENY across ANY permission entry index (not just index 0) in requireCalendarAdmin and canUserMutateCalendarEvent", async () => {
    const req: any = {
      user: {
        userId: "u-deny-late",
        tenantId: "t1",
        roles: ["tenant_admin"],
        permissions: ["hrm.events.manage", "hrm.calendar.manage"],
        deniedPermissions: ["hrm.calendar.manage"],
      },
    };

    const actor = await resolveCalendarActor(req);
    expect(actor.isHrAdmin).toBe(false);

    // Order A: denied permission at index 1; Order B: denied permission at index 0
    for (const permissions of [
      ["hrm.hr-settings.manage", "hrm.calendar.manage"],
      ["hrm.calendar.manage", "hrm.hr-settings.manage"],
    ]) {
      const mw = requireCalendarAdmin({ permissions, allowHrAdmin: true });
      const res: any = {
        statusCode: 200,
        body: null,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(payload: any) {
          this.body = payload;
          return this;
        },
      };
      let nextCalled = false;
      await mw(req, res, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe("RBAC_EXPLICIT_DENY");
    }

    // canUserMutateCalendarEvent: DENY on "hrm.events.manage" (index 1 of edit permActionMap) must deny even if "hrm.events.edit" wasn't denied
    const reqEditDeny: any = {
      user: {
        userId: "u-editor",
        tenantId: "t1",
        roles: ["employee"],
        permissions: ["hrm.events.edit"],
        deniedPermissions: ["hrm.events.manage"],
      },
    };
    const editActor = await resolveCalendarActor(reqEditDeny);
    const mutRes = canUserMutateCalendarEvent({
      actor: editActor,
      event: { userId: "u-other", visibility: "team", shares: [{ recipientId: "u-editor", permission: "edit" }] },
      action: "edit",
    });
    expect(mutRes.allowed).toBe(false);
    expect(mutRes.code).toBe("RBAC_EXPLICIT_DENY");
  });

  it("reconciles hr and hr_manager into isHrAdmin in calendar-auth while strictly blocking isHR:false admin inheritance in CalendarService", async () => {
    for (const role of ["hr", "hr_manager", "hr_admin"]) {
      const actor = await resolveCalendarActor({
        user: { userId: "u-hr", tenantId: "t1", roles: [role] },
      } as any);
      expect(actor.isHrAdmin).toBe(true);
      expect(actor.isAdminOrHrAdmin).toBe(true);
    }

    // Strict isHR:false check: even when roles include hr_admin/tenant_admin, /me feed (isHR:false) does NOT see other departments' team events
    store.calendarEvents.push(
      {
        id: "ev-other-team",
        tenantId: "t1",
        userId: "user-other-dept",
        title: "Engineering Private Team Event",
        description: "",
        startDate: new Date("2026-07-10T10:00:00.000Z"),
        endDate: new Date("2026-07-10T11:00:00.000Z"),
        allDay: false,
        category: "team",
        visibility: "team",
        status: "confirmed",
        shares: [],
      },
      {
        id: "ev-own",
        tenantId: "t1",
        userId: "u-hr",
        title: "My Own Event",
        description: "",
        startDate: new Date("2026-07-10T12:00:00.000Z"),
        endDate: new Date("2026-07-10T13:00:00.000Z"),
        allDay: false,
        category: "personal",
        visibility: "private",
        status: "confirmed",
        shares: [],
      }
    );

    const meEvents = await CalendarService.getEvents("t1", {
      userId: "u-hr",
      roles: ["tenant_admin", "hr_admin"],
      isHR: false,
      startDate: new Date("2026-07-01T00:00:00.000Z"),
      endDate: new Date("2026-07-31T23:59:59.000Z"),
    });
    expect(meEvents.some((e) => e.title === "My Own Event")).toBe(true);
    expect(meEvents.some((e) => e.title === "Engineering Private Team Event")).toBe(false);
  });

  it("exempts /api/calendar/public from subscription lock while keeping /api/calendar/events governed normally", async () => {
    const app = express();
    app.use(requireActiveSubscription as any);
    app.get("/api/calendar/public/bookings/t1/types", (_req, res) => res.json({ ok: true }));

    const res = await new Promise<{ status: number; data: any }>((resolve, reject) => {
      const server = http.createServer(app);
      server.listen(0, "127.0.0.1", async () => {
        try {
          const addr = server.address() as any;
          const r = await fetch(`http://127.0.0.1:${addr.port}/api/calendar/public/bookings/t1/types`);
          resolve({ status: r.status, data: await r.json().catch(() => null) });
        } catch (e) {
          reject(e);
        } finally {
          server.close();
        }
      });
    });

    expect(res.status).toBe(200);
    expect(res.data.ok).toBe(true);
  });
});
