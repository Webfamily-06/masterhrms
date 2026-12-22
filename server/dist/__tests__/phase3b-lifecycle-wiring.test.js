"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const zlib_1 = __importDefault(require("zlib"));
const { state, mockDb, mockInvalidateAuthCache } = vitest_1.vi.hoisted(() => {
    const s = {
        user: null,
        settingsStore: new Map(),
        employees: [],
        leaveRequests: [],
        leaveTypes: [],
        leavePolicies: [],
        holidays: [],
        exits: [],
        assetAssignments: [],
        deviceSessions: [],
        userRoles: [],
        userRoleAssignments: [],
        auditLogs: [],
        outboxEvents: [],
        notifications: [],
        employeeEvents: [],
        regularizations: [],
        punches: [],
    };
    function settingMapKey(scope, scopeId, key) {
        return `${scope}:${scopeId}:${key}`;
    }
    const dbOps = {
        $transaction: vitest_1.vi.fn(async (cb) => cb(dbOps)),
        employee: {
            findMany: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.employees.filter((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                });
            }),
            findFirst: vitest_1.vi.fn(async ({ where } = {}) => {
                return (s.employees.find((e) => {
                    if (where?.tenantId && e.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && e.id !== where.id)
                        return false;
                    if (where?.userId && e.userId !== where.userId)
                        return false;
                    if (where?.employeeCode && e.employeeCode !== where.employeeCode)
                        return false;
                    if (where?.email) {
                        const target = typeof where.email === "string"
                            ? where.email
                            : where.email?.equals || "";
                        if (e.email.toLowerCase() !== String(target).toLowerCase())
                            return false;
                    }
                    if (where?.status?.notIn && where.status.notIn.includes(e.status))
                        return false;
                    return true;
                }) || null);
            }),
            findUnique: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.employees.find((e) => e.id === where?.id) || null;
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `emp-new-${s.employees.length + 1}`,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    department: data.departmentId === "dept-eng"
                        ? { id: "dept-eng", name: "Engineering" }
                        : data.departmentId === "dept-sales"
                            ? { id: "dept-sales", name: "Sales" }
                            : null,
                    branch: data.branchId === "br-blr" ? { id: "br-blr", name: "Bengaluru HQ", code: "BLR" } : null,
                    designation: data.designationId === "des-swe"
                        ? { id: "des-swe", name: "Software Engineer" }
                        : null,
                    ...data,
                };
                s.employees.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.employees.findIndex((e) => e.id === where?.id);
                if (idx === -1)
                    throw new Error("Employee not found");
                s.employees[idx] = { ...s.employees[idx], ...data, updatedAt: new Date() };
                return s.employees[idx];
            }),
        },
        setting: {
            findFirst: vitest_1.vi.fn(async ({ where } = {}) => {
                if (where?.scope && where?.scopeId && where?.key && typeof where.key === "string") {
                    const hit = s.settingsStore.get(settingMapKey(where.scope, where.scopeId, where.key));
                    if (!hit)
                        return null;
                    if (where.group && hit.group !== where.group)
                        return null;
                    return hit;
                }
                for (const row of s.settingsStore.values()) {
                    if (where?.scope && row.scope !== where.scope)
                        continue;
                    if (where?.scopeId && row.scopeId !== where.scopeId)
                        continue;
                    if (where?.group && row.group !== where.group)
                        continue;
                    if (where?.key) {
                        if (typeof where.key === "string" && row.key !== where.key)
                            continue;
                        if (where.key?.in && !where.key.in.includes(row.key))
                            continue;
                    }
                    return row;
                }
                return null;
            }),
            findMany: vitest_1.vi.fn(async ({ where } = {}) => {
                const out = [];
                for (const row of s.settingsStore.values()) {
                    if (where?.scope && row.scope !== where.scope)
                        continue;
                    if (where?.scopeId && row.scopeId !== where.scopeId)
                        continue;
                    if (where?.group && row.group !== where.group)
                        continue;
                    if (where?.key && typeof where.key === "string" && row.key !== where.key)
                        continue;
                    out.push(row);
                }
                return out;
            }),
            upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
                const kObj = where?.scope_scopeId_key;
                const mapKey = settingMapKey(kObj.scope, kObj.scopeId, kObj.key);
                const existing = s.settingsStore.get(mapKey);
                const next = existing
                    ? {
                        ...existing,
                        ...update,
                        valueJson: update.valueJson,
                        version: (existing.version || 1) + 1,
                    }
                    : { id: `set-${s.settingsStore.size + 1}`, version: 1, ...create };
                s.settingsStore.set(mapKey, next);
                return next;
            }),
            deleteMany: vitest_1.vi.fn(async ({ where } = {}) => {
                let count = 0;
                for (const [k, row] of Array.from(s.settingsStore.entries())) {
                    if (where?.scope && row.scope !== where.scope)
                        continue;
                    if (where?.scopeId && row.scopeId !== where.scopeId)
                        continue;
                    if (where?.group && row.group !== where.group)
                        continue;
                    if (where?.key && row.key !== where.key)
                        continue;
                    s.settingsStore.delete(k);
                    count++;
                }
                return { count };
            }),
        },
        approvalDelegation: {
            findFirst: vitest_1.vi.fn(async () => null),
            findMany: vitest_1.vi.fn(async () => []),
        },
        leaveRequest: {
            findFirst: vitest_1.vi.fn(async ({ where } = {}) => {
                return (s.leaveRequests.find((lv) => {
                    if (where?.tenantId && lv.tenantId !== where.tenantId)
                        return false;
                    if (where?.id && lv.id !== where.id)
                        return false;
                    if (where?.employeeId && lv.employeeId !== where.employeeId)
                        return false;
                    if (where?.status) {
                        if (typeof where.status === "string" && lv.status !== where.status)
                            return false;
                        if (where.status?.in && !where.status.in.includes(lv.status))
                            return false;
                    }
                    if (where?.startDate?.lte && new Date(lv.startDate) > new Date(where.startDate.lte))
                        return false;
                    if (where?.endDate?.gte && new Date(lv.endDate) < new Date(where.endDate.gte))
                        return false;
                    return true;
                }) || null);
            }),
            findUnique: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.leaveRequests.find((lv) => lv.id === where?.id) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.leaveRequests.filter((lv) => {
                    if (where?.tenantId && lv.tenantId !== where.tenantId)
                        return false;
                    if (where?.employeeId && lv.employeeId !== where.employeeId)
                        return false;
                    return true;
                });
            }),
            create: vitest_1.vi.fn(async ({ data }) => {
                const created = {
                    id: `lr-${s.leaveRequests.length + 1}`,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    leaveType: s.leaveTypes.find((t) => t.id === data.leaveTypeId) || { id: data.leaveTypeId, name: "Casual Leave" },
                    employee: s.employees.find((e) => e.id === data.employeeId) || null,
                    ...data,
                };
                s.leaveRequests.push(created);
                return created;
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.leaveRequests.findIndex((lv) => lv.id === where?.id);
                if (idx === -1)
                    throw new Error("Leave request not found");
                s.leaveRequests[idx] = { ...s.leaveRequests[idx], ...data };
                return s.leaveRequests[idx];
            }),
        },
        leaveType: {
            findFirst: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.leaveTypes.find((t) => t.id === where?.id && (!where?.tenantId || t.tenantId === where.tenantId)) || null;
            }),
            findMany: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.leaveTypes.filter((t) => !where?.tenantId || t.tenantId === where.tenantId);
            }),
        },
        leavePolicy: {
            findMany: vitest_1.vi.fn(async () => s.leavePolicies),
        },
        leaveLedgerEntry: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        holiday: {
            findMany: vitest_1.vi.fn(async () => s.holidays),
        },
        compOffConfig: {
            findFirst: vitest_1.vi.fn(async () => null),
        },
        employeeExit: {
            findFirst: vitest_1.vi.fn(async ({ where } = {}) => {
                return (s.exits.find((ex) => {
                    if (where?.id && ex.id !== where.id)
                        return false;
                    if (where?.tenantId && ex.tenantId !== where.tenantId)
                        return false;
                    return true;
                }) || null);
            }),
            update: vitest_1.vi.fn(async ({ where, data }) => {
                const idx = s.exits.findIndex((ex) => ex.id === where?.id);
                if (idx === -1)
                    throw new Error("Exit not found");
                s.exits[idx] = { ...s.exits[idx], ...data };
                return s.exits[idx];
            }),
        },
        assetAssignment: {
            findMany: vitest_1.vi.fn(async ({ where } = {}) => {
                return s.assetAssignments.filter((a) => !where?.employeeId || a.employeeId === where.employeeId);
            }),
        },
        userRole: {
            deleteMany: vitest_1.vi.fn(async ({ where } = {}) => {
                const before = s.userRoles.length;
                s.userRoles = s.userRoles.filter((r) => !(r.userId === where?.userId && r.tenantId === where?.tenantId));
                return { count: before - s.userRoles.length };
            }),
        },
        userRoleAssignment: {
            deleteMany: vitest_1.vi.fn(async ({ where } = {}) => {
                const before = s.userRoleAssignments.length;
                s.userRoleAssignments = s.userRoleAssignments.filter((r) => !(r.userId === where?.userId && r.tenantId === where?.tenantId));
                return { count: before - s.userRoleAssignments.length };
            }),
        },
        deviceSession: {
            updateMany: vitest_1.vi.fn(async ({ where, data }) => {
                let count = 0;
                for (const sess of s.deviceSessions) {
                    if (sess.userId === where?.userId && !sess.revoked) {
                        sess.revoked = data.revoked;
                        sess.revokedAt = data.revokedAt;
                        count++;
                    }
                }
                return { count };
            }),
        },
        user: {
            update: vitest_1.vi.fn(async ({ where, data }) => ({ id: where?.id, ...data })),
        },
        employeeEvent: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const ev = { id: `ev-${s.employeeEvents.length + 1}`, ...data };
                s.employeeEvents.push(ev);
                return ev;
            }),
        },
        notification: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: `notif-${s.notifications.length + 1}`, ...data };
                s.notifications.push(rec);
                return rec;
            }),
        },
        attendance: {
            findMany: vitest_1.vi.fn(async () => []),
        },
        attendanceRegularization: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: `reg-${s.regularizations.length + 1}`, ...data };
                s.regularizations.push(rec);
                return rec;
            }),
        },
        customField: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async () => ({ count: 0 })),
        },
        customFieldDefinition: {
            findMany: vitest_1.vi.fn(async () => []),
            create: vitest_1.vi.fn(async ({ data }) => ({ id: `cfd-${Math.random()}`, ...data })),
        },
        customFieldValue: {
            findMany: vitest_1.vi.fn(async () => []),
            createMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            deleteMany: vitest_1.vi.fn(async () => ({ count: 0 })),
            upsert: vitest_1.vi.fn(async ({ create }) => create),
        },
        auditLog: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: `aud-${s.auditLogs.length + 1}`, ...data };
                s.auditLogs.push(rec);
                return rec;
            }),
        },
        outboxEvent: {
            create: vitest_1.vi.fn(async ({ data }) => {
                const rec = { id: `out-${s.outboxEvents.length + 1}`, ...data };
                s.outboxEvents.push(rec);
                return rec;
            }),
        },
    };
    return {
        state: s,
        mockDb: dbOps,
        mockInvalidateAuthCache: vitest_1.vi.fn(),
    };
});
// Deterministic public DNS lookup for safe HTTPS webhook URLs in offline tests
vitest_1.vi.mock("dns", () => ({
    default: {
        promises: {
            lookup: vitest_1.vi.fn(async (hostname) => {
                if (hostname === "hooks.slack.com" || hostname === "api.workspace.google.com") {
                    return [{ address: "34.231.12.90", family: 4 }];
                }
                return [{ address: "127.0.0.1", family: 4 }];
            }),
        },
    },
    promises: {
        lookup: vitest_1.vi.fn(async (hostname) => {
            if (hostname === "hooks.slack.com" || hostname === "api.workspace.google.com") {
                return [{ address: "34.231.12.90", family: 4 }];
            }
            return [{ address: "127.0.0.1", family: 4 }];
        }),
    },
}));
vitest_1.vi.mock("../prisma", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../prisma.js", () => ({ prisma: mockDb, rawPrisma: mockDb }));
vitest_1.vi.mock("../context/tenant-context", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../context/tenant-context.js", () => ({ getTenantDb: () => mockDb }));
vitest_1.vi.mock("../middleware/auth", () => ({
    WORKSPACE_USER_ACCESS_GROUP: "user_access",
    buildWorkspaceUserDisabledKey: (userId) => `user_disabled:${userId}`,
    invalidateAuthCache: mockInvalidateAuthCache,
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
        req.tenantId = req.user?.tenantId || "t1";
        return next();
    },
}));
vitest_1.vi.mock("../middleware/idempotency.middleware", () => ({
    enforceIdempotency: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../services/audit.service", () => ({
    AuditService: {
        log: vitest_1.vi.fn(async (entry) => {
            state.auditLogs.push(entry);
            return entry;
        }),
        logMutation: vitest_1.vi.fn(async (entry) => {
            state.auditLogs.push(entry);
            return entry;
        }),
    },
}));
vitest_1.vi.mock("../services/outbox.service", () => ({
    OutboxService: {
        publish: vitest_1.vi.fn(async (ev) => {
            state.outboxEvents.push(ev);
            return ev;
        }),
        createEvent: vitest_1.vi.fn(async (ev) => {
            state.outboxEvents.push(ev);
            return ev;
        }),
        createOutboxEvent: vitest_1.vi.fn(async (ev) => {
            state.outboxEvents.push(ev);
            return ev;
        }),
    },
}));
vitest_1.vi.mock("../services/notification.service", () => ({
    NotificationService: {
        createNotification: vitest_1.vi.fn(async (n) => {
            state.notifications.push(n);
            return n;
        }),
        sendNotification: vitest_1.vi.fn(async (n) => {
            state.notifications.push(n);
            return n;
        }),
    },
}));
vitest_1.vi.mock("../services/attendance.service", () => ({
    AttendanceService: {
        assertValidBiometricToken: vitest_1.vi.fn(),
        assertMonthUnlocked: vitest_1.vi.fn(async () => undefined),
        recordPunch: vitest_1.vi.fn(async (tenantId, employeeId, data) => {
            const punch = { id: `punch-${state.punches.length + 1}`, tenantId, employeeId, ...data };
            state.punches.push(punch);
            return punch;
        }),
    },
}));
vitest_1.vi.mock("../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../lib/auth-helpers", () => ({
    provisionEmployeeUser: vitest_1.vi.fn(async (_tx, opts) => `u-provisioned-${opts.email}`),
}));
vitest_1.vi.mock("../lib/password-worker-pool", () => ({
    hashPasswordQueued: vitest_1.vi.fn(async () => "$2a$10$mockhashedpassword"),
}));
vitest_1.vi.mock("../services/employee-system-id.service", () => ({
    EmployeeSystemIdService: {
        generateSystemId: vitest_1.vi.fn(async () => "SYS-2026-0099"),
    },
}));
vitest_1.vi.mock("../lib/reporting-hierarchy-validator", () => ({
    validateReportingHierarchy: vitest_1.vi.fn(async () => ({ valid: true })),
}));
const leave_service_1 = require("../services/leave.service");
const employee_service_1 = require("../services/employee.service");
const lifecycle_service_1 = require("../services/lifecycle.service");
const supergroups_service_1 = require("../services/supergroups.service");
const alumni_lms_service_1 = require("../services/alumni-lms.service");
const alumni_lms_routes_1 = require("../routes/alumni-lms.routes");
const me_attendance_routes_1 = require("../routes/me-attendance.routes");
const me_leave_routes_1 = require("../routes/me-leave.routes");
function buildTestApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json({ limit: "10mb" }));
    app.use("/api/me/attendance", me_attendance_routes_1.meAttendanceRouter);
    app.use("/api/me/leave", me_leave_routes_1.meLeaveRouter);
    app.use("/api/hr/training/lms", alumni_lms_routes_1.hrLmsRouter);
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
                const chunks = [];
                res.on("data", (c) => chunks.push(Buffer.from(c)));
                res.on("end", () => {
                    const raw = Buffer.concat(chunks).toString("utf8");
                    server.close(() => {
                        try {
                            resolve({ status: res.statusCode || 0, body: raw ? JSON.parse(raw) : {} });
                        }
                        catch {
                            resolve({ status: res.statusCode || 0, body: raw });
                        }
                    });
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
/**
 * Helper: constructs a valid in-memory PKZIP archive with Deflate compression
 * to test real `.zip` SCORM package manifest extraction.
 */
function buildRealZipBuffer(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const file of files) {
        const nameBuf = Buffer.from(file.name, "utf8");
        const rawBuf = Buffer.from(file.content, "utf8");
        const compressed = zlib_1.default.deflateRawSync(rawBuf);
        // Local file header (30 bytes + name)
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4); // version needed
        lh.writeUInt16LE(0, 6); // flags
        lh.writeUInt16LE(8, 8); // deflate
        lh.writeUInt16LE(0, 10);
        lh.writeUInt16LE(0, 12);
        lh.writeUInt32LE(0, 14); // crc32 (unused by reader)
        lh.writeUInt32LE(compressed.length, 18);
        lh.writeUInt32LE(rawBuf.length, 22);
        lh.writeUInt16LE(nameBuf.length, 26);
        lh.writeUInt16LE(0, 28);
        localParts.push(lh, nameBuf, compressed);
        // Central directory header (46 bytes + name)
        const cd = Buffer.alloc(46);
        cd.writeUInt32LE(0x02014b50, 0);
        cd.writeUInt16LE(20, 4);
        cd.writeUInt16LE(20, 6);
        cd.writeUInt16LE(0, 8);
        cd.writeUInt16LE(8, 10); // deflate
        cd.writeUInt16LE(0, 12);
        cd.writeUInt16LE(0, 14);
        cd.writeUInt32LE(0, 16);
        cd.writeUInt32LE(compressed.length, 20);
        cd.writeUInt32LE(rawBuf.length, 24);
        cd.writeUInt16LE(nameBuf.length, 28);
        cd.writeUInt16LE(0, 30);
        cd.writeUInt16LE(0, 32);
        cd.writeUInt16LE(0, 34);
        cd.writeUInt16LE(0, 36);
        cd.writeUInt32LE(0, 38);
        cd.writeUInt32LE(offset, 42);
        centralParts.push(cd, nameBuf);
        offset += lh.length + nameBuf.length + compressed.length;
    }
    const centralDirBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDirBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localParts, centralDirBuf, eocd]);
}
(0, vitest_1.describe)("Phase 3B — End-to-End Live Wiring (OOO Leave Delegation, SCIM Hire/Exit Webhooks, Onboarding LMS, Alumni Guard & SCORM Manifest)", () => {
    let app;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        state.user = null;
        state.settingsStore.clear();
        state.leaveRequests = [];
        state.leavePolicies = [];
        state.holidays = [];
        state.exits = [];
        state.assetAssignments = [];
        state.deviceSessions = [];
        state.userRoles = [];
        state.userRoleAssignments = [];
        state.auditLogs = [];
        state.outboxEvents = [];
        state.notifications = [];
        state.employeeEvents = [];
        state.regularizations = [];
        state.punches = [];
        state.leaveTypes = [
            {
                id: "lt-cl",
                tenantId: "t1",
                name: "Casual Leave",
                code: "CL",
                daysPerYear: 12,
                isPaid: true,
                halfDayAllowed: true,
                sandwichRule: false,
                status: "active",
            },
        ];
        state.employees = [
            {
                id: "emp-mgr",
                tenantId: "t1",
                userId: "u-mgr",
                employeeCode: "EMP-001",
                firstName: "Rohan",
                lastName: "Kapoor",
                email: "rohan.mgr@acme.com",
                position: "Engineering Manager",
                employmentType: "full_time",
                status: "active",
                departmentId: "dept-eng",
                branchId: "br-blr",
                designationId: "des-em",
                managerId: null,
                department: { id: "dept-eng", name: "Engineering" },
                branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR" },
                designation: { id: "des-em", name: "Engineering Manager" },
                joinedAt: new Date("2023-01-10T00:00:00.000Z"),
            },
            {
                id: "emp-delegate",
                tenantId: "t1",
                userId: "u-delegate",
                employeeCode: "EMP-002",
                firstName: "Ananya",
                lastName: "Iyer",
                email: "ananya.delegate@acme.com",
                position: "Staff Engineer",
                employmentType: "full_time",
                status: "active",
                departmentId: "dept-eng",
                branchId: "br-blr",
                designationId: "des-se",
                managerId: null,
                department: { id: "dept-eng", name: "Engineering" },
                branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR" },
                designation: { id: "des-se", name: "Staff Engineer" },
                joinedAt: new Date("2024-01-10T00:00:00.000Z"),
            },
            {
                id: "emp-dev",
                tenantId: "t1",
                userId: "u-dev",
                employeeCode: "EMP-003",
                firstName: "Alice",
                lastName: "Verma",
                email: "alice@acme.com",
                position: "Senior Software Engineer",
                employmentType: "full_time",
                status: "active",
                departmentId: "dept-eng",
                branchId: "br-blr",
                designationId: "des-swe",
                managerId: "emp-mgr",
                department: { id: "dept-eng", name: "Engineering" },
                branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR" },
                designation: { id: "des-swe", name: "Software Engineer" },
                joinedAt: new Date("2025-03-01T00:00:00.000Z"),
            },
            {
                id: "emp-bystander",
                tenantId: "t1",
                userId: "u-bystander",
                employeeCode: "EMP-004",
                firstName: "Vikram",
                lastName: "Rao",
                email: "vikram@acme.com",
                position: "Sales Executive",
                employmentType: "full_time",
                status: "active",
                departmentId: "dept-sales",
                branchId: "br-blr",
                designationId: "des-sales",
                managerId: null,
                department: { id: "dept-sales", name: "Sales" },
                branch: { id: "br-blr", name: "Bengaluru HQ", code: "BLR" },
                designation: { id: "des-sales", name: "Sales Executive" },
                joinedAt: new Date("2025-01-01T00:00:00.000Z"),
            },
        ];
        app = buildTestApp();
    });
    // =========================================================================
    // 1. OOO DELEGATION WIRED INTO LIVE LEAVE APPROVAL
    // =========================================================================
    (0, vitest_1.describe)("1. Live Leave OOO Delegation (submitApplication & assertReviewerAuthorized)", () => {
        (0, vitest_1.it)("authorizes the resolved OOO delegate when the reporting manager is on approved leave today, while rejecting unauthorized peers and self-approval", async () => {
            const today = new Date();
            const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1));
            const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 2));
            // Configure OOO delegation rule: emp-mgr -> emp-delegate (auto-triggers on approved leave)
            await supergroups_service_1.SupergroupsService.createOooDelegation("t1", {
                managerId: "emp-mgr",
                delegateId: "emp-delegate",
                startDate: "2026-01-01",
                endDate: "2026-01-02",
                modules: ["leave"],
                autoTriggerOnLeave: true,
                reason: "Manager PTO Backup",
            });
            // Manager emp-mgr is currently on approved leave covering today
            state.leaveRequests.push({
                id: "lr-mgr-ooo-today",
                tenantId: "t1",
                employeeId: "emp-mgr",
                leaveTypeId: "lt-cl",
                status: "approved",
                startDate: start,
                endDate: end,
                days: 4,
                reason: "Annual PTO",
            });
            const targetEmp = { id: "emp-dev", userId: "u-dev", managerId: "emp-mgr" };
            // 1. Resolved OOO delegate (u-delegate / emp-delegate) is AUTHORIZED with delegation metadata!
            const delegateAuth = await leave_service_1.LeaveService.assertReviewerAuthorized("t1", "u-delegate", ["employee"], targetEmp);
            (0, vitest_1.expect)(delegateAuth.authorized).toBe(true);
            (0, vitest_1.expect)(delegateAuth.delegated).toBe(true);
            (0, vitest_1.expect)(delegateAuth.via).toBe("ooo_delegation");
            (0, vitest_1.expect)(delegateAuth.delegationMeta?.primaryApproverId).toBe("emp-mgr");
            (0, vitest_1.expect)(delegateAuth.delegationMeta?.effectiveApproverId).toBe("emp-delegate");
            (0, vitest_1.expect)(delegateAuth.delegationMeta?.reason).toBe("approved_leave_ooo_handoff");
            // 2. Unrelated bystander is still rejected with 403 UNAUTHORIZED_APPROVER
            await (0, vitest_1.expect)(leave_service_1.LeaveService.assertReviewerAuthorized("t1", "u-bystander", ["employee"], targetEmp)).rejects.toMatchObject({ status: 403, code: "UNAUTHORIZED_APPROVER" });
            // 3. Self-approval remains strictly forbidden
            await (0, vitest_1.expect)(leave_service_1.LeaveService.assertReviewerAuthorized("t1", "u-dev", ["employee"], targetEmp)).rejects.toMatchObject({ status: 403, code: "SELF_APPROVAL_FORBIDDEN" });
            // 4. submitApplication automatically routes approverId to resolved OOO delegate & records delegation metadata
            vitest_1.vi.spyOn(leave_service_1.LeaveService, "validateDryRun").mockResolvedValueOnce({
                isValid: true,
                totalDays: 2,
                warnings: [],
                requiresApproval: true,
                isCompOff: false,
            });
            const submitted = await leave_service_1.LeaveService.submitApplication("t1", "emp-dev", {
                leaveTypeId: "lt-cl",
                startDate: "2026-12-28",
                endDate: "2026-12-29",
                reason: "Family travel",
            }, "u-dev");
            (0, vitest_1.expect)(submitted.approverId).toBe("emp-delegate");
            (0, vitest_1.expect)(submitted.oooDelegation?.delegated).toBe(true);
            (0, vitest_1.expect)(submitted.oooDelegation?.primaryApproverId).toBe("emp-mgr");
            (0, vitest_1.expect)(submitted.oooDelegation?.effectiveApproverId).toBe("emp-delegate");
            (0, vitest_1.expect)(state.auditLogs.some((a) => a.action === "LEAVE_APPROVER_OOO_DELEGATED")).toBe(true);
        });
    });
    // =========================================================================
    // 2. LIVE HIRE -> SCIM `employee.created` WEBHOOK & ONBOARDING LMS ENROLL
    // =========================================================================
    (0, vitest_1.describe)("2. New-Hire Post-Commit SCIM Provisioning & Onboarding LMS Auto-Enrollment", () => {
        (0, vitest_1.it)("dispatches signed SCIM employee.created webhook and auto-enrolls matching onboarding Learning Plans with relative due dates", async () => {
            // Configure enabled Slack & Google Workspace outbound webhooks
            await supergroups_service_1.SupergroupsService.updateScimConfig("t1", {
                webhooks: [
                    {
                        provider: "slack",
                        enabled: true,
                        url: "https://hooks.slack.com/services/T111/B222/XYZ",
                        secret: "whsec_live_hire_signing_secret_99",
                        events: ["scim.user.provisioned", "scim.user.deprovisioned"],
                    },
                ],
            }, { userId: "u-admin" });
            // Seed active Onboarding LMS courses & Learning Plans (1 matching Engineering onboarding, 1 non-matching Sales plan)
            const poshCourse = await alumni_lms_service_1.AlumniLmsService.createHrCourse("t1", "u-hr", {
                title: "POSH Induction",
                code: "LMS-POSH-1",
                lessons: [{ title: "POSH Policy", type: "article", articleContent: "Policy text" }],
            });
            const secCourse = await alumni_lms_service_1.AlumniLmsService.createHrCourse("t1", "u-hr", {
                title: "Engineering Security 101",
                code: "LMS-SEC-1",
                lessons: [{ title: "InfoSec", type: "article", articleContent: "Security basics" }],
            });
            const engOnboardingPlan = await alumni_lms_service_1.AlumniLmsService.createHrLearningPlan("t1", "u-hr", {
                title: "Engineering New Joiner Track",
                triggerType: "onboarding",
                targetDepartmentIds: ["dept-eng"],
                autoAssignOnOnboarding: true,
                items: [
                    { courseId: poshCourse.id, dueDayOffset: 7, isMandatory: true },
                    { courseId: secCourse.id, dueDayOffset: 14, isMandatory: true },
                ],
            });
            const salesOnlyPlan = await alumni_lms_service_1.AlumniLmsService.createHrLearningPlan("t1", "u-hr", {
                title: "Sales CRM Onboarding",
                triggerType: "department",
                targetDepartmentIds: ["dept-sales"],
                autoAssignOnOnboarding: false,
                items: [{ courseId: poshCourse.id, dueDayOffset: 5, isMandatory: true }],
            });
            // Execute live new-hire creation via EmployeeService.createEmployeeAtomic
            const newHire = await employee_service_1.EmployeeService.createEmployeeAtomic("t1", "u-hr", {
                firstName: "Neha",
                lastName: "Desai",
                email: "neha.desai@acme.com",
                employeeCode: "EMP-NEW-01",
                departmentId: "dept-eng",
                branchId: "br-blr",
                designationId: "des-swe",
                position: "Software Engineer",
                joinedAt: "2026-12-22T00:00:00.000Z",
                salary: 180000,
                pan: "ZZZZZ9999Z",
                autoProvisionDay1: false,
            });
            (0, vitest_1.expect)(newHire.id).toBeTruthy();
            // Verify signed SCIM `employee.created` delivery in delivery ledger
            const deliveries = await supergroups_service_1.SupergroupsService.listWebhookDeliveries("t1", 10);
            const hireDelivery = deliveries.find((d) => d.provider === "slack" && d.event === "employee.created");
            (0, vitest_1.expect)(hireDelivery).toBeDefined();
            (0, vitest_1.expect)(hireDelivery?.status).toBe("dry_run_ok");
            (0, vitest_1.expect)(hireDelivery?.signatureHeader).toMatch(/^sha256=[a-f0-9]{64}$/);
            (0, vitest_1.expect)(hireDelivery?.payloadSummary?.employeeEmail).toBe("neha.desai@acme.com");
            (0, vitest_1.expect)(JSON.stringify(hireDelivery)).not.toContain("ZZZZZ9999Z");
            (0, vitest_1.expect)(JSON.stringify(hireDelivery)).not.toContain("180000");
            // Verify matching Engineering Onboarding plan was auto-enrolled with exact Day +7 & Day +14 due dates
            const assignSetting = state.settingsStore.get("TENANT:t1:lms_plan_assignments");
            const myAssigns = (assignSetting?.valueJson?.assignments || []).filter((a) => a.employeeId === newHire.id);
            (0, vitest_1.expect)(myAssigns).toHaveLength(1);
            (0, vitest_1.expect)(myAssigns[0].planId).toBe(engOnboardingPlan.id);
            (0, vitest_1.expect)(myAssigns[0].planId).not.toBe(salesOnlyPlan.id);
            (0, vitest_1.expect)(myAssigns[0].courseDueDates[poshCourse.id]).toBe("2026-12-29T00:00:00.000Z");
            (0, vitest_1.expect)(myAssigns[0].courseDueDates[secCourse.id]).toBe("2027-01-05T00:00:00.000Z");
            // Re-running auto-enroll is strictly idempotent (zero duplicate assignments)
            const secondRun = await (0, alumni_lms_service_1.autoEnrollEmployeeInMatchingLearningPlans)("t1", newHire);
            (0, vitest_1.expect)(secondRun.newlyEnrolledPlanIds).toHaveLength(0);
            (0, vitest_1.expect)(secondRun.alreadyEnrolledPlanIds).toEqual([engOnboardingPlan.id]);
        });
    });
    // =========================================================================
    // 3. LIFECYCLE FINALIZE EXIT -> SCIM `employee.exited` & ALUMNI READ-ONLY FLAG
    // =========================================================================
    (0, vitest_1.describe)("3. LifecycleService.finalizeExit() SCIM Deprovisioning & Alumni Read-Only Mode", () => {
        (0, vitest_1.it)("dispatches signed SCIM employee.exited webhook, revokes active sessions, and persists alumni_access Setting", async () => {
            await supergroups_service_1.SupergroupsService.updateScimConfig("t1", {
                webhooks: [
                    {
                        provider: "google_workspace",
                        enabled: true,
                        url: "https://api.workspace.google.com/scim/hook",
                        secret: "whsec_exit_deprov_secret_2026",
                        events: ["scim.user.provisioned", "scim.user.deprovisioned"],
                    },
                ],
            }, { userId: "u-admin" });
            state.deviceSessions.push({
                id: "sess-alice-1",
                userId: "u-dev",
                revoked: false,
                revokedAt: null,
            });
            state.userRoles.push({ userId: "u-dev", tenantId: "t1", role: "employee" });
            state.exits.push({
                id: "exit-alice-1",
                tenantId: "t1",
                employeeId: "emp-dev",
                exitCode: "EXIT-2026-ALICE",
                status: "clearance_pending",
                fnfSettlementStatus: "settled",
                fnfSettledAt: null,
                employee: state.employees.find((e) => e.id === "emp-dev"),
                checklists: [{ id: "chk-1", department: "IT", title: "Laptop returned", isCompleted: true }],
            });
            const finalized = await lifecycle_service_1.LifecycleService.finalizeExit("t1", "u-hr", "exit-alice-1");
            (0, vitest_1.expect)(finalized.status).toBe("completed");
            (0, vitest_1.expect)(finalized.alumniPortalEnabled).toBe(true);
            (0, vitest_1.expect)(state.deviceSessions[0].revoked).toBe(true);
            (0, vitest_1.expect)(state.userRoles).toHaveLength(0);
            (0, vitest_1.expect)(mockInvalidateAuthCache).toHaveBeenCalledWith("u-dev");
            // Verify Alumni Read-Only flag persisted cleanly in tenant Setting (`group: "alumni_access"`, `key: "user:u-dev"`)
            const alumniRow = state.settingsStore.get(`TENANT:t1:${(0, alumni_lms_service_1.buildAlumniAccessKey)("u-dev")}`);
            (0, vitest_1.expect)(alumniRow).toBeDefined();
            (0, vitest_1.expect)(alumniRow.group).toBe(alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS);
            (0, vitest_1.expect)(alumniRow.valueJson.alumniReadOnly).toBe(true);
            (0, vitest_1.expect)(alumniRow.valueJson.alumniPortalEnabled).toBe(true);
            (0, vitest_1.expect)(alumniRow.valueJson.exitId).toBe("exit-alice-1");
            // Verify SCIM `employee.exited` webhook delivery logged
            const deliveries = await supergroups_service_1.SupergroupsService.listWebhookDeliveries("t1", 10);
            const exitDelivery = deliveries.find((d) => d.provider === "google_workspace" && d.event === "employee.exited");
            (0, vitest_1.expect)(exitDelivery).toBeDefined();
            (0, vitest_1.expect)(exitDelivery?.status).toBe("dry_run_ok");
            (0, vitest_1.expect)(exitDelivery?.signatureHeader).toMatch(/^sha256=[a-f0-9]{64}$/);
            (0, vitest_1.expect)(exitDelivery?.payloadSummary?.employeeEmail).toBe("alice@acme.com");
            // Explicitly disabling alumniPortalEnabled removes alumni_access flag cleanly
            await lifecycle_service_1.LifecycleService.finalizeExit("t1", "u-hr", "exit-alice-1", {
                alumniPortalEnabled: false,
            });
            (0, vitest_1.expect)(state.settingsStore.get(`TENANT:t1:${(0, alumni_lms_service_1.buildAlumniAccessKey)("u-dev")}`)).toBeUndefined();
        });
    });
    // =========================================================================
    // 4. REQUIRE NON-ALUMNI MIDDLEWARE ON LIVE ATTENDANCE & LEAVE ROUTES
    // =========================================================================
    (0, vitest_1.describe)("4. requireNonAlumniActiveEmployee Guard on me-attendance & me-leave Mutating Routes", () => {
        (0, vitest_1.it)("blocks alumni with 403 ALUMNI_READ_ONLY on check-in, check-out, regularizations, leave apply & cancel while allowing active employees", async () => {
            // Seed alumni_access Setting flag for u-dev (as written by finalizeExit)
            await mockDb.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: "t1",
                        key: (0, alumni_lms_service_1.buildAlumniAccessKey)("u-dev"),
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: "t1",
                    group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                    key: (0, alumni_lms_service_1.buildAlumniAccessKey)("u-dev"),
                    valueJson: { enabled: true, alumniPortalEnabled: true, alumniReadOnly: true },
                    valueType: "json",
                },
                update: {
                    group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                    valueJson: { enabled: true, alumniPortalEnabled: true, alumniReadOnly: true },
                },
            });
            // Log in as Alumni user (standard employee JWT roles, marked alumni via alumni_access Setting)
            state.user = {
                userId: "u-dev",
                tenantId: "t1",
                email: "alice@acme.com",
                roles: ["employee"],
            };
            const alumniCheckIn = await httpRequest(app, "POST", "/api/me/attendance/check-in", {});
            (0, vitest_1.expect)(alumniCheckIn.status).toBe(403);
            (0, vitest_1.expect)(alumniCheckIn.body.code).toBe("ALUMNI_READ_ONLY");
            const alumniCheckOut = await httpRequest(app, "POST", "/api/me/attendance/check-out", {});
            (0, vitest_1.expect)(alumniCheckOut.status).toBe(403);
            (0, vitest_1.expect)(alumniCheckOut.body.code).toBe("ALUMNI_READ_ONLY");
            const alumniReg = await httpRequest(app, "POST", "/api/me/attendance/regularizations", {
                attendanceDate: "2026-12-20",
                reason: "Forgot punch",
            });
            (0, vitest_1.expect)(alumniReg.status).toBe(403);
            (0, vitest_1.expect)(alumniReg.body.code).toBe("ALUMNI_READ_ONLY");
            const alumniLeaveApply = await httpRequest(app, "POST", "/api/me/leave/applications", {
                leaveTypeId: "lt-cl",
                startDate: "2026-12-28",
                endDate: "2026-12-29",
                reason: "Vacation",
            });
            (0, vitest_1.expect)(alumniLeaveApply.status).toBe(403);
            (0, vitest_1.expect)(alumniLeaveApply.body.code).toBe("ALUMNI_READ_ONLY");
            const alumniLeaveCancel = await httpRequest(app, "POST", "/api/me/leave/applications/lr-any/cancel", { reason: "Changed mind" });
            (0, vitest_1.expect)(alumniLeaveCancel.status).toBe(403);
            (0, vitest_1.expect)(alumniLeaveCancel.body.code).toBe("ALUMNI_READ_ONLY");
            // Read-only GET endpoints remain accessible
            const alumniReadRecords = await httpRequest(app, "GET", "/api/me/attendance/records");
            (0, vitest_1.expect)(alumniReadRecords.status).toBe(200);
            // Now switch to Active Employee (u-bystander, status: "active", no alumni_access flag)
            state.user = {
                userId: "u-bystander",
                tenantId: "t1",
                email: "vikram@acme.com",
                roles: ["employee"],
            };
            const activeCheckIn = await httpRequest(app, "POST", "/api/me/attendance/check-in", {});
            (0, vitest_1.expect)(activeCheckIn.status).toBe(200);
            (0, vitest_1.expect)(state.punches).toHaveLength(1);
            (0, vitest_1.expect)(state.punches[0].type).toBe("check_in");
            vitest_1.vi.spyOn(leave_service_1.LeaveService, "submitApplication").mockResolvedValueOnce({
                id: "lr-active-1",
                status: "pending",
                days: 1,
            });
            const activeLeaveApply = await httpRequest(app, "POST", "/api/me/leave/applications", {
                leaveTypeId: "lt-cl",
                startDate: "2026-12-28",
                endDate: "2026-12-28",
                reason: "Personal errand",
            });
            (0, vitest_1.expect)(activeLeaveApply.status).toBe(201);
            (0, vitest_1.expect)(activeLeaveApply.body.id).toBe("lr-active-1");
        });
    });
    // =========================================================================
    // 5. SCORM 1.2 / 2004 `imsmanifest.xml` & `.zip` PARSER ENDPOINT
    // =========================================================================
    (0, vitest_1.describe)("5. SCORM imsmanifest.xml & .zip Package Manifest Parser", () => {
        const SCORM_12_XML = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="COM-ACME-POSH-12" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-POSH">
    <organization identifier="ORG-POSH">
      <title>POSH &amp; Workplace Ethics (SCORM 1.2)</title>
      <item identifier="ITEM-1" identifierref="RES-SCO-1">
        <title>POSH Core Module</title>
        <adlcp:masteryscore>85</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-SCO-1" type="webcontent" adlcp:scormtype="sco" href="scormcontent/index.html">
      <file href="scormcontent/index.html" />
    </resource>
  </resources>
</manifest>`;
        const SCORM_2004_XML = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="COM-ACME-ISO-2004" version="1.3"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 4th Edition</schemaversion>
  </metadata>
  <organizations default="ORG-ISO">
    <organization identifier="ORG-ISO">
      <title>ISO-27001 Information Security</title>
      <item identifier="ITEM-ISO" identifierref="RES-ISO">
        <title>Security Controls SCO</title>
        <imsss:sequencing>
          <imsss:objectives>
            <imsss:primaryObjective objectiveID="OBJ-1">
              <imsss:minNormalizedMeasure>0.75</imsss:minNormalizedMeasure>
            </imsss:primaryObjective>
          </imsss:objectives>
        </imsss:sequencing>
      </item>
    </organization>
  </organizations>
  <resources xml:base="content/">
    <resource identifier="RES-ISO" type="webcontent" adlcp:scormType="sco" href="launch/sco_main.html" />
  </resources>
</manifest>`;
        (0, vitest_1.it)("enforces HR/Admin RBAC on POST /api/hr/training/lms/scorm/parse-manifest", async () => {
            state.user = { userId: "u-dev", tenantId: "t1", roles: ["employee"] };
            const res = await httpRequest(app, "POST", "/api/hr/training/lms/scorm/parse-manifest", {
                manifestXml: SCORM_12_XML,
            });
            (0, vitest_1.expect)(res.status).toBe(403);
        });
        (0, vitest_1.it)("parses SCORM 1.2 and SCORM 2004 imsmanifest.xml accurately (version, title, entry point, mastery score)", async () => {
            state.user = { userId: "u-hr", tenantId: "t1", roles: ["hr_admin"] };
            const res12 = await httpRequest(app, "POST", "/api/hr/training/lms/scorm/parse-manifest", {
                manifestXml: SCORM_12_XML,
            });
            (0, vitest_1.expect)(res12.status).toBe(200);
            (0, vitest_1.expect)(res12.body.version).toBe("1.2");
            (0, vitest_1.expect)(res12.body.title).toBe("POSH & Workplace Ethics (SCORM 1.2)");
            (0, vitest_1.expect)(res12.body.entryPoint).toBe("scormcontent/index.html");
            (0, vitest_1.expect)(res12.body.launchHref).toBe("scormcontent/index.html");
            (0, vitest_1.expect)(res12.body.masteryScore).toBe(85);
            (0, vitest_1.expect)(res12.body.masteryScoreSource).toBe("adlcp:masteryscore");
            const res2004 = await httpRequest(app, "POST", "/api/hr/training/lms/scorm/parse-manifest", {
                manifestXml: SCORM_2004_XML,
            });
            (0, vitest_1.expect)(res2004.status).toBe(200);
            (0, vitest_1.expect)(res2004.body.version).toBe("2004");
            (0, vitest_1.expect)(res2004.body.title).toBe("ISO-27001 Information Security");
            (0, vitest_1.expect)(res2004.body.entryPoint).toBe("content/launch/sco_main.html");
            (0, vitest_1.expect)(res2004.body.masteryScore).toBe(75);
            (0, vitest_1.expect)(res2004.body.masteryScoreSource).toBe("imsss:minNormalizedMeasure");
        });
        (0, vitest_1.it)("extracts imsmanifest.xml from a real uploaded .zip SCORM package and blocks unsafe hrefs", async () => {
            state.user = { userId: "u-hr", tenantId: "t1", roles: ["hr_admin"] };
            const zipBuf = buildRealZipBuffer([
                { name: "imsmanifest.xml", content: SCORM_12_XML },
                { name: "scormcontent/index.html", content: "<html><body>SCO</body></html>" },
            ]);
            const zipRes = await httpRequest(app, "POST", "/api/hr/training/lms/scorm/parse-manifest", {
                zipBase64: zipBuf.toString("base64"),
                fileName: "posh-scorm12.zip",
            });
            (0, vitest_1.expect)(zipRes.status).toBe(200);
            (0, vitest_1.expect)(zipRes.body.sourceFormat).toBe("zip");
            (0, vitest_1.expect)(zipRes.body.version).toBe("1.2");
            (0, vitest_1.expect)(zipRes.body.title).toBe("POSH & Workplace Ethics (SCORM 1.2)");
            (0, vitest_1.expect)(zipRes.body.entryPoint).toBe("scormcontent/index.html");
            (0, vitest_1.expect)(zipRes.body.masteryScore).toBe(85);
            (0, vitest_1.expect)(zipRes.body.entryPointExistsInZip).toBe(true);
            // Unsafe javascript: href is rejected cleanly
            const badXml = SCORM_12_XML.replace("scormcontent/index.html", "javascript:alert(1)");
            (0, vitest_1.expect)(() => (0, alumni_lms_service_1.parseScormManifestXml)(badXml)).toThrow(/Unsafe protocol/i);
        });
    });
});
