"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const SENSITIVE_PII_FIELDS = [
    "pan",
    "aadhaar",
    "bankAccount",
    "bankIfsc",
    "bankName",
    "salary",
    "uan",
    "esicNumber",
    "emergencyContactPhone",
    "dateOfBirth",
];
const FULL_SENSITIVE_EMPLOYEE_ROW = {
    id: "emp-001",
    tenantId: "t-1",
    userId: "u-emp-001",
    managerId: "emp-mgr-001",
    branchId: "br-1",
    departmentId: "dept-1",
    employeeCode: "TSV007",
    firstName: "Sarah",
    lastName: "Connor",
    email: "sarah.connor@acme.com",
    position: "Frontend Developer",
    department: { id: "dept-1", name: "Engineering" },
    designation: { id: "desig-1", name: "Senior Frontend Engineer" },
    branch: { id: "br-1", name: "Chennai HQ" },
    // Sensitive fields that MUST NEVER be returned when safe select is applied:
    pan: "ABCDE1234F",
    aadhaar: "1234-5678-9012",
    bankAccount: "998877665544",
    bankIfsc: "HDFC0001234",
    bankName: "HDFC Bank",
    salary: 125000,
    uan: "100998877665",
    esicNumber: "31000123450001001",
    emergencyContactPhone: "+91-9999988888",
    dateOfBirth: "1992-05-14",
};
function applyPrismaSelect(row, select) {
    if (!select)
        return { ...row };
    const projected = {};
    for (const [key, spec] of Object.entries(select)) {
        if (!spec)
            continue;
        if (spec === true) {
            projected[key] = row[key];
        }
        else if (typeof spec === "object" && "select" in spec && row[key] && typeof row[key] === "object") {
            projected[key] = applyPrismaSelect(row[key], spec.select);
        }
        else if (typeof spec === "object" && "include" in spec && row[key] && typeof row[key] === "object") {
            projected[key] = { ...row[key] };
        }
    }
    return projected;
}
const { state, mockDb } = vitest_1.vi.hoisted(() => {
    const s = {
        user: {
            userId: "u-emp-001",
            id: "u-emp-001",
            tenantId: "t-1",
            email: "sarah.connor@acme.com",
            roles: ["employee"],
            permissions: [],
        },
        leaveRequestRecord: null,
        capturedCalls: {
            leaveCreate: [],
            leaveCancelFind: [],
            announcementUpsert: [],
            careerEmployeeFind: [],
            certsFindMany: [],
        },
    };
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        employee: {
            findFirst: vitest_1.vi.fn(async (args) => {
                if (args?.where?.userId === "u-emp-other") {
                    return { id: "emp-other", userId: "u-emp-other", managerId: "emp-mgr-002" };
                }
                if (args?.where?.userId === "u-emp-001" || args?.where?.id === "emp-001") {
                    s.capturedCalls.careerEmployeeFind.push(args);
                    return args?.select
                        ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, args.select)
                        : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
                }
                return null;
            }),
            findUnique: vitest_1.vi.fn(async (args) => {
                if (args?.where?.id === "emp-001") {
                    return args?.select
                        ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, args.select)
                        : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
                }
                return null;
            }),
        },
        user: {
            findUnique: vitest_1.vi.fn(async () => ({
                id: "u-emp-other",
                roles: [{ role: "employee" }],
            })),
        },
        approvalDelegation: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        leaveRequest: {
            findUnique: vitest_1.vi.fn(async (args) => {
                if (!s.leaveRequestRecord)
                    return null;
                const empInclude = args?.include?.employee;
                const employee = empInclude === true
                    ? { ...FULL_SENSITIVE_EMPLOYEE_ROW }
                    : empInclude?.select
                        ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empInclude.select)
                        : undefined;
                s.capturedCalls.leaveCancelFind.push(args);
                return {
                    ...s.leaveRequestRecord,
                    leaveType: { id: "lt-cl", name: "Casual Leave", code: "CL" },
                    ...(employee ? { employee } : {}),
                };
            }),
            findFirst: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async (args) => {
                s.capturedCalls.leaveCreate.push(args);
                const empInclude = args?.include?.employee;
                const employee = empInclude === true
                    ? { ...FULL_SENSITIVE_EMPLOYEE_ROW }
                    : empInclude?.select
                        ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empInclude.select)
                        : undefined;
                return {
                    id: "lr-new-1",
                    ...args.data,
                    leaveType: { id: "lt-cl", name: "Casual Leave", code: "CL" },
                    employee,
                };
            }),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        holiday: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        attendance: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        announcement: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "ann-1" })),
        },
        announcementAcknowledgement: {
            upsert: vitest_1.vi.fn(async (args) => {
                s.capturedCalls.announcementUpsert.push(args);
                const empSpec = args?.include?.employee;
                const employee = empSpec?.select
                    ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empSpec.select)
                    : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
                return {
                    id: "ack-1",
                    announcementId: args.create.announcementId,
                    employeeId: args.create.employeeId,
                    comments: args.create.comments,
                    acknowledgedAt: args.create.acknowledgedAt,
                    employee,
                };
            }),
        },
        employeeReferral: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        courseEnrollment: {
            findMany: vitest_1.vi.fn(async (args) => {
                s.capturedCalls.certsFindMany.push(args);
                const empSpec = args?.include?.employee;
                const employee = empSpec?.select
                    ? applyPrismaSelect(FULL_SENSITIVE_EMPLOYEE_ROW, empSpec.select)
                    : { ...FULL_SENSITIVE_EMPLOYEE_ROW };
                return [
                    {
                        id: "enr-1",
                        tenantId: "t-1",
                        employeeId: "emp-001",
                        certificateId: "CERT-2026-001",
                        score: 96,
                        certifiedAt: new Date("2026-09-01T00:00:00Z"),
                        course: { id: "c-1", title: "POSH Compliance" },
                        employee,
                    },
                ];
            }),
        },
    };
    return { state: s, mockDb: dbOps };
});
vitest_1.vi.mock("../prisma", () => ({
    prisma: mockDb,
    rawPrisma: mockDb,
}));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../context/tenant-context.js", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        req.user = { ...state.user };
        req.tenantId = state.user.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/auth.js", () => ({
    requireAuth: (req, _res, next) => {
        req.user = { ...state.user };
        req.tenantId = state.user.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        next();
    },
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        logMutation: vitest_1.vi.fn(async () => { }),
    },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: {
        createEvent: vitest_1.vi.fn(async () => { }),
    },
}));
vitest_1.vi.mock("../services/notification.service", () => ({
    NotificationService: {
        createNotification: vitest_1.vi.fn(async () => { }),
    },
}));
vitest_1.vi.mock("../services/attendance.service", () => ({
    AttendanceService: {
        assertMonthUnlocked: vitest_1.vi.fn(async () => { }),
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../services/ecosystem/calendar-sync.service", () => ({
    CalendarSyncService: {
        deleteLinkedCalendarEvent: vitest_1.vi.fn(async () => { }),
    },
}));
const leave_service_1 = require("../services/leave.service");
const announcements_routes_1 = require("../routes/announcements.routes");
const me_recruitment_routes_1 = require("../routes/me-recruitment.routes");
const me_training_routes_1 = require("../routes/me-training.routes");
function makeRequest(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = http_1.default.createServer(app);
        server.listen(0, () => {
            const addr = server.address();
            const payload = body ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    server.close();
                    try {
                        resolve({ status: res.statusCode || 500, body: raw ? JSON.parse(raw) : {} });
                    }
                    catch {
                        resolve({ status: res.statusCode || 500, body: raw });
                    }
                });
            });
            req.on("error", (err) => {
                server.close();
                reject(err);
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
function assertNoSensitivePii(employeeObj) {
    (0, vitest_1.expect)(employeeObj).toBeTruthy();
    for (const key of SENSITIVE_PII_FIELDS) {
        (0, vitest_1.expect)(employeeObj).not.toHaveProperty(key);
    }
}
(0, vitest_1.describe)("Phase 2 ESS IA — M-P2-16 Leave State-Oracle Fix & M-P2-10 Safe Employee Projections", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.user = {
            userId: "u-emp-001",
            id: "u-emp-001",
            tenantId: "t-1",
            email: "sarah.connor@acme.com",
            roles: ["employee"],
            permissions: [],
        };
        state.leaveRequestRecord = null;
        for (const k of Object.keys(state.capturedCalls)) {
            state.capturedCalls[k] = [];
        }
    });
    (0, vitest_1.describe)("M-P2-16: LeaveService.decideApplication enforces 403 before 409", () => {
        (0, vitest_1.it)("returns 403 (not 409) when an unauthorized colleague attempts to decide an already-approved leave", async () => {
            state.leaveRequestRecord = {
                id: "lr-approved-1",
                tenantId: "t-1",
                employeeId: "emp-001",
                leaveTypeId: "lt-cl",
                status: "approved",
                startDate: new Date("2026-12-28T00:00:00Z"),
                endDate: new Date("2026-12-29T00:00:00Z"),
                days: 2,
            };
            await (0, vitest_1.expect)(leave_service_1.LeaveService.decideApplication("t-1", "lr-approved-1", "approve", "u-emp-other", "ok", ["employee"])).rejects.toMatchObject({
                status: 403,
                code: "UNAUTHORIZED_APPROVER",
            });
        });
        (0, vitest_1.it)("returns 403 (not 409) when an employee attempts to self-decide their own already-rejected leave", async () => {
            state.leaveRequestRecord = {
                id: "lr-rejected-1",
                tenantId: "t-1",
                employeeId: "emp-001",
                leaveTypeId: "lt-cl",
                status: "rejected",
                startDate: new Date("2026-12-28T00:00:00Z"),
                endDate: new Date("2026-12-28T00:00:00Z"),
                days: 1,
            };
            await (0, vitest_1.expect)(leave_service_1.LeaveService.decideApplication("t-1", "lr-rejected-1", "approve", "u-emp-001", "self", ["employee"])).rejects.toMatchObject({
                status: 403,
                code: "SELF_APPROVAL_FORBIDDEN",
            });
        });
        (0, vitest_1.it)("still returns 409 INVALID_LEAVE_STATE when an authorized HR admin tries to decide an already-approved leave", async () => {
            state.leaveRequestRecord = {
                id: "lr-approved-2",
                tenantId: "t-1",
                employeeId: "emp-001",
                leaveTypeId: "lt-cl",
                status: "approved",
                startDate: new Date("2026-12-28T00:00:00Z"),
                endDate: new Date("2026-12-29T00:00:00Z"),
                days: 2,
            };
            try {
                await leave_service_1.LeaveService.decideApplication("t-1", "lr-approved-2", "approve", "u-hr-001", "re-approve", ["hr_admin"]);
                vitest_1.expect.fail("Expected LeaveHttpError 409");
            }
            catch (err) {
                (0, vitest_1.expect)(err).toBeInstanceOf(leave_service_1.LeaveHttpError);
                (0, vitest_1.expect)(err.status).toBe(409);
                (0, vitest_1.expect)(err.code).toBe("INVALID_LEAVE_STATE");
            }
        });
    });
    (0, vitest_1.describe)("M-P2-10: Safe minimal Employee projections omit PAN/Aadhaar/Bank/Salary", () => {
        (0, vitest_1.it)("LeaveService.submitApplication projects safe employee fields without PII", async () => {
            vitest_1.vi.spyOn(leave_service_1.LeaveService, "validateDryRun").mockResolvedValueOnce({
                isValid: true,
                warnings: [],
                totalDays: 1,
                isCompOff: false,
                requiresApproval: true,
                breakdown: [],
            });
            const created = await leave_service_1.LeaveService.submitApplication("t-1", "emp-001", {
                leaveTypeId: "lt-cl",
                startDate: "2027-01-12",
                endDate: "2027-01-12",
                reason: "Family errand",
            }, "u-emp-001");
            (0, vitest_1.expect)(state.capturedCalls.leaveCreate[0]?.include?.employee).toEqual({
                select: leave_service_1.LeaveService.SAFE_EMPLOYEE_SELECT,
            });
            assertNoSensitivePii(created.employee);
            (0, vitest_1.expect)(created.employee?.firstName).toBe("Sarah");
            (0, vitest_1.expect)(created.employee?.email).toBe("sarah.connor@acme.com");
        });
        (0, vitest_1.it)("LeaveService.cancelApplication projects safe employee fields without PII", async () => {
            state.leaveRequestRecord = {
                id: "lr-pending-1",
                tenantId: "t-1",
                employeeId: "emp-001",
                leaveTypeId: "lt-cl",
                status: "pending",
                startDate: new Date("2027-01-15T00:00:00Z"),
                endDate: new Date("2027-01-15T00:00:00Z"),
                days: 1,
            };
            vitest_1.vi.spyOn(leave_service_1.LeaveService, "isCompOffLeaveType").mockResolvedValueOnce(false);
            vitest_1.vi.spyOn(leave_service_1.LeaveService, "releaseReservedCompOffLots").mockResolvedValueOnce(undefined);
            const cancelled = await leave_service_1.LeaveService.cancelApplication("t-1", "lr-pending-1", "u-emp-001", "Plans changed");
            const finalLookup = state.capturedCalls.leaveCancelFind[state.capturedCalls.leaveCancelFind.length - 1];
            (0, vitest_1.expect)(finalLookup?.include?.employee).toEqual({
                select: leave_service_1.LeaveService.SAFE_EMPLOYEE_SELECT,
            });
            assertNoSensitivePii(cancelled.employee);
            (0, vitest_1.expect)(cancelled.employee?.employeeCode).toBe("TSV007");
        });
        (0, vitest_1.it)("POST /hr/organization/announcements/:id/acknowledge strips sensitive employee PII", async () => {
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use("/api/hr/organization/announcements", announcements_routes_1.announcementsRouter);
            const res = await makeRequest(app, "POST", "/api/hr/organization/announcements/ann-1/acknowledge", {
                comments: "Read and understood",
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(state.capturedCalls.announcementUpsert[0]?.include?.employee?.select).toBeDefined();
            assertNoSensitivePii(res.body?.acknowledgement?.employee);
            (0, vitest_1.expect)(res.body?.acknowledgement?.employee?.firstName).toBe("Sarah");
        });
        (0, vitest_1.it)("GET /me/recruitment/career strips sensitive employee PII", async () => {
            const app = (0, express_1.default)();
            app.use("/api/me/recruitment", me_recruitment_routes_1.meRecruitmentRouter);
            const res = await makeRequest(app, "GET", "/api/me/recruitment/career");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(state.capturedCalls.careerEmployeeFind[0]?.select).toBeDefined();
            assertNoSensitivePii(res.body?.employee);
            (0, vitest_1.expect)(res.body?.employee?.firstName).toBe("Sarah");
            (0, vitest_1.expect)(res.body?.employee?.email).toBe("sarah.connor@acme.com");
        });
        (0, vitest_1.it)("GET /v1/me/training/certifications strips sensitive employee PII", async () => {
            const app = (0, express_1.default)();
            app.use("/api/v1/me/training", me_training_routes_1.meTrainingRouter);
            const res = await makeRequest(app, "GET", "/api/v1/me/training/certifications");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(Array.isArray(res.body)).toBe(true);
            (0, vitest_1.expect)(res.body.length).toBe(1);
            (0, vitest_1.expect)(state.capturedCalls.certsFindMany[0]?.include?.employee?.select).toBeDefined();
            assertNoSensitivePii(res.body[0]?.employee);
            (0, vitest_1.expect)(res.body[0]?.employee?.firstName).toBe("Sarah");
        });
    });
});
