"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb, mockAuditLog, mockAuditLogMutation, mockAuditRecord, mockOutboxCreate, mockOutboxPublish, mockVcSchedule, } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        settingsStore: new Map(),
        notifications: [],
        failNotifications: false,
        tickets: [],
        assetRequests: [],
        assets: [],
        pips: [],
        exits: [],
        checklistItems: [],
        unreturnedAssignments: [],
        appeals: [],
        socialPosts: [],
        createdMeetings: [],
        trainingCounts: { courses: 3, sessions: 2, trainers: 1, types: 2, totalEnrollments: 0, completedEnrollments: 0 },
    };
    const mockAuditLog = vitest_1.vi.fn(async () => ({}));
    const mockAuditLogMutation = vitest_1.vi.fn(async () => ({}));
    const mockAuditRecord = vitest_1.vi.fn(async () => ({}));
    const mockOutboxCreate = vitest_1.vi.fn(async () => ({}));
    const mockOutboxPublish = vitest_1.vi.fn(async () => ({}));
    const mockVcSchedule = vitest_1.vi.fn(async () => ({ id: "vc-1", providerId: "zoom", joinUrl: "https://zoom.us/j/123" }));
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fnOrArr) => {
            if (Array.isArray(fnOrArr))
                return Promise.all(fnOrArr);
            return fnOrArr(dbOps);
        }),
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const key = where?.key || where?.OR?.[0]?.key || "helpdesk_sla_policies";
                return s.settingsStore.get(`${where?.scopeId || "t-1"}:${key}`) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const k = `${where.scope_scopeId_key.scopeId}:${where.scope_scopeId_key.key}`;
                const existing = s.settingsStore.get(k);
                const next = existing ? { ...existing, ...update } : { id: `set-${Date.now()}`, ...create };
                s.settingsStore.set(k, next);
                return next;
            }),
        },
        notification: {
            create: vitest_1.vi.fn(async ({ data }) => {
                if (s.failNotifications) {
                    throw new Error("Simulated notification DB write failure");
                }
                const row = { id: `notif-${s.notifications.length + 1}`, createdAt: new Date(), ...data };
                s.notifications.push(row);
                return row;
            }),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const id = where?.id;
                const userId = where?.userId || where?.OR?.find((c) => c?.userId)?.userId;
                if (id === "emp-a" || userId === "u-emp-a") {
                    return {
                        id: "emp-a",
                        tenantId: "t-1",
                        userId: "u-emp-a",
                        firstName: "Sarah",
                        lastName: "Connor",
                        employeeCode: "TSV007",
                        email: "sarah@acme.com",
                        departmentId: "dept-1",
                        status: "active",
                    };
                }
                if (id === "emp-b" || userId === "u-emp-b") {
                    return {
                        id: "emp-b",
                        tenantId: "t-1",
                        userId: "u-emp-b",
                        firstName: "Kavya",
                        lastName: "Nair",
                        employeeCode: "TSV008",
                        email: "kavya@acme.com",
                        departmentId: "dept-1",
                        status: "active",
                    };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const ids = where?.id?.in || ["emp-a", "emp-b"];
                return ids.map((id) => ({
                    id,
                    tenantId: "t-1",
                    firstName: id === "emp-a" ? "Sarah" : "Kavya",
                    lastName: id === "emp-a" ? "Connor" : "Nair",
                    position: "Engineer",
                    dateOfBirth: null,
                    joinedAt: new Date("2023-01-01"),
                }));
            }),
        },
        helpdeskTicket: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.tickets.filter((t) => {
                    if (where?.tenantId && t.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && t.employeeId !== where.employeeId)
                        return false;
                    if (where?.category) {
                        if (typeof where.category === "string" && t.category !== where.category)
                            return false;
                        if (where.category?.in && !where.category.in.includes(t.category))
                            return false;
                    }
                    if (where?.priority && t.priority !== where.priority)
                        return false;
                    if (where?.status && t.status !== where.status)
                        return false;
                    return true;
                });
            }),
            findUnique: vitest_1.vi.fn(async ({ where }) => s.tickets.find((t) => t.id === where.id) || null),
            findFirst: vitest_1.vi.fn(async ({ where }) => s.tickets.find((t) => t.id === where.id && t.tenantId === where.tenantId) || null),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.tickets.findIndex((t) => t.id === where.id);
                if (idx === -1)
                    return null;
                s.tickets[idx] = { ...s.tickets[idx], ...data };
                return s.tickets[idx];
            }),
        },
        helpdeskComment: {
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: `cmt-${Date.now()}`,
                createdAt: new Date(),
                ...data,
            })),
        },
        asset: {
            findUnique: vitest_1.vi.fn(async ({ where }) => s.assets.find((a) => a.id === where.id) || null),
            findFirst: vitest_1.vi.fn(async ({ where }) => s.assets.find((a) => a.id === where.id && a.tenantId === where.tenantId) || null),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.assets.findIndex((a) => a.id === where.id);
                if (idx >= 0) {
                    s.assets[idx] = { ...s.assets[idx], ...data, assignedEmployee: { id: "emp-a", userId: "u-emp-a", firstName: "Sarah", lastName: "Connor" } };
                    return s.assets[idx];
                }
                return null;
            }),
        },
        assetAssignment: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "assign-1", ...data })),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const empIds = where?.employeeId?.in;
                if (!empIds)
                    return s.unreturnedAssignments;
                return s.unreturnedAssignments.filter((a) => empIds.includes(a.employeeId));
            }),
        },
        assetActivityLog: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "log-1", ...data })),
        },
        assetRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.assetRequests.find((r) => r.id === where.id && r.tenantId === where.tenantId) || null),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.assetRequests.findIndex((r) => r.id === where.id);
                if (idx === -1)
                    return null;
                s.assetRequests[idx] = { ...s.assetRequests[idx], ...data };
                return s.assetRequests[idx];
            }),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.assetRequests.findIndex((r) => r.id === where.id);
                const [removed] = s.assetRequests.splice(idx, 1);
                return removed;
            }),
        },
        disciplinaryWarning: {
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "warn-1",
                ...data,
                employee: { id: "emp-a", userId: "u-emp-a", firstName: "Sarah", lastName: "Connor" },
            })),
        },
        employeeExit: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.exits.filter((e) => !where?.tenantId || e.tenantId === where.tenantId)),
            findFirst: vitest_1.vi.fn(async ({ where }) => s.exits.find((e) => e.id === where.id && (!where.tenantId || e.tenantId === where.tenantId)) || null),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.exits.findIndex((e) => e.id === where.id);
                const [removed] = s.exits.splice(idx, 1);
                return removed;
            }),
        },
        exitChecklistItem: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.checklistItems.find((i) => i.id === where.id && (!where.exitId || i.exitId === where.exitId)) || null),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.checklistItems.findIndex((i) => i.id === where.id);
                if (idx === -1)
                    return null;
                s.checklistItems[idx] = { ...s.checklistItems[idx], ...data };
                return s.checklistItems[idx];
            }),
            deleteMany: vitest_1.vi.fn(async ({ where }) => {
                const before = s.checklistItems.length;
                s.checklistItems = s.checklistItems.filter((i) => i.exitId !== where.exitId);
                return { count: before - s.checklistItems.length };
            }),
        },
        performanceImprovementPlan: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.pips.find((p) => p.id === where.id && p.tenantId === where.tenantId) || null),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.pips.findIndex((p) => p.id === where.id);
                const [removed] = s.pips.splice(idx, 1);
                return removed;
            }),
        },
        disciplinaryAppeal: {
            findFirst: vitest_1.vi.fn(async ({ where }) => s.appeals.find((a) => a.id === where.id && a.tenantId === where.tenantId) || null),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.appeals.findIndex((a) => a.id === where.id);
                const [removed] = s.appeals.splice(idx, 1);
                return removed;
            }),
        },
        meeting: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `mtg-${s.createdMeetings.length + 1}`,
                    ...data,
                    attendees: (data.attendees?.create || []).map((a, idx) => ({
                        id: `att-${idx + 1}`,
                        ...a,
                        employee: { id: a.employeeId, firstName: "Emp", lastName: a.employeeId, email: `${a.employeeId}@acme.com` },
                    })),
                    organizer: { id: data.organizerId, firstName: "HR", lastName: "Lead", email: "hr@acme.com" },
                    type: null,
                    room: null,
                    notes: [],
                    actionItems: [],
                };
                s.createdMeetings.push(created);
                return created;
            }),
        },
        trainingCourse: { count: vitest_1.vi.fn(async () => s.trainingCounts.courses) },
        trainingSession: { count: vitest_1.vi.fn(async () => s.trainingCounts.sessions) },
        trainer: { count: vitest_1.vi.fn(async () => s.trainingCounts.trainers) },
        trainingTypeMaster: { count: vitest_1.vi.fn(async () => s.trainingCounts.types) },
        courseEnrollment: {
            count: vitest_1.vi.fn(async ({ where }) => where?.status === "completed" ? s.trainingCounts.completedEnrollments : s.trainingCounts.totalEnrollments),
        },
        engagementSurvey: { findMany: vitest_1.vi.fn(async () => []) },
        engagementSurveyResponse: { findMany: vitest_1.vi.fn(async () => []) },
        engagementPoll: { findMany: vitest_1.vi.fn(async () => []) },
        peerKudosTransaction: { findMany: vitest_1.vi.fn(async () => []) },
        rewardCatalogItem: { findMany: vitest_1.vi.fn(async () => []) },
        rewardRedemption: { findMany: vitest_1.vi.fn(async () => []) },
        socialWallPost: {
            findMany: vitest_1.vi.fn(async () => s.socialPosts),
            count: vitest_1.vi.fn(async () => s.socialPosts.length),
            findFirst: vitest_1.vi.fn(async ({ where }) => s.socialPosts.find((p) => p.id === where.id && p.tenantId === where.tenantId) || null),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.socialPosts.findIndex((p) => p.id === where.id);
                const [removed] = s.socialPosts.splice(idx, 1);
                return removed;
            }),
        },
        employeeLifecycleEvent: { create: vitest_1.vi.fn(async ({ data }) => ({ id: "evt-1", ...data })) },
        tenant: { findUnique: vitest_1.vi.fn(async () => ({ id: "t-1", timezone: "Asia/Kolkata" })) },
    };
    return {
        state: s,
        mockDb: dbOps,
        mockAuditLog,
        mockAuditLogMutation,
        mockAuditRecord,
        mockOutboxCreate,
        mockOutboxPublish,
        mockVcSchedule,
    };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../context/tenant-context.js", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        req.tenantId = state.user.tenantId;
        return next();
    },
    requireRole: (...allowed) => (req, res, next) => {
        const roles = (req.user?.roles || []).map((r) => r.toLowerCase());
        if (roles.some((r) => allowed.includes(r)))
            return next();
        return res.status(403).json({ error: "Forbidden" });
    },
    invalidateAuthCache: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../middleware/auth.js", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        req.tenantId = state.user.tenantId;
        return next();
    },
    requireRole: (...allowed) => (req, res, next) => {
        const roles = (req.user?.roles || []).map((r) => r.toLowerCase());
        if (roles.some((r) => allowed.includes(r)))
            return next();
        return res.status(403).json({ error: "Forbidden" });
    },
    invalidateAuthCache: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware.js", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        next();
    },
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireCoreModule: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/addons", () => ({
    requireAddon: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vitest_1.vi.mock("../services/audit.service.js", () => ({
    AuditService: { log: mockAuditLog, logMutation: mockAuditLogMutation, record: mockAuditRecord },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: { createOutboxEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vitest_1.vi.mock("../services/outbox.service.js", () => ({
    OutboxService: { createOutboxEvent: mockOutboxCreate, publish: mockOutboxPublish },
}));
vitest_1.vi.mock("../services/ecosystem/ecosystem-dispatch.service", () => ({
    EcosystemDispatchService: { dispatch: vitest_1.vi.fn(async () => { }) },
}));
vitest_1.vi.mock("../services/ecosystem/calendar-sync.service", () => ({
    CalendarSyncService: {
        upsertLinkedCalendarEvent: vitest_1.vi.fn(async () => { }),
        deleteLinkedCalendarEvent: vitest_1.vi.fn(async () => { }),
    },
}));
vitest_1.vi.mock("../services/video-conferencing/conferencing-orchestrator.service", () => ({
    VideoConferenceOrchestrator: { scheduleMeeting: mockVcSchedule, listMeetings: vitest_1.vi.fn(async () => []) },
}));
vitest_1.vi.mock("../services/video-conferencing/conferencing-orchestrator.service.js", () => ({
    VideoConferenceOrchestrator: { scheduleMeeting: mockVcSchedule, listMeetings: vitest_1.vi.fn(async () => []) },
}));
vitest_1.vi.mock("../services/video-conferencing/conferencing-rbac.service", () => ({
    ConferencingRbacService: {
        extractActor: vitest_1.vi.fn(() => ({ userId: "u-hr", tenantId: "t-1" })),
        hasPermission: vitest_1.vi.fn(() => true),
    },
}));
vitest_1.vi.mock("../services/video-conferencing/conferencing-rbac.service.js", () => ({
    ConferencingRbacService: {
        extractActor: vitest_1.vi.fn(() => ({ userId: "u-hr", tenantId: "t-1" })),
        hasPermission: vitest_1.vi.fn(() => true),
    },
}));
vitest_1.vi.mock("../lib/calendar-auth.js", () => ({
    resolveCalendarActor: vitest_1.vi.fn(async (req) => ({
        userId: req.user?.userId || "u-hr",
        tenantId: req.user?.tenantId || "t-1",
        employeeId: "emp-hr",
        roles: req.user?.roles || ["hr_admin"],
        isAdminOrHrAdmin: (req.user?.roles || []).includes("hr_admin"),
        isExplicitlyDenied: () => false,
        hasPermission: () => (req.user?.roles || []).includes("hr_admin"),
    })),
}));
vitest_1.vi.mock("../lib/calendar-feed-helpers.js", () => ({
    resolveTenantTimezone: vitest_1.vi.fn(async () => "Asia/Kolkata"),
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
    getIO: () => null,
}));
vitest_1.vi.mock("../socket.js", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
    getIO: () => null,
}));
vitest_1.vi.mock("../lib/timezone", () => ({
    resolveTenantTimezone: vitest_1.vi.fn(async () => "Asia/Kolkata"),
    formatDateKeyInTimeZone: vitest_1.vi.fn(() => "2026-12-22"),
    formatTimeHHMMInTimeZone: vitest_1.vi.fn(() => "10:00"),
    combineDateAndTimeInTimeZone: vitest_1.vi.fn((d, t) => new Date(`${d}T${t}:00.000Z`)),
}));
const helpdesk_routes_1 = require("../routes/helpdesk.routes");
const assets_routes_1 = require("../routes/assets.routes");
const hr_lifecycle_routes_1 = require("../routes/hr-lifecycle.routes");
const hr_meetings_routes_1 = require("../routes/hr-meetings.routes");
const engagement_suite_routes_1 = require("../routes/engagement-suite.routes");
const hr_training_routes_1 = require("../routes/hr-training.routes");
const hr_performance_routes_1 = require("../routes/hr-performance.routes");
const masterhrms_suite_bridges_routes_1 = require("../routes/masterhrms-suite-bridges.routes");
function buildApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/helpdesk", helpdesk_routes_1.helpdeskRouter);
    app.use("/api/assets", assets_routes_1.assetsRouter);
    app.use("/api/v1/hr/lifecycle", hr_lifecycle_routes_1.hrLifecycleRouter);
    app.use("/api/v1/hr/meetings", hr_meetings_routes_1.hrMeetingsRouter);
    app.use("/api/hr/engagement", engagement_suite_routes_1.hrEngagementRouter);
    app.use("/api/hr/training", hr_training_routes_1.hrTrainingRouter);
    app.use("/api/v1/hr/performance", hr_performance_routes_1.hrPerformanceRouter);
    app.use("/api/v1/masterhrms-suite", masterhrms_suite_bridges_routes_1.masterhrmsSuiteBridgesRouter);
    return app;
}
async function requestJson(app, method, path, body) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address();
    try {
        const res = await fetch(`http://127.0.0.1:${port}${path}`, {
            method,
            headers: body !== undefined ? { "Content-Type": "application/json" } : {},
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json = null;
        try {
            json = text ? JSON.parse(text) : null;
        }
        catch {
            json = text;
        }
        return { status: res.status, body: json };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
const HR_USER = {
    userId: "u-hr",
    id: "u-hr",
    tenantId: "t-1",
    email: "hr@acme.com",
    roles: ["hr_admin"],
    permissions: ["hrm.helpdesk", "hrm.assets.manage", "hrm.performance.manage", "hrm.disciplinary.manage"],
};
const EMP_USER = {
    userId: "u-emp-a",
    id: "u-emp-a",
    tenantId: "t-1",
    email: "sarah@acme.com",
    roles: ["employee"],
    permissions: [],
};
(0, vitest_1.describe)("Phase 1 HR Talent, Exit, Helpdesk, Reports, Moderation & Audited Deletes", () => {
    const app = buildApp();
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.user = HR_USER;
        state.settingsStore = new Map();
        state.notifications = [];
        state.failNotifications = false;
        state.createdMeetings = [];
        state.tickets = [
            {
                id: "tkt-1",
                tenantId: "t-1",
                employeeId: "emp-a",
                ticketCode: "TICK-1001",
                subject: "TDS deduction question",
                category: "Payroll & Salary",
                priority: "high",
                status: "open",
                assignedAgent: "Finance & Payroll Dept",
                slaHours: 12,
                createdAt: new Date(Date.now() - 2 * 3600000),
                resolvedAt: null,
                employee: { id: "emp-a", userId: "u-emp-a", firstName: "Sarah", lastName: "Connor" },
                comments: [],
            },
            {
                id: "tkt-2",
                tenantId: "t-1",
                employeeId: "emp-a",
                ticketCode: "TICK-1002",
                subject: "VPN issue",
                category: "IT & Hardware",
                priority: "urgent",
                status: "resolved",
                assignedAgent: "IT Support Desk",
                slaHours: 4,
                createdAt: new Date(Date.now() - 10 * 3600000),
                resolvedAt: new Date(Date.now() - 8 * 3600000),
                employee: { id: "emp-a", userId: "u-emp-a", firstName: "Sarah", lastName: "Connor" },
                comments: [{ isStaff: true, authorName: "hr@acme.com", createdAt: new Date(Date.now() - 9 * 3600000) }],
            },
        ];
        state.assets = [
            {
                id: "ast-1",
                tenantId: "t-1",
                assetTag: "LAP-001",
                name: "MacBook Pro 16",
                unit: "pcs",
                totalQuantity: 1,
                availableQuantity: 1,
                status: "available",
            },
        ];
        state.assetRequests = [
            {
                id: "req-1",
                tenantId: "t-1",
                employeeId: "emp-a",
                itemName: "USB-C Dock",
                status: "pending",
                employee: { id: "emp-a", userId: "u-emp-a", firstName: "Sarah", lastName: "Connor" },
            },
        ];
        state.exits = [
            {
                id: "exit-1",
                tenantId: "t-1",
                employeeId: "emp-a",
                exitCode: "EXIT-001",
                exitType: "resignation",
                status: "serving_notice",
                resignationDate: new Date("2026-12-01"),
                lastWorkingDay: new Date("2027-01-30"),
                noticePeriodDays: 60,
                reason: "Career Growth",
                employee: {
                    id: "emp-a",
                    firstName: "Sarah",
                    lastName: "Connor",
                    employeeCode: "TSV007",
                    salary: 80000,
                    department: { id: "dept-1", name: "Engineering" },
                    salaryAssignments: [{ ctcMonthly: 95000 }],
                },
                checklists: [
                    { id: "chk-1", exitId: "exit-1", department: "IT", title: "Return laptop", isCompleted: true },
                    { id: "chk-2", exitId: "exit-1", department: "Finance", title: "Clear advances", isCompleted: false },
                ],
            },
            {
                id: "exit-withdrawn",
                tenantId: "t-1",
                employeeId: "emp-a",
                exitCode: "EXIT-WDR",
                exitType: "resignation",
                status: "withdrawn",
                checklists: [],
            },
            {
                id: "exit-completed",
                tenantId: "t-1",
                employeeId: "emp-a",
                exitCode: "EXIT-DONE",
                exitType: "resignation",
                status: "completed",
                checklists: [],
            },
        ];
        state.checklistItems = [
            { id: "chk-1", exitId: "exit-1", department: "IT", title: "Return laptop", isCompleted: false },
        ];
        state.unreturnedAssignments = [
            { id: "asgn-9", employeeId: "emp-a", asset: { id: "ast-1", name: "MacBook Pro 16", assetTag: "LAP-001" } },
        ];
        state.pips = [{ id: "pip-1", tenantId: "t-1", employeeId: "emp-a", status: "active", reason: "Delivery SLA" }];
        state.appeals = [{ id: "app-1", tenantId: "t-1", warningId: "warn-1", employeeId: "emp-a", status: "submitted", reason: "Disputed" }];
        state.socialPosts = [
            {
                id: "post-1",
                tenantId: "t-1",
                authorEmployeeId: "emp-a",
                postType: "update",
                content: "Shipped the new release!",
                likesCount: 3,
                isPinned: false,
                createdAt: new Date(),
                author: { id: "emp-a", firstName: "Sarah", lastName: "Connor", employeeCode: "TSV007" },
            },
        ];
        state.trainingCounts = { courses: 3, sessions: 2, trainers: 1, types: 2, totalEnrollments: 0, completedEnrollments: 0 };
    });
    // 1. M-P1-01: DB-Backed Helpdesk SLA Policies & Live Stats
    (0, vitest_1.it)("M-P1-01: enforces HR RBAC on Helpdesk SLA CRUD with group 'helpdesk_sla' and computes live stats", async () => {
        // Employee can GET read-only policies, but CANNOT POST/PUT/DELETE
        state.user = EMP_USER;
        const getEmp = await requestJson(app, "GET", "/api/helpdesk/sla-policies");
        (0, vitest_1.expect)(getEmp.status).toBe(200);
        (0, vitest_1.expect)(getEmp.body.policies.length).toBeGreaterThanOrEqual(4);
        const postEmp = await requestJson(app, "POST", "/api/helpdesk/sla-policies", {
            key: "payroll",
            priority: "Payroll Urgent",
            resolutionHours: 6,
        });
        (0, vitest_1.expect)(postEmp.status).toBe(403);
        // HR Admin creates, updates, and deletes SLA policy stored in tenant Setting group="helpdesk_sla"
        state.user = HR_USER;
        const postHr = await requestJson(app, "POST", "/api/helpdesk/sla-policies", {
            key: "payroll",
            priority: "Payroll Urgent",
            responseHours: 1,
            resolutionHours: 6,
        });
        (0, vitest_1.expect)(postHr.status).toBe(201);
        const createdId = postHr.body.policy.id;
        const storedSetting = state.settingsStore.get("t-1:helpdesk_sla_policies");
        (0, vitest_1.expect)(storedSetting.group).toBe("helpdesk_sla");
        const putHr = await requestJson(app, "PUT", `/api/helpdesk/sla-policies/${createdId}`, {
            resolutionHours: 8,
        });
        (0, vitest_1.expect)(putHr.status).toBe(200);
        (0, vitest_1.expect)(putHr.body.policy.resolutionHours).toBe(8);
        const delHr = await requestJson(app, "DELETE", `/api/helpdesk/sla-policies/${createdId}`);
        (0, vitest_1.expect)(delHr.status).toBe(200);
        (0, vitest_1.expect)(delHr.body.deletedId).toBe(createdId);
        // Live Helpdesk stats computed from real tickets (no fake hardcoded agents)
        const statsRes = await requestJson(app, "GET", "/api/helpdesk/stats");
        (0, vitest_1.expect)(statsRes.status).toBe(200);
        (0, vitest_1.expect)(statsRes.body.totalTickets).toBe(2);
        (0, vitest_1.expect)(statsRes.body.openCount).toBe(1);
        (0, vitest_1.expect)(statsRes.body.resolvedCount).toBe(1);
        (0, vitest_1.expect)(statsRes.body.breachedCount).toBe(0);
        (0, vitest_1.expect)(statsRes.body.slaCompliance).toBe(100);
        (0, vitest_1.expect)(statsRes.body.agentWorkload.some((a) => a.agent === "Finance & Payroll Dept")).toBe(true);
        (0, vitest_1.expect)(JSON.stringify(statsRes.body)).not.toContain("Siddharth Verma");
        // Desk filter returns Payroll tickets only
        const payrollTickets = await requestJson(app, "GET", "/api/helpdesk/tickets?desk=payroll");
        (0, vitest_1.expect)(payrollTickets.status).toBe(200);
        (0, vitest_1.expect)(payrollTickets.body).toHaveLength(1);
        (0, vitest_1.expect)(payrollTickets.body[0].ticketCode).toBe("TICK-1001");
    });
    // 2. M-P1-12: HR Meetings attendeeIds persistence across in-person and online modes
    (0, vitest_1.it)("M-P1-12: persists MeetingAttendee rows for both in-person and online meetings", async () => {
        const inPersonRes = await requestJson(app, "POST", "/api/v1/hr/meetings", {
            title: "Quarterly Town Hall",
            organizerId: "emp-a",
            mode: "in_person",
            meetingDate: "2026-12-28",
            startTime: "10:00",
            endTime: "11:00",
            attendeeIds: ["emp-a", "emp-b"],
        });
        (0, vitest_1.expect)(inPersonRes.status).toBe(201);
        (0, vitest_1.expect)(state.createdMeetings[0].attendees).toHaveLength(2);
        (0, vitest_1.expect)(state.createdMeetings[0].attendees.map((a) => a.employeeId)).toEqual(["emp-a", "emp-b"]);
        const onlineRes = await requestJson(app, "POST", "/api/v1/hr/meetings", {
            title: "Remote Engineering Sync",
            organizerId: "emp-a",
            mode: "online",
            providerId: "zoom",
            meetingDate: "2026-12-29",
            startTime: "14:00",
            endTime: "15:00",
            attendeeIds: ["emp-b"],
        });
        (0, vitest_1.expect)(onlineRes.status).toBe(201);
        (0, vitest_1.expect)(state.createdMeetings[1].attendees).toHaveLength(1);
        (0, vitest_1.expect)(state.createdMeetings[1].attendees[0].employeeId).toBe("emp-b");
    });
    // 3. M-P1-18: Real In-App HR Lifecycle Notifications (5 triggers + fail-safe)
    (0, vitest_1.it)("M-P1-18: emits in-app Notification rows to employee userId across assets, warnings, exits, and helpdesk safely", async () => {
        // 1) Asset Assignment
        const assignRes = await requestJson(app, "POST", "/api/assets/ast-1/assign", {
            targetType: "employee",
            employeeId: "emp-a",
            quantity: 1,
        });
        (0, vitest_1.expect)(assignRes.status).toBe(200);
        (0, vitest_1.expect)(state.notifications.some((n) => n.userId === "u-emp-a" && n.linkTo === "/me/assets")).toBe(true);
        // 2) Asset Request Review (with adminNotes)
        const reviewRes = await requestJson(app, "POST", "/api/assets/requests/req-1/review", {
            status: "rejected",
            adminNotes: "Out of budget for Q4",
        });
        (0, vitest_1.expect)(reviewRes.status).toBe(200);
        const reqNotif = state.notifications.find((n) => n.linkTo === "/me/assets/requests");
        (0, vitest_1.expect)(reqNotif).toBeTruthy();
        (0, vitest_1.expect)(reqNotif.body).toContain("Out of budget for Q4");
        // 3) Disciplinary Warning Issuance
        const warnRes = await requestJson(app, "POST", "/api/v1/hr/lifecycle/warnings", {
            employeeId: "emp-a",
            subject: "Attendance Tardiness Notice",
            severity: "Written",
            warningDate: "2026-12-22",
            description: "Three consecutive late arrivals.",
        });
        (0, vitest_1.expect)(warnRes.status).toBe(201);
        (0, vitest_1.expect)(state.notifications.some((n) => n.userId === "u-emp-a" && n.linkTo === "/me/lifecycle/warnings")).toBe(true);
        // 4) Exit Clearance Sign-off
        const chkRes = await requestJson(app, "PUT", "/api/v1/hr/lifecycle/exits/exit-1/checklist/chk-1", {
            isCompleted: true,
        });
        (0, vitest_1.expect)(chkRes.status).toBe(200);
        (0, vitest_1.expect)(state.notifications.some((n) => n.userId === "u-emp-a" && n.linkTo === "/me/lifecycle/exit")).toBe(true);
        // 5) Helpdesk Reply & Resolution
        const replyRes = await requestJson(app, "POST", "/api/helpdesk/tickets/tkt-1/comments", {
            message: "Payroll team verified your 80C exemption.",
            isStaff: true,
        });
        (0, vitest_1.expect)(replyRes.status).toBe(201);
        (0, vitest_1.expect)(state.notifications.some((n) => n.userId === "u-emp-a" && n.linkTo === "/me/helpdesk" && n.body.includes("80C"))).toBe(true);
        const resolveRes = await requestJson(app, "PUT", "/api/helpdesk/tickets/tkt-1/status", {
            status: "resolved",
            resolutionNotes: "Adjusted in December payroll run.",
        });
        (0, vitest_1.expect)(resolveRes.status).toBe(200);
        (0, vitest_1.expect)(state.notifications.some((n) => n.userId === "u-emp-a" && n.linkTo === "/me/helpdesk" && n.body.includes("Adjusted in December"))).toBe(true);
        // Fail-safe check: notification DB error must NEVER break primary HR mutation
        state.failNotifications = true;
        const safeWarn = await requestJson(app, "POST", "/api/v1/hr/lifecycle/warnings", {
            employeeId: "emp-a",
            subject: "Fail-safe test warning",
            severity: "Verbal",
            warningDate: "2026-12-22",
        });
        (0, vitest_1.expect)(safeWarn.status).toBe(201);
    });
    // 4. M-P1-19: Unified Exit Hub enrichment
    (0, vitest_1.it)("M-P1-19: enriches canonical GET /api/v1/hr/lifecycle/exits with department clearance summary, unreturned assets, and salary", async () => {
        const res = await requestJson(app, "GET", "/api/v1/hr/lifecycle/exits");
        (0, vitest_1.expect)(res.status).toBe(200);
        const exit1 = res.body.find((e) => e.id === "exit-1");
        (0, vitest_1.expect)(exit1).toBeTruthy();
        (0, vitest_1.expect)(exit1.unreturnedAssetsCount).toBe(1);
        (0, vitest_1.expect)(exit1.unreturnedAssets[0].assetTag).toBe("LAP-001");
        (0, vitest_1.expect)(exit1.currentMonthlySalary).toBe(95000);
        (0, vitest_1.expect)(exit1.clearanceSummary.total).toBe(2);
        (0, vitest_1.expect)(exit1.clearanceSummary.completed).toBe(1);
        (0, vitest_1.expect)(exit1.clearanceSummary.progressPct).toBe(50);
        (0, vitest_1.expect)(exit1.clearanceSummary.byDepartment).toEqual(vitest_1.expect.arrayContaining([
            vitest_1.expect.objectContaining({ department: "IT", total: 1, completed: 1, isCleared: true }),
            vitest_1.expect.objectContaining({ department: "Finance", total: 1, completed: 0, isCleared: false }),
        ]));
    });
    // 5. M-P1-20: Real Training Overview Completion Rate (0% at 0 enrollments, not hardcoded 88)
    (0, vitest_1.it)("M-P1-20: computes real completionRate (0% when 0 enrollments, exact ratio when enrollments exist)", async () => {
        state.trainingCounts = { courses: 2, sessions: 1, trainers: 1, types: 1, totalEnrollments: 0, completedEnrollments: 0 };
        const zeroRes = await requestJson(app, "GET", "/api/hr/training/overview");
        (0, vitest_1.expect)(zeroRes.status).toBe(200);
        (0, vitest_1.expect)(zeroRes.body.completionRate).toBe(0);
        (0, vitest_1.expect)(zeroRes.body.employeesEnrolled).toBe(0);
        state.trainingCounts = { courses: 2, sessions: 1, trainers: 1, types: 1, totalEnrollments: 5, completedEnrollments: 2 };
        const realRes = await requestJson(app, "GET", "/api/hr/training/overview");
        (0, vitest_1.expect)(realRes.status).toBe(200);
        (0, vitest_1.expect)(realRes.body.completionRate).toBe(40);
        (0, vitest_1.expect)(realRes.body.completedEnrollments).toBe(2);
    });
    // 6. M-P1-21: HR Social Wall Visibility & Moderation
    (0, vitest_1.it)("M-P1-21: surfaces Social Wall posts in HR overview and provides HR-guarded GET/DELETE moderation endpoints", async () => {
        const overview = await requestJson(app, "GET", "/api/hr/engagement/overview");
        (0, vitest_1.expect)(overview.status).toBe(200);
        (0, vitest_1.expect)(overview.body.socialPosts).toHaveLength(1);
        (0, vitest_1.expect)(overview.body.stats.socialPostsCount).toBe(1);
        // Plain employee blocked from HR moderation endpoints
        state.user = EMP_USER;
        const empDel = await requestJson(app, "DELETE", "/api/hr/engagement/posts/post-1");
        (0, vitest_1.expect)(empDel.status).toBe(403);
        // HR Admin lists & deletes post with audit logging
        state.user = HR_USER;
        const listRes = await requestJson(app, "GET", "/api/hr/engagement/posts");
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(listRes.body.posts).toHaveLength(1);
        const delRes = await requestJson(app, "DELETE", "/api/hr/engagement/posts/post-1");
        (0, vitest_1.expect)(delRes.status).toBe(200);
        (0, vitest_1.expect)(delRes.body.deletedId).toBe("post-1");
        (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({ action: "engagement.social_post.deleted", entityId: "post-1" }));
    });
    // 7. M-P1-28: Audited HR Delete Endpoints (PIP, Exits, Disciplinary Appeals, Asset Requests)
    (0, vitest_1.it)("M-P1-28: enforces RBAC and audit logging across PIP, Exit, Appeal, and Asset Request deletes", async () => {
        // Plain employee blocked across all 4 endpoints
        state.user = EMP_USER;
        (0, vitest_1.expect)((await requestJson(app, "DELETE", "/api/v1/hr/performance/pip/pip-1")).status).toBe(403);
        (0, vitest_1.expect)((await requestJson(app, "DELETE", "/api/v1/hr/lifecycle/exits/exit-withdrawn")).status).toBe(403);
        (0, vitest_1.expect)((await requestJson(app, "DELETE", "/api/v1/masterhrms-suite/disciplinary/appeals/app-1")).status).toBe(403);
        (0, vitest_1.expect)((await requestJson(app, "DELETE", "/api/assets/requests/req-1")).status).toBe(403);
        // HR Admin deletes cleanly with AuditService logging
        state.user = HR_USER;
        const delPip = await requestJson(app, "DELETE", "/api/v1/hr/performance/pip/pip-1");
        (0, vitest_1.expect)(delPip.status).toBe(200);
        (0, vitest_1.expect)(delPip.body.deletedId).toBe("pip-1");
        // Finalized exit cannot be deleted
        const delCompletedExit = await requestJson(app, "DELETE", "/api/v1/hr/lifecycle/exits/exit-completed");
        (0, vitest_1.expect)(delCompletedExit.status).toBe(400);
        (0, vitest_1.expect)(delCompletedExit.body.code).toBe("EXIT_NOT_DELETABLE");
        // Withdrawn exit CAN be deleted
        const delWithdrawnExit = await requestJson(app, "DELETE", "/api/v1/hr/lifecycle/exits/exit-withdrawn");
        (0, vitest_1.expect)(delWithdrawnExit.status).toBe(200);
        (0, vitest_1.expect)(delWithdrawnExit.body.deletedId).toBe("exit-withdrawn");
        const delAppeal = await requestJson(app, "DELETE", "/api/v1/masterhrms-suite/disciplinary/appeals/app-1");
        (0, vitest_1.expect)(delAppeal.status).toBe(200);
        (0, vitest_1.expect)(delAppeal.body.deletedId).toBe("app-1");
        const delAssetReq = await requestJson(app, "DELETE", "/api/assets/requests/req-1");
        (0, vitest_1.expect)(delAssetReq.status).toBe(200);
        (0, vitest_1.expect)(delAssetReq.body.deletedId).toBe("req-1");
        const auditedActions = mockAuditLogMutation.mock.calls.map((c) => c[0]?.action);
        (0, vitest_1.expect)(auditedActions).toEqual(vitest_1.expect.arrayContaining([
            "performance.pip.deleted",
            "lifecycle.exit.deleted",
            "disciplinary.appeal.deleted",
            "asset.request.deleted",
        ]));
    });
});
