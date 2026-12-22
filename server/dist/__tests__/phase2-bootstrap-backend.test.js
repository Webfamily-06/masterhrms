"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
// ── Hoisted Mocks (zero live DB calls) ────────────────────────────────────────
const mockState = vitest_1.vi.hoisted(() => {
    const tenants = {
        "tenant-a": {
            id: "tenant-a",
            name: "Alpha Corp",
            slug: "alpha-corp",
            logoUrl: "/uploads/branding/alpha.png",
            timezone: "Asia/Kolkata",
            status: "active",
            isOnboarded: true,
        },
        "tenant-b": {
            id: "tenant-b",
            name: "Beta Labs",
            slug: "beta-labs",
            logoUrl: "/uploads/branding/beta.png",
            timezone: "UTC",
            status: "active",
            isOnboarded: true,
        },
    };
    const users = {
        "user-a": {
            id: "user-a",
            email: "alice@alpha.test",
            passwordHash: "$argon2id$stub",
            twoFactorEnabled: false,
            permissionVersion: 1,
            profile: {
                userId: "user-a",
                fullName: "Alice Alpha",
                email: "alice@alpha.test",
                tenantId: "tenant-a",
                tenant: tenants["tenant-a"],
                avatarUrl: null,
            },
            roles: [{ role: "hr_admin", tenantId: "tenant-a" }],
            employees: [
                {
                    id: "emp-a",
                    tenantId: "tenant-a",
                    status: "active",
                    position: "HR Manager",
                    designation: { id: "des-1", name: "HR Manager" },
                    department: { id: "dep-1", name: "Human Resources" },
                },
            ],
        },
        "user-b": {
            id: "user-b",
            email: "bob@beta.test",
            passwordHash: "$argon2id$stub",
            twoFactorEnabled: true,
            permissionVersion: 2,
            profile: {
                userId: "user-b",
                fullName: "Bob Beta",
                email: "bob@beta.test",
                tenantId: "tenant-b",
                tenant: tenants["tenant-b"],
                avatarUrl: null,
            },
            roles: [{ role: "employee", tenantId: "tenant-b" }],
            employees: [
                {
                    id: "emp-b",
                    tenantId: "tenant-b",
                    status: "active",
                    position: "Engineer",
                    designation: { id: "des-2", name: "Software Engineer" },
                    department: { id: "dep-2", name: "Engineering" },
                },
            ],
        },
    };
    const tenantAddons = {
        "tenant-a": [
            {
                id: "ta-1",
                tenantId: "tenant-a",
                addonSlug: "biometric-sync",
                status: "active",
                plan: "sovereign",
                trialEndsAt: null,
                superAdminOverride: "inherit",
                features: { hugeCatalogBlob: "x".repeat(5000) },
            },
            {
                id: "ta-2",
                tenantId: "tenant-a",
                addonSlug: "smart-reports",
                status: "disabled",
                plan: "growth",
                trialEndsAt: null,
                superAdminOverride: "inherit",
                features: { hugeCatalogBlob: "y".repeat(5000) },
            },
        ],
        "tenant-b": [
            {
                id: "tb-1",
                tenantId: "tenant-b",
                addonSlug: "okr-performance",
                status: "active",
                plan: "starter",
                trialEndsAt: null,
                superAdminOverride: "inherit",
            },
        ],
    };
    const prismaMock = {
        user: {
            findUnique: vitest_1.vi.fn(async ({ where }) => users[where?.id] || null),
        },
        tenant: {
            findUnique: vitest_1.vi.fn(async ({ where }) => tenants[where?.id] || null),
        },
        tenantAddon: {
            findMany: vitest_1.vi.fn(async ({ where }) => tenantAddons[where?.tenantId] || []),
        },
        addon: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        tenantSubscription: {
            findFirst: vitest_1.vi.fn(async ({ where }) => ({
                status: "active",
                planId: where?.tenantId === "tenant-a" ? "plan-sovereign" : "plan-starter",
                billingCycle: "annual",
                plan: {
                    id: where?.tenantId === "tenant-a" ? "plan-sovereign" : "plan-starter",
                    name: where?.tenantId === "tenant-a" ? "Sovereign" : "Starter",
                    slug: where?.tenantId === "tenant-a" ? "sovereign" : "starter",
                    features: [],
                    includedAddonIds: ["notice-board"],
                    maxEmployees: where?.tenantId === "tenant-a" ? 100 : 25,
                    maxUsers: 100,
                    priceMonthly: 9999,
                    priceAnnual: 99990,
                },
            })),
            findUnique: vitest_1.vi.fn(async ({ where }) => ({
                status: "active",
                planId: where?.tenantId === "tenant-a" ? "plan-sovereign" : "plan-starter",
                billingCycle: "annual",
                plan: {
                    id: where?.tenantId === "tenant-a" ? "plan-sovereign" : "plan-starter",
                    name: where?.tenantId === "tenant-a" ? "Sovereign" : "Starter",
                    slug: where?.tenantId === "tenant-a" ? "sovereign" : "starter",
                    maxEmployees: where?.tenantId === "tenant-a" ? 100 : 25,
                    maxUsers: 100,
                    priceMonthly: 9999,
                    priceAnnual: 99990,
                },
            })),
        },
        userRoleAssignment: {
            findUnique: vitest_1.vi.fn(async ({ where }) => {
                const uid = where?.userId_tenantId?.userId;
                if (uid === "user-a") {
                    return {
                        role: {
                            id: "role-hr",
                            name: "HR Manager",
                            description: "HR role",
                            isActive: true,
                            isSystem: true,
                            permissions: [{ permission: { code: "hrm.dashboard.view" } }],
                        },
                    };
                }
                return {
                    role: {
                        id: "role-emp",
                        name: "Employee",
                        description: "Employee role",
                        isActive: true,
                        isSystem: true,
                        permissions: [{ permission: { code: "hrm.attendance.view" } }],
                    },
                };
            }),
            create: vitest_1.vi.fn(async () => ({})),
        },
        workspaceRole: {
            findUnique: vitest_1.vi.fn(async () => null),
        },
        permission: {
            findMany: vitest_1.vi.fn(async () => [{ code: "hrm.dashboard.view" }]),
        },
        userPermissionOverride: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        employee: {
            count: vitest_1.vi.fn(async ({ where }) => (where?.tenantId === "tenant-a" ? 42 : 7)),
        },
        profile: {
            count: vitest_1.vi.fn(async ({ where }) => (where?.tenantId === "tenant-a" ? 45 : 8)),
        },
        setting: {
            findMany: vitest_1.vi.fn(async ({ where }) => [
                {
                    key: "brand",
                    valueJson: {
                        companyName: where?.scopeId === "tenant-a" ? "Alpha Corp" : "Beta Labs",
                        themeColor: where?.scopeId === "tenant-a" ? "#1D4ED8" : "#0F766E",
                    },
                },
            ]),
            findFirst: vitest_1.vi.fn(async () => null),
        },
    };
    return { tenants, users, tenantAddons, prismaMock };
});
vitest_1.vi.mock("../prisma", () => ({
    prisma: mockState.prismaMock,
    rawPrisma: mockState.prismaMock,
}));
vitest_1.vi.mock("../middleware/auth", () => {
    const tokenMap = {
        "token-user-a": {
            userId: "user-a",
            email: "alice@alpha.test",
            tenantId: "tenant-a",
            roles: ["hr_admin"],
        },
        "token-user-b": {
            userId: "user-b",
            email: "bob@beta.test",
            tenantId: "tenant-b",
            roles: ["employee"],
        },
    };
    return {
        requireAuth: (req, res, next) => {
            const auth = String(req.headers.authorization || "");
            const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
            if (!token || !tokenMap[token]) {
                return res.status(401).json({ error: "Unauthorized" });
            }
            req.user = { ...tokenMap[token] };
            req.tenantId = tokenMap[token].tenantId;
            return next();
        },
        requireSuperAdmin: (_req, _res, next) => next(),
        invalidateAuthCache: vitest_1.vi.fn(),
        isWorkspaceUserDisabled: vitest_1.vi.fn(async () => false),
        WORKSPACE_USER_ACCESS_GROUP: "user_access",
        buildWorkspaceUserDisabledKey: (uid) => `user_disabled:${uid}`,
    };
});
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/core-modules.service", () => ({
    resolveTenantCoreModules: vitest_1.vi.fn(async () => [
        { key: "hrms", name: "HRMS", effectiveEnabled: true, entitled: true, isEnabled: true },
        { key: "projects", name: "Projects", effectiveEnabled: true, entitled: true, isEnabled: true },
    ]),
    expandEnabledModuleKeys: vitest_1.vi.fn(() => ["hrms", "hrm", "projects"]),
    getGlobalCoreModuleSettings: vitest_1.vi.fn(async () => ({})),
}));
vitest_1.vi.mock("../services/branding/branding-resolver.service", () => ({
    resolveBrandingContext: vitest_1.vi.fn(({ tenantId, isTenantHost }) => ({
        scope: tenantId || isTenantHost ? "TENANT" : "PLATFORM",
        tenantId: tenantId || null,
        context: tenantId || isTenantHost ? "TENANT_APP" : "PLATFORM",
    })),
    resolveBranding: vitest_1.vi.fn(async ({ tenantId }) => ({
        logoLightUrl: tenantId === "tenant-a" ? "/uploads/alpha-light.png" : "/uploads/beta-light.png",
        logoDarkUrl: tenantId === "tenant-a" ? "/uploads/alpha-dark.png" : "/uploads/beta-dark.png",
        faviconUrl: "/favicon.webp",
        primaryColor: tenantId === "tenant-a" ? "#1D4ED8" : "#0F766E",
        appName: tenantId === "tenant-a" ? "Alpha Corp" : "Beta Labs",
        footerText: "Copyright Test",
        supportEmail: "support@test.local",
        locale: {
            timezone: "Asia/Kolkata",
            dateFormat: "DD/MM/YYYY",
            timeFormat: "12h",
            defaultCurrency: "INR",
            currencySymbol: "₹",
        },
        version: 3,
    })),
}));
vitest_1.vi.mock("../services/settings/settings.service", () => ({
    SettingsService: {
        getGroup: vitest_1.vi.fn(async () => ({ values: {}, sources: {}, version: 1 })),
        setGroup: vitest_1.vi.fn(async () => ({})),
    },
    encryptSecret: vitest_1.vi.fn((s) => s),
}));
vitest_1.vi.mock("../middleware/maintenance", () => ({
    getPlatformMaintenanceConfig: vitest_1.vi.fn(async () => ({
        maintenanceNoticeMessage: null,
        maintenanceStartTime: null,
        maintenanceEndTime: null,
        supportEmail: "support@test.local",
    })),
    evaluateMaintenanceStatus: vitest_1.vi.fn(() => ({
        isActive: false,
        isScheduled: false,
        status: "operational",
    })),
}));
vitest_1.vi.mock("../services/pusher.service", () => ({
    PusherService: {
        getConfig: vitest_1.vi.fn(async () => ({ enabled: false, key: "", cluster: "ap2" })),
        triggerUserEvent: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../services/common-flows/version-policy.service", () => ({
    VersionPolicyService: {
        getPolicyForPlatform: vitest_1.vi.fn(async () => ({ platform: "web", minVersion: "1.0.0", latestVersion: "2.0.0" })),
    },
}));
vitest_1.vi.mock("../services/incoming-call-push.service", () => ({
    IncomingCallPushService: {
        sendIncomingCallPush: vitest_1.vi.fn(async () => undefined),
        sendCallCancelledPush: vitest_1.vi.fn(async () => undefined),
    },
}));
vitest_1.vi.mock("../socket", () => ({
    activeCalls: new Map(),
    activeGroupCalls: new Map(),
    getActiveCallParticipantIds: vitest_1.vi.fn(() => []),
    getIO: vitest_1.vi.fn(() => null),
    broadcastToTenant: vitest_1.vi.fn(),
}));
const workspace_bootstrap_routes_1 = require("../routes/workspace-bootstrap.routes");
const auth_routes_1 = require("../routes/auth.routes");
const call_routes_1 = require("../routes/call.routes");
const auth_me_cache_1 = require("../lib/auth-me-cache");
const workspace_policy_service_1 = require("../services/workspace-policy.service");
const webrtc_ice_service_1 = require("../services/webrtc-ice.service");
async function sendRequest(app, method, path, options) {
    const server = http_1.default.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const payload = options?.body !== undefined ? JSON.stringify(options.body) : undefined;
    try {
        const res = await new Promise((resolve, reject) => {
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload
                        ? {
                            "content-type": "application/json",
                            "content-length": String(Buffer.byteLength(payload)),
                        }
                        : {}),
                    ...(options?.headers || {}),
                },
            }, (response) => {
                let data = "";
                response.on("data", (chunk) => (data += chunk));
                response.on("end", () => resolve({
                    status: response.statusCode || 0,
                    text: data,
                    headers: response.headers,
                }));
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
        return { status: res.status, body: parsed, headers: res.headers };
    }
    finally {
        await new Promise((resolve) => server.close(() => resolve()));
    }
}
function buildTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((req, _res, next) => {
        const host = String(req.headers["x-app-host"] || req.headers.host || "");
        if (host.startsWith("alpha-corp.")) {
            req.hostContext = { type: "tenant", slug: "alpha-corp", baseDomain: "localhost:3000" };
            req.resolvedTenant = mockState.tenants["tenant-a"];
        }
        else if (host.startsWith("beta-labs.")) {
            req.hostContext = { type: "tenant", slug: "beta-labs", baseDomain: "localhost:3000" };
            req.resolvedTenant = mockState.tenants["tenant-b"];
        }
        next();
    });
    app.use("/api/v1/workspace/bootstrap", workspace_bootstrap_routes_1.workspaceBootstrapRouter);
    app.use("/api/auth", auth_routes_1.authRouter);
    app.use("/api/calls", call_routes_1.callRouter);
    return app;
}
// ── 1. Unified GET /api/v1/workspace/bootstrap ────────────────────────────────
(0, vitest_1.describe)("Phase 2 — GET /api/v1/workspace/bootstrap", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        workspace_bootstrap_routes_1.workspaceBootstrapCache.clear();
        auth_me_cache_1.authMeCache.clear();
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)();
    });
    (0, vitest_1.it)("returns all 6 sections with slimmed entitlements and serves cache MISS -> HIT", async () => {
        const app = buildTestApp();
        const first = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/hr/dashboard", {
            headers: {
                Authorization: "Bearer token-user-a",
                "X-App-Host": "alpha-corp.localhost:3000",
            },
        });
        (0, vitest_1.expect)(first.status).toBe(200);
        (0, vitest_1.expect)(first.headers["x-bootstrap-cache"]).toBe("MISS");
        // All 6 required top-level sections
        (0, vitest_1.expect)(first.body).toHaveProperty("user");
        (0, vitest_1.expect)(first.body).toHaveProperty("workspace");
        (0, vitest_1.expect)(first.body).toHaveProperty("appConfig");
        (0, vitest_1.expect)(first.body).toHaveProperty("entitlements");
        (0, vitest_1.expect)(first.body).toHaveProperty("subscription");
        (0, vitest_1.expect)(first.body).toHaveProperty("publicSettings");
        (0, vitest_1.expect)(first.body.user.id).toBe("user-a");
        (0, vitest_1.expect)(first.body.user.tenantId).toBe("tenant-a");
        (0, vitest_1.expect)(first.body.workspace.slug).toBe("alpha-corp");
        (0, vitest_1.expect)(first.body.appConfig.appName).toBe("Alpha Corp");
        (0, vitest_1.expect)(first.body.subscription.planName).toBe("Sovereign");
        (0, vitest_1.expect)(first.body.subscription.usage).toEqual({ employees: 42, users: 45 });
        (0, vitest_1.expect)(first.body.publicSettings.brand.companyName).toBe("Alpha Corp");
        // Entitlements MUST be slimmed to { slug, enabled, status, planTier } — no bloated features/catalog
        (0, vitest_1.expect)(Array.isArray(first.body.entitlements)).toBe(true);
        const bio = first.body.entitlements.find((e) => e.slug === "biometric-sync");
        (0, vitest_1.expect)(bio).toEqual({
            slug: "biometric-sync",
            enabled: true,
            status: "active",
            planTier: "sovereign",
        });
        for (const ent of first.body.entitlements) {
            (0, vitest_1.expect)(Object.keys(ent).sort()).toEqual(["enabled", "planTier", "slug", "status"]);
            (0, vitest_1.expect)(ent).not.toHaveProperty("features");
            (0, vitest_1.expect)(ent).not.toHaveProperty("reason");
        }
        const callsAfterFirst = mockState.prismaMock.tenantAddon.findMany.mock.calls.length;
        // Second request MUST hit the 20s LRU cache without querying DB again
        const second = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/hr/employees", {
            headers: {
                Authorization: "Bearer token-user-a",
                "X-App-Host": "alpha-corp.localhost:3000",
            },
        });
        (0, vitest_1.expect)(second.status).toBe(200);
        (0, vitest_1.expect)(second.headers["x-bootstrap-cache"]).toBe("HIT");
        (0, vitest_1.expect)(second.body.user.id).toBe("user-a");
        (0, vitest_1.expect)(mockState.prismaMock.tenantAddon.findMany.mock.calls.length).toBe(callsAfterFirst);
    });
    (0, vitest_1.it)("enforces strict tenant isolation and auto-invalidates on invalidateAuthMeCache & subscription policy updates", async () => {
        const app = buildTestApp();
        const resA = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/hr/dashboard", {
            headers: {
                Authorization: "Bearer token-user-a",
                "X-App-Host": "alpha-corp.localhost:3000",
            },
        });
        const resB = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/me/dashboard", {
            headers: {
                Authorization: "Bearer token-user-b",
                "X-App-Host": "beta-labs.localhost:3000",
            },
        });
        (0, vitest_1.expect)(resA.status).toBe(200);
        (0, vitest_1.expect)(resB.status).toBe(200);
        (0, vitest_1.expect)(resA.body.user.tenantId).toBe("tenant-a");
        (0, vitest_1.expect)(resB.body.user.tenantId).toBe("tenant-b");
        (0, vitest_1.expect)(resA.body.workspace.slug).toBe("alpha-corp");
        (0, vitest_1.expect)(resB.body.workspace.slug).toBe("beta-labs");
        (0, vitest_1.expect)(resA.body.entitlements.some((e) => e.slug === "biometric-sync")).toBe(true);
        (0, vitest_1.expect)(resB.body.entitlements.some((e) => e.slug === "biometric-sync")).toBe(false);
        (0, vitest_1.expect)(resB.body.entitlements.some((e) => e.slug === "okr-performance")).toBe(true);
        // Invalidating Tenant A via invalidateAuthMeCache must bust ONLY Tenant A (Tenant B remains HIT)
        (0, auth_me_cache_1.invalidateAuthMeCache)("user-a", "tenant-a");
        const resAAfterInv = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/hr/dashboard", {
            headers: {
                Authorization: "Bearer token-user-a",
                "X-App-Host": "alpha-corp.localhost:3000",
            },
        });
        const resBStillHit = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/me/dashboard", {
            headers: {
                Authorization: "Bearer token-user-b",
                "X-App-Host": "beta-labs.localhost:3000",
            },
        });
        (0, vitest_1.expect)(resAAfterInv.headers["x-bootstrap-cache"]).toBe("MISS");
        (0, vitest_1.expect)(resBStillHit.headers["x-bootstrap-cache"]).toBe("HIT");
        // Invalidating Tenant B via invalidateWorkspacePolicyCache must bust Tenant B too
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)("tenant-b");
        const resBAfterSubInv = await sendRequest(app, "GET", "/api/v1/workspace/bootstrap?pathname=/me/dashboard", {
            headers: {
                Authorization: "Bearer token-user-b",
                "X-App-Host": "beta-labs.localhost:3000",
            },
        });
        (0, vitest_1.expect)(resBAfterSubInv.headers["x-bootstrap-cache"]).toBe("MISS");
    });
});
// ── 2. Secure Single-Use Cross-Origin Handoff ─────────────────────────────────
(0, vitest_1.describe)("Phase 2 — Single-Use Cross-Origin Handoff & Open-Redirect Sanitization", () => {
    (0, vitest_1.beforeEach)(() => {
        (0, auth_routes_1.clearHandoffCodeStore)();
    });
    (0, vitest_1.it)("creates a 32-byte single-use handoff code, exchanges once, and rejects replays", async () => {
        const app = buildTestApp();
        // Unauthenticated call must be rejected
        const unauth = await sendRequest(app, "POST", "/api/auth/handoff-code", {
            body: { redirect: "/hr/payroll/people?tab=salaries" },
        });
        (0, vitest_1.expect)(unauth.status).toBe(401);
        // Authenticated creation binds token + safe redirect
        const created = await sendRequest(app, "POST", "/api/auth/handoff-code", {
            headers: { Authorization: "Bearer token-user-a" },
            body: { redirect: "/hr/payroll/people?tab=salaries" },
        });
        (0, vitest_1.expect)(created.status).toBe(200);
        (0, vitest_1.expect)(created.body.success).toBe(true);
        (0, vitest_1.expect)(typeof created.body.code).toBe("string");
        // 32 random bytes base64url encoded => 43 chars
        (0, vitest_1.expect)(created.body.code.length).toBeGreaterThanOrEqual(40);
        (0, vitest_1.expect)(created.body.redirect).toBe("/hr/payroll/people?tab=salaries");
        (0, vitest_1.expect)(created.body.expiresInSeconds).toBe(30);
        // Public exchange consumes & deletes code once
        const exchanged = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
            body: { code: created.body.code },
        });
        (0, vitest_1.expect)(exchanged.status).toBe(200);
        (0, vitest_1.expect)(exchanged.body.success).toBe(true);
        (0, vitest_1.expect)(exchanged.body.token).toBe("token-user-a");
        (0, vitest_1.expect)(exchanged.body.redirect).toBe("/hr/payroll/people?tab=salaries");
        (0, vitest_1.expect)(exchanged.body.userId).toBe("user-a");
        (0, vitest_1.expect)(exchanged.body.tenantId).toBe("tenant-a");
        // Replaying the exact same code MUST fail with 401
        const replay = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
            body: { code: created.body.code },
        });
        (0, vitest_1.expect)(replay.status).toBe(401);
        (0, vitest_1.expect)(replay.body.code).toBe("HANDOFF_CODE_INVALID");
    });
    (0, vitest_1.it)("rejects expired handoff codes with 401", async () => {
        const app = buildTestApp();
        const expired = (0, auth_routes_1.createHandoffCodeRecord)({
            userId: "user-a",
            tenantId: "tenant-a",
            token: "token-user-a",
            redirect: "/hr/employees",
            now: Date.now() - 60_000,
            ttlMs: 30_000,
        });
        const res = await sendRequest(app, "POST", "/api/auth/exchange-handoff", {
            body: { code: expired.code },
        });
        (0, vitest_1.expect)(res.status).toBe(401);
        (0, vitest_1.expect)(res.body.code).toBe("HANDOFF_CODE_EXPIRED");
    });
    (0, vitest_1.it)("rejects open-redirect payloads (//evil.com, https://evil.com, /\\evil.com) and allows safe relative paths", async () => {
        const app = buildTestApp();
        const malicious = [
            "//evil.com",
            "//evil.com/phish",
            "https://evil.com/steal",
            "http://evil.com",
            "/\\evil.com",
            "javascript:alert(1)",
            "/hr/dashboard\r\nSet-Cookie: a=b",
        ];
        for (const bad of malicious) {
            (0, vitest_1.expect)((0, auth_routes_1.sanitizeHandoffRedirect)(bad)).toBeNull();
            const res = await sendRequest(app, "POST", "/api/auth/handoff-code", {
                headers: { Authorization: "Bearer token-user-a" },
                body: { redirect: bad },
            });
            (0, vitest_1.expect)(res.status).toBe(400);
            (0, vitest_1.expect)(res.body.code).toBe("INVALID_REDIRECT");
        }
        (0, vitest_1.expect)((0, auth_routes_1.sanitizeHandoffRedirect)("/hr/payroll?step=2")).toBe("/hr/payroll?step=2");
        (0, vitest_1.expect)((0, auth_routes_1.sanitizeHandoffRedirect)("/me/leave?tab=policies")).toBe("/me/leave?tab=policies");
    });
});
// ── 3. Configurable WebRTC TURN Relay (GET /api/calls/ice-servers) ────────────
(0, vitest_1.describe)("Phase 2 — GET /api/calls/ice-servers (Configurable TURN + STUN Fallback)", () => {
    const originalEnv = {
        TURN_URL: process.env.TURN_URL,
        TURN_SERVER_URLS: process.env.TURN_SERVER_URLS,
        TURN_USERNAME: process.env.TURN_USERNAME,
        TURN_CREDENTIAL: process.env.TURN_CREDENTIAL,
        TURN_SHARED_SECRET: process.env.TURN_SHARED_SECRET,
    };
    (0, vitest_1.beforeEach)(() => {
        delete process.env.TURN_URL;
        delete process.env.TURN_SERVER_URLS;
        delete process.env.TURN_USERNAME;
        delete process.env.TURN_CREDENTIAL;
        delete process.env.TURN_SHARED_SECRET;
        (0, webrtc_ice_service_1.resetIceSettingsCache)();
    });
    (0, vitest_1.afterEach)(() => {
        for (const [key, val] of Object.entries(originalEnv)) {
            if (val === undefined) {
                delete process.env[key];
            }
            else {
                process.env[key] = val;
            }
        }
        (0, webrtc_ice_service_1.resetIceSettingsCache)();
    });
    (0, vitest_1.it)("requires authentication and falls back cleanly to Google STUN when TURN env vars are unset", async () => {
        const app = buildTestApp();
        const unauth = await sendRequest(app, "GET", "/api/calls/ice-servers");
        (0, vitest_1.expect)(unauth.status).toBe(401);
        const res = await sendRequest(app, "GET", "/api/calls/ice-servers", {
            headers: { Authorization: "Bearer token-user-a" },
        });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.success).toBe(true);
        (0, vitest_1.expect)(res.body.hasTurn).toBe(false);
        (0, vitest_1.expect)(Array.isArray(res.body.iceServers)).toBe(true);
        (0, vitest_1.expect)(res.body.iceServers).toEqual(res.body.data.iceServers);
        const allUrls = res.body.iceServers.flatMap((s) => Array.isArray(s.urls) ? s.urls : [s.urls]);
        (0, vitest_1.expect)(allUrls.some((u) => u.includes("stun.l.google.com"))).toBe(true);
        (0, vitest_1.expect)(allUrls.some((u) => u.startsWith("turn:") || u.startsWith("turns:"))).toBe(false);
    });
    (0, vitest_1.it)("returns configured TURN relay alongside Google STUN when TURN_URL, TURN_USERNAME, TURN_CREDENTIAL are set", async () => {
        process.env.TURN_URL = "turn:turn.masterhrms.example:3478,turns:turn.masterhrms.example:5349";
        process.env.TURN_USERNAME = "hrms-relay-user";
        process.env.TURN_CREDENTIAL = "hrms-relay-secret";
        const app = buildTestApp();
        const res = await sendRequest(app, "GET", "/api/calls/ice-servers", {
            headers: { Authorization: "Bearer token-user-a" },
        });
        (0, vitest_1.expect)(res.status).toBe(200);
        (0, vitest_1.expect)(res.body.success).toBe(true);
        (0, vitest_1.expect)(res.body.hasTurn).toBe(true);
        const turnEntry = res.body.iceServers.find((s) => {
            const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
            return urls.some((u) => u.startsWith("turn:") || u.startsWith("turns:"));
        });
        (0, vitest_1.expect)(turnEntry).toBeDefined();
        (0, vitest_1.expect)(turnEntry.urls).toEqual([
            "turn:turn.masterhrms.example:3478",
            "turns:turn.masterhrms.example:5349",
        ]);
        (0, vitest_1.expect)(turnEntry.username).toBe("hrms-relay-user");
        (0, vitest_1.expect)(turnEntry.credential).toBe("hrms-relay-secret");
        const stunEntry = res.body.iceServers.find((s) => {
            const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
            return urls.some((u) => u.includes("stun.l.google.com"));
        });
        (0, vitest_1.expect)(stunEntry).toBeDefined();
    });
});
