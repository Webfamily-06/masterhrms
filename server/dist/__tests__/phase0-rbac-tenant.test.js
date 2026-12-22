"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockPrisma, mockRevokeAllSessions, mockInvalidateAuthCache } = vitest_1.vi.hoisted(() => {
    let activeUser = null;
    const settingStore = new Map();
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (fn) => fn(dbOps)),
        $queryRaw: vitest_1.vi.fn(async () => [{ "?column?": 1 }]),
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.userId === "u-emp")
                    return { id: "emp-1", userId: "u-emp", email: "emp@acme.com", departmentId: "dept-1" };
                if (where?.userId === "u-peer")
                    return { id: "emp-2", userId: "u-peer", email: "peer@acme.com", departmentId: "dept-1" };
                if (where?.userId === "u-mgr")
                    return { id: "emp-mgr", userId: "u-mgr", email: "mgr@acme.com", departmentId: "dept-1" };
                return null;
            }),
            findMany: vitest_1.vi.fn(async (args) => {
                // Return strictly selected fields when select is used, or full fake PII if select is missing
                const fullRow = {
                    id: "emp-1",
                    employeeCode: "TSV007",
                    firstName: "Sarah",
                    lastName: "Connor",
                    email: "sarah@acme.com",
                    position: "Engineer",
                    status: "active",
                    departmentId: "dept-1",
                    branchId: "br-1",
                    designationId: "des-1",
                    department: { id: "dept-1", name: "Engineering" },
                    shiftRosters: [],
                    attendance: [],
                    // Sensitive PII fields that MUST be stripped by select allowlist:
                    salary: 85000,
                    bankAccount: "6383408443",
                    bankIfsc: "ICIC0000009",
                    pan: "ABCDE1234F",
                    aadhaar: "123412341234",
                    uan: "123456789102",
                    esiNumber: "XXXXXX4455",
                };
                if (args?.select) {
                    const out = {};
                    for (const k of Object.keys(args.select)) {
                        if (args.select[k])
                            out[k] = fullRow[k];
                    }
                    return [out];
                }
                return [fullRow];
            }),
            count: vitest_1.vi.fn(async () => 13),
            aggregate: vitest_1.vi.fn(async () => ({ _sum: { salary: 500000 }, _count: { id: 13 } })),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        department: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => [{ id: "dept-1", name: "Engineering", status: "active" }]),
            count: vitest_1.vi.fn(async () => 5),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "dept-new", ...data })),
        },
        branch: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => [{ id: "br-1", name: "HQ", status: "active" }]),
            count: vitest_1.vi.fn(async () => 2),
            delete: vitest_1.vi.fn(async () => ({ id: "br-1" })),
        },
        holiday: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => [{ id: "hol-1", name: "Christmas", status: "active" }]),
            count: vitest_1.vi.fn(async () => 1),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "hol-new", ...data })),
        },
        holidayType: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 0),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "ht-new", ...data })),
        },
        leaveRequest: {
            count: vitest_1.vi.fn(async () => 4),
        },
        expenseClaim: {
            count: vitest_1.vi.fn(async () => 2),
        },
        attendance: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        payrollRun: {
            count: vitest_1.vi.fn(async () => 3),
            findFirst: vitest_1.vi.fn(async () => null),
        },
        companyDocument: {
            count: vitest_1.vi.fn(async () => 5),
        },
        storedDocument: {
            count: vitest_1.vi.fn(async () => 7),
        },
        // Intentionally omit `hrDocument` to prove GET /data-summary NEVER touches prisma.hrDocument!
        auditLog: {
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 0),
            create: vitest_1.vi.fn(async () => ({ id: "aud-1" })),
        },
        outboxEvent: {
            create: vitest_1.vi.fn(async () => ({ id: "out-1" })),
        },
        shiftDefinition: {
            findMany: vitest_1.vi.fn(async () => []),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "shift-1", ...data })),
        },
        shiftSwapRequest: {
            findUnique: vitest_1.vi.fn(async ({ where }) => where?.id === "swap-1"
                ? {
                    id: "swap-1",
                    tenantId: "t1",
                    requesterEmployeeId: "emp-1",
                    targetEmployeeId: "emp-2",
                    shiftDate: new Date("2026-12-25"),
                    reason: "Family event",
                    status: "pending_peer",
                }
                : null),
            update: vitest_1.vi.fn(async ({ where, data }) => ({
                id: where.id,
                tenantId: "t1",
                requesterEmployeeId: "emp-1",
                targetEmployeeId: "emp-2",
                status: data.status,
            })),
        },
        platformSupportTicket: {
            count: vitest_1.vi.fn(async () => 1),
            findMany: vitest_1.vi.fn(async () => [{ id: "tic-1", tenantId: "t1", subject: "Secret Admin Ticket", messages: [] }]),
            findFirst: vitest_1.vi.fn(async ({ where }) => where?.id === "tic-1" ? { id: "tic-1", tenantId: "t1", status: "open", subject: "Secret Admin Ticket", messages: [] } : null),
            groupBy: vitest_1.vi.fn(async () => []),
        },
        platformTicketMessage: {
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "msg-1", ...data })),
        },
        settingAudit: {
            count: vitest_1.vi.fn(async () => 1),
            findMany: vitest_1.vi.fn(async () => [
                { id: "sa-1", createdAt: new Date(), key: "email.smtp_host", oldValueMasked: "a", newValueMasked: "b", changedBy: "u-admin" },
            ]),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
                return settingStore.get(k) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const prefix = `${where?.scope}:${where?.scopeId}:`;
                const rows = [];
                for (const [k, v] of settingStore.entries()) {
                    if (k.startsWith(prefix))
                        rows.push(v);
                }
                return rows;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const keyObj = where?.scope_scopeId_key;
                const k = `${keyObj.scope}:${keyObj.scopeId}:${keyObj.key}`;
                const next = settingStore.has(k) ? { ...settingStore.get(k), ...update, key: keyObj.key } : { ...create };
                settingStore.set(k, next);
                return next;
            }),
            deleteMany: vitest_1.vi.fn(async ({ where }) => {
                const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
                const deleted = settingStore.delete(k) ? 1 : 0;
                return { count: deleted };
            }),
        },
        profile: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.userId === "u-fin" && where?.tenantId === "t1") {
                    return {
                        id: "prof-fin",
                        userId: "u-fin",
                        tenantId: "t1",
                        fullName: "Finance Lead",
                        email: "finance@acme.com",
                        user: {
                            id: "u-fin",
                            email: "finance@acme.com",
                            roles: [{ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" }],
                        },
                    };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "prof-fin",
                    userId: "u-fin",
                    tenantId: "t1",
                    fullName: "Finance Lead",
                    email: "finance@acme.com",
                    user: {
                        id: "u-fin",
                        email: "finance@acme.com",
                        roles: [{ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" }],
                        employees: [{ id: "emp-fin", status: "active" }],
                        workspaceRoleAssignments: [
                            {
                                roleId: "role-fin",
                                role: { id: "role-fin", name: "Finance Manager", description: "Finance", isActive: true },
                            },
                        ],
                    },
                },
            ]),
            update: vitest_1.vi.fn(async ({ data }) => data),
        },
        userRole: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            findFirst: vitest_1.vi.fn(async () => ({ id: "ur-1", userId: "u-fin", tenantId: "t1", role: "manager" })),
            create: vitest_1.vi.fn(async ({ data }) => data),
        },
        userRoleAssignment: {
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            findUnique: vitest_1.vi.fn(async () => ({
                userId: "u-fin",
                tenantId: "t1",
                roleId: "role-fin",
                role: { id: "role-fin", name: "Finance Manager", isActive: true },
            })),
            upsert: vitest_1.vi.fn(async ({ create }) => create),
        },
        subscriptionPlan: {
            findUnique: vitest_1.vi.fn(async ({ where }) => where?.id === "plan-pro"
                ? {
                    id: "plan-pro",
                    name: "Pro Plan",
                    pricingModel: "fixed",
                    priceMonthly: 1000,
                    priceAnnual: 10000,
                    maxEmployees: 100,
                    maxUsers: 100,
                    storageLimitGb: 50,
                }
                : null),
        },
        tenantSubscription: {
            findFirst: vitest_1.vi.fn(async () => ({
                id: "sub-1",
                tenantId: "t1",
                planId: "plan-starter",
                status: "active",
                billingCycle: "monthly",
                expiresAt: new Date(Date.now() + 86400_000),
            })),
            update: vitest_1.vi.fn(async ({ data }) => ({ id: "sub-1", ...data })),
        },
        billingInvoice: {
            count: vitest_1.vi.fn(async () => 1),
            findMany: vitest_1.vi.fn(async () => [{ id: "inv-1", invoiceNo: "SUB-INV-2026-0001", amount: 10000, status: "open" }]),
            findFirst: vitest_1.vi.fn(async () => ({ id: "inv-1", tenantId: "t1", invoiceNo: "SUB-INV-2026-0001", amount: 10000, status: "open" })),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "inv-new", ...data })),
            update: vitest_1.vi.fn(async ({ data }) => ({ id: "inv-1", ...data })),
        },
        biometricDevice: {
            findMany: vitest_1.vi.fn(async () => [{ id: "dev-1", deviceName: "Main Lobby", status: "online" }]),
            count: vitest_1.vi.fn(async () => 1),
        },
        tenant: {
            findUnique: vitest_1.vi.fn(async () => ({ id: "t1", name: "Acme Corp", slug: "acme", timezone: "Asia/Kolkata" })),
            update: vitest_1.vi.fn(async ({ data }) => ({ id: "t1", ...data })),
        },
        warehouse: {
            findFirst: vitest_1.vi.fn(async () => ({ id: "wh-1" })),
            update: vitest_1.vi.fn(async ({ data }) => ({ id: "wh-1", ...data })),
        },
        zoomMeeting: {
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "zm-1",
                    tenantId: "t1",
                    topic: "Weekly HR Sync",
                    startDate: new Date("2026-12-23"),
                    startTime: "10:00",
                    durationMinutes: 30,
                    status: "scheduled",
                    attendeeIds: ["emp-1"],
                    hostName: "HR Admin",
                    hostEmail: "hr@acme.com",
                },
            ]),
        },
        fileTeamMember: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        mediaFile: {
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 0),
        },
        cashRegister: { count: vitest_1.vi.fn(async () => 0) },
        registerShift: { count: vitest_1.vi.fn(async () => 0) },
    };
    return {
        state: {
            setUser(u) {
                activeUser = u;
            },
            getUser() {
                return activeUser;
            },
            clearSettings() {
                settingStore.clear();
            },
            settingStore,
        },
        mockPrisma: dbOps,
        mockRevokeAllSessions: vitest_1.vi.fn(async () => { }),
        mockInvalidateAuthCache: vitest_1.vi.fn(),
    };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vitest_1.vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockPrisma }));
vitest_1.vi.mock("../middleware/auth", () => ({
    WORKSPACE_USER_ACCESS_GROUP: "user_access",
    buildWorkspaceUserDisabledKey: (userId) => `user_disabled:${userId}`,
    isWorkspaceUserDisabled: async (tenantId, userId) => {
        const row = state.settingStore.get(`TENANT:${tenantId}:user_disabled:${userId}`);
        return Boolean(row?.valueJson?.disabled);
    },
    invalidateAuthCache: mockInvalidateAuthCache,
    requireAuth: (req, res, next) => {
        const u = state.getUser();
        if (!u)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = u;
        req.tenantId = u.tenantId;
        next();
    },
    requirePermission: () => (_req, _res, next) => next(),
    requireRole: (...roles) => (req, res, next) => {
        const u = req.user;
        if (!u || !u.roles?.some((r) => roles.includes(r))) {
            return res.status(403).json({ error: "Forbidden" });
        }
        next();
    },
    requireSuperAdmin: (req, res, next) => {
        if (req.user?.roles?.includes("super_admin"))
            return next();
        return res.status(403).json({ error: "Forbidden" });
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireCoreModule: () => (_req, _res, next) => next(),
    requireEntitlement: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
    checkTenantEntitlement: vitest_1.vi.fn(async () => ({ entitled: true })),
}));
vitest_1.vi.mock("../services/device-session.service", () => ({
    createDeviceSession: vitest_1.vi.fn(async () => ({ id: "sess-1" })),
    revokeAllSessions: mockRevokeAllSessions,
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        log: vitest_1.vi.fn(async () => ({})),
        logMutation: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: { createOutboxEvent: vitest_1.vi.fn(async () => ({})) },
}));
vitest_1.vi.mock("../services/integration-hub.service", () => ({
    SUPPORTED_CONNECTORS: {
        razorpay: { entitlementKey: "razorpay-gateway" },
        tally: { entitlementKey: "tally-importer" },
    },
    IntegrationHubService: {
        getConnectorConfig: vitest_1.vi.fn(async () => ({ status: "connected", config: { secretKey: "sec_123" } })),
        getConnectorsStatus: vitest_1.vi.fn(async () => []),
        disconnectConnector: vitest_1.vi.fn(async () => ({ status: "disconnected" })),
        verifyWebhookSignature: vitest_1.vi.fn(() => ({ valid: false, error: "Invalid webhook signature" })),
    },
}));
vitest_1.vi.mock("../services/files/certificate-folder.service", () => ({
    CertificateFolderService: {
        ensureCertificatesFolders: vitest_1.vi.fn(async () => ({})),
        isCertificatesSystemFolder: vitest_1.vi.fn(() => false),
    },
}));
vitest_1.vi.mock("../services/settings/settings.service", () => ({
    normalizeScopeId: (_scope, id) => id || "GLOBAL",
    encryptSecret: (s) => s,
    SettingsService: {
        getGroup: vitest_1.vi.fn(async () => ({ values: {}, sources: {} })),
        getGroupsBatch: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../services/branding/branding-resolver.service", () => ({
    resolveBranding: vitest_1.vi.fn(async () => ({ appName: "MasterHRMS", locale: { defaultCurrency: "INR", currencySymbol: "₹" } })),
}));
vitest_1.vi.mock("../services/company-profile/company-profile.service", () => ({
    CompanyProfileService: { upsertProfile: vitest_1.vi.fn(async () => ({})) },
}));
vitest_1.vi.mock("../modules/activity-logs/activity-logs.service", () => ({
    ActivityLogsService: {
        listActivityLogs: vitest_1.vi.fn(async () => ({ items: [{ id: "act-1" }], pagination: { total: 1 } })),
    },
}));
vitest_1.vi.mock("../lib/allowed-actions", () => ({
    attachAllowedActions: (_entity, data) => data,
}));
vitest_1.vi.mock("../lib/data-scope", () => ({
    resolveUserSecurityContext: vitest_1.vi.fn(async () => ({ scope: "tenant" })),
    buildDataScopePrismaFilter: vitest_1.vi.fn(() => ({})),
}));
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const shifts_routes_1 = require("../routes/shifts.routes");
const workspace_routes_1 = require("../routes/workspace.routes");
const integration_routes_1 = require("../routes/integration.routes");
const platform_support_routes_1 = require("../routes/platform-support.routes");
const activity_logs_routes_1 = require("../modules/activity-logs/activity-logs.routes");
const settings_routes_1 = require("../routes/settings.routes");
const billing_routes_1 = require("../routes/billing.routes");
const dashboard_routes_1 = require("../routes/dashboard.routes");
const biometric_routes_1 = require("../routes/biometric.routes");
const organization_routes_1 = require("../routes/organization.routes");
const hr_zoom_meetings_routes_1 = require("../routes/hr-zoom-meetings.routes");
const files_service_1 = require("../services/files/files.service");
const tenant_models_config_1 = require("../config/tenant-models.config");
const sanitize_error_1 = require("../lib/sanitize-error");
async function reqJson(app, method, path, body) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    try {
        const res = await new Promise((resolve, reject) => {
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (r) => {
                let text = "";
                r.setEncoding("utf8");
                r.on("data", (chunk) => (text += chunk));
                r.on("end", () => resolve({ status: r.statusCode || 0, text }));
            });
            req.on("error", reject);
            if (payload)
                req.write(payload);
            req.end();
        });
        let parsed = res.text;
        try {
            parsed = JSON.parse(res.text);
        }
        catch {
            // keep raw text
        }
        return { status: res.status, body: parsed };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
const PLAIN_EMPLOYEE = {
    userId: "u-emp",
    id: "u-emp",
    email: "emp@acme.com",
    tenantId: "t1",
    roles: ["employee"],
    workspaceRole: "Employee",
    permissions: [
        "hrm.dashboard.view",
        "hrm.attendance.view",
        "hrm.attendance.create",
        "hrm.attendance.clock_in",
        "hrm.attendance.clock_out",
        "hrm.shifts.view",
        "me.dashboard.view",
    ],
};
const TARGET_PEER_EMPLOYEE = {
    userId: "u-peer",
    id: "u-peer",
    email: "peer@acme.com",
    tenantId: "t1",
    roles: ["employee"],
    workspaceRole: "Employee",
    permissions: ["hrm.attendance.view", "hrm.shifts.view"],
};
const TENANT_ADMIN = {
    userId: "u-ta",
    id: "u-ta",
    email: "company@acme.com",
    tenantId: "t1",
    roles: ["tenant_admin", "workspace_admin"],
    workspaceRole: "Workspace Admin",
    permissions: ["*"],
};
const HR_ADMIN = {
    userId: "u-hr",
    id: "u-hr",
    email: "hr@acme.com",
    tenantId: "t1",
    roles: ["hr_admin", "hr_manager"],
    workspaceRole: "HR Manager",
    permissions: ["hrm.attendances.manage_all", "hrm.shifts.manage", "hrm.organization.manage"],
};
function createTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use(sanitize_error_1.apiErrorSanitizerMiddleware);
    app.use("/api/shifts", shifts_routes_1.shiftsRouter);
    app.use("/api/workspace", workspace_routes_1.workspaceRouter);
    app.use("/api/integrations", integration_routes_1.integrationRouter);
    app.use("/api/support/platform", platform_support_routes_1.platformSupportRouter);
    app.use("/api/activity-logs", activity_logs_routes_1.activityLogsRouter);
    app.use("/api/v1/settings", settings_routes_1.settingsRouter);
    app.use("/api/billing", billing_routes_1.billingRouter);
    app.use("/api/dashboard", dashboard_routes_1.dashboardRouter);
    app.use("/api/biometric", biometric_routes_1.biometricRouter);
    app.use("/api/hr/organization", organization_routes_1.organizationRouter);
    app.use("/api/hr/zoom-meetings", hr_zoom_meetings_routes_1.hrZoomMeetingsRouter);
    return app;
}
(0, vitest_1.describe)("Phase 0 RBAC, Tenant Isolation, Billing & Error Sanitizer Regressions", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.clearSettings();
        state.setUser(null);
    });
    // -------------------------------------------------------------------------
    // M-P0-01: HR RBAC prefix escalation & Shifts PII / Self-Swap fixes
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-01: hr-rbac.middleware & shifts.routes", () => {
        (0, vitest_1.it)("blocks hrm.attendance.view / hrm.shifts.view from escalating into admin/manage permissions", () => {
            const empPerms = PLAIN_EMPLOYEE.permissions;
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(empPerms, ["hrm.attendance"])).toBe(false);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(empPerms, ["hrm.shifts"])).toBe(false);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(empPerms, ["hrm.shifts.manage", "shifts.manage"])).toBe(false);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.isHrOrAdminUser)({ user: PLAIN_EMPLOYEE }, ["hrm.shifts", "hrm.attendance", "shifts.manage"])).toBe(false);
            // Legitimate admin roles & explicit manage/write/wildcard permissions still pass
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(["hrm.shifts.manage"], ["hrm.shifts.manage"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(["hrm.attendances.manage_all"], ["hrm.attendance"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(["hrm.attendance.write"], ["hrm.attendance"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(["hrm.*"], ["hrm.shifts.manage"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.hasAdminPermissionGrant)(["*"], ["hrm.shifts.manage"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.isHrOrAdminUser)({ user: HR_ADMIN }, ["hrm.shifts.manage"])).toBe(true);
            (0, vitest_1.expect)((0, hr_rbac_middleware_1.isHrOrAdminUser)({ user: TENANT_ADMIN }, ["hrm.shifts.manage"])).toBe(true);
        });
        (0, vitest_1.it)("returns 403 for plain employee on POST /api/shifts (never bypasses into 400 validation)", async () => {
            const app = createTestApp();
            state.setUser(PLAIN_EMPLOYEE);
            const res = await reqJson(app, "POST", "/api/shifts", { name: "" });
            (0, vitest_1.expect)(res.status).toBe(403);
            (0, vitest_1.expect)(res.body.code).toBe("HR_ROLE_REQUIRED");
        });
        (0, vitest_1.it)("strips salary/bank/PAN/Aadhaar/UAN/ESI from GET /api/shifts/roster and scopes non-HR caller to self", async () => {
            const app = createTestApp();
            state.setUser(PLAIN_EMPLOYEE);
            const res = await reqJson(app, "GET", "/api/shifts/roster");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(Array.isArray(res.body)).toBe(true);
            (0, vitest_1.expect)(res.body.length).toBe(1);
            const row = res.body[0];
            (0, vitest_1.expect)(row.salary).toBeUndefined();
            (0, vitest_1.expect)(row.bankAccount).toBeUndefined();
            (0, vitest_1.expect)(row.bankIfsc).toBeUndefined();
            (0, vitest_1.expect)(row.pan).toBeUndefined();
            (0, vitest_1.expect)(row.aadhaar).toBeUndefined();
            (0, vitest_1.expect)(row.uan).toBeUndefined();
            (0, vitest_1.expect)(row.esiNumber).toBeUndefined();
            // Verify Prisma query scoped employee to caller's own ID
            const callArgs = mockPrisma.employee.findMany.mock.calls[0][0];
            (0, vitest_1.expect)(callArgs.where.id).toBe("emp-1");
        });
        (0, vitest_1.it)("forbids requester from peer-actioning their own outgoing shift swap, but allows target peer", async () => {
            const app = createTestApp();
            // Outgoing requester tries to self-decline/accept -> 403
            state.setUser(PLAIN_EMPLOYEE);
            const selfRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "decline" });
            (0, vitest_1.expect)(selfRes.status).toBe(403);
            (0, vitest_1.expect)(selfRes.body.code).toBe("SELF_SWAP_PEER_ACTION_FORBIDDEN");
            // Even if requester also had manager role, self peer-action is forbidden
            state.setUser({ ...PLAIN_EMPLOYEE, roles: ["manager"] });
            const selfMgrRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "accept" });
            (0, vitest_1.expect)(selfMgrRes.status).toBe(403);
            (0, vitest_1.expect)(selfMgrRes.body.code).toBe("SELF_SWAP_PEER_ACTION_FORBIDDEN");
            // Actual target peer succeeds
            state.setUser(TARGET_PEER_EMPLOYEE);
            const peerRes = await reqJson(app, "PUT", "/api/shifts/swaps/swap-1/peer-action", { action: "accept" });
            (0, vitest_1.expect)(peerRes.status).toBe(200);
            (0, vitest_1.expect)(peerRes.body.success).toBe(true);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-03: Tenant Admin RBAC Lockdown across all 8 routers
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-03: Tenant Admin RBAC lockdown (403 for employee, 200 for tenant_admin)", () => {
        (0, vitest_1.it)("denies plain employee with 403 on all protected tenant-admin endpoints", async () => {
            const app = createTestApp();
            state.setUser(PLAIN_EMPLOYEE);
            const blockedProbes = [
                ["POST", "/api/workspace/onboarding", { orgName: "Hacked Corp" }],
                ["GET", "/api/workspace/data-summary"],
                ["GET", "/api/workspace/data-export"],
                ["GET", "/api/workspace/billing/invoices"],
                ["GET", "/api/workspace/integrations/status"],
                ["GET", "/api/workspace/email-templates"],
                ["GET", "/api/integrations/status"],
                ["GET", "/api/integrations/razorpay/config"],
                ["POST", "/api/integrations/razorpay/disconnect", {}],
                ["GET", "/api/support/platform/tickets"],
                ["GET", "/api/support/platform/tickets/tic-1"],
                ["POST", "/api/support/platform/tickets/tic-1/messages", { message: "Spoofed tenant admin reply" }],
                ["GET", "/api/activity-logs"],
                ["GET", "/api/v1/settings/changes"],
                ["GET", "/api/v1/settings/system-health"],
                ["GET", "/api/billing/invoices"],
                ["GET", "/api/billing/invoices/inv-1/download"],
                ["POST", "/api/billing/change-plan", { planId: "plan-pro", billingCycle: "annual" }],
                ["POST", "/api/billing/retry/inv-1", {}],
                ["GET", "/api/dashboard/hrm-hub"],
                ["GET", "/api/dashboard/hrm"],
                ["GET", "/api/dashboard/tenant"],
                ["GET", "/api/biometric/devices"],
                ["GET", "/api/biometric/cloud-config"],
            ];
            for (const [method, url, body] of blockedProbes) {
                const res = await reqJson(app, method, url, body);
                (0, vitest_1.expect)(res.status, `Expected 403 on ${method} ${url}, got ${res.status}`).toBe(403);
            }
            // Ensure platform ticket message was NEVER written by plain employee
            (0, vitest_1.expect)(mockPrisma.platformTicketMessage.create).not.toHaveBeenCalled();
        });
        (0, vitest_1.it)("allows tenant_admin / workspace_admin on protected endpoints and preserves signed webhook + safe employee reads", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/workspace/onboarding", { orgName: "Acme Corp" })).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/integrations/status")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/support/platform/tickets")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/activity-logs")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/settings/changes")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/dashboard/hrm-hub")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/biometric/devices")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/biometric/cloud-config")).status).toBe(200);
            // Inbound webhook is NOT blocked with 403 RBAC (reaches cryptographic signature check -> 401)
            state.setUser(PLAIN_EMPLOYEE);
            const webhookRes = await reqJson(app, "POST", "/api/integrations/razorpay/webhook", { event: "payment.captured" });
            (0, vitest_1.expect)(webhookRes.status).toBe(401);
            // Safe self-read endpoints remain accessible to employees for WorkspaceShell
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/holidays")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/settings/effective")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/settings/USER/user")).status).toBe(200);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-04: Organization master-data write lockdown
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-04: organization.routes & master-data.blueprint", () => {
        (0, vitest_1.it)("blocks plain employee with 403 on all organization write/delete endpoints while preserving GET reads", async () => {
            const app = createTestApp();
            state.setUser(PLAIN_EMPLOYEE);
            // Must fail with 403 BEFORE holidayDateNormalizer validation ("Holiday title is required")!
            const holidayPost = await reqJson(app, "POST", "/api/hr/organization/holidays", { name: "" });
            (0, vitest_1.expect)(holidayPost.status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/hr/organization/departments", { name: "Rogue" })).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "DELETE", "/api/hr/organization/branches/br-1")).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/hr/organization/branches/bulk-delete", { ids: ["br-1"] })).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/hr/organization/holiday-types", { name: "Fake" })).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/hr/organization/manager-change-request", { employeeId: "emp-1" })).status).toBe(403);
            // GET reads still work for employees
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/hr/organization/holidays")).status).toBe(200);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/hr/organization/departments")).status).toBe(200);
            // HR Admin reaches holiday validation (400, not 403)
            state.setUser(HR_ADMIN);
            const hrHolidayPost = await reqJson(app, "POST", "/api/hr/organization/holidays", { name: "" });
            (0, vitest_1.expect)(hrHolidayPost.status).toBe(400);
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-09: Files view=my isolation
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-09: FilesService view=my folder scoping", () => {
        (0, vitest_1.it)("never includes blanket { isFolder: true, parentId } in view=my Prisma query", async () => {
            await files_service_1.FilesService.listFiles({
                tenantId: "t1",
                userId: "u-emp",
                userRoles: ["employee"],
                view: "my",
                parentId: null,
            });
            const findCall = mockPrisma.mediaFile.findMany.mock.calls[0][0];
            const serializedWhere = JSON.stringify(findCall.where);
            (0, vitest_1.expect)(serializedWhere).not.toContain('"isFolder":true,"parentId"');
            (0, vitest_1.expect)(serializedWhere).not.toContain('"ownerType":null');
            (0, vitest_1.expect)(serializedWhere).toContain('"ownerType":{"not":"SYSTEM"}');
            (0, vitest_1.expect)(serializedWhere).toContain('"ownerId":"u-emp"');
            (0, vitest_1.expect)(serializedWhere).toContain('"sharedWith":"u-emp"');
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-17: Disable/Re-enable user without wiping Finance Manager role
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-17: Workspace user disable/re-enable preserves RBAC role assignment", () => {
        (0, vitest_1.it)("sets durable disabled flag and revokes sessions WITHOUT calling userRoleAssignment.deleteMany()", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            // 1. Disable Finance Manager
            const disableRes = await reqJson(app, "PUT", "/api/workspace/users/u-fin", { loginStatus: "disabled" });
            (0, vitest_1.expect)(disableRes.status).toBe(200);
            (0, vitest_1.expect)(mockPrisma.userRoleAssignment.deleteMany).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockPrisma.userRole.deleteMany).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockRevokeAllSessions).toHaveBeenCalledWith("u-fin");
            // GET /users shows loginStatus: "disabled" while preserving assignedRole = Finance Manager
            const listWhileDisabled = await reqJson(app, "GET", "/api/workspace/users");
            (0, vitest_1.expect)(listWhileDisabled.status).toBe(200);
            (0, vitest_1.expect)(listWhileDisabled.body[0].loginStatus).toBe("disabled");
            (0, vitest_1.expect)(listWhileDisabled.body[0].assignedRole?.name).toBe("Finance Manager");
            // 2. Re-enable Finance Manager -> role intact, never demoted to employee
            const enableRes = await reqJson(app, "PUT", "/api/workspace/users/u-fin", { loginStatus: "enabled" });
            (0, vitest_1.expect)(enableRes.status).toBe(200);
            (0, vitest_1.expect)(mockPrisma.userRole.create).not.toHaveBeenCalled();
            const listAfterEnable = await reqJson(app, "GET", "/api/workspace/users");
            (0, vitest_1.expect)(listAfterEnable.status).toBe(200);
            (0, vitest_1.expect)(listAfterEnable.body[0].loginStatus).toBe("enabled");
            (0, vitest_1.expect)(listAfterEnable.body[0].assignedRole?.name).toBe("Finance Manager");
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-18: Annual billing change-plan duration/billingCycle handling
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-18: POST /api/billing/change-plan duration & billingCycle parity", () => {
        (0, vitest_1.it)("resolves both duration and billingCycle and rejects invalid or conflicting values", () => {
            (0, vitest_1.expect)((0, billing_routes_1.resolveAndValidateChangePlanDuration)({ billingCycle: "annual" })).toEqual({ ok: true, durationKey: "1_year" });
            (0, vitest_1.expect)((0, billing_routes_1.resolveAndValidateChangePlanDuration)({ duration: "1_year" })).toEqual({ ok: true, durationKey: "1_year" });
            (0, vitest_1.expect)((0, billing_routes_1.resolveAndValidateChangePlanDuration)({ duration: "1_year", billingCycle: "annual" })).toEqual({
                ok: true,
                durationKey: "1_year",
            });
            (0, vitest_1.expect)((0, billing_routes_1.resolveAndValidateChangePlanDuration)({ duration: "1_month", billingCycle: "annual" }).ok).toBe(false);
            (0, vitest_1.expect)((0, billing_routes_1.resolveAndValidateChangePlanDuration)({ billingCycle: "weekly" }).ok).toBe(false);
        });
        (0, vitest_1.it)("bills annual plan (1_year) when tenant_admin or workspace_admin sends billingCycle: 'annual'", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "POST", "/api/billing/change-plan", {
                planId: "plan-pro",
                billingCycle: "annual",
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            const createArgs = mockPrisma.billingInvoice.create.mock.calls[0][0];
            (0, vitest_1.expect)(createArgs.data.billingCycle).toBe("annual");
            (0, vitest_1.expect)(createArgs.data.amount).toBe(10000);
            // Also verify workspace_admin with canonical duration: "1_year" + billingCycle: "annual"
            state.setUser({
                ...TENANT_ADMIN,
                roles: ["workspace_admin"],
                workspaceRole: "Workspace Admin",
            });
            const wsRes = await reqJson(app, "POST", "/api/billing/change-plan", {
                planId: "plan-pro",
                duration: "1_year",
                billingCycle: "annual",
            });
            (0, vitest_1.expect)(wsRes.status).toBe(201);
            // Conflicting params return 400
            const conflictRes = await reqJson(app, "POST", "/api/billing/change-plan", {
                planId: "plan-pro",
                duration: "1_month",
                billingCycle: "annual",
            });
            (0, vitest_1.expect)(conflictRes.status).toBe(400);
            (0, vitest_1.expect)(conflictRes.body.code).toBe("CONFLICTING_BILLING_CYCLE");
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-22: GET /api/workspace/data-summary uses valid Prisma models
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-22: GET /api/workspace/data-summary", () => {
        (0, vitest_1.it)("returns 200 with combined CompanyDocument + StoredDocument count without touching prisma.hrDocument", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "GET", "/api/workspace/data-summary");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.success).toBe(true);
            (0, vitest_1.expect)(res.body.counts.employees).toBe(13);
            (0, vitest_1.expect)(res.body.counts.documents).toBe(12); // 5 CompanyDocument + 7 StoredDocument
        });
    });
    // -------------------------------------------------------------------------
    // M-P0-23: ZoomMeeting registered in tenant-models.config.ts
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P0-23: ZoomMeeting tenant model classification & route", () => {
        (0, vitest_1.it)("classifies ZoomMeeting as DIRECT_TENANT with zero conflicts and serves GET /api/hr/zoom-meetings", async () => {
            (0, vitest_1.expect)(tenant_models_config_1.DIRECT_TENANT_MODELS.has("ZoomMeeting")).toBe(true);
            (0, vitest_1.expect)((0, tenant_models_config_1.getModelClassification)("ZoomMeeting")).toBe("DIRECT_TENANT");
            (0, vitest_1.expect)((0, tenant_models_config_1.validateTenantModelClassifications)()).toEqual({ valid: true, conflicts: [] });
            const app = createTestApp();
            state.setUser(HR_ADMIN);
            const res = await reqJson(app, "GET", "/api/hr/zoom-meetings");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(Array.isArray(res.body)).toBe(true);
            (0, vitest_1.expect)(res.body[0].topic).toBe("Weekly HR Sync");
        });
    });
    // -------------------------------------------------------------------------
    // Global API Error Sanitizer
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("Global API Error Sanitizer", () => {
        (0, vitest_1.it)("strips Prisma invocation frames and Windows/POSIX filesystem paths while preserving clean errors", async () => {
            const prismaLeak = "Invalid `prisma.employee.create()` invocation in\nC:\\Users\\TSV Global Solutions\\Documents\\hrms\\server\\src\\services\\employee.service.ts:416:33\nArgument `email` is missing.";
            const sanitizedPrisma = (0, sanitize_error_1.sanitizeErrorMessage)(prismaLeak, 400);
            (0, vitest_1.expect)(sanitizedPrisma).not.toContain("C:\\Users");
            (0, vitest_1.expect)(sanitizedPrisma).not.toContain("prisma.");
            (0, vitest_1.expect)(sanitizedPrisma).not.toContain("employee.service.ts");
            const txTimeoutLeak = "Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction. at C:\\Users\\TSV Global Solutions\\Documents\\hrms\\server\\src\\services\\outbox.service.ts:36:33";
            (0, vitest_1.expect)((0, sanitize_error_1.sanitizeErrorMessage)(txTimeoutLeak, 400)).toBe("The request took too long to complete. Please try again.");
            const posixPathLeak = "Failed reading /Users/admin/hrms/server/src/routes/foo.ts:12:4";
            (0, vitest_1.expect)((0, sanitize_error_1.sanitizeErrorMessage)(posixPathLeak, 500)).not.toContain("/Users/");
            // Clean validation message is preserved verbatim
            (0, vitest_1.expect)((0, sanitize_error_1.sanitizeErrorMessage)("Holiday title is required", 400)).toBe("Holiday title is required");
            // Middleware intercepts res.status(500).json({ error: ... }) cleanly
            const app = (0, express_1.default)();
            app.use(sanitize_error_1.apiErrorSanitizerMiddleware);
            app.get("/boom", (_req, res) => {
                return res.status(500).json({
                    error: "PrismaClientValidationError: Invalid `prisma.pip.create()` in C:\\Users\\dev\\server\\src\\services\\performance.service.ts:148:12",
                    stack: "Error: boom\n    at C:\\Users\\dev\\index.ts:1:1",
                });
            });
            const boomRes = await reqJson(app, "GET", "/boom");
            (0, vitest_1.expect)(boomRes.status).toBe(500);
            (0, vitest_1.expect)(boomRes.body.error).not.toContain("C:\\Users");
            (0, vitest_1.expect)(boomRes.body.error).not.toContain("PrismaClient");
            (0, vitest_1.expect)(boomRes.body.stack).toBeUndefined();
            // Sanitize helper directly on object payload
            const cleanPayload = (0, sanitize_error_1.sanitizeApiErrorPayload)({ error: "Plan not found." }, 404);
            (0, vitest_1.expect)(cleanPayload.error).toBe("Plan not found.");
        });
    });
});
