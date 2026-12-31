import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase4-hr09";
process.env.SETTINGS_ENCRYPTION_KEY =
  process.env.SETTINGS_ENCRYPTION_KEY ||
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const {
  mockState,
  mockPrisma,
  mockRecordPunch,
  mockSubmitResignation,
} = vi.hoisted(() => {
  const state = {
    authUser: {
      userId: "user-emp-1",
      id: "user-emp-1",
      email: "emp1@acme.test",
      tenantId: "tenant-acme",
      roles: ["employee"],
      permissions: [],
    } as any,
    employees: [] as any[],
    attendanceRecords: [] as any[],
    overtimeRequests: [] as any[],
    wfhRequests: [] as any[],
    shiftSwapRequests: [] as any[],
    lastResignationArgs: null as any,
    lastProfileUpdate: null as any,
  };

  const recordPunch = vi.fn();
  const submitResignation = vi.fn(async (_tenantId: string, _employeeId: string, params: any) => {
    state.lastResignationArgs = params;
    return {
      id: "exit-1",
      exitType: "resignation",
      status: "pending",
      lastWorkingDay: params.requestedLastWorkingDay ?? params.lastWorkingDay,
      reason: params.reason,
      description: params.description ?? null,
    };
  });

  const db: any = {
    employee: {
      findFirst: vi.fn(async (args: any) => {
        const w = args?.where || {};
        return (
          state.employees.find((e) => {
            if (w.tenantId && e.tenantId !== w.tenantId) return false;
            if (w.id && e.id !== w.id) return false;
            if (w.userId && e.userId !== w.userId) return false;
            if (w.status?.notIn && w.status.notIn.includes(e.status)) return false;
            return true;
          }) || null
        );
      }),
      findUnique: vi.fn(async (args: any) => {
        const id = args?.where?.id;
        return state.employees.find((e) => e.id === id) || null;
      }),
      update: vi.fn(async (args: any) => {
        state.lastProfileUpdate = args;
        const emp = state.employees.find((e) => e.id === args?.where?.id);
        if (!emp) throw new Error("Employee not found");
        Object.assign(emp, args.data || {});
        return { ...emp, updatedAt: new Date() };
      }),
    },
    profile: {
      upsert: vi.fn(async (args: any) => ({
        userId: args.where.userId,
        avatarUrl: args.update?.avatarUrl ?? args.create?.avatarUrl ?? null,
      })),
    },
    attendance: {
      findFirst: vi.fn(async (args: any) => {
        const w = args?.where || {};
        const marker = w.notes?.contains;
        return (
          state.attendanceRecords.find((a) => {
            if (w.tenantId && a.tenantId !== w.tenantId) return false;
            if (w.employeeId && a.employeeId !== w.employeeId) return false;
            if (marker && !String(a.notes || "").includes(marker)) return false;
            return true;
          }) || null
        );
      }),
    },
    overtimeRequest: {
      findMany: vi.fn(async (args: any) =>
        state.overtimeRequests.filter(
          (r) => r.tenantId === args?.where?.tenantId && r.employeeId === args?.where?.employeeId
        )
      ),
      create: vi.fn(async (args: any) => {
        const row = { id: `ot-${state.overtimeRequests.length + 1}`, ...args.data };
        state.overtimeRequests.push(row);
        return row;
      }),
    },
    wfhRequest: {
      findMany: vi.fn(async (args: any) =>
        state.wfhRequests.filter(
          (r) => r.tenantId === args?.where?.tenantId && r.employeeId === args?.where?.employeeId
        )
      ),
      create: vi.fn(async (args: any) => {
        const row = { id: `wfh-${state.wfhRequests.length + 1}`, ...args.data };
        state.wfhRequests.push(row);
        return row;
      }),
    },
    shiftSwapRequest: {
      findMany: vi.fn(async (args: any) => {
        const w = args?.where || {};
        return state.shiftSwapRequests.filter((r) => {
          if (w.tenantId && r.tenantId !== w.tenantId) return false;
          if (Array.isArray(w.OR)) {
            return w.OR.some(
              (cond: any) =>
                (cond.requesterEmployeeId && r.requesterEmployeeId === cond.requesterEmployeeId) ||
                (cond.targetEmployeeId && r.targetEmployeeId === cond.targetEmployeeId)
            );
          }
          return true;
        });
      }),
      create: vi.fn(async (args: any) => {
        const row = {
          id: `swap-${state.shiftSwapRequests.length + 1}`,
          createdAt: new Date(),
          ...args.data,
        };
        state.shiftSwapRequests.push(row);
        return row;
      }),
    },
  };

  return {
    mockState: state,
    mockPrisma: db,
    mockRecordPunch: recordPunch,
    mockSubmitResignation: submitResignation,
  };
});

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => mockPrisma,
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...mockState.authUser };
    req.tenantId = mockState.authUser.tenantId;
    next();
  },
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || mockState.authUser.tenantId;
    next();
  },
}));

vi.mock("../middleware/employee-context.middleware", () => ({
  requireEmployee: (req: any, res: any, next: any) => {
    const emp = mockState.employees.find(
      (e) => e.tenantId === req.tenantId && e.userId === req.user?.userId
    );
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    req.employee = emp;
    next();
  },
}));

vi.mock("../routes/alumni-lms.routes", () => ({
  meAlumniRouter: express.Router(),
  requireNonAlumniActiveEmployee: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../services/attendance.service", () => ({
  AttendanceService: {
    recordPunch: mockRecordPunch,
    assertMonthUnlocked: vi.fn(async () => undefined),
    assertValidBiometricToken: vi.fn(() => undefined),
    getTodayStatus: vi.fn(async () => ({ isCheckedIn: false })),
  },
}));

vi.mock("../services/lifecycle.service", () => ({
  LifecycleService: {
    submitResignation: mockSubmitResignation,
    withdrawResignation: vi.fn(),
    createTrip: vi.fn(),
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    log: vi.fn(async () => undefined),
    logMutation: vi.fn(async () => undefined),
  },
}));

import {
  InMemoryMobileSuperappStore,
  MobileSuperappService,
} from "../services/mobile-superapp.service";
import { mobileSuperappRouter } from "../routes/mobile-superapp.routes";
import { meAttendanceRouter } from "../routes/me-attendance.routes";
import { employeeSelfServiceRouter } from "../routes/employee-self-service.routes";
import { meLifecycleRouter } from "../routes/me-lifecycle.routes";

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/mobile", mobileSuperappRouter);
  app.use("/api/v1/me/attendance", meAttendanceRouter);
  app.use("/api/v1/me", employeeSelfServiceRouter);
  app.use("/api/v1/me/lifecycle", meLifecycleRouter);
  return app;
}

describe("Phase 4 Cluster E — Dedicated Mobile Backend Contracts (P4-HR09-003, 007, 010, 015)", () => {
  let store: InMemoryMobileSuperappStore;
  const app = createTestApp();

  beforeEach(() => {
    vi.clearAllMocks();
    store = new InMemoryMobileSuperappStore();
    MobileSuperappService.setStore(store);

    mockState.authUser = {
      userId: "user-emp-1",
      id: "user-emp-1",
      email: "emp1@acme.test",
      tenantId: "tenant-acme",
      roles: ["employee"],
      permissions: [],
    };
    mockState.employees = [
      {
        id: "emp-1",
        tenantId: "tenant-acme",
        userId: "user-emp-1",
        firstName: "Aarav",
        lastName: "Sharma",
        email: "emp1@acme.test",
        phone: "+919876543210",
        status: "active",
        presentAddress: null,
        addressLine1: "42 MG Road, Bengaluru",
      },
      {
        id: "emp-2",
        tenantId: "tenant-acme",
        userId: "user-emp-2",
        firstName: "Diya",
        lastName: "Patel",
        email: "emp2@acme.test",
        status: "active",
        presentAddress: "12 Park Street, Pune",
        addressLine1: null,
      },
    ];
    mockState.attendanceRecords = [];
    mockState.overtimeRequests = [];
    mockState.wfhRequests = [];
    mockState.shiftSwapRequests = [];
    mockState.lastResignationArgs = null;
    mockState.lastProfileUpdate = null;

    mockRecordPunch.mockImplementation(async (tenantId: string, employeeId: string, opts: any) => {
      const id = `att-${mockState.attendanceRecords.length + 1}`;
      const row = {
        id,
        tenantId,
        employeeId,
        type: opts.type,
        timestamp: opts.timestamp,
        latitude: opts.latitude,
        longitude: opts.longitude,
        notes: opts.notes,
        source: opts.source,
      };
      mockState.attendanceRecords.push(row);
      return { attendance: row, id };
    });
  });

  afterEach(() => {
    MobileSuperappService.resetStore();
  });

  // ── P4-HR09-003: Offline Punch Sync persists to core Attendance table ─────
  it("P4-HR09-003: sync-offline-punches routes valid punches chronologically into AttendanceService.recordPunch and deduplicates replays", async () => {
    const checkInIso = "2026-04-10T04:00:00.000Z";
    const checkOutIso = "2026-04-10T12:30:00.000Z";

    // Intentionally send check_out before check_in to confirm chronological ordering
    const res = await request(app)
      .post("/api/v1/mobile/sync-offline-punches")
      .send({
        punches: [
          {
            offlineClientUuid: "uuid-out-1",
            punchType: "check_out",
            captureMode: "offline_sync",
            punchTime: checkOutIso,
            latitude: 12.9716,
            longitude: 77.5946,
            note: "End of shift",
          },
          {
            clientPunchId: "uuid-in-1",
            direction: "check_in",
            captureMode: "field_gps",
            punchedAt: checkInIso,
            latitude: 12.9716,
            longitude: 77.5946,
            note: "Morning arrival",
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.syncedCount).toBe(2);
    expect(res.body.duplicateCount).toBe(0);
    expect(res.body.rejectedCount).toBe(0);

    // Core AttendanceService.recordPunch MUST have been invoked in chronological order (check_in first)
    expect(mockRecordPunch).toHaveBeenCalledTimes(2);
    const firstCall = mockRecordPunch.mock.calls[0];
    const secondCall = mockRecordPunch.mock.calls[1];
    expect(firstCall[0]).toBe("tenant-acme");
    expect(firstCall[1]).toBe("emp-1");
    expect(firstCall[2].type).toBe("check_in");
    expect(new Date(firstCall[2].timestamp).toISOString()).toBe(checkInIso);
    expect(firstCall[2].latitude).toBe(12.9716);
    expect(firstCall[2].longitude).toBe(77.5946);
    expect(firstCall[2].notes).toContain("[OfflineSync:uuid-in-1]");

    expect(secondCall[2].type).toBe("check_out");
    expect(new Date(secondCall[2].timestamp).toISOString()).toBe(checkOutIso);
    expect(secondCall[2].notes).toContain("[OfflineSync:uuid-out-1]");

    for (const item of res.body.results) {
      expect(item.status).toBe("synced");
      expect(item.syncedToCoreAttendance).toBe(true);
      expect(item.attendanceId).toBeTruthy();
    }

    // Replaying the same offlineClientUuid must deduplicate cleanly without re-calling recordPunch
    mockRecordPunch.mockClear();
    const replay = await request(app)
      .post("/api/v1/mobile/sync-offline-punches")
      .send({
        punches: [
          {
            offlineClientUuid: "uuid-in-1",
            punchType: "check_in",
            punchTime: checkInIso,
            latitude: 12.9716,
            longitude: 77.5946,
          },
        ],
      });

    expect(replay.status).toBe(200);
    expect(replay.body.duplicateCount).toBe(1);
    expect(replay.body.syncedCount).toBe(0);
    expect(mockRecordPunch).not.toHaveBeenCalled();

    // Even if store mirror was cleared, core Attendance table marker prevents double-recording
    MobileSuperappService.setStore(new InMemoryMobileSuperappStore());
    const replayAfterStoreReset = await request(app)
      .post("/api/v1/mobile/sync-offline-punches")
      .send({
        punches: [
          {
            offlineClientUuid: "uuid-in-1",
            punchType: "check_in",
            punchTime: checkInIso,
            latitude: 12.9716,
            longitude: 77.5946,
          },
        ],
      });
    expect(replayAfterStoreReset.status).toBe(200);
    expect(replayAfterStoreReset.body.duplicateCount).toBe(1);
    expect(mockRecordPunch).not.toHaveBeenCalled();
  });

  it("P4-HR09-003: isolates per-punch core errors with accurate retryable flag and never caches rejected punches", async () => {
    mockRecordPunch
      .mockRejectedValueOnce(Object.assign(new Error("Connection pool timeout"), { code: "P1008" }))
      .mockRejectedValueOnce(
        Object.assign(new Error("This attendance period is locked."), {
          code: "PERIOD_LOCKED",
          statusCode: 423,
        })
      )
      .mockResolvedValueOnce({ attendance: { id: "att-ok-3" } });

    const res = await request(app)
      .post("/api/v1/mobile/sync-offline-punches")
      .send({
        punches: [
          {
            offlineClientUuid: "uuid-timeout",
            punchType: "check_in",
            punchTime: "2026-04-11T03:00:00.000Z",
          },
          {
            offlineClientUuid: "uuid-locked",
            punchType: "check_in",
            punchTime: "2026-04-11T04:00:00.000Z",
          },
          {
            offlineClientUuid: "uuid-ok",
            punchType: "check_out",
            punchTime: "2026-04-11T12:00:00.000Z",
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.syncedCount).toBe(1);
    expect(res.body.rejectedCount).toBe(2);

    const byId = new Map<string, any>(
      res.body.results.map((r: any) => [r.offlineClientUuid, r])
    );

    expect(byId.get("uuid-timeout")).toMatchObject({
      status: "rejected",
      code: "DB_TIMEOUT",
      retryable: true,
      syncedToCoreAttendance: false,
    });
    expect(byId.get("uuid-locked")).toMatchObject({
      status: "rejected",
      code: "PERIOD_LOCKED",
      retryable: false,
      syncedToCoreAttendance: false,
    });
    expect(byId.get("uuid-ok")).toMatchObject({
      status: "synced",
      attendanceId: "att-ok-3",
      syncedToCoreAttendance: true,
    });

    // Rejected punches must NOT be persisted in the dedupe store so retryable punches can succeed on retry
    const stored = await MobileSuperappService.listSyncedOfflinePunches("tenant-acme", "user-emp-1");
    expect(stored.map((s) => s.offlineClientUuid)).toEqual(["uuid-ok"]);
  });

  // ── P4-HR09-007: ESS Shift Swap support in /api/v1/me/attendance/requests ─
  it("P4-HR09-007: POST & GET /api/v1/me/attendance/requests supports SHIFT_SWAP with validation and returns swaps", async () => {
    // Missing targetEmployeeId -> 400
    const missingPeer = await request(app)
      .post("/api/v1/me/attendance/requests")
      .send({
        type: "SHIFT_SWAP",
        shiftDate: "2026-05-05",
        reason: "Doctor appointment in morning shift",
      });
    expect(missingPeer.status).toBe(400);

    // Self-swap -> 400
    const selfSwap = await request(app)
      .post("/api/v1/me/attendance/requests")
      .send({
        type: "SHIFT_SWAP",
        shiftDate: "2026-05-05",
        targetEmployeeId: "emp-1",
        reason: "Doctor appointment in morning shift",
      });
    expect(selfSwap.status).toBe(400);

    // Valid peer shift swap -> 201
    const created = await request(app)
      .post("/api/v1/me/attendance/requests")
      .send({
        type: "SHIFT_SWAP",
        shiftDate: "2026-05-05",
        targetEmployeeId: "emp-2",
        reason: "Doctor appointment in morning shift",
      });
    expect(created.status).toBe(201);
    expect(created.body.requesterEmployeeId).toBe("emp-1");
    expect(created.body.targetEmployeeId).toBe("emp-2");
    expect(created.body.status).toBe("pending_peer");

    // GET /api/v1/me/attendance/requests returns overtime, wfh, AND swaps
    const listRes = await request(app).get("/api/v1/me/attendance/requests");
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.overtime)).toBe(true);
    expect(Array.isArray(listRes.body.wfh)).toBe(true);
    expect(Array.isArray(listRes.body.swaps)).toBe(true);
    expect(listRes.body.swaps).toHaveLength(1);
    expect(listRes.body.swaps[0].targetEmployeeId).toBe("emp-2");
  });

  // ── P4-HR09-010: PUT /api/v1/me/profile legacy addressLine1 comparison ────
  it("P4-HR09-010: PUT /api/v1/me/profile allows saves when unchanged legacy addressLine1 is echoed back, while still blocking actual address changes with 409", async () => {
    // emp-1 has presentAddress: null and addressLine1: "42 MG Road, Bengaluru"
    const okRes = await request(app)
      .put("/api/v1/me/profile")
      .send({
        phone: "+919999888877",
        address: "42 MG Road, Bengaluru",
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
    expect(mockState.lastProfileUpdate?.data?.phone).toBe("+919999888877");

    // Actually modifying the address MUST still fail with 409 PROFILE_CHANGE_REQUEST_REQUIRED
    const conflictRes = await request(app)
      .put("/api/v1/me/profile")
      .send({
        phone: "+919999888877",
        address: "99 Indiranagar, Bengaluru",
      });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe("PROFILE_CHANGE_REQUEST_REQUIRED");
    expect(conflictRes.body.fields).toContain("address");
  });

  // ── P4-HR09-015: Resignation canonical + alias mapping ────────────────────
  it("P4-HR09-015: POST /api/v1/me/lifecycle/resignation honors canonical requestedLastWorkingDay/description and legacy lastWorkingDate/comments aliases", async () => {
    const canonicalRes = await request(app)
      .post("/api/v1/me/lifecycle/resignation")
      .send({
        requestedLastWorkingDay: "2026-06-30",
        reason: "Relocating to another city",
        description: "Happy to assist with full knowledge transfer.",
      });
    expect(canonicalRes.status).toBe(201);
    expect(mockState.lastResignationArgs.requestedLastWorkingDay).toBe("2026-06-30");
    expect(mockState.lastResignationArgs.description).toBe(
      "Happy to assist with full knowledge transfer."
    );

    const aliasRes = await request(app)
      .post("/api/v1/me/lifecycle/resignation")
      .send({
        lastWorkingDate: "2026-07-15",
        reason: "Higher studies",
        comments: "Starting fall semester.",
      });
    expect(aliasRes.status).toBe(201);
    expect(mockState.lastResignationArgs.requestedLastWorkingDay).toBe("2026-07-15");
    expect(mockState.lastResignationArgs.description).toBe("Starting fall semester.");
  });
});
