"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb } = vitest_1.vi.hoisted(() => {
    const s = {
        user: {
            userId: "u-emp-001",
            id: "u-emp-001",
            tenantId: "t-1",
            email: "sarah.connor@acme.com",
            roles: ["employee"],
            permissions: ["hrm.attendance.view"],
        },
        approvalRequests: [],
        leaveRequests: [],
        holidays: [],
        branches: [],
        warnings: [],
        complaints: [],
        compOffConfigs: [],
        encashmentConfigs: [],
        awards: [],
        lastHolidayWhere: null,
    };
    const matchHolidayFilter = (h, clause) => {
        if (!clause || typeof clause !== "object")
            return true;
        if (Array.isArray(clause.AND)) {
            return clause.AND.every((c) => matchHolidayFilter(h, c));
        }
        if (Array.isArray(clause.OR)) {
            return clause.OR.some((c) => matchHolidayFilter(h, c));
        }
        for (const [key, cond] of Object.entries(clause)) {
            if (key === "AND" || key === "OR")
                continue;
            const val = h[key];
            if (cond && typeof cond === "object" && !Array.isArray(cond)) {
                if ("contains" in cond) {
                    const needle = String(cond.contains || "").toLowerCase();
                    if (!String(val || "").toLowerCase().includes(needle))
                        return false;
                }
                else if ("equals" in cond) {
                    if (String(val || "").toLowerCase() !== String(cond.equals || "").toLowerCase()) {
                        return false;
                    }
                }
                else if ("has" in cond) {
                    if (!Array.isArray(val) || !val.includes(cond.has))
                        return false;
                }
                else if ("isEmpty" in cond) {
                    const isEmpty = !Array.isArray(val) || val.length === 0;
                    if (isEmpty !== Boolean(cond.isEmpty))
                        return false;
                }
            }
            else {
                if (val !== cond)
                    return false;
            }
        }
        return true;
    };
    const dbOps = {
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.userId === "u-emp-001" || where?.id === "emp-001") {
                    return {
                        id: "emp-001",
                        tenantId: "t-1",
                        userId: "u-emp-001",
                        firstName: "Sarah",
                        lastName: "Connor",
                        email: "sarah.connor@acme.com",
                        employeeCode: "TSV007",
                        position: "Frontend Developer",
                        departmentId: "dept-1",
                        branchId: "br-chn",
                        status: "active",
                        department: { id: "dept-1", name: "Engineering" },
                    };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id?.in) {
                    return where.id.in.map((id) => ({
                        id,
                        firstName: "Devon",
                        lastName: "Lane",
                        employeeCode: "TSV002",
                    }));
                }
                return [];
            }),
        },
        approvalRequest: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                if (where?.requesterId === s.user?.userId) {
                    return s.approvalRequests;
                }
                return [];
            }),
        },
        leaveRequest: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.leaveRequests.filter((l) => l.tenantId === where?.tenantId && l.employeeId === where?.employeeId);
            }),
        },
        holiday: {
            findMany: vitest_1.vi.fn(async ({ where, skip = 0, take = 50, orderBy }) => {
                s.lastHolidayWhere = where;
                let list = s.holidays.filter((h) => matchHolidayFilter(h, where));
                if (orderBy && typeof orderBy === "object") {
                    const [field, dir] = Object.entries(orderBy)[0] || [];
                    if (field) {
                        list = [...list].sort((a, b) => {
                            const av = a[field] instanceof Date ? a[field].getTime() : String(a[field] || "");
                            const bv = b[field] instanceof Date ? b[field].getTime() : String(b[field] || "");
                            if (av < bv)
                                return dir === "desc" ? 1 : -1;
                            if (av > bv)
                                return dir === "desc" ? -1 : 1;
                            return 0;
                        });
                    }
                }
                return list.slice(skip, skip + take);
            }),
            count: vitest_1.vi.fn(async ({ where }) => {
                return s.holidays.filter((h) => matchHolidayFilter(h, where)).length;
            }),
        },
        branch: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.branches.filter((b) => b.tenantId === where?.tenantId);
            }),
        },
        disciplinaryWarning: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.warnings.filter((w) => w.tenantId === where?.tenantId && w.employeeId === where?.employeeId);
            }),
        },
        employeeComplaint: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.complaints.filter((c) => c.tenantId === where?.tenantId && c.complainantId === where?.complainantId);
            }),
        },
        compOffConfig: {
            findMany: vitest_1.vi.fn(async () => s.compOffConfigs),
        },
        leaveEncashmentConfig: {
            findMany: vitest_1.vi.fn(async () => s.encashmentConfigs),
        },
        employeeAwardCertificate: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        award: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.awards.find((a) => a.id === where?.id &&
                    a.tenantId === where?.tenantId &&
                    a.employeeId === where?.employeeId) || null);
            }),
        },
        tenant: {
            findUnique: vitest_1.vi.fn(async () => ({ id: "t-1", name: "TSV Global Solutions Pvt Ltd" })),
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
vitest_1.vi.mock("../middleware/employee-context.middleware", () => ({
    requireEmployee: (req, _res, next) => {
        req.employee = {
            id: "emp-001",
            tenantId: "t-1",
            userId: "u-emp-001",
            firstName: "Sarah",
            lastName: "Connor",
            email: "sarah.connor@acme.com",
            employeeCode: "TSV007",
            departmentId: "dept-1",
            branchId: "br-chn",
        };
        next();
    },
}));
vitest_1.vi.mock("../lib/data-scope", () => ({
    resolveUserSecurityContext: vitest_1.vi.fn(async () => ({
        userId: state.user?.userId || "u-emp-001",
        tenantId: "t-1",
        roles: state.user?.roles || ["employee"],
        permissions: state.user?.permissions || [],
    })),
    buildDataScopePrismaFilter: vitest_1.vi.fn(() => ({})),
}));
vitest_1.vi.mock("../lib/allowed-actions", () => ({
    attachAllowedActions: (_entity, items) => (items || []).map((i) => ({ ...i, allowedActions: ["view"] })),
}));
const employee_self_service_routes_1 = require("../routes/employee-self-service.routes");
const organization_routes_1 = require("../routes/organization.routes");
const me_lifecycle_routes_1 = require("../routes/me-lifecycle.routes");
function buildApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/me", employee_self_service_routes_1.employeeSelfServiceRouter);
    app.use("/api/hr/organization", organization_routes_1.organizationRouter);
    app.use("/api/me/lifecycle", me_lifecycle_routes_1.meLifecycleRouter);
    return app;
}
function requestRaw(app, method, path) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                return reject(new Error("Invalid server address"));
            }
            const req = http_1.default.request({ hostname: "127.0.0.1", port: addr.port, path, method }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                    server.close(() => {
                        resolve({
                            status: res.statusCode || 0,
                            headers: res.headers,
                            body: Buffer.concat(chunks),
                        });
                    });
                });
            });
            req.on("error", (err) => {
                server.close(() => reject(err));
            });
            req.end();
        });
    });
}
async function requestJson(app, method, path) {
    const res = await requestRaw(app, method, path);
    return {
        status: res.status,
        body: JSON.parse(res.body.toString("utf8")),
    };
}
(0, vitest_1.describe)("Phase 1 ESS Polish — Approvals, Holidays, Lifecycle & Award Certificates", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.user = {
            userId: "u-emp-001",
            id: "u-emp-001",
            tenantId: "t-1",
            email: "sarah.connor@acme.com",
            roles: ["employee"],
            permissions: ["hrm.attendance.view"],
        };
        state.approvalRequests = [
            {
                id: "appr-1",
                tenantId: "t-1",
                requesterId: "u-emp-001",
                entityType: "AWARD_NOMINATION",
                entityId: "nom-1",
                status: "PENDING",
                createdAt: new Date("2026-12-20T09:00:00Z"),
                workflow: { name: "Award Nomination" },
                actions: [],
            },
        ];
        state.leaveRequests = [
            {
                id: "lr-2027-01",
                tenantId: "t-1",
                employeeId: "emp-001",
                status: "approved",
                days: 2,
                startDate: new Date("2027-01-04T00:00:00Z"),
                endDate: new Date("2027-01-05T00:00:00Z"),
                reason: "New Year family travel",
                createdAt: new Date("2026-12-22T10:00:00Z"),
                leaveType: { id: "lt-al", name: "Annual Leave", color: "#10B981" },
            },
        ];
        state.branches = [
            { id: "br-chn", tenantId: "t-1", name: "Chennai HQ" },
            { id: "br-blr", tenantId: "t-1", name: "Bengaluru Tech Park" },
        ];
        state.holidays = [
            {
                id: "hol-1",
                tenantId: "t-1",
                name: "Christmas",
                date: new Date("2026-12-25T00:00:00Z"),
                type: "National Holiday",
                year: 2026,
                description: "Year-end national holiday",
                branchIds: ["br-chn"],
                status: "active",
                createdAt: new Date("2026-01-01T00:00:00Z"),
            },
            {
                id: "hol-2",
                tenantId: "t-1",
                name: "Pongal",
                date: new Date("2026-01-14T00:00:00Z"),
                type: "Religious",
                year: 2026,
                description: "Tamil harvest festival",
                branchIds: ["br-chn"],
                status: "active",
                createdAt: new Date("2026-01-01T00:00:00Z"),
            },
            {
                id: "hol-3",
                tenantId: "t-1",
                name: "Karnataka Rajyotsava",
                date: new Date("2026-11-01T00:00:00Z"),
                type: "Regional",
                year: 2026,
                description: "Bengaluru regional holiday",
                branchIds: ["br-blr"],
                status: "active",
                createdAt: new Date("2026-01-01T00:00:00Z"),
            },
            {
                id: "hol-4",
                tenantId: "t-1",
                name: "New Year Day",
                date: new Date("2027-01-01T00:00:00Z"),
                type: "Public Holiday",
                year: 2027,
                description: "Company-wide holiday",
                branchIds: [],
                status: "active",
                createdAt: new Date("2026-12-01T00:00:00Z"),
            },
        ];
        state.warnings = [
            {
                id: "warn-1",
                tenantId: "t-1",
                employeeId: "emp-001",
                subject: "Late attendance compliance",
                severity: "written",
                warningDate: new Date("2026-12-15T00:00:00Z"),
                description: "Please adhere to core shift hours.",
                status: "issued",
                acknowledgedAt: null,
                employeeResponse: null,
                warningType: { id: "wt-1", name: "Attendance Notice" },
                employee: {
                    id: "emp-001",
                    firstName: "Sarah",
                    lastName: "Connor",
                    employeeCode: "TSV007",
                    position: "Frontend Developer",
                    department: { id: "dept-1", name: "Engineering" },
                },
            },
        ];
        state.complaints = [
            {
                id: "cmp-named",
                tenantId: "t-1",
                complainantId: "emp-001",
                ticketCode: "CMP-1001",
                isAnonymous: false,
                accusedEmployeeId: "emp-002",
                category: "Workplace Conduct",
                severity: "medium",
                incidentDate: new Date("2026-12-18T00:00:00Z"),
                subject: "Equipment allocation delay",
                description: "Monitor request pending for 3 weeks",
                status: "submitted",
                actionTaken: null,
                resolutionNotes: null,
                resolvedAt: null,
                createdAt: new Date("2026-12-18T12:00:00Z"),
            },
            {
                id: "cmp-anon",
                tenantId: "t-1",
                complainantId: "emp-001",
                ticketCode: "CMP-1002",
                isAnonymous: true,
                accusedEmployeeId: null,
                category: "Policy Violation",
                severity: "high",
                incidentDate: new Date("2026-12-19T00:00:00Z"),
                subject: "Confidential report",
                description: "Reported anonymously",
                status: "submitted",
                actionTaken: null,
                resolutionNotes: null,
                resolvedAt: null,
                createdAt: new Date("2026-12-19T12:00:00Z"),
            },
        ];
        state.compOffConfigs = [];
        state.encashmentConfigs = [];
        state.awards = [
            {
                id: "awd-1",
                tenantId: "t-1",
                employeeId: "emp-001",
                certificateNo: "AWD-2026-NKW83",
                awardDate: new Date("2026-12-20T00:00:00Z"),
                presentedBy: "VP Engineering",
                description: "Exceptional delivery on Q4 production reliability.",
                giftItem: "Star Performer",
                awardType: { id: "at-1", name: "Star Performer Award" },
                employee: {
                    id: "emp-001",
                    firstName: "Sarah",
                    lastName: "Connor",
                    employeeCode: "TSV007",
                    position: "Frontend Developer",
                    department: { name: "Engineering" },
                },
            },
        ];
    });
    (0, vitest_1.it)("M-P1-13: GET /api/v1/me/approvals includes employee LeaveRequest rows inside submitted", async () => {
        const app = buildApp();
        const res = await requestJson(app, "GET", "/api/v1/me/approvals");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(Array.isArray(res.body.submitted)).toBe(true);
        (0, vitest_1.expect)(res.body.submitted.length).toBe(2);
        const leaveItem = res.body.submitted.find((item) => item.type === "leave");
        (0, vitest_1.expect)(leaveItem).toBeDefined();
        (0, vitest_1.expect)(leaveItem.entityId).toBe("lr-2027-01");
        (0, vitest_1.expect)(leaveItem.title).toContain("Annual Leave");
        (0, vitest_1.expect)(leaveItem.days).toBe(2);
        (0, vitest_1.expect)(leaveItem.status).toBe("APPROVED");
        (0, vitest_1.expect)(leaveItem.createdAt).toBeTruthy();
        // Sorted newest first (leave created Dec 22 before nomination created Dec 20)
        (0, vitest_1.expect)(res.body.submitted[0].type).toBe("leave");
        (0, vitest_1.expect)(res.body.submitted[1].entityType).toBe("AWARD_NOMINATION");
    });
    (0, vitest_1.it)("M-P1-14: GET /api/hr/organization/holidays filters by search, branchId, type, year & pagination and resolves branch.name", async () => {
        const app = buildApp();
        // 1. Combined search + branchId + year filter (must not clobber OR clauses)
        const filtered = await requestJson(app, "GET", "/api/hr/organization/holidays?year=2026&branchId=br-chn&search=Christmas");
        (0, vitest_1.expect)(filtered.status).toBe(200);
        (0, vitest_1.expect)(filtered.body.total).toBe(1);
        (0, vitest_1.expect)(filtered.body.data).toHaveLength(1);
        (0, vitest_1.expect)(filtered.body.data[0].name).toBe("Christmas");
        (0, vitest_1.expect)(filtered.body.data[0].branch).toEqual({ id: "br-chn", name: "Chennai HQ" });
        (0, vitest_1.expect)(filtered.body.data[0].branchName).toBe("Chennai HQ");
        (0, vitest_1.expect)(filtered.body.data[0].branchNames).toEqual(["Chennai HQ"]);
        // 2. Non-matching search returns 0 results (not a no-op!)
        const noMatch = await requestJson(app, "GET", "/api/hr/organization/holidays?year=2026&search=ZZZZ_NO_MATCH_999");
        (0, vitest_1.expect)(noMatch.status).toBe(200);
        (0, vitest_1.expect)(noMatch.body.total).toBe(0);
        (0, vitest_1.expect)(noMatch.body.data).toHaveLength(0);
        // 3. Type filter + pagination
        const typeRes = await requestJson(app, "GET", "/api/hr/organization/holidays?year=2026&type=Religious&page=1&limit=1");
        (0, vitest_1.expect)(typeRes.status).toBe(200);
        (0, vitest_1.expect)(typeRes.body.total).toBe(1);
        (0, vitest_1.expect)(typeRes.body.data[0].name).toBe("Pongal");
        (0, vitest_1.expect)(typeRes.body.page).toBe(1);
        (0, vitest_1.expect)(typeRes.body.limit).toBe(1);
        // 4. All-branches holiday (empty branchIds) resolves cleanly to "All Branches"
        const year2027 = await requestJson(app, "GET", "/api/hr/organization/holidays?year=2027");
        (0, vitest_1.expect)(year2027.status).toBe(200);
        (0, vitest_1.expect)(year2027.body.data).toHaveLength(1);
        (0, vitest_1.expect)(year2027.body.data[0].branchName).toBe("All Branches");
    });
    (0, vitest_1.it)("M-P1-14: GET /api/v1/me/organization/holidays applies server-side search/type/year and resolves branch names", async () => {
        const app = buildApp();
        const miss = await requestJson(app, "GET", "/api/v1/me/organization/holidays?year=2026&search=NON_EXISTENT_HOLIDAY");
        (0, vitest_1.expect)(miss.status).toBe(200);
        (0, vitest_1.expect)(miss.body.data).toHaveLength(0);
        (0, vitest_1.expect)(miss.body.total).toBe(0);
        const hit = await requestJson(app, "GET", "/api/v1/me/organization/holidays?year=2026&type=National");
        (0, vitest_1.expect)(hit.status).toBe(200);
        (0, vitest_1.expect)(hit.body.data).toHaveLength(1);
        (0, vitest_1.expect)(hit.body.data[0].name).toBe("Christmas");
        (0, vitest_1.expect)(hit.body.data[0].branchName).toBe("Chennai HQ");
        (0, vitest_1.expect)(hit.body.data[0].branch).toEqual({ id: "br-chn", name: "Chennai HQ" });
    });
    (0, vitest_1.it)("M-P1-14: GET /api/v1/me/leave/encashment-compoff/policy-status reports disabled Comp-Off clearly", async () => {
        const app = buildApp();
        const res = await requestJson(app, "GET", "/api/v1/me/leave/encashment-compoff/policy-status");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.compOffEnabled).toBe(false);
        (0, vitest_1.expect)(res.body.compOffEssAllowed).toBe(false);
        (0, vitest_1.expect)(res.body.compOffReason).toContain("disabled");
    });
    (0, vitest_1.it)("M-P1-15: GET /api/me/lifecycle/warnings includes employee details (no 'Unknown')", async () => {
        const app = buildApp();
        const res = await requestJson(app, "GET", "/api/me/lifecycle/warnings");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(Array.isArray(res.body)).toBe(true);
        (0, vitest_1.expect)(res.body).toHaveLength(1);
        (0, vitest_1.expect)(res.body[0].employee).toBeDefined();
        (0, vitest_1.expect)(res.body[0].employee.firstName).toBe("Sarah");
        (0, vitest_1.expect)(res.body[0].employee.lastName).toBe("Connor");
        (0, vitest_1.expect)(res.body[0].employee.employeeCode).toBe("TSV007");
        (0, vitest_1.expect)(res.body[0].employeeName).toBe("Sarah Connor");
    });
    (0, vitest_1.it)("M-P1-15: GET /api/me/lifecycle/complaints accurately distinguishes named vs anonymous complaints", async () => {
        const app = buildApp();
        const res = await requestJson(app, "GET", "/api/me/lifecycle/complaints");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body).toHaveLength(2);
        const named = res.body.find((c) => c.id === "cmp-named");
        (0, vitest_1.expect)(named.isAnonymous).toBe(false);
        (0, vitest_1.expect)(named.complainantName).toBe("Sarah Connor");
        (0, vitest_1.expect)(named.againstEmployeeName).toBe("Devon Lane");
        const anon = res.body.find((c) => c.id === "cmp-anon");
        (0, vitest_1.expect)(anon.isAnonymous).toBe(true);
        (0, vitest_1.expect)(anon.complainantName).toBe("Anonymous");
    });
    (0, vitest_1.it)("M-P1-16: GET /api/v1/me/awards/:id/certificate/download streams a valid PDF dynamically instead of 404", async () => {
        const app = buildApp();
        const res = await requestRaw(app, "GET", "/api/v1/me/awards/awd-1/certificate/download");
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(String(res.headers["content-type"] || "")).toContain("application/pdf");
        (0, vitest_1.expect)(res.body.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    });
});
