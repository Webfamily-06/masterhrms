import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Router } from "express";

// ─── Hoisted Mocks ───────────────────────────────────────────────────
const mocks = vi.hoisted(() => ({
  timesheetFindFirst: vi.fn(),
  timesheetFindMany: vi.fn(),
  timesheetCount: vi.fn(),
  timesheetCreate: vi.fn(),
  timesheetUpdate: vi.fn(),
  timesheetUpdateMany: vi.fn(),
  timesheetDelete: vi.fn(),
  employeeFindFirst: vi.fn(),
  employeeFindMany: vi.fn(),
  leaveRequestFindMany: vi.fn(),
  projectTaskFindMany: vi.fn(),
  biometricDeviceFindMany: vi.fn(),
  biometricDeviceUpdate: vi.fn(),
  broadcastToTenant: vi.fn(),
  pullAttendanceLogsFromZkDevice: vi.fn(),
  processBiometricPunch: vi.fn(),
  getClientForTenant: vi.fn(),
}));

vi.mock("../../prisma", () => {
  const client = {
    timesheet: {
      findFirst: (...args: any[]) => mocks.timesheetFindFirst(...args),
      findMany: (...args: any[]) => mocks.timesheetFindMany(...args),
      count: (...args: any[]) => mocks.timesheetCount(...args),
      create: (...args: any[]) => mocks.timesheetCreate(...args),
      update: (...args: any[]) => mocks.timesheetUpdate(...args),
      updateMany: (...args: any[]) => mocks.timesheetUpdateMany(...args),
      delete: (...args: any[]) => mocks.timesheetDelete(...args),
    },
    employee: {
      findFirst: (...args: any[]) => mocks.employeeFindFirst(...args),
      findMany: (...args: any[]) => mocks.employeeFindMany(...args),
    },
    leaveRequest: {
      findMany: (...args: any[]) => mocks.leaveRequestFindMany(...args),
    },
    projectTask: {
      findMany: (...args: any[]) => mocks.projectTaskFindMany(...args),
    },
    biometricDevice: {
      findMany: (...args: any[]) => mocks.biometricDeviceFindMany(...args),
      update: (...args: any[]) => mocks.biometricDeviceUpdate(...args),
    },
  };
  return {
    prisma: client,
    rawPrisma: client,
  };
});

vi.mock("../../middleware/auth", () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/entitlements", () => ({
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../socket", () => ({
  broadcastToTenant: (...args: any[]) => mocks.broadcastToTenant(...args),
}));

vi.mock("../zk-protocol", () => ({
  pullAttendanceLogsFromZkDevice: (...args: any[]) =>
    mocks.pullAttendanceLogsFromZkDevice(...args),
}));

vi.mock("../../routes/biometric.routes", () => ({
  processBiometricPunch: (...args: any[]) => mocks.processBiometricPunch(...args),
}));

vi.mock("../tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getClientForTenant: (...args: any[]) => mocks.getClientForTenant(...args),
    }),
  },
}));

import {
  timesheetsRouter,
  computeTimesheetPayrollSummary,
  LOCKED_TIMESHEET_ERROR,
} from "../../routes/timesheets.routes";
import { TeamWorkloadService } from "../team-workload.service";
import { teamWorkloadRouter } from "../../routes/team-workload.routes";
import {
  validateBiometricDeviceEndpoint,
  runBiometricAutoSync,
} from "../../cron/biometric-sync";

// ─── Minimal In-Process Express Router Invoker (Zero Network Sockets) ─
interface MockRouteResponse {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
}

function invokeRouter(
  router: Router,
  opts: {
    method: string;
    url: string;
    body?: any;
    query?: Record<string, any>;
    user?: any;
  }
): Promise<MockRouteResponse> {
  return new Promise((resolve, reject) => {
    const queryObj: Record<string, any> = { ...(opts.query || {}) };
    const qIdx = opts.url.indexOf("?");
    if (qIdx !== -1) {
      const sp = new URLSearchParams(opts.url.slice(qIdx + 1));
      sp.forEach((v, k) => {
        queryObj[k] = v;
      });
    }

    const req: any = {
      method: opts.method.toUpperCase(),
      url: opts.url,
      originalUrl: opts.url,
      baseUrl: "",
      path: qIdx === -1 ? opts.url : opts.url.slice(0, qIdx),
      query: queryObj,
      body: opts.body ?? {},
      params: {},
      headers: {},
      user: opts.user ?? {
        userId: "user-admin-1",
        tenantId: "tenant-alpha",
        roles: ["hr_admin"],
        workspaceRole: "HR Admin",
        permissions: [],
      },
    };

    const result: MockRouteResponse = {
      statusCode: 200,
      body: undefined,
      headers: {},
    };

    const res: any = {
      statusCode: 200,
      setHeader(name: string, val: string) {
        result.headers[name.toLowerCase()] = String(val);
        return this;
      },
      status(code: number) {
        this.statusCode = code;
        result.statusCode = code;
        return this;
      },
      json(payload: any) {
        result.statusCode = this.statusCode;
        result.body = payload;
        resolve(result);
        return this;
      },
      send(payload: any) {
        result.statusCode = this.statusCode;
        result.body = payload;
        resolve(result);
        return this;
      },
    };

    (router as any)(req, res, (err: any) => {
      if (err) return reject(err);
      resolve({ statusCode: 404, body: { error: "Not Found" }, headers: result.headers });
    });
  });
}

describe("Plan 2.3 — Workforce Time Locking, Weekday Workload Matrix & Biometric Sync Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.timesheetFindFirst.mockResolvedValue(null);
    mocks.timesheetFindMany.mockResolvedValue([]);
    mocks.timesheetCount.mockResolvedValue(0);
    mocks.timesheetUpdate.mockResolvedValue({});
    mocks.timesheetUpdateMany.mockResolvedValue({ count: 0 });
    mocks.timesheetDelete.mockResolvedValue({});
    mocks.employeeFindFirst.mockResolvedValue(null);
    mocks.employeeFindMany.mockResolvedValue([]);
    mocks.leaveRequestFindMany.mockResolvedValue([]);
    mocks.projectTaskFindMany.mockResolvedValue([]);
    mocks.biometricDeviceFindMany.mockResolvedValue([]);
    mocks.biometricDeviceUpdate.mockResolvedValue({});
    mocks.pullAttendanceLogsFromZkDevice.mockResolvedValue({
      success: true,
      records: [],
      users: [],
    });
    mocks.processBiometricPunch.mockResolvedValue({ success: true });
    mocks.getClientForTenant.mockResolvedValue({
      client: {
        biometricDevice: {
          update: (...args: any[]) => mocks.biometricDeviceUpdate(...args),
        },
      },
      strategy: "shared",
      status: "active",
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 1. Timesheet Period Lock, Conflict Guard (409) & Overtime Summary
  // ═══════════════════════════════════════════════════════════════════
  describe("Timesheets period locking, 409 conflict guard & payroll overtime math", () => {
    it("splits multi-entry daily hours into regular vs overtime above dailyStandardHours and ignores rejected rows", () => {
      const summary = computeTimesheetPayrollSummary(
        [
          // Alice: 2 entries on Mon totaling 10h -> 8h regular + 2h OT
          {
            employeeId: "emp-alice",
            employeeName: "Alice Johnson",
            employeeCode: "EMP-001",
            date: new Date("2026-04-06T00:00:00.000Z"),
            hours: 6,
            status: "approved",
          },
          {
            employeeId: "emp-alice",
            employeeName: "Alice Johnson",
            employeeCode: "EMP-001",
            date: new Date("2026-04-06T00:00:00.000Z"),
            hours: 4,
            status: "locked",
          },
          // Alice: Tue 7.5h -> 7.5h regular + 0h OT
          {
            employeeId: "emp-alice",
            employeeName: "Alice Johnson",
            employeeCode: "EMP-001",
            date: new Date("2026-04-07T00:00:00.000Z"),
            hours: 7.5,
            status: "pending",
          },
          // Alice: Wed rejected 5h -> excluded from hour totals, counted in rejectedCount
          {
            employeeId: "emp-alice",
            employeeName: "Alice Johnson",
            employeeCode: "EMP-001",
            date: new Date("2026-04-08T00:00:00.000Z"),
            hours: 5,
            status: "rejected",
          },
        ],
        8
      );

      expect(summary.dailyStandardHours).toBe(8);
      expect(summary.employees).toHaveLength(1);
      const alice = summary.employees[0];
      expect(alice.totalHours).toBe(17.5);
      expect(alice.regularHours).toBe(15.5);
      expect(alice.overtimeHours).toBe(2);
      expect(alice.approvedCount).toBe(1);
      expect(alice.lockedCount).toBe(1);
      expect(alice.pendingCount).toBe(1);
      expect(alice.rejectedCount).toBe(1);
      expect(alice.daysWorked).toBe(2);
      expect(summary.totals.overtimeHours).toBe(2);
    });

    it("POST /lock-period gates non-managers with 403 and locks approved rows for admins", async () => {
      const forbiddenRes = await invokeRouter(timesheetsRouter, {
        method: "POST",
        url: "/lock-period",
        body: { startDate: "2026-04-01", endDate: "2026-04-15" },
        user: {
          userId: "user-emp-1",
          tenantId: "tenant-alpha",
          roles: ["employee"],
          workspaceRole: "Employee",
          permissions: [],
        },
      });
      expect(forbiddenRes.statusCode).toBe(403);
      expect(mocks.timesheetUpdateMany).not.toHaveBeenCalled();

      mocks.timesheetUpdateMany.mockResolvedValueOnce({ count: 7 });
      const lockRes = await invokeRouter(timesheetsRouter, {
        method: "POST",
        url: "/lock-period",
        body: {
          startDate: "2026-04-01",
          endDate: "2026-04-15",
          employeeIds: ["emp-1", "emp-2"],
        },
      });

      expect(lockRes.statusCode).toBe(200);
      expect(lockRes.body.lockedCount).toBe(7);
      expect(lockRes.body.startDate).toBe("2026-04-01");
      expect(lockRes.body.endDate).toBe("2026-04-15");
      expect(mocks.timesheetUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: "tenant-alpha",
            status: "approved",
            employeeId: { in: ["emp-1", "emp-2"] },
          }),
          data: expect.objectContaining({
            status: "locked",
          }),
        })
      );
    });

    it("rejects PUT /:id/approve, PUT /:id/reject, and DELETE /:id on locked rows with HTTP 409 Conflict", async () => {
      mocks.timesheetFindFirst.mockResolvedValue({
        id: "ts-locked-1",
        tenantId: "tenant-alpha",
        employeeId: "emp-1",
        status: "locked",
        hours: 8,
      });

      const approveRes = await invokeRouter(timesheetsRouter, {
        method: "PUT",
        url: "/ts-locked-1/approve",
        body: { notes: "Re-approve attempt" },
      });
      expect(approveRes.statusCode).toBe(409);
      expect(approveRes.body.error).toBe(LOCKED_TIMESHEET_ERROR);
      expect(mocks.timesheetUpdate).not.toHaveBeenCalled();

      const rejectRes = await invokeRouter(timesheetsRouter, {
        method: "PUT",
        url: "/ts-locked-1/reject",
        body: { reason: "Late rejection" },
      });
      expect(rejectRes.statusCode).toBe(409);
      expect(rejectRes.body.error).toBe(LOCKED_TIMESHEET_ERROR);
      expect(mocks.timesheetUpdate).not.toHaveBeenCalled();

      const deleteRes = await invokeRouter(timesheetsRouter, {
        method: "DELETE",
        url: "/ts-locked-1",
      });
      expect(deleteRes.statusCode).toBe(409);
      expect(deleteRes.body.error).toBe(LOCKED_TIMESHEET_ERROR);
      expect(mocks.timesheetDelete).not.toHaveBeenCalled();
    });

    it("preserves approve/delete behavior for non-locked entries and serves GET /payroll-summary", async () => {
      mocks.timesheetFindFirst.mockResolvedValueOnce({
        id: "ts-pending-1",
        tenantId: "tenant-alpha",
        employeeId: "emp-1",
        status: "pending",
        hours: 8,
      });
      mocks.timesheetUpdate.mockResolvedValueOnce({
        id: "ts-pending-1",
        status: "approved",
      });

      const approveRes = await invokeRouter(timesheetsRouter, {
        method: "PUT",
        url: "/ts-pending-1/approve",
        body: { notes: "Looks good" },
      });
      expect(approveRes.statusCode).toBe(200);
      expect(approveRes.body.success).toBe(true);

      mocks.timesheetFindMany.mockResolvedValueOnce([
        {
          id: "ts-1",
          employeeId: "emp-1",
          date: new Date("2026-04-06T00:00:00.000Z"),
          hours: 10.5,
          status: "locked",
          employee: { id: "emp-1", firstName: "Priya", lastName: "Nair", employeeCode: "EMP-10" },
        },
        {
          id: "ts-2",
          employeeId: "emp-1",
          date: new Date("2026-04-07T00:00:00.000Z"),
          hours: 8,
          status: "approved",
          employee: { id: "emp-1", firstName: "Priya", lastName: "Nair", employeeCode: "EMP-10" },
        },
      ]);

      const summaryRes = await invokeRouter(timesheetsRouter, {
        method: "GET",
        url: "/payroll-summary?startDate=2026-04-06&endDate=2026-04-12&dailyStandardHours=8",
      });

      expect(summaryRes.statusCode).toBe(200);
      expect(summaryRes.body.employees).toHaveLength(1);
      expect(summaryRes.body.employees[0]).toMatchObject({
        employeeId: "emp-1",
        totalHours: 18.5,
        regularHours: 16,
        overtimeHours: 2.5,
        approvedCount: 1,
        lockedCount: 1,
        pendingCount: 0,
      });
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 2. TeamWorkloadService Mon–Sun Capacity Matrix & Rebalancing
  // ═══════════════════════════════════════════════════════════════════
  describe("TeamWorkloadService leave-adjusted weekday capacity matrix & rebalancing", () => {
    it("deducts approved leave days from available capacity (0h), flags overtime >100%, and computes same-department rebalancing pairs", async () => {
      // Week of Monday 2026-04-06 through Sunday 2026-04-12
      mocks.employeeFindMany.mockResolvedValue([
        {
          id: "emp-alice",
          firstName: "Alice",
          lastName: "Chen",
          employeeCode: "ENG-01",
          departmentId: "dept-eng",
          department: { id: "dept-eng", name: "Engineering" },
        },
        {
          id: "emp-bob",
          firstName: "Bob",
          lastName: "Patel",
          employeeCode: "ENG-02",
          departmentId: "dept-eng",
          department: { id: "dept-eng", name: "Engineering" },
        },
        {
          id: "emp-carol",
          firstName: "Carol",
          lastName: "Diaz",
          employeeCode: "FIN-01",
          departmentId: "dept-fin",
          department: { id: "dept-fin", name: "Finance" },
        },
      ]);

      // Alice has approved leave on Mon 2026-04-06 and Tue 2026-04-07 (reduces 40h -> 24h)
      mocks.leaveRequestFindMany.mockResolvedValue([
        {
          id: "lr-1",
          employeeId: "emp-alice",
          startDate: new Date("2026-04-06T00:00:00.000Z"),
          endDate: new Date("2026-04-07T00:00:00.000Z"),
          halfDay: false,
          status: "approved",
        },
      ]);

      // Alice logs 10h Wed, 10h Thu, 6h Fri = 26h timesheets + 4h open task due Fri = 30h on 24h capacity (125%)
      // Bob logs 8h Mon, 8h Tue = 16h on 40h capacity (40% < 75%)
      // Carol (Finance) logs 8h Mon = 8h on 40h capacity (20% < 75%, different department!)
      mocks.timesheetFindMany.mockResolvedValue([
        { id: "t1", employeeId: "emp-alice", date: new Date("2026-04-08"), hours: 10, status: "approved" },
        { id: "t2", employeeId: "emp-alice", date: new Date("2026-04-09"), hours: 10, status: "approved" },
        { id: "t3", employeeId: "emp-alice", date: new Date("2026-04-10"), hours: 6, status: "approved" },
        { id: "t4", employeeId: "emp-bob", date: new Date("2026-04-06"), hours: 8, status: "approved" },
        { id: "t5", employeeId: "emp-bob", date: new Date("2026-04-07"), hours: 8, status: "approved" },
        { id: "t6", employeeId: "emp-carol", date: new Date("2026-04-06"), hours: 8, status: "approved" },
      ]);

      mocks.projectTaskFindMany.mockResolvedValue([
        {
          id: "task-1",
          assignedTo: "emp-alice",
          status: "in_progress",
          estimatedHours: 4,
          dueDate: new Date("2026-04-10T00:00:00.000Z"),
          scheduledStart: null,
          scheduledEnd: null,
        },
      ]);

      const matrix = await TeamWorkloadService.getWeekdayCapacityMatrix("tenant-alpha", {
        weekStartDate: "2026-04-08", // Mid-week input should normalize back to Monday 2026-04-06
        standardDailyHours: 8,
      });

      expect(matrix.weekStartDate).toBe("2026-04-06");
      expect(matrix.weekEndDate).toBe("2026-04-12");
      expect(matrix.totalEmployees).toBe(3);
      expect(matrix.overAllocatedCount).toBe(1);

      const alice = matrix.employees.find((e) => e.employeeId === "emp-alice")!;
      // Approved leaves reduce Mon & Tue availableHours to 0 (NOT hardcoded 40h!)
      expect(alice.days.mon).toMatchObject({ onLeave: true, availableHours: 0, allocatedHours: 0, isOvertime: false });
      expect(alice.days.tue).toMatchObject({ onLeave: true, availableHours: 0, allocatedHours: 0, isOvertime: false });
      expect(alice.days.wed).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
      expect(alice.days.thu).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
      expect(alice.days.fri).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
      expect(alice.days.sat).toMatchObject({ onLeave: false, availableHours: 0, allocatedHours: 0, isOvertime: false });
      expect(alice.days.sun).toMatchObject({ onLeave: false, availableHours: 0, allocatedHours: 0, isOvertime: false });

      expect(alice.leaveDaysCount).toBe(2);
      expect(alice.totalAvailableHours).toBe(24);
      expect(alice.totalAllocatedHours).toBe(30);
      expect(alice.utilizationRate).toBe(125);
      expect(alice.overAllocated).toBe(true);
      expect(alice.overtimeHours).toBe(6);

      const bob = matrix.employees.find((e) => e.employeeId === "emp-bob")!;
      expect(bob.totalAvailableHours).toBe(40);
      expect(bob.totalAllocatedHours).toBe(16);
      expect(bob.utilizationRate).toBe(40);
      expect(bob.overAllocated).toBe(false);

      // Rebalancing should pair Alice (Engineering, 125%) -> Bob (Engineering, 40%) ONLY, never Carol (Finance)
      const rebalance = await TeamWorkloadService.getRebalancingSuggestions("tenant-alpha", {
        weekStartDate: "2026-04-06",
      });

      expect(rebalance.overloadedCount).toBe(1);
      expect(rebalance.underutilizedCount).toBe(2);
      expect(rebalance.suggestions).toHaveLength(1);
      expect(rebalance.suggestions[0]).toMatchObject({
        fromEmployeeId: "emp-alice",
        toEmployeeId: "emp-bob",
        suggestedHoursToShift: 6,
        department: "Engineering",
      });

      // Verify GET /matrix and GET /rebalance Express routes
      const matrixRes = await invokeRouter(teamWorkloadRouter, {
        method: "GET",
        url: "/matrix?weekStartDate=2026-04-06&standardDailyHours=8",
      });
      expect(matrixRes.statusCode).toBe(200);
      expect(matrixRes.body.matrix.weekStartDate).toBe("2026-04-06");
      expect(matrixRes.body.matrix.overAllocatedCount).toBe(1);

      const rebalanceRes = await invokeRouter(teamWorkloadRouter, {
        method: "GET",
        url: "/rebalance?weekStartDate=2026-04-06",
      });
      expect(rebalanceRes.statusCode).toBe(200);
      expect(rebalanceRes.body.suggestions).toHaveLength(1);
      expect(rebalanceRes.body.suggestions[0].fromEmployeeId).toBe("emp-alice");
      expect(rebalanceRes.body.suggestions[0].toEmployeeId).toBe("emp-bob");
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 3. Biometric Sync SSRF Hardening & Managed Scheduler Telemetry
  // ═══════════════════════════════════════════════════════════════════
  describe("Biometric endpoint SSRF guard & structured auto-sync telemetry", () => {
    it("blocks cloud IMDS/link-local (169.254.0.0/16), loopback (127.0.0.0/8, ::1), and invalid schemes while permitting valid RFC-1918 LAN hardware IPs", async () => {
      // Cloud metadata & link-local MUST be blocked
      const imdsBare = await validateBiometricDeviceEndpoint("169.254.169.254");
      expect(imdsBare.safe).toBe(false);

      const imdsHttp = await validateBiometricDeviceEndpoint(
        "http://169.254.169.254/latest/meta-data/iam/security-credentials/"
      );
      expect(imdsHttp.safe).toBe(false);

      const imdsIpv6 = await validateBiometricDeviceEndpoint("fd00:ec2::254");
      expect(imdsIpv6.safe).toBe(false);

      const gcpMetadata = await validateBiometricDeviceEndpoint(
        "https://metadata.google.internal/computeMetadata/v1/"
      );
      expect(gcpMetadata.safe).toBe(false);

      // Loopback IPv4, IPv6, decimal obfuscation & IPv4-mapped IPv6 MUST be blocked
      for (const loopback of [
        "127.0.0.1",
        "127.0.0.5:4370",
        "http://127.0.0.1:8080/iclock/api",
        "2130706433",
        "0x7f000001",
        "::1",
        "http://[::1]:4370",
        "::ffff:127.0.0.1",
        "https://localhost/api",
      ]) {
        const res = await validateBiometricDeviceEndpoint(loopback);
        expect(res.safe, `Expected loopback '${loopback}' to be blocked`).toBe(false);
      }

      // Invalid/dangerous schemes & disallowed ports MUST be blocked
      for (const badScheme of [
        "file:///etc/passwd",
        "gopher://127.0.0.1:6379/_INFO",
        "ftp://192.168.1.201/logs",
        "javascript:alert(1)",
        "192.168.1.201:6379",
      ]) {
        const res = await validateBiometricDeviceEndpoint(badScheme);
        expect(res.safe, `Expected '${badScheme}' to be blocked`).toBe(false);
      }

      // Valid on-premise RFC-1918 LAN biometric hardware IPs MUST be permitted when LAN hardware is enabled
      const zkLan192 = await validateBiometricDeviceEndpoint("192.168.1.201");
      expect(zkLan192).toMatchObject({
        safe: true,
        host: "192.168.1.201",
        port: 4370,
        scheme: "tcp",
        isPrivateLan: true,
      });

      const zkLan10 = await validateBiometricDeviceEndpoint("10.10.2.50:4370");
      expect(zkLan10).toMatchObject({
        safe: true,
        host: "10.10.2.50",
        port: 4370,
        isPrivateLan: true,
      });

      const zkBioTimeLan = await validateBiometricDeviceEndpoint(
        "http://192.168.1.50:8080/iclock/api/transactions/"
      );
      expect(zkBioTimeLan).toMatchObject({
        safe: true,
        host: "192.168.1.50",
        port: 8080,
        scheme: "http",
        isPrivateLan: true,
      });

      // When allowPrivateLanHardware is false, RFC-1918 LAN IPs are blocked
      const lanDenied = await validateBiometricDeviceEndpoint("192.168.1.201", {
        allowPrivateLanHardware: false,
      });
      expect(lanDenied.safe).toBe(false);

      // External ZKBioTime HTTPS URLs validate via assertSafeOutboundUrl + DNS
      const publicApi = await validateBiometricDeviceEndpoint(
        "https://biotime.acme.example/iclock/api/transactions/",
        {
          dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
        }
      );
      expect(publicApi).toMatchObject({
        safe: true,
        host: "biotime.acme.example",
        port: 443,
        scheme: "https",
        isPrivateLan: false,
      });

      const dnsRebindToImds = await validateBiometricDeviceEndpoint(
        "https://rebind.evil.example/iclock/api/",
        {
          dnsLookup: async () => [{ address: "169.254.169.254", family: 4 }],
        }
      );
      expect(dnsRebindToImds.safe).toBe(false);
      expect(dnsRebindToImds.code).toBe("PRIVATE_IP_BLOCKED");
    });

    it("runBiometricAutoSync skips unsafe SSRF devices before dialing ZKLib and returns structured scheduler telemetry", async () => {
      mocks.biometricDeviceFindMany.mockResolvedValue([
        {
          id: "dev-lan-ok",
          tenantId: "tenant-alpha",
          deviceName: "HQ Lobby ZKTeco",
          ipAddress: "192.168.1.201",
          port: 4370,
          status: "online",
          autoAttendanceSync: true,
        },
        {
          id: "dev-ssrf-imds",
          tenantId: "tenant-alpha",
          deviceName: "Malicious IMDS Device",
          ipAddress: "http://169.254.169.254/latest/meta-data/",
          port: 80,
          status: "online",
          autoAttendanceSync: true,
        },
        {
          id: "dev-ssrf-loopback",
          tenantId: "tenant-alpha",
          deviceName: "Loopback Probe",
          ipAddress: "127.0.0.1",
          port: 4370,
          status: "online",
          autoAttendanceSync: true,
        },
        {
          id: "dev-lan-offline",
          tenantId: "tenant-alpha",
          deviceName: "Branch Gate ZKTeco",
          ipAddress: "10.0.5.12",
          port: 4370,
          status: "online",
          autoAttendanceSync: true,
        },
      ]);

      mocks.pullAttendanceLogsFromZkDevice.mockImplementation(async (ip: string) => {
        if (ip === "192.168.1.201") {
          return {
            success: true,
            records: [
              { employeeCode: "EMP-01", punchTime: new Date("2026-04-06T09:00:00Z"), verifyModeName: "fingerprint" },
              { employeeCode: "EMP-02", punchTime: new Date("2026-04-06T09:05:00Z"), verifyModeName: "face" },
            ],
            users: [],
          };
        }
        return { success: false, records: [], users: [], message: "Socket timeout" };
      });

      const telemetry = await runBiometricAutoSync();

      expect(telemetry.totalDevices).toBe(4);
      expect(telemetry.syncedDevices).toBe(1);
      expect(telemetry.failedDevices).toBe(1);
      expect(telemetry.skippedUnsafeDevices).toBe(2);
      expect(telemetry.punchesIngested).toBe(2);
      expect(typeof telemetry.durationMs).toBe("number");
      expect(telemetry.durationMs).toBeGreaterThanOrEqual(0);

      // Critical security assertion: pullAttendanceLogsFromZkDevice MUST NOT be dialed for IMDS or loopback
      expect(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledTimes(2);
      expect(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledWith("192.168.1.201", 4370, 15000);
      expect(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledWith("10.0.5.12", 4370, 15000);
      expect(mocks.processBiometricPunch).toHaveBeenCalledTimes(2);
      expect(mocks.biometricDeviceUpdate).toHaveBeenCalledTimes(1);
    });
  });
});
