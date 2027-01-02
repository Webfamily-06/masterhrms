import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest, requireRole, requireSuperAdmin, invalidateAuthCache } from "../middleware/auth";
import { invalidateSubscriptionCache } from "../middleware/subscription";
import * as workspacePolicySvc from "../services/workspace-policy.service";
import * as cmsRoutesMod from "./cms.routes";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrAdminGuard } from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake } from "../lib/pagination";
import { isValidIpOrCidr, matchIpOrCidr, normalizeIp } from "../lib/ip-firewall";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { TenantConnectionManager } from "../services/tenant-connection-manager.service";
import { runBiometricAutoSync } from "../cron/biometric-sync";
import { processDueRecurringInvoices } from "../services/recurring-invoice.service";
import { runSubscriptionExpiryRemindersCron } from "../cron/subscription-reminder.cron";
import { runDocumentExpiryCron } from "../cron/document-expiry.cron";
import { runProbationContractExpiryCron } from "../cron/probation-contract-expiry.cron";
import { runReportingManagerChangeScheduler } from "../cron/reporting-manager-change.cron";
import { getPlatformMaintenanceConfig, evaluateMaintenanceStatus, invalidateMaintenanceCache } from "../middleware/maintenance";
import { SettingsService } from "../services/settings/settings.service";
import { getBaseDomain } from "../lib/workspace-host";
import { AttendanceService } from "../services/attendance.service";
import { LeaveService } from "../services/leave.service";
import { NotificationService } from "../services/notification.service";
import { writeSuperAuditLog, superAuditMiddleware } from "../lib/super-audit";

export const overtimeRouter = Router();
export const wfhRouter = Router();
export const promotionRouter = Router();
export const probationRouter = Router();
export const providentFundRouter = Router();
export const bannedIpRouter = Router();
export const systemMaintenanceRouter = Router();

// ─── OVERTIME ROUTES ────────────────────────────────────────────────────────

overtimeRouter.use(requireAuth, resolveTenantContext);

async function resolveOvertimeCallerScope(req: AuthRequest, tenantId: string) {
  const perms = req.user?.permissions || [];
  const isHrAdmin =
    LeaveService.isElevatedHrUser(req.user?.roles) ||
    perms.includes("*") ||
    perms.includes("hrm.attendance.manage");
  const selfEmp = await prisma.employee.findFirst({
    where: { tenantId, userId: req.user?.userId },
    select: { id: true },
  });
  if (isHrAdmin) {
    return { isHrAdmin: true, selfEmpId: selfEmp?.id || null, allowedEmployeeIds: null as string[] | null };
  }
  if (!selfEmp) {
    return { isHrAdmin: false, selfEmpId: null, allowedEmployeeIds: [] as string[] };
  }
  // @bounded-exception: internal-service-helper — Internal FN resolveOvertimeCallerScope (employee) requires complete scoped set for transactional/business integrity
  const reports =
    typeof (prisma.employee as any)?.findMany === "function"
      ? await prisma.employee.findMany({
          where: { tenantId, managerId: selfEmp.id },
          select: { id: true, managerId: true },
        })
      : [];
  const allowedSet = new Set<string>([selfEmp.id]);
  for (const r of reports || []) {
    if (r?.id && r.id !== selfEmp.id && r.managerId === selfEmp.id) {
      allowedSet.add(r.id);
    }
  }
  return {
    isHrAdmin: false,
    selfEmpId: selfEmp.id,
    allowedEmployeeIds: Array.from(allowedSet),
  };
}

// GET /api/overtime — list overtime requests within caller organizational scope
overtimeRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "overtimeDate", 50);
    const { status, employeeId } = req.query;
    const where: any = { tenantId };

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    if (!scope.isHrAdmin) {
      if (!scope.allowedEmployeeIds || scope.allowedEmployeeIds.length === 0) {
        return res.json(formatPaginatedResponse([], 0, pagination));
      }
      if (employeeId && employeeId !== "all") {
        if (!scope.allowedEmployeeIds.includes(String(employeeId))) {
          return res.status(403).json({ error: "Forbidden: Employee outside your organizational scope." });
        }
        where.employeeId = String(employeeId);
      } else {
        where.employeeId = { in: scope.allowedEmployeeIds };
      }
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }

    if (status && status !== "all") where.status = String(status);

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { employee: { employeeCode: { contains: pagination.search } } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.overtimeRequest.findMany({
        where,
        orderBy: { overtimeDate: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true,
              position: true, department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.overtimeRequest.count({ where }),
    ]);

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/overtime — create overtime request
overtimeRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, overtimeDate, hoursRequested, overtimeType, reason } = req.body;
    if (!overtimeDate || hoursRequested === undefined || hoursRequested === null || hoursRequested === "") {
      return res.status(400).json({ error: "employeeId, overtimeDate, hoursRequested are required" });
    }

    const parsedHours = Number(hoursRequested);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      return res.status(400).json({
        error: "hoursRequested must be a valid number greater than 0 and at most 24.",
        code: "INVALID_OVERTIME_HOURS",
      });
    }

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    let targetEmployeeId = employeeId ? String(employeeId) : scope.selfEmpId;
    if (!targetEmployeeId) {
      return res.status(400).json({ error: "employeeId, overtimeDate, hoursRequested are required" });
    }

    if (!scope.isHrAdmin) {
      if (!scope.allowedEmployeeIds || !scope.allowedEmployeeIds.includes(targetEmployeeId)) {
        return res.status(403).json({ error: "Forbidden: You cannot submit overtime for another employee." });
      }
    } else {
      const targetEmp = await prisma.employee.findFirst({
        where: { id: targetEmployeeId, tenantId },
        select: { id: true },
      });
      if (!targetEmp) {
        return res.status(404).json({ error: "Employee not found in this workspace." });
      }
    }

    const rawOtDate = new Date(overtimeDate);
    if (Number.isNaN(rawOtDate.getTime())) {
      return res.status(400).json({ error: "Invalid overtimeDate." });
    }
    const parsedDate = new Date(Date.UTC(rawOtDate.getUTCFullYear(), rawOtDate.getUTCMonth(), rawOtDate.getUTCDate()));
    await AttendanceService.assertMonthUnlocked(tenantId, parsedDate);

    const record = await prisma.overtimeRequest.create({
      data: {
        tenantId,
        employeeId: targetEmployeeId,
        overtimeDate: parsedDate,
        hoursRequested: Math.round(parsedHours * 100) / 100,
        overtimeType: overtimeType || "regular",
        reason: reason || null,
        status: "pending",
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    });

    res.status(201).json(record);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/overtime/:id/review — approve or reject (HR Admin or Reporting Manager only, never self)
export async function handleReviewOvertimeRequest(req: AuthRequest, res: Response) {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const rawAction = String(req.body?.action || "").toLowerCase();
    const status =
      req.body?.status ||
      (rawAction === "approve" ? "approved" : rawAction === "reject" ? "rejected" : undefined);
    const reviewRemarks = req.body?.reviewRemarks ?? req.body?.remarks ?? null;
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "status must be approved or rejected" });
    }

    const existing = await prisma.overtimeRequest.findFirst({
      where: { id: req.params.id, tenantId },
      include: { employee: { select: { id: true, userId: true, managerId: true } } },
    });
    if (!existing) return res.status(404).json({ error: "Overtime request not found" });

    if (existing.status !== "pending") {
      return res.status(409).json({
        error: `Overtime request has already been ${existing.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const callerUserId = (req.user as any)?.userId || (req.user as any)?.id;
    if (
      (scope.selfEmpId && existing.employeeId === scope.selfEmpId) ||
      (existing.employee?.userId && existing.employee.userId === callerUserId)
    ) {
      return res.status(403).json({
        error: "Forbidden: Self-approval of overtime requests is not permitted.",
        code: "SELF_APPROVAL_FORBIDDEN",
      });
    }

    const isDirectManager = Boolean(scope.selfEmpId && existing.employee?.managerId === scope.selfEmpId);
    if (!scope.isHrAdmin && !isDirectManager) {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators or the employee's reporting manager can review overtime requests.",
        code: "FORBIDDEN",
      });
    }

    if (status === "approved") {
      await AttendanceService.assertMonthUnlocked(tenantId, existing.overtimeDate);
    }

    // P4-HR02-011: Atomic pending-only claim + sync approved overtime to Attendance.overtimeMinutes
    const claimed = await prisma.overtimeRequest.updateMany({
      where: { id: req.params.id, tenantId, status: "pending" },
      data: {
        status,
        reviewedBy: callerUserId || null,
        reviewedAt: new Date(),
        reviewRemarks: reviewRemarks || null,
      },
    });
    if (claimed.count === 0) {
      return res.status(409).json({
        error: "Overtime request was already processed by another reviewer.",
        code: "ALREADY_DECIDED",
      });
    }

    if (status === "approved") {
      const otDateUtc = new Date(
        Date.UTC(
          new Date(existing.overtimeDate).getUTCFullYear(),
          new Date(existing.overtimeDate).getUTCMonth(),
          new Date(existing.overtimeDate).getUTCDate()
        )
      );
      const approvedOtMinutes = Math.round(Number(existing.hoursRequested || 0) * 60);
      const att = await prisma.attendance.findUnique({
        where: {
          tenantId_employeeId_date: { tenantId, employeeId: existing.employeeId, date: otDateUtc },
        },
      });
      if (att) {
        await prisma.attendance.update({
          where: { id: att.id },
          data: {
            overtimeMinutes: Math.max(Number(att.overtimeMinutes || 0), approvedOtMinutes),
            notes: [att.notes, `[Approved OT: ${existing.hoursRequested}h]`].filter(Boolean).join(" | "),
          },
        });
      } else {
        await prisma.attendance.create({
          data: {
            tenantId,
            employeeId: existing.employeeId,
            date: otDateUtc,
            status: "present",
            overtimeMinutes: approvedOtMinutes,
            notes: `[Approved OT: ${existing.hoursRequested}h]`,
            source: "OVERTIME_APPROVAL",
          },
        });
      }
    }

    const updated = await prisma.overtimeRequest.findFirst({ where: { id: req.params.id, tenantId } });

    if (existing.employee?.userId) {
      NotificationService.createNotification({
        tenantId,
        userId: existing.employee.userId,
        title: status === "approved" ? "Overtime Request Approved" : "Overtime Request Rejected",
        message:
          status === "approved"
            ? `Your overtime request (${existing.hoursRequested}h) has been approved.`
            : `Your overtime request (${existing.hoursRequested}h) was rejected${reviewRemarks ? `: ${reviewRemarks}` : "."}`,
        type: "ATTENDANCE",
        actionUrl: "/me/attendance",
      }).catch(() => {});
    }

    res.json(updated);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    res.status(500).json({ error: err.message });
  }
}

overtimeRouter.put("/:id/review", handleReviewOvertimeRequest);

// DELETE /api/overtime/:id
overtimeRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.overtimeRequest.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const isOwnPending = scope.selfEmpId === existing.employeeId && existing.status === "pending";
    if (!scope.isHrAdmin && !isOwnPending) {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators or the requester (while pending) can delete an overtime request.",
      });
    }

    await prisma.overtimeRequest.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/overtime/stats — summary counts within caller organizational scope
overtimeRouter.get("/stats", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const baseWhere: any = { tenantId };
    if (!scope.isHrAdmin) {
      baseWhere.employeeId = { in: scope.allowedEmployeeIds && scope.allowedEmployeeIds.length > 0 ? scope.allowedEmployeeIds : ["__NONE__"] };
    }

    const [total, pending, approved, rejected, hoursAgg] = await Promise.all([
      prisma.overtimeRequest.count({ where: baseWhere }),
      prisma.overtimeRequest.count({ where: { ...baseWhere, status: "pending" } }),
      prisma.overtimeRequest.count({ where: { ...baseWhere, status: "approved" } }),
      prisma.overtimeRequest.count({ where: { ...baseWhere, status: "rejected" } }),
      prisma.overtimeRequest.aggregate({
        where: { ...baseWhere, status: "approved" },
        _sum: { hoursRequested: true },
      }),
    ]);

    res.json({
      total,
      pending,
      approved,
      rejected,
      totalApprovedHours: hoursAgg._sum.hoursRequested || 0,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── WFH ROUTES ─────────────────────────────────────────────────────────────

wfhRouter.use(requireAuth, resolveTenantContext);

// GET /api/wfh
wfhRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "fromDate", 50);
    const { status, employeeId } = req.query;
    const where: any = { tenantId };

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    if (!scope.isHrAdmin) {
      // P4-HR02-011: Allow Reporting Managers to view self + direct reports (matching PUT /wfh/:id/review scope)
      if (!scope.allowedEmployeeIds || scope.allowedEmployeeIds.length === 0) {
        return res.json(formatPaginatedResponse([], 0, pagination));
      }
      if (employeeId && employeeId !== "all") {
        if (!scope.allowedEmployeeIds.includes(String(employeeId))) {
          return res.status(403).json({ error: "Forbidden: Requested employee is outside your organizational scope." });
        }
        where.employeeId = String(employeeId);
      } else {
        where.employeeId =
          scope.allowedEmployeeIds.length === 1
            ? scope.allowedEmployeeIds[0]
            : { in: scope.allowedEmployeeIds };
      }
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }

    if (status && status !== "all") where.status = String(status).trim().toLowerCase();

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { employee: { employeeCode: { contains: pagination.search } } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.wfhRequest.findMany({
        where,
        orderBy: { fromDate: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              position: true,
              department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.wfhRequest.count({ where }),
    ]);

    const data = rows.map((r: any) => ({
      ...r,
      employee: r.employee
        ? {
            ...r.employee,
            employeeId: r.employee.id,
          }
        : null,
    }));

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/wfh
wfhRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, reason } = req.body;
    const rawFrom = req.body?.fromDate ?? req.body?.startDate;
    const rawTo = req.body?.toDate ?? req.body?.endDate;
    if (!rawFrom || !rawTo) {
      return res.status(400).json({ error: "fromDate and toDate are required" });
    }

    const fromDt = new Date(rawFrom);
    const toDt = new Date(rawTo);
    if (Number.isNaN(fromDt.getTime()) || Number.isNaN(toDt.getTime())) {
      return res.status(400).json({ error: "Invalid fromDate or toDate format." });
    }
    const parsedFrom = new Date(Date.UTC(fromDt.getUTCFullYear(), fromDt.getUTCMonth(), fromDt.getUTCDate()));
    const parsedTo = new Date(Date.UTC(toDt.getUTCFullYear(), toDt.getUTCMonth(), toDt.getUTCDate()));
    if (parsedTo.getTime() < parsedFrom.getTime()) {
      return res.status(400).json({
        error: "toDate must be on or after fromDate.",
        code: "INVALID_DATE_RANGE",
      });
    }

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const callerUserId = (req.user as any)?.userId || (req.user as any)?.id;
    let targetEmployeeId = employeeId ? String(employeeId) : scope.selfEmpId;
    if (!scope.isHrAdmin && targetEmployeeId === callerUserId && scope.selfEmpId) {
      targetEmployeeId = scope.selfEmpId;
    }

    if (!targetEmployeeId) {
      return res.status(400).json({ error: "employeeId, fromDate, toDate are required" });
    }

    if (!scope.isHrAdmin) {
      if (!scope.allowedEmployeeIds || !scope.allowedEmployeeIds.includes(targetEmployeeId)) {
        return res.status(403).json({ error: "Forbidden: You cannot submit WFH requests for another employee." });
      }
    } else {
      const targetEmp = await prisma.employee.findFirst({
        where: { id: targetEmployeeId, tenantId },
        select: { id: true },
      });
      if (!targetEmp) {
        return res.status(404).json({ error: "Employee not found in this workspace." });
      }
    }

    // P4-HR02-011: Enforce month lock on all months spanned by [parsedFrom, parsedTo]
    const monthCursor = new Date(Date.UTC(parsedFrom.getUTCFullYear(), parsedFrom.getUTCMonth(), 1));
    const endMonth = new Date(Date.UTC(parsedTo.getUTCFullYear(), parsedTo.getUTCMonth(), 1));
    while (monthCursor <= endMonth) {
      await AttendanceService.assertMonthUnlocked(tenantId, new Date(monthCursor));
      monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1);
    }

    // P4-HR02-011: Block WFH requests overlapping an approved full-day leave
    const conflictingLeave = await prisma.leaveRequest.findFirst({
      where: {
        tenantId,
        employeeId: targetEmployeeId,
        status: "approved",
        halfDay: false,
        startDate: { lte: parsedTo },
        endDate: { gte: parsedFrom },
      },
      select: { id: true, startDate: true, endDate: true },
    });
    if (conflictingLeave) {
      return res.status(409).json({
        error: "WFH dates conflict with an already approved full-day leave request.",
        code: "APPROVED_LEAVE_CONFLICT",
      });
    }

    const record = await prisma.wfhRequest.create({
      data: {
        tenantId,
        employeeId: targetEmployeeId,
        fromDate: parsedFrom,
        toDate: parsedTo,
        reason: reason || null,
        status: "pending",
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    });

    res.status(201).json(record);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/wfh/:id/review
export async function handleReviewWfhRequest(req: AuthRequest, res: Response) {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const rawAction = String(req.body?.action || "").toLowerCase();
    const status =
      req.body?.status ||
      (rawAction === "approve" ? "approved" : rawAction === "reject" ? "rejected" : undefined);
    const reviewRemarks = req.body?.reviewRemarks ?? req.body?.remarks ?? null;
    if (!["approved", "rejected", "completed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const existing = await prisma.wfhRequest.findFirst({
      where: { id: req.params.id, tenantId },
      include: { employee: { select: { id: true, userId: true, managerId: true } } },
    });
    if (!existing) return res.status(404).json({ error: "WFH request not found" });

    // P4-HR02-011: Enforce strict status transition guards
    const expectedPrevStatus = status === "completed" ? "approved" : "pending";
    if (existing.status !== expectedPrevStatus) {
      return res.status(409).json({
        error:
          status === "completed"
            ? `Only approved WFH requests can be marked completed (current status: '${existing.status}').`
            : `WFH request has already been ${existing.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const callerUserId = (req.user as any)?.userId || (req.user as any)?.id;
    if (
      (scope.selfEmpId && existing.employeeId === scope.selfEmpId) ||
      (existing.employee?.userId && existing.employee.userId === callerUserId)
    ) {
      return res.status(403).json({
        error: "Forbidden: Self-approval of WFH requests is not permitted.",
        code: "SELF_APPROVAL_FORBIDDEN",
      });
    }

    const isDirectManager = Boolean(scope.selfEmpId && existing.employee?.managerId === scope.selfEmpId);
    if (!scope.isHrAdmin && !isDirectManager) {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators or the employee's reporting manager can review WFH requests.",
        code: "FORBIDDEN",
      });
    }

    const fromUtc = new Date(
      Date.UTC(
        new Date(existing.fromDate).getUTCFullYear(),
        new Date(existing.fromDate).getUTCMonth(),
        new Date(existing.fromDate).getUTCDate()
      )
    );
    const toUtc = new Date(
      Date.UTC(
        new Date(existing.toDate).getUTCFullYear(),
        new Date(existing.toDate).getUTCMonth(),
        new Date(existing.toDate).getUTCDate()
      )
    );

    if (status === "approved") {
      const mCursor = new Date(Date.UTC(fromUtc.getUTCFullYear(), fromUtc.getUTCMonth(), 1));
      const mEnd = new Date(Date.UTC(toUtc.getUTCFullYear(), toUtc.getUTCMonth(), 1));
      while (mCursor <= mEnd) {
        await AttendanceService.assertMonthUnlocked(tenantId, new Date(mCursor));
        mCursor.setUTCMonth(mCursor.getUTCMonth() + 1);
      }

      const conflictingLeave = await prisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId: existing.employeeId,
          status: "approved",
          halfDay: false,
          startDate: { lte: toUtc },
          endDate: { gte: fromUtc },
        },
        select: { id: true },
      });
      if (conflictingLeave) {
        return res.status(409).json({
          error: "Cannot approve WFH request that overlaps an approved full-day leave.",
          code: "APPROVED_LEAVE_CONFLICT",
        });
      }
    }

    const claimed = await prisma.wfhRequest.updateMany({
      where: { id: req.params.id, tenantId, status: expectedPrevStatus },
      data: {
        status,
        reviewedBy: callerUserId || null,
        reviewedAt: new Date(),
        reviewRemarks: reviewRemarks || null,
      },
    });
    if (claimed.count === 0) {
      return res.status(409).json({
        error: "WFH request was already processed by another reviewer.",
        code: "ALREADY_DECIDED",
      });
    }

    // P4-HR02-011: Sync approved WFH dates into Attendance ledger with valid enum `present` + `[WFH]` work mode note
    if (status === "approved") {
      const maxSyncDays = 31;
      let synced = 0;
      for (let ms = fromUtc.getTime(); ms <= toUtc.getTime() && synced < maxSyncDays; ms += 86_400_000) {
        const d = new Date(ms);
        const existingAtt = await prisma.attendance.findUnique({
          where: {
            tenantId_employeeId_date: { tenantId, employeeId: existing.employeeId, date: d },
          },
        });
        if (existingAtt?.status === "on_leave") continue;
        const wfhNote = `[WFH] Approved Work From Home${existing.reason ? `: ${existing.reason}` : ""}`;
        if (existingAtt) {
          const nextNotes = existingAtt.notes?.includes("[WFH]")
            ? existingAtt.notes
            : [existingAtt.notes, wfhNote].filter(Boolean).join(" | ");
          await prisma.attendance.update({
            where: { id: existingAtt.id },
            data: { notes: nextNotes },
          });
        } else {
          await prisma.attendance.create({
            data: {
              tenantId,
              employeeId: existing.employeeId,
              date: d,
              status: "present",
              notes: wfhNote,
              source: "WFH_APPROVAL",
            },
          });
        }
        synced++;
      }
    }

    const updated = await prisma.wfhRequest.findFirst({ where: { id: req.params.id, tenantId } });

    if (existing.employee?.userId) {
      NotificationService.createNotification({
        tenantId,
        userId: existing.employee.userId,
        title: `WFH Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message:
          status === "approved"
            ? "Your Work From Home request has been approved and synced to attendance."
            : status === "completed"
            ? "Your Work From Home period has been marked completed."
            : `Your Work From Home request was rejected${reviewRemarks ? `: ${reviewRemarks}` : "."}`,
        type: "ATTENDANCE",
        actionUrl: "/me/attendance",
      }).catch(() => {});
    }

    res.json(updated);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    res.status(500).json({ error: err.message });
  }
}

wfhRouter.put("/:id/review", handleReviewWfhRequest);

// DELETE /api/wfh/:id
wfhRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.wfhRequest.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const scope = await resolveOvertimeCallerScope(req, tenantId);
    const isOwnPending = scope.selfEmpId === existing.employeeId && existing.status === "pending";
    if (!scope.isHrAdmin && !isOwnPending) {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators or the requester (while pending) can delete a WFH request.",
      });
    }

    await prisma.wfhRequest.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PROMOTION ROUTES ────────────────────────────────────────────────────────

promotionRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowReads: true,
    allowedPermissions: ["hrm.lifecycle", "hrm.employees"],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to manage promotions.",
  })
);

// GET /api/promotions
promotionRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "promotionDate", 50);
    const { employeeId, promotionType } = req.query;
    const where: any = { tenantId };

    if (employeeId && employeeId !== "all") where.employeeId = String(employeeId);
    if (promotionType && promotionType !== "all") where.promotionType = String(promotionType);

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { newDesignation: { contains: pagination.search } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.promotionRecord.findMany({
        where,
        orderBy: { promotionDate: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true,
              position: true, department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.promotionRecord.count({ where }),
    ]);

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/promotions
promotionRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, promotionDate, newDesignation, previousDesignation,
      previousDepartment, newDepartment, previousSalary, newSalary, promotionType, remarks } = req.body;

    if (!employeeId || !promotionDate || !newDesignation) {
      return res.status(400).json({ error: "employeeId, promotionDate, newDesignation are required" });
    }

    const record = await prisma.promotionRecord.create({
      data: {
        tenantId, employeeId,
        promotionDate: new Date(promotionDate),
        newDesignation,
        previousDesignation: previousDesignation || null,
        previousDepartment: previousDepartment || null,
        newDepartment: newDepartment || null,
        previousSalary: previousSalary ? parseFloat(previousSalary) : null,
        newSalary: newSalary ? parseFloat(newSalary) : null,
        promotionType: promotionType || "promotion",
        remarks: remarks || null,
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    });

    res.status(201).json(record);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/promotions/:id
promotionRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.promotionRecord.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    await prisma.promotionRecord.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PROBATION ROUTES ────────────────────────────────────────────────────────

probationRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowReads: true,
    allowedPermissions: ["hrm.lifecycle", "hrm.employees"],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to manage probation records.",
  })
);

// GET /api/probation
probationRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "startDate", 50);
    const { status, employeeId } = req.query;
    const where: any = { tenantId };

    if (status && status !== "all") where.status = String(status);
    if (employeeId && employeeId !== "all") where.employeeId = String(employeeId);

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { employee: { employeeCode: { contains: pagination.search } } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.probationRecord.findMany({
        where,
        orderBy: { startDate: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true,
              position: true, department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.probationRecord.count({ where }),
    ]);

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/probation
probationRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, startDate, endDate, probationPeriodDays, remarks } = req.body;
    if (!employeeId || !startDate || !endDate) {
      return res.status(400).json({ error: "employeeId, startDate, endDate are required" });
    }

    const record = await prisma.probationRecord.create({
      data: {
        tenantId, employeeId,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        probationPeriodDays: parseInt(probationPeriodDays) || 90,
        remarks: remarks || null,
        status: "active",
      },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
    });

    res.status(201).json(record);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/probation/:id — update status
probationRouter.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.probationRecord.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const { status, performanceRating, remarks, extendedUntil } = req.body;

    const updated = await prisma.probationRecord.update({
      where: { id: req.params.id },
      data: {
        status: status || existing.status,
        performanceRating: performanceRating || existing.performanceRating,
        remarks: remarks || existing.remarks,
        extendedUntil: extendedUntil ? new Date(extendedUntil) : existing.extendedUntil,
        confirmedAt: status === "passed" ? new Date() : existing.confirmedAt,
      },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/probation/:id
probationRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.probationRecord.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    await prisma.probationRecord.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PROVIDENT FUND ROUTES ──────────────────────────────────────────────────

providentFundRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowedPermissions: ["hrm.payroll.manage", "hrm.benefits.manage", "finance.manage"],
    deniedMessage: "Forbidden: HR or Administrator privileges are required to access provident fund records.",
  })
);

// GET /api/provident-funds — list provident fund records
providentFundRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "createdAt", 50);
    const { status, pfType, employeeId } = req.query;
    const where: any = { tenantId };

    if (status && status !== "all") where.status = String(status);
    if (pfType && pfType !== "all") where.pfType = String(pfType);
    if (employeeId && employeeId !== "all") where.employeeId = String(employeeId);

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { employee: { employeeCode: { contains: pagination.search } } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.providentFundRecord.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              position: true,
              email: true,
              department: { select: { name: true } },
            },
          },
        },
      }),
      prisma.providentFundRecord.count({ where }),
    ]);

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/provident-funds/summary — metrics
providentFundRouter.get("/summary", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const [totalEnrolled, approved, pending, vpfCount] = await Promise.all([
      prisma.providentFundRecord.count({ where: { tenantId } }),
      prisma.providentFundRecord.count({ where: { tenantId, status: "Approved" } }),
      prisma.providentFundRecord.count({ where: { tenantId, status: "Pending" } }),
      prisma.providentFundRecord.count({ where: { tenantId, pfType: "Voluntary Provident Fund" } }),
    ]);

    res.json({
      totalEnrolled,
      approved,
      pending,
      vpfCount,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/provident-funds
providentFundRouter.post("/", requireRole("admin", "tenant_admin", "hr_admin"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      employeeId,
      pfType = "Employee Provident Fund",
      employeeSharePercent = 0,
      employeeShareAmount = 0,
      orgSharePercent = 0,
      orgShareAmount = 0,
      status = "Approved",
      description,
    } = req.body;

    if (!employeeId) {
      return res.status(400).json({ error: "employeeId is required" });
    }

    // Verify employee belongs to tenant
    const emp = await prisma.employee.findFirst({
      where: { id: employeeId, tenantId },
    });
    if (!emp) {
      return res.status(400).json({ error: "Selected employee does not exist in this organization." });
    }

    // Validate percentage and amount ranges
    const empPct = Number(employeeSharePercent);
    const orgPct = Number(orgSharePercent);
    const empAmt = Number(employeeShareAmount);
    const orgAmt = Number(orgShareAmount);

    if (isNaN(empPct) || empPct < 0 || empPct > 100) {
      return res.status(400).json({ error: "Employee share percent must be between 0% and 100%." });
    }
    if (isNaN(orgPct) || orgPct < 0 || orgPct > 100) {
      return res.status(400).json({ error: "Organization share percent must be between 0% and 100%." });
    }
    if (isNaN(empAmt) || empAmt < 0 || isNaN(orgAmt) || orgAmt < 0) {
      return res.status(400).json({ error: "Contribution amounts cannot be negative." });
    }

    const record = await prisma.providentFundRecord.create({
      data: {
        tenantId,
        employeeId,
        pfType,
        employeeSharePercent: empPct,
        employeeShareAmount: empAmt,
        orgSharePercent: orgPct,
        orgShareAmount: orgAmt,
        status,
        description: description || null,
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            position: true,
            email: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    res.status(201).json(record);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/provident-funds/:id
providentFundRouter.put("/:id", requireRole("admin", "tenant_admin", "hr_admin"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.providentFundRecord.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const {
      pfType,
      employeeSharePercent,
      employeeShareAmount,
      orgSharePercent,
      orgShareAmount,
      status,
      description,
    } = req.body;

    const empPct = employeeSharePercent !== undefined ? Number(employeeSharePercent) : Number(existing.employeeSharePercent);
    const orgPct = orgSharePercent !== undefined ? Number(orgSharePercent) : Number(existing.orgSharePercent);
    const empAmt = employeeShareAmount !== undefined ? Number(employeeShareAmount) : Number(existing.employeeShareAmount);
    const orgAmt = orgShareAmount !== undefined ? Number(orgShareAmount) : Number(existing.orgShareAmount);

    if (isNaN(empPct) || empPct < 0 || empPct > 100) {
      return res.status(400).json({ error: "Employee share percent must be between 0% and 100%." });
    }
    if (isNaN(orgPct) || orgPct < 0 || orgPct > 100) {
      return res.status(400).json({ error: "Organization share percent must be between 0% and 100%." });
    }
    if (isNaN(empAmt) || empAmt < 0 || isNaN(orgAmt) || orgAmt < 0) {
      return res.status(400).json({ error: "Contribution amounts cannot be negative." });
    }

    const updated = await prisma.providentFundRecord.update({
      where: { id: req.params.id },
      data: {
        pfType: pfType ?? existing.pfType,
        employeeSharePercent: empPct,
        employeeShareAmount: empAmt,
        orgSharePercent: orgPct,
        orgShareAmount: orgAmt,
        status: status ?? existing.status,
        description: description !== undefined ? description : existing.description,
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            position: true,
            email: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/provident-funds/:id
providentFundRouter.delete("/:id", requireRole("admin", "tenant_admin", "hr_admin"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.providentFundRecord.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    await prisma.providentFundRecord.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── BANNED IP ROUTES ───────────────────────────────────────────────────────

function requireFirewallWorkspaceAdmin(req: AuthRequest, res: Response, next: Function) {
  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const denied = Array.isArray(req.user.deniedPermissions) ? req.user.deniedPermissions : [];
  if (
    denied.length > 0 &&
    (matchesPermissionCode("system.firewall.manage", denied) ||
      matchesPermissionCode("tenant.security.manage", denied) ||
      matchesPermissionCode("tenant.settings.manage", denied))
  ) {
    return res.status(403).json({
      error: "Forbidden: Firewall management permission is explicitly denied for your account.",
      code: "RBAC_EXPLICIT_DENY",
    });
  }
  const roles = (req.user.roles || []).map((r) => String(r).toLowerCase().trim());
  const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  const perms = (req.user.permissions || []).map((p) => String(p).toLowerCase().trim());
  const isWorkspaceAdmin =
    roles.some((r) =>
      [
        "super_admin",
        "admin",
        "tenant_admin",
        "workspace_admin",
        "organization_admin",
        "company_admin",
        "owner",
      ].includes(r)
    ) ||
    [
      "superadmin",
      "admin",
      "administrator",
      "tenantadmin",
      "workspaceadmin",
      "organizationadmin",
      "companyadmin",
      "owner",
    ].includes(wsRole) ||
    perms.includes("*") ||
    perms.includes("system.firewall.manage") ||
    perms.includes("tenant.security.manage");

  if (!isWorkspaceAdmin) {
    return res.status(403).json({
      error: "Forbidden: Only Workspace Administrators can view or manage IP firewall rules.",
      code: "WORKSPACE_ADMIN_REQUIRED",
    });
  }
  return next();
}

function isWildcardOrSelfLockoutBan(req: AuthRequest, rule: string): { blocked: boolean; reason?: string } {
  const trimmed = rule.trim();
  // Block wildcard CIDR bans such as 0.0.0.0/0, ::/0, or any /0 prefix
  if (trimmed.includes("/")) {
    const [, prefixStr] = trimmed.split("/");
    if (Number.parseInt(prefixStr, 10) === 0) {
      return {
        blocked: true,
        reason: "Wildcard CIDR ranges (0.0.0.0/0 or ::/0) are blocked to prevent total workspace self-lockout.",
      };
    }
  }
  const rawCallerIp =
    String(req.headers["cf-connecting-ip"] || "").trim() ||
    String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    String(req.ip || req.socket?.remoteAddress || "").trim();
  const callerIp = normalizeIp(rawCallerIp);
  if (callerIp && matchIpOrCidr(callerIp, trimmed)) {
    return {
      blocked: true,
      reason: `Cannot ban your own current IP address (${callerIp}) to prevent self-lockout.`,
    };
  }
  return { blocked: false };
}

bannedIpRouter.use(requireAuth, resolveTenantContext, requireFirewallWorkspaceAdmin);

// GET /api/banned-ips
bannedIpRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "createdAt", 50);
    const where: any = { tenantId };

    if (pagination.search) {
      where.OR = [
        { ipAddress: { contains: pagination.search } },
        { reason: { contains: pagination.search } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.bannedIp.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      prisma.bannedIp.count({ where }),
    ]);

    res.json(formatPaginatedResponse(data, total, pagination));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/banned-ips
bannedIpRouter.post("/", requireRole("super_admin", "tenant_admin", "admin", "workspace_admin", "company_admin", "owner"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { ipAddress, reason } = req.body;
    if (!ipAddress || typeof ipAddress !== "string") {
      return res.status(400).json({ error: "ipAddress is required" });
    }

    const trimmedIp = ipAddress.trim();
    if (!isValidIpOrCidr(trimmedIp)) {
      return res.status(400).json({
        error: "Invalid IP address or CIDR range format (e.g. 192.168.1.1, 2001:db8::1, or 10.0.0.0/24).",
      });
    }

    const lockoutCheck = isWildcardOrSelfLockoutBan(req, trimmedIp);
    if (lockoutCheck.blocked) {
      return res.status(400).json({
        error: lockoutCheck.reason,
        code: "SELF_LOCKOUT_PREVENTED",
      });
    }

    const record = await prisma.bannedIp.upsert({
      where: { tenantId_ipAddress: { tenantId, ipAddress: trimmedIp } },
      update: { reason, isActive: true },
      create: { tenantId, ipAddress: trimmedIp, reason, isActive: true },
    });

    await writeSuperAuditLog(req, {
      action: "banned_ip.upsert",
      entityType: "BannedIp",
      entityId: record.id,
      tenantId,
      after: { ipAddress: record.ipAddress, reason: record.reason, isActive: record.isActive },
    });

    res.status(201).json(record);
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({
        error: "This IP address or CIDR range is already in the banned list.",
        code: "DUPLICATE_BANNED_IP",
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/banned-ips/:id
bannedIpRouter.put("/:id", requireRole("super_admin", "tenant_admin", "admin", "workspace_admin", "company_admin", "owner"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.bannedIp.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const { ipAddress, reason, isActive } = req.body;
    const nextIp = ipAddress !== undefined ? String(ipAddress).trim() : existing.ipAddress;
    const nextActive = isActive !== undefined ? Boolean(isActive) : existing.isActive;

    if (ipAddress !== undefined) {
      if (!isValidIpOrCidr(nextIp)) {
        return res.status(400).json({
          error: "Invalid IP address or CIDR range format.",
        });
      }
    }

    if (nextActive) {
      const lockoutCheck = isWildcardOrSelfLockoutBan(req, nextIp);
      if (lockoutCheck.blocked) {
        return res.status(400).json({
          error: lockoutCheck.reason,
          code: "SELF_LOCKOUT_PREVENTED",
        });
      }
    }

    const updated = await prisma.bannedIp.update({
      where: { id: req.params.id },
      data: {
        ipAddress: nextIp,
        reason: reason !== undefined ? reason : existing.reason,
        isActive: nextActive,
      },
    });

    await writeSuperAuditLog(req, {
      action: "banned_ip.update",
      entityType: "BannedIp",
      entityId: updated.id,
      tenantId,
      before: { ipAddress: existing.ipAddress, reason: existing.reason, isActive: existing.isActive },
      after: { ipAddress: updated.ipAddress, reason: updated.reason, isActive: updated.isActive },
    });

    res.json(updated);
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({
        error: "This IP address or CIDR range already exists in your banned IP list.",
        code: "DUPLICATE_BANNED_IP",
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/banned-ips/:id
bannedIpRouter.delete("/:id", requireRole("super_admin", "tenant_admin", "admin", "workspace_admin", "company_admin", "owner"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.bannedIp.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    await prisma.bannedIp.delete({ where: { id: req.params.id } });
    await writeSuperAuditLog(req, {
      action: "banned_ip.delete",
      entityType: "BannedIp",
      entityId: existing.id,
      tenantId,
      before: { ipAddress: existing.ipAddress, reason: existing.reason },
    });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── SYSTEM MAINTENANCE & CACHE ─────────────────────────────────────────────
// Public Maintenance Status Endpoint (accessible without authentication)
systemMaintenanceRouter.get("/maintenance-status", async (_req, res: Response) => {
  try {
    const config = await getPlatformMaintenanceConfig();
    const evaluation = evaluateMaintenanceStatus(config);
    return res.json({
      active: evaluation.isActive,
      scheduled: evaluation.isScheduled,
      status: evaluation.status,
      startTime: config.maintenanceStartTime || null,
      endTime: config.maintenanceEndTime || null,
      message: config.maintenanceNoticeMessage || null,
      timezone: config.defaultTimezone || "Asia/Kolkata",
      supportEmail: config.supportEmail || `support@${getBaseDomain()}`,
      retryAfterSeconds: evaluation.retryAfterSeconds,
    });
  } catch (err: any) {
    return res.json({
      active: false,
      scheduled: false,
      status: "operational",
      startTime: null,
      endTime: null,
      message: null,
      timezone: "Asia/Kolkata",
      supportEmail: `support@${getBaseDomain()}`,
      retryAfterSeconds: null,
    });
  }
});

systemMaintenanceRouter.use(requireAuth, superAuditMiddleware("system-maintenance"));

// GET /api/system/config — Safe, non-secret workspace/platform configuration for authenticated clients
systemMaintenanceRouter.get("/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || null;
    const [platformBranding, tenantBranding, platformPage] = await Promise.all([
      SettingsService.getGroup("PLATFORM", null, "branding").catch(() => null),
      tenantId ? SettingsService.getGroup("TENANT", tenantId, "branding").catch(() => null) : Promise.resolve(null),
      prisma.cmsPage.findUnique({ where: { slug: "system-platform-settings" }, select: { content: true } }).catch(() => null),
    ]);
    const pVals = platformBranding?.values || {};
    const tVals = tenantBranding?.values || {};
    const pageContent = (platformPage?.content as Record<string, any>) || {};
    const defaultCurrency =
      String(tVals["branding.default_currency"] || pageContent.defaultCurrency || "INR");
    const currencySymbol =
      String(pageContent.currencySymbol || (defaultCurrency === "USD" ? "$" : defaultCurrency === "EUR" ? "€" : "₹"));

    return res.json({
      success: true,
      appName: String(tVals["branding.app_name"] || pVals["branding.app_name"] || pageContent.appName || "MasterHRMS"),
      companyName: String(pageContent.companyName || "MasterHRMS"),
      defaultCurrency,
      currencySymbol,
      defaultTimezone: String(pageContent.defaultTimezone || "Asia/Kolkata"),
      primaryThemeColor: String(tVals["branding.primary_color"] || pVals["branding.primary_color"] || pageContent.primaryThemeColor || "#6C61FE"),
      supportEmail: String(pVals["branding.support_email"] || pageContent.supportEmail || `support@${getBaseDomain()}`),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load system configuration." });
  }
});

systemMaintenanceRouter.post("/clear-cache", requireRole("admin", "super_admin", "tenant_admin", "hr_admin"), async (req: AuthRequest, res: Response) => {
  try {
    const isSuper = req.user?.roles?.includes("super_admin");
    const tenantId = req.user?.tenantId;
    const { cacheType = "all" } = req.body;

    let evictedPool = false;
    const invalidatedCaches: string[] = [];

    if (tenantId && (cacheType === "runtime" || cacheType === "all")) {
      evictedPool = await TenantConnectionManager.getInstance().evictTenant(tenantId);
      invalidateAuthCache(undefined, tenantId);
      invalidateSubscriptionCache(tenantId);
      (workspacePolicySvc as any).invalidateWorkspacePolicyCache?.(tenantId);
      invalidatedCaches.push("tenant_auth", "tenant_subscription", "tenant_workspace_policy");
    }

    if (isSuper) {
      invalidateAuthCache();
      invalidateSubscriptionCache();
      invalidateMaintenanceCache();
      (workspacePolicySvc as any).invalidateWorkspacePolicyCache?.();
      (cmsRoutesMod as any).invalidateCmsAddonsCache?.();
      invalidatedCaches.push("platform_auth", "platform_subscription", "platform_maintenance", "platform_workspace_policy", "platform_cms_addons");
      // Restrict global V8 garbage collection strictly to Platform Super Admin
      if (global.gc) {
        global.gc();
        invalidatedCaches.push("v8_gc");
      }
      await writeSuperAuditLog(req, {
        action: "system.clear_cache",
        entityType: "SystemCache",
        entityId: "platform",
        after: { cacheType, invalidatedCaches },
      });
    }
    const memUsage = process.memoryUsage();

    res.json({
      success: true,
      scope: isSuper ? "platform" : "tenant",
      message: isSuper
        ? "Platform system caches flushed successfully."
        : `System cache cleared for workspace context (${tenantId}).`,
      clearedAt: new Date().toISOString(),
      cacheType,
      evictedConnectionPool: evictedPool,
      invalidatedCaches,
      memory: {
        heapUsedMb: Math.round((memUsage.heapUsed / 1024 / 1024) * 100) / 100,
        heapTotalMb: Math.round((memUsage.heapTotal / 1024 / 1024) * 100) / 100,
        rssMb: Math.round((memUsage.rss / 1024 / 1024) * 100) / 100,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CRON JOBS SCHEDULER & HEALTH ───────────────────────────────────────────

// ─── CRON JOBS SCHEDULER & HEALTH (PLATFORM SUPER ADMIN ONLY) ───────────────────

// GET /api/system/cronjobs
systemMaintenanceRouter.get("/cronjobs", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    let jobs = await prisma.systemCronJob.findMany({
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
    });

    if (jobs.length === 0) {
      const now = new Date();
      const in5 = new Date(now.getTime() + 5 * 60 * 1000);
      const in3 = new Date(now.getTime() + 3 * 60 * 1000);
      const in30 = new Date(now.getTime() + 30 * 60 * 1000);
      const inMidnight = new Date();
      inMidnight.setHours(24, 0, 0, 0);

      await prisma.systemCronJob.createMany({
        data: [
          {
            name: "Report Generation Cron",
            code: "report_generation_cron",
            schedule: "Every 5 minutes",
            cronExpression: "*/5 * * * *",
            nextRun: in5,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 420,
          },
          {
            name: "Job Expired Cron",
            code: "job_expired_cron",
            schedule: "Every 3 minutes",
            cronExpression: "*/3 * * * *",
            nextRun: in3,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 180,
          },
          {
            name: "Biometric Punch Auto-Sync",
            code: "biometric_punch_sync",
            schedule: "Every 30 minutes",
            cronExpression: "*/30 * * * *",
            nextRun: in30,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 890,
          },
          {
            name: "Leave Accrual & Rollover Engine",
            code: "leave_accrual_engine",
            schedule: "Daily at midnight",
            cronExpression: "0 0 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 1250,
          },
          {
            name: "Recurring Invoice Generation Engine",
            code: "recurring_invoice_generation_cron",
            schedule: "Daily at 01:00 AM",
            cronExpression: "0 1 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 650,
          },
          {
            name: "Subscription Expiry Reminders Scheduler",
            code: "subscription_expiry_reminders_cron",
            schedule: "Daily at 08:00 AM UTC",
            cronExpression: "0 8 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 380,
          },
          {
            name: "Document Expiry & Compliance Monitor",
            code: "document_expiry_monitor",
            schedule: "Daily at 02:00 AM UTC",
            cronExpression: "0 2 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 450,
          },
          {
            name: "Probation & Contract Expiry Monitor",
            code: "probation_contract_monitor",
            schedule: "Daily at 02:30 AM UTC",
            cronExpression: "30 2 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 420,
          },
          {
            name: "Reporting Manager Change Scheduler",
            code: "reporting_manager_change_monitor",
            schedule: "Daily at 02:45 AM UTC",
            cronExpression: "45 2 * * *",
            nextRun: inMidnight,
            lastRun: now,
            status: "running",
            lastStatus: "success",
            durationMs: 380,
          },
        ],
      });

      jobs = await prisma.systemCronJob.findMany({
        orderBy: { createdAt: "asc" },
        take: resolveSafeTake(req),
      });
    }

    res.json(jobs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function isValidCronExpression(expr: string): boolean {
  if (!expr || typeof expr !== "string") return false;
  const parts = expr.trim().split(/\s+/);
  return parts.length === 5;
}

// POST /api/system/cronjobs
systemMaintenanceRouter.post("/cronjobs", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, schedule, cronExpression = "*/5 * * * *" } = req.body;
    if (!name || !schedule) {
      return res.status(400).json({ error: "Name and Schedule are required." });
    }

    if (!isValidCronExpression(cronExpression)) {
      return res.status(400).json({ error: "Invalid cron expression. Expected standard 5-part POSIX format (e.g. '*/5 * * * *')." });
    }

    const code = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40) + "_" + Math.floor(100 + Math.random() * 900);
    const nextRun = new Date(Date.now() + 5 * 60 * 1000);

    const job = await prisma.systemCronJob.create({
      data: {
        name: name.trim(),
        code,
        schedule: schedule.trim(),
        cronExpression: cronExpression.trim(),
        nextRun,
        status: "running",
        lastStatus: "success",
      },
    });

    res.status(201).json({ success: true, job });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/system/cronjobs/:id
systemMaintenanceRouter.put("/cronjobs/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, schedule, cronExpression, status } = req.body;

    if (cronExpression !== undefined && !isValidCronExpression(cronExpression)) {
      return res.status(400).json({ error: "Invalid cron expression. Expected standard 5-part POSIX format." });
    }

    const updated = await prisma.systemCronJob.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(schedule && { schedule: schedule.trim() }),
        ...(cronExpression && { cronExpression: cronExpression.trim() }),
        ...(status && { status }),
      },
    });

    res.json({ success: true, job: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/system/cronjobs/:id/run
systemMaintenanceRouter.post("/cronjobs/:id/run", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.systemCronJob.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Cron job not found." });

    const startTime = Date.now();
    let executionError: string | null = null;
    let handlerMatched = true;

    // Dispatch background job handler with proper platform vs tenant isolation context
    if (existing.code.includes("biometric") || existing.code === "biometric_punch_sync") {
      try {
        await runBiometricAutoSync();
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else if (existing.code.includes("recurring") || existing.code === "recurring_invoice_generation_cron") {
      try {
        const procResult = await processDueRecurringInvoices();
        console.log(`[CRON] Processed recurring invoices:`, procResult);
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else if (existing.code.includes("subscription") || existing.code === "subscription_expiry_reminders_cron") {
      try {
        const remResult = await runSubscriptionExpiryRemindersCron();
        console.log(`[CRON] Processed subscription expiry reminders:`, remResult);
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else if (existing.code.includes("document_expiry") || existing.code === "document_expiry_monitor") {
      try {
        const docResult = await runDocumentExpiryCron();
        console.log(`[CRON] Processed document expiry monitoring:`, docResult);
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else if (existing.code.includes("probation_contract") || existing.code === "probation_contract_monitor") {
      try {
        const pcResult = await runProbationContractExpiryCron();
        console.log(`[CRON] Processed probation and contract expiry monitoring:`, pcResult);
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else if (existing.code.includes("reporting_manager") || existing.code === "reporting_manager_change_monitor") {
      try {
        const rmcResult = await runReportingManagerChangeScheduler();
        console.log(`[CRON] Processed reporting manager change scheduling:`, rmcResult);
      } catch (e: any) {
        executionError = e.message || "Execution failed";
      }
    } else {
      handlerMatched = false;
    }

    if (!handlerMatched) {
      return res.status(501).json({
        success: false,
        code: "UNMAPPED_CRON_JOB",
        error: `No server-side worker handler is registered for cron job code '${existing.code}'.`,
      });
    }

    const duration = Math.max(1, Date.now() - startTime);
    const now = new Date();
    const next = new Date(now.getTime() + 5 * 60 * 1000);

    const updated = await prisma.systemCronJob.update({
      where: { id },
      data: {
        lastRun: now,
        nextRun: next,
        durationMs: duration,
        lastStatus: executionError ? "failed" : "success",
        errorMessage: executionError,
      },
    });

    res.json({
      success: !executionError,
      message: executionError
        ? `Cron job '${existing.name}' executed with warning: ${executionError}`
        : `Cron job '${existing.name}' executed successfully in ${duration}ms.`,
      job: updated,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/system/cronjobs/run-subscription-reminders (Direct Super Admin invocation)
systemMaintenanceRouter.post("/cronjobs/run-subscription-reminders", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const result = await runSubscriptionExpiryRemindersCron();
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/system/cronjobs/run-document-expiry (Super Admin or Scheduled invocation)
systemMaintenanceRouter.post("/cronjobs/run-document-expiry", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.query.tenantId as string | undefined;
    const result = await runDocumentExpiryCron({ tenantId });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/system/cronjobs/run-probation-contract-expiry (Super Admin or Scheduled invocation)
systemMaintenanceRouter.post("/cronjobs/run-probation-contract-expiry", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.query.tenantId as string | undefined;
    const result = await runProbationContractExpiryCron({ tenantId });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/system/cronjobs/run-reporting-manager-changes (Super Admin or Scheduled invocation)
systemMaintenanceRouter.post("/cronjobs/run-reporting-manager-changes", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.query.tenantId as string | undefined;
    const result = await runReportingManagerChangeScheduler({ tenantId });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/system/cronjobs/:id
systemMaintenanceRouter.delete("/cronjobs/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.systemCronJob.delete({ where: { id } });
    res.json({ success: true, message: "Cron job removed." });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});


