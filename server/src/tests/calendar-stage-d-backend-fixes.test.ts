import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { state, mockPrisma } = vi.hoisted(() => {
  const settings: any[] = [];
  const tenants = new Map<string, any>([
    ["t1", { id: "t1", name: "Acme Corp", logoUrl: "https://cdn.example.com/logo.png", subscription: { status: "active" } }],
    ["t-susp", { id: "t-susp", name: "Suspended Org", logoUrl: null, subscription: { status: "suspended" } }],
  ]);
  const meetings: any[] = [];
  const meetingAttendees: any[] = [];
  const actionItems: any[] = [];
  const employees: any[] = [];
  const overrides: any[] = [];
  let authUser: any = null;
  let lastTenantSelect: any = null;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async ({ where, select }: any) => {
        lastTenantSelect = select || null;
        if (select && "status" in select) {
          throw new Error("PrismaClientValidationError: Unknown field 'status' for select statement on model 'Tenant'");
        }
        return clone(tenants.get(where?.id) || null);
      }),
    },
    tenantAddon: { findFirst: vi.fn(async () => null) },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: {
      findMany: vi.fn(async ({ where }: any) =>
        clone(overrides.filter((o) => o.userId === where?.userId && o.tenantId === where?.tenantId))
      ),
    },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = settings.find((s) => s.scope === where?.scope && s.scopeId === where?.scopeId && s.key === where?.key);
        return hit ? clone(hit) : null;
      }),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const k = where?.scope_scopeId_key || {};
        const idx = settings.findIndex((s) => s.scope === k.scope && s.scopeId === k.scopeId && s.key === k.key);
        if (idx >= 0) {
          settings[idx] = { ...settings[idx], ...clone(update) };
          return clone(settings[idx]);
        }
        const rec = { id: `set-${settings.length + 1}`, ...clone(create) };
        settings.push(rec);
        return clone(rec);
      }),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = employees.find((e) => e.tenantId === where?.tenantId && (!where?.userId || e.userId === where.userId));
        return hit ? clone(hit) : null;
      }),
      findMany: vi.fn(async () => []),
    },
    meeting: {
      count: vi.fn(async ({ where }: any) => meetings.filter((m) => m.tenantId === where?.tenantId).length),
      findFirst: vi.fn(async ({ where }: any) => {
        const m = meetings.find((row) => row.id === where?.id && row.tenantId === where?.tenantId);
        if (!m) return null;
        const copy = clone(m);
        if (where?.id) {
          copy.attendees = clone(meetingAttendees.filter((a) => a.meetingId === m.id));
        }
        return copy;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = meetings.findIndex((row) => row.id === where?.id);
        if (idx < 0) throw new Error("P2025");
        meetings[idx] = { ...meetings[idx], ...clone(data) };
        return clone(meetings[idx]);
      }),
    },
    meetingAttendee: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = where?.meetingId_employeeId;
        const idx = meetingAttendees.findIndex((a) => a.meetingId === key.meetingId && a.employeeId === key.employeeId);
        if (idx >= 0) {
          meetingAttendees[idx] = { ...meetingAttendees[idx], ...clone(update) };
          return clone(meetingAttendees[idx]);
        }
        const rec = { id: `att-${meetingAttendees.length + 1}`, ...clone(create) };
        meetingAttendees.push(rec);
        return clone(rec);
      }),
    },
    meetingRoom: { count: vi.fn(async () => 0), findFirst: vi.fn(async () => null) },
    meetingActionItem: {
      count: vi.fn(async ({ where }: any) => {
        const statuses: string[] = where?.status?.in || (typeof where?.status === "string" ? [where.status] : []);
        return actionItems.filter(
          (i) => i.tenantId === where?.tenantId && (statuses.length === 0 || statuses.includes(i.status))
        ).length;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = actionItems.find((i) => i.id === where?.id && i.tenantId === where?.tenantId);
        return hit ? clone(hit) : null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = actionItems.findIndex((i) => i.id === where?.id);
        if (idx < 0) throw new Error("P2025");
        actionItems[idx] = { ...actionItems[idx], ...clone(data) };
        return clone(actionItems[idx]);
      }),
    },
    calendarEvent: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null), create: vi.fn(async ({ data }: any) => data), updateMany: vi.fn(async () => ({ count: 0 })) },
    user: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  return {
    state: {
      settings,
      meetings,
      meetingAttendees,
      actionItems,
      employees,
      overrides,
      setAuth(u: any) {
        authUser = u;
      },
      getAuth() {
        return authUser;
      },
      getLastTenantSelect() {
        return lastTenantSelect;
      },
      reset() {
        settings.length = 0;
        meetings.length = 0;
        meetingAttendees.length = 0;
        actionItems.length = 0;
        employees.length = 0;
        overrides.length = 0;
        lastTenantSelect = null;
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../prisma.js", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => ({ tenantId: state.getAuth()?.tenantId || "t1" }),
}));
vi.mock("../context/tenant-context.js", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => ({ tenantId: state.getAuth()?.tenantId || "t1" }),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.getAuth();
    next();
  },
}));
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.getAuth();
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
vi.mock("../services/notification.service.js", () => ({
  NotificationService: { createNotification: vi.fn(async () => ({})) },
}));

import { calendarRouter } from "../routes/calendar.routes";
import { meMeetingsRouter } from "../routes/me-meetings.routes";
import { hrMeetingsRouter } from "../routes/hr-meetings.routes";
import { BookingConferencingService, InMemoryBookingConferencingStore } from "../services/booking-conferencing.service";
import { MeetingService } from "../services/meeting.service";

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

describe("Stage D Wave 1 — Public Booking Prisma Fix, Disabled Provider Guard, Past Slot Rejection & Meeting IDOR Fixes", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);
  app.use("/api/v1/me/meetings", meMeetingsRouter);
  app.use("/api/hr/meetings", hrMeetingsRouter);

  beforeEach(() => {
    state.reset();
    BookingConferencingService.resetStore();
  });

  it("assertActivePublicTenant queries Tenant subscription status (not invalid Tenant.status), rejects suspended subscriptions, and returns public workspace identity", async () => {
    BookingConferencingService.setStore(new InMemoryBookingConferencingStore());
    await BookingConferencingService.saveBookingType("t1", {
      title: "Stage D Intro",
      slug: "intro",
      hostName: "Host A",
      timezone: "UTC",
      durationMinutes: 30,
      weeklyAvailability: { 1: [{ start: "09:00", end: "12:00" }] },
    });

    const activeRes = await reqJson(app, "GET", "/api/calendar/public/bookings/t1/intro");
    expect(activeRes.status).toBe(200);
    expect(activeRes.data.data.workspaceName).toBe("Acme Corp");
    expect(state.getLastTenantSelect()).not.toHaveProperty("status");

    const suspRes = await reqJson(app, "GET", "/api/calendar/public/bookings/t-susp/intro");
    expect(suspRes.status).toBe(404);
    expect(suspRes.data.code).toBe("TENANT_NOT_FOUND");
  });

  it("excludes/rejects past slots on public booking routes and rejects configured-but-disabled conferencing providers", async () => {
    const memStore = new InMemoryBookingConferencingStore();
    BookingConferencingService.setStore(memStore);

    await BookingConferencingService.saveProviderConfig("t1", "zoom", {
      enabled: false,
      config: { accountId: "acc_1", clientId: "cid_1" },
      secrets: { clientSecret: "sec_123456" },
    });

    await expect(
      BookingConferencingService.provisionMeetingRoom("t1", {
        providerId: "zoom",
        title: "Disabled Zoom",
        startIso: "2028-05-01T10:00:00.000Z",
        durationMinutes: 30,
      })
    ).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED", statusCode: 422 });

    await BookingConferencingService.saveBookingType("t1", {
      title: "Public Consult",
      slug: "consult",
      hostName: "Host",
      timezone: "UTC",
      durationMinutes: 30,
      weeklyAvailability: { 1: [{ start: "09:00", end: "11:00" }] },
    });

    const pastSlots = await reqJson(app, "GET", "/api/calendar/public/bookings/t1/consult/slots?date=2025-01-06");
    expect(pastSlots.status).toBe(200);
    expect(pastSlots.data.data.slots).toHaveLength(0);

    const pastBook = await reqJson(app, "POST", "/api/calendar/public/bookings/t1/consult/book", {
      dateYmd: "2025-01-06",
      startTime: "09:00",
      inviteeName: "Past Visitor",
      inviteeEmail: "past@example.com",
    });
    expect(pastBook.status).toBe(400);
    expect(pastBook.data.code).toBe("SLOT_IN_PAST");
  });

  it("prevents cross-tenant and non-assignee/non-invitee IDORs on MeetingService and /me/meetings routes, and enforces explicit DENY on /hr/meetings", async () => {
    state.employees.push(
      { id: "emp-t1-a", tenantId: "t1", userId: "u-a", status: "active" },
      { id: "emp-t1-b", tenantId: "t1", userId: "u-b", status: "active" }
    );
    state.meetings.push({
      id: "mtg-t2",
      tenantId: "t2",
      organizerId: "emp-t2",
      title: "Tenant 2 Board",
      status: "scheduled",
    });
    state.meetings.push({
      id: "mtg-t1-private",
      tenantId: "t1",
      organizerId: "emp-t1-b",
      title: "HR Confidential",
      status: "scheduled",
    });
    state.actionItems.push({
      id: "ai-t1-b",
      tenantId: "t1",
      assigneeId: "emp-t1-b",
      creatorId: "emp-t1-b",
      status: "not_started",
    });
    state.actionItems.push({
      id: "ai-t2",
      tenantId: "t2",
      assigneeId: "emp-t2",
      creatorId: "emp-t2",
      status: "open",
    });

    state.setAuth({ userId: "u-a", id: "u-a", tenantId: "t1", roles: ["employee"] });

    // Cross-tenant action item IDOR blocked
    const crossAi = await reqJson(app, "PATCH", "/api/v1/me/meetings/action-items/ai-t2", { status: "completed" });
    expect(crossAi.status).toBe(404);

    // Same-tenant non-assignee IDOR blocked
    const otherEmpAi = await reqJson(app, "PATCH", "/api/v1/me/meetings/action-items/ai-t1-b", { status: "completed" });
    expect(otherEmpAi.status).toBe(403);

    // Cross-tenant meeting RSVP blocked
    const crossRsvp = await reqJson(app, "POST", "/api/v1/me/meetings/mtg-t2/rsvp", { rsvpStatus: "accepted" });
    expect(crossRsvp.status).toBe(404);

    // Uninvited employee RSVP blocked
    const uninvitedRsvp = await reqJson(app, "POST", "/api/v1/me/meetings/mtg-t1-private/rsvp", { rsvpStatus: "accepted" });
    expect(uninvitedRsvp.status).toBe(403);

    // Non-participant employee reading /hr/meetings/:id blocked
    const readOtherMtg = await reqJson(app, "GET", "/api/hr/meetings/mtg-t1-private");
    expect(readOtherMtg.status).toBe(403);

    // Invited employee RSVP works with valid status
    state.meetingAttendees.push({ id: "ma-1", meetingId: "mtg-t1-private", employeeId: "emp-t1-a", rsvpStatus: "pending" });
    const validRsvp = await reqJson(app, "POST", "/api/v1/me/meetings/mtg-t1-private/rsvp", { rsvpStatus: "accepted" });
    expect(validRsvp.status).toBe(200);
    expect(validRsvp.data.rsvpStatus).toBe("accepted");

    // Overview counts not_started + in_progress + open
    const ov = await MeetingService.getOverview("t1");
    expect(ov.openActionItems).toBe(1);

    // Explicit DENY blocks even HR Admin on /api/hr/meetings
    state.setAuth({ userId: "hr-denied", id: "hr-denied", tenantId: "t1", roles: ["hr_admin"] });
    state.overrides.push({ userId: "hr-denied", tenantId: "t1", permissionCode: "hrm.meetings.manage", effect: "DENY" });
    const deniedMutate = await reqJson(app, "POST", "/api/hr/meetings/mtg-t1-private/cancel", {});
    expect(deniedMutate.status).toBe(403);
    expect(deniedMutate.data.code).toBe("RBAC_EXPLICIT_DENY");
  });
});
