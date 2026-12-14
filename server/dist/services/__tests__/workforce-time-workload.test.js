"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
// ─── Hoisted Mocks ───────────────────────────────────────────────────
const mocks = vitest_1.vi.hoisted(() => ({
    timesheetFindFirst: vitest_1.vi.fn(),
    timesheetFindMany: vitest_1.vi.fn(),
    timesheetCount: vitest_1.vi.fn(),
    timesheetCreate: vitest_1.vi.fn(),
    timesheetUpdate: vitest_1.vi.fn(),
    timesheetUpdateMany: vitest_1.vi.fn(),
    timesheetDelete: vitest_1.vi.fn(),
    employeeFindFirst: vitest_1.vi.fn(),
    employeeFindMany: vitest_1.vi.fn(),
    leaveRequestFindMany: vitest_1.vi.fn(),
    projectTaskFindMany: vitest_1.vi.fn(),
    biometricDeviceFindMany: vitest_1.vi.fn(),
    biometricDeviceUpdate: vitest_1.vi.fn(),
    broadcastToTenant: vitest_1.vi.fn(),
    pullAttendanceLogsFromZkDevice: vitest_1.vi.fn(),
    processBiometricPunch: vitest_1.vi.fn(),
    getClientForTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../../prisma", () => {
    const client = {
        timesheet: {
            findFirst: (...args) => mocks.timesheetFindFirst(...args),
            findMany: (...args) => mocks.timesheetFindMany(...args),
            count: (...args) => mocks.timesheetCount(...args),
            create: (...args) => mocks.timesheetCreate(...args),
            update: (...args) => mocks.timesheetUpdate(...args),
            updateMany: (...args) => mocks.timesheetUpdateMany(...args),
            delete: (...args) => mocks.timesheetDelete(...args),
        },
        employee: {
            findFirst: (...args) => mocks.employeeFindFirst(...args),
            findMany: (...args) => mocks.employeeFindMany(...args),
        },
        leaveRequest: {
            findMany: (...args) => mocks.leaveRequestFindMany(...args),
        },
        projectTask: {
            findMany: (...args) => mocks.projectTaskFindMany(...args),
        },
        biometricDevice: {
            findMany: (...args) => mocks.biometricDeviceFindMany(...args),
            update: (...args) => mocks.biometricDeviceUpdate(...args),
        },
    };
    return {
        prisma: client,
        rawPrisma: client,
    };
});
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireCoreModule: () => (_req, _res, next) => next(),
    requireEntitlement: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../socket", () => ({
    broadcastToTenant: (...args) => mocks.broadcastToTenant(...args),
}));
vitest_1.vi.mock("../zk-protocol", () => ({
    pullAttendanceLogsFromZkDevice: (...args) => mocks.pullAttendanceLogsFromZkDevice(...args),
}));
vitest_1.vi.mock("../../routes/biometric.routes", () => ({
    processBiometricPunch: (...args) => mocks.processBiometricPunch(...args),
}));
vitest_1.vi.mock("../tenant-connection-manager.service", () => ({
    TenantConnectionManager: {
        getInstance: () => ({
            getClientForTenant: (...args) => mocks.getClientForTenant(...args),
        }),
    },
}));
const timesheets_routes_1 = require("../../routes/timesheets.routes");
const team_workload_service_1 = require("../team-workload.service");
const team_workload_routes_1 = require("../../routes/team-workload.routes");
const biometric_sync_1 = require("../../cron/biometric-sync");
function invokeRouter(router, opts) {
    return new Promise((resolve, reject) => {
        const queryObj = { ...(opts.query || {}) };
        const qIdx = opts.url.indexOf("?");
        if (qIdx !== -1) {
            const sp = new URLSearchParams(opts.url.slice(qIdx + 1));
            sp.forEach((v, k) => {
                queryObj[k] = v;
            });
        }
        const req = {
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
        const result = {
            statusCode: 200,
            body: undefined,
            headers: {},
        };
        const res = {
            statusCode: 200,
            setHeader(name, val) {
                result.headers[name.toLowerCase()] = String(val);
                return this;
            },
            status(code) {
                this.statusCode = code;
                result.statusCode = code;
                return this;
            },
            json(payload) {
                result.statusCode = this.statusCode;
                result.body = payload;
                resolve(result);
                return this;
            },
            send(payload) {
                result.statusCode = this.statusCode;
                result.body = payload;
                resolve(result);
                return this;
            },
        };
        router(req, res, (err) => {
            if (err)
                return reject(err);
            resolve({ statusCode: 404, body: { error: "Not Found" }, headers: result.headers });
        });
    });
}
(0, vitest_1.describe)("Plan 2.3 — Workforce Time Locking, Weekday Workload Matrix & Biometric Sync Hardening", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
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
                    update: (...args) => mocks.biometricDeviceUpdate(...args),
                },
            },
            strategy: "shared",
            status: "active",
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. Timesheet Period Lock, Conflict Guard (409) & Overtime Summary
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Timesheets period locking, 409 conflict guard & payroll overtime math", () => {
        (0, vitest_1.it)("splits multi-entry daily hours into regular vs overtime above dailyStandardHours and ignores rejected rows", () => {
            const summary = (0, timesheets_routes_1.computeTimesheetPayrollSummary)([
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
            ], 8);
            (0, vitest_1.expect)(summary.dailyStandardHours).toBe(8);
            (0, vitest_1.expect)(summary.employees).toHaveLength(1);
            const alice = summary.employees[0];
            (0, vitest_1.expect)(alice.totalHours).toBe(17.5);
            (0, vitest_1.expect)(alice.regularHours).toBe(15.5);
            (0, vitest_1.expect)(alice.overtimeHours).toBe(2);
            (0, vitest_1.expect)(alice.approvedCount).toBe(1);
            (0, vitest_1.expect)(alice.lockedCount).toBe(1);
            (0, vitest_1.expect)(alice.pendingCount).toBe(1);
            (0, vitest_1.expect)(alice.rejectedCount).toBe(1);
            (0, vitest_1.expect)(alice.daysWorked).toBe(2);
            (0, vitest_1.expect)(summary.totals.overtimeHours).toBe(2);
        });
        (0, vitest_1.it)("POST /lock-period gates non-managers with 403 and locks approved rows for admins", async () => {
            const forbiddenRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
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
            (0, vitest_1.expect)(forbiddenRes.statusCode).toBe(403);
            (0, vitest_1.expect)(mocks.timesheetUpdateMany).not.toHaveBeenCalled();
            mocks.timesheetUpdateMany.mockResolvedValueOnce({ count: 7 });
            const lockRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "POST",
                url: "/lock-period",
                body: {
                    startDate: "2026-04-01",
                    endDate: "2026-04-15",
                    employeeIds: ["emp-1", "emp-2"],
                },
            });
            (0, vitest_1.expect)(lockRes.statusCode).toBe(200);
            (0, vitest_1.expect)(lockRes.body.lockedCount).toBe(7);
            (0, vitest_1.expect)(lockRes.body.startDate).toBe("2026-04-01");
            (0, vitest_1.expect)(lockRes.body.endDate).toBe("2026-04-15");
            (0, vitest_1.expect)(mocks.timesheetUpdateMany).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                where: vitest_1.expect.objectContaining({
                    tenantId: "tenant-alpha",
                    status: "approved",
                    employeeId: { in: ["emp-1", "emp-2"] },
                }),
                data: vitest_1.expect.objectContaining({
                    status: "locked",
                }),
            }));
        });
        (0, vitest_1.it)("rejects PUT /:id/approve, PUT /:id/reject, and DELETE /:id on locked rows with HTTP 409 Conflict", async () => {
            mocks.timesheetFindFirst.mockResolvedValue({
                id: "ts-locked-1",
                tenantId: "tenant-alpha",
                employeeId: "emp-1",
                status: "locked",
                hours: 8,
            });
            const approveRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "PUT",
                url: "/ts-locked-1/approve",
                body: { notes: "Re-approve attempt" },
            });
            (0, vitest_1.expect)(approveRes.statusCode).toBe(409);
            (0, vitest_1.expect)(approveRes.body.error).toBe(timesheets_routes_1.LOCKED_TIMESHEET_ERROR);
            (0, vitest_1.expect)(mocks.timesheetUpdate).not.toHaveBeenCalled();
            const rejectRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "PUT",
                url: "/ts-locked-1/reject",
                body: { reason: "Late rejection" },
            });
            (0, vitest_1.expect)(rejectRes.statusCode).toBe(409);
            (0, vitest_1.expect)(rejectRes.body.error).toBe(timesheets_routes_1.LOCKED_TIMESHEET_ERROR);
            (0, vitest_1.expect)(mocks.timesheetUpdate).not.toHaveBeenCalled();
            const deleteRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "DELETE",
                url: "/ts-locked-1",
            });
            (0, vitest_1.expect)(deleteRes.statusCode).toBe(409);
            (0, vitest_1.expect)(deleteRes.body.error).toBe(timesheets_routes_1.LOCKED_TIMESHEET_ERROR);
            (0, vitest_1.expect)(mocks.timesheetDelete).not.toHaveBeenCalled();
        });
        (0, vitest_1.it)("preserves approve/delete behavior for non-locked entries and serves GET /payroll-summary", async () => {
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
            const approveRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "PUT",
                url: "/ts-pending-1/approve",
                body: { notes: "Looks good" },
            });
            (0, vitest_1.expect)(approveRes.statusCode).toBe(200);
            (0, vitest_1.expect)(approveRes.body.success).toBe(true);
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
            const summaryRes = await invokeRouter(timesheets_routes_1.timesheetsRouter, {
                method: "GET",
                url: "/payroll-summary?startDate=2026-04-06&endDate=2026-04-12&dailyStandardHours=8",
            });
            (0, vitest_1.expect)(summaryRes.statusCode).toBe(200);
            (0, vitest_1.expect)(summaryRes.body.employees).toHaveLength(1);
            (0, vitest_1.expect)(summaryRes.body.employees[0]).toMatchObject({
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
    (0, vitest_1.describe)("TeamWorkloadService leave-adjusted weekday capacity matrix & rebalancing", () => {
        (0, vitest_1.it)("deducts approved leave days from available capacity (0h), flags overtime >100%, and computes same-department rebalancing pairs", async () => {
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
            const matrix = await team_workload_service_1.TeamWorkloadService.getWeekdayCapacityMatrix("tenant-alpha", {
                weekStartDate: "2026-04-08", // Mid-week input should normalize back to Monday 2026-04-06
                standardDailyHours: 8,
            });
            (0, vitest_1.expect)(matrix.weekStartDate).toBe("2026-04-06");
            (0, vitest_1.expect)(matrix.weekEndDate).toBe("2026-04-12");
            (0, vitest_1.expect)(matrix.totalEmployees).toBe(3);
            (0, vitest_1.expect)(matrix.overAllocatedCount).toBe(1);
            const alice = matrix.employees.find((e) => e.employeeId === "emp-alice");
            // Approved leaves reduce Mon & Tue availableHours to 0 (NOT hardcoded 40h!)
            (0, vitest_1.expect)(alice.days.mon).toMatchObject({ onLeave: true, availableHours: 0, allocatedHours: 0, isOvertime: false });
            (0, vitest_1.expect)(alice.days.tue).toMatchObject({ onLeave: true, availableHours: 0, allocatedHours: 0, isOvertime: false });
            (0, vitest_1.expect)(alice.days.wed).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
            (0, vitest_1.expect)(alice.days.thu).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
            (0, vitest_1.expect)(alice.days.fri).toMatchObject({ onLeave: false, availableHours: 8, allocatedHours: 10, isOvertime: true });
            (0, vitest_1.expect)(alice.days.sat).toMatchObject({ onLeave: false, availableHours: 0, allocatedHours: 0, isOvertime: false });
            (0, vitest_1.expect)(alice.days.sun).toMatchObject({ onLeave: false, availableHours: 0, allocatedHours: 0, isOvertime: false });
            (0, vitest_1.expect)(alice.leaveDaysCount).toBe(2);
            (0, vitest_1.expect)(alice.totalAvailableHours).toBe(24);
            (0, vitest_1.expect)(alice.totalAllocatedHours).toBe(30);
            (0, vitest_1.expect)(alice.utilizationRate).toBe(125);
            (0, vitest_1.expect)(alice.overAllocated).toBe(true);
            (0, vitest_1.expect)(alice.overtimeHours).toBe(6);
            const bob = matrix.employees.find((e) => e.employeeId === "emp-bob");
            (0, vitest_1.expect)(bob.totalAvailableHours).toBe(40);
            (0, vitest_1.expect)(bob.totalAllocatedHours).toBe(16);
            (0, vitest_1.expect)(bob.utilizationRate).toBe(40);
            (0, vitest_1.expect)(bob.overAllocated).toBe(false);
            // Rebalancing should pair Alice (Engineering, 125%) -> Bob (Engineering, 40%) ONLY, never Carol (Finance)
            const rebalance = await team_workload_service_1.TeamWorkloadService.getRebalancingSuggestions("tenant-alpha", {
                weekStartDate: "2026-04-06",
            });
            (0, vitest_1.expect)(rebalance.overloadedCount).toBe(1);
            (0, vitest_1.expect)(rebalance.underutilizedCount).toBe(2);
            (0, vitest_1.expect)(rebalance.suggestions).toHaveLength(1);
            (0, vitest_1.expect)(rebalance.suggestions[0]).toMatchObject({
                fromEmployeeId: "emp-alice",
                toEmployeeId: "emp-bob",
                suggestedHoursToShift: 6,
                department: "Engineering",
            });
            // Verify GET /matrix and GET /rebalance Express routes
            const matrixRes = await invokeRouter(team_workload_routes_1.teamWorkloadRouter, {
                method: "GET",
                url: "/matrix?weekStartDate=2026-04-06&standardDailyHours=8",
            });
            (0, vitest_1.expect)(matrixRes.statusCode).toBe(200);
            (0, vitest_1.expect)(matrixRes.body.matrix.weekStartDate).toBe("2026-04-06");
            (0, vitest_1.expect)(matrixRes.body.matrix.overAllocatedCount).toBe(1);
            const rebalanceRes = await invokeRouter(team_workload_routes_1.teamWorkloadRouter, {
                method: "GET",
                url: "/rebalance?weekStartDate=2026-04-06",
            });
            (0, vitest_1.expect)(rebalanceRes.statusCode).toBe(200);
            (0, vitest_1.expect)(rebalanceRes.body.suggestions).toHaveLength(1);
            (0, vitest_1.expect)(rebalanceRes.body.suggestions[0].fromEmployeeId).toBe("emp-alice");
            (0, vitest_1.expect)(rebalanceRes.body.suggestions[0].toEmployeeId).toBe("emp-bob");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. Biometric Sync SSRF Hardening & Managed Scheduler Telemetry
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("Biometric endpoint SSRF guard & structured auto-sync telemetry", () => {
        (0, vitest_1.it)("blocks cloud IMDS/link-local (169.254.0.0/16), loopback (127.0.0.0/8, ::1), and invalid schemes while permitting valid RFC-1918 LAN hardware IPs", async () => {
            // Cloud metadata & link-local MUST be blocked
            const imdsBare = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("169.254.169.254");
            (0, vitest_1.expect)(imdsBare.safe).toBe(false);
            const imdsHttp = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("http://169.254.169.254/latest/meta-data/iam/security-credentials/");
            (0, vitest_1.expect)(imdsHttp.safe).toBe(false);
            const imdsIpv6 = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("fd00:ec2::254");
            (0, vitest_1.expect)(imdsIpv6.safe).toBe(false);
            const gcpMetadata = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("https://metadata.google.internal/computeMetadata/v1/");
            (0, vitest_1.expect)(gcpMetadata.safe).toBe(false);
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
                const res = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)(loopback);
                (0, vitest_1.expect)(res.safe, `Expected loopback '${loopback}' to be blocked`).toBe(false);
            }
            // Invalid/dangerous schemes & disallowed ports MUST be blocked
            for (const badScheme of [
                "file:///etc/passwd",
                "gopher://127.0.0.1:6379/_INFO",
                "ftp://192.168.1.201/logs",
                "javascript:alert(1)",
                "192.168.1.201:6379",
            ]) {
                const res = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)(badScheme);
                (0, vitest_1.expect)(res.safe, `Expected '${badScheme}' to be blocked`).toBe(false);
            }
            // Valid on-premise RFC-1918 LAN biometric hardware IPs MUST be permitted when LAN hardware is enabled
            const zkLan192 = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("192.168.1.201");
            (0, vitest_1.expect)(zkLan192).toMatchObject({
                safe: true,
                host: "192.168.1.201",
                port: 4370,
                scheme: "tcp",
                isPrivateLan: true,
            });
            const zkLan10 = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("10.10.2.50:4370");
            (0, vitest_1.expect)(zkLan10).toMatchObject({
                safe: true,
                host: "10.10.2.50",
                port: 4370,
                isPrivateLan: true,
            });
            const zkBioTimeLan = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("http://192.168.1.50:8080/iclock/api/transactions/");
            (0, vitest_1.expect)(zkBioTimeLan).toMatchObject({
                safe: true,
                host: "192.168.1.50",
                port: 8080,
                scheme: "http",
                isPrivateLan: true,
            });
            // When allowPrivateLanHardware is false, RFC-1918 LAN IPs are blocked
            const lanDenied = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("192.168.1.201", {
                allowPrivateLanHardware: false,
            });
            (0, vitest_1.expect)(lanDenied.safe).toBe(false);
            // External ZKBioTime HTTPS URLs validate via assertSafeOutboundUrl + DNS
            const publicApi = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("https://biotime.acme.example/iclock/api/transactions/", {
                dnsLookup: async () => [{ address: "93.184.216.34", family: 4 }],
            });
            (0, vitest_1.expect)(publicApi).toMatchObject({
                safe: true,
                host: "biotime.acme.example",
                port: 443,
                scheme: "https",
                isPrivateLan: false,
            });
            const dnsRebindToImds = await (0, biometric_sync_1.validateBiometricDeviceEndpoint)("https://rebind.evil.example/iclock/api/", {
                dnsLookup: async () => [{ address: "169.254.169.254", family: 4 }],
            });
            (0, vitest_1.expect)(dnsRebindToImds.safe).toBe(false);
            (0, vitest_1.expect)(dnsRebindToImds.code).toBe("PRIVATE_IP_BLOCKED");
        });
        (0, vitest_1.it)("runBiometricAutoSync skips unsafe SSRF devices before dialing ZKLib and returns structured scheduler telemetry", async () => {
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
            mocks.pullAttendanceLogsFromZkDevice.mockImplementation(async (ip) => {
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
            const telemetry = await (0, biometric_sync_1.runBiometricAutoSync)();
            (0, vitest_1.expect)(telemetry.totalDevices).toBe(4);
            (0, vitest_1.expect)(telemetry.syncedDevices).toBe(1);
            (0, vitest_1.expect)(telemetry.failedDevices).toBe(1);
            (0, vitest_1.expect)(telemetry.skippedUnsafeDevices).toBe(2);
            (0, vitest_1.expect)(telemetry.punchesIngested).toBe(2);
            (0, vitest_1.expect)(typeof telemetry.durationMs).toBe("number");
            (0, vitest_1.expect)(telemetry.durationMs).toBeGreaterThanOrEqual(0);
            // Critical security assertion: pullAttendanceLogsFromZkDevice MUST NOT be dialed for IMDS or loopback
            (0, vitest_1.expect)(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledTimes(2);
            (0, vitest_1.expect)(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledWith("192.168.1.201", 4370, 15000);
            (0, vitest_1.expect)(mocks.pullAttendanceLogsFromZkDevice).toHaveBeenCalledWith("10.0.5.12", 4370, 15000);
            (0, vitest_1.expect)(mocks.processBiometricPunch).toHaveBeenCalledTimes(2);
            (0, vitest_1.expect)(mocks.biometricDeviceUpdate).toHaveBeenCalledTimes(1);
        });
    });
});
