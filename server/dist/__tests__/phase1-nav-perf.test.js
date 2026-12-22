"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const { state, mockDb, mockSettingsService, mockAuditLogMutation, mockOutboxCreate } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        settingsGroups: new Map(),
        emailAccounts: [],
        profiles: [],
        todos: [],
        skills: [],
        assessments: [],
        criticalRoles: [],
        departments: [],
        employees: [],
        benefitPlans: [],
        benefitEnrollments: [],
        benefitClaims: [],
        esopGrants: [],
        surveys: [],
        surveyResponses: [],
        polls: [],
        socialPosts: [],
        kudosFeed: [],
        kudosReceivedSum: 150,
        kudosGivenSum: 50,
        redemptions: [],
        rewards: [],
    };
    const mockAuditLogMutation = vitest_1.vi.fn(async () => ({}));
    const mockOutboxCreate = vitest_1.vi.fn(async () => ({}));
    const mockSettingsService = {
        getGroup: vitest_1.vi.fn(async (scope, scopeId, group) => {
            const key = `${scope}:${scopeId || "global"}:${group}`;
            return { values: { ...(s.settingsGroups.get(key) || {}) }, sources: {} };
        }),
        setGroup: vitest_1.vi.fn(async (scope, scopeId, group, patch) => {
            const key = `${scope}:${scopeId || "global"}:${group}`;
            const prev = s.settingsGroups.get(key) || {};
            s.settingsGroups.set(key, { ...prev, ...patch });
            return { values: s.settingsGroups.get(key) };
        }),
    };
    const dbOps = {
        userEmailAccount: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.emailAccounts.filter((a) => !where?.tenantId || a.tenantId === where.tenantId);
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.emailAccounts.find((a) => (!where?.id || a.id === where.id) &&
                    (!where?.tenantId || a.tenantId === where.tenantId)) || null);
            }),
        },
        profile: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.profiles.filter((p) => !where?.tenantId || p.tenantId === where.tenantId);
            }),
        },
        workspaceTodo: {
            findMany: vitest_1.vi.fn(async ({ where, take }) => {
                let rows = s.todos.filter((t) => t.tenantId === where?.tenantId);
                if (where?.tag?.startsWith) {
                    rows = rows.filter((t) => String(t.tag || "").startsWith(where.tag.startsWith));
                }
                else if (typeof where?.tag === "string") {
                    rows = rows.filter((t) => t.tag === where.tag);
                }
                if (where?.userId) {
                    rows = rows.filter((t) => t.userId === where.userId);
                }
                if (typeof take === "number") {
                    rows = rows.slice(0, take);
                }
                return rows;
            }),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.todos.find((t) => {
                    if (where?.id && t.id !== where.id)
                        return false;
                    if (where?.tenantId && t.tenantId !== where.tenantId)
                        return false;
                    if (where?.tag?.startsWith && !String(t.tag || "").startsWith(where.tag.startsWith))
                        return false;
                    if (typeof where?.tag === "string" && t.tag !== where.tag)
                        return false;
                    return true;
                }) || null);
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `rem-${s.todos.length + 1}`,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    ...data,
                };
                s.todos.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.todos.findIndex((t) => t.id === where.id);
                if (idx === -1)
                    throw new Error("Not found");
                s.todos[idx] = { ...s.todos[idx], ...data, updatedAt: new Date() };
                return s.todos[idx];
            }),
            delete: vitest_1.vi.fn(async ({ where }) => {
                const idx = s.todos.findIndex((t) => t.id === where.id);
                if (idx === -1)
                    throw new Error("Not found");
                const [removed] = s.todos.splice(idx, 1);
                return removed;
            }),
        },
        sale: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        competencySkill: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.skills.filter((x) => x.tenantId === where?.tenantId)),
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = { id: `sk-${s.skills.length + 1}`, createdAt: new Date(), ...data };
                s.skills.push(row);
                return row;
            }),
        },
        employeeSkillAssessment: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.assessments.filter((x) => x.tenantId === where?.tenantId)),
        },
        successionCriticalRole: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.criticalRoles.filter((x) => x.tenantId === where?.tenantId)),
        },
        department: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.departments.filter((x) => x.tenantId === where?.tenantId)),
        },
        employee: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.employees.filter((x) => x.tenantId === where?.tenantId)),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (Array.isArray(where?.OR)) {
                        return where.OR.some((cond) => (cond.userId && e.userId === cond.userId) ||
                            (cond.email && e.email === cond.email));
                    }
                    return true;
                }) || null);
            }),
        },
        benefitPlan: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.benefitPlans.filter((x) => x.tenantId === where?.tenantId)),
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = { id: `plan-${s.benefitPlans.length + 1}`, status: "active", createdAt: new Date(), _count: { enrollments: 0 }, ...data };
                s.benefitPlans.push(row);
                return row;
            }),
        },
        employeeBenefitEnrollment: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.benefitEnrollments.filter((x) => x.tenantId === where?.tenantId)),
        },
        benefitClaim: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.benefitClaims.filter((x) => x.tenantId === where?.tenantId)),
        },
        esopGrant: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.esopGrants.filter((x) => x.tenantId === where?.tenantId)),
        },
        engagementSurvey: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.surveys.filter((x) => x.tenantId === where?.tenantId)),
        },
        engagementSurveyResponse: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.surveyResponses.filter((x) => x.tenantId === where?.tenantId)),
        },
        engagementPoll: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.polls.filter((x) => x.tenantId === where?.tenantId)),
        },
        socialWallPost: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.socialPosts.filter((x) => x.tenantId === where?.tenantId)),
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = {
                    id: `post-${s.socialPosts.length + 1}`,
                    likesCount: 0,
                    isPinned: false,
                    createdAt: new Date(),
                    author: { id: "emp-1", firstName: "Sarah", lastName: "Connor", position: "Engineer" },
                    ...data,
                };
                s.socialPosts.unshift(row);
                return row;
            }),
        },
        peerKudosTransaction: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.kudosFeed.filter((x) => x.tenantId === where?.tenantId)),
            aggregate: vitest_1.vi.fn(async ({ where }) => {
                if (where?.toEmployeeId) {
                    return { _sum: { points: s.kudosReceivedSum } };
                }
                return { _sum: { points: s.kudosGivenSum } };
            }),
        },
        rewardRedemption: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.redemptions.filter((x) => x.tenantId === where?.tenantId)),
        },
        rewardCatalogItem: {
            findMany: vitest_1.vi.fn(async ({ where }) => s.rewards.filter((x) => x.tenantId === where?.tenantId)),
        },
    };
    return {
        state: s,
        mockDb: dbOps,
        mockSettingsService,
        mockAuditLogMutation,
        mockOutboxCreate,
    };
});
vitest_1.vi.mock("../prisma", () => ({
    prisma: mockDb,
    rawPrisma: mockDb,
}));
vitest_1.vi.mock("../context/tenant-context", () => ({
    getTenantDb: () => mockDb,
}));
vitest_1.vi.mock("../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        req.tenantId = state.user.tenantId;
        return next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId;
        return next();
    },
}));
vitest_1.vi.mock("../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
    checkTenantEntitlement: vitest_1.vi.fn(async () => ({ entitled: true, type: "addon", key: "email-box", status: "active" })),
}));
vitest_1.vi.mock("../services/settings/settings.service", () => ({
    SettingsService: mockSettingsService,
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        logMutation: mockAuditLogMutation,
    },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: {
        createOutboxEvent: mockOutboxCreate,
    },
}));
const mail_routes_1 = require("../routes/mail.routes");
const internal_reminders_routes_1 = require("../modules/internal-reminders/internal-reminders.routes");
const internal_reminders_service_1 = require("../modules/internal-reminders/internal-reminders.service");
const wave3_talent_ewa_ai_routes_1 = require("../routes/wave3-talent-ewa-ai.routes");
const benefits_admin_routes_1 = require("../routes/benefits-admin.routes");
const engagement_suite_routes_1 = require("../routes/engagement-suite.routes");
function makeApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/mail", mail_routes_1.mailRouter);
    app.use("/api/internal-reminders", internal_reminders_routes_1.internalRemindersRouter);
    app.use("/api/hr/succession-skills", wave3_talent_ewa_ai_routes_1.hrSuccessionSkillsRouter);
    app.use("/api/hr/benefits", benefits_admin_routes_1.hrBenefitsRouter);
    app.use("/api/me/engagement", engagement_suite_routes_1.meEngagementRouter);
    return app;
}
async function request(app, method, urlPath, body) {
    const server = app.listen(0);
    const addr = server.address();
    try {
        const payload = body !== undefined ? JSON.stringify(body) : undefined;
        return await new Promise((resolve, reject) => {
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path: urlPath,
                method,
                headers: payload
                    ? {
                        "Content-Type": "application/json",
                        "Content-Length": Buffer.byteLength(payload),
                    }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                    const raw = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = raw ? JSON.parse(raw) : null;
                    }
                    catch {
                        json = raw;
                    }
                    resolve({ status: res.statusCode || 0, json });
                });
            });
            req.on("error", reject);
            if (payload)
                req.write(payload);
            req.end();
        });
    }
    finally {
        await new Promise((r) => server.close(() => r()));
    }
}
(0, vitest_1.describe)("Phase 1 Nav & Perf: Mail Tenant-Settings Cache, Reminders Delete & Overview Speedups", () => {
    const app = makeApp();
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        (0, mail_routes_1.invalidateMailTenantSettingsCache)();
        (0, internal_reminders_service_1.invalidateInternalRemindersCache)();
        (0, wave3_talent_ewa_ai_routes_1.invalidateSuccessionOverviewCache)();
        (0, benefits_admin_routes_1.invalidateBenefitsOverviewCache)();
        (0, engagement_suite_routes_1.invalidateMeEngagementHubCache)();
        state.settingsGroups.clear();
        state.settingsGroups.set("TENANT:tenant-a:mail", {
            "mail.tenant_settings": { fromDisplayName: "Tenant A HR", dailyQuota: 500 },
            "mail.module_routing": { payroll: { kind: "platform" } },
            "mail.shared_mailboxes": [],
        });
        state.settingsGroups.set("TENANT:tenant-b:mail", {
            "mail.tenant_settings": { fromDisplayName: "Tenant B Ops", dailyQuota: 200 },
            "mail.module_routing": {},
            "mail.shared_mailboxes": [],
        });
        state.emailAccounts = [
            {
                id: "acc-a1",
                tenantId: "tenant-a",
                userId: "u-admin-a",
                email: "hr@tenant-a.com",
                displayName: "Tenant A Mailbox",
                provider: "google",
                status: "CONNECTED",
                isDefault: true,
            },
            {
                id: "acc-b1",
                tenantId: "tenant-b",
                userId: "u-admin-b",
                email: "ops@tenant-b.com",
                displayName: "Tenant B Mailbox",
                provider: "smtp",
                status: "CONNECTED",
                isDefault: true,
            },
        ];
        state.profiles = [
            { tenantId: "tenant-a", userId: "u-admin-a", fullName: "Alice Admin", email: "alice@tenant-a.com" },
            { tenantId: "tenant-b", userId: "u-admin-b", fullName: "Bob Admin", email: "bob@tenant-b.com" },
        ];
        state.todos = [
            {
                id: "rem-own-1",
                tenantId: "tenant-a",
                userId: "u-emp-1",
                title: "Submit Q4 Appraisal",
                description: "[ENTITY_LINK:type=HR;id=appr-1;reminderType=MANUAL]\nFinish before Friday",
                priority: "high",
                tag: "reminder:hr",
                dueDate: new Date("2026-12-28T00:00:00.000Z"),
                completed: false,
                createdAt: new Date("2026-12-20T00:00:00.000Z"),
                updatedAt: new Date("2026-12-20T00:00:00.000Z"),
            },
            {
                id: "rem-other-2",
                tenantId: "tenant-a",
                userId: "u-emp-2",
                title: "Renew Insurance",
                description: "[ENTITY_LINK:type=HR;id=ins-1;reminderType=MANUAL]\nCheck policy",
                priority: "medium",
                tag: "reminder:hr",
                dueDate: new Date("2026-12-30T00:00:00.000Z"),
                completed: false,
                createdAt: new Date("2026-12-20T00:00:00.000Z"),
                updatedAt: new Date("2026-12-20T00:00:00.000Z"),
            },
            {
                id: "plain-todo-3",
                tenantId: "tenant-a",
                userId: "u-emp-1",
                title: "Regular Personal Task",
                description: "Not a reminder",
                priority: "low",
                tag: "personal",
                dueDate: null,
                completed: false,
                createdAt: new Date("2026-12-20T00:00:00.000Z"),
                updatedAt: new Date("2026-12-20T00:00:00.000Z"),
            },
        ];
        state.skills = [
            { id: "sk-1", tenantId: "tenant-a", name: "TypeScript", category: "technical", description: null, targetLevel: 4, createdAt: new Date() },
        ];
        state.assessments = [
            {
                id: "as-1",
                tenantId: "tenant-a",
                employeeId: "emp-1",
                skillId: "sk-1",
                currentLevel: 2,
                targetLevel: 4,
                assessedBy: "HR",
                notes: null,
                assessedAt: new Date(),
                employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor", position: "Lead" },
                skill: { id: "sk-1", name: "TypeScript", category: "technical" },
            },
        ];
        state.criticalRoles = [
            {
                id: "role-1",
                tenantId: "tenant-a",
                roleTitle: "VP Engineering",
                departmentId: "dept-1",
                incumbentEmployeeId: "emp-1",
                criticality: "mission_critical",
                riskOfLoss: "high",
                createdAt: new Date(),
                department: { id: "dept-1", name: "Engineering" },
                incumbent: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
                nominations: [],
            },
        ];
        state.departments = [{ id: "dept-1", tenantId: "tenant-a", name: "Engineering" }];
        state.employees = [
            {
                id: "emp-1",
                tenantId: "tenant-a",
                userId: "u-emp-1",
                email: "sarah@tenant-a.com",
                employeeCode: "TSV001",
                firstName: "Sarah",
                lastName: "Connor",
                position: "Lead",
                dateOfBirth: new Date("1992-12-25T00:00:00.000Z"),
                joinedAt: new Date("2024-01-10T00:00:00.000Z"),
            },
            {
                id: "emp-2",
                tenantId: "tenant-a",
                userId: "u-emp-2",
                email: "kavya@tenant-a.com",
                employeeCode: "TSV002",
                firstName: "Kavya",
                lastName: "Nair",
                position: "Designer",
                dateOfBirth: null,
                joinedAt: new Date("2025-02-01T00:00:00.000Z"),
            },
        ];
        state.benefitPlans = [
            {
                id: "bp-1",
                tenantId: "tenant-a",
                name: "Family GMC 5L",
                planType: "gmc_health",
                insurerName: "Star Health",
                policyNumber: "POL-123",
                baseSumInsured: 500000,
                employerContributionAnnual: 12000,
                employeeTopUpRatePct: 1.25,
                maxDependents: 5,
                enrollmentOpenUntil: null,
                status: "active",
                createdAt: new Date(),
                _count: { enrollments: 1 },
            },
        ];
        state.benefitEnrollments = [
            {
                id: "be-1",
                tenantId: "tenant-a",
                benefitPlanId: "bp-1",
                employeeId: "emp-1",
                monthlyPayrollDeduction: 450,
                status: "active",
                enrolledAt: new Date(),
                benefitPlan: { id: "bp-1", name: "Family GMC 5L", planType: "gmc_health", insurerName: "Star Health" },
                employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
            },
        ];
        state.benefitClaims = [
            {
                id: "bc-1",
                tenantId: "tenant-a",
                enrollmentId: "be-1",
                employeeId: "emp-1",
                claimNumber: "CLM-1",
                hospitalName: "Apollo",
                admissionDate: new Date(),
                claimAmount: 15000,
                approvedAmount: null,
                claimType: "cashless",
                status: "submitted",
                remarks: null,
                createdAt: new Date(),
                employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
                enrollment: { id: "be-1", benefitPlan: { name: "Family GMC 5L" } },
            },
        ];
        state.esopGrants = [
            {
                id: "esop-1",
                tenantId: "tenant-a",
                employeeId: "emp-1",
                grantCode: "ESOP-2025-A1",
                grantDate: new Date("2024-01-01T00:00:00.000Z"),
                totalOptions: 1000,
                exercisePriceInr: 10,
                fairMarketValueInr: 250,
                vestingMonths: 48,
                cliffMonths: 12,
                vestingFrequency: "monthly",
                exercisedOptions: 0,
                status: "active",
                employee: { id: "emp-1", employeeCode: "TSV001", firstName: "Sarah", lastName: "Connor" },
            },
        ];
        state.surveys = [
            {
                id: "sv-1",
                tenantId: "tenant-a",
                title: "Q4 Pulse",
                description: "Quick pulse",
                surveyType: "enps",
                isAnonymous: true,
                status: "active",
                questionsJson: [],
                startsAt: null,
                endsAt: null,
                createdAt: new Date(),
            },
        ];
        state.surveyResponses = [];
        state.polls = [
            {
                id: "poll-1",
                tenantId: "tenant-a",
                question: "Offsite venue?",
                optionsJson: [{ id: "o1", label: "Goa" }, { id: "o2", label: "Coorg" }],
                isAnonymous: true,
                status: "active",
                expiresAt: null,
                createdAt: new Date(),
                votes: [],
            },
        ];
        state.socialPosts = [
            {
                id: "post-1",
                tenantId: "tenant-a",
                authorEmployeeId: "emp-1",
                postType: "update",
                content: "Welcome aboard!",
                tagsJson: [],
                likedByJson: [],
                likesCount: 0,
                isPinned: false,
                createdAt: new Date(),
                author: { id: "emp-1", firstName: "Sarah", lastName: "Connor", position: "Lead" },
            },
        ];
        state.kudosFeed = [];
        state.redemptions = [];
        state.rewards = [
            { id: "rw-1", tenantId: "tenant-a", title: "Amazon Voucher", description: null, category: "voucher", pointsCost: 100, stockCount: 5, isActive: true },
        ];
    });
    // ── 1. Mail Tenant-Settings 30s Per-Tenant Cache ────────────────────────
    (0, vitest_1.describe)("GET/PUT/POST /api/mail/tenant-settings cache, invalidation & tenant isolation", () => {
        (0, vitest_1.it)("caches GET responses per tenant, hits with 0 extra DB reads, and isolates tenants strictly", async () => {
            state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
            const first = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(first.status).toBe(200);
            (0, vitest_1.expect)(first.json.success).toBe(true);
            (0, vitest_1.expect)(first.json.settings.fromDisplayName).toBe("Tenant A HR");
            (0, vitest_1.expect)(first.json.connectedAccounts).toHaveLength(1);
            (0, vitest_1.expect)(first.json.connectedAccounts[0].email).toBe("hr@tenant-a.com");
            // Bundle reads TENANT mail settings group ONCE (not 3x) + PLATFORM email group ONCE
            const tenantMailReadsAfterFirst = mockSettingsService.getGroup.mock.calls.filter(([scope, sid, grp]) => scope === "TENANT" && sid === "tenant-a" && grp === "mail").length;
            (0, vitest_1.expect)(tenantMailReadsAfterFirst).toBe(1);
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany.mock.calls[0][0]).toHaveProperty("select");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany.mock.calls[0][0]).toHaveProperty("take", 200);
            // Second GET for Tenant A hits 30s cache — zero extra DB reads
            const second = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(second.status).toBe(200);
            (0, vitest_1.expect)(second.json.settings.fromDisplayName).toBe("Tenant A HR");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)((0, mail_routes_1.getMailTenantSettingsCacheStats)().size).toBe(1);
            // Tenant B must NEVER receive Tenant A's cached settings
            state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
            const tenantBRes = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(tenantBRes.status).toBe(200);
            (0, vitest_1.expect)(tenantBRes.json.settings.fromDisplayName).toBe("Tenant B Ops");
            (0, vitest_1.expect)(tenantBRes.json.connectedAccounts[0].email).toBe("ops@tenant-b.com");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);
            (0, vitest_1.expect)((0, mail_routes_1.getMailTenantSettingsCacheStats)().size).toBe(2);
        });
        (0, vitest_1.it)("invalidates only the mutated tenant's cache on PUT and POST /tenant-settings", async () => {
            // Prime both Tenant A and Tenant B caches
            state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
            await request(app, "GET", "/api/mail/tenant-settings");
            state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
            await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);
            // PUT update on Tenant A invalidates Tenant A only
            state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
            const putRes = await request(app, "PUT", "/api/mail/tenant-settings", {
                settings: { fromDisplayName: "Tenant A Updated via PUT", dailyQuota: 750 },
            });
            (0, vitest_1.expect)(putRes.status).toBe(200);
            (0, vitest_1.expect)(putRes.json.settings.fromDisplayName).toBe("Tenant A Updated via PUT");
            // Tenant B remains cached (still 2 calls)
            state.user = { userId: "u-admin-b", tenantId: "tenant-b", email: "bob@tenant-b.com", roles: ["tenant_admin"] };
            const bAfterPut = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(bAfterPut.status).toBe(200);
            (0, vitest_1.expect)(bAfterPut.json.settings.fromDisplayName).toBe("Tenant B Ops");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(2);
            // Tenant A refetches fresh settings (3rd call)
            state.user = { userId: "u-admin-a", tenantId: "tenant-a", email: "alice@tenant-a.com", roles: ["tenant_admin"] };
            const aAfterPut = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(aAfterPut.status).toBe(200);
            (0, vitest_1.expect)(aAfterPut.json.settings.fromDisplayName).toBe("Tenant A Updated via PUT");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(3);
            // POST update on Tenant A also invalidates Tenant A cache
            const postRes = await request(app, "POST", "/api/mail/tenant-settings", {
                settings: { fromDisplayName: "Tenant A Updated via POST", dailyQuota: 900 },
            });
            (0, vitest_1.expect)(postRes.status).toBe(200);
            const aAfterPost = await request(app, "GET", "/api/mail/tenant-settings");
            (0, vitest_1.expect)(aAfterPost.status).toBe(200);
            (0, vitest_1.expect)(aAfterPost.json.settings.fromDisplayName).toBe("Tenant A Updated via POST");
            (0, vitest_1.expect)(mockDb.userEmailAccount.findMany).toHaveBeenCalledTimes(4);
        });
    });
    // ── 2. Internal Reminders List Optimization & Safe DELETE (M-P1-25, M-P1-28) ──
    (0, vitest_1.describe)("GET/DELETE /api/internal-reminders optimization & safe delete RBAC", () => {
        (0, vitest_1.it)("uses lean select + bounded take on GET and caches repeated reads until mutated", async () => {
            state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };
            const r1 = await request(app, "GET", "/api/internal-reminders?limit=50");
            (0, vitest_1.expect)(r1.status).toBe(200);
            (0, vitest_1.expect)(r1.json.success).toBe(true);
            (0, vitest_1.expect)(r1.json.reminders).toHaveLength(2);
            (0, vitest_1.expect)(mockDb.workspaceTodo.findMany).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(mockDb.workspaceTodo.findMany.mock.calls[0][0]).toMatchObject({
                take: 50,
                select: vitest_1.expect.objectContaining({ id: true, title: true, dueDate: true }),
            });
            // Second GET hits short-TTL cache
            const r2 = await request(app, "GET", "/api/internal-reminders?limit=50");
            (0, vitest_1.expect)(r2.status).toBe(200);
            (0, vitest_1.expect)(mockDb.workspaceTodo.findMany).toHaveBeenCalledTimes(1);
        });
        (0, vitest_1.it)("enforces owner/admin RBAC and reminder tag scope on DELETE /api/internal-reminders/:id", async () => {
            // Employee cannot delete another employee's reminder -> 403
            state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };
            const forbidden = await request(app, "DELETE", "/api/internal-reminders/rem-other-2");
            (0, vitest_1.expect)(forbidden.status).toBe(403);
            (0, vitest_1.expect)(forbidden.json.code).toBe("REMINDER_DELETE_FORBIDDEN");
            (0, vitest_1.expect)(mockDb.workspaceTodo.delete).not.toHaveBeenCalled();
            // Cannot delete a non-reminder WorkspaceTodo through /api/internal-reminders -> 404
            const nonReminder = await request(app, "DELETE", "/api/internal-reminders/plain-todo-3");
            (0, vitest_1.expect)(nonReminder.status).toBe(404);
            (0, vitest_1.expect)(mockDb.workspaceTodo.delete).not.toHaveBeenCalled();
            // Owner can delete own reminder -> 200 + audited + cache invalidated
            const ownDel = await request(app, "DELETE", "/api/internal-reminders/rem-own-1");
            (0, vitest_1.expect)(ownDel.status).toBe(200);
            (0, vitest_1.expect)(ownDel.json.success).toBe(true);
            (0, vitest_1.expect)(ownDel.json.deletedId).toBe("rem-own-1");
            (0, vitest_1.expect)(mockAuditLogMutation).toHaveBeenCalledWith(vitest_1.expect.objectContaining({ action: "reminder.deleted", entityId: "rem-own-1" }));
            // HR Admin can delete another employee's reminder in the same tenant -> 200
            state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };
            const adminDel = await request(app, "DELETE", "/api/internal-reminders/rem-other-2");
            (0, vitest_1.expect)(adminDel.status).toBe(200);
            (0, vitest_1.expect)(adminDel.json.deletedId).toBe("rem-other-2");
        });
    });
    // ── 3. Optimized Overview / Hub Endpoints Preserve Exact Response Shape ──
    (0, vitest_1.describe)("Optimized HR Overview & ESS Engagement Hub response shape preservation", () => {
        (0, vitest_1.it)("GET /api/hr/succession-skills/overview preserves full shape, uses lean selects, caches & invalidates on POST", async () => {
            state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };
            const res1 = await request(app, "GET", "/api/hr/succession-skills/overview");
            (0, vitest_1.expect)(res1.status).toBe(200);
            (0, vitest_1.expect)(res1.json).toEqual(vitest_1.expect.objectContaining({
                benchMetrics: vitest_1.expect.any(Object),
                skills: vitest_1.expect.any(Array),
                assessments: vitest_1.expect.any(Array),
                criticalRoles: vitest_1.expect.any(Array),
                departments: vitest_1.expect.any(Array),
                employees: vitest_1.expect.any(Array),
                stats: vitest_1.expect.objectContaining({
                    totalSkills: 1,
                    totalAssessments: 1,
                }),
            }));
            (0, vitest_1.expect)(res1.json.assessments[0]).toHaveProperty("gapInfo");
            (0, vitest_1.expect)(mockDb.competencySkill.findMany.mock.calls[0][0]).toHaveProperty("select");
            (0, vitest_1.expect)(mockDb.competencySkill.findMany.mock.calls[0][0]).toHaveProperty("take", 200);
            // Cache hit
            await request(app, "GET", "/api/hr/succession-skills/overview");
            (0, vitest_1.expect)(mockDb.competencySkill.findMany).toHaveBeenCalledTimes(1);
            // Mutation invalidates cache
            const createSkill = await request(app, "POST", "/api/hr/succession-skills/skills", {
                name: "System Design",
                category: "technical",
                targetLevel: 5,
            });
            (0, vitest_1.expect)(createSkill.status).toBe(201);
            const res2 = await request(app, "GET", "/api/hr/succession-skills/overview");
            (0, vitest_1.expect)(res2.status).toBe(200);
            (0, vitest_1.expect)(res2.json.stats.totalSkills).toBe(2);
            (0, vitest_1.expect)(mockDb.competencySkill.findMany).toHaveBeenCalledTimes(2);
        });
        (0, vitest_1.it)("GET /api/hr/benefits/overview preserves full shape, uses lean selects, caches & invalidates on POST", async () => {
            state.user = { userId: "u-hr-1", tenantId: "tenant-a", email: "hr@tenant-a.com", roles: ["hr_admin"] };
            const res1 = await request(app, "GET", "/api/hr/benefits/overview");
            (0, vitest_1.expect)(res1.status).toBe(200);
            (0, vitest_1.expect)(res1.json).toEqual(vitest_1.expect.objectContaining({
                stats: vitest_1.expect.objectContaining({
                    activePlans: 1,
                    enrolledEmployees: 1,
                    monthlyPayrollDeductionsInr: 450,
                    openClaims: 1,
                    totalEsopOptions: 1000,
                }),
                plans: vitest_1.expect.any(Array),
                enrollments: vitest_1.expect.any(Array),
                claims: vitest_1.expect.any(Array),
                esopGrants: vitest_1.expect.any(Array),
                employees: vitest_1.expect.any(Array),
            }));
            (0, vitest_1.expect)(res1.json.esopGrants[0]).toHaveProperty("vesting");
            (0, vitest_1.expect)(mockDb.benefitPlan.findMany.mock.calls[0][0]).toHaveProperty("select");
            (0, vitest_1.expect)(mockDb.benefitPlan.findMany.mock.calls[0][0]).toHaveProperty("take", 100);
            // Cache hit
            await request(app, "GET", "/api/hr/benefits/overview");
            (0, vitest_1.expect)(mockDb.benefitPlan.findMany).toHaveBeenCalledTimes(1);
            // Mutation invalidates cache
            const createPlan = await request(app, "POST", "/api/hr/benefits/plans", {
                name: "Group Term Life",
                planType: "gtl_term_life",
                baseSumInsured: 1000000,
            });
            (0, vitest_1.expect)(createPlan.status).toBe(201);
            const res2 = await request(app, "GET", "/api/hr/benefits/overview");
            (0, vitest_1.expect)(res2.status).toBe(200);
            (0, vitest_1.expect)(res2.json.stats.activePlans).toBe(2);
            (0, vitest_1.expect)(mockDb.benefitPlan.findMany).toHaveBeenCalledTimes(2);
        });
        (0, vitest_1.it)("GET /api/me/engagement/hub preserves full shape, aggregates kudos sums, caches & invalidates on POST", async () => {
            state.user = { userId: "u-emp-1", tenantId: "tenant-a", email: "sarah@tenant-a.com", roles: ["employee"] };
            const res1 = await request(app, "GET", "/api/me/engagement/hub");
            (0, vitest_1.expect)(res1.status).toBe(200);
            (0, vitest_1.expect)(res1.json).toEqual(vitest_1.expect.objectContaining({
                employee: vitest_1.expect.objectContaining({ id: "emp-1" }),
                wallet: vitest_1.expect.objectContaining({
                    availableBalance: 150,
                    totalEarned: 150,
                    remainingMonthlyAllowance: 150,
                }),
                pendingSurveys: vitest_1.expect.any(Array),
                activePolls: vitest_1.expect.any(Array),
                socialPosts: vitest_1.expect.any(Array),
                kudosFeed: vitest_1.expect.any(Array),
                celebrations: vitest_1.expect.any(Array),
                rewards: vitest_1.expect.any(Array),
                myRedemptions: vitest_1.expect.any(Array),
                colleagues: vitest_1.expect.any(Array),
            }));
            // Uses aggregate instead of unbounded findMany for received/given points
            (0, vitest_1.expect)(mockDb.peerKudosTransaction.aggregate).toHaveBeenCalledTimes(2);
            (0, vitest_1.expect)(mockDb.engagementSurvey.findMany.mock.calls[0][0]).toHaveProperty("take", 50);
            // Cache hit
            await request(app, "GET", "/api/me/engagement/hub");
            (0, vitest_1.expect)(mockDb.socialWallPost.findMany).toHaveBeenCalledTimes(1);
            // Posting to social wall invalidates cache
            const postRes = await request(app, "POST", "/api/me/engagement/wall", {
                content: "Great sprint everyone!",
                postType: "update",
            });
            (0, vitest_1.expect)(postRes.status).toBe(201);
            const res2 = await request(app, "GET", "/api/me/engagement/hub");
            (0, vitest_1.expect)(res2.status).toBe(200);
            (0, vitest_1.expect)(res2.json.socialPosts).toHaveLength(2);
            (0, vitest_1.expect)(mockDb.socialWallPost.findMany).toHaveBeenCalledTimes(2);
        });
    });
    // ── 4. Frontend Nav, Payroll Redirects, Polling & Lazy Shell Guards ──
    (0, vitest_1.describe)("CMS Phase 1 Sidebar, Redirects, Global Polling & Addon Lock structural checks", () => {
        const repoRoot = path_1.default.resolve(__dirname, "..", "..", "..");
        (0, vitest_1.it)("collapses Payroll Management in hr-sidebar.ts to 4 clean hubs and adds HR Helpdesk + Workflow Studio", () => {
            const src = fs_1.default.readFileSync(path_1.default.join(repoRoot, "CMS", "src", "nav", "hr-sidebar.ts"), "utf8");
            const payrollMatch = src.match(/label:\s*"Payroll Management"[\s\S]*?children:\s*\[([\s\S]*?)\]/);
            (0, vitest_1.expect)(payrollMatch).not.toBeNull();
            const payrollPaths = Array.from(payrollMatch[1].matchAll(/path:\s*"([^"]+)"/g)).map((m) => m[1]);
            (0, vitest_1.expect)(payrollPaths).toEqual([
                "/hr/payroll",
                "/hr/payroll/people",
                "/hr/payroll/compliance",
                "/hr/payroll/settings",
            ]);
            (0, vitest_1.expect)(src).toContain('label: "HR Helpdesk", path: "/hr/helpdesk"');
            (0, vitest_1.expect)(src).toContain('label: "Workflow Studio", path: "/workflows"');
        });
        (0, vitest_1.it)("configures zero-break legacy payroll ?tab= redirects in next.config.ts without breaking /hr/payroll/runs/[id]", () => {
            const cfg = fs_1.default.readFileSync(path_1.default.join(repoRoot, "CMS", "next.config.ts"), "utf8");
            const requiredPairs = [
                ["/hr/payroll/setup", "/hr/payroll/settings?tab=statutory"],
                ["/hr/payroll/command-hub", "/hr/payroll"],
                ["/hr/payroll/runs", "/hr/payroll?tab=history"],
                ["/hr/payroll/approvals", "/hr/payroll?tab=approvals"],
                ["/hr/payroll/disbursements", "/hr/payroll?tab=disbursements"],
                ["/hr/payroll/employee-salaries", "/hr/payroll/people?tab=salaries"],
                ["/hr/payroll/reimbursements-loans", "/hr/payroll/people?tab=claims-loans-ewa"],
                ["/hr/payroll/ewa", "/hr/payroll/people?tab=claims-loans-ewa"],
                ["/hr/payroll/contractors", "/hr/payroll/people?tab=contractors"],
                ["/hr/payroll/final-pay", "/hr/payroll/people?tab=increments-fnf"],
                ["/hr/payroll/filings", "/hr/payroll/compliance?tab=filings"],
                ["/hr/payroll/statutory-registers", "/hr/payroll/compliance?tab=registers"],
                ["/hr/payroll/tax", "/hr/payroll/compliance?tab=tax-yearend"],
                ["/hr/payroll/labour-codes", "/hr/payroll/compliance?tab=labour-codes"],
                ["/hr/payroll/structures", "/hr/payroll/settings?tab=structures"],
                ["/hr/payroll/components", "/hr/payroll/settings?tab=structures"],
                ["/hr/payroll/banking", "/hr/payroll/settings?tab=banking"],
                ["/hr/payroll/guardrails", "/hr/payroll/settings?tab=guardrails"],
            ];
            for (const [source, destination] of requiredPairs) {
                (0, vitest_1.expect)(cfg).toContain(`source: '${source}', destination: '${destination}'`);
            }
            // Must NOT wildcard-redirect /hr/payroll/runs/:path*
            (0, vitest_1.expect)(cfg).not.toContain("/hr/payroll/runs/:");
        });
        (0, vitest_1.it)("sets global refetchIntervalInBackground: false, lazy-loads WorkspaceShell drawers & fixes ESS addon lock CTA", () => {
            const providers = fs_1.default.readFileSync(path_1.default.join(repoRoot, "CMS", "src", "components", "providers", "AppProviders.tsx"), "utf8");
            (0, vitest_1.expect)(providers).toContain("refetchIntervalInBackground: false");
            const shell = fs_1.default.readFileSync(path_1.default.join(repoRoot, "CMS", "src", "components", "layout", "WorkspaceShell.tsx"), "utf8");
            (0, vitest_1.expect)(shell).toContain('import dynamic from "next/dynamic"');
            (0, vitest_1.expect)(shell).toContain("AICopilotWidget = dynamic(");
            (0, vitest_1.expect)(shell).toContain("WorkspaceCommandDialog = dynamic(");
            (0, vitest_1.expect)(shell).toContain("RealtimeNotificationDrawer = dynamic(");
            (0, vitest_1.expect)(shell).toContain('data-testid="topbar-common-apps"');
            (0, vitest_1.expect)(shell).toContain("/me/calendar");
            (0, vitest_1.expect)(shell).toContain("/me/todo");
            const addonLock = fs_1.default.readFileSync(path_1.default.join(repoRoot, "CMS", "src", "components", "addon-not-installed.tsx"), "utf8");
            (0, vitest_1.expect)(addonLock).toContain("Contact your HR or Workspace Administrator to enable this add-on");
            (0, vitest_1.expect)(addonLock).toContain('currentPath.startsWith("/me")');
        });
    });
});
