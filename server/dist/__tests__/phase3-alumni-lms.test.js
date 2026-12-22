"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockDb, mockAuditLogMutation } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        settingsStore: new Map(),
        employees: [],
        exits: [],
        fnfSettlements: [],
        payslips: [],
        taxDeclarations: [],
        generatedLetters: [],
        documentRequests: [],
        skillAssessments: [],
        auditLogs: [],
    };
    const mockAuditLogMutation = vitest_1.vi.fn(async (params) => {
        const entry = { id: `audit-${s.auditLogs.length + 1}`, createdAt: new Date(), ...params };
        s.auditLogs.push(entry);
        return entry;
    });
    const dbOps = {
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const k = `${where?.scopeId || "t-1"}:${where?.key}`;
                return s.settingsStore.get(k) || null;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const scopeId = where?.scope_scopeId_key?.scopeId || "t-1";
                const key = where?.scope_scopeId_key?.key;
                const k = `${scopeId}:${key}`;
                const existing = s.settingsStore.get(k);
                const next = existing
                    ? { ...existing, ...update, valueJson: update.valueJson }
                    : { id: `set-${Date.now()}`, ...create };
                s.settingsStore.set(k, next);
                return next;
            }),
        },
        employee: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id !== where.id)
                        return false;
                    if (where?.userId && e.userId !== where.userId)
                        return false;
                    if (where?.email?.equals) {
                        if (e.email.toLowerCase() !== String(where.email.equals).toLowerCase())
                            return false;
                    }
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.employees.filter((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id?.in && !where.id.in.includes(e.id))
                        return false;
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                });
            }),
        },
        employeeExit: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.exits.find((ex) => {
                    if (where?.tenantId && ex.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && ex.id !== where.id)
                        return false;
                    if (where?.employeeId && ex.employeeId !== where.employeeId)
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.exits.filter((ex) => {
                    if (where?.tenantId && ex.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && ex.employeeId !== where.employeeId)
                        return false;
                    return true;
                });
            }),
            update: vitest_1.vi.fn(async () => {
                throw new Error("CRITICAL: Closed EmployeeExit must NEVER be reopened/updated by Post-F&F!");
            }),
        },
        fnfSettlement: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (s.fnfSettlements.find((f) => {
                    if (where?.tenantId && f.tenantId !== where.tenantId)
                        return false;
                    if (where?.OR) {
                        return where.OR.some((cond) => (cond.exitId && f.exitId === cond.exitId) ||
                            (cond.employeeId && f.employeeId === cond.employeeId));
                    }
                    if (where?.employeeId && f.employeeId !== where.employeeId)
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.fnfSettlements.filter((f) => {
                    if (where?.tenantId && f.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && f.employeeId !== where.employeeId)
                        return false;
                    return true;
                });
            }),
            update: vitest_1.vi.fn(async () => {
                throw new Error("CRITICAL: Closed FnfSettlement must NEVER be reopened/updated by Post-F&F!");
            }),
        },
        payslip: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.payslips.filter((p) => {
                    if (where?.tenantId && p.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && p.employeeId !== where.employeeId)
                        return false;
                    if (where?.isPublished !== undefined && p.isPublished !== where.isPublished)
                        return false;
                    return true;
                });
            }),
        },
        employeeTaxDeclaration: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.taxDeclarations.filter((d) => (!where?.tenantId || d.tenantId === where.tenantId) &&
                    (!where?.employeeId || d.employeeId === where.employeeId));
            }),
        },
        generatedLetter: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.generatedLetters.filter((l) => (!where?.tenantId || l.tenantId === where.tenantId) &&
                    (!where?.employeeId || l.employeeId === where.employeeId));
            }),
        },
        documentRequest: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.documentRequests.filter((r) => (!where?.tenantId || r.tenantId === where.tenantId) &&
                    (!where?.employeeId || r.employeeId === where.employeeId));
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const row = {
                    id: `docreq-${s.documentRequests.length + 1}`,
                    createdAt: new Date(),
                    issuedAt: null,
                    ...data,
                };
                s.documentRequests.unshift(row);
                return row;
            }),
        },
        employeeSkillAssessment: {
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return s.skillAssessments.filter((a) => !where?.tenantId || a.tenantId === where.tenantId);
            }),
        },
    };
    return { state: s, mockDb: dbOps, mockAuditLogMutation };
});
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../context/tenant-context.js", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: { logMutation: mockAuditLogMutation },
}));
vitest_1.vi.mock("../services/audit.service.js", () => ({
    AuditService: { logMutation: mockAuditLogMutation },
}));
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
        return next();
    },
}));
vitest_1.vi.mock("../middleware/tenant-context.middleware.js", () => ({
    resolveTenantContext: (req, _res, next) => {
        req.tenantId = req.user?.tenantId || "t-1";
        return next();
    },
}));
const alumni_lms_routes_1 = require("../routes/alumni-lms.routes");
function buildTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/me/lifecycle/alumni", alumni_lms_routes_1.meAlumniRouter);
    app.use("/api/v1/hr/lifecycle/post-fnf", alumni_lms_routes_1.hrPostFnfRouter);
    app.use("/api/hr/training/lms", alumni_lms_routes_1.hrLmsRouter);
    app.use("/api/me/training/lms", alumni_lms_routes_1.meLmsRouter);
    // Sample active-employee route protected by exported requireNonAlumniActiveEmployee guard
    const guardedRouter = express_1.default.Router();
    guardedRouter.use((req, res, next) => {
        if (!state.user)
            return res.status(401).json({ error: "Unauthorized" });
        req.user = state.user;
        return next();
    });
    guardedRouter.use(alumni_lms_routes_1.requireNonAlumniActiveEmployee);
    guardedRouter.get("/ping", (_req, res) => res.json({ ok: true, mode: "read" }));
    guardedRouter.post("/mutate", (_req, res) => res.json({ ok: true, mode: "write" }));
    app.use("/api/me/guarded-sample", guardedRouter);
    return app;
}
async function httpRequest(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = http_1.default.createServer(app);
        server.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    "Content-Type": "application/json",
                    ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
                },
            }, (res) => {
                let raw = "";
                res.on("data", (chunk) => (raw += chunk));
                res.on("end", () => {
                    server.close();
                    try {
                        resolve({ status: res.statusCode || 0, body: raw ? JSON.parse(raw) : {} });
                    }
                    catch {
                        resolve({ status: res.statusCode || 0, body: raw });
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
(0, vitest_1.describe)("Phase 3 Track 3 — Read-Only Alumni Portal, Post-F&F Settlements & Corporate LMS", () => {
    const app = buildTestApp();
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.settingsStore.clear();
        state.auditLogs = [];
        state.documentRequests = [];
        state.employees = [
            {
                id: "emp-alumni-1",
                tenantId: "t-1",
                userId: "u-alumni-1",
                employeeCode: "TSV-EX-01",
                firstName: "Rohan",
                lastName: "Mehta",
                email: "rohan.ex@acme.com",
                position: "Senior Engineer",
                status: "terminated",
                joinedAt: new Date("2022-04-01T00:00:00Z"),
                pan: "ABCDE1234F",
                uan: "100998877665",
                departmentId: "dept-eng",
                designationId: "desig-se",
                branchId: "br-blr",
                department: { id: "dept-eng", name: "Engineering" },
                designation: { id: "desig-se", name: "Senior Engineer" },
                branch: { id: "br-blr", name: "Bengaluru" },
            },
            {
                id: "emp-active-1",
                tenantId: "t-1",
                userId: "u-emp-1",
                employeeCode: "TSV-001",
                firstName: "Ananya",
                lastName: "Sharma",
                email: "ananya@acme.com",
                position: "Platform Engineer",
                status: "active",
                joinedAt: new Date("2026-12-01T00:00:00Z"),
                departmentId: "dept-eng",
                designationId: "desig-pe",
                branchId: "br-blr",
                department: { id: "dept-eng", name: "Engineering" },
                designation: { id: "desig-pe", name: "Platform Engineer" },
                branch: { id: "br-blr", name: "Bengaluru" },
            },
            {
                id: "emp-active-2",
                tenantId: "t-1",
                userId: "u-emp-2",
                employeeCode: "TSV-002",
                firstName: "Vikram",
                lastName: "Rao",
                email: "vikram@acme.com",
                position: "Sales Executive",
                status: "active",
                joinedAt: new Date("2025-05-01T00:00:00Z"),
                departmentId: "dept-sales",
                designationId: "desig-sales",
                branchId: "br-mum",
                department: { id: "dept-sales", name: "Sales" },
                designation: { id: "desig-sales", name: "Sales Executive" },
                branch: { id: "br-mum", name: "Mumbai" },
            },
        ];
        state.exits = [
            {
                id: "exit-closed-1",
                tenantId: "t-1",
                employeeId: "emp-alumni-1",
                exitCode: "EXIT-2026-009",
                exitType: "resignation",
                status: "completed",
                resignationDate: new Date("2026-09-01T00:00:00Z"),
                lastWorkingDay: new Date("2026-10-31T00:00:00Z"),
                fnfSettlementStatus: "settled",
                fnfSettlementAmount: 145000,
                fnfSettledAt: new Date("2026-11-15T00:00:00Z"),
                relievingLetterCode: "REL-2026-009",
                employee: state.employees[0],
            },
        ];
        state.fnfSettlements = [
            {
                id: "fnf-1",
                tenantId: "t-1",
                exitId: "exit-closed-1",
                employeeId: "emp-alumni-1",
                employeeName: "Rohan Mehta",
                lastWorkingDay: new Date("2026-10-31T00:00:00Z"),
                serviceMonths: 55,
                proratedSalary: 95000,
                leaveEncashment: 30000,
                gratuityAmount: 40000,
                bonusOrReimbursement: 0,
                noticeBuyoutAmount: 0,
                loanRecovery: 5000,
                advanceRecovery: 0,
                taxDeduction: 15000,
                totalPaid: 165000,
                totalDeducted: 20000,
                netPayable: 145000,
                status: "disbursed",
                payoutDate: new Date("2026-11-15T00:00:00Z"),
            },
        ];
        state.payslips = [
            {
                id: "ps-pub-1",
                tenantId: "t-1",
                employeeId: "emp-alumni-1",
                periodMonth: 10,
                periodYear: 2026,
                grossSalary: 120000,
                deductions: 18000,
                netSalary: 102000,
                status: "paid",
                isPublished: true,
                publishedAt: new Date("2026-11-01T00:00:00Z"),
            },
            {
                id: "ps-draft-hidden",
                tenantId: "t-1",
                employeeId: "emp-alumni-1",
                periodMonth: 11,
                periodYear: 2026,
                grossSalary: 120000,
                deductions: 18000,
                netSalary: 102000,
                status: "draft",
                isPublished: false,
                publishedAt: null,
            },
            {
                id: "ps-other-emp",
                tenantId: "t-1",
                employeeId: "emp-active-1",
                periodMonth: 10,
                periodYear: 2026,
                grossSalary: 90000,
                deductions: 10000,
                netSalary: 80000,
                status: "paid",
                isPublished: true,
                publishedAt: new Date("2026-11-01T00:00:00Z"),
            },
        ];
        state.taxDeclarations = [
            {
                id: "td-1",
                tenantId: "t-1",
                employeeId: "emp-alumni-1",
                financialYear: "2026-27",
                taxRegime: "old",
                totalDeductionClaimed: 180000,
                totalDeductionApproved: 165000,
                status: "verified",
                verifiedAt: new Date("2026-10-20T00:00:00Z"),
            },
        ];
        state.generatedLetters = [
            {
                id: "ltr-rel-1",
                tenantId: "t-1",
                employeeId: "emp-alumni-1",
                letterType: "relieving_letter",
                title: "Relieving & Experience Letter — Rohan Mehta",
                contentHtml: "<p>This is to certify that Rohan Mehta served as Senior Engineer.</p>",
                issuedAt: new Date("2026-11-16T00:00:00Z"),
            },
        ];
        state.skillAssessments = [
            {
                id: "sa-1",
                tenantId: "t-1",
                employeeId: "emp-active-1",
                skillId: "sk-k8s",
                currentLevel: 2,
                targetLevel: 4,
                skill: { name: "Kubernetes Security", targetLevel: 4 },
            },
            {
                id: "sa-2",
                tenantId: "t-1",
                employeeId: "emp-active-2",
                skillId: "sk-k8s",
                currentLevel: 4,
                targetLevel: 4,
                skill: { name: "Kubernetes Security", targetLevel: 4 },
            },
        ];
    });
    // =========================================================================
    // 1. READ-ONLY ALUMNI PORTAL & 403 ALUMNI_READ_ONLY GUARD
    // =========================================================================
    (0, vitest_1.describe)("1. Read-Only Alumni Portal & requireNonAlumniActiveEmployee Guard", () => {
        (0, vitest_1.it)("returns strictly self-scoped published payslips, Form 16, F&F, and relieving letters for exited alumni", async () => {
            // Seed one draft + one approved Post-F&F adjustment as HR first
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"], email: "hr@acme.com" };
            const draftCreate = await httpRequest(app, "POST", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments", { type: "bonus", amount: 12000, title: "Internal HR Draft Bonus" });
            (0, vitest_1.expect)(draftCreate.status).toBe(201);
            const visibleCreate = await httpRequest(app, "POST", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments", { type: "commission", amount: 18000, title: "Q3 Trailing Sales Commission" });
            (0, vitest_1.expect)(visibleCreate.status).toBe(201);
            await httpRequest(app, "PATCH", `/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments/${visibleCreate.body.adjustment.id}`, { status: "approved" });
            // Now log in as exited alumni
            state.user = {
                userId: "u-alumni-1",
                tenantId: "t-1",
                roles: ["alumni"],
                email: "rohan.ex@acme.com",
            };
            const res = await httpRequest(app, "GET", "/api/me/lifecycle/alumni/overview");
            (0, vitest_1.expect)(res.status).toBe(200);
            (0, vitest_1.expect)(res.body.accessMode).toBe("READ_ONLY");
            (0, vitest_1.expect)(res.body.isAlumni).toBe(true);
            (0, vitest_1.expect)(res.body.profile.employeeCode).toBe("TSV-EX-01");
            (0, vitest_1.expect)(res.body.profile.maskedPan).toBe("••••••234F");
            // Only published payslips for self — draft & other employee excluded!
            (0, vitest_1.expect)(res.body.historicalPayslips).toHaveLength(1);
            (0, vitest_1.expect)(res.body.historicalPayslips[0].id).toBe("ps-pub-1");
            // Tax declarations + Form 16 downloads present
            (0, vitest_1.expect)(res.body.taxAndForm16.declarations).toHaveLength(1);
            (0, vitest_1.expect)(res.body.taxAndForm16.statutoryDownloads.some((d) => d.code === "FORM_16")).toBe(true);
            // F&F + ONLY approved/paid Post-F&F adjustments (internal HR draft hidden!)
            (0, vitest_1.expect)(res.body.fnfAndPostAdjustments.fnfSettlement.netPayable).toBe(145000);
            (0, vitest_1.expect)(res.body.fnfAndPostAdjustments.postFnfAdjustments).toHaveLength(1);
            (0, vitest_1.expect)(res.body.fnfAndPostAdjustments.postFnfAdjustments[0].title).toBe("Q3 Trailing Sales Commission");
            // Relieving letter included
            (0, vitest_1.expect)(res.body.letters).toHaveLength(1);
            (0, vitest_1.expect)(res.body.letters[0].letterType).toBe("relieving_letter");
        });
        (0, vitest_1.it)("creates tracked Form 16 / Relieving Letter re-issuance request for alumni", async () => {
            state.user = {
                userId: "u-alumni-1",
                tenantId: "t-1",
                roles: ["alumni"],
                email: "rohan.ex@acme.com",
            };
            const badRes = await httpRequest(app, "POST", "/api/me/lifecycle/alumni/tax-pack-request", {
                documentType: "INVALID_TYPE",
            });
            (0, vitest_1.expect)(badRes.status).toBe(400);
            (0, vitest_1.expect)(badRes.body.code).toBe("INVALID_DOCUMENT_TYPE");
            const okRes = await httpRequest(app, "POST", "/api/me/lifecycle/alumni/tax-pack-request", {
                documentType: "FORM_16",
                financialYear: "2026-27",
                deliveryEmail: "rohan.personal@gmail.com",
                purpose: "Need signed Form 16 Part A/B for ITR filing",
            });
            (0, vitest_1.expect)(okRes.status).toBe(201);
            (0, vitest_1.expect)(okRes.body.request.letterType).toBe("FORM_16");
            (0, vitest_1.expect)(okRes.body.request.status).toBe("PENDING");
            (0, vitest_1.expect)(state.documentRequests).toHaveLength(1);
            const overview = await httpRequest(app, "GET", "/api/me/lifecycle/alumni/overview");
            (0, vitest_1.expect)(overview.body.documentRequests).toHaveLength(1);
            (0, vitest_1.expect)(overview.body.documentRequests[0].financialYear).toBe("2026-27");
        });
        (0, vitest_1.it)("rejects alumni-only sessions with 403 ALUMNI_READ_ONLY on mutating endpoints while allowing reads & active employees", async () => {
            // Case A: explicit alumni role
            state.user = { userId: "u-alumni-1", tenantId: "t-1", roles: ["alumni"] };
            const getAlumni = await httpRequest(app, "GET", "/api/me/guarded-sample/ping");
            (0, vitest_1.expect)(getAlumni.status).toBe(200);
            const postAlumni = await httpRequest(app, "POST", "/api/me/guarded-sample/mutate", { x: 1 });
            (0, vitest_1.expect)(postAlumni.status).toBe(403);
            (0, vitest_1.expect)(postAlumni.body.code).toBe("ALUMNI_READ_ONLY");
            // Case B: terminated employee with standard employee role (no explicit alumni role yet)
            state.user = { userId: "u-alumni-1", tenantId: "t-1", roles: ["employee"] };
            const postTerminated = await httpRequest(app, "POST", "/api/me/guarded-sample/mutate", { x: 1 });
            (0, vitest_1.expect)(postTerminated.status).toBe(403);
            (0, vitest_1.expect)(postTerminated.body.code).toBe("ALUMNI_READ_ONLY");
            // Case C: active employee succeeds
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            const postActive = await httpRequest(app, "POST", "/api/me/guarded-sample/mutate", { x: 1 });
            (0, vitest_1.expect)(postActive.status).toBe(200);
            // Case D: HR admin succeeds
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"] };
            const postHr = await httpRequest(app, "POST", "/api/me/guarded-sample/mutate", { x: 1 });
            (0, vitest_1.expect)(postHr.status).toBe(200);
        });
    });
    // =========================================================================
    // 2. POST-F&F ADDITIONAL SETTLEMENTS (DARWINBOX PATTERN)
    // =========================================================================
    (0, vitest_1.describe)("2. Post-F&F Additional Settlements without Reopening Closed F&F", () => {
        (0, vitest_1.it)("enforces HR/Admin RBAC (403 for regular employee)", async () => {
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            const resGet = await httpRequest(app, "GET", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments");
            (0, vitest_1.expect)(resGet.status).toBe(403);
            const resPost = await httpRequest(app, "POST", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments", { type: "bonus", amount: 10000 });
            (0, vitest_1.expect)(resPost.status).toBe(403);
        });
        (0, vitest_1.it)("computes signed net impact across positive bonus & negative clawback without reopening closed F&F", async () => {
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"], email: "hr@acme.com" };
            // Positive bonus with TDS withheld: gross +25,000, tax 2,500 => net +22,500
            const bonusRes = await httpRequest(app, "POST", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments", {
                type: "bonus",
                title: "Annual Performance Bonus (Pro-rata)",
                amount: 25000,
                taxTreatment: "tds_deducted",
                taxAmount: 2500,
            });
            (0, vitest_1.expect)(bonusRes.status).toBe(201);
            (0, vitest_1.expect)(bonusRes.body.fnfReopened).toBe(false);
            (0, vitest_1.expect)(bonusRes.body.adjustment.signedGrossImpact).toBe(25000);
            (0, vitest_1.expect)(bonusRes.body.adjustment.signedNetImpact).toBe(22500);
            (0, vitest_1.expect)(bonusRes.body.adjustment.status).toBe("draft");
            // Negative clawback: -8,000 (even if passed positive amount, signed negative by type)
            const clawbackRes = await httpRequest(app, "POST", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments", {
                type: "clawback",
                title: "Joining Bonus Clawback Recovery",
                amount: 8000,
                taxTreatment: "non_taxable_recovery",
            });
            (0, vitest_1.expect)(clawbackRes.status).toBe(201);
            (0, vitest_1.expect)(clawbackRes.body.adjustment.signedGrossImpact).toBe(-8000);
            (0, vitest_1.expect)(clawbackRes.body.adjustment.signedNetImpact).toBe(-8000);
            // Verify summary calculation: +22,500 - 8,000 = +14,500; original 145,000 => combined 159,500
            const listRes = await httpRequest(app, "GET", "/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments");
            (0, vitest_1.expect)(listRes.status).toBe(200);
            (0, vitest_1.expect)(listRes.body.fnfReopened).toBe(false);
            (0, vitest_1.expect)(listRes.body.originalFnf.isClosed).toBe(true);
            (0, vitest_1.expect)(listRes.body.summary.positiveTotal).toBe(22500);
            (0, vitest_1.expect)(listRes.body.summary.negativeTotal).toBe(8000);
            (0, vitest_1.expect)(listRes.body.summary.netAdjustmentDelta).toBe(14500);
            (0, vitest_1.expect)(listRes.body.summary.combinedEffectiveSettlement).toBe(159500);
            // Enforce draft -> approved -> paid workflow
            const adjId = bonusRes.body.adjustment.id;
            const skipRes = await httpRequest(app, "PATCH", `/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments/${adjId}`, { status: "paid", payoutReference: "NEFT-SKIP-01" });
            (0, vitest_1.expect)(skipRes.status).toBe(400);
            (0, vitest_1.expect)(skipRes.body.code).toBe("INVALID_STATUS_TRANSITION");
            const approveRes = await httpRequest(app, "PATCH", `/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments/${adjId}`, { status: "approved" });
            (0, vitest_1.expect)(approveRes.status).toBe(200);
            (0, vitest_1.expect)(approveRes.body.adjustment.status).toBe("approved");
            (0, vitest_1.expect)(approveRes.body.adjustment.approvedBy).toBe("u-hr-1");
            const payRes = await httpRequest(app, "PATCH", `/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments/${adjId}`, { status: "paid", payoutReference: "UTR-HDFC-998811" });
            (0, vitest_1.expect)(payRes.status).toBe(200);
            (0, vitest_1.expect)(payRes.body.adjustment.status).toBe("paid");
            (0, vitest_1.expect)(payRes.body.adjustment.payoutReference).toBe("UTR-HDFC-998811");
            (0, vitest_1.expect)(payRes.body.summary.paidNetDelta).toBe(22500);
            // Paid adjustment cannot be edited or deleted
            const editPaid = await httpRequest(app, "PATCH", `/api/v1/hr/lifecycle/post-fnf/exit-closed-1/adjustments/${adjId}`, { amount: 99999 });
            (0, vitest_1.expect)(editPaid.status).toBe(400);
            (0, vitest_1.expect)(editPaid.body.code).toBe("PAID_ADJUSTMENT_LOCKED");
            // Closed EmployeeExit & FnfSettlement were NEVER touched/reopened
            (0, vitest_1.expect)(mockDb.employeeExit.update).not.toHaveBeenCalled();
            (0, vitest_1.expect)(mockDb.fnfSettlement.update).not.toHaveBeenCalled();
        });
    });
    // =========================================================================
    // 3. CORPORATE LMS — SCORM 1.2/2004, QUIZ ENGINE & LEARNING PLANS
    // =========================================================================
    (0, vitest_1.describe)("3. Corporate LMS — RBAC, SCORM 1.2/2004 CMI, Quiz Anti-Cheat & Learning Plans", () => {
        (0, vitest_1.it)("blocks employees with 403 on HR LMS administration routes", async () => {
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            const listCourses = await httpRequest(app, "GET", "/api/hr/training/lms/courses");
            (0, vitest_1.expect)(listCourses.status).toBe(403);
            const createCourse = await httpRequest(app, "POST", "/api/hr/training/lms/courses", {
                title: "Unauthorized Course",
            });
            (0, vitest_1.expect)(createCourse.status).toBe(403);
            const createPlan = await httpRequest(app, "POST", "/api/hr/training/lms/learning-plans", {
                title: "Unauthorized Plan",
            });
            (0, vitest_1.expect)(createPlan.status).toBe(403);
        });
        (0, vitest_1.it)("persists SCORM 1.2 & 2004 CMI roundtrip and triggers course completion + certificate issuance", async () => {
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"] };
            const courseRes = await httpRequest(app, "POST", "/api/hr/training/lms/courses", {
                title: "POSH & Workplace Ethics Compliance",
                code: "LMS-POSH-101",
                category: "Statutory Compliance",
                passingScore: 80,
                isMandatory: true,
                lessons: [
                    {
                        id: "lsn-scorm-12",
                        title: "POSH Interactive Module (SCORM 1.2)",
                        type: "scorm_package",
                        durationMinutes: 25,
                        scorm: {
                            version: "1.2",
                            packageUrl: "https://cdn.acme.com/scorm/posh-12/index.html",
                            masteryScore: 80,
                        },
                    },
                    {
                        id: "lsn-scorm-2004",
                        title: "Scenario Simulation (SCORM 2004)",
                        type: "scorm_package",
                        durationMinutes: 20,
                        scorm: {
                            version: "2004",
                            packageUrl: "https://cdn.acme.com/scorm/posh-2004/index.html",
                            masteryScore: 80,
                        },
                    },
                ],
            });
            (0, vitest_1.expect)(courseRes.status).toBe(201);
            const courseId = courseRes.body.id;
            // Switch to active learner
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            // 1) SCORM 1.2 suspend & resume roundtrip
            const save12Partial = await httpRequest(app, "POST", `/api/me/training/lms/scorm/${courseId}/lsn-scorm-12/cmi`, {
                version: "1.2",
                cmi: {
                    "cmi.core.lesson_status": "incomplete",
                    "cmi.core.lesson_location": "slide_4",
                    "cmi.suspend_data": "chapter=2;flags=10110",
                    "cmi.core.session_time": "00:11:30",
                },
            });
            (0, vitest_1.expect)(save12Partial.status).toBe(200);
            (0, vitest_1.expect)(save12Partial.body.state.completed).toBe(false);
            (0, vitest_1.expect)(save12Partial.body.progressPercent).toBe(0);
            // Resume GET returns exact persisted CMI suspend_data & bookmark
            const resume12 = await httpRequest(app, "GET", `/api/me/training/lms/scorm/${courseId}/lsn-scorm-12/cmi`);
            (0, vitest_1.expect)(resume12.status).toBe(200);
            (0, vitest_1.expect)(resume12.body.cmi["cmi.suspend_data"]).toBe("chapter=2;flags=10110");
            (0, vitest_1.expect)(resume12.body.cmi["cmi.core.lesson_location"]).toBe("slide_4");
            (0, vitest_1.expect)(resume12.body.cmi["cmi.core.session_time"]).toBe("00:11:30");
            // Complete SCORM 1.2 lesson with passing raw score 90
            const finish12 = await httpRequest(app, "POST", `/api/me/training/lms/scorm/${courseId}/lsn-scorm-12/cmi`, {
                version: "1.2",
                cmi: {
                    "cmi.core.lesson_status": "passed",
                    "cmi.core.score.raw": "90",
                    "cmi.core.session_time": "00:19:45",
                },
            });
            (0, vitest_1.expect)(finish12.status).toBe(200);
            (0, vitest_1.expect)(finish12.body.state.completed).toBe(true);
            (0, vitest_1.expect)(finish12.body.progressPercent).toBe(50);
            (0, vitest_1.expect)(finish12.body.courseCompleted).toBe(false);
            (0, vitest_1.expect)(finish12.body.certificate).toBeNull();
            // 2) Complete SCORM 2004 lesson with scaled score 0.95 -> triggers 100% completion + certificate!
            const finish2004 = await httpRequest(app, "POST", `/api/me/training/lms/scorm/${courseId}/lsn-scorm-2004/cmi`, {
                version: "2004",
                cmi: {
                    "cmi.completion_status": "completed",
                    "cmi.success_status": "passed",
                    "cmi.score.scaled": "0.95",
                    "cmi.suspend_data": "final_scene=complete",
                    "cmi.session_time": "PT15M10S",
                },
            });
            (0, vitest_1.expect)(finish2004.status).toBe(200);
            (0, vitest_1.expect)(finish2004.body.state.completed).toBe(true);
            (0, vitest_1.expect)(finish2004.body.progressPercent).toBe(100);
            (0, vitest_1.expect)(finish2004.body.courseCompleted).toBe(true);
            (0, vitest_1.expect)(finish2004.body.certificate).toBeTruthy();
            (0, vitest_1.expect)(finish2004.body.certificate.certificateCode).toMatch(/^CERT-LMS-/);
            (0, vitest_1.expect)(finish2004.body.certificate.verificationHash).toHaveLength(32);
        });
        (0, vitest_1.it)("strips correctOptionIndex on quiz start (anti-cheat), grades server-side with shuffled options, enforces maxAttempts, and issues certificate on pass", async () => {
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"] };
            const q1CorrectText = "Within 90 days of filing";
            const q2CorrectText = "Internal Complaints Committee (ICC)";
            const courseRes = await httpRequest(app, "POST", "/api/hr/training/lms/courses", {
                title: "InfoSec & Compliance Assessment",
                code: "LMS-SEC-202",
                passingScore: 80,
                lessons: [
                    {
                        id: "lsn-quiz-1",
                        title: "Final Security Quiz",
                        type: "quiz",
                        durationMinutes: 15,
                        quiz: {
                            passingScore: 80,
                            shuffleQuestions: true,
                            shuffleOptions: true,
                            maxAttempts: 2,
                            questions: [
                                {
                                    id: "q-1",
                                    prompt: "Within how many days must an ICC inquiry conclude?",
                                    options: ["30 days", q1CorrectText, "180 days", "365 days"],
                                    correctOptionIndex: 1,
                                    explanation: "Statutory inquiry completion timeline is 90 days.",
                                    points: 1,
                                },
                                {
                                    id: "q-2",
                                    prompt: "Which statutory body hears workplace harassment complaints?",
                                    options: ["Payroll Desk", "IT Helpdesk", q2CorrectText, "Facilities Team"],
                                    correctOptionIndex: 2,
                                    explanation: "POSH mandates an Internal Complaints Committee (ICC).",
                                    points: 1,
                                },
                            ],
                        },
                    },
                ],
            });
            (0, vitest_1.expect)(courseRes.status).toBe(201);
            const courseId = courseRes.body.id;
            // Switch to active learner
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            // Learner catalog MUST NOT contain correctOptionIndex
            const catalogRes = await httpRequest(app, "GET", "/api/me/training/lms/courses");
            (0, vitest_1.expect)(catalogRes.status).toBe(200);
            const serializedCatalog = JSON.stringify(catalogRes.body);
            (0, vitest_1.expect)(serializedCatalog).not.toContain("correctOptionIndex");
            // Learner cannot bypass quiz using plain content lesson complete endpoint
            const bypassRes = await httpRequest(app, "POST", `/api/me/training/lms/lessons/${courseId}/lsn-quiz-1/complete`, {});
            (0, vitest_1.expect)(bypassRes.status).toBe(400);
            (0, vitest_1.expect)(bypassRes.body.code).toBe("QUIZ_REQUIRES_GRADING");
            // Attempt 1: Start quiz — verify anti-cheat strips correctOptionIndex & explanation
            const start1 = await httpRequest(app, "GET", `/api/me/training/lms/quizzes/${courseId}/lsn-quiz-1/start`);
            (0, vitest_1.expect)(start1.status).toBe(200);
            (0, vitest_1.expect)(start1.body.questions).toHaveLength(2);
            (0, vitest_1.expect)(JSON.stringify(start1.body)).not.toContain("correctOptionIndex");
            (0, vitest_1.expect)(JSON.stringify(start1.body)).not.toContain("explanation");
            // Pick wrong options deliberately for Attempt 1
            const wrongAnswers = {};
            for (const q of start1.body.questions) {
                const wrongIdx = q.options.findIndex((o) => o !== q1CorrectText && o !== q2CorrectText);
                wrongAnswers[q.id] = wrongIdx;
            }
            const failSubmit = await httpRequest(app, "POST", `/api/me/training/lms/quizzes/${courseId}/lsn-quiz-1/submit`, { sessionId: start1.body.sessionId, answers: wrongAnswers });
            (0, vitest_1.expect)(failSubmit.status).toBe(200);
            (0, vitest_1.expect)(failSubmit.body.passed).toBe(false);
            (0, vitest_1.expect)(failSubmit.body.scorePercent).toBe(0);
            (0, vitest_1.expect)(failSubmit.body.remainingAttempts).toBe(1);
            (0, vitest_1.expect)(failSubmit.body.courseCompleted).toBe(false);
            (0, vitest_1.expect)(failSubmit.body.certificate).toBeNull();
            // Attempt 2: Start fresh shuffled session and pick exact correct option text
            const start2 = await httpRequest(app, "GET", `/api/me/training/lms/quizzes/${courseId}/lsn-quiz-1/start`);
            (0, vitest_1.expect)(start2.status).toBe(200);
            (0, vitest_1.expect)(start2.body.attemptNumber).toBe(2);
            const rightAnswers = {};
            for (const q of start2.body.questions) {
                const target = q.id === "q-1" ? q1CorrectText : q2CorrectText;
                rightAnswers[q.id] = q.options.indexOf(target);
            }
            const passSubmit = await httpRequest(app, "POST", `/api/me/training/lms/quizzes/${courseId}/lsn-quiz-1/submit`, { sessionId: start2.body.sessionId, answers: rightAnswers });
            (0, vitest_1.expect)(passSubmit.status).toBe(200);
            (0, vitest_1.expect)(passSubmit.body.passed).toBe(true);
            (0, vitest_1.expect)(passSubmit.body.scorePercent).toBe(100);
            (0, vitest_1.expect)(passSubmit.body.correctCount).toBe(2);
            (0, vitest_1.expect)(passSubmit.body.courseCompleted).toBe(true);
            (0, vitest_1.expect)(passSubmit.body.certificate).toBeTruthy();
            (0, vitest_1.expect)(passSubmit.body.certificate.courseCode).toBe("LMS-SEC-202");
            // Attempt 3: Blocked by maxAttempts (2)
            const start3 = await httpRequest(app, "GET", `/api/me/training/lms/quizzes/${courseId}/lsn-quiz-1/start`);
            (0, vitest_1.expect)(start3.status).toBe(400);
            (0, vitest_1.expect)(start3.body.code).toBe("MAX_ATTEMPTS_EXCEEDED");
        });
        (0, vitest_1.it)("matches department/onboarding and skill-gap learning plans and enrolls employees idempotently", async () => {
            state.user = { userId: "u-hr-1", tenantId: "t-1", roles: ["hr_admin"] };
            const c1 = await httpRequest(app, "POST", "/api/hr/training/lms/courses", {
                title: "Day +7 POSH Induction",
                code: "LMS-POSH-7",
                lessons: [{ title: "POSH Policy Guide", type: "article", articleContent: "Policy text" }],
            });
            const c2 = await httpRequest(app, "POST", "/api/hr/training/lms/courses", {
                title: "Day +14 Kubernetes Hardening",
                code: "LMS-K8S-14",
                lessons: [{ title: "K8s Hardening Video", type: "video", videoUrl: "https://cdn/k8s.mp4" }],
            });
            // Skill-Gap Plan targeting "Kubernetes" -> should match ONLY emp-active-1 (currentLevel 2 < targetLevel 4), NOT emp-active-2 (4 == 4) and NOT terminated emp-alumni-1
            const skillPlanRes = await httpRequest(app, "POST", "/api/hr/training/lms/learning-plans", {
                title: "Engineering K8s Skill-Gap Track",
                triggerType: "skill_gap",
                targetDepartmentIds: ["dept-eng"],
                targetSkillNames: ["Kubernetes"],
                items: [
                    { courseId: c1.body.id, dueDayOffset: 7, isMandatory: true },
                    { courseId: c2.body.id, dueDayOffset: 14, isMandatory: true },
                ],
            });
            (0, vitest_1.expect)(skillPlanRes.status).toBe(201);
            const planId = skillPlanRes.body.id;
            // 1-click enroll matching employees
            const enroll1 = await httpRequest(app, "POST", `/api/hr/training/lms/learning-plans/${planId}/enroll`, {});
            (0, vitest_1.expect)(enroll1.status).toBe(201);
            (0, vitest_1.expect)(enroll1.body.matchedCount).toBe(1);
            (0, vitest_1.expect)(enroll1.body.newlyEnrolledCount).toBe(1);
            (0, vitest_1.expect)(enroll1.body.matchedEmployees[0].id).toBe("emp-active-1");
            // Re-run enroll -> idempotent (0 newly enrolled, 1 already enrolled)
            const enroll2 = await httpRequest(app, "POST", `/api/hr/training/lms/learning-plans/${planId}/enroll`, {});
            (0, vitest_1.expect)(enroll2.status).toBe(201);
            (0, vitest_1.expect)(enroll2.body.newlyEnrolledCount).toBe(0);
            (0, vitest_1.expect)(enroll2.body.alreadyEnrolledCount).toBe(1);
            // Verify self-scoping: emp-active-1 sees the assigned plan; emp-active-2 sees 0 plans!
            state.user = { userId: "u-emp-1", tenantId: "t-1", roles: ["employee"] };
            const emp1Plans = await httpRequest(app, "GET", "/api/me/training/lms/learning-plans");
            (0, vitest_1.expect)(emp1Plans.status).toBe(200);
            (0, vitest_1.expect)(emp1Plans.body).toHaveLength(1);
            (0, vitest_1.expect)(emp1Plans.body[0].courses).toHaveLength(2);
            (0, vitest_1.expect)(emp1Plans.body[0].courses[0].dueDayOffset).toBe(7);
            (0, vitest_1.expect)(emp1Plans.body[0].courses[1].dueDayOffset).toBe(14);
            state.user = { userId: "u-emp-2", tenantId: "t-1", roles: ["employee"] };
            const emp2Plans = await httpRequest(app, "GET", "/api/me/training/lms/learning-plans");
            (0, vitest_1.expect)(emp2Plans.status).toBe(200);
            (0, vitest_1.expect)(emp2Plans.body).toHaveLength(0);
        });
    });
});
