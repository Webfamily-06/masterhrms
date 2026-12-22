"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockPrisma, mockAuditLogMutation, mockInvalidateTenantCaches, mockGetTenantStorageSummary, mockRepairTenantStorage, } = vitest_1.vi.hoisted(() => {
    let activeUser = null;
    const settingRows = new Map();
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (arg) => {
            if (typeof arg === "function")
                return arg(dbOps);
            if (Array.isArray(arg))
                return Promise.all(arg);
            return arg;
        }),
        tenant: {
            findUnique: vitest_1.vi.fn(async ({ where }) => ({
                id: where?.id || "t1",
                name: "Acme Corp",
                slug: "acme",
                logoUrl: null,
                timezone: "Asia/Kolkata",
                createdAt: new Date("2026-01-01T00:00:00Z"),
            })),
            update: vitest_1.vi.fn(async ({ data }) => ({ id: "t1", ...data })),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const key = `${where?.scope}:${where?.scopeId}:${where?.group}:${where?.key}`;
                return settingRows.get(key) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const prefix = `${where?.scope}:${where?.scopeId}:${where?.group}:`;
                const out = [];
                for (const [k, v] of settingRows.entries()) {
                    if (k.startsWith(prefix))
                        out.push(v);
                }
                return out;
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = { id: `set-${settingRows.size + 1}`, ...data };
                const key = `${data.scope}:${data.scopeId}:${data.group}:${data.key}`;
                settingRows.set(key, row);
                return row;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                for (const [k, v] of settingRows.entries()) {
                    if (v.id === where.id) {
                        const next = { ...v, ...data };
                        settingRows.set(k, next);
                        return next;
                    }
                }
                return data;
            }),
            upsert: vitest_1.vi.fn(async ({ create }) => create),
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        auditLog: {
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "aud-1",
                    tenantId: "t1",
                    action: "SETTINGS_UPDATE_WORKING_DAYS",
                    entityType: "TenantSystemSettings",
                    entityId: "working_days",
                    actorId: "u-ta",
                    actorEmail: "company@acme.com",
                    ipAddress: "127.0.0.1",
                    afterJson: { saturday: false },
                    createdAt: new Date("2026-12-22T08:00:00Z"),
                },
            ]),
            count: vitest_1.vi.fn(async () => 719),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "aud-new", ...data })),
        },
        user: {
            findUnique: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "u-new-1",
                email: data.email,
                profile: {
                    id: "prof-new-1",
                    userId: "u-new-1",
                    fullName: data.profile?.create?.fullName || "New User",
                    email: data.email,
                    phone: data.profile?.create?.phone || null,
                    tenantId: data.profile?.create?.tenantId || "t1",
                },
            })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        profile: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                if (where?.userId === "u-emp-sync" && where?.tenantId === "t1") {
                    return {
                        id: "prof-sync",
                        userId: "u-emp-sync",
                        tenantId: "t1",
                        fullName: "Alex Rivera",
                        email: "alex.old@acme.com",
                        phone: "+919000000001",
                        user: {
                            id: "u-emp-sync",
                            email: "alex.old@acme.com",
                            roles: [{ id: "ur-1", userId: "u-emp-sync", tenantId: "t1", role: "employee" }],
                        },
                    };
                }
                return null;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
        workspaceRole: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        userRole: {
            findFirst: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => data),
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        userRoleAssignment: {
            findUnique: vitest_1.vi.fn(async () => null),
            create: vitest_1.vi.fn(async ({ data }) => data),
            upsert: vitest_1.vi.fn(async ({ create }) => create),
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => []),
            count: vitest_1.vi.fn(async () => 12),
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "emp-created-1",
                employeeCode: data.employeeCode,
                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
                phone: data.phone,
                userId: data.userId,
            })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({
                id: where.id,
                employeeCode: "EMP-EXIST-01",
                ...data,
            })),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
        },
        branch: { findMany: vitest_1.vi.fn(async () => []) },
        department: { findMany: vitest_1.vi.fn(async () => []) },
        designation: { findMany: vitest_1.vi.fn(async () => []) },
        leaveType: { findMany: vitest_1.vi.fn(async () => []) },
        holiday: { findMany: vitest_1.vi.fn(async () => []) },
        payrollRun: { findMany: vitest_1.vi.fn(async () => []) },
        tenantDomain: {
            findMany: vitest_1.vi.fn(async () => []),
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id === "dom-1") {
                    return {
                        id: "dom-1",
                        tenantId: "t1",
                        domain: "hr.acme.com",
                        status: "approved",
                        dnsStatus: "verified",
                        isPrimary: false,
                        verificationToken: "tok",
                    };
                }
                return null;
            }),
            create: vitest_1.vi.fn(async ({ data }) => ({
                id: "dom-new",
                ...data,
                createdAt: new Date("2026-12-22T08:00:00Z"),
            })),
            updateMany: vitest_1.vi.fn(async () => ({ count: 1 })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
            delete: vitest_1.vi.fn(async ({ where }) => ({ id: where.id })),
        },
        subscriptionPlan: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                if (where?.id === "plan-pro") {
                    return {
                        id: "plan-pro",
                        name: "Pro Plan",
                        status: "active",
                        pricingModel: "fixed",
                        priceMonthly: 1000,
                        priceAnnual: 10000,
                        maxEmployees: 100,
                        maxUsers: 100,
                        storageLimitGb: 50,
                    };
                }
                if (where?.id === "plan-starter") {
                    return {
                        id: "plan-starter",
                        name: "Starter Plan",
                        status: "active",
                        pricingModel: "fixed",
                        priceMonthly: 499,
                        priceAnnual: 4990,
                        maxEmployees: 25,
                        maxUsers: 25,
                        storageLimitGb: 10,
                    };
                }
                return null;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const clauses = where?.OR || [];
                const hasStarter = clauses.some((c) => c.id === "plan-starter" || String(c.name?.equals || "").toLowerCase() === "starter plan");
                if (hasStarter) {
                    return { id: "plan-starter", name: "Starter Plan", status: "active" };
                }
                const hasCurrent = clauses.some((c) => c.id === "plan-enterprise");
                if (hasCurrent) {
                    return { id: "plan-enterprise", name: "Enterprise Plan", status: "active" };
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async () => [
                { id: "plan-pro", name: "Pro Plan" },
                { id: "plan-starter", name: "Starter Plan" },
            ]),
        },
        tenantSubscription: {
            findFirst: vitest_1.vi.fn(async () => ({
                id: "sub-1",
                tenantId: "t1",
                planId: "plan-enterprise",
                status: "active",
                billingCycle: "annual",
                currentPeriodStart: new Date("2026-01-01T00:00:00Z"),
                currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
                expiresAt: new Date("2027-01-01T00:00:00Z"),
                scheduledPlanId: null,
                scheduledEffectiveDate: null,
                cancelledAt: null,
                plan: {
                    id: "plan-enterprise",
                    name: "Enterprise Plan",
                    priceMonthly: 799,
                    priceAnnual: 7990,
                },
            })),
            findUnique: vitest_1.vi.fn(async () => ({
                id: "sub-1",
                tenantId: "t1",
                planId: "plan-enterprise",
                status: "active",
                billingCycle: "annual",
                currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
                expiresAt: new Date("2027-01-01T00:00:00Z"),
                scheduledPlanId: null,
                cancelledAt: null,
            })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({
                id: where.id || "sub-1",
                tenantId: "t1",
                planId: "plan-enterprise",
                currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
                expiresAt: new Date("2027-01-01T00:00:00Z"),
                ...data,
            })),
        },
        billingInvoice: {
            count: vitest_1.vi.fn(async () => 1),
            findMany: vitest_1.vi.fn(async () => [
                {
                    id: "inv-1",
                    tenantId: "t1",
                    invoiceNo: "SUB-INV-2026-0001",
                    planId: "plan-pro",
                    amount: 7990,
                    currency: "INR",
                    status: "paid",
                    billingCycle: "annual",
                    periodStart: new Date("2026-01-01T00:00:00Z"),
                    periodEnd: new Date("2027-01-01T00:00:00Z"),
                    paidAt: new Date("2026-01-01T00:05:00Z"),
                    createdAt: new Date("2026-01-01T00:00:00Z"),
                },
            ]),
            findFirst: vitest_1.vi.fn(async () => ({
                id: "inv-1",
                tenantId: "t1",
                invoiceNo: "SUB-INV-2026-0001",
                amount: 7990,
                currency: "INR",
                status: "open",
            })),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: "inv-new", ...data })),
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where.id, ...data })),
        },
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
                settingRows.clear();
            },
            settingRows,
        },
        mockPrisma: dbOps,
        mockAuditLogMutation: vitest_1.vi.fn(async () => ({})),
        mockInvalidateTenantCaches: vitest_1.vi.fn(async () => { }),
        mockGetTenantStorageSummary: vitest_1.vi.fn(async () => ({
            tenant: { id: "t1", planName: "Enterprise" },
            usage: { activeBytes: 1024, percentUsed: 1 },
            quota: { quotaBytes: 10737418240 },
            categories: [],
            topUsers: [],
            teams: [],
        })),
        mockRepairTenantStorage: vitest_1.vi.fn(async () => ({ repaired: false, before: { hasDrift: false } })),
    };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockPrisma, rawPrisma: mockPrisma }));
vitest_1.vi.mock("../middleware/auth", () => ({
    WORKSPACE_USER_ACCESS_GROUP: "user_access",
    buildWorkspaceUserDisabledKey: (userId) => `user_disabled:${userId}`,
    invalidateAuthCache: vitest_1.vi.fn(),
    requireAuth: (req, res, next) => {
        const u = state.getUser();
        if (!u)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = u;
        req.tenantId = u.tenantId;
        next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
    requireCoreModule: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../lib/password-worker-pool", () => ({
    hashPasswordQueued: vitest_1.vi.fn(async () => "$2b$10$hashedpasswordmock"),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        log: vitest_1.vi.fn(async () => ({})),
        logMutation: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/tenant-lifecycle-sync.service", () => ({
    invalidateTenantCaches: mockInvalidateTenantCaches,
    syncTenantEntitlementsAndRoles: vitest_1.vi.fn(async () => { }),
}));
vitest_1.vi.mock("../services/device-session.service", () => ({
    createDeviceSession: vitest_1.vi.fn(async () => ({ id: "sess-1" })),
    revokeAllSessions: vitest_1.vi.fn(async () => { }),
}));
vitest_1.vi.mock("../services/settings/settings.service", () => ({
    SettingsService: {
        getGroup: vitest_1.vi.fn(async () => ({ values: {}, sources: {} })),
        setGroup: vitest_1.vi.fn(async () => ({})),
    },
    encryptSecret: (s) => s,
}));
vitest_1.vi.mock("../services/branding/branding-resolver.service", () => ({
    resolveBranding: vitest_1.vi.fn(async () => ({
        appName: "MasterHRMS",
        locale: { defaultCurrency: "INR", currencySymbol: "₹" },
    })),
}));
vitest_1.vi.mock("../services/company-profile/company-profile.service", () => ({
    CompanyProfileService: { upsertProfile: vitest_1.vi.fn(async () => ({})) },
}));
vitest_1.vi.mock("../services/files/storage-admin.service", () => ({
    StorageAdminService: {
        getTenantStorageSummary: mockGetTenantStorageSummary,
        getStorageActivity: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../services/files/storage-reconciliation.service", () => ({
    StorageReconciliationService: {
        auditTenantStorage: vitest_1.vi.fn(async () => ({ hasDrift: false })),
        repairTenantStorage: mockRepairTenantStorage,
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../lib/email", () => ({
    sendSubscriptionLifecycleEmail: vitest_1.vi.fn(async () => { }),
    sendPaymentConfirmationEmail: vitest_1.vi.fn(async () => { }),
}));
vitest_1.vi.mock("../services/whatsapp-template.service", () => ({
    WhatsAppTemplateService: {
        dispatchEventTemplate: vitest_1.vi.fn(async () => { }),
        resolveTenantWhatsAppPhone: vitest_1.vi.fn(async () => null),
    },
}));
const workspace_routes_1 = require("../routes/workspace.routes");
const billing_routes_1 = require("../routes/billing.routes");
const tenant_storage_routes_1 = require("../routes/tenant-storage.routes");
const tenant_domain_routes_1 = require("../routes/tenant-domain.routes");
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
        catch { }
        return { status: res.status, body: parsed };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
const TENANT_ADMIN = {
    userId: "u-ta",
    id: "u-ta",
    email: "company@acme.com",
    tenantId: "t1",
    roles: ["tenant_admin"],
    workspaceRole: "Tenant Admin",
    permissions: ["*"],
};
const WORKSPACE_ADMIN = {
    userId: "u-wa",
    id: "u-wa",
    email: "workspace@acme.com",
    tenantId: "t1",
    roles: ["workspace_admin"],
    workspaceRole: "Workspace Admin",
    permissions: ["*"],
};
const SUPER_ADMIN = {
    userId: "u-sa",
    id: "u-sa",
    email: "super@masterhrms.com",
    tenantId: "t1",
    roles: ["super_admin"],
    workspaceRole: "Super Administrator",
    permissions: ["*"],
};
const HR_ADMIN = {
    userId: "u-hr",
    id: "u-hr",
    email: "hr@acme.com",
    tenantId: "t1",
    roles: ["hr_admin", "hr_manager"],
    workspaceRole: "HR Manager",
    permissions: ["hrm.company-policies.view", "hrm.company-policies.manage", "hrm.employees.manage"],
};
const PLAIN_EMPLOYEE = {
    userId: "u-emp",
    id: "u-emp",
    email: "emp@acme.com",
    tenantId: "t1",
    roles: ["employee"],
    workspaceRole: "Employee",
    permissions: ["me.dashboard.view", "hrm.attendance.view"],
};
function createTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/workspace/custom-domain", tenant_domain_routes_1.tenantDomainRouter);
    app.use("/api/workspace", workspace_routes_1.workspaceRouter);
    app.use("/api/billing", billing_routes_1.billingRouter);
    app.use("/api/v1/tenant/storage", tenant_storage_routes_1.tenantStorageRouter);
    return app;
}
(0, vitest_1.describe)("Phase 1 Tenant Admin — HR Policy Access, RBAC Hardening, Audit Logs, User Sync & Billing Self-Serve", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.clearSettings();
        state.setUser(null);
    });
    // -------------------------------------------------------------------------
    // M-P1-03: HR scoped access to HR policy groups vs 403 on core tenant groups
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-03: /api/workspace/system-settings HR policy scoping", () => {
        (0, vitest_1.it)("allows hr_admin to read ONLY HR policy setting groups and blocks non-HR groups with 403", async () => {
            const app = createTestApp();
            state.setUser(HR_ADMIN);
            const res = await reqJson(app, "GET", "/api/workspace/system-settings");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.scope).toBe("hr");
            const returnedKeys = Object.keys(res.body.data.settings);
            for (const expectedKey of [
                "working_days",
                "email_notifications",
                "hr_policies",
                "letter_templates",
                "attendance_policies",
                "leave_policies",
                "noc",
                "experience_certificate",
                "joining_letter",
            ]) {
                (0, vitest_1.expect)(returnedKeys).toContain(expectedKey);
                (0, vitest_1.expect)(workspace_routes_1.HR_POLICY_SETTING_SECTIONS.has(expectedKey)).toBe(true);
            }
            // Core tenant security/SMTP/branding/billing settings MUST NOT be returned to HR
            for (const forbiddenKey of ["system", "company", "brand", "currency", "email", "ip_restriction", "slack", "twilio"]) {
                (0, vitest_1.expect)(res.body.data.settings[forbiddenKey]).toBeUndefined();
            }
            // Explicitly querying a non-HR section returns 403
            const blockedQuery = await reqJson(app, "GET", "/api/workspace/system-settings?section=ip_restriction");
            (0, vitest_1.expect)(blockedQuery.status).toBe(403);
            (0, vitest_1.expect)(blockedQuery.body.code).toBe("HR_POLICY_SCOPE_REQUIRED");
        });
        (0, vitest_1.it)("allows hr_admin to PUT HR policy sections and rejects core tenant/security/branding sections with 403", async () => {
            const app = createTestApp();
            state.setUser(HR_ADMIN);
            for (const section of [
                "working_days",
                "email_notifications",
                "hr_policies",
                "letter_templates",
                "attendance_policies",
                "leave_policies",
                "noc",
                "experience_certificate",
                "joining_letter",
            ]) {
                const okRes = await reqJson(app, "PUT", `/api/workspace/system-settings/${section}`, {
                    updatedByTest: true,
                });
                (0, vitest_1.expect)(okRes.status, `Expected 200 for HR PUT ${section}`).toBe(200);
            }
            for (const forbiddenSection of ["system", "company", "brand", "currency", "email", "ip_restriction", "slack"]) {
                const denyRes = await reqJson(app, "PUT", `/api/workspace/system-settings/${forbiddenSection}`, {
                    tampered: true,
                });
                (0, vitest_1.expect)(denyRes.status, `Expected 403 for HR PUT ${forbiddenSection}`).toBe(403);
                (0, vitest_1.expect)(denyRes.body.code).toBe("WORKSPACE_ADMIN_REQUIRED");
            }
            // Auxiliary security/branding/SMTP endpoints remain strictly Workspace Admin only
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/system-settings/my-ip")).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/workspace/system-settings/brand/upload", {})).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "POST", "/api/workspace/system-settings/test-email", {})).status).toBe(403);
        });
        (0, vitest_1.it)("denies plain employee with 403 on system-settings GET & PUT while allowing tenant_admin full access", async () => {
            const app = createTestApp();
            state.setUser(PLAIN_EMPLOYEE);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/system-settings")).status).toBe(403);
            (0, vitest_1.expect)((await reqJson(app, "PUT", "/api/workspace/system-settings/working_days", { saturday: true })).status).toBe(403);
            state.setUser(TENANT_ADMIN);
            const fullRes = await reqJson(app, "GET", "/api/workspace/system-settings");
            (0, vitest_1.expect)(fullRes.status).toBe(200);
            (0, vitest_1.expect)(fullRes.body.scope).toBe("full");
            (0, vitest_1.expect)(fullRes.body.data.settings.ip_restriction).toBeDefined();
            (0, vitest_1.expect)(fullRes.body.data.settings.brand).toBeDefined();
            (0, vitest_1.expect)((await reqJson(app, "PUT", "/api/workspace/system-settings/ip_restriction", { enabled: false, allowedIps: [] })).status).toBe(200);
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-04: Admin Audit Logs API filtering & RBAC
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-04: GET /api/workspace/audit-logs", () => {
        (0, vitest_1.it)("serves filtered admin audit logs to tenant_admin and rejects hr_admin/employee with 403", async () => {
            const app = createTestApp();
            state.setUser(HR_ADMIN);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/audit-logs")).status).toBe(403);
            state.setUser(PLAIN_EMPLOYEE);
            (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/audit-logs")).status).toBe(403);
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "GET", "/api/workspace/audit-logs?action=SETTINGS&entityType=TenantSystemSettings&search=company");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.data.total).toBe(719);
            (0, vitest_1.expect)(res.body.data.logs.length).toBe(1);
            const findCall = mockPrisma.auditLog.findMany.mock.calls[0][0];
            (0, vitest_1.expect)(findCall.where.entityType).toEqual({ contains: "TenantSystemSettings", mode: "insensitive" });
            (0, vitest_1.expect)(findCall.where.action).toEqual({ contains: "SETTINGS", mode: "insensitive" });
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-05: Strict Workspace Admin Lockdown (Rejecting hr_admin with 403)
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-05: Tenant Admin APIs strictly reject hr_admin (403) and allow tenant_admin/workspace_admin/super_admin", () => {
        (0, vitest_1.it)("rejects hr_admin with 403 on data-export, storage summary/reconcile, billing invoices, custom-domain CRUD, and change-plan", async () => {
            const app = createTestApp();
            state.setUser(HR_ADMIN);
            const hrForbiddenProbes = [
                ["GET", "/api/workspace/data-export"],
                ["GET", "/api/v1/tenant/storage/summary"],
                ["POST", "/api/v1/tenant/storage/reconcile", { dryRun: true }],
                ["GET", "/api/workspace/billing/invoices"],
                ["GET", "/api/workspace/custom-domain"],
                ["POST", "/api/workspace/custom-domain", { domain: "hr.acme.com" }],
                ["PUT", "/api/workspace/custom-domain/dom-1/primary", {}],
                ["DELETE", "/api/workspace/custom-domain/dom-1"],
                ["POST", "/api/billing/change-plan", { planId: "plan-pro", duration: "1_year" }],
                ["GET", "/api/billing/invoices"],
                ["POST", "/api/billing/downgrade", { planId: "plan-starter" }],
                ["POST", "/api/billing/cancel", { reason: "pricing" }],
            ];
            for (const [method, url, body] of hrForbiddenProbes) {
                const res = await reqJson(app, method, url, body);
                (0, vitest_1.expect)(res.status, `Expected 403 for hr_admin on ${method} ${url}, got ${res.status}`).toBe(403);
            }
        });
        (0, vitest_1.it)("allows tenant_admin, workspace_admin, and super_admin on all locked tenant admin APIs", async () => {
            const app = createTestApp();
            for (const actor of [TENANT_ADMIN, WORKSPACE_ADMIN, SUPER_ADMIN]) {
                state.setUser(actor);
                (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/data-export")).status).toBe(200);
                (0, vitest_1.expect)((await reqJson(app, "GET", "/api/v1/tenant/storage/summary")).status).toBe(200);
                (0, vitest_1.expect)((await reqJson(app, "GET", "/api/workspace/billing/invoices")).status).toBe(200);
                (0, vitest_1.expect)((await reqJson(app, "POST", "/api/workspace/custom-domain", { domain: "portal.acme.com" })).status).toBe(201);
                (0, vitest_1.expect)((await reqJson(app, "PUT", "/api/workspace/custom-domain/dom-1/primary", {})).status).toBe(200);
                (0, vitest_1.expect)((await reqJson(app, "DELETE", "/api/workspace/custom-domain/dom-1")).status).toBe(200);
                (0, vitest_1.expect)((await reqJson(app, "POST", "/api/billing/change-plan", { planId: "plan-pro", duration: "1_year" })).status).toBe(201);
            }
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-06: Tenant Users <-> HR Employees Bidirectional Sync
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-06: Workspace User create/edit bidirectional sync to Employee", () => {
        (0, vitest_1.it)("creates a linked Employee record when POST /api/workspace/users receives createEmployeeProfile: true", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "POST", "/api/workspace/users", {
                fullName: "Priya Menon",
                email: "priya.menon@acme.com",
                phone: "+919876543210",
                password: "Password@123",
                createEmployeeProfile: true,
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(mockPrisma.employee.create).toHaveBeenCalledTimes(1);
            const empCreateArg = mockPrisma.employee.create.mock.calls[0][0].data;
            (0, vitest_1.expect)(empCreateArg.userId).toBe("u-new-1");
            (0, vitest_1.expect)(empCreateArg.firstName).toBe("Priya");
            (0, vitest_1.expect)(empCreateArg.lastName).toBe("Menon");
            (0, vitest_1.expect)(empCreateArg.email).toBe("priya.menon@acme.com");
            (0, vitest_1.expect)(empCreateArg.phone).toBe("+919876543210");
            (0, vitest_1.expect)(res.body.employee?.id).toBe("emp-created-1");
        });
        (0, vitest_1.it)("links an existing unlinked Employee by email instead of creating a duplicate", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            mockPrisma.employee.findFirst.mockResolvedValueOnce({
                id: "emp-unlinked-1",
                employeeCode: "EMP-EXIST-01",
                firstName: "Existing",
                lastName: "Hire",
            });
            const res = await reqJson(app, "POST", "/api/workspace/users", {
                fullName: "Existing Hire",
                email: "existing.hire@acme.com",
                phone: "+919111122222",
                password: "Password@123",
                createEmployeeProfile: true,
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(mockPrisma.employee.create).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockPrisma.employee.update).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockPrisma.employee.update.mock.calls[0][0].data.userId).toBe("u-new-1");
        });
        (0, vitest_1.it)("does NOT create an Employee profile when createEmployeeProfile is false", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "POST", "/api/workspace/users", {
                fullName: "External Auditor",
                email: "auditor@external.com",
                password: "Password@123",
                createEmployeeProfile: false,
            });
            (0, vitest_1.expect)(res.status).toBe(201);
            (0, vitest_1.expect)(mockPrisma.employee.create).not.toHaveBeenCalled();
            (0, vitest_1.expect)(res.body.employee).toBeNull();
        });
        (0, vitest_1.it)("atomically syncs fullName (firstName/lastName), email, and phone to linked Employee on PUT /api/workspace/users/:userId", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "PUT", "/api/workspace/users/u-emp-sync", {
                fullName: "Sarah Jane Connor",
                email: "sarah.connor@acme.com",
                phone: "+919988776655",
            });
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockPrisma.user.update).toHaveBeenCalledWith({
                where: { id: "u-emp-sync" },
                data: { email: "sarah.connor@acme.com" },
            });
            (0, vitest_1.expect)(mockPrisma.profile.update).toHaveBeenCalledWith({
                where: { id: "prof-sync" },
                data: {
                    fullName: "Sarah Jane Connor",
                    email: "sarah.connor@acme.com",
                    phone: "+919988776655",
                },
            });
            (0, vitest_1.expect)(mockPrisma.employee.updateMany).toHaveBeenCalledWith({
                where: { userId: "u-emp-sync", tenantId: "t1" },
                data: {
                    firstName: "Sarah",
                    lastName: "Jane Connor",
                    email: "sarah.connor@acme.com",
                    phone: "+919988776655",
                },
            });
        });
    });
    // -------------------------------------------------------------------------
    // M-P1-23: Self-Serve Billing Downgrade & Cancel + Annual Billing Metadata
    // -------------------------------------------------------------------------
    (0, vitest_1.describe)("M-P1-23: Billing self-serve downgrade & cancel + accurate annual pricing metadata", () => {
        (0, vitest_1.it)("schedules a self-serve plan downgrade via POST /api/billing/downgrade", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "POST", "/api/billing/downgrade", {
                planId: "plan-starter",
            });
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.success).toBe(true);
            (0, vitest_1.expect)(res.body.scheduledPlanId).toBe("plan-starter");
            (0, vitest_1.expect)(res.body.scheduledPlanName).toBe("Starter Plan");
            (0, vitest_1.expect)(mockPrisma.tenantSubscription.update).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({ action: "SUBSCRIPTION_DOWNGRADE_SCHEDULED" }));
            // Attempting to downgrade to current active plan returns 400
            const samePlanRes = await reqJson(app, "POST", "/api/billing/downgrade", {
                planId: "plan-enterprise",
            });
            (0, vitest_1.expect)(samePlanRes.status).toBe(400);
        });
        (0, vitest_1.it)("records a self-serve subscription cancellation via POST /api/billing/cancel", async () => {
            const app = createTestApp();
            state.setUser(WORKSPACE_ADMIN);
            const res = await reqJson(app, "POST", "/api/billing/cancel", {
                reason: "temporary",
                feedback: "Pausing for Q2 restructuring",
            });
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.success).toBe(true);
            (0, vitest_1.expect)(res.body.cancelledAt).toBeTruthy();
            (0, vitest_1.expect)(res.body.reason).toBe("temporary");
            (0, vitest_1.expect)(mockPrisma.tenantSubscription.update).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                where: { id: "sub-1" },
                data: vitest_1.expect.objectContaining({ cancelledAt: vitest_1.expect.any(Date) }),
            }));
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({ action: "SUBSCRIPTION_CANCELLATION_RECORDED" }));
        });
        (0, vitest_1.it)("returns annual pricing and renewal metadata on GET /api/workspace/billing/invoices", async () => {
            const app = createTestApp();
            state.setUser(TENANT_ADMIN);
            const res = await reqJson(app, "GET", "/api/workspace/billing/invoices");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.data.subscription.billingCycle).toBe("annual");
            (0, vitest_1.expect)(res.body.data.subscription.priceAnnual).toBe(7990);
            (0, vitest_1.expect)(res.body.data.subscription.priceMonthly).toBe(799);
            (0, vitest_1.expect)(res.body.data.subscription.expiresAt).toBeTruthy();
        });
    });
});
