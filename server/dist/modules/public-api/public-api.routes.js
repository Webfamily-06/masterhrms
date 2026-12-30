"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicApiRouter = void 0;
exports.authenticateApiKey = authenticateApiKey;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const prisma_1 = require("../../prisma");
const public_api_service_1 = require("./public-api.service");
const audit_service_1 = require("../../services/audit.service");
const auth_1 = require("../../middleware/auth");
const super_audit_1 = require("../../lib/super-audit");
const entitlements_1 = require("../../middleware/entitlements");
const security_hardening_middleware_1 = require("../../middleware/security-hardening.middleware");
const zero_trust_sso_service_1 = require("../../services/zero-trust-sso.service");
exports.publicApiRouter = (0, express_1.Router)();
function handleZeroTrustRouteError(res, err, fallbackMessage) {
    if (err instanceof zero_trust_sso_service_1.SsrfGuardError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    if (err instanceof zero_trust_sso_service_1.ZeroTrustSsoError) {
        const payload = { error: err.message, code: err.code };
        if (err.retryAfterSeconds !== undefined) {
            res.setHeader("Retry-After", String(err.retryAfterSeconds));
            payload.retryAfterSeconds = err.retryAfterSeconds;
        }
        return res.status(err.statusCode).json(payload);
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    return res.status(500).json({ error: message || fallbackMessage });
}
// 1. OpenAPI Specification / Documentation Viewer (Publicly accessible with session or key)
exports.publicApiRouter.get("/docs", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
exports.publicApiRouter.get("/openapi.json", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
exports.publicApiRouter.get("/specs/openapi.json", (_req, res) => {
    res.json(public_api_service_1.PublicApiService.getOpenApiSpec());
});
exports.publicApiRouter.get("/scopes", (_req, res) => {
    return res.json({
        scopes: public_api_service_1.PUBLIC_API_SUPPORTED_SCOPES,
        rateLimitRuntime: public_api_service_1.PublicApiService.getRateLimiterRuntimeStatus(),
    });
});
// 2. Test / Verify Endpoint using API Key (rate-limited to defend against brute force / DoS)
exports.publicApiRouter.post("/verify", security_hardening_middleware_1.sensitiveEndpointLimiter, async (req, res) => {
    try {
        const { rawKey, requiredScope } = req.body || {};
        if (!rawKey) {
            return res.status(400).json({ error: "rawKey is required" });
        }
        const result = await public_api_service_1.PublicApiService.verifyApiKey(rawKey, requiredScope);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to verify API key" });
    }
});
function authenticateApiKey(requiredScope) {
    return async (req, res, next) => {
        try {
            const auth = String(req.headers.authorization || "").trim();
            const headerKey = String(req.headers["x-api-key"] || "").trim();
            const rawKey = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : headerKey;
            if (!rawKey || !rawKey.startsWith("mhr_live_")) {
                return res.status(401).json({ error: "Missing or invalid mhr_live_* API key.", code: "INVALID_KEY" });
            }
            const verified = await public_api_service_1.PublicApiService.verifyApiKey(rawKey, requiredScope);
            if (verified.rateLimitRemaining !== undefined) {
                res.setHeader("X-RateLimit-Remaining", String(verified.rateLimitRemaining));
            }
            if (verified.rateLimitResetSeconds !== undefined) {
                res.setHeader("X-RateLimit-Reset", String(verified.rateLimitResetSeconds));
            }
            if (verified.rateLimitScope) {
                res.setHeader("X-RateLimit-Scope", verified.rateLimitScope);
            }
            if (!verified.valid || !verified.tenantId) {
                const status = verified.error === "RATE_LIMIT_EXCEEDED"
                    ? 429
                    : verified.error === "INSUFFICIENT_SCOPE"
                        ? 403
                        : 401;
                return res.status(status).json({ error: verified.error || "Unauthorized", code: verified.error || "INVALID_KEY" });
            }
            req.apiTenantId = verified.tenantId;
            req.apiKeyId = verified.keyId;
            req.apiScopes = verified.scopes || [];
            return next();
        }
        catch (err) {
            return res.status(500).json({ error: err?.message || "API key authentication failed." });
        }
    };
}
exports.publicApiRouter.get("/employees", authenticateApiKey("employees:read"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
        const page = Math.max(1, Number(req.query.page) || 1);
        const skip = (page - 1) * take;
        const [total, employees] = await Promise.all([
            prisma_1.rawPrisma.employee.count({ where: { tenantId } }),
            prisma_1.rawPrisma.employee.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    position: true,
                    employmentType: true,
                    status: true,
                    joinedAt: true,
                    department: { select: { id: true, name: true } },
                    branch: { select: { id: true, name: true } },
                    designation: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: "desc" },
                skip,
                take,
            }),
        ]);
        return res.json({ data: employees, pagination: { page, limit: take, total } });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch employees." });
    }
});
exports.publicApiRouter.get("/attendance", authenticateApiKey("attendance:read"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
        const page = Math.max(1, Number(req.query.page) || 1);
        const rows = await prisma_1.rawPrisma.attendance.findMany({
            where: { tenantId },
            select: { id: true, employeeId: true, date: true, checkIn: true, checkOut: true, hours: true, status: true },
            orderBy: { date: "desc" },
            skip: (page - 1) * take,
            take,
        });
        return res.json({ data: rows, pagination: { page, limit: take } });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch attendance." });
    }
});
exports.publicApiRouter.get("/leave", authenticateApiKey("leave:read"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
        const page = Math.max(1, Number(req.query.page) || 1);
        const rows = await prisma_1.rawPrisma.leaveRequest.findMany({
            where: { tenantId },
            select: { id: true, employeeId: true, startDate: true, endDate: true, status: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * take,
            take,
        });
        return res.json({ data: rows, pagination: { page, limit: take } });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch leave requests." });
    }
});
exports.publicApiRouter.get("/org", authenticateApiKey("org:read"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const [branches, departments, designations] = await Promise.all([
            prisma_1.rawPrisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true }, take: 200 }),
            prisma_1.rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true, branchId: true }, take: 200 }),
            prisma_1.rawPrisma.designation.findMany({ where: { tenantId }, select: { id: true, name: true, departmentId: true }, take: 200 }),
        ]);
        return res.json({ branches, departments, designations });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch organization structure." });
    }
});
exports.publicApiRouter.get("/payroll/runs", authenticateApiKey("payroll:read"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const take = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
        const runs = await prisma_1.rawPrisma.payrollRun.findMany({
            where: { tenantId },
            select: { id: true, periodMonth: true, periodYear: true, status: true, totalNet: true, createdAt: true },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
            take,
        });
        return res.json({ data: runs });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch payroll runs." });
    }
});
// =========================================================================
// FIX-050 (CB-2): Zod-Validated, Idempotent, Tenant-Isolated Write Endpoints
// =========================================================================
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const publicCreateEmployeeSchema = zod_1.z.object({
    firstName: zod_1.z.string().trim().min(1, "firstName is required").max(100),
    lastName: zod_1.z.string().trim().min(1, "lastName is required").max(100),
    email: zod_1.z.string().trim().email("Valid email is required").max(255),
    employeeCode: zod_1.z.string().trim().min(1).max(50).optional(),
    phone: zod_1.z.string().trim().max(50).optional(),
    position: zod_1.z.string().trim().max(150).optional(),
    employmentType: zod_1.z
        .enum(["full_time", "part_time", "contract", "intern", "fixed_term"])
        .optional()
        .default("full_time"),
    joinedAt: zod_1.z.string().regex(ISO_DATE_RE, "joinedAt must be YYYY-MM-DD").optional(),
    branchId: zod_1.z.string().trim().min(1).max(36).optional(),
    departmentId: zod_1.z.string().trim().min(1).max(36).optional(),
    designationId: zod_1.z.string().trim().min(1).max(36).optional(),
});
const publicRecordAttendanceSchema = zod_1.z.object({
    employeeId: zod_1.z.string().trim().min(1, "employeeId is required").max(36),
    date: zod_1.z.string().regex(ISO_DATE_RE, "date must be YYYY-MM-DD"),
    checkIn: zod_1.z.string().datetime({ offset: true }).optional(),
    checkOut: zod_1.z.string().datetime({ offset: true }).optional(),
    status: zod_1.z
        .enum(["present", "absent", "half_day", "late", "on_leave"])
        .optional()
        .default("present"),
    hours: zod_1.z.number().min(0).max(24).optional(),
    notes: zod_1.z.string().trim().max(500).optional(),
});
const publicCreateLeaveSchema = zod_1.z
    .object({
    employeeId: zod_1.z.string().trim().min(1, "employeeId is required").max(36),
    leaveTypeId: zod_1.z.string().trim().min(1).max(36).optional(),
    startDate: zod_1.z.string().regex(ISO_DATE_RE, "startDate must be YYYY-MM-DD"),
    endDate: zod_1.z.string().regex(ISO_DATE_RE, "endDate must be YYYY-MM-DD"),
    reason: zod_1.z.string().trim().max(1000).optional(),
    halfDay: zod_1.z.boolean().optional().default(false),
    halfDaySession: zod_1.z.enum(["first_half", "second_half"]).optional(),
})
    .refine((d) => d.endDate >= d.startDate, {
    message: "endDate must be on or after startDate",
    path: ["endDate"],
});
function extractPublicIdempotencyKey(req) {
    const raw = String(req.headers["idempotency-key"] || req.headers["x-idempotency-key"] || "").trim();
    return raw.slice(0, 128);
}
exports.publicApiRouter.post("/employees", authenticateApiKey("employees:write"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const idempotencyKey = extractPublicIdempotencyKey(req);
        if (idempotencyKey) {
            const replayed = await public_api_service_1.PublicApiService.getIdempotentResponse(tenantId, "POST:/employees", idempotencyKey);
            if (replayed) {
                res.setHeader("X-Idempotency-Replayed", "true");
                return res.status(replayed.statusCode).json(replayed.body);
            }
        }
        const parsed = publicCreateEmployeeSchema.safeParse(req.body || {});
        if (!parsed.success) {
            return res.status(400).json({
                error: "Validation failed",
                code: "VALIDATION_ERROR",
                details: parsed.error.flatten().fieldErrors,
            });
        }
        const data = parsed.data;
        const normalizedEmail = data.email.toLowerCase();
        // Enforce tenant boundaries on referenced org master IDs
        if (data.branchId) {
            const br = await prisma_1.rawPrisma.branch.findFirst({ where: { id: data.branchId, tenantId }, select: { id: true } });
            if (!br)
                return res.status(404).json({ error: "Branch not found in tenant.", code: "BRANCH_NOT_FOUND" });
        }
        if (data.departmentId) {
            const dep = await prisma_1.rawPrisma.department.findFirst({ where: { id: data.departmentId, tenantId }, select: { id: true } });
            if (!dep)
                return res.status(404).json({ error: "Department not found in tenant.", code: "DEPARTMENT_NOT_FOUND" });
        }
        if (data.designationId) {
            const des = await prisma_1.rawPrisma.designation.findFirst({ where: { id: data.designationId, tenantId }, select: { id: true } });
            if (!des)
                return res.status(404).json({ error: "Designation not found in tenant.", code: "DESIGNATION_NOT_FOUND" });
        }
        const employeeCode = data.employeeCode || `EMP-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const duplicate = await prisma_1.rawPrisma.employee.findFirst({
            where: {
                tenantId,
                OR: [{ email: normalizedEmail }, { employeeCode }],
            },
            select: { id: true },
        });
        if (duplicate) {
            return res.status(409).json({
                error: "Employee with this email or employeeCode already exists in this workspace.",
                code: "DUPLICATE_EMPLOYEE",
            });
        }
        const created = await prisma_1.rawPrisma.employee.create({
            data: {
                tenantId,
                employeeCode,
                firstName: data.firstName,
                lastName: data.lastName,
                email: normalizedEmail,
                phone: data.phone || null,
                position: data.position || null,
                employmentType: data.employmentType,
                status: "active",
                joinedAt: data.joinedAt ? new Date(`${data.joinedAt}T00:00:00.000Z`) : new Date(),
                branchId: data.branchId || null,
                departmentId: data.departmentId || null,
                designationId: data.designationId || null,
            },
            select: {
                id: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
                email: true,
                position: true,
                employmentType: true,
                status: true,
                joinedAt: true,
                branchId: true,
                departmentId: true,
                designationId: true,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: `api_key:${req.apiKeyId || "unknown"}`,
            action: "public_api.employee.created",
            entityType: "Employee",
            entityId: created.id,
            newState: { employeeCode: created.employeeCode, email: created.email },
        }).catch(() => { });
        const responseBody = { data: created };
        if (idempotencyKey) {
            await public_api_service_1.PublicApiService.saveIdempotentResponse(tenantId, "POST:/employees", idempotencyKey, 201, responseBody);
        }
        return res.status(201).json(responseBody);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to create employee." });
    }
});
exports.publicApiRouter.post("/attendance", authenticateApiKey("attendance:write"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const idempotencyKey = extractPublicIdempotencyKey(req);
        if (idempotencyKey) {
            const replayed = await public_api_service_1.PublicApiService.getIdempotentResponse(tenantId, "POST:/attendance", idempotencyKey);
            if (replayed) {
                res.setHeader("X-Idempotency-Replayed", "true");
                return res.status(replayed.statusCode).json(replayed.body);
            }
        }
        const parsed = publicRecordAttendanceSchema.safeParse(req.body || {});
        if (!parsed.success) {
            return res.status(400).json({
                error: "Validation failed",
                code: "VALIDATION_ERROR",
                details: parsed.error.flatten().fieldErrors,
            });
        }
        const data = parsed.data;
        const employee = await prisma_1.rawPrisma.employee.findFirst({
            where: { id: data.employeeId, tenantId },
            select: { id: true },
        });
        if (!employee) {
            return res.status(404).json({
                error: "Employee not found in tenant.",
                code: "EMPLOYEE_NOT_FOUND",
            });
        }
        const dateUtc = new Date(`${data.date}T00:00:00.000Z`);
        const record = await prisma_1.rawPrisma.attendance.upsert({
            where: {
                tenantId_employeeId_date: {
                    tenantId,
                    employeeId: data.employeeId,
                    date: dateUtc,
                },
            },
            create: {
                tenantId,
                employeeId: data.employeeId,
                date: dateUtc,
                checkIn: data.checkIn ? new Date(data.checkIn) : null,
                checkOut: data.checkOut ? new Date(data.checkOut) : null,
                status: data.status,
                hours: data.hours !== undefined ? data.hours : null,
                notes: data.notes || null,
                source: "PUBLIC_API",
            },
            update: {
                ...(data.checkIn !== undefined ? { checkIn: new Date(data.checkIn) } : {}),
                ...(data.checkOut !== undefined ? { checkOut: new Date(data.checkOut) } : {}),
                status: data.status,
                ...(data.hours !== undefined ? { hours: data.hours } : {}),
                ...(data.notes !== undefined ? { notes: data.notes } : {}),
                source: "PUBLIC_API",
            },
            select: {
                id: true,
                employeeId: true,
                date: true,
                checkIn: true,
                checkOut: true,
                hours: true,
                status: true,
                source: true,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: `api_key:${req.apiKeyId || "unknown"}`,
            action: "public_api.attendance.recorded",
            entityType: "Attendance",
            entityId: record.id,
            newState: { employeeId: record.employeeId, date: data.date, status: record.status },
        }).catch(() => { });
        const responseBody = { data: record };
        if (idempotencyKey) {
            await public_api_service_1.PublicApiService.saveIdempotentResponse(tenantId, "POST:/attendance", idempotencyKey, 201, responseBody);
        }
        return res.status(201).json(responseBody);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to record attendance." });
    }
});
exports.publicApiRouter.post("/leave", authenticateApiKey("leave:write"), async (req, res) => {
    try {
        const tenantId = req.apiTenantId;
        const idempotencyKey = extractPublicIdempotencyKey(req);
        if (idempotencyKey) {
            const replayed = await public_api_service_1.PublicApiService.getIdempotentResponse(tenantId, "POST:/leave", idempotencyKey);
            if (replayed) {
                res.setHeader("X-Idempotency-Replayed", "true");
                return res.status(replayed.statusCode).json(replayed.body);
            }
        }
        const parsed = publicCreateLeaveSchema.safeParse(req.body || {});
        if (!parsed.success) {
            return res.status(400).json({
                error: "Validation failed",
                code: "VALIDATION_ERROR",
                details: parsed.error.flatten().fieldErrors,
            });
        }
        const data = parsed.data;
        const employee = await prisma_1.rawPrisma.employee.findFirst({
            where: { id: data.employeeId, tenantId },
            select: { id: true },
        });
        if (!employee) {
            return res.status(404).json({
                error: "Employee not found in tenant.",
                code: "EMPLOYEE_NOT_FOUND",
            });
        }
        if (data.leaveTypeId) {
            const lt = await prisma_1.rawPrisma.leaveType.findFirst({
                where: { id: data.leaveTypeId, tenantId },
                select: { id: true },
            });
            if (!lt) {
                return res.status(404).json({
                    error: "Leave type not found in tenant.",
                    code: "LEAVE_TYPE_NOT_FOUND",
                });
            }
        }
        const startUtc = new Date(`${data.startDate}T00:00:00.000Z`);
        const endUtc = new Date(`${data.endDate}T00:00:00.000Z`);
        const diffDays = Math.floor((endUtc.getTime() - startUtc.getTime()) / (24 * 60 * 60 * 1000)) + 1;
        const days = data.halfDay ? 0.5 : Math.max(1, diffDays);
        const created = await prisma_1.rawPrisma.leaveRequest.create({
            data: {
                tenantId,
                employeeId: data.employeeId,
                leaveTypeId: data.leaveTypeId || null,
                startDate: startUtc,
                endDate: endUtc,
                days,
                status: "pending",
                reason: data.reason || null,
                halfDay: data.halfDay,
                halfDaySession: data.halfDay ? data.halfDaySession || "first_half" : null,
            },
            select: {
                id: true,
                employeeId: true,
                leaveTypeId: true,
                startDate: true,
                endDate: true,
                days: true,
                status: true,
                halfDay: true,
                createdAt: true,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: `api_key:${req.apiKeyId || "unknown"}`,
            action: "public_api.leave.created",
            entityType: "LeaveRequest",
            entityId: created.id,
            newState: { employeeId: created.employeeId, startDate: data.startDate, endDate: data.endDate, days },
        }).catch(() => { });
        const responseBody = { data: created };
        if (idempotencyKey) {
            await public_api_service_1.PublicApiService.saveIdempotentResponse(tenantId, "POST:/leave", idempotencyKey, 201, responseBody);
        }
        return res.status(201).json(responseBody);
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to create leave request." });
    }
});
// --- Management Endpoints (Require User Authentication, Tenant Admin & Public API entitlement) ---
exports.publicApiRouter.use(auth_1.requireAuth, super_audit_1.requireTenantAdmin, (0, entitlements_1.requireEntitlement)("public-api"));
// 3. List tenant API keys
exports.publicApiRouter.get("/keys", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const keys = await public_api_service_1.PublicApiService.listApiKeys(tenantId);
        res.json({ keys });
    }
    catch (err) {
        res.status(500).json({ error: err.message || "Failed to list API keys" });
    }
});
// 4. Create a new API key (Shows rawKey ONCE)
exports.publicApiRouter.post("/keys", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { name, scopes, rateLimit, rateLimitPerMin } = req.body;
        const resolvedRateLimit = rateLimit ?? rateLimitPerMin;
        const result = await public_api_service_1.PublicApiService.createApiKey(tenantId, userId, {
            name,
            scopes,
            rateLimit: resolvedRateLimit ? Number(resolvedRateLimit) : undefined,
        });
        res.status(201).json(result);
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to create API key" });
    }
});
// 5. Revoke an API key
exports.publicApiRouter.post("/keys/:id/revoke", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const revoked = await public_api_service_1.PublicApiService.revokeApiKey(tenantId, id, userId);
        res.json({ key: revoked });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to revoke API key" });
    }
});
// 5b. Rotate an API key (Revokes old key, mints replacement with identical scopes/rateLimit, logs hash-chained audit event)
exports.publicApiRouter.post("/keys/:id/rotate", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const existingKeys = await public_api_service_1.PublicApiService.listApiKeys(tenantId);
        const existing = existingKeys.find((k) => k.id === id);
        if (!existing) {
            return res.status(404).json({ error: "API key not found" });
        }
        if (existing.status === "revoked") {
            return res.status(400).json({ error: "Cannot rotate an already revoked API key" });
        }
        const revoked = await public_api_service_1.PublicApiService.revokeApiKey(tenantId, id, userId);
        const replacement = await public_api_service_1.PublicApiService.createApiKey(tenantId, userId, {
            name: existing.name,
            scopes: existing.scopes,
            rateLimit: existing.rateLimit,
        });
        await zero_trust_sso_service_1.ZeroTrustSsoService.appendAuditEvent(tenantId, {
            action: "API_KEY_ROTATED",
            actorId: userId,
            actorEmail: req.user?.email || null,
            resourceType: "ApiKey",
            resourceId: replacement.key.id,
            ipAddress: req.ip || null,
            metadata: {
                previousKeyId: id,
                newKeyId: replacement.key.id,
                name: existing.name,
                scopes: existing.scopes,
                rateLimit: existing.rateLimit,
            },
        });
        return res.status(201).json({
            rawKey: replacement.rawKey,
            key: replacement.key,
            rotatedFromKeyId: id,
            revokedKey: revoked,
        });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to rotate API key");
    }
});
// 6. Delete an API key
exports.publicApiRouter.delete("/keys/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        const { id } = req.params;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        await public_api_service_1.PublicApiService.deleteApiKey(tenantId, id, userId);
        res.json({ success: true, message: "API key deleted successfully" });
    }
    catch (err) {
        res.status(400).json({ error: err.message || "Failed to delete API key" });
    }
});
// --- 7. Zero-Trust SSO Hub (9 WorkDo OAuth Providers + Custom OIDC) ---
exports.publicApiRouter.get("/sso/providers", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const providers = await zero_trust_sso_service_1.ZeroTrustSsoService.listSsoProviders(tenantId);
        return res.json({ providers, total: providers.length });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to list SSO providers");
    }
});
exports.publicApiRouter.put("/sso/providers/:providerKey", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { clientId, clientSecret, issuerUrl, authorizeUrl, tokenUrl, allowedDomains, autoProvisionRole, enabled, } = req.body || {};
        const provider = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSsoProviderConfig(tenantId, req.params.providerKey, {
            clientId,
            clientSecret,
            issuerUrl,
            authorizeUrl,
            tokenUrl,
            allowedDomains,
            autoProvisionRole,
            enabled,
        }, {
            actorId: userId,
            actorEmail: req.user?.email || null,
            ipAddress: req.ip || null,
        });
        return res.json({ provider });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to save SSO provider configuration");
    }
});
exports.publicApiRouter.post("/sso/providers/:providerKey/pkce-preview", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const { redirectUri, returnPath, scopes, stateTtlSeconds } = req.body || {};
        const pkce = await zero_trust_sso_service_1.ZeroTrustSsoService.createPkceAuthorizationRequest(tenantId, req.params.providerKey, {
            redirectUri,
            returnPath,
            scopes,
            stateTtlSeconds,
        });
        return res.json(pkce);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to generate PKCE authorization preview");
    }
});
// --- 8. Zero-Trust Security Policy Engine (2FA, Auth Methods, IPv4 CIDR Allowlist) ---
exports.publicApiRouter.get("/security-policy", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const policy = await zero_trust_sso_service_1.ZeroTrustSsoService.getSecurityPolicy(tenantId);
        return res.json({ policy });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to fetch security policy");
    }
});
exports.publicApiRouter.put("/security-policy", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: "Tenant and user context required" });
        }
        const { enforce2faForAdmins, enforce2faForAllUsers, allowedAuthMethods, sessionTimeoutMinutes, ipAllowlistCidr, requireTurnstileOnPublicForms, } = req.body || {};
        const policy = await zero_trust_sso_service_1.ZeroTrustSsoService.saveSecurityPolicy(tenantId, {
            enforce2faForAdmins,
            enforce2faForAllUsers,
            allowedAuthMethods,
            sessionTimeoutMinutes,
            ipAllowlistCidr,
            requireTurnstileOnPublicForms,
        }, {
            actorId: userId,
            actorEmail: req.user?.email || null,
            ipAddress: req.ip || null,
        });
        return res.json({ policy });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to update security policy");
    }
});
exports.publicApiRouter.post("/security-policy/evaluate", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const body = req.body || {};
        const evaluation = await zero_trust_sso_service_1.ZeroTrustSsoService.evaluateAccessPolicy(tenantId, {
            clientIp: typeof body.clientIp === "string" ? body.clientIp : req.ip || "",
            roles: Array.isArray(body.roles) ? body.roles : req.user?.roles || [],
            hasTotpEnabled: Boolean(body.hasTotpEnabled),
            authMethod: typeof body.authMethod === "string" ? body.authMethod : "password",
        });
        return res.json(evaluation);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to evaluate security policy");
    }
});
// --- 9. Tamper-Evident Hash-Chained Security Audit Stream ---
exports.publicApiRouter.get("/audit-stream", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const rawLimit = req.query?.limit ? Number(req.query.limit) : undefined;
        const [events, integrity] = await Promise.all([
            zero_trust_sso_service_1.ZeroTrustSsoService.listAuditEvents(tenantId, rawLimit),
            zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain(tenantId),
        ]);
        return res.json({ events, total: events.length, integrity });
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to read audit stream");
    }
});
exports.publicApiRouter.post("/audit-stream/verify", async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required" });
        }
        const verification = await zero_trust_sso_service_1.ZeroTrustSsoService.verifyAuditChain(tenantId);
        return res.json(verification);
    }
    catch (err) {
        return handleZeroTrustRouteError(res, err, "Failed to verify audit chain");
    }
});
