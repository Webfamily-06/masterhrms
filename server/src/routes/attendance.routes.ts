import { Router, Response } from "express";
import { AttendanceStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { broadcastToTenant } from "../socket";
import { resolveTenantId } from "../lib/tenant";
import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AttendanceService } from "../services/attendance.service";
import { LeaveService } from "../services/leave.service";
import { planAttendanceReconciliation } from "../lib/attendance-reconcile.helper";

export const attendanceRouter = Router();

// Enforce Request-Scoped Tenant Context on all attendance endpoints
attendanceRouter.use(requireAuth, resolveTenantContext);

function isElevatedAttendanceUser(req: AuthRequest): boolean {
  const perms = req.user?.permissions || [];
  return (
    LeaveService.isElevatedHrUser(req.user?.roles) ||
    perms.includes("*") ||
    perms.includes("hrm.attendance.manage")
  );
}

// GET /api/attendance (Stocky Rule 0: Universal Query Contract)
attendanceRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pagination = parsePaginationParams(req, "date", 50);
    const { date, employeeId, month, year, status } = req.query;
    const where: any = { tenantId };

    const isElevated = isElevatedAttendanceUser(req);
    if (!isElevated) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp) {
        return res.json(pagination.isPaginated ? formatPaginatedResponse([], 0, pagination) : []);
      }
      // @bounded-exception: internal-service-helper — Direct reports list must not be shifted by attendance pagination skip
      const directReports = await prisma.employee.findMany({
        where: { tenantId, managerId: selfEmp.id },
        select: { id: true },
        take: 500,
      });
      const allowedEmployeeIds = [selfEmp.id, ...directReports.map((d) => d.id)];
      if (employeeId && employeeId !== "all") {
        if (!allowedEmployeeIds.includes(String(employeeId))) {
          return res.status(403).json({ error: "Forbidden: You do not have access to this employee's attendance." });
        }
        where.employeeId = String(employeeId);
      } else {
        where.employeeId = allowedEmployeeIds.length === 1 ? selfEmp.id : { in: allowedEmployeeIds };
      }
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }

    if (status && status !== "all") {
      where.status = String(status).trim().toLowerCase();
    }

    if (date) {
      const parts = String(date).split("-");
      if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        where.date = new Date(Date.UTC(y, m, d));
      } else {
        where.date = new Date(String(date));
      }
    } else if (month) {
      const parts = String(month).split("-");
      if (parts.length >= 2) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const start = new Date(Date.UTC(y, m, 1));
        const end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
        where.date = { gte: start, lte: end };
      }
    }

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search } } },
        { employee: { lastName: { contains: pagination.search } } },
        { employee: { employeeCode: { contains: pagination.search } } },
        { notes: { contains: pagination.search } },
      ];
    }

    const sortField = ["date", "checkIn", "checkOut", "hours", "status"].includes(pagination.sortField)
      ? pagination.sortField
      : "date";

    const [total, records] = await Promise.all([
      prisma.attendance.count({ where }),
      prisma.attendance.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              position: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { [sortField]: pagination.sortType },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(records, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(records);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/attendance/summary (FN-009 Canonical Route Alias)
// Comprehensive attendance analytics, work hours & punctuality metrics
attendanceRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, month, year, date } = req.query;
    const where: any = { tenantId };

    const isElevated = isElevatedAttendanceUser(req);
    if (!isElevated) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp) {
        return res.json({
          success: true,
          totalDays: 0,
          presentCount: 0,
          lateCount: 0,
          halfDayCount: 0,
          absentCount: 0,
          totalWorkHours: 0,
          totalOvertimeHours: 0,
          averageDailyHours: 0,
          records: [],
        });
      }
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (employee) totals
      const directReports = await prisma.employee.findMany({
        where: { tenantId, managerId: selfEmp.id },
        select: { id: true },
      });
      const allowedEmployeeIds = [selfEmp.id, ...directReports.map((d) => d.id)];
      if (employeeId && employeeId !== "all") {
        if (!allowedEmployeeIds.includes(String(employeeId))) {
          return res.status(403).json({ error: "Forbidden: You do not have access to this employee's attendance summary." });
        }
        where.employeeId = String(employeeId);
      } else {
        where.employeeId = allowedEmployeeIds.length === 1 ? selfEmp.id : { in: allowedEmployeeIds };
      }
    } else if (employeeId && employeeId !== "all") {
      where.employeeId = String(employeeId);
    }

    if (date) {
      const parts = String(date).split("-");
      if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        where.date = new Date(Date.UTC(y, m, d));
      } else {
        where.date = new Date(String(date));
      }
    } else if (month) {
      const parts = String(month).split("-");
      if (parts.length >= 2) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const start = new Date(Date.UTC(y, m, 1));
        const end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
        where.date = { gte: start, lte: end };
      }
    } else if (year) {
      const y = parseInt(String(year), 10);
      const start = new Date(Date.UTC(y, 0, 1));
      const end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      where.date = { gte: start, lte: end };
    }

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (attendance) totals
    const records = await prisma.attendance.findMany({
      where,
      select: {
        id: true,
        date: true,
        checkIn: true,
        checkOut: true,
        status: true,
        hours: true,
        overtimeMinutes: true,
        lateMinutes: true,
        earlyOutMinutes: true,
        employeeId: true,
      },
      orderBy: { date: "asc" },
    });

    let presentCount = 0;
    let lateCount = 0;
    let halfDayCount = 0;
    let absentCount = 0;
    let totalWorkHours = 0;
    let totalOvertimeHours = 0;

    for (const r of records) {
      if (r.status === "present") presentCount++;
      else if (r.status === "late") lateCount++;
      else if (r.status === "half_day") halfDayCount++;
      else if (r.status === "absent") absentCount++;

      const h = Number(r.hours) || 0;
      totalWorkHours += h;
      totalOvertimeHours += (r.overtimeMinutes || 0) / 60;
    }

    const totalDays = records.length;
    const averageDailyHours = totalDays > 0 ? Number((totalWorkHours / totalDays).toFixed(2)) : 0;

    return res.json({
      success: true,
      totalDays,
      presentCount,
      lateCount,
      halfDayCount,
      absentCount,
      totalWorkHours: Number(totalWorkHours.toFixed(2)),
      totalOvertimeHours: Number(totalOvertimeHours.toFixed(2)),
      averageDailyHours,
      records,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate attendance summary." });
  }
});

function calculateHaversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth's radius in metres
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// POST /api/attendance (Manual Attendance Recording by HR / Admin)
attendanceRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    if (!isElevatedAttendanceUser(req)) {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators can manually record or override attendance.",
        code: "HR_ADMIN_REQUIRED",
      });
    }

    const { employeeId, date, checkIn, checkOut, totalHours, hours, status, notes, allowLeaveOverride } = req.body;
    if (!employeeId || !date) {
      return res.status(400).json({ error: "employeeId and date are required." });
    }

    const targetEmployee = await prisma.employee.findFirst({
      where: { id: String(employeeId), tenantId },
      select: { id: true },
    });
    if (!targetEmployee) {
      return res.status(404).json({ error: "Employee not found in this workspace." });
    }

    const attendanceDate = new Date(date);
    if (Number.isNaN(attendanceDate.getTime())) {
      return res.status(400).json({ error: "Invalid attendance date." });
    }
    attendanceDate.setUTCHours(0, 0, 0, 0);

    await AttendanceService.assertMonthUnlocked(tenantId, attendanceDate);

    const parsedIn = checkIn ? new Date(checkIn) : null;
    const parsedOut = checkOut ? new Date(checkOut) : null;
    if (parsedIn && Number.isNaN(parsedIn.getTime())) {
      return res.status(400).json({ error: "Invalid checkIn timestamp." });
    }
    if (parsedOut && Number.isNaN(parsedOut.getTime())) {
      return res.status(400).json({ error: "Invalid checkOut timestamp." });
    }
    if (parsedIn && parsedOut && parsedOut.getTime() <= parsedIn.getTime()) {
      return res.status(400).json({ error: "checkOut must be strictly after checkIn.", code: "INVALID_TIME_RANGE" });
    }

    let calculatedHours: number | null = null;
    if (totalHours !== undefined || hours !== undefined) {
      const numHours = Number(totalHours ?? hours);
      if (!Number.isFinite(numHours) || numHours < 0 || numHours > 24) {
        return res.status(400).json({ error: "hours must be a valid number between 0 and 24.", code: "INVALID_HOURS" });
      }
      calculatedHours = Math.round(numHours * 100) / 100;
    } else if (parsedIn && parsedOut) {
      calculatedHours = Math.round(((parsedOut.getTime() - parsedIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;
    }

    let attendanceStatus: any = status ? String(status).trim().toLowerCase() : "present";
    if (calculatedHours !== null && calculatedHours > 0 && calculatedHours < 4 && attendanceStatus === "present") {
      attendanceStatus = "half_day";
    }

    // P4-HR02-010: Block silently overwriting approved full-day leaves
    if (!allowLeaveOverride && attendanceStatus !== "on_leave") {
      const existingAtt = await prisma.attendance.findUnique({
        where: { tenantId_employeeId_date: { tenantId, employeeId: String(employeeId), date: attendanceDate } },
        select: { status: true },
      });
      const approvedFullLeave = await prisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId: String(employeeId),
          status: "approved",
          halfDay: false,
          startDate: { lte: attendanceDate },
          endDate: { gte: attendanceDate },
        },
        select: { id: true },
      });
      if (existingAtt?.status === "on_leave" || approvedFullLeave) {
        return res.status(409).json({
          error: "Cannot overwrite an approved full-day leave without reversing the leave or setting allowLeaveOverride.",
          code: "APPROVED_LEAVE_CONFLICT",
        });
      }
    }

    const attendance = await prisma.attendance.upsert({
      where: {
        tenantId_employeeId_date: {
          tenantId,
          employeeId,
          date: attendanceDate,
        },
      },
      create: {
        tenantId,
        employeeId,
        date: attendanceDate,
        checkIn: parsedIn,
        checkOut: parsedOut,
        hours: calculatedHours,
        status: attendanceStatus,
        notes: notes || null,
      },
      update: {
        checkIn: parsedIn ?? undefined,
        checkOut: parsedOut ?? undefined,
        hours: calculatedHours !== null ? calculatedHours : undefined,
        status: attendanceStatus,
        notes: notes || undefined,
      },
      include: {
        employee: {
          select: { firstName: true, lastName: true, employeeCode: true },
        },
      },
    });

    broadcastToTenant(tenantId, "attendance:updated", attendance);
    return res.status(201).json(attendance);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    console.error("[POST /api/attendance] error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/attendance/punch (Unified Mobile Geo-Fenced Punch Engine)
attendanceRouter.post("/punch", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      employeeId,
      type = "check_in",
      latitude,
      longitude,
      notes,
      deviceId,
      qrToken,
      verificationToken,
      selfiePhotoUrl,
      timestamp,
    } = req.body;
    let targetEmployeeId = employeeId;

    const isPrivileged = isElevatedAttendanceUser(req);

    const selfEmp = await prisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true, status: true },
    });

    if (!isPrivileged) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      if (employeeId && employeeId !== selfEmp.id) {
        return res.status(403).json({ error: "Forbidden: You can only punch attendance for yourself." });
      }
      targetEmployeeId = selfEmp.id;
    } else if (!targetEmployeeId) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      targetEmployeeId = selfEmp.id;
    }

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
    const ipAddress = rawIp.split(",")[0].trim();
    const result: any = await AttendanceService.recordPunch(tenantId, targetEmployeeId, {
      type: type === "check_out" ? "check_out" : "check_in",
      timestamp,
      latitude: latitude !== undefined && latitude !== null ? Number(latitude) : undefined,
      longitude: longitude !== undefined && longitude !== null ? Number(longitude) : undefined,
      notes,
      deviceId,
      qrToken: qrToken ?? null,
      verificationToken: verificationToken ?? null,
      selfiePhotoUrl: selfiePhotoUrl ?? null,
      source: "API",
      ipAddress,
    });

    const fullRecord = await prisma.attendance.findUnique({
      where: { id: result.record.id },
      include: { employee: true },
    });

    return res.json({
      success: true,
      action: result.action,
      attendance: fullRecord,
      geoFence: {
        valid: result.isGeoValid,
        distanceMeters: result.geoDistanceMeters ?? null,
      },
    });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({
      error: err.message || "Internal server error",
      ...(err?.code ? { code: err.code } : {}),
      ...(err?.violations ? { violations: err.violations } : {}),
    });
  }
});

// POST /api/attendance/check-in — P4-HR02-009: Delegates cleanly to AttendanceService.recordPunch()
attendanceRouter.post("/check-in", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, notes, latitude, longitude, qrToken, verificationToken, selfiePhotoUrl, deviceId, timestamp } = req.body || {};
    const isPrivileged = isElevatedAttendanceUser(req);
    const selfEmp = await prisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true, status: true },
    });

    let targetEmployeeId = employeeId;
    if (!isPrivileged) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      if (employeeId && employeeId !== selfEmp.id) {
        return res.status(403).json({ error: "Forbidden: You can only check in for yourself." });
      }
      targetEmployeeId = selfEmp.id;
    } else if (!targetEmployeeId) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      targetEmployeeId = selfEmp.id;
    }

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
    const ipAddress = rawIp.split(",")[0].trim();

    const result: any = await AttendanceService.recordPunch(tenantId, targetEmployeeId, {
      type: "check_in",
      timestamp,
      latitude: latitude !== undefined && latitude !== null ? Number(latitude) : undefined,
      longitude: longitude !== undefined && longitude !== null ? Number(longitude) : undefined,
      notes,
      deviceId,
      qrToken: qrToken ?? null,
      verificationToken: verificationToken ?? null,
      selfiePhotoUrl: selfiePhotoUrl ?? null,
      source: "WEB",
      ipAddress,
    });

    const attendance = await prisma.attendance.findUnique({
      where: { id: result.record.id },
      include: { employee: true },
    });

    const now = attendance?.checkIn ? new Date(attendance.checkIn) : new Date();
    broadcastToTenant(tenantId, "attendance:updated", attendance);
    broadcastToTenant(tenantId, "punch:new", {
      type: "check_in",
      employeeName: `${attendance?.employee?.firstName || ""} ${attendance?.employee?.lastName || ""}`.trim() || "Staff Member",
      time: now.toLocaleTimeString(),
      status: attendance?.status,
      timestamp: now.toISOString(),
    });

    return res.json(attendance || result.record);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({
      error: err.message || "Internal server error",
      ...(err?.code ? { code: err.code } : {}),
      ...(err?.violations ? { violations: err.violations } : {}),
    });
  }
});

// POST /api/attendance/check-out — P4-HR02-009: Delegates cleanly to AttendanceService.recordPunch()
attendanceRouter.post("/check-out", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, notes, latitude, longitude, qrToken, verificationToken, selfiePhotoUrl, deviceId, timestamp } = req.body || {};
    const isPrivileged = isElevatedAttendanceUser(req);
    const selfEmp = await prisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true, status: true },
    });

    let targetEmployeeId = employeeId;
    if (!isPrivileged) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      if (employeeId && employeeId !== selfEmp.id) {
        return res.status(403).json({ error: "Forbidden: You can only check out for yourself." });
      }
      targetEmployeeId = selfEmp.id;
    } else if (!targetEmployeeId) {
      if (!selfEmp) {
        return res.status(400).json({ error: "Employee record not found for current user." });
      }
      targetEmployeeId = selfEmp.id;
    }

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
    const ipAddress = rawIp.split(",")[0].trim();

    const result: any = await AttendanceService.recordPunch(tenantId, targetEmployeeId, {
      type: "check_out",
      timestamp,
      latitude: latitude !== undefined && latitude !== null ? Number(latitude) : undefined,
      longitude: longitude !== undefined && longitude !== null ? Number(longitude) : undefined,
      notes,
      deviceId,
      qrToken: qrToken ?? null,
      verificationToken: verificationToken ?? null,
      selfiePhotoUrl: selfiePhotoUrl ?? null,
      source: "WEB",
      ipAddress,
    });

    const attendance = await prisma.attendance.findUnique({
      where: { id: result.record.id },
      include: { employee: true },
    });

    const now = attendance?.checkOut ? new Date(attendance.checkOut) : new Date();
    broadcastToTenant(tenantId, "attendance:updated", attendance);
    broadcastToTenant(tenantId, "punch:new", {
      type: "check_out",
      employeeName: `${attendance?.employee?.firstName || ""} ${attendance?.employee?.lastName || ""}`.trim() || "Staff Member",
      time: now.toLocaleTimeString(),
      hours: attendance?.hours ? Number(attendance.hours) : 0,
      status: attendance?.status,
      timestamp: now.toISOString(),
    });

    return res.json(attendance || result.record);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({
      error: err.message || "Internal server error",
      ...(err?.code ? { code: err.code } : {}),
      ...(err?.violations ? { violations: err.violations } : {}),
    });
  }
});

// POST /api/attendance/regularize (Employee Attendance Regularization Request)
attendanceRouter.post("/regularize", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { employeeId, date, checkIn, checkOut, reason, allowLeaveOverride } = req.body;
    let targetEmployeeId = employeeId;
    const isAttAdmin = req.user?.roles?.some((r: string) =>
      ["super_admin", "tenant_admin", "hr_admin", "hr_manager", "admin", "Workspace Admin"].includes(r)
    );
    if (!isAttAdmin) {
      const ownEmp = await prisma.employee.findFirst({ where: { tenantId, userId: req.user!.userId } });
      if (!ownEmp || (employeeId && employeeId !== ownEmp.id)) {
        return res.status(403).json({ error: "Forbidden: You may only request regularization for yourself." });
      }
      targetEmployeeId = ownEmp.id;
    } else if (!targetEmployeeId) {
      const emp = await prisma.employee.findFirst({ where: { tenantId, userId: req.user!.userId } });
      if (!emp) return res.status(400).json({ error: "Employee record not found." });
      targetEmployeeId = emp.id;
    } else {
      const targetEmp = await prisma.employee.findFirst({ where: { id: String(targetEmployeeId), tenantId }, select: { id: true } });
      if (!targetEmp) return res.status(404).json({ error: "Employee not found in this workspace." });
    }

    if (!date) return res.status(400).json({ error: "Date is required." });

    const dateStr = String(date).slice(0, 10);
    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(targetDate.getTime())) return res.status(400).json({ error: "Invalid date format." });
    await AttendanceService.assertMonthUnlocked(tenantId, targetDate);

    const parseTime = (val: string | undefined, fallbackHm: string) => {
      const raw = val ? String(val).trim() : fallbackHm;
      if (raw.includes("T")) return new Date(raw);
      return new Date(`${dateStr}T${raw.length === 5 ? raw + ":00" : raw}Z`);
    };
    const cIn = parseTime(checkIn, "09:00:00");
    const cOut = parseTime(checkOut, "18:00:00");
    if (Number.isNaN(cIn.getTime()) || Number.isNaN(cOut.getTime())) {
      return res.status(400).json({ error: "Invalid checkIn or checkOut time." });
    }
    const diffMs = cOut.getTime() - cIn.getTime();
    if (diffMs <= 0) {
      return res.status(400).json({ error: "checkOut must be strictly after checkIn.", code: "INVALID_TIME_RANGE" });
    }
    const hours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

    if (!isAttAdmin) {
      if (typeof AttendanceService.assertRegularizationPolicyLimits === "function") {
        await AttendanceService.assertRegularizationPolicyLimits(tenantId, targetEmployeeId, targetDate, {
          skipForHrAdmin: false,
        });
      }
      const regRequest = await prisma.attendanceRegularization.create({
        data: {
          tenantId,
          employeeId: targetEmployeeId,
          attendanceDate: targetDate,
          proposedIn: cIn,
          proposedOut: cOut,
          reason: reason || "Attendance regularization request",
          status: "PENDING",
        },
      });
      return res.status(201).json({
        success: true,
        status: "PENDING",
        message: "Attendance regularization request submitted for approval.",
        regularization: regRequest,
      });
    }

    if (!allowLeaveOverride) {
      const existingAtt = await prisma.attendance.findUnique({
        where: { tenantId_employeeId_date: { tenantId, employeeId: targetEmployeeId, date: targetDate } },
        select: { status: true },
      });
      const approvedFullLeave = await prisma.leaveRequest.findFirst({
        where: {
          tenantId,
          employeeId: targetEmployeeId,
          status: "approved",
          halfDay: false,
          startDate: { lte: targetDate },
          endDate: { gte: targetDate },
        },
        select: { id: true },
      });
      if (existingAtt?.status === "on_leave" || approvedFullLeave) {
        return res.status(409).json({
          error: "Cannot overwrite an approved full-day leave without reversing the leave or passing allowLeaveOverride.",
          code: "APPROVED_LEAVE_CONFLICT",
        });
      }
    }

    const record = await prisma.attendance.upsert({
      where: {
        tenantId_employeeId_date: {
          tenantId,
          employeeId: targetEmployeeId,
          date: targetDate,
        },
      },
      create: {
        tenantId,
        employeeId: targetEmployeeId,
        date: targetDate,
        checkIn: cIn,
        checkOut: cOut,
        hours,
        status: "present",
        lateMinutes: 0,
        earlyOutMinutes: 0,
        overtimeMinutes: 0,
        notes: `[Regularization Request]: ${reason || "Manual attendance adjustment"}`,
      },
      update: {
        checkIn: cIn,
        checkOut: cOut,
        hours,
        status: "present",
        lateMinutes: 0,
        earlyOutMinutes: 0,
        overtimeMinutes: 0,
        notes: `[Regularized]: ${reason || "Manual attendance adjustment"}`,
      },
      include: { employee: true },
    });

    broadcastToTenant(tenantId, "attendance:updated", record);
    return res.json({ success: true, message: "Attendance regularized successfully.", record });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to regularize attendance.", ...(err?.code ? { code: err.code } : {}) });
  }
});

// POST /api/attendance/reconcile (Shift Roster vs Punch Auto-Reconciliation Engine)
attendanceRouter.post("/reconcile", requireAuth, async (req: AuthRequest, res: Response) => {
  const isReconcileAdmin = req.user?.roles?.some((r: string) =>
    [
      "super_admin",
      "tenant_admin",
      "workspace_admin",
      "company_admin",
      "owner",
      "hr_admin",
      "hr_manager",
      "admin",
      "Workspace Admin",
    ].includes(r)
  );
  if (!isReconcileAdmin) {
    return res.status(403).json({ error: "Forbidden: Only HR Administrators can trigger shift reconciliation." });
  }
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { date, startDate, endDate, departmentId } = req.body;

    const start = startDate ? new Date(startDate) : (date ? new Date(date) : new Date(Date.now() - 24 * 3600 * 1000));
    const end = endDate ? new Date(endDate) : (date ? new Date(date) : new Date());

    // P4-HR02-012: Use UTC calendar boundaries (never server-local getFullYear/getMonth/getDate)
    const startDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const endDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));

    // CA-15: Enforce period lock check on every month spanned by [startDay, endDay] before any mutations
    if (startDay <= endDay) {
      const checkedMonths = new Set<string>();
      const cursor = new Date(Date.UTC(startDay.getUTCFullYear(), startDay.getUTCMonth(), 1));
      const endMonthStart = new Date(Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), 1));
      while (cursor <= endMonthStart) {
        const key = `${cursor.getUTCFullYear()}-${cursor.getUTCMonth() + 1}`;
        if (!checkedMonths.has(key)) {
          checkedMonths.add(key);
          await AttendanceService.assertMonthUnlocked(tenantId, new Date(cursor));
        }
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }

    const empWhere: any = { tenantId, status: "active" };
    if (departmentId && departmentId !== "all") {
      empWhere.departmentId = String(departmentId);
    }

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (employee) totals
    const employees = await prisma.employee.findMany({
      where: empWhere,
      select: { id: true, branchId: true, departmentId: true },
    });

    const employeeIds = employees.map((e) => e.id);
    const endDayEnd = new Date(
      Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), endDay.getUTCDate(), 23, 59, 59, 999)
    );

    const [attendanceRows, leaveRows, rosterRows, holidays, policies, timeZone] =
      employeeIds.length === 0 || startDay > endDay
        ? [[], [], [], [], [], "Asia/Kolkata"]
        : await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (attendance) totals
            prisma.attendance.findMany({
              where: {
                tenantId,
                employeeId: { in: employeeIds },
                date: { gte: startDay, lte: endDayEnd },
              },
              select: {
                id: true,
                employeeId: true,
                date: true,
                status: true,
                checkIn: true,
                notes: true,
              },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (leaveRequest) totals
            prisma.leaveRequest.findMany({
              where: {
                tenantId,
                employeeId: { in: employeeIds },
                status: "approved",
                startDate: { lte: endDayEnd },
                endDate: { gte: startDay },
              },
              select: {
                employeeId: true,
                startDate: true,
                endDate: true,
                halfDay: true,
                days: true,
                leaveType: { select: { name: true } },
              },
            }),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (shiftRoster) totals
            prisma.shiftRoster.findMany({
              where: {
                tenantId,
                employeeId: { in: employeeIds },
                rosterDate: { gte: startDay, lte: endDayEnd },
              },
              select: {
                employeeId: true,
                rosterDate: true,
                status: true,
                shift: {
                  select: {
                    code: true,
                    name: true,
                    startTime: true,
                  },
                },
              },
            }),
            (prisma as any).holiday?.findMany
              ? prisma.holiday
                  .findMany({
                    where: { tenantId, status: "active", date: { gte: startDay, lte: endDayEnd } },
                    select: { date: true, name: true, type: true, status: true, branchIds: true },
                  })
                  .catch(() => [])
              : Promise.resolve([]),
            (prisma as any).attendancePolicy?.findMany
              ? prisma.attendancePolicy.findMany({ where: { tenantId } }).catch(() => [])
              : Promise.resolve([]),
            typeof AttendanceService.resolveTenantTimezone === "function"
              ? AttendanceService.resolveTenantTimezone(tenantId).catch(() => "Asia/Kolkata")
              : Promise.resolve("Asia/Kolkata"),
          ]);

    const defaultPolicy =
      (policies || []).find((p: any) => p.isDefault) || (policies || [])[0] || null;
    const employeePolicies = new Map<string, any>();
    for (const emp of employees) {
      const matched =
        (policies || []).find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && p.departmentId && emp.departmentId && p.departmentId === emp.departmentId) ||
        (policies || []).find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && !p.departmentId) ||
        (policies || []).find((p: any) => p.departmentId && emp.departmentId && p.departmentId === emp.departmentId && !p.branchId) ||
        defaultPolicy;
      if (matched) {
        employeePolicies.set(emp.id, {
          workingDays: matched.workingDays,
          saturdayPolicy: (matched as any).saturdayPolicy,
          graceMinutes: matched.graceMinutes,
        });
      }
    }

    // O(1) Map-based planning replacing nested per-row queries
    const plan = planAttendanceReconciliation({
      tenantId,
      startDay,
      endDay,
      employees,
      attendanceRows,
      leaveRows,
      rosterRows,
      holidays,
      policy: defaultPolicy
        ? {
            workingDays: defaultPolicy.workingDays,
            saturdayPolicy: (defaultPolicy as any).saturdayPolicy,
            graceMinutes: defaultPolicy.graceMinutes,
          }
        : null,
      employeePolicies,
      timeZone,
    });

    // Execute batched writes cleanly
    if (plan.creates.length > 0) {
      await prisma.attendance.createMany({
        data: plan.creates.map((c) => ({
          tenantId: c.tenantId,
          employeeId: c.employeeId,
          date: c.date,
          status: c.status as AttendanceStatus,
          notes: c.notes,
        })),
        skipDuplicates: true,
      });
    }

    if (plan.updates.length > 0) {
      const UPDATE_BATCH_SIZE = 10;
      for (let i = 0; i < plan.updates.length; i += UPDATE_BATCH_SIZE) {
        const chunk = plan.updates.slice(i, i + UPDATE_BATCH_SIZE);
        await Promise.all(
          chunk.map((u) =>
            prisma.attendance.update({
              where: { id: u.id },
              data: { status: u.status as AttendanceStatus, notes: u.notes },
            })
          )
        );
      }
    }

    const { totalEvaluated, markedAbsent, markedOnLeave, markedLate, alreadyPresent } = plan.metrics;

    broadcastToTenant(tenantId, "attendance:reconciled", {
      startDate: startDay.toISOString(),
      endDate: endDay.toISOString(),
      totalEvaluated,
      markedAbsent,
      markedOnLeave,
      markedLate,
    });

    return res.json({
      success: true,
      message: `Shift roster auto-reconciliation complete for ${employees.length} employees.`,
      metrics: {
        totalEvaluated,
        markedAbsent,
        markedOnLeave,
        markedLate,
        alreadyPresent,
      },
    });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    console.error("Attendance reconcile error:", err);
    return res.status(500).json({ error: err.message || "Failed to reconcile attendance." });
  }
});

// GET /api/attendance/daily-report — Daily Operations & Attendance Report
attendanceRouter.get("/daily-report", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { date, status, sort = "desc" } = req.query;

    const d = date ? new Date(String(date)) : new Date();
    const targetDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const nextDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));

    const where: any = {
      tenantId,
      date: { gte: targetDate, lt: nextDay },
    };

    const isElevated = isElevatedAttendanceUser(req);
    let scopedEmployeeWhere: any = {};
    if (!isElevated) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp) {
        return res.json({
          success: true,
          metrics: { totalPresent: 0, totalAbsent: 0, completedTasks: 0, pendingTasks: 0 },
          records: [],
          monthlyTrends: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
            (month) => ({ month, present: 0, absent: 0 })
          ),
        });
      }
      // @bounded-exception: export-report-statutory — Complete dataset required for GET /daily-report (employee) export/statutory accuracy
      const directReports = await prisma.employee.findMany({
        where: { tenantId, managerId: selfEmp.id },
        select: { id: true },
      });
      const allowedIds = [selfEmp.id, ...directReports.map((r) => r.id)];
      scopedEmployeeWhere = { employeeId: { in: allowedIds } };
      where.employeeId = { in: allowedIds };
    }

    if (status && status !== "all") {
      where.status = String(status);
    }

    const currentYear = targetDate.getUTCFullYear();
    const yearStart = new Date(Date.UTC(currentYear, 0, 1));
    const yearEnd = new Date(Date.UTC(currentYear, 11, 31, 23, 59, 59, 999));

    const [attendanceList, totalPresent, totalAbsent, completedTasks, pendingTasks, yearRecords] = await Promise.all([
      // @bounded-exception: export-report-statutory — Complete dataset required for GET /daily-report (attendance) export/statutory accuracy
      prisma.attendance.findMany({
        where,
        orderBy: { date: sort === "asc" ? "asc" : "desc" },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              position: true,
              email: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.attendance.count({
        where: {
          tenantId,
          ...scopedEmployeeWhere,
          date: { gte: targetDate, lt: nextDay },
          status: "present",
        },
      }),
      prisma.attendance.count({
        where: {
          tenantId,
          ...scopedEmployeeWhere,
          date: { gte: targetDate, lt: nextDay },
          status: "absent",
        },
      }),
      prisma.projectTask.count({
        where: {
          project: { tenantId },
          status: "completed",
        },
      }),
      prisma.projectTask.count({
        where: {
          project: { tenantId },
          status: { not: "completed" },
        },
      }),
      // @bounded-exception: export-report-statutory — Complete dataset required for GET /daily-report (attendance) export/statutory accuracy
      prisma.attendance.findMany({
        where: {
          tenantId,
          ...scopedEmployeeWhere,
          date: { gte: yearStart, lte: yearEnd },
          status: { in: ["present", "late", "absent"] },
        },
        select: { date: true, status: true },
      }),
    ]);

    // Format records for table (strictly dynamic, zero fake fallback employees)
    const records = attendanceList.map((a) => ({
      id: a.id,
      name: `${a.employee?.firstName || ""} ${a.employee?.lastName || ""}`.trim() || "Employee",
      email: a.employee?.email || "",
      department: a.employee?.department?.name || "Operations",
      position: a.employee?.position || "Staff",
      date: a.date.toISOString(),
      checkIn: a.checkIn?.toISOString() || null,
      checkOut: a.checkOut?.toISOString() || null,
      status: a.status,
      hours: a.hours ? Number(a.hours) : 0,
    }));

    // Dynamic 12-month trends computed from actual tenant attendance records
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const presentByMonth = new Array<number>(12).fill(0);
    const absentByMonth = new Array<number>(12).fill(0);
    for (const r of yearRecords) {
      const mIdx = new Date(r.date).getUTCMonth();
      if (r.status === "absent") absentByMonth[mIdx]++;
      else presentByMonth[mIdx]++;
    }
    const monthlyTrends = months.map((m, idx) => ({
      month: m,
      present: presentByMonth[idx],
      absent: absentByMonth[idx],
    }));

    return res.json({
      success: true,
      metrics: {
        totalPresent,
        totalAbsent,
        completedTasks,
        pendingTasks,
      },
      records,
      monthlyTrends,
    });
  } catch (err: any) {
    console.error("Daily report GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch daily report" });
  }
});

// GET /api/attendance/my-daily-reports — Employee personal daily work report log
attendanceRouter.get("/my-daily-reports", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const rows = await prisma.workspaceTodo.findMany({
      where: { tenantId, userId, tag: "daily_report" },
      orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
      take: 60,
    });

    const reports = rows.map((row) => {
      let parsed: any = {};
      try {
        parsed = row.description ? JSON.parse(row.description) : {};
      } catch {
        parsed = { summary: row.description || "" };
      }
      return {
        id: row.id,
        date: parsed.date || (row.dueDate ? row.dueDate.toISOString().slice(0, 10) : row.createdAt.toISOString().slice(0, 10)),
        hours: Number(parsed.hours ?? 8),
        tasksCompleted: Number(parsed.tasksCompleted ?? 0),
        summary: parsed.summary || row.title,
        blockers: parsed.blockers || "",
        planForTomorrow: parsed.planForTomorrow || "",
        status: parsed.status || (row.completed ? "submitted" : "draft"),
        submittedAt: parsed.submittedAt || row.updatedAt.toISOString(),
      };
    });

    return res.json({ success: true, data: reports });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load daily reports" });
  }
});

// POST /api/attendance/daily-report — Submit or save employee daily work report
attendanceRouter.post("/daily-report", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const {
      date,
      hours = 8,
      tasksCompleted = 0,
      summary,
      blockers = "",
      planForTomorrow = "",
      status = "submitted",
    } = req.body || {};

    if (!summary || !String(summary).trim()) {
      return res.status(400).json({ error: "Work summary is required." });
    }

    const reportDate = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const parsedStatus = status === "draft" ? "draft" : "submitted";
    const dueDate = new Date(`${reportDate}T00:00:00.000Z`);
    const payloadJson = JSON.stringify({
      date: reportDate,
      hours: Number(hours) || 0,
      tasksCompleted: Number(tasksCompleted) || 0,
      summary: String(summary).trim(),
      blockers: String(blockers || "").trim(),
      planForTomorrow: String(planForTomorrow || "").trim(),
      status: parsedStatus,
      submittedAt: new Date().toISOString(),
    });

    const created = await prisma.workspaceTodo.create({
      data: {
        tenantId,
        userId,
        title: `Daily Report (${reportDate})`.slice(0, 250),
        description: payloadJson,
        tag: "daily_report",
        priority: "medium",
        completed: parsedStatus === "submitted",
        dueDate: isNaN(dueDate.getTime()) ? new Date() : dueDate,
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: created.id,
        date: reportDate,
        hours: Number(hours) || 0,
        tasksCompleted: Number(tasksCompleted) || 0,
        summary: String(summary).trim(),
        blockers: String(blockers || "").trim(),
        planForTomorrow: String(planForTomorrow || "").trim(),
        status: parsedStatus,
        submittedAt: created.createdAt.toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save daily report" });
  }
});

