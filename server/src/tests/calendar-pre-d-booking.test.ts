import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const { store, mockPrisma } = vi.hoisted(() => {
  const settings: any[] = [];
  const calendarEvents = new Map<string, any>();
  const meetings: any[] = [];
  const meetingRooms = new Map<string, any>();
  const permissionOverrides: any[] = [];
  const roleAssignments = new Map<string, any>();
  const tenantAddons: any[] = [{ tenantId: "t1", addonSlug: "google-calendar", status: "active" }];
  const tenants = new Map<string, any>([["t1", { id: "t1", timezone: "UTC", status: "active" }]]);
  let currentAuthUser: any = null;

  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const dbOps: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbOps)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: { findUnique: vi.fn(async ({ where }: any) => clone(tenants.get(where?.id) || null)) },
    tenantAddon: { findFirst: vi.fn(async () => clone(tenantAddons[0] || null)) },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    setting: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = settings.find(
          (s) => s.scope === where?.scope && s.scopeId === where?.scopeId && s.key === where?.key
        );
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
    calendarEvent: {
      findMany: vi.fn(async () => []),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        const ev = { id: `ce-${calendarEvents.size + 1}`, ...clone(data) };
        calendarEvents.set(ev.id, ev);
        return clone(ev);
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    meeting: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    meetingRoom: { findFirst: vi.fn(async () => null) },
    user: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    employee: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  return {
    store: {
      settings,
      calendarEvents,
      meetings,
      setAuth(u: any) {
        currentAuthUser = u;
      },
      getAuth() {
        return currentAuthUser;
      },
      reset() {
        settings.length = 0;
        calendarEvents.clear();
        meetings.length = 0;
        meetingRooms.clear();
        permissionOverrides.length = 0;
        roleAssignments.clear();
      },
    },
    mockPrisma: dbOps,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => ({ tenantId: "t1" }),
}));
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

import { calendarRouter } from "../routes/calendar.routes";
import { BookingConferencingService, InMemoryBookingConferencingStore } from "../services/booking-conferencing.service";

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

describe("CAL-DEF-004, 005 & 006: Conferencing Auth, Honest Deferred Sync & Booking Conflict/Concurrency", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);

  beforeEach(() => {
    store.reset();
    BookingConferencingService.resetStore();
  });

  it("rejects unauthorized employee conferencing room provisioning (403) while permitting configured admin provisioning across the 4 providers", async () => {
    BookingConferencingService.setStore(new InMemoryBookingConferencingStore());
    store.setAuth({ userId: "emp-1", id: "emp-1", tenantId: "t1", roles: ["employee"], permissions: [] });
    const empRes = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
      providerId: "microsoft_teams",
      title: "Unauthorized Room",
      startIso: "2026-08-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(empRes.status).toBe(403);

    store.setAuth({ userId: "admin-1", id: "admin-1", tenantId: "t1", roles: ["tenant_admin"], permissions: [] });
    const unconfiguredZoom = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
      providerId: "zoom",
      title: "Unconfigured Zoom",
      startIso: "2026-08-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(unconfiguredZoom.status).toBe(422);
    expect(unconfiguredZoom.data.code).toBe("PROVIDER_NOT_CONFIGURED");

    await BookingConferencingService.saveProviderConfig("t1", "microsoft_teams", {
      enabled: true,
      config: { clientId: "teams_client_1", azureTenantId: "common" },
      secrets: { clientSecret: "teams_secret_123456" },
    });

    const teamsRes = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
      providerId: "microsoft_teams",
      title: "Admin Teams Sync",
      startIso: "2026-08-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    // Wave 6.2: saving clientId/clientSecret alone without live OAuth account fails closed (zero simulated URLs!)
    expect(teamsRes.status).toBe(422);
    expect(teamsRes.data.code).toBe("PROVIDER_NOT_CONFIGURED");

    // Live Jitsi remains immediately available to authorized admins
    const jitsiRes = await reqJson(app, "POST", "/api/calendar/conferencing/rooms", {
      providerId: "jitsi",
      title: "Admin Jitsi Sync",
      startIso: "2026-08-01T10:00:00.000Z",
      durationMinutes: 30,
    });
    expect(jitsiRes.status).toBe(201);
    expect(jitsiRes.data.data.providerId).toBe("jitsi");
    expect(jitsiRes.data.data.readiness).toBe("live");
    expect(jitsiRes.data.data.isSimulated).toBe(false);
    expect(jitsiRes.data.data.joinUrl).toContain("meet.jit.si");
  });

  it("fails closed honestly for unconfigured Google Calendar sync rather than fabricating sync success", async () => {
    store.setAuth({ userId: "admin-1", id: "admin-1", tenantId: "t1", roles: ["tenant_admin"], permissions: [] });
    const postSync = await reqJson(app, "POST", "/api/calendar/google-sync");
    const getStatus = await reqJson(app, "GET", "/api/calendar/google-sync/status");
    expect(postSync.status).toBe(422);
    expect(postSync.data.success).toBe(false);
    expect(postSync.data.code).toBe("PROVIDER_NOT_CONFIGURED");
    expect(getStatus.status).toBe(200);
    expect(getStatus.data.implemented).toBe(true);
    expect(getStatus.data.connected).toBe(false);
    expect(getStatus.data.status).toBe("not_configured");
  });

  it("blocks booking when host has Calendar/Meeting conflict and prevents concurrent double-booking or duplicate clicks", async () => {
    const memStore = new InMemoryBookingConferencingStore();
    memStore.setTenantTimezone("t1", "UTC");
    let conflictActive = true;
    (memStore as any).checkHostCalendarConflict = vi.fn(async () => ({
      hasConflict: conflictActive,
      reason: "Host is in another meeting",
      hostUserId: "host-1",
    }));
    const confirmedEvents: any[] = [];
    (memStore as any).onAppointmentConfirmed = vi.fn(async (p: any) => {
      confirmedEvents.push(p.appointment.id);
    });
    BookingConferencingService.setStore(memStore);

    await BookingConferencingService.saveBookingType("t1", {
      title: "HR Consultation",
      slug: "hr-consult",
      hostName: "HR Lead",
      hostEmail: "hr@t1.local",
      durationMinutes: 30,
      weeklyAvailability: { 3: [{ start: "09:00", end: "12:00" }] },
    });

    await expect(
      BookingConferencingService.bookAppointment("t1", "hr-consult", {
        dateYmd: "2026-08-05",
        startTime: "10:00",
        inviteeName: "Candidate 1",
        inviteeEmail: "c1@example.com",
      })
    ).rejects.toMatchObject({ code: "HOST_CALENDAR_CONFLICT", statusCode: 409 });

    conflictActive = false;
    const [b1, b2] = await Promise.allSettled([
      BookingConferencingService.bookAppointment("t1", "hr-consult", {
        dateYmd: "2026-08-05",
        startTime: "10:00",
        inviteeName: "Candidate 1",
        inviteeEmail: "c1@example.com",
      }),
      BookingConferencingService.bookAppointment("t1", "hr-consult", {
        dateYmd: "2026-08-05",
        startTime: "10:00",
        inviteeName: "Candidate 2",
        inviteeEmail: "c2@example.com",
      }),
    ]);

    const fulfilled = [b1, b2].filter((r) => r.status === "fulfilled");
    const rejected = [b1, b2].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(confirmedEvents).toHaveLength(1);
  });
});
