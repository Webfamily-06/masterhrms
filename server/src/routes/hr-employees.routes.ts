import { Router, Response, NextFunction } from "express";
import { requireAuth, requirePermission, requireRole, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { revokeAllSessions } from "../services/device-session.service";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { rawPrisma } from "../prisma";
import { requireWithinLimit } from "../middleware/limits";
import { getTenantDb } from "../context/tenant-context";
import { EmployeeService } from "../services/employee.service";
import { AuditService } from "../services/audit.service";
import { lockWorkspaceCapacity } from "../services/workspace-policy.service";
import { SETTINGS_REGISTRY } from "../services/settings/settings-registry";
import { resolveUserSecurityContext } from "../lib/data-scope";
import { validateBody } from "../middleware/validate.middleware";
import { createEmployeeSchema, updateEmployeeSchema } from "../schemas/employee.schema";

export const hrEmployeesRouter = Router();
hrEmployeesRouter.use(requireAuth, resolveTenantContext);

function sanitizeEmployeeRouteError(err: any, fallback: string): { status: number; message: string; code?: string } {
  const rawMessage = String(err?.message || "");
  const isConflict =
    err?.code === "P2002" ||
    rawMessage.includes("already exists") ||
    rawMessage.includes("Unique constraint");
  if (isConflict) {
    const safeConflict = /prisma|invocation|[A-Za-z]:\\|\/Users\/|\/src\//i.test(rawMessage)
      ? "An employee with this email or employee code already exists in this workspace."
      : rawMessage;
    return { status: 409, message: safeConflict, code: "CONFLICT" };
  }
  const isInternalPrismaOrPath =
    /^P\d{4}$/.test(String(err?.code || "")) ||
    /prisma|invocation|transaction already closed|expired transaction|[A-Za-z]:\\|\/Users\/|\/home\/|\/src\/|node_modules/i.test(rawMessage);
  if (isInternalPrismaOrPath) {
    return {
      status: err?.code === "P2028" ? 503 : 500,
      message: fallback,
      code: err?.code === "P2028" ? "TRANSACTION_TIMEOUT" : "INTERNAL_ERROR",
    };
  }
  const statusFromErr = err?.statusCode || err?.status;
  return {
    status: statusFromErr && statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 400,
    message: rawMessage || fallback,
    ...(err?.code ? { code: err.code } : {}),
  };
}

// =========================================================================
// 1. LIST EMPLOYEES (GET /api/v1/hr/employees)
// Enforces Data Scope (SELF, TEAM, DEPT, BRANCH, ALL) & Field-Level Security
// =========================================================================
hrEmployeesRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const db = getTenantDb();
    const userContext = await resolveUserSecurityContext(
      req.user?.userId!,
      tenantId,
      req.user?.roles || [],
      db
    );

    const safeQuery = { ...(req.query as any) };
    delete safeQuery.dataScope;

    const result = await EmployeeService.listEmployees(
      tenantId,
      userContext,
      req.user?.permissions || [],
      safeQuery,
      ((req.user as any)?.permissionScopes as Record<string, string>) || {}
    );

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 2. ATOMIC EMPLOYEE CREATION (POST /api/v1/hr/employees)
// 8-Step Wizard Target: Atomic Employee + User + Outbox + Audit
// Guarded by hrm.employees.create and subscription seat limit quota
// =========================================================================
hrEmployeesRouter.post("/", requireAuth, requirePermission("hrm.employees.create"), requireWithinLimit("seats"), validateBody(createEmployeeSchema), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId || !actorId) {
      return res.status(403).json({ error: "Authenticated tenant and actor required" });
    }

    const employee = await EmployeeService.createEmployeeAtomic(
      tenantId,
      actorId,
      req.body,
      {
        actorAuth: {
          roles: req.user?.roles || [],
          permissions: req.user?.permissions || [],
          workspaceRole: (req.user as any)?.workspaceRole || null,
        },
      }
    );

    return res.status(201).json({
      success: true,
      message: "Employee created and access provisioned successfully.",
      data: employee,
    });
  } catch (err: any) {
    console.error("[POST /api/hr/employees] Error:", err);
    const sanitized = sanitizeEmployeeRouteError(err, "Unable to save employee record. Please retry.");
    return res.status(sanitized.status).json({
      error: sanitized.message,
      ...(sanitized.code ? { code: sanitized.code } : {}),
    });
  }
});

// =========================================================================
// 3. EMPLOYEE IMPORT: DRY RUN (POST /api/v1/hr/employees/import/dry-run)
// =========================================================================
hrEmployeesRouter.post(
  "/import/dry-run",
  requireAuth,
  requirePermission("hrm.employees.create"),
  requireWithinLimit("seats"),
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const records = req.body?.records;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: "Array of records required for import dry run" });
    }

    const report = await EmployeeService.validateImportDryRun(tenantId, records);
    return res.json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 4. EMPLOYEE IMPORT: COMMIT (POST /api/v1/hr/employees/import/commit)
// =========================================================================
hrEmployeesRouter.post(
  "/import/commit",
  requireAuth,
  requirePermission("hrm.employees.create"),
  requireWithinLimit("seats"),
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId || !actorId) return res.status(403).json({ error: "Tenant context required" });

    const validatedRows = req.body?.validatedRows;
    if (!Array.isArray(validatedRows) || validatedRows.length === 0) {
      return res.status(400).json({ error: "No validated rows provided for commit" });
    }

    const result = await EmployeeService.commitImport(tenantId, actorId, validatedRows, {
      roles: req.user?.roles || [],
      permissions: req.user?.permissions || [],
      workspaceRole: (req.user as any)?.workspaceRole || null,
    });
    const statusCode = result.failedCount > 0 && result.importedCount > 0 ? 207 : result.importedCount > 0 ? 201 : 400;
    return res.status(statusCode).json(result);
  } catch (err: any) {
    console.error("[POST /api/hr/employees/import/commit] Error:", err);
    const sanitized = sanitizeEmployeeRouteError(err, "Unable to complete employee import. Please retry.");
    return res.status(sanitized.status).json({
      error: sanitized.message,
      ...(sanitized.code ? { code: sanitized.code } : {}),
    });
  }
});

import { EmployeeSystemIdService } from "../services/employee-system-id.service";
import { SettingsService } from "../services/settings/settings.service";

// =========================================================================
// 4b. EMPLOYEE SYSTEM ID PREVIEW & CONFIGURATION
// =========================================================================
hrEmployeesRouter.get("/system-id/preview", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const preview = await EmployeeSystemIdService.previewNextId(tenantId, branchId);
    return res.json({ ...preview, preview: preview.previewId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrEmployeesRouter.get("/system-id/config", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const config = await EmployeeSystemIdService.getConfig(tenantId);
    const preview = await EmployeeSystemIdService.previewNextId(tenantId);
    return res.json({ config, preview: preview.previewId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrEmployeesRouter.put("/system-id/config", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const userRoles = (req.user?.roles || []).map((r: string) => String(r || "").toLowerCase().trim());
    const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().trim();
    const allowedRoles = new Set([
      "super_admin",
      "admin",
      "tenant_admin",
      "workspace_admin",
      "company_admin",
      "owner",
      "hr_admin",
      "hr_manager",
      "workspace admin",
      "tenant admin",
      "company admin",
      "hr manager",
      "hr admin",
    ]);
    const isAuthorized =
      userRoles.some((r: string) => allowedRoles.has(r)) || allowedRoles.has(wsRole);

    if (!isAuthorized) {
      return res.status(403).json({ error: "Forbidden: Only HR and Tenant Administrators can update System ID settings." });
    }

    const {
      autoGenerate,
      companyPrefix,
      locationPrefix,
      sequenceStart,
      sequenceDigits,
      separator,
    } = req.body || {};

    const actorId = req.user?.userId || "system";

    // P4-HR09-001: Pre-validate ALL provided System ID fields before writing ANY key (prevents partial saves)
    const pendingWrites: Array<{ key: string; value: any }> = [];
    if (autoGenerate !== undefined) {
      pendingWrites.push({ key: "hr.employee_id.auto_generate", value: Boolean(autoGenerate) });
    }
    if (companyPrefix !== undefined) {
      const normalizedCompanyPrefix = String(companyPrefix ?? "").trim().toUpperCase() || "AUTO";
      pendingWrites.push({ key: "hr.employee_id.company_prefix", value: normalizedCompanyPrefix });
    }
    if (locationPrefix !== undefined) {
      const rawLoc = String(locationPrefix ?? "").trim().toUpperCase();
      const normalizedLocationPrefix = rawLoc === "" ? "NONE" : rawLoc;
      pendingWrites.push({ key: "hr.employee_id.location_prefix", value: normalizedLocationPrefix });
    }
    if (sequenceStart !== undefined) {
      pendingWrites.push({ key: "hr.employee_id.sequence_start", value: Number(sequenceStart) });
    }
    if (sequenceDigits !== undefined) {
      pendingWrites.push({ key: "hr.employee_id.sequence_digits", value: Number(sequenceDigits) });
    }
    if (separator !== undefined) {
      pendingWrites.push({ key: "hr.employee_id.separator", value: String(separator ?? "").trim() });
    }

    const validationErrors: Array<{ key: string; error: string }> = [];
    for (const item of pendingWrites) {
      const meta = SETTINGS_REGISTRY[item.key];
      if (meta?.validation) {
        const check = meta.validation(item.value);
        if (!check.valid) {
          validationErrors.push({ key: item.key, error: check.error || `Invalid value for ${item.key}` });
        }
      }
    }
    if (validationErrors.length > 0) {
      return res.status(400).json({
        error: validationErrors.map((e) => e.error).join("; "),
        code: "SYSTEM_ID_VALIDATION_FAILED",
        validationErrors,
      });
    }

    for (const item of pendingWrites) {
      await SettingsService.set("TENANT", tenantId, item.key, item.value, actorId);
    }

    const updatedConfig = await EmployeeSystemIdService.getConfig(tenantId);
    const updatedPreview = await EmployeeSystemIdService.previewNextId(tenantId);

    return res.json({
      success: true,
      message: "Employee System ID settings updated successfully. Existing employee IDs remain unchanged.",
      config: updatedConfig,
      preview: updatedPreview.previewId,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// 5. EMPLOYEE 360 (GET /api/v1/hr/employees/:id)
// Consolidated authorized 360 profile with FLS & allowedActions
// =========================================================================
hrEmployeesRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  // Allow legacy /departments sub-routes on employeesRouter to pass through unshadowed
  if (req.params.id === "departments") return next();
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const db = getTenantDb();
    const userContext = await resolveUserSecurityContext(
      req.user?.userId!,
      tenantId,
      req.user?.roles || [],
      db
    );
    (userContext as any).permissionScopes = ((req.user as any)?.permissionScopes as Record<string, string>) || {};

    const employee360 = await EmployeeService.getEmployee360(
      tenantId,
      req.params.id,
      userContext,
      req.user?.permissions || []
    );

    return res.json({
      success: true,
      data: employee360,
    });
  } catch (err: any) {
    const status = err?.statusCode === 403 ? 403 : 404;
    return res.status(status).json({ error: err.message });
  }
});

// =========================================================================
// 6. UPDATE EMPLOYEE (PUT /api/v1/hr/employees/:id)
// Comprehensive update with step-by-step persistence, role authorization,
// and financial field permission enforcement.
// =========================================================================
hrEmployeesRouter.put("/:id", requireAuth, requirePermission("hrm.employees.edit"), validateBody(updateEmployeeSchema), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId || !actorId) {
      return res.status(403).json({ error: "Tenant context and authenticated actor required" });
    }

    const db = getTenantDb();
    const userContext = await resolveUserSecurityContext(
      actorId,
      tenantId,
      req.user?.roles || [],
      db
    );

    const updated = await EmployeeService.updateEmployee(
      tenantId,
      actorId,
      req.params.id,
      req.body,
      userContext,
      req.user?.permissions || []
    );

    return res.json({
      success: true,
      message: "Employee details updated successfully.",
      data: updated,
    });
  } catch (err: any) {
    const isConflict =
      err.code === "P2002" ||
      err.message?.includes("already exists") ||
      err.message?.includes("Unique constraint");
    const status =
      err.statusCode ||
      (isConflict ? 409 : err.message?.includes("not found") ? 404 : err.message?.includes("Forbidden") ? 403 : 400);
    return res.status(status).json({ error: err.message, code: isConflict ? "CONFLICT" : undefined });
  }
});

// =========================================================================
// 7. CHANGE EMPLOYEE PASSWORD (POST /api/v1/hr/employees/:id/password)
// Secure password update with bcrypt (10 rounds), tenant isolation, and audit logging.
// =========================================================================
async function handlePasswordChange(req: AuthRequest, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId || !actorId) {
      return res.status(403).json({ error: "Tenant context and authenticated actor required" });
    }

    const { newPassword, confirmPassword, currentPassword } = req.body || {};
    if (!newPassword || typeof newPassword !== "string") {
      return res.status(400).json({ error: "New password is required." });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ error: "Passwords do not match." });
    }

    const db = getTenantDb();
    const userContext = await resolveUserSecurityContext(
      actorId,
      tenantId,
      req.user?.roles || [],
      db
    );

    const result = await EmployeeService.changeEmployeePassword(
      tenantId,
      actorId,
      req.params.id,
      newPassword,
      userContext,
      currentPassword
    );

    return res.json(result);
  } catch (err: any) {
    const isConflict =
      err.code === "P2002" ||
      err.message?.includes("already exists") ||
      err.message?.includes("Unique constraint");
    const status =
      err.statusCode ||
      (isConflict ? 409 : err.message?.includes("not found") ? 404 : err.message?.includes("Forbidden") ? 403 : 400);
    return res.status(status).json({ error: err.message, code: isConflict ? "CONFLICT" : undefined });
  }
}

hrEmployeesRouter.post("/:id/password", requireAuth, handlePasswordChange);
hrEmployeesRouter.post("/:id/set-password", requireAuth, handlePasswordChange);

// =========================================================================
// 8. TOGGLE EMPLOYEE ACCOUNT STATUS (POST /api/v1/hr/employees/:id/toggle-account-status)
// Enables or disables employee login account access while preserving employment,
// attendance, leave, and payroll records.
// =========================================================================
async function handleToggleAccountStatus(req: AuthRequest, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId || !actorId) {
      return res.status(403).json({ error: "Tenant context and authenticated actor required" });
    }

    const db = getTenantDb();
    const userContext = await resolveUserSecurityContext(
      actorId,
      tenantId,
      req.user?.roles || [],
      db
    );

    const result = await EmployeeService.toggleEmployeeAccountStatus(
      tenantId,
      actorId,
      req.params.id,
      userContext
    );

    return res.json(result);
  } catch (err: any) {
    const isConflict =
      err.code === "P2002" ||
      err.message?.includes("already exists") ||
      err.message?.includes("Unique constraint");
    const status =
      err.statusCode ||
      (isConflict ? 409 : err.message?.includes("not found") ? 404 : err.message?.includes("Forbidden") ? 403 : 400);
    return res.status(status).json({ error: err.message, code: isConflict ? "CONFLICT" : undefined });
  }
}

hrEmployeesRouter.post("/:id/toggle-account-status", requireAuth, handleToggleAccountStatus);
hrEmployeesRouter.post("/:id/toggle-status", requireAuth, handleToggleAccountStatus);



// =========================================================================
// 9. BULK ACTIONS (STATUS & DELETION)
// =========================================================================
const requireHrEmployeeAdmin = requireRole(
  "admin",
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "owner",
  "hr_admin",
  "hr_manager"
);

// FIX-021: Align strictly with Prisma enum EmployeeStatus (active, on_leave, terminated, inactive)
// Optional DB enum expansion (probation, resigned, suspended) staged separately for production review.
const ALLOWED_BULK_EMPLOYEE_STATUSES = new Set([
  "active",
  "inactive",
  "on_leave",
  "terminated",
]);

hrEmployeesRouter.post("/bulk-status", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { ids, status } = req.body;
    if (!Array.isArray(ids) || ids.length === 0 || !status) {
      return res.status(400).json({ error: "ids array and status are required" });
    }
    const normalizedStatus = String(status).trim().toLowerCase();
    if (!ALLOWED_BULK_EMPLOYEE_STATUSES.has(normalizedStatus)) {
      return res.status(400).json({
        error: `Invalid employee status '${status}'. Allowed: ${Array.from(ALLOWED_BULK_EMPLOYEE_STATUSES).join(", ")}`,
        code: "INVALID_STATUS",
      });
    }

    const uniqueIds = Array.from(new Set(ids.map(String).filter(Boolean)));
    const db = getTenantDb();
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /bulk-status (employee) requires complete scoped set for transactional/business integrity
    const matched = await db.employee.findMany({
      where: { tenantId, id: { in: uniqueIds } },
      select: { id: true, userId: true, status: true },
    });
    const matchedSet = new Set(matched.map((e: any) => e.id));
    const notFoundIds = uniqueIds.filter((id) => !matchedSet.has(id));

    if (matched.length === 0) {
      return res.status(404).json({ success: false, error: "No matching employees found in this workspace.", notFoundIds });
    }

    // P4-HR01-009: Prevent admin self-deactivation / self-termination
    if (["inactive", "terminated"].includes(normalizedStatus) && actorId) {
      const includesSelf = matched.some((m: any) => m.userId && m.userId === actorId);
      if (includesSelf) {
        return res.status(400).json({
          error: "You cannot deactivate or terminate your own employee account.",
          code: "SELF_DEACTIVATION_FORBIDDEN",
        });
      }
    }

    // P4-HR01-009: Enforce workspace seat capacity atomically when reactivating inactive/terminated staff
    const reactivatingCount =
      normalizedStatus === "active" || normalizedStatus === "on_leave"
        ? matched.filter((m: any) => !["active", "on_leave"].includes(String(m.status || "").toLowerCase())).length
        : 0;

    const result = await db.$transaction(async (tx: any) => {
      if (reactivatingCount > 0) {
        await lockWorkspaceCapacity(tx, tenantId, "employees", reactivatingCount);
      }

      const upd = await tx.employee.updateMany({
        where: { tenantId, id: { in: Array.from(matchedSet) } },
        data: { status: normalizedStatus as any },
      });

      const now = new Date();
      for (const emp of matched as any[]) {
        if (typeof tx.employeeEvent?.create === "function") {
          await tx.employeeEvent
            .create({
              data: {
                tenantId,
                employeeId: emp.id,
                eventType:
                  normalizedStatus === "terminated"
                    ? "TERMINATED"
                    : normalizedStatus === "inactive"
                    ? "DEACTIVATED"
                    : normalizedStatus === "active"
                    ? "REACTIVATED"
                    : "STATUS_CHANGED",
                effectiveDate: now,
                previousState: { status: emp.status },
                newState: { status: normalizedStatus },
                changedFields: ["status"],
                actorId: actorId || "hr_admin",
                source: "bulk_status",
                reason: `Bulk status update to ${normalizedStatus}`,
              },
            })
            .catch(() => {});
        }
      }

      await AuditService.logMutation(
        {
          tenantId,
          actorId: actorId || "hr_admin",
          action: "EMPLOYEE_BULK_STATUS_UPDATE",
          entityType: "Employee",
          entityId: Array.from(matchedSet)[0] || "bulk",
          newState: {
            status: normalizedStatus,
            employeeIds: Array.from(matchedSet),
            updatedCount: upd.count,
          },
        },
        tx
      ).catch(() => {});

      return upd;
    });

    // Revoke active sessions immediately if bulk-status deactivates/terminates employees (SREM-001 parity)
    let revokedSessions = 0;
    if (["inactive", "terminated", "resigned", "suspended"].includes(normalizedStatus)) {
      const userIds = matched.map((m: any) => m.userId).filter(Boolean);
      for (const uid of userIds) {
        revokedSessions += await revokeAllSessions(uid);
        invalidateAuthCache(uid, tenantId);
      }
    }

    const isPartial = notFoundIds.length > 0;
    return res.status(isPartial ? 207 : 200).json({
      success: !isPartial,
      partial: isPartial,
      requestedCount: uniqueIds.length,
      updatedCount: result.count,
      notFoundCount: notFoundIds.length,
      notFoundIds: notFoundIds.length > 0 ? notFoundIds : undefined,
      revokedSessions,
      message: `Successfully updated status for ${result.count} of ${uniqueIds.length} employee(s).`,
    });
  } catch (err: any) {
    const status = err?.status || err?.statusCode;
    if (status && status >= 400 && status < 500) {
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
    return res.status(500).json({ error: "Failed to update employee status" });
  }
});

hrEmployeesRouter.post("/bulk-delete", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "ids array is required" });
    }
    const uniqueIds = Array.from(new Set(ids.map(String).filter(Boolean)));
    const db = getTenantDb();
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /bulk-delete (employee) requires complete scoped set for transactional/business integrity
    const matched = await db.employee.findMany({
      where: { tenantId, id: { in: uniqueIds } },
      select: { id: true, userId: true, status: true },
    });
    const matchedSet = new Set(matched.map((e: any) => e.id));
    const notFoundIds = uniqueIds.filter((id) => !matchedSet.has(id));

    if (matched.length === 0) {
      return res.status(404).json({ success: false, error: "No matching employees found in this workspace.", notFoundIds });
    }

    // P4-HR01-009: Prevent admin self-deactivation via bulk-delete
    if (actorId && matched.some((m: any) => m.userId && m.userId === actorId)) {
      return res.status(400).json({
        error: "You cannot deactivate your own employee account.",
        code: "SELF_DEACTIVATION_FORBIDDEN",
      });
    }

    const result = await db.$transaction(async (tx: any) => {
      const upd = await tx.employee.updateMany({
        where: { tenantId, id: { in: Array.from(matchedSet) } },
        data: { status: "inactive" },
      });

      const now = new Date();
      for (const emp of matched as any[]) {
        if (typeof tx.employeeEvent?.create === "function") {
          await tx.employeeEvent
            .create({
              data: {
                tenantId,
                employeeId: emp.id,
                eventType: "DEACTIVATED",
                effectiveDate: now,
                previousState: { status: emp.status },
                newState: { status: "inactive" },
                changedFields: ["status"],
                actorId: actorId || "hr_admin",
                source: "bulk_delete",
                reason: "Bulk employee deactivation",
              },
            })
            .catch(() => {});
        }
      }

      await AuditService.logMutation(
        {
          tenantId,
          actorId: actorId || "hr_admin",
          action: "EMPLOYEE_BULK_DEACTIVATE",
          entityType: "Employee",
          entityId: Array.from(matchedSet)[0] || "bulk",
          newState: {
            status: "inactive",
            employeeIds: Array.from(matchedSet),
            deletedCount: upd.count,
          },
        },
        tx
      ).catch(() => {});

      return upd;
    });

    // PARTIAL-003 / SREM-001 parity: revoke all active DeviceSessions immediately upon bulk deactivation
    let revokedSessions = 0;
    const userIds = matched.map((m: any) => m.userId).filter(Boolean);
    for (const uid of userIds) {
      revokedSessions += await revokeAllSessions(uid);
      invalidateAuthCache(uid, tenantId);
    }

    const isPartial = notFoundIds.length > 0;
    return res.status(isPartial ? 207 : 200).json({
      success: !isPartial,
      partial: isPartial,
      requestedCount: uniqueIds.length,
      deletedCount: result.count,
      notFoundCount: notFoundIds.length,
      notFoundIds: notFoundIds.length > 0 ? notFoundIds : undefined,
      revokedSessions,
      message: `Successfully deactivated ${result.count} of ${uniqueIds.length} employee(s).`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to deactivate employees" });
  }
});
