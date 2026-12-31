import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveUserSecurityContext } from "../lib/data-scope";
import { resolveTenantId } from "../lib/tenant";
import { parsePagination } from "../lib/pagination";
import { broadcastToTenant } from "../socket";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { AuditService } from "../services/audit.service";

export const LOCKED_TIMESHEET_ERROR =
  "Timesheet is locked for payroll and cannot be modified.";

export interface TimesheetSummaryInputEntry {
  employeeId: string;
  employeeName?: string;
  employeeCode?: string | null;
  date: Date | string;
  hours: number | string | { toString(): string };
  status: string;
}

export interface EmployeeTimesheetPayrollSummary {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  approvedCount: number;
  lockedCount: number;
  pendingCount: number;
  rejectedCount: number;
  daysWorked: number;
}

export interface TimesheetPayrollSummaryResult {
  dailyStandardHours: number;
  totals: {
    employeeCount: number;
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    approvedCount: number;
    lockedCount: number;
    pendingCount: number;
    rejectedCount: number;
  };
  employees: EmployeeTimesheetPayrollSummary[];
}

function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}

function toUtcDateKey(input: Date | string): string {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  return d.toISOString().split("T")[0];
}

function parseDateBoundary(
  raw: unknown,
  boundary: "start" | "end"
): { date: Date; isoDate: string } | null {
  if (typeof raw !== "string" && !(raw instanceof Date)) {
    return null;
  }
  const str = raw instanceof Date ? raw.toISOString() : raw.trim();
  if (!str) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const dt =
      boundary === "start"
        ? new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0))
        : new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
    if (
      Number.isNaN(dt.getTime()) ||
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }
    return { date: dt, isoDate: `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}` };
  }

  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const isoDate = parsed.toISOString().split("T")[0];
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt =
    boundary === "start"
      ? new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0))
      : new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
  return { date: dt, isoDate };
}

function isTimesheetManagerOrAdmin(req: AuthRequest): boolean {
  if (
    isHrOrAdminUser(
      req,
      [
        "hrm.timesheets.manage",
        "timesheets.lock",
        "timesheets.approve",
        "payroll.manage",
      ],
      ["manager", "payroll_admin"]
    )
  ) {
    return true;
  }
  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().trim();
  return wsRole.includes("manager") || wsRole.includes("admin");
}

/**
 * Pure payroll summary calculator splitting daily timesheet hours into regular
 * and overtime buckets above `dailyStandardHours` per calendar day.
 */
export function computeTimesheetPayrollSummary(
  entries: TimesheetSummaryInputEntry[],
  dailyStandardHours = 8
): TimesheetPayrollSummaryResult {
  const stdHours =
    Number.isFinite(dailyStandardHours) && dailyStandardHours > 0
      ? dailyStandardHours
      : 8;

  const byEmployee = new Map<
    string,
    {
      employeeId: string;
      employeeName: string;
      employeeCode: string | null;
      approvedCount: number;
      lockedCount: number;
      pendingCount: number;
      rejectedCount: number;
      dailyHours: Map<string, number>;
    }
  >();

  for (const entry of entries) {
    const existing = byEmployee.get(entry.employeeId) || {
      employeeId: entry.employeeId,
      employeeName: entry.employeeName || entry.employeeId,
      employeeCode: entry.employeeCode ?? null,
      approvedCount: 0,
      lockedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      dailyHours: new Map<string, number>(),
    };

    const status = String(entry.status || "pending").toLowerCase();
    if (status === "approved") existing.approvedCount += 1;
    else if (status === "locked") existing.lockedCount += 1;
    else if (status === "rejected") existing.rejectedCount += 1;
    else existing.pendingCount += 1;

    if (status !== "rejected") {
      const hours = Number(entry.hours);
      if (Number.isFinite(hours) && hours > 0) {
        const dayKey = toUtcDateKey(entry.date);
        existing.dailyHours.set(dayKey, (existing.dailyHours.get(dayKey) || 0) + hours);
      }
    }

    byEmployee.set(entry.employeeId, existing);
  }

  const employees: EmployeeTimesheetPayrollSummary[] = [];
  for (const agg of byEmployee.values()) {
    let totalHours = 0;
    let regularHours = 0;
    let overtimeHours = 0;

    for (const dayTotal of agg.dailyHours.values()) {
      const dayReg = Math.min(dayTotal, stdHours);
      const dayOt = Math.max(0, dayTotal - stdHours);
      totalHours += dayTotal;
      regularHours += dayReg;
      overtimeHours += dayOt;
    }

    employees.push({
      employeeId: agg.employeeId,
      employeeName: agg.employeeName,
      employeeCode: agg.employeeCode,
      totalHours: roundHours(totalHours),
      regularHours: roundHours(regularHours),
      overtimeHours: roundHours(overtimeHours),
      approvedCount: agg.approvedCount,
      lockedCount: agg.lockedCount,
      pendingCount: agg.pendingCount,
      rejectedCount: agg.rejectedCount,
      daysWorked: agg.dailyHours.size,
    });
  }

  employees.sort((a, b) => {
    const byName = a.employeeName.localeCompare(b.employeeName);
    return byName !== 0 ? byName : a.employeeId.localeCompare(b.employeeId);
  });

  const totals = {
    employeeCount: employees.length,
    totalHours: roundHours(employees.reduce((sum, e) => sum + e.totalHours, 0)),
    regularHours: roundHours(employees.reduce((sum, e) => sum + e.regularHours, 0)),
    overtimeHours: roundHours(employees.reduce((sum, e) => sum + e.overtimeHours, 0)),
    approvedCount: employees.reduce((sum, e) => sum + e.approvedCount, 0),
    lockedCount: employees.reduce((sum, e) => sum + e.lockedCount, 0),
    pendingCount: employees.reduce((sum, e) => sum + e.pendingCount, 0),
    rejectedCount: employees.reduce((sum, e) => sum + e.rejectedCount, 0),
  };

  return {
    dailyStandardHours: stdHours,
    totals,
    employees,
  };
}

export const timesheetsRouter = Router();

timesheetsRouter.use(requireAuth, resolveTenantContext as any);

/**
 * GET /api/timesheets
 * Fail-closed RBAC scoping (GAP-M032):
 * - HR / Payroll Admin / timesheets.manage: workspace-wide access with optional employeeId filter
 * - Manager (without workspace-wide view): strictly self + recursive subordinate hierarchy
 * - Standard Employee & non-HR custom roles (Cashier, Support, etc.): strictly own timesheets
 */
timesheetsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const canViewAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "payroll.manage"],
      ["payroll_admin"]
    );
    const canManageTeam = isTimesheetManagerOrAdmin(req);
    const { status, employeeId, projectId, taskId } = req.query;

    const pagination = parsePagination(req.query, ["createdAt", "date", "hours", "status"]);

    const where: any = { tenantId };

    if (canViewAll) {
      if (employeeId) where.employeeId = String(employeeId);
    } else if (canManageTeam) {
      const secCtx = await resolveUserSecurityContext(
        req.user!.userId,
        tenantId,
        req.user?.roles || [],
        prisma
      );
      const allowedEmployeeIds = Array.from(
        new Set([
          ...(secCtx.employeeId ? [secCtx.employeeId] : []),
          ...secCtx.allSubordinateEmployeeIds,
        ])
      );
      if (employeeId) {
        const requestedEmpId = String(employeeId);
        if (!allowedEmployeeIds.includes(requestedEmpId)) {
          return res.status(403).json({
            error: "Forbidden: Requested employee is outside your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
        where.employeeId = requestedEmpId;
      } else {
        if (allowedEmployeeIds.length === 0) {
          return res.json({ items: [], total: 0, page: 1, limit: pagination.limit });
        }
        where.employeeId = { in: allowedEmployeeIds };
      }
    } else {
      const employee = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
      });
      if (!employee) {
        return res.json({ items: [], total: 0, page: 1, limit: pagination.limit });
      }
      if (employeeId && String(employeeId) !== employee.id) {
        return res.status(403).json({
          error: "Forbidden: You can only view your own timesheets.",
          code: "TIMESHEET_SELF_ONLY",
        });
      }
      where.employeeId = employee.id;
    }

    if (status && status !== "all") where.status = String(status).trim().toLowerCase();
    if (projectId && projectId !== "all") where.projectId = String(projectId);
    if (taskId) where.taskId = String(taskId);

    const [total, timesheets] = await Promise.all([
      prisma.timesheet.count({ where }),
      prisma.timesheet.findMany({
        where,
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
          project: {
            select: { id: true, name: true },
          },
        },
        orderBy: pagination.orderBy,
        skip: pagination.skip,
        take: pagination.take,
      }),
    ]);

    const items = timesheets.map((t) => ({
      id: t.id,
      employeeId: t.employeeId,
      employeeName: `${t.employee.firstName} ${t.employee.lastName}`.trim(),
      employeeCode: t.employee.employeeCode,
      projectId: t.projectId,
      projectName: t.project?.name || "General Work",
      taskId: t.taskId,
      date: t.date.toISOString().split("T")[0],
      hours: Number(t.hours),
      description: t.description || "",
      status: t.status,
      billable: (t as any).billable !== false,
      billingRate: (t as any).billingRate !== null && (t as any).billingRate !== undefined ? Number((t as any).billingRate) : null,
      billedAt: (t as any).billedAt ? new Date((t as any).billedAt).toISOString() : null,
      reviewedBy: t.reviewedBy,
      reviewedAt: t.reviewedAt ? t.reviewedAt.toISOString() : null,
      reviewNotes: t.reviewNotes || "",
      createdAt: t.createdAt.toISOString(),
    }));

    res.setHeader("X-Total-Count", String(total));
    return res.json({
      items,
      total,
      page: pagination.page,
      limit: pagination.limit,
    });
  } catch (err: any) {
    console.error("Timesheets GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch timesheets" });
  }
});

/**
 * POST /api/timesheets
 * Employee logs hours for a day
 */
timesheetsRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const body = req.body || {};
    const { date, projectId, taskId, description } = body;
    const rawHours = body.hours !== undefined ? body.hours : body.hoursWorked;

    if (!date || rawHours === undefined) {
      return res.status(400).json({ error: "Date and hours are required." });
    }

    const numHours = Number(rawHours);
    if (isNaN(numHours) || numHours <= 0 || numHours > 24) {
      return res.status(400).json({ error: "Hours must be between 0.5 and 24." });
    }

    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: "Invalid timesheet date." });
    }

    try {
      if ((prisma as any)?.attendanceMonthLock?.findFirst) {
        await AttendanceService.assertMonthUnlocked(tenantId, parsedDate);
      }
    } catch (lockErr: any) {
      if (lockErr instanceof MonthLockedError || lockErr?.code === "PERIOD_LOCKED") {
        return res.status(423).json({ error: lockErr.message, code: "PERIOD_LOCKED" });
      }
      throw lockErr;
    }

    // Determine target employee & verify tenant ownership (P4-HR04-001)
    const canManageOthers = isTimesheetManagerOrAdmin(req);
    const canViewAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "payroll.manage"],
      ["payroll_admin"]
    );
    let targetEmployeeId = body.employeeId ? String(body.employeeId) : "";
    if (!targetEmployeeId || !canManageOthers) {
      const employee = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
      });
      if (!employee) {
        return res.status(400).json({ error: "No employee profile found for your account." });
      }
      targetEmployeeId = employee.id;
    } else {
      const targetEmp = await prisma.employee.findFirst({
        where: { id: targetEmployeeId, tenantId },
        select: { id: true },
      });
      if (!targetEmp) {
        return res.status(404).json({ error: "Target employee not found in this workspace.", code: "EMPLOYEE_NOT_FOUND" });
      }
      if (!canViewAll && req.user?.userId) {
        const secCtx = await resolveUserSecurityContext(
          req.user.userId,
          tenantId,
          req.user?.roles || [],
          prisma
        );
        const allowed = new Set([
          ...(secCtx.employeeId ? [secCtx.employeeId] : []),
          ...secCtx.allSubordinateEmployeeIds,
        ]);
        if (!allowed.has(targetEmployeeId)) {
          return res.status(403).json({
            error: "Forbidden: Target employee is outside your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
      }
    }

    const timesheet = await prisma.timesheet.create({
      data: {
        tenantId,
        employeeId: targetEmployeeId,
        projectId: projectId || null,
        taskId: taskId || null,
        date: parsedDate,
        hours: numHours,
        description: description || null,
        billable: body.billable !== undefined ? Boolean(body.billable) : true,
        ...(body.billingRate !== undefined && body.billingRate !== null
          ? { billingRate: Number(body.billingRate) }
          : {}),
        status: "pending",
      } as any,
      include: {
        employee: { select: { firstName: true, lastName: true } },
        project: { select: { name: true } },
      },
    });

    broadcastToTenant(tenantId, "timesheet:submitted", {
      id: timesheet.id,
      employeeName: `${timesheet.employee.firstName} ${timesheet.employee.lastName}`,
      hours: Number(timesheet.hours),
      date: timesheet.date,
    });

    if ((prisma as any)?.auditLog?.create) {
      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "timesheet.created",
        entityType: "Timesheet",
        entityId: timesheet.id,
        newValues: { employeeId: targetEmployeeId, projectId: projectId || null, hours: numHours, date },
      }).catch(() => {});
    }

    return res.status(201).json({
      id: timesheet.id,
      employeeId: timesheet.employeeId,
      employeeName: `${timesheet.employee.firstName} ${timesheet.employee.lastName}`.trim(),
      projectId: timesheet.projectId,
      projectName: timesheet.project?.name || "General Work",
      taskId: timesheet.taskId,
      date: timesheet.date.toISOString().split("T")[0],
      hours: Number(timesheet.hours),
      billable: (timesheet as any).billable !== false,
      description: timesheet.description || "",
      status: timesheet.status,
      createdAt: timesheet.createdAt.toISOString(),
    });
  } catch (err: any) {
    console.error("Timesheets POST error:", err);
    return res.status(500).json({ error: err.message || "Failed to create timesheet entry" });
  }
});

/**
 * PUT /api/timesheets/:id
 * Update own pending timesheet (or unlocked timesheet for Manager/HR/Admin)
 */
timesheetsRouter.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await prisma.timesheet.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Timesheet entry not found" });
    }
    if (existing.status === "locked") {
      return res.status(409).json({
        error: LOCKED_TIMESHEET_ERROR,
        code: "TIMESHEET_LOCKED",
      });
    }

    const canManage = isTimesheetManagerOrAdmin(req);
    if (!canManage) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp || selfEmp.id !== existing.employeeId) {
        return res.status(403).json({ error: "Forbidden: You can only edit your own timesheets." });
      }
      if (existing.status === "approved") {
        return res.status(400).json({ error: "Approved timesheets cannot be edited by employees." });
      }
    }

    const updateData: any = {};
    if (body.date !== undefined) {
      const parsedDate = new Date(body.date);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: "Invalid timesheet date." });
      }
      try {
        if ((prisma as any)?.attendanceMonthLock?.findFirst) {
          await AttendanceService.assertMonthUnlocked(tenantId, parsedDate);
        }
      } catch (lockErr: any) {
        if (lockErr instanceof MonthLockedError || lockErr?.code === "PERIOD_LOCKED") {
          return res.status(423).json({ error: lockErr.message, code: "PERIOD_LOCKED" });
        }
        throw lockErr;
      }
      updateData.date = parsedDate;
    }
    const rawHours = body.hours !== undefined ? body.hours : body.hoursWorked;
    if (rawHours !== undefined) {
      const numHours = Number(rawHours);
      if (isNaN(numHours) || numHours <= 0 || numHours > 24) {
        return res.status(400).json({ error: "Hours must be between 0.5 and 24." });
      }
      updateData.hours = numHours;
    }
    if (body.projectId !== undefined) updateData.projectId = body.projectId || null;
    if (body.taskId !== undefined) updateData.taskId = body.taskId || null;
    if (body.description !== undefined) updateData.description = body.description || null;
    if (body.billable !== undefined) updateData.billable = Boolean(body.billable);
    if (body.billingRate !== undefined) {
      updateData.billingRate = body.billingRate !== null ? Number(body.billingRate) : null;
    }

    const updated = await prisma.timesheet.update({
      where: { id },
      data: updateData,
      include: {
        employee: { select: { firstName: true, lastName: true } },
        project: { select: { name: true } },
      },
    });

    if ((prisma as any)?.auditLog?.create) {
      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "timesheet.updated",
        entityType: "Timesheet",
        entityId: id,
        oldValues: { hours: Number(existing.hours), projectId: existing.projectId, status: existing.status },
        newValues: updateData,
      }).catch(() => {});
    }

    return res.json({
      success: true,
      id: updated.id,
      employeeId: updated.employeeId,
      employeeName: updated.employee ? `${updated.employee.firstName} ${updated.employee.lastName}`.trim() : "",
      projectId: updated.projectId,
      projectName: updated.project?.name || "General Work",
      taskId: updated.taskId,
      date: updated.date.toISOString().split("T")[0],
      hours: Number(updated.hours),
      billable: (updated as any).billable !== false,
      description: updated.description || "",
      status: updated.status,
    });
  } catch (err: any) {
    console.error("Timesheets PUT error:", err);
    return res.status(500).json({ error: err.message || "Failed to update timesheet entry" });
  }
});

/**
 * POST /api/timesheets/lock-period
 * Admin/Manager locks all approved timesheets within a payroll date window.
 */
timesheetsRouter.post("/lock-period", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    if (!isTimesheetManagerOrAdmin(req)) {
      return res.status(403).json({
        error: "Forbidden: Admin or Manager privileges are required to lock a timesheet period.",
      });
    }

    const { startDate, endDate, employeeIds, notes } = req.body || {};
    const parsedStart = parseDateBoundary(startDate, "start");
    const parsedEnd = parseDateBoundary(endDate, "end");
    if (!parsedStart || !parsedEnd) {
      return res.status(400).json({
        error: "Valid startDate and endDate are required to lock a timesheet period.",
      });
    }
    if (parsedStart.date.getTime() > parsedEnd.date.getTime()) {
      return res.status(400).json({
        error: "startDate must be on or before endDate.",
      });
    }

    let normalizedEmployeeIds: string[] | undefined;
    if (employeeIds !== undefined) {
      if (!Array.isArray(employeeIds)) {
        return res.status(400).json({ error: "employeeIds must be an array of employee IDs." });
      }
      normalizedEmployeeIds = Array.from(
        new Set(
          employeeIds
            .map((id) => (typeof id === "string" ? id.trim() : ""))
            .filter((id) => id.length > 0)
        )
      );
    }

    // P4-HR02-013: Scope lock-period to subordinate hierarchy for non-HR managers (never tenant-wide)
    const canLockAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "timesheets.lock", "payroll.manage"],
      ["payroll_admin"]
    );
    if (!canLockAll) {
      const secCtx = await resolveUserSecurityContext(
        req.user!.userId,
        tenantId,
        req.user?.roles || [],
        prisma
      );
      const allowedSubordinates = Array.from(new Set(secCtx.allSubordinateEmployeeIds));
      if (normalizedEmployeeIds && normalizedEmployeeIds.length > 0) {
        const outOfScope = normalizedEmployeeIds.filter((eid) => !allowedSubordinates.includes(eid));
        if (outOfScope.length > 0) {
          return res.status(403).json({
            error: "Forbidden: You can only lock timesheets for employees within your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
      } else {
        if (allowedSubordinates.length === 0) {
          return res.json({
            success: true,
            lockedCount: 0,
            payrollSyncedCount: 0,
            startDate: parsedStart.isoDate,
            endDate: parsedEnd.isoDate,
            lockedBy: req.user?.userId || "manager",
            lockedAt: new Date().toISOString(),
          });
        }
        normalizedEmployeeIds = allowedSubordinates;
      }
    }

    const where: any = {
      tenantId,
      status: "approved",
      date: {
        gte: parsedStart.date,
        lte: parsedEnd.date,
      },
    };
    if (normalizedEmployeeIds && normalizedEmployeeIds.length > 0) {
      where.employeeId = { in: normalizedEmployeeIds };
    }

    const lockedAt = new Date();
    const actor = req.user?.userId || "admin";
    const lockNote =
      typeof notes === "string" && notes.trim().length > 0
        ? notes.trim()
        : `Locked for payroll (${parsedStart.isoDate} to ${parsedEnd.isoDate})`;

    const updateResult = await prisma.timesheet.updateMany({
      where,
      data: {
        status: "locked",
        reviewedBy: actor,
        reviewedAt: lockedAt,
        reviewNotes: lockNote,
      },
    });

    // Bridge locked approved project/overtime timesheets -> PayrollVariableInput when enabled in DB
    let payrollSyncedCount = 0;
    try {
      if ((prisma as any)?.payrollVariableInput?.create && updateResult.count > 0) {
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /lock-period (timesheet) requires complete scoped set for transactional/business integrity
        const lockedRows = await prisma.timesheet.findMany({
          where: {
            tenantId,
            status: "locked",
            date: { gte: parsedStart.date, lte: parsedEnd.date },
            ...(normalizedEmployeeIds?.length ? { employeeId: { in: normalizedEmployeeIds } } : {}),
          },
          include: {
            employee: { select: { id: true, employeeCode: true, salary: true } },
            project: { select: { hourlyRate: true } },
          },
        });
        const summary = computeTimesheetPayrollSummary(
          lockedRows.map((t: any) => ({
            employeeId: t.employeeId,
            employeeCode: t.employee?.employeeCode ?? null,
            date: t.date,
            hours: Number(t.hours),
            status: t.status,
          })),
          8
        );
        const empMap = new Map<string, any>(lockedRows.map((r: any) => [r.employeeId, r.employee]));
        const periodMonth = parsedEnd.date.getUTCMonth() + 1;
        const periodYear = parsedEnd.date.getUTCFullYear();

        for (const empSum of summary.employees) {
          if (empSum.overtimeHours <= 0) continue;
          const emp = empMap.get(empSum.employeeId);
          const monthlySalary = Number(emp?.salary || 0);
          const derivedHourly = monthlySalary > 0 ? Math.round((monthlySalary / 208) * 1.5 * 100) / 100 : 250;
          const amount = Math.round(empSum.overtimeHours * derivedHourly * 100) / 100;
          if (amount <= 0) continue;

          const existingVar = await (prisma as any).payrollVariableInput.findFirst({
            where: {
              tenantId,
              employeeId: empSum.employeeId,
              periodMonth,
              periodYear,
              sourceFile: `timesheet-lock:${parsedStart.isoDate}:${parsedEnd.isoDate}`,
            },
          });
          if (existingVar) {
            await (prisma as any).payrollVariableInput.update({
              where: { id: existingVar.id },
              data: { amount, status: "validated", metadata: { overtimeHours: empSum.overtimeHours, startDate: parsedStart.isoDate, endDate: parsedEnd.isoDate } },
            });
          } else {
            await (prisma as any).payrollVariableInput.create({
              data: {
                tenantId,
                periodMonth,
                periodYear,
                employeeId: empSum.employeeId,
                employeeCode: emp?.employeeCode || null,
                inputType: "overtime",
                label: `Project & Attendance Overtime (${empSum.overtimeHours}h · ${parsedStart.isoDate} to ${parsedEnd.isoDate})`,
                amount,
                currency: "INR",
                status: "validated",
                sourceFile: `timesheet-lock:${parsedStart.isoDate}:${parsedEnd.isoDate}`,
                metadata: { overtimeHours: empSum.overtimeHours, regularHours: empSum.regularHours, startDate: parsedStart.isoDate, endDate: parsedEnd.isoDate },
              },
            });
          }
          payrollSyncedCount += 1;
        }
      }
    } catch {
      // Non-fatal sync
    }

    if ((prisma as any)?.auditLog?.create) {
      await AuditService.record({
        tenantId,
        actorId: actor,
        action: "timesheet.period_locked",
        entityType: "Timesheet",
        entityId: `${parsedStart.isoDate}:${parsedEnd.isoDate}`,
        newValues: { lockedCount: updateResult.count, payrollSyncedCount },
      }).catch(() => {});
    }

    broadcastToTenant(tenantId, "timesheet:period_locked", {
      lockedCount: updateResult.count,
      payrollSyncedCount,
      startDate: parsedStart.isoDate,
      endDate: parsedEnd.isoDate,
      employeeIds: normalizedEmployeeIds,
      lockedBy: actor,
      lockedAt: lockedAt.toISOString(),
    });

    return res.json({
      success: true,
      lockedCount: updateResult.count,
      payrollSyncedCount,
      startDate: parsedStart.isoDate,
      endDate: parsedEnd.isoDate,
      lockedBy: actor,
      lockedAt: lockedAt.toISOString(),
    });
  } catch (err: any) {
    console.error("Timesheets lock-period error:", err);
    return res.status(500).json({ error: err.message || "Failed to lock timesheet period" });
  }
});

/**
 * GET /api/timesheets/payroll-summary
 * Aggregates regular vs overtime hours per employee for payroll verification.
 */
timesheetsRouter.get("/payroll-summary", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { startDate, endDate, dailyStandardHours, employeeId } = req.query;

    const parsedStart = startDate ? parseDateBoundary(String(startDate), "start") : null;
    const parsedEnd = endDate ? parseDateBoundary(String(endDate), "end") : null;

    if (startDate && !parsedStart) {
      return res.status(400).json({ error: "Invalid startDate parameter." });
    }
    if (endDate && !parsedEnd) {
      return res.status(400).json({ error: "Invalid endDate parameter." });
    }
    if (parsedStart && parsedEnd && parsedStart.date.getTime() > parsedEnd.date.getTime()) {
      return res.status(400).json({ error: "startDate must be on or before endDate." });
    }

    let stdDaily = 8;
    if (dailyStandardHours !== undefined && String(dailyStandardHours).trim() !== "") {
      const parsedHours = Number(dailyStandardHours);
      if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
        return res.status(400).json({
          error: "dailyStandardHours must be a number greater than 0 and at most 24.",
        });
      }
      stdDaily = parsedHours;
    }

    const where: any = { tenantId };
    if (parsedStart || parsedEnd) {
      where.date = {
        ...(parsedStart ? { gte: parsedStart.date } : {}),
        ...(parsedEnd ? { lte: parsedEnd.date } : {}),
      };
    }

    const canViewAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "payroll.manage"],
      ["payroll_admin"]
    );
    const canManageTeam = isTimesheetManagerOrAdmin(req);

    if (canViewAll) {
      if (employeeId) where.employeeId = String(employeeId);
    } else if (canManageTeam) {
      const secCtx = await resolveUserSecurityContext(
        req.user!.userId,
        tenantId,
        req.user?.roles || [],
        prisma
      );
      const allowedEmployeeIds = Array.from(
        new Set([
          ...(secCtx.employeeId ? [secCtx.employeeId] : []),
          ...secCtx.allSubordinateEmployeeIds,
        ])
      );
      if (employeeId) {
        const requestedEmpId = String(employeeId);
        if (!allowedEmployeeIds.includes(requestedEmpId)) {
          return res.status(403).json({
            error: "Forbidden: Requested employee is outside your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
        where.employeeId = requestedEmpId;
      } else {
        if (allowedEmployeeIds.length === 0) {
          return res.json({
            startDate: parsedStart?.isoDate || null,
            endDate: parsedEnd?.isoDate || null,
            ...computeTimesheetPayrollSummary([], stdDaily),
          });
        }
        where.employeeId = { in: allowedEmployeeIds };
      }
    } else {
      const employee = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
      });
      if (!employee) {
        return res.json({
          startDate: parsedStart?.isoDate || null,
          endDate: parsedEnd?.isoDate || null,
          ...computeTimesheetPayrollSummary([], stdDaily),
        });
      }
      if (employeeId && String(employeeId) !== employee.id) {
        return res.status(403).json({
          error: "Forbidden: You can only view your own payroll timesheet summary.",
          code: "TIMESHEET_SELF_ONLY",
        });
      }
      where.employeeId = employee.id;
    }

    // @bounded-exception: payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll-summary (timesheet) totals
    const timesheets = await prisma.timesheet.findMany({
      where,
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
      },
      orderBy: { date: "asc" },
    });

    const summary = computeTimesheetPayrollSummary(
      timesheets.map((t) => ({
        employeeId: t.employeeId,
        employeeName: t.employee
          ? `${t.employee.firstName} ${t.employee.lastName}`.trim()
          : t.employeeId,
        employeeCode: t.employee?.employeeCode ?? null,
        date: t.date,
        hours: Number(t.hours),
        status: t.status,
      })),
      stdDaily
    );

    return res.json({
      startDate: parsedStart?.isoDate || null,
      endDate: parsedEnd?.isoDate || null,
      ...summary,
    });
  } catch (err: any) {
    console.error("Timesheets payroll-summary error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate payroll summary" });
  }
});

/**
 * PUT /api/timesheets/:id/approve
 * Manager/HR approves timesheet
 */
timesheetsRouter.put("/:id/approve", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    if (!isTimesheetManagerOrAdmin(req)) {
      return res.status(403).json({
        error: "Forbidden: Manager, HR, or Admin privileges are required to approve timesheets.",
      });
    }
    const { id } = req.params;

    const timesheet = await prisma.timesheet.findFirst({
      where: { id, tenantId },
    });
    if (!timesheet) {
      return res.status(404).json({ error: "Timesheet entry not found" });
    }
    if (timesheet.status === "locked") {
      return res.status(409).json({
        error: LOCKED_TIMESHEET_ERROR,
        code: "TIMESHEET_LOCKED",
      });
    }
    if (timesheet.status !== "pending") {
      return res.status(409).json({
        error: `Timesheet has already been ${timesheet.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    try {
      if ((prisma as any)?.attendanceMonthLock?.findFirst) {
        await AttendanceService.assertMonthUnlocked(tenantId, timesheet.date);
      }
    } catch (lockErr: any) {
      if (lockErr instanceof MonthLockedError || lockErr?.code === "PERIOD_LOCKED") {
        return res.status(423).json({ error: lockErr.message, code: "PERIOD_LOCKED" });
      }
      throw lockErr;
    }

    // P4-HR02-013: Prevent self-approval for ALL reviewers (including HR Admins) & enforce hierarchy for managers
    const canViewAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "payroll.manage"],
      ["payroll_admin"]
    );
    if (req.user?.userId) {
      const callerSelfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user.userId },
        select: { id: true },
      });
      if (callerSelfEmp && callerSelfEmp.id === timesheet.employeeId) {
        return res.status(403).json({
          error: "Self-approval of timesheets is not permitted.",
          code: "SELF_APPROVAL_FORBIDDEN",
        });
      }
      if (!canViewAll) {
        const secCtx = await resolveUserSecurityContext(
          req.user.userId,
          tenantId,
          req.user?.roles || [],
          prisma
        );
        if (secCtx.employeeId && secCtx.employeeId === timesheet.employeeId) {
          return res.status(403).json({
            error: "Self-approval of timesheets is not permitted.",
            code: "SELF_APPROVAL_FORBIDDEN",
          });
        }
        if (!secCtx.allSubordinateEmployeeIds.includes(timesheet.employeeId)) {
          return res.status(403).json({
            error: "Forbidden: You can only approve timesheets for employees within your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
      }
    }

    if ((prisma.timesheet as any).updateMany) {
      const claimed = await prisma.timesheet.updateMany({
        where: { id, tenantId, status: "pending" },
        data: {
          status: "approved",
          reviewedBy: req.user?.userId || "manager",
          reviewedAt: new Date(),
          reviewNotes: req.body?.notes || null,
        },
      });
      if (claimed.count === 0) {
        return res.status(409).json({
          error: "Timesheet was already processed by another reviewer.",
          code: "ALREADY_DECIDED",
        });
      }
    }

    const updated =
      (prisma.timesheet as any).updateMany
        ? (await prisma.timesheet.findFirst({ where: { id, tenantId } })) || { ...timesheet, status: "approved" }
        : await prisma.timesheet.update({
            where: { id },
            data: {
              status: "approved",
              reviewedBy: req.user?.userId || "manager",
              reviewedAt: new Date(),
              reviewNotes: req.body?.notes || null,
            },
          });

    if ((prisma as any)?.auditLog?.create) {
      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "timesheet.approved",
        entityType: "Timesheet",
        entityId: id,
        newValues: { status: "approved" },
      }).catch(() => {});
    }

    broadcastToTenant(tenantId, "timesheet:approved", { id, status: "approved" });

    return res.json({ success: true, timesheet: updated });
  } catch (err: any) {
    console.error("Timesheets approve error:", err);
    return res.status(500).json({ error: err.message || "Failed to approve timesheet" });
  }
});

/**
 * PUT /api/timesheets/:id/reject
 * Manager/HR rejects timesheet
 */
timesheetsRouter.put("/:id/reject", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    if (!isTimesheetManagerOrAdmin(req)) {
      return res.status(403).json({
        error: "Forbidden: Manager, HR, or Admin privileges are required to reject timesheets.",
      });
    }
    const { id } = req.params;
    const { reason } = req.body;

    const timesheet = await prisma.timesheet.findFirst({
      where: { id, tenantId },
    });
    if (!timesheet) {
      return res.status(404).json({ error: "Timesheet entry not found" });
    }
    if (timesheet.status === "locked") {
      return res.status(409).json({
        error: LOCKED_TIMESHEET_ERROR,
        code: "TIMESHEET_LOCKED",
      });
    }
    if (timesheet.status !== "pending") {
      return res.status(409).json({
        error: `Timesheet has already been ${timesheet.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    try {
      if ((prisma as any)?.attendanceMonthLock?.findFirst) {
        await AttendanceService.assertMonthUnlocked(tenantId, timesheet.date);
      }
    } catch (lockErr: any) {
      if (lockErr instanceof MonthLockedError || lockErr?.code === "PERIOD_LOCKED") {
        return res.status(423).json({ error: lockErr.message, code: "PERIOD_LOCKED" });
      }
      throw lockErr;
    }

    const canViewAll = isHrOrAdminUser(
      req,
      ["hrm.timesheets.manage", "payroll.manage"],
      ["payroll_admin"]
    );
    if (req.user?.userId) {
      const callerSelfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user.userId },
        select: { id: true },
      });
      if (callerSelfEmp && callerSelfEmp.id === timesheet.employeeId) {
        return res.status(403).json({
          error: "Self-rejection of timesheets is not permitted.",
          code: "SELF_APPROVAL_FORBIDDEN",
        });
      }
      if (!canViewAll) {
        const secCtx = await resolveUserSecurityContext(
          req.user.userId,
          tenantId,
          req.user?.roles || [],
          prisma
        );
        if (secCtx.employeeId && secCtx.employeeId === timesheet.employeeId) {
          return res.status(403).json({
            error: "Self-rejection of timesheets is not permitted.",
            code: "SELF_APPROVAL_FORBIDDEN",
          });
        }
        if (!secCtx.allSubordinateEmployeeIds.includes(timesheet.employeeId)) {
          return res.status(403).json({
            error: "Forbidden: You can only reject timesheets for employees within your reporting hierarchy.",
            code: "TIMESHEET_OUT_OF_SCOPE",
          });
        }
      }
    }

    if ((prisma.timesheet as any).updateMany) {
      const claimed = await prisma.timesheet.updateMany({
        where: { id, tenantId, status: "pending" },
        data: {
          status: "rejected",
          reviewedBy: req.user?.userId || "manager",
          reviewedAt: new Date(),
          reviewNotes: reason || "Rejected by supervisor",
        },
      });
      if (claimed.count === 0) {
        return res.status(409).json({
          error: "Timesheet was already processed by another reviewer.",
          code: "ALREADY_DECIDED",
        });
      }
    }

    const updated =
      (prisma.timesheet as any).updateMany
        ? (await prisma.timesheet.findFirst({ where: { id, tenantId } })) || { ...timesheet, status: "rejected" }
        : await prisma.timesheet.update({
            where: { id },
            data: {
              status: "rejected",
              reviewedBy: req.user?.userId || "manager",
              reviewedAt: new Date(),
              reviewNotes: reason || "Rejected by supervisor",
            },
          });

    if ((prisma as any)?.auditLog?.create) {
      await AuditService.record({
        tenantId,
        actorId: req.user?.userId || null,
        action: "timesheet.rejected",
        entityType: "Timesheet",
        entityId: id,
        newValues: { status: "rejected", reason },
      }).catch(() => {});
    }

    broadcastToTenant(tenantId, "timesheet:rejected", { id, status: "rejected", reason });

    return res.json({ success: true, timesheet: updated });
  } catch (err: any) {
    console.error("Timesheets reject error:", err);
    return res.status(500).json({ error: err.message || "Failed to reject timesheet" });
  }
});

/**
 * DELETE /api/timesheets/:id
 * Remove pending timesheet
 */
timesheetsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const timesheet = await prisma.timesheet.findFirst({
      where: { id, tenantId },
    });
    if (!timesheet) {
      return res.status(404).json({ error: "Timesheet entry not found" });
    }
    if (timesheet.status === "locked") {
      return res.status(409).json({
        error: LOCKED_TIMESHEET_ERROR,
        code: "TIMESHEET_LOCKED",
      });
    }

    try {
      if ((prisma as any)?.attendanceMonthLock?.findFirst) {
        await AttendanceService.assertMonthUnlocked(tenantId, timesheet.date);
      }
    } catch (lockErr: any) {
      if (lockErr instanceof MonthLockedError || lockErr?.code === "PERIOD_LOCKED") {
        return res.status(423).json({ error: lockErr.message, code: "PERIOD_LOCKED" });
      }
      throw lockErr;
    }

    const canManage = isTimesheetManagerOrAdmin(req);
    if (!canManage) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp || selfEmp.id !== timesheet.employeeId) {
        return res.status(403).json({ error: "Forbidden: You can only delete your own timesheets." });
      }
      if (timesheet.status === "approved") {
        return res.status(400).json({ error: "Cannot delete an approved timesheet." });
      }
    }

    await prisma.timesheet.delete({ where: { id } });

    return res.json({ success: true, message: "Timesheet entry deleted." });
  } catch (err: any) {
    console.error("Timesheets delete error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete timesheet" });
  }
});
