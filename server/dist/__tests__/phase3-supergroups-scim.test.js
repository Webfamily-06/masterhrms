"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const { state, mockPrisma, mockInvalidateAuthCache } = vitest_1.vi.hoisted(() => {
    let activeUser = null;
    const settingStore = new Map();
    const auditLogs = [];
    const deviceSessions = [];
    const leaveRequests = [];
    const initialEmployees = () => [
        {
            id: "emp-ceo",
            tenantId: "t1",
            userId: "u-ceo",
            employeeCode: "EMP-001",
            firstName: "Priya",
            lastName: "Menon",
            email: "priya.ceo@acme.com",
            phone: "+919900000001",
            position: "Chief Technology Officer",
            employmentType: "full_time",
            employmentCategory: "onsite",
            status: "active",
            joinedAt: new Date("2022-01-10T00:00:00.000Z"),
            city: "Bengaluru",
            state: "Karnataka",
            workStateCode: "KA",
            departmentId: "dept-eng",
            branchId: "br-blr",
            designationId: "des-vp",
            managerId: null,
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-vp", name: "VP Engineering" },
            user: { roles: [{ role: "manager", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2022-01-10T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
            // Sensitive PII fields that MUST never appear in Supergroup/SCIM responses
            salary: 350000,
            pan: "ABCDE1234F",
            bankAccount: "9988776655",
        },
        {
            id: "emp-mgr",
            tenantId: "t1",
            userId: "u-mgr",
            employeeCode: "EMP-002",
            firstName: "Rohan",
            lastName: "Kapoor",
            email: "rohan.mgr@acme.com",
            phone: "+919900000002",
            position: "Engineering Manager",
            employmentType: "full_time",
            employmentCategory: "hybrid",
            status: "active",
            joinedAt: new Date("2023-06-01T00:00:00.000Z"),
            city: "Bengaluru",
            state: "Karnataka",
            workStateCode: "KA",
            departmentId: "dept-eng",
            branchId: "br-blr",
            designationId: "des-em",
            managerId: "emp-ceo",
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-em", name: "Engineering Manager" },
            user: { roles: [{ role: "manager", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2023-06-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
            salary: 210000,
            pan: "FGHIJ5678K",
        },
        {
            id: "emp-backup",
            tenantId: "t1",
            userId: "u-backup",
            employeeCode: "EMP-003",
            firstName: "Ananya",
            lastName: "Iyer",
            email: "ananya.lead@acme.com",
            phone: "+919900000003",
            position: "Staff Engineer",
            employmentType: "full_time",
            employmentCategory: "hybrid",
            status: "active",
            joinedAt: new Date("2024-01-15T00:00:00.000Z"),
            city: "Bengaluru",
            state: "Karnataka",
            workStateCode: "KA",
            departmentId: "dept-eng",
            branchId: "br-blr",
            designationId: "des-se",
            managerId: "emp-ceo",
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-se", name: "Staff Engineer" },
            user: { roles: [{ role: "employee", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2024-01-15T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
            salary: 185000,
        },
        {
            id: "emp-dev",
            tenantId: "t1",
            userId: "u-emp",
            employeeCode: "EMP-004",
            firstName: "Alice",
            lastName: "Verma",
            email: "alice@acme.com",
            phone: "+919900000004",
            position: "Senior Software Engineer",
            employmentType: "full_time",
            employmentCategory: "remote",
            status: "active",
            joinedAt: new Date("2025-03-01T00:00:00.000Z"),
            city: "Pune",
            state: "Maharashtra",
            workStateCode: "MH",
            departmentId: "dept-eng",
            branchId: "br-blr",
            designationId: "des-swe",
            managerId: "emp-mgr",
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-swe", name: "Software Engineer" },
            user: { roles: [{ role: "employee", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2025-03-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
            salary: 140000,
        },
        {
            id: "emp-intern",
            tenantId: "t1",
            userId: "u-intern",
            employeeCode: "EMP-005",
            firstName: "Kabir",
            lastName: "Joshi",
            email: "kabir.intern@acme.com",
            phone: "+919900000005",
            position: "Engineering Intern",
            employmentType: "intern",
            employmentCategory: "onsite",
            status: "active",
            joinedAt: new Date("2026-11-01T00:00:00.000Z"),
            city: "Mumbai",
            state: "Maharashtra",
            workStateCode: "MH",
            departmentId: "dept-eng",
            branchId: "br-mum",
            designationId: "des-int",
            managerId: "emp-mgr",
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-mum", name: "Mumbai Branch", code: "MUM", address: "BKC, Mumbai" },
            designation: { id: "des-int", name: "Intern" },
            user: { roles: [{ role: "employee", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2026-11-01T00:00:00.000Z"),
            updatedAt: new Date("2026-11-01T00:00:00.000Z"),
            salary: 25000,
        },
        {
            id: "emp-hrbp",
            tenantId: "t1",
            userId: "u-hr",
            employeeCode: "EMP-006",
            firstName: "Meera",
            lastName: "Nair",
            email: "meera.hrbp@acme.com",
            phone: "+919900000006",
            position: "HR Business Partner",
            employmentType: "full_time",
            employmentCategory: "onsite",
            status: "active",
            joinedAt: new Date("2023-02-01T00:00:00.000Z"),
            city: "Bengaluru",
            state: "Karnataka",
            workStateCode: "KA",
            departmentId: "dept-hr",
            branchId: "br-blr",
            designationId: "des-hrbp",
            managerId: "emp-ceo",
            department: { id: "dept-hr", name: "Human Resources" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-hrbp", name: "HRBP" },
            user: { roles: [{ role: "hr_admin", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2023-02-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
            salary: 120000,
        },
        {
            id: "emp-inactive",
            tenantId: "t1",
            userId: "u-old",
            employeeCode: "EMP-007",
            firstName: "Former",
            lastName: "Staff",
            email: "former@acme.com",
            phone: null,
            position: "Analyst",
            employmentType: "full_time",
            employmentCategory: "onsite",
            status: "inactive",
            joinedAt: new Date("2021-01-01T00:00:00.000Z"),
            city: "Bengaluru",
            state: "Karnataka",
            workStateCode: "KA",
            departmentId: "dept-eng",
            branchId: "br-blr",
            designationId: "des-swe",
            managerId: "emp-mgr",
            department: { id: "dept-eng", name: "Engineering" },
            branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
            designation: { id: "des-swe", name: "Software Engineer" },
            user: { roles: [{ role: "employee", tenantId: "t1" }], workspaceRoleAssignments: [] },
            createdAt: new Date("2021-01-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-10T00:00:00.000Z"),
        },
    ];
    let employees = initialEmployees();
    function projectRow(row, select) {
        if (!select)
            return { ...row };
        const out = {};
        for (const [k, v] of Object.entries(select)) {
            if (!v)
                continue;
            if (v === true) {
                out[k] = row[k];
            }
            else if (typeof v === "object" && v.select && row[k]) {
                out[k] = projectRow(row[k], v.select);
            }
            else {
                out[k] = row[k];
            }
        }
        return out;
    }
    const dbOps = {
        employee: {
            findMany: vitest_1.vi.fn(async ({ where, select } = {}) => {
                const list = employees.filter((e) => !where?.tenantId || e.tenantId === where.tenantId);
                return list.map((e) => projectRow(e, select));
            }),
            findFirst: vitest_1.vi.fn(async ({ where, select } = {}) => {
                const found = employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id !== where.id)
                        return false;
                    if (where?.userId && e.userId !== where.userId)
                        return false;
                    if (where?.email && e.email.toLowerCase() !== String(where.email).toLowerCase())
                        return false;
                    if (where?.managerId && e.managerId !== where.managerId)
                        return false;
                    return true;
                });
                return found ? projectRow(found, select) : null;
            }),
            count: vitest_1.vi.fn(async ({ where } = {}) => {
                return employees.filter((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.managerId && e.managerId !== where.managerId)
                        return false;
                    return true;
                }).length;
            }),
            create: vitest_1.vi.fn(async ({ data, select }) => {
                const newEmp = {
                    id: `emp-scim-${employees.length + 1}`,
                    tenantId: data.tenantId,
                    userId: null,
                    employeeCode: data.employeeCode,
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    phone: data.phone ?? null,
                    position: data.position ?? null,
                    employmentType: data.employmentType ?? "full_time",
                    employmentCategory: "onsite",
                    status: data.status ?? "active",
                    joinedAt: data.joinedAt ?? new Date(),
                    city: null,
                    state: null,
                    workStateCode: null,
                    departmentId: data.departmentId ?? null,
                    branchId: null,
                    designationId: null,
                    managerId: null,
                    department: data.departmentId === "dept-eng" ? { id: "dept-eng", name: "Engineering" } : null,
                    branch: null,
                    designation: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                };
                employees.push(newEmp);
                return projectRow(newEmp, select);
            }),
            update: vitest_1.vi.fn(async ({ where, data, select }) => {
                const idx = employees.findIndex((e) => e.id === where.id);
                if (idx === -1)
                    throw new Error("Not found");
                employees[idx] = { ...employees[idx], ...data, updatedAt: new Date() };
                return projectRow(employees[idx], select);
            }),
        },
        department: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "dept-eng", name: "Engineering", branchId: "br-blr" },
                { id: "dept-hr", name: "Human Resources", branchId: "br-blr" },
            ]),
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const target = String(where?.name?.equals || where?.name || "").toLowerCase();
                if (target === "engineering")
                    return { id: "dept-eng", name: "Engineering" };
                if (target === "human resources")
                    return { id: "dept-hr", name: "Human Resources" };
                return null;
            }),
        },
        branch: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "br-blr", name: "Bengaluru HQ", code: "BLR", address: "Outer Ring Road, Bengaluru" },
                { id: "br-mum", name: "Mumbai Branch", code: "MUM", address: "BKC, Mumbai" },
            ]),
        },
        designation: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "des-vp", name: "VP Engineering", departmentId: "dept-eng" },
                { id: "des-em", name: "Engineering Manager", departmentId: "dept-eng" },
                { id: "des-swe", name: "Software Engineer", departmentId: "dept-eng" },
                { id: "des-hrbp", name: "HRBP", departmentId: "dept-hr" },
            ]),
        },
        workspaceRole: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "role-eng", name: "Engineering Member", description: "Engineering RBAC" },
            ]),
        },
        workflowDefinition: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "wf-leave", name: "Standard Leave Approval", module: "leave", isActive: true },
            ]),
        },
        trainingCourse: {
            findMany: vitest_1.vi.fn(async () => [
                { id: "lms-posh", title: "POSH Compliance 2026", category: "Compliance" },
            ]),
        },
        customFieldValue: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        approvalDelegation: {
            findMany: vitest_1.vi.fn(async () => []),
            findFirst: vitest_1.vi.fn(async () => null),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                return (leaveRequests.find((lv) => {
                    if (where?.tenantId && lv.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && lv.employeeId !== where.employeeId)
                        return false;
                    if (where?.status && lv.status !== where.status)
                        return false;
                    if (where?.startDate?.lte && new Date(lv.startDate) > new Date(where.startDate.lte))
                        return false;
                    if (where?.endDate?.gte && new Date(lv.endDate) < new Date(where.endDate.gte))
                        return false;
                    return true;
                }) || null);
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                return leaveRequests.filter((lv) => {
                    if (where?.tenantId && lv.tenantId !== where.tenantId)
                        return false;
                    if (where?.status && lv.status !== where.status)
                        return false;
                    if (where?.startDate?.lte && new Date(lv.startDate) > new Date(where.startDate.lte))
                        return false;
                    if (where?.endDate?.gte && new Date(lv.endDate) < new Date(where.endDate.gte))
                        return false;
                    return true;
                });
            }),
        },
        deviceSession: {
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const s of deviceSessions) {
                    if (s.userId === where?.userId && !s.revoked) {
                        s.revoked = data.revoked;
                        s.revokedAt = data.revokedAt;
                        count++;
                    }
                }
                return { count };
            }),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where }) => {
                const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
                return settingStore.get(k) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where }) => {
                const out = [];
                for (const row of settingStore.values()) {
                    if (where?.scope && row.scope !== where.scope)
                        continue;
                    if (where?.scopeId && row.scopeId !== where.scopeId)
                        continue;
                    if (where?.group && row.group !== where.group)
                        continue;
                    if (where?.key && row.key !== where.key)
                        continue;
                    out.push(row);
                }
                return out;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const keyObj = where?.scope_scopeId_key;
                const k = `${keyObj.scope}:${keyObj.scopeId}:${keyObj.key}`;
                const prev = settingStore.get(k);
                const next = prev
                    ? {
                        ...prev,
                        ...update,
                        version: (prev.version || 1) + 1,
                    }
                    : { ...create };
                settingStore.set(k, next);
                return next;
            }),
            deleteMany: vitest_1.vi.fn(async ({ where }) => {
                const k = `${where?.scope}:${where?.scopeId}:${where?.key}`;
                const ok = settingStore.delete(k);
                return { count: ok ? 1 : 0 };
            }),
        },
        auditLog: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: `aud-${auditLogs.length + 1}`, ...data };
                auditLogs.push(rec);
                return rec;
            }),
        },
    };
    return {
        state: {
            setUser: (u) => {
                activeUser = u;
            },
            getUser: () => activeUser,
            settingStore,
            auditLogs,
            deviceSessions,
            leaveRequests,
            reset: () => {
                settingStore.clear();
                auditLogs.length = 0;
                deviceSessions.length = 0;
                leaveRequests.length = 0;
                employees = initialEmployees();
            },
        },
        mockPrisma: dbOps,
        mockInvalidateAuthCache: vitest_1.vi.fn(),
    };
});
vitest_1.vi.mock("../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../middleware/auth", async () => {
    return {
        WORKSPACE_USER_ACCESS_GROUP: "user_access",
        buildWorkspaceUserDisabledKey: (userId) => `user_disabled:${userId}`,
        invalidateAuthCache: mockInvalidateAuthCache,
        requireAuth: (req, res, next) => {
            const user = state.getUser();
            if (!user)
                return res.status(401).json({ error: "Unauthorized" });
            req.user = user;
            req.tenantId = user.tenantId;
            return next();
        },
    };
});
vitest_1.vi.mock("../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, _res, next) => next(),
}));
const supergroups_service_1 = require("../services/supergroups.service");
const supergroups_scim_routes_1 = require("../routes/supergroups-scim.routes");
function buildTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use("/api/v1/supergroups", supergroups_scim_routes_1.supergroupsRouter);
    app.use("/api/scim/v2", supergroups_scim_routes_1.scimRouter);
    return app;
}
async function request(app, method, path, options = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            const payload = options.body !== undefined ? JSON.stringify(options.body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload !== undefined
                        ? {
                            "Content-Type": options.headers?.["Content-Type"] || "application/json",
                            "Content-Length": Buffer.byteLength(payload),
                        }
                        : {}),
                    ...(options.headers || {}),
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(Buffer.from(c)));
                res.on("end", () => {
                    const raw = Buffer.concat(chunks).toString("utf8");
                    let parsed = raw;
                    try {
                        parsed = raw ? JSON.parse(raw) : null;
                    }
                    catch { }
                    server.close(() => resolve({ status: res.statusCode || 0, headers: res.headers, body: parsed }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("Phase 3 Track 1 — Dynamic Employee Graph, Supergroups, OOO Delegation & SCIM 2.0", () => {
    let app;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.reset();
        app = buildTestApp();
        state.setUser({
            userId: "u-admin",
            tenantId: "t1",
            email: "admin@acme.com",
            roles: ["tenant_admin"],
            permissions: ["*"],
        });
    });
    // ── 1. Dynamic Attribute-Based Supergroups ─────────────────────────────────
    (0, vitest_1.describe)("1. Dynamic Attribute-Based Supergroups", () => {
        (0, vitest_1.it)("evaluates combinable predicates (dept, branch, employmentType, tenure, workMode, location) + include/exclude overrides", async () => {
            const emps = await mockPrisma.employee.findMany({ where: { tenantId: "t1" } });
            const refDate = new Date("2026-12-22T00:00:00.000Z");
            // Engineering + full_time + Bengaluru HQ -> matches Priya (ceo), Rohan (mgr), Ananya (backup), Alice (dev); excludes Kabir (intern) & Former (inactive)
            const engFtBlr = (0, supergroups_service_1.evaluateSupergroupPredicates)(emps, {
                departmentIds: ["dept-eng"],
                branchIds: ["br-blr"],
                employmentTypes: ["full_time"],
            }, { asOfDate: refDate });
            (0, vitest_1.expect)(engFtBlr.map((m) => m.id).sort()).toEqual([
                "emp-backup",
                "emp-ceo",
                "emp-dev",
                "emp-mgr",
            ]);
            // Tenure >= 1000 days + hybrid workMode -> Rohan (2023-06-01 = ~1300d, hybrid) & Ananya (2024-01-15 = ~1072d, hybrid)
            const seniorHybrid = (0, supergroups_service_1.evaluateSupergroupPredicates)(emps, {
                minTenureDays: 1000,
                workModes: ["hybrid"],
            }, { asOfDate: refDate });
            (0, vitest_1.expect)(seniorHybrid.map((m) => m.id).sort()).toEqual(["emp-backup", "emp-mgr"]);
            // Location "Mumbai" + includeEmployeeIds + excludeEmployeeIds (exclude always wins!)
            const mumbaiWithOverrides = (0, supergroups_service_1.evaluateSupergroupPredicates)(emps, {
                locations: ["Mumbai"],
                includeEmployeeIds: ["emp-hrbp", "emp-ceo"],
                excludeEmployeeIds: ["emp-ceo"],
            }, { asOfDate: refDate });
            (0, vitest_1.expect)(mumbaiWithOverrides.map((m) => m.id).sort()).toEqual(["emp-hrbp", "emp-intern"]);
            (0, vitest_1.expect)(mumbaiWithOverrides.find((m) => m.id === "emp-hrbp")?.matchSource).toBe("manual_include");
        });
        (0, vitest_1.it)("enforces RBAC (403 for plain employee) and supports live preview + CRUD with policy bindings and zero PII leakage", async () => {
            // Plain employee -> 403 Forbidden
            state.setUser({
                userId: "u-emp",
                tenantId: "t1",
                email: "alice@acme.com",
                roles: ["employee"],
                permissions: ["hrm.attendance.view"],
            });
            const empListRes = await request(app, "GET", "/api/v1/supergroups");
            (0, vitest_1.expect)(empListRes.status).toBe(403);
            const empPreviewRes = await request(app, "POST", "/api/v1/supergroups/preview", {
                body: { predicates: { departmentIds: ["dept-eng"] } },
            });
            (0, vitest_1.expect)(empPreviewRes.status).toBe(403);
            // Admin -> live preview & CRUD
            state.setUser({
                userId: "u-admin",
                tenantId: "t1",
                email: "admin@acme.com",
                roles: ["tenant_admin"],
                permissions: ["*"],
            });
            const preview = await request(app, "POST", "/api/v1/supergroups/preview", {
                body: { predicates: { departmentIds: ["dept-eng"], workModes: ["remote"] } },
            });
            (0, vitest_1.expect)(preview.status).toBe(200);
            (0, vitest_1.expect)(preview.body.data.matchedCount).toBe(1);
            (0, vitest_1.expect)(preview.body.data.members[0].email).toBe("alice@acme.com");
            // Verify zero PII columns returned
            (0, vitest_1.expect)(preview.body.data.members[0].salary).toBeUndefined();
            (0, vitest_1.expect)(preview.body.data.members[0].pan).toBeUndefined();
            (0, vitest_1.expect)(preview.body.data.members[0].bankAccount).toBeUndefined();
            const create = await request(app, "POST", "/api/v1/supergroups", {
                body: {
                    name: "Bengaluru Engineering Core",
                    description: "Full-time Bengaluru engineers",
                    predicates: { departmentIds: ["dept-eng"], branchIds: ["br-blr"], employmentTypes: ["full_time"] },
                    policyBindings: {
                        roleIds: ["role-eng"],
                        approvalWorkflowIds: ["wf-leave"],
                        assetKitNames: ["Engineering Laptop Kit"],
                        lmsPlanIds: ["lms-posh"],
                        scimGroupSync: true,
                    },
                },
            });
            (0, vitest_1.expect)(create.status).toBe(201);
            (0, vitest_1.expect)(create.body.data.matchedCount).toBe(4);
            (0, vitest_1.expect)(create.body.data.policyBindings.assetKitNames).toEqual(["Engineering Laptop Kit"]);
            const sgId = create.body.data.id;
            const list = await request(app, "GET", "/api/v1/supergroups");
            (0, vitest_1.expect)(list.status).toBe(200);
            (0, vitest_1.expect)(list.body.data).toHaveLength(1);
            (0, vitest_1.expect)(list.body.summary.scimSyncedCount).toBe(1);
            const update = await request(app, "PUT", `/api/v1/supergroups/${sgId}`, {
                body: { predicates: { departmentIds: ["dept-eng"], employmentTypes: ["intern"] } },
            });
            (0, vitest_1.expect)(update.status).toBe(200);
            (0, vitest_1.expect)(update.body.data.matchedCount).toBe(1);
            (0, vitest_1.expect)(update.body.data.members[0].id).toBe("emp-intern");
            const del = await request(app, "DELETE", `/api/v1/supergroups/${sgId}`);
            (0, vitest_1.expect)(del.status).toBe(200);
            (0, vitest_1.expect)(del.body.data.deleted).toBe(true);
        });
    });
    // ── 2. Implicit Org Roles & Automatic OOO Approval Delegation ──────────────
    (0, vitest_1.describe)("2. Implicit Org Roles & OOO Approval Delegation", () => {
        (0, vitest_1.it)("resolves manager, skip_level_manager, department_head, and hrbp dynamically", async () => {
            const mgr = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "manager", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(mgr.effectiveApprover?.id).toBe("emp-mgr");
            (0, vitest_1.expect)(mgr.delegated).toBe(false);
            const skip = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "skip_level_manager", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(skip.effectiveApprover?.id).toBe("emp-ceo");
            const deptHead = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "department_head", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(deptHead.effectiveApprover?.id).toBe("emp-ceo");
            const hrbp = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "hrbp", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(hrbp.effectiveApprover?.id).toBe("emp-hrbp");
        });
        (0, vitest_1.it)("automatically hands off to designated OOO delegate when manager has an approved LeaveRequest covering today", async () => {
            // Configure backup delegate for emp-mgr -> emp-backup (autoTriggerOnLeave: true, dates outside today to prove leave trigger works!)
            await supergroups_service_1.SupergroupsService.createOooDelegation("t1", {
                managerId: "emp-mgr",
                delegateId: "emp-backup",
                startDate: "2026-11-01",
                endDate: "2026-11-05",
                autoTriggerOnLeave: true,
                reason: "Default PTO Backup",
            });
            // Seed approved LeaveRequest for emp-mgr covering 2026-12-22
            state.leaveRequests.push({
                id: "lv-mgr-001",
                tenantId: "t1",
                employeeId: "emp-mgr",
                status: "approved",
                startDate: new Date("2026-12-20T00:00:00.000Z"),
                endDate: new Date("2026-12-25T00:00:00.000Z"),
                reason: "Year-end vacation",
            });
            const resolved = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "manager", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(resolved.primaryApprover?.id).toBe("emp-mgr");
            (0, vitest_1.expect)(resolved.effectiveApprover?.id).toBe("emp-backup");
            (0, vitest_1.expect)(resolved.delegated).toBe(true);
            (0, vitest_1.expect)(resolved.reason).toBe("approved_leave_ooo_handoff");
            (0, vitest_1.expect)(resolved.activeLeave?.id).toBe("lv-mgr-001");
            (0, vitest_1.expect)(resolved.delegationTrail).toHaveLength(1);
            (0, vitest_1.expect)(resolved.delegationTrail[0].trigger).toBe("approved_leave_delegate");
            (0, vitest_1.expect)(resolved.delegationTrail[0].leaveRequestId).toBe("lv-mgr-001");
        });
        (0, vitest_1.it)("auto-escalates to skip-level manager when manager is on approved leave with no explicit delegate", async () => {
            state.leaveRequests.push({
                id: "lv-mgr-002",
                tenantId: "t1",
                employeeId: "emp-mgr",
                status: "approved",
                startDate: new Date("2026-12-21T00:00:00.000Z"),
                endDate: new Date("2026-12-23T00:00:00.000Z"),
                reason: "Sick Leave",
            });
            const resolved = await supergroups_service_1.SupergroupsService.resolveEffectiveApprover("t1", "emp-dev", "manager", {
                asOfDate: "2026-12-22",
            });
            (0, vitest_1.expect)(resolved.primaryApprover?.id).toBe("emp-mgr");
            (0, vitest_1.expect)(resolved.effectiveApprover?.id).toBe("emp-ceo");
            (0, vitest_1.expect)(resolved.delegated).toBe(true);
            (0, vitest_1.expect)(resolved.reason).toBe("approved_leave_auto_escalation");
            (0, vitest_1.expect)(resolved.delegationTrail[0].trigger).toBe("approved_leave_escalation");
        });
        (0, vitest_1.it)("allows managers to manage their own OOO delegations while blocking plain employees and cross-manager writes", async () => {
            // Plain non-manager employee -> 403
            state.setUser({ userId: "u-emp", tenantId: "t1", email: "alice@acme.com", roles: ["employee"], permissions: [] });
            const empGet = await request(app, "GET", "/api/v1/supergroups/delegations");
            (0, vitest_1.expect)(empGet.status).toBe(403);
            // Manager -> can create own delegation, blocked on other manager
            state.setUser({ userId: "u-mgr", tenantId: "t1", email: "rohan.mgr@acme.com", roles: ["manager"], permissions: [] });
            const crossCreate = await request(app, "POST", "/api/v1/supergroups/delegations", {
                body: { managerId: "emp-ceo", delegateId: "emp-backup" },
            });
            (0, vitest_1.expect)(crossCreate.status).toBe(403);
            const ownCreate = await request(app, "POST", "/api/v1/supergroups/delegations", {
                body: {
                    delegateId: "emp-backup",
                    startDate: "2026-12-20",
                    endDate: "2026-12-26",
                    reason: "Holiday coverage",
                },
            });
            (0, vitest_1.expect)(ownCreate.status).toBe(201);
            (0, vitest_1.expect)(ownCreate.body.data.managerId).toBe("emp-mgr");
            const ownList = await request(app, "GET", "/api/v1/supergroups/delegations");
            (0, vitest_1.expect)(ownList.status).toBe(200);
            (0, vitest_1.expect)(ownList.body.data).toHaveLength(1);
            const ownDel = await request(app, "DELETE", `/api/v1/supergroups/delegations/${ownCreate.body.data.id}`);
            (0, vitest_1.expect)(ownDel.status).toBe(200);
        });
    });
    // ── 3. SCIM 2.0 Provisioning & Deprovisioning Engine ───────────────────────
    (0, vitest_1.describe)("3. SCIM 2.0 Provisioning & Deprovisioning (/api/scim/v2)", () => {
        (0, vitest_1.it)("rejects unauthenticated or invalid SCIM bearer tokens with RFC 7644 401 and never exposes plaintext token after rotation", async () => {
            const noAuth = await request(app, "GET", "/api/scim/v2/ServiceProviderConfig");
            (0, vitest_1.expect)(noAuth.status).toBe(401);
            (0, vitest_1.expect)(noAuth.body.schemas).toContain(supergroups_service_1.SCIM_SCHEMA_ERROR);
            const badAuth = await request(app, "GET", "/api/scim/v2/Users", {
                headers: { Authorization: "Bearer mhscim_invalid_token_1234567890" },
            });
            (0, vitest_1.expect)(badAuth.status).toBe(401);
            // Rotate token as Workspace Admin
            const rot = await request(app, "POST", "/api/v1/supergroups/scim/token/rotate");
            (0, vitest_1.expect)(rot.status).toBe(201);
            const plainToken = rot.body.data.token;
            (0, vitest_1.expect)(plainToken).toMatch(/^mhscim_[a-f0-9]{64}$/);
            // Subsequent GET /scim/config MUST NOT return plaintext token or tokenHash
            const cfgRes = await request(app, "GET", "/api/v1/supergroups/scim/config");
            (0, vitest_1.expect)(cfgRes.status).toBe(200);
            (0, vitest_1.expect)(cfgRes.body.data.hasToken).toBe(true);
            (0, vitest_1.expect)(cfgRes.body.data.token).toBeUndefined();
            (0, vitest_1.expect)(cfgRes.body.data.tokenHash).toBeUndefined();
            (0, vitest_1.expect)(JSON.stringify(cfgRes.body)).not.toContain(plainToken);
            // Valid Bearer token works on ServiceProviderConfig
            const spc = await request(app, "GET", "/api/scim/v2/ServiceProviderConfig", {
                headers: { Authorization: `Bearer ${plainToken}` },
            });
            (0, vitest_1.expect)(spc.status).toBe(200);
            (0, vitest_1.expect)(String(spc.headers["content-type"])).toContain("application/scim+json");
            (0, vitest_1.expect)(spc.body.schemas).toContain(supergroups_service_1.SCIM_SCHEMA_SPC);
            (0, vitest_1.expect)(spc.body.patch.supported).toBe(true);
            (0, vitest_1.expect)(spc.body.filter.supported).toBe(true);
            // Revoking token immediately invalidates it
            const rev = await request(app, "DELETE", "/api/v1/supergroups/scim/token");
            (0, vitest_1.expect)(rev.status).toBe(200);
            const afterRevoke = await request(app, "GET", "/api/scim/v2/ServiceProviderConfig", {
                headers: { Authorization: `Bearer ${plainToken}` },
            });
            (0, vitest_1.expect)(afterRevoke.status).toBe(401);
        });
        (0, vitest_1.it)("supports /Users list, userName filter, pagination, POST create, PATCH active:false safe deprovisioning, and DELETE", async () => {
            const rot = await request(app, "POST", "/api/v1/supergroups/scim/token/rotate");
            const token = rot.body.data.token;
            const authHeaders = { Authorization: `Bearer ${token}` };
            // List + Pagination
            const page1 = await request(app, "GET", "/api/scim/v2/Users?startIndex=1&count=2", {
                headers: authHeaders,
            });
            (0, vitest_1.expect)(page1.status).toBe(200);
            (0, vitest_1.expect)(page1.body.schemas).toContain(supergroups_service_1.SCIM_SCHEMA_LIST);
            (0, vitest_1.expect)(page1.body.totalResults).toBe(7);
            (0, vitest_1.expect)(page1.body.itemsPerPage).toBe(2);
            (0, vitest_1.expect)(page1.body.Resources[0].schemas).toContain(supergroups_service_1.SCIM_SCHEMA_USER);
            // Filter by userName eq "..."
            const filtered = await request(app, "GET", `/api/scim/v2/Users?filter=${encodeURIComponent('userName eq "alice@acme.com"')}`, { headers: authHeaders });
            (0, vitest_1.expect)(filtered.status).toBe(200);
            (0, vitest_1.expect)(filtered.body.totalResults).toBe(1);
            (0, vitest_1.expect)(filtered.body.Resources[0].id).toBe("emp-dev");
            (0, vitest_1.expect)(filtered.body.Resources[0].userName).toBe("alice@acme.com");
            // POST /Users (RFC 7644 application/scim+json)
            const created = await request(app, "POST", "/api/scim/v2/Users", {
                headers: { ...authHeaders, "Content-Type": "application/scim+json" },
                body: {
                    schemas: [supergroups_service_1.SCIM_SCHEMA_USER],
                    userName: "new.scim@acme.com",
                    externalId: "OKTA-909",
                    name: { givenName: "Maya", familyName: "Rao" },
                    title: "Platform Engineer",
                    active: true,
                },
            });
            (0, vitest_1.expect)(created.status).toBe(201);
            (0, vitest_1.expect)(created.body.userName).toBe("new.scim@acme.com");
            (0, vitest_1.expect)(created.body.externalId).toBe("OKTA-909");
            // Duplicate email -> 409 uniqueness
            const dup = await request(app, "POST", "/api/scim/v2/Users", {
                headers: authHeaders,
                body: { userName: "new.scim@acme.com", name: { givenName: "Maya", familyName: "Rao" } },
            });
            (0, vitest_1.expect)(dup.status).toBe(409);
            (0, vitest_1.expect)(dup.body.scimType).toBe("uniqueness");
            // PATCH active:false -> safe deprovisioning + session revocation + workspace disabled flag
            state.deviceSessions.push({ id: "sess-1", userId: "u-emp", revoked: false, revokedAt: null });
            const deprov = await request(app, "PATCH", "/api/scim/v2/Users/emp-dev", {
                headers: { ...authHeaders, "Content-Type": "application/scim+json" },
                body: {
                    schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
                    Operations: [{ op: "replace", path: "active", value: false }],
                },
            });
            (0, vitest_1.expect)(deprov.status).toBe(200);
            (0, vitest_1.expect)(deprov.body.active).toBe(false);
            (0, vitest_1.expect)(state.deviceSessions[0].revoked).toBe(true);
            (0, vitest_1.expect)(mockInvalidateAuthCache).toHaveBeenCalledWith("u-emp", "t1");
            (0, vitest_1.expect)(state.settingStore.get("TENANT:t1:user_disabled:u-emp")?.valueJson?.disabled).toBe(true);
            // DELETE /Users/:id -> 204 No Content
            const delRes = await request(app, "DELETE", `/api/scim/v2/Users/${created.body.id}`, {
                headers: authHeaders,
            });
            (0, vitest_1.expect)(delRes.status).toBe(204);
        });
        (0, vitest_1.it)("exposes SCIM-synced Supergroups with live dynamic membership on GET /api/scim/v2/Groups", async () => {
            const rot = await request(app, "POST", "/api/v1/supergroups/scim/token/rotate");
            const token = rot.body.data.token;
            await supergroups_service_1.SupergroupsService.createSupergroup("t1", {
                name: "Engineering All",
                predicates: { departmentIds: ["dept-eng"], employmentTypes: ["full_time"] },
                policyBindings: { scimGroupSync: true },
            });
            await supergroups_service_1.SupergroupsService.createSupergroup("t1", {
                name: "Internal Only Group",
                predicates: { departmentIds: ["dept-hr"] },
                policyBindings: { scimGroupSync: false },
            });
            const groupsRes = await request(app, "GET", "/api/scim/v2/Groups", {
                headers: { Authorization: `Bearer ${token}` },
            });
            (0, vitest_1.expect)(groupsRes.status).toBe(200);
            (0, vitest_1.expect)(groupsRes.body.totalResults).toBe(1);
            const grp = groupsRes.body.Resources[0];
            (0, vitest_1.expect)(grp.schemas).toContain(supergroups_service_1.SCIM_SCHEMA_GROUP);
            (0, vitest_1.expect)(grp.displayName).toBe("Engineering All");
            (0, vitest_1.expect)(grp.members).toHaveLength(4);
            (0, vitest_1.expect)(grp.members[0].$ref).toContain("/api/scim/v2/Users/");
        });
    });
    // ── 4. Outbound SaaS Webhooks: SSRF Guard & HMAC-SHA256 Signing ───────────
    (0, vitest_1.describe)("4. Outbound Provisioning Webhooks (SSRF Guard & HMAC-SHA256)", () => {
        (0, vitest_1.it)("blocks private, loopback, link-local IMDS, non-HTTPS, and DNS-rebinding URLs", async () => {
            const blockedUrls = [
                "http://hooks.slack.com/services/insecure",
                "https://127.0.0.1/hook",
                "https://localhost/hook",
                "https://10.0.0.5/internal",
                "https://172.16.4.20/internal",
                "https://192.168.1.50/hook",
                "https://169.254.169.254/latest/meta-data",
                "https://[::1]/hook",
            ];
            for (const badUrl of blockedUrls) {
                const res = await request(app, "PUT", "/api/v1/supergroups/scim/config", {
                    body: {
                        webhooks: [{ provider: "slack", enabled: true, url: badUrl }],
                    },
                });
                (0, vitest_1.expect)(res.status, `Expected SSRF block for ${badUrl}`).toBe(400);
                (0, vitest_1.expect)(res.body.code).toBe("SSRF_URL_BLOCKED");
            }
            // DNS rebinding attempt resolving public hostname to RFC-1918 private IP -> blocked!
            await (0, vitest_1.expect)(supergroups_service_1.SupergroupsService.validateProvisioningWebhookUrl("https://rebind.attacker.example/hook", {
                dnsLookup: async () => [{ address: "10.0.0.42", family: 4 }],
            })).rejects.toThrow(/blocked IP/i);
        });
        (0, vitest_1.it)("signs outbound payloads with HMAC-SHA256 (X-MasterHRMS-Signature), verifies signature, and logs dry-run deliveries", async () => {
            const fakePublicDns = async () => [{ address: "34.231.12.90", family: 4 }];
            const secret = "whsec_super_secret_signing_key_2026";
            await supergroups_service_1.SupergroupsService.updateScimConfig("t1", {
                webhooks: [
                    {
                        provider: "slack",
                        enabled: true,
                        url: "https://hooks.slack.com/services/T000/B000/XXX",
                        secret,
                        events: ["scim.user.provisioned", "scim.user.deprovisioned"],
                    },
                ],
            }, { userId: "u-admin" }, { dnsLookup: fakePublicDns });
            // Verify secret is masked and never exposed in plaintext
            const cfg = await supergroups_service_1.SupergroupsService.getScimConfig("t1");
            const slackCfg = cfg.webhooks.find((w) => w.provider === "slack");
            (0, vitest_1.expect)(slackCfg.hasSecret).toBe(true);
            (0, vitest_1.expect)(slackCfg.secretMasked).toBe("whsec_••••2026");
            (0, vitest_1.expect)(JSON.stringify(cfg)).not.toContain(secret);
            // Execute dry-run webhook test
            const dryRun = await supergroups_service_1.SupergroupsService.triggerProvisioningWebhook("t1", "slack", "scim.user.provisioned", { employeeId: "emp-dev", email: "alice@acme.com", active: true }, { dryRun: true, dnsLookup: fakePublicDns });
            const sig = dryRun.signedHeaders["X-MasterHRMS-Signature"];
            const ts = dryRun.signedHeaders["X-MasterHRMS-Timestamp"];
            (0, vitest_1.expect)(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
            (0, vitest_1.expect)(dryRun.delivery.status).toBe("dry_run_ok");
            // Constant-time HMAC verification succeeds for exact body and fails for tampered body
            (0, vitest_1.expect)(supergroups_service_1.SupergroupsService.verifyProvisioningWebhookSignature(dryRun.rawBody, sig, secret, ts)).toBe(true);
            (0, vitest_1.expect)(supergroups_service_1.SupergroupsService.verifyProvisioningWebhookSignature(dryRun.rawBody + "tampered", sig, secret, ts)).toBe(false);
            // Delivery log persisted and readable via API
            const logsRes = await request(app, "GET", "/api/v1/supergroups/scim/deliveries");
            (0, vitest_1.expect)(logsRes.status).toBe(200);
            (0, vitest_1.expect)(logsRes.body.data).toHaveLength(1);
            (0, vitest_1.expect)(logsRes.body.data[0].provider).toBe("slack");
            (0, vitest_1.expect)(logsRes.body.data[0].signatureHeader).toBe(sig);
        });
    });
});
