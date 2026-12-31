import { Router, Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { z } from "zod";
import { rawPrisma } from "../../prisma";
import {
  PUBLIC_API_SUPPORTED_SCOPES,
  PublicApiService,
} from "./public-api.service";
import { AuditService } from "../../services/audit.service";
import { requireAuth, AuthRequest } from "../../middleware/auth";
import { resolveTenantContext } from "../../middleware/tenant-context.middleware";
import { requireTenantAdmin } from "../../lib/super-audit";
import { requireEntitlement } from "../../middleware/entitlements";
import { sensitiveEndpointLimiter } from "../../middleware/security-hardening.middleware";
import {
  SsrfGuardError,
  ZeroTrustSsoError,
  ZeroTrustSsoService,
} from "../../services/zero-trust-sso.service";

export const publicApiRouter = Router();

function handleZeroTrustRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof SsrfGuardError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }
  if (err instanceof ZeroTrustSsoError) {
    const payload: Record<string, unknown> = { error: err.message, code: err.code };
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
publicApiRouter.get("/docs", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

publicApiRouter.get("/openapi.json", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

publicApiRouter.get("/specs/openapi.json", (_req: Request, res: Response) => {
  res.json(PublicApiService.getOpenApiSpec());
});

publicApiRouter.get("/scopes", (_req: Request, res: Response) => {
  return res.json({
    scopes: PUBLIC_API_SUPPORTED_SCOPES,
    rateLimitRuntime: PublicApiService.getRateLimiterRuntimeStatus(),
  });
});

// 2. Test / Verify Endpoint using API Key (rate-limited to defend against brute force / DoS)
publicApiRouter.post("/verify", sensitiveEndpointLimiter, async (req: Request, res: Response) => {
  try {
    const { rawKey, requiredScope } = req.body || {};
    if (!rawKey) {
      return res.status(400).json({ error: "rawKey is required" });
    }

    const result = await PublicApiService.verifyApiKey(rawKey, requiredScope);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to verify API key" });
  }
});

// =========================================================================
// FIX-050 (GAP-040a): Scope-enforced `mhr_live_*` Public REST API Endpoints
// =========================================================================
interface PublicApiKeyRequest extends Request {
  apiTenantId?: string;
  apiKeyId?: string;
  apiScopes?: string[];
}

export function authenticateApiKey(requiredScope: string) {
  return async (req: PublicApiKeyRequest, res: Response, next: NextFunction) => {
    try {
      const auth = String(req.headers.authorization || "").trim();
      const headerKey = String(req.headers["x-api-key"] || "").trim();
      const rawKey = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : headerKey;
      if (!rawKey || !rawKey.startsWith("mhr_live_")) {
        return res.status(401).json({ error: "Missing or invalid mhr_live_* API key.", code: "INVALID_KEY" });
      }
      const verified = await PublicApiService.verifyApiKey(rawKey, requiredScope);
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
        const status =
          verified.error === "RATE_LIMIT_EXCEEDED"
            ? 429
            : verified.error === "INSUFFICIENT_SCOPE" || verified.error === "API_KEYS_DISABLED"
            ? 403
            : 401;
        return res.status(status).json({ error: verified.error || "Unauthorized", code: verified.error || "INVALID_KEY" });
      }
      req.apiTenantId = verified.tenantId;
      req.apiKeyId = verified.keyId;
      req.apiScopes = verified.scopes || [];
      return next();
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "API key authentication failed." });
    }
  };
}

publicApiRouter.get("/employees", authenticateApiKey("employees:read"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const page = Math.max(1, Number(req.query.page) || 1);
    const skip = (page - 1) * take;
    const [total, employees] = await Promise.all([
      rawPrisma.employee.count({ where: { tenantId } }),
      rawPrisma.employee.findMany({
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
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch employees." });
  }
});

publicApiRouter.get("/attendance", authenticateApiKey("attendance:read"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const page = Math.max(1, Number(req.query.page) || 1);
    const rows = await rawPrisma.attendance.findMany({
      where: { tenantId },
      select: { id: true, employeeId: true, date: true, checkIn: true, checkOut: true, hours: true, status: true },
      orderBy: { date: "desc" },
      skip: (page - 1) * take,
      take,
    });
    return res.json({ data: rows, pagination: { page, limit: take } });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch attendance." });
  }
});

publicApiRouter.get("/leave", authenticateApiKey("leave:read"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const take = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const page = Math.max(1, Number(req.query.page) || 1);
    const rows = await rawPrisma.leaveRequest.findMany({
      where: { tenantId },
      select: { id: true, employeeId: true, startDate: true, endDate: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
    });
    return res.json({ data: rows, pagination: { page, limit: take } });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch leave requests." });
  }
});

publicApiRouter.get("/org", authenticateApiKey("org:read"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const [branches, departments, designations] = await Promise.all([
      rawPrisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true }, take: 200 }),
      rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true, branchId: true }, take: 200 }),
      rawPrisma.designation.findMany({ where: { tenantId }, select: { id: true, name: true, departmentId: true }, take: 200 }),
    ]);
    return res.json({ branches, departments, designations });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch organization structure." });
  }
});

publicApiRouter.get("/payroll/runs", authenticateApiKey("payroll:read"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const take = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const runs = await rawPrisma.payrollRun.findMany({
      where: { tenantId },
      select: { id: true, periodMonth: true, periodYear: true, status: true, totalNet: true, createdAt: true },
      orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
      take,
    });
    return res.json({ data: runs });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch payroll runs." });
  }
});

// =========================================================================
// FIX-050 (CB-2): Zod-Validated, Idempotent, Tenant-Isolated Write Endpoints
// =========================================================================

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const publicCreateEmployeeSchema = z.object({
  firstName: z.string().trim().min(1, "firstName is required").max(100),
  lastName: z.string().trim().min(1, "lastName is required").max(100),
  email: z.string().trim().email("Valid email is required").max(255),
  employeeCode: z.string().trim().min(1).max(50).optional(),
  phone: z.string().trim().max(50).optional(),
  position: z.string().trim().max(150).optional(),
  employmentType: z
    .enum(["full_time", "part_time", "contract", "intern", "fixed_term"])
    .optional()
    .default("full_time"),
  joinedAt: z.string().regex(ISO_DATE_RE, "joinedAt must be YYYY-MM-DD").optional(),
  branchId: z.string().trim().min(1).max(36).optional(),
  departmentId: z.string().trim().min(1).max(36).optional(),
  designationId: z.string().trim().min(1).max(36).optional(),
});

const publicRecordAttendanceSchema = z.object({
  employeeId: z.string().trim().min(1, "employeeId is required").max(36),
  date: z.string().regex(ISO_DATE_RE, "date must be YYYY-MM-DD"),
  checkIn: z.string().datetime({ offset: true }).optional(),
  checkOut: z.string().datetime({ offset: true }).optional(),
  status: z
    .enum(["present", "absent", "half_day", "late", "on_leave"])
    .optional()
    .default("present"),
  hours: z.number().min(0).max(24).optional(),
  notes: z.string().trim().max(500).optional(),
});

const publicCreateLeaveSchema = z
  .object({
    employeeId: z.string().trim().min(1, "employeeId is required").max(36),
    leaveTypeId: z.string().trim().min(1).max(36).optional(),
    startDate: z.string().regex(ISO_DATE_RE, "startDate must be YYYY-MM-DD"),
    endDate: z.string().regex(ISO_DATE_RE, "endDate must be YYYY-MM-DD"),
    reason: z.string().trim().max(1000).optional(),
    halfDay: z.boolean().optional().default(false),
    halfDaySession: z.enum(["first_half", "second_half"]).optional(),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "endDate must be on or after startDate",
    path: ["endDate"],
  });

function extractPublicIdempotencyKey(req: Request): string {
  const raw = String(req.headers["idempotency-key"] || req.headers["x-idempotency-key"] || "").trim();
  return raw.slice(0, 128);
}

publicApiRouter.post("/employees", authenticateApiKey("employees:write"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const idempotencyKey = extractPublicIdempotencyKey(req);
    if (idempotencyKey) {
      const replayed = await PublicApiService.getIdempotentResponse(tenantId, "POST:/employees", idempotencyKey);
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
      const br = await rawPrisma.branch.findFirst({ where: { id: data.branchId, tenantId }, select: { id: true } });
      if (!br) return res.status(404).json({ error: "Branch not found in tenant.", code: "BRANCH_NOT_FOUND" });
    }
    if (data.departmentId) {
      const dep = await rawPrisma.department.findFirst({ where: { id: data.departmentId, tenantId }, select: { id: true } });
      if (!dep) return res.status(404).json({ error: "Department not found in tenant.", code: "DEPARTMENT_NOT_FOUND" });
    }
    if (data.designationId) {
      const des = await rawPrisma.designation.findFirst({ where: { id: data.designationId, tenantId }, select: { id: true } });
      if (!des) return res.status(404).json({ error: "Designation not found in tenant.", code: "DESIGNATION_NOT_FOUND" });
    }

    const employeeCode =
      data.employeeCode || `EMP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const duplicate = await rawPrisma.employee.findFirst({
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

    const created = await rawPrisma.employee.create({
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

    await AuditService.logMutation({
      tenantId,
      actorId: `api_key:${req.apiKeyId || "unknown"}`,
      action: "public_api.employee.created",
      entityType: "Employee",
      entityId: created.id,
      newState: { employeeCode: created.employeeCode, email: created.email },
    }).catch(() => {});

    const responseBody = { data: created };
    if (idempotencyKey) {
      await PublicApiService.saveIdempotentResponse(tenantId, "POST:/employees", idempotencyKey, 201, responseBody);
    }
    return res.status(201).json(responseBody);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create employee." });
  }
});

publicApiRouter.post("/attendance", authenticateApiKey("attendance:write"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const idempotencyKey = extractPublicIdempotencyKey(req);
    if (idempotencyKey) {
      const replayed = await PublicApiService.getIdempotentResponse(tenantId, "POST:/attendance", idempotencyKey);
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

    const employee = await rawPrisma.employee.findFirst({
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
    const record = await rawPrisma.attendance.upsert({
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

    await AuditService.logMutation({
      tenantId,
      actorId: `api_key:${req.apiKeyId || "unknown"}`,
      action: "public_api.attendance.recorded",
      entityType: "Attendance",
      entityId: record.id,
      newState: { employeeId: record.employeeId, date: data.date, status: record.status },
    }).catch(() => {});

    const responseBody = { data: record };
    if (idempotencyKey) {
      await PublicApiService.saveIdempotentResponse(tenantId, "POST:/attendance", idempotencyKey, 201, responseBody);
    }
    return res.status(201).json(responseBody);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to record attendance." });
  }
});

publicApiRouter.post("/leave", authenticateApiKey("leave:write"), async (req: PublicApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const idempotencyKey = extractPublicIdempotencyKey(req);
    if (idempotencyKey) {
      const replayed = await PublicApiService.getIdempotentResponse(tenantId, "POST:/leave", idempotencyKey);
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

    const employee = await rawPrisma.employee.findFirst({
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
      const lt = await rawPrisma.leaveType.findFirst({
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

    const created = await rawPrisma.leaveRequest.create({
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

    await AuditService.logMutation({
      tenantId,
      actorId: `api_key:${req.apiKeyId || "unknown"}`,
      action: "public_api.leave.created",
      entityType: "LeaveRequest",
      entityId: created.id,
      newState: { employeeId: created.employeeId, startDate: data.startDate, endDate: data.endDate, days },
    }).catch(() => {});

    const responseBody = { data: created };
    if (idempotencyKey) {
      await PublicApiService.saveIdempotentResponse(tenantId, "POST:/leave", idempotencyKey, 201, responseBody);
    }
    return res.status(201).json(responseBody);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create leave request." });
  }
});

// --- Management Endpoints (Require User Authentication, Tenant Context, Tenant Admin & Public API entitlement) ---
publicApiRouter.use(
  requireAuth as any,
  resolveTenantContext as any,
  requireTenantAdmin as any,
  requireEntitlement("public-api") as any
);

// 3. List tenant API keys
publicApiRouter.get("/keys", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const keys = await PublicApiService.listApiKeys(tenantId);
    res.json({ keys });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to list API keys" });
  }
});

// 4. Create a new API key (Shows rawKey ONCE)
publicApiRouter.post("/keys", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const { name, scopes, rateLimit, rateLimitPerMin } = req.body;
    const resolvedRateLimit = rateLimit ?? rateLimitPerMin;
    const result = await PublicApiService.createApiKey(tenantId, userId, {
      name,
      scopes,
      rateLimit: resolvedRateLimit ? Number(resolvedRateLimit) : undefined,
    });

    res.status(201).json(result);
  } catch (err: any) {
    const statusCode = err?.statusCode || err?.status || 400;
    res.status(statusCode).json({
      error: err.message || "Failed to create API key",
      ...(err?.code ? { code: err.code } : {}),
    });
  }
});

// 5. Revoke an API key
publicApiRouter.post("/keys/:id/revoke", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const revoked = await PublicApiService.revokeApiKey(tenantId, id, userId);
    res.json({ key: revoked });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to revoke API key" });
  }
});

// 5b. Rotate an API key (Revokes old key, mints replacement with identical scopes/rateLimit, logs hash-chained audit event)
publicApiRouter.post("/keys/:id/rotate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const existingKeys = await PublicApiService.listApiKeys(tenantId);
    const existing = existingKeys.find((k) => k.id === id);
    if (!existing) {
      return res.status(404).json({ error: "API key not found" });
    }
    if (existing.status === "revoked") {
      return res.status(400).json({ error: "Cannot rotate an already revoked API key" });
    }

    const revoked = await PublicApiService.revokeApiKey(tenantId, id, userId);
    const replacement = await PublicApiService.createApiKey(tenantId, userId, {
      name: existing.name,
      scopes: existing.scopes,
      rateLimit: existing.rateLimit,
    });

    await ZeroTrustSsoService.appendAuditEvent(tenantId, {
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
  } catch (err: any) {
    if (err?.code === "API_KEYS_DISABLED" || err?.statusCode === 403) {
      return res.status(403).json({
        error: err.message || "API keys are disabled by workspace security guardrails.",
        code: err.code || "API_KEYS_DISABLED",
      });
    }
    return handleZeroTrustRouteError(res, err, "Failed to rotate API key");
  }
});

// 6. Delete an API key
publicApiRouter.delete("/keys/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    await PublicApiService.deleteApiKey(tenantId, id, userId);
    res.json({ success: true, message: "API key deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to delete API key" });
  }
});

// --- 7. Zero-Trust SSO Hub (9 WorkDo OAuth Providers + Custom OIDC) ---

publicApiRouter.get("/sso/providers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const providers = await ZeroTrustSsoService.listSsoProviders(tenantId);
    return res.json({ providers, total: providers.length });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to list SSO providers");
  }
});

publicApiRouter.put("/sso/providers/:providerKey", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const {
      clientId,
      clientSecret,
      issuerUrl,
      authorizeUrl,
      tokenUrl,
      allowedDomains,
      autoProvisionRole,
      enabled,
    } = req.body || {};

    const provider = await ZeroTrustSsoService.saveSsoProviderConfig(
      tenantId,
      req.params.providerKey,
      {
        clientId,
        clientSecret,
        issuerUrl,
        authorizeUrl,
        tokenUrl,
        allowedDomains,
        autoProvisionRole,
        enabled,
      },
      {
        actorId: userId,
        actorEmail: req.user?.email || null,
        ipAddress: req.ip || null,
      }
    );

    return res.json({ provider });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to save SSO provider configuration");
  }
});

publicApiRouter.post(
  "/sso/providers/:providerKey/pkce-preview",
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenantId || req.user?.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: "Tenant context required" });
      }

      const { redirectUri, returnPath, scopes, stateTtlSeconds } = req.body || {};
      const pkce = await ZeroTrustSsoService.createPkceAuthorizationRequest(
        tenantId,
        req.params.providerKey,
        {
          redirectUri,
          returnPath,
          scopes,
          stateTtlSeconds,
        }
      );

      return res.json(pkce);
    } catch (err: unknown) {
      return handleZeroTrustRouteError(res, err, "Failed to generate PKCE authorization preview");
    }
  }
);

// --- 8. Zero-Trust Security Policy Engine (2FA, Auth Methods, IPv4 CIDR Allowlist) ---

publicApiRouter.get("/security-policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const policy = await ZeroTrustSsoService.getSecurityPolicy(tenantId);
    return res.json({ policy });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to fetch security policy");
  }
});

publicApiRouter.put("/security-policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(400).json({ error: "Tenant and user context required" });
    }

    const {
      enforce2faForAdmins,
      enforce2faForAllUsers,
      allowedAuthMethods,
      sessionTimeoutMinutes,
      ipAllowlistCidr,
      requireTurnstileOnPublicForms,
    } = req.body || {};

    const policy = await ZeroTrustSsoService.saveSecurityPolicy(
      tenantId,
      {
        enforce2faForAdmins,
        enforce2faForAllUsers,
        allowedAuthMethods,
        sessionTimeoutMinutes,
        ipAllowlistCidr,
        requireTurnstileOnPublicForms,
      },
      {
        actorId: userId,
        actorEmail: req.user?.email || null,
        ipAddress: req.ip || null,
      }
    );

    return res.json({ policy });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to update security policy");
  }
});

publicApiRouter.post("/security-policy/evaluate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const body = req.body || {};
    const evaluation = await ZeroTrustSsoService.evaluateAccessPolicy(tenantId, {
      clientIp: typeof body.clientIp === "string" ? body.clientIp : req.ip || "",
      roles: Array.isArray(body.roles) ? body.roles : req.user?.roles || [],
      hasTotpEnabled: Boolean(body.hasTotpEnabled),
      authMethod: typeof body.authMethod === "string" ? body.authMethod : "password",
    });

    return res.json(evaluation);
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to evaluate security policy");
  }
});

// --- 9. Tamper-Evident Hash-Chained Security Audit Stream ---

publicApiRouter.get("/audit-stream", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const rawLimit = req.query?.limit ? Number(req.query.limit) : undefined;
    const [events, integrity] = await Promise.all([
      ZeroTrustSsoService.listAuditEvents(tenantId, rawLimit),
      ZeroTrustSsoService.verifyAuditChain(tenantId),
    ]);

    return res.json({ events, total: events.length, integrity });
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to read audit stream");
  }
});

publicApiRouter.post("/audit-stream/verify", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }

    const verification = await ZeroTrustSsoService.verifyAuditChain(tenantId);
    return res.json(verification);
  } catch (err: unknown) {
    return handleZeroTrustRouteError(res, err, "Failed to verify audit chain");
  }
});
