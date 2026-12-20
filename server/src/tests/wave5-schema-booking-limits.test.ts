import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";

const { state, mockPrisma } = vi.hoisted(() => {
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const tenants = new Map<string, any>([
    [
      "t1",
      {
        id: "t1",
        name: "Wave5 Corp",
        logoUrl: "https://cdn.example.com/wave5.png",
        timezone: "UTC",
        subscription: { status: "active" },
      },
    ],
  ]);
  const users = new Map<string, any>([
    ["host-u1", { id: "host-u1", email: "host@t1.local", profile: { tenantId: "t1" } }],
  ]);
  const settings: any[] = [];
  const bookingTypes: any[] = [];
  const bookingAppointments: any[] = [];
  const calendarEvents: any[] = [];
  const tenantUsages = new Map<string, any>();
  const storageUsages: any[] = [];
  const mediaFiles: any[] = [];
  const subscriptions: any[] = [];
  let authUser: any = null;
  let simulateMissingTables = false;
  let disableRelationalDelegates = false;
  let disableStorageDelegates = false;

  const makeP2002 = (target: string | string[]) => {
    const err: any = new Error(`Unique constraint failed on the fields: (${Array.isArray(target) ? target.join(",") : target})`);
    err.code = "P2002";
    err.meta = { target };
    return err;
  };

  const makeP2021 = () => {
    const err: any = new Error("The table does not exist in the current database.");
    err.code = "P2021";
    return err;
  };

  const relationalBookingTypeOps = {
    findMany: vi.fn(async ({ where }: any = {}) => {
      if (simulateMissingTables) throw makeP2021();
      return clone(bookingTypes.filter((bt) => !where?.tenantId || bt.tenantId === where.tenantId));
    }),
    findFirst: vi.fn(async ({ where }: any = {}) => {
      if (simulateMissingTables) throw makeP2021();
      const hit = bookingTypes.find((bt) => {
        if (where?.tenantId && bt.tenantId !== where.tenantId) return false;
        if (where?.slug && bt.slug !== where.slug) return false;
        if (where?.isActive !== undefined && bt.isActive !== where.isActive) return false;
        if (where?.OR) {
          return where.OR.some((clause: any) => (clause.id && bt.id === clause.id) || (clause.slug && bt.slug === clause.slug));
        }
        return true;
      });
      return hit ? clone(hit) : null;
    }),
    create: vi.fn(async ({ data }: any) => {
      if (simulateMissingTables) throw makeP2021();
      if (bookingTypes.some((bt) => bt.tenantId === data.tenantId && bt.slug === data.slug)) {
        throw makeP2002(["tenant_id", "slug"]);
      }
      const now = new Date();
      const rec = { ...clone(data), createdAt: data.createdAt || now, updatedAt: now };
      bookingTypes.push(rec);
      return clone(rec);
    }),
    upsert: vi.fn(async ({ where, create, update }: any) => {
      if (simulateMissingTables) throw makeP2021();
      const idx = bookingTypes.findIndex((bt) => bt.id === where.id);
      if (idx >= 0) {
        const nextSlug = update.slug ?? bookingTypes[idx].slug;
        if (bookingTypes.some((bt, i) => i !== idx && bt.tenantId === bookingTypes[idx].tenantId && bt.slug === nextSlug)) {
          throw makeP2002(["tenant_id", "slug"]);
        }
        bookingTypes[idx] = { ...bookingTypes[idx], ...clone(update), updatedAt: new Date() };
        return clone(bookingTypes[idx]);
      }
      if (bookingTypes.some((bt) => bt.tenantId === create.tenantId && bt.slug === create.slug)) {
        throw makeP2002(["tenant_id", "slug"]);
      }
      const now = new Date();
      const rec = { ...clone(create), createdAt: now, updatedAt: now };
      bookingTypes.push(rec);
      return clone(rec);
    }),
    delete: vi.fn(async ({ where }: any) => {
      if (simulateMissingTables) throw makeP2021();
      const idx = bookingTypes.findIndex((bt) => bt.id === where.id);
      if (idx < 0) throw new Error("P2025");
      const [removed] = bookingTypes.splice(idx, 1);
      // Match ON DELETE SET NULL on booking_appointments.booking_type_id
      for (const appt of bookingAppointments) {
        if (appt.bookingTypeId === removed.id) appt.bookingTypeId = null;
      }
      return clone(removed);
    }),
  };

  const relationalBookingAppointmentOps = {
    findMany: vi.fn(async ({ where }: any = {}) => {
      if (simulateMissingTables) throw makeP2021();
      return clone(
        bookingAppointments.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.status && a.status !== where.status) return false;
          if (where?.dateYmd && a.dateYmd !== where.dateYmd) return false;
          if (where?.bookingTypeId && a.bookingTypeId !== where.bookingTypeId) return false;
          if (where?.bookingTypeSlug && a.bookingTypeSlug !== where.bookingTypeSlug) return false;
          return true;
        })
      );
    }),
    findFirst: vi.fn(async ({ where }: any = {}) => {
      if (simulateMissingTables) throw makeP2021();
      const hit = bookingAppointments.find((a) => {
        if (where?.tenantId && a.tenantId !== where.tenantId) return false;
        if (where?.cancelTokenHash && a.cancelTokenHash !== where.cancelTokenHash) return false;
        if (where?.OR) {
          return where.OR.some(
            (clause: any) =>
              (clause.id && a.id === clause.id) ||
              (clause.cancelTokenHash && a.cancelTokenHash === clause.cancelTokenHash)
          );
        }
        return true;
      });
      return hit ? clone(hit) : null;
    }),
    create: vi.fn(async ({ data }: any) => {
      if (simulateMissingTables) throw makeP2021();
      const startMs = new Date(data.startDate).getTime();
      // Mirror PostgreSQL partial unique index:
      // ON booking_appointments (tenant_id, host_user_id, start_date) WHERE status IN ('confirmed', 'pending')
      const isActive = data.status === "confirmed" || data.status === "pending";
      if (
        isActive &&
        bookingAppointments.some(
          (a) =>
            a.tenantId === data.tenantId &&
            a.hostUserId === data.hostUserId &&
            new Date(a.startDate).getTime() === startMs &&
            (a.status === "confirmed" || a.status === "pending")
        )
      ) {
        throw makeP2002("booking_appointments_active_slot_unique_idx");
      }
      const now = new Date();
      const rec = {
        ...clone(data),
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        createdAt: data.createdAt || now,
        updatedAt: now,
      };
      bookingAppointments.push(rec);
      return clone(rec);
    }),
    update: vi.fn(async ({ where, data }: any) => {
      if (simulateMissingTables) throw makeP2021();
      const idx = bookingAppointments.findIndex((a) => a.id === where.id);
      if (idx < 0) throw new Error("P2025");
      bookingAppointments[idx] = { ...bookingAppointments[idx], ...clone(data), updatedAt: new Date() };
      return clone(bookingAppointments[idx]);
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      if (simulateMissingTables) throw makeP2021();
      let count = 0;
      for (const a of bookingAppointments) {
        if (where?.id && a.id !== where.id) continue;
        if (where?.tenantId && a.tenantId !== where.tenantId) continue;
        Object.assign(a, clone(data));
        count++;
      }
      return { count };
    }),
  };

  const storageTenantUsageOps = {
    findUnique: vi.fn(async ({ where }: any) => {
      const hit = tenantUsages.get(where?.tenantId);
      return hit ? { ...hit } : null;
    }),
    upsert: vi.fn(async ({ where, create, update }: any) => {
      const existing = tenantUsages.get(where.tenantId);
      const next = existing
        ? { ...existing, ...update, updatedAt: new Date() }
        : { id: `tu-${tenantUsages.size + 1}`, ...create, createdAt: new Date(), updatedAt: new Date() };
      tenantUsages.set(where.tenantId, next);
      return { ...next };
    }),
  };

  const storageMediaFileOps = {
    aggregate: vi.fn(async ({ where }: any) => {
      const matching = mediaFiles.filter(
        (f) =>
          f.tenantId === where?.tenantId &&
          !f.isFolder &&
          !f.deletedAt &&
          !["DELETED", "PURGED"].includes(f.status || "ACTIVE")
      );
      const sum = matching.reduce((acc, f) => acc + Number(f.fileSize || 0), 0);
      return { _sum: { fileSize: sum }, _count: { id: matching.length } };
    }),
  };

  const storageUsageOps = {
    findFirst: vi.fn(async ({ where }: any) => {
      const hit = storageUsages.find((s) => s.tenantId === where?.tenantId && s.userId === (where?.userId ?? null));
      return hit ? { ...hit } : null;
    }),
  };

  const baseDb: any = {
    $transaction: vi.fn(async (fn: any) => fn(dbProxy)),
    $executeRawUnsafe: vi.fn(async () => 1),
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => clone(tenants.get(where?.id) || null)),
    },
    tenantAddon: { findFirst: vi.fn(async () => null) },
    tenantSubscription: {
      findFirst: vi.fn(async ({ where }: any) => {
        const hit = subscriptions.find((s) => s.tenantId === where?.tenantId);
        return hit ? clone(hit) : null;
      }),
    },
    userRoleAssignment: { findUnique: vi.fn(async () => null) },
    userPermissionOverride: { findMany: vi.fn(async () => []) },
    user: {
      findUnique: vi.fn(async ({ where }: any) => clone(users.get(where?.id) || null)),
      findFirst: vi.fn(async ({ where }: any) => {
        const email = where?.email?.equals?.toLowerCase();
        for (const u of users.values()) {
          if (email && u.email.toLowerCase() === email) return clone(u);
        }
        return null;
      }),
      findMany: vi.fn(async () => []),
    },
    employee: {
      count: vi.fn(async () => 0),
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    warehouse: { count: vi.fn(async () => 0) },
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
        const ev = { id: `ce-${calendarEvents.length + 1}`, ...clone(data) };
        calendarEvents.push(ev);
        return clone(ev);
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const ev of calendarEvents) {
          if (where?.tenantId && ev.tenantId !== where.tenantId) continue;
          if (where?.sourceModule && ev.sourceModule !== where.sourceModule) continue;
          if (where?.sourceId && ev.sourceId !== where.sourceId) continue;
          Object.assign(ev, clone(data));
          count++;
        }
        return { count };
      }),
    },
    meeting: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    meetingRoom: { findFirst: vi.fn(async () => null) },
    calendarAuditLog: { create: vi.fn(async () => ({})) },
  };

  const dbProxy: any = new Proxy(baseDb, {
    get(target, prop: string) {
      if (prop === "bookingType") return disableRelationalDelegates ? undefined : relationalBookingTypeOps;
      if (prop === "bookingAppointment") return disableRelationalDelegates ? undefined : relationalBookingAppointmentOps;
      if (prop === "tenantUsage") return disableStorageDelegates ? undefined : storageTenantUsageOps;
      if (prop === "mediaFile") return disableStorageDelegates ? undefined : storageMediaFileOps;
      if (prop === "storageUsage") return disableStorageDelegates ? undefined : storageUsageOps;
      return target[prop];
    },
  });

  return {
    state: {
      settings,
      bookingTypes,
      bookingAppointments,
      calendarEvents,
      tenantUsages,
      storageUsages,
      mediaFiles,
      subscriptions,
      setAuth(u: any) {
        authUser = u;
      },
      getAuth() {
        return authUser;
      },
      setSimulateMissingTables(v: boolean) {
        simulateMissingTables = v;
      },
      setDisableRelationalDelegates(v: boolean) {
        disableRelationalDelegates = v;
      },
      setDisableStorageDelegates(v: boolean) {
        disableStorageDelegates = v;
      },
      reset() {
        settings.length = 0;
        bookingTypes.length = 0;
        bookingAppointments.length = 0;
        calendarEvents.length = 0;
        tenantUsages.clear();
        storageUsages.length = 0;
        mediaFiles.length = 0;
        subscriptions.length = 0;
        simulateMissingTables = false;
        disableRelationalDelegates = false;
        disableStorageDelegates = false;
        authUser = null;
        vi.clearAllMocks();
      },
    },
    mockPrisma: dbProxy,
  };
});

vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
  getTenantContext: () => ({ tenantId: "t1" }),
}));
vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = state.getAuth();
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
import {
  BookingConferencingService,
  BOOKING_CONFERENCING_SETTING_GROUP,
  BOOKING_TYPES_SETTING_KEY,
  BOOKING_APPOINTMENTS_SETTING_KEY,
} from "../services/booking-conferencing.service";
import {
  counters,
  requireWithinLimit,
  syncTenantStorageUsage,
  bytesToStorageMb,
} from "../middleware/limits";
import {
  DIRECT_TENANT_MODELS,
  CHILD_DEPENDENT_MODELS,
  validateTenantModelClassifications,
} from "../config/tenant-models.config";

async function reqJson(app: express.Express, method: string, reqPath: string, body?: any) {
  return await new Promise<{ status: number; data: any }>((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const r = await fetch(`http://127.0.0.1:${addr.port}${reqPath}`, {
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

describe("Wave 5 — Relational Booking Tables, Partial Unique P2002, Recurring Cascade/Indexes & Real Storage Metering", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/calendar", calendarRouter);
  app.post(
    "/api/test/upload",
    (req: any, _res, next) => {
      req.user = state.getAuth();
      next();
    },
    requireWithinLimit("storage"),
    (_req, res) => res.status(201).json({ success: true })
  );

  beforeEach(() => {
    state.reset();
    BookingConferencingService.resetStore();
  });

  describe("Wave 5.1 — Relational BookingType & BookingAppointment CRUD, P2002 Conflict Mapping & Slot Release", () => {
    it("persists BookingType and BookingAppointment in normalized Prisma tables, acquires pg_advisory_xact_lock, links CalendarEvent, enforces P2002 -> 409 SLOT_ALREADY_BOOKED across same-host booking types, and frees slot on cancel", async () => {
      state.setAuth({ userId: "host-u1", id: "host-u1", tenantId: "t1", roles: ["tenant_admin"], permissions: [] });

      // 1. Create two booking types for the SAME host (zero add-ons purchased -> built-in booking always works)
      const createBt1 = await reqJson(app, "POST", "/api/calendar/bookings/types", {
        title: "Intro Screening",
        slug: "intro-screening",
        hostName: "Host One",
        hostEmail: "host@t1.local",
        timezone: "UTC",
        durationMinutes: 30,
        weeklyAvailability: { 3: [{ start: "09:00", end: "12:00" }] },
      });
      expect(createBt1.status).toBe(201);
      expect(state.bookingTypes).toHaveLength(1);
      expect(state.bookingTypes[0].hostUserId).toBe("host-u1");

      // Duplicate slug returns 409 DUPLICATE_SLUG
      const dupSlug = await reqJson(app, "POST", "/api/calendar/bookings/types", {
        title: "Duplicate",
        slug: "intro-screening",
        hostName: "Host One",
        hostEmail: "host@t1.local",
      });
      expect(dupSlug.status).toBe(409);
      expect(dupSlug.data.code).toBe("DUPLICATE_SLUG");

      const createBt2 = await reqJson(app, "POST", "/api/calendar/bookings/types", {
        title: "Technical Deep Dive",
        slug: "tech-deep-dive",
        hostName: "Host One",
        hostEmail: "host@t1.local",
        timezone: "UTC",
        durationMinutes: 30,
        weeklyAvailability: { 3: [{ start: "09:00", end: "12:00" }] },
      });
      expect(createBt2.status).toBe(201);
      expect(state.bookingTypes).toHaveLength(2);

      // 2. Book slot on bt1 (2028-08-02 is Wednesday)
      const book1 = await reqJson(app, "POST", "/api/calendar/public/bookings/t1/intro-screening/book", {
        dateYmd: "2028-08-02",
        startTime: "10:00",
        inviteeName: "Alice",
        inviteeEmail: "alice@example.com",
      });
      expect(book1.status).toBe(201);
      expect(book1.data.data.cancelToken).toBeTruthy();
      expect(state.bookingAppointments).toHaveLength(1);
      expect(state.calendarEvents).toHaveLength(1);
      expect(state.bookingAppointments[0].linkedEventId).toBe(state.calendarEvents[0].id);
      expect(mockPrisma.$executeRawUnsafe).toHaveBeenCalledWith(
        "SELECT pg_advisory_xact_lock(hashtext($1))",
        "booking:t1"
      );

      // 3. Booking the EXACT same (tenantId, hostUserId, startDate) via bt2 hits the DB partial unique index -> P2002 -> HTTP 409 SLOT_ALREADY_BOOKED!
      const crossTypeOverlap = await reqJson(app, "POST", "/api/calendar/public/bookings/t1/tech-deep-dive/book", {
        dateYmd: "2028-08-02",
        startTime: "10:00",
        inviteeName: "Bob",
        inviteeEmail: "bob@example.com",
      });
      expect(crossTypeOverlap.status).toBe(409);
      expect(crossTypeOverlap.data.code).toBe("SLOT_ALREADY_BOOKED");
      expect(state.bookingAppointments).toHaveLength(1);

      // 4. Cancel first booking via public cancel token -> frees the partial unique index slot
      const cancelRes = await reqJson(
        app,
        "POST",
        `/api/calendar/public/bookings/t1/cancel/${book1.data.data.cancelToken}`,
        { reason: "Rescheduled" }
      );
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.data.data.slotReleased).toBe(true);
      expect(state.bookingAppointments[0].status).toBe("cancelled");

      // 5. Rebooking the exact same slot now succeeds!
      const rebook = await reqJson(app, "POST", "/api/calendar/public/bookings/t1/tech-deep-dive/book", {
        dateYmd: "2028-08-02",
        startTime: "10:00",
        inviteeName: "Bob",
        inviteeEmail: "bob@example.com",
      });
      expect(rebook.status).toBe(201);
      expect(state.bookingAppointments).toHaveLength(2);
    });

    it("lazily migrates legacy Setting JSON booking records into relational tables without resurrecting deleted types, and falls back gracefully when relational delegates or tables are absent", async () => {
      // Seed legacy Setting JSON records
      state.settings.push(
        {
          id: "set-legacy-types",
          scope: "TENANT",
          scopeId: "t1",
          group: BOOKING_CONFERENCING_SETTING_GROUP,
          key: BOOKING_TYPES_SETTING_KEY,
          valueJson: [
            {
              id: "bt_legacy_1",
              tenantId: "t1",
              slug: "legacy-call",
              title: "Legacy Call",
              description: "Migrated from JSON",
              hostName: "Legacy Host",
              hostEmail: "host@t1.local",
              timezone: "UTC",
              durationMinutes: 30,
              bufferBeforeMinutes: 0,
              bufferAfterMinutes: 0,
              maxBookingsPerDay: 5,
              conferenceProvider: null,
              weeklyAvailability: { 0: [], 1: [{ start: "09:00", end: "17:00" }], 2: [], 3: [], 4: [], 5: [], 6: [] },
              isActive: true,
              createdBy: "host-u1",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        },
        {
          id: "set-legacy-appts",
          scope: "TENANT",
          scopeId: "t1",
          group: BOOKING_CONFERENCING_SETTING_GROUP,
          key: BOOKING_APPOINTMENTS_SETTING_KEY,
          valueJson: [
            {
              id: "bk_legacy_1",
              tenantId: "t1",
              bookingTypeId: "bt_legacy_1",
              bookingTypeSlug: "legacy-call",
              bookingTypeTitle: "Legacy Call",
              dateYmd: "2028-09-04",
              startTime: "10:00",
              endTime: "10:30",
              startIso: "2028-09-04T10:00:00.000Z",
              endIso: "2028-09-04T10:30:00.000Z",
              timezone: "UTC",
              durationMinutes: 30,
              bufferBeforeMinutes: 0,
              bufferAfterMinutes: 0,
              inviteeName: "Legacy Guest",
              inviteeEmail: "guest@example.com",
              notes: "Hello",
              status: "confirmed",
              conferenceProvider: null,
              joinUrl: null,
              roomCode: null,
              passcode: null,
              cancelTokenHash: "a".repeat(64),
              cancelledAt: null,
              cancellationReason: null,
              createdAt: "2026-01-02T00:00:00.000Z",
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }
      );

      // Listing appointments lazily migrates both legacy types and appointments
      const listedAppts = await BookingConferencingService.listBookings("t1");
      expect(listedAppts).toHaveLength(1);
      expect(listedAppts[0].id).toBe("bk_legacy_1");
      expect(state.bookingTypes).toHaveLength(1);
      expect(state.bookingAppointments).toHaveLength(1);

      // Legacy settings are marked migrated so deleted booking types never resurrect
      const typeSetting = state.settings.find((s) => s.key === BOOKING_TYPES_SETTING_KEY);
      expect(typeSetting.valueJson.__migratedToRelational).toBe(true);

      await BookingConferencingService.deleteBookingType("t1", "bt_legacy_1", "host-u1");
      const afterDeleteTypes = await BookingConferencingService.listBookingTypes("t1");
      expect(afterDeleteTypes).toHaveLength(0);

      // Graceful fallback when Prisma tables are not yet migrated (P2021) or delegates omitted
      state.setSimulateMissingTables(true);
      const fallbackCreated = await BookingConferencingService.saveBookingType("t1", {
        title: "Fallback Call",
        slug: "fallback-call",
        hostName: "Fallback Host",
        timezone: "UTC",
        durationMinutes: 15,
      });
      expect(fallbackCreated.slug).toBe("fallback-call");
      state.setSimulateMissingTables(false);

      state.setDisableRelationalDelegates(true);
      const fallbackList = await BookingConferencingService.listBookingTypes("t1");
      expect(fallbackList.some((bt) => bt.slug === "fallback-call")).toBe(true);
    });
  });

  describe("Wave 5.2 & 5.3 — Schema, Migration & Tenant Isolation Invariants", () => {
    it("registers BookingType, BookingAppointment, and TenantUsage in DIRECT_TENANT_MODELS without conflicts and validates migration SQL guards", () => {
      expect(DIRECT_TENANT_MODELS.has("BookingType")).toBe(true);
      expect(DIRECT_TENANT_MODELS.has("BookingAppointment")).toBe(true);
      expect(DIRECT_TENANT_MODELS.has("TenantUsage")).toBe(true);
      expect(CHILD_DEPENDENT_MODELS.has("CalendarEventShare")).toBe(true);
      expect(validateTenantModelClassifications()).toEqual({ valid: true, conflicts: [] });

      const schemaPath = path.resolve(__dirname, "../../prisma/schema.prisma");
      const migrationPath = path.resolve(
        __dirname,
        "../../prisma/migrations/20261220100000_wave5_calendar_booking_storage_usage/migration.sql"
      );
      const schemaSql = fs.readFileSync(schemaPath, "utf8");
      const migrationSql = fs.readFileSync(migrationPath, "utf8");

      // Self-referential recurringSeriesId Cascade in schema & safe orphan nullification before FK in SQL
      expect(schemaSql).toContain(
        '@relation("CalendarEventSeries", fields: [recurringSeriesId], references: [id], onDelete: Cascade)'
      );
      const orphanNullifyIdx = migrationSql.indexOf('SET "recurring_series_id" = NULL');
      const fkAddIdx = migrationSql.indexOf('ADD CONSTRAINT "calendar_events_recurring_series_id_fkey"');
      expect(orphanNullifyIdx).toBeGreaterThan(-1);
      expect(fkAddIdx).toBeGreaterThan(orphanNullifyIdx);
      expect(migrationSql).toContain("ON DELETE CASCADE");

      // Composite calendar indexes
      expect(schemaSql).toContain("@@index([tenantId, startDate, endDate])");
      expect(schemaSql).toContain("@@index([recipientId, permission])");
      expect(schemaSql).toContain("@@index([recipientId, eventId])");
      expect(migrationSql).toContain("calendar_events_tenant_id_start_date_end_date_idx");
      expect(migrationSql).toContain("calendar_event_shares_recipient_id_permission_idx");
      expect(migrationSql).toContain("calendar_event_shares_recipient_id_event_id_idx");

      // Partial unique index on active booking appointments
      expect(migrationSql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "booking_appointments_active_slot_unique_idx"');
      expect(migrationSql).toContain("WHERE \"status\" IN ('confirmed', 'pending')");

      // TenantUsage unique tenant_id
      expect(schemaSql).toContain("model TenantUsage");
      expect(migrationSql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "tenant_usages_tenant_id_key"');
    });
  });

  describe("Wave 5.4 — Real Tenant Storage Quota Metering (TenantUsage.storageMb + limits.ts)", () => {
    it("reads TenantUsage.storageMb, falls back to live MediaFile/StorageUsage byte sums with lazy upsert, enforces HTTP 409 PLAN_LIMIT_REACHED, and stays resilient to minimal unit mocks", async () => {
      expect(bytesToStorageMb(10 * 1024 * 1024)).toBe(10);
      expect(bytesToStorageMb(BigInt(524288))).toBe(0.5);

      // Plan allows 50 MB storage
      state.subscriptions.push({
        tenantId: "t1",
        status: "active",
        plan: { features: { storageMb: 50 } },
      });
      state.setAuth({ userId: "u1", tenantId: "t1", roles: ["tenant_admin"] });

      // 1. Live MediaFile files total 20 MB (TenantUsage not yet seeded -> computed & materialized)
      state.mediaFiles.push(
        { id: "f1", tenantId: "t1", isFolder: false, deletedAt: null, status: "ACTIVE", fileSize: 12 * 1024 * 1024 },
        { id: "f2", tenantId: "t1", isFolder: false, deletedAt: null, status: "ACTIVE", fileSize: 8 * 1024 * 1024 },
        { id: "f3", tenantId: "t1", isFolder: false, deletedAt: new Date(), status: "DELETED", fileSize: 100 * 1024 * 1024 }
      );
      expect(await counters.storage("t1")).toBe(20);
      expect(state.tenantUsages.get("t1")?.storageMb).toBe(20);

      // Under 50 MB limit -> allowed (201)
      const okRes = await reqJson(app, "POST", "/api/test/upload", {});
      expect(okRes.status).toBe(201);

      // 2. Upload pushes live MediaFile usage to 55 MB -> exceeds 50 MB limit -> HTTP 409 PLAN_LIMIT_REACHED
      state.mediaFiles.push({
        id: "f4",
        tenantId: "t1",
        isFolder: false,
        deletedAt: null,
        status: "ACTIVE",
        fileSize: 35 * 1024 * 1024,
      });
      const blockedRes = await reqJson(app, "POST", "/api/test/upload", {});
      expect(blockedRes.status).toBe(409);
      expect(blockedRes.data).toMatchObject({
        code: "PLAN_LIMIT_REACHED",
        limit: "storage",
        used: 55,
        max: 50,
      });
      expect(state.tenantUsages.get("t1")?.storageMb).toBe(55);

      // 3. Super Admin bypasses storage limit
      state.setAuth({ userId: "sa1", tenantId: "t1", roles: ["super_admin"] });
      const superRes = await reqJson(app, "POST", "/api/test/upload", {});
      expect(superRes.status).toBe(201);

      // 4. Deleting files automatically reconciles TenantUsage DOWNWARD inside counters.storage without out-of-band sync, immediately unblocking uploads!
      state.setAuth({ userId: "u1", tenantId: "t1", roles: ["tenant_admin"] });
      state.mediaFiles.length = 0;
      state.mediaFiles.push({
        id: "f4-remaining",
        tenantId: "t1",
        isFolder: false,
        deletedAt: null,
        status: "ACTIVE",
        fileSize: 10 * 1024 * 1024,
      });
      expect(await counters.storage("t1")).toBe(10);
      expect(state.tenantUsages.get("t1")?.storageMb).toBe(10);
      const unblockedRes = await reqJson(app, "POST", "/api/test/upload", {});
      expect(unblockedRes.status).toBe(201);

      // 5. Explicit syncTenantStorageUsage reconciles TenantUsage after file cleanup
      state.mediaFiles.length = 0;
      state.mediaFiles.push({
        id: "f5",
        tenantId: "t1",
        isFolder: false,
        deletedAt: null,
        status: "ACTIVE",
        fileSize: 5 * 1024 * 1024,
      });
      const synced = await syncTenantStorageUsage("t1");
      expect(synced.storageMb).toBe(5);
      expect(await counters.storage("t1")).toBe(5);

      // 6. Graceful fallback to 0 for minimal unit mocks without tenantUsage/mediaFile/storageUsage delegates
      state.setDisableStorageDelegates(true);
      expect(await counters.storage("t1")).toBe(0);
    });
  });
});
