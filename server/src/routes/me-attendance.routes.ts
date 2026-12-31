import { Router, Response } from "express";
import { rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { AttendanceService } from "../services/attendance.service";
import { AuditService } from "../services/audit.service";
import { enforceIdempotency } from "../middleware/idempotency.middleware";
import { requireNonAlumniActiveEmployee } from "./alumni-lms.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import {
  computeMonthlyAttendanceSummary,
  computeOvertimeHoursFromWindow,
  validateRegularizationWindow,
} from "../lib/attendance-request-helpers";

export const meAttendanceRouter = Router();

meAttendanceRouter.use(requireAuth, resolveTenantContext);

async function resolveMeTenantTimeZone(tenantId: string): Promise<string> {
  try {
    const setting = await rawPrisma.setting?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        key: { in: ["defaultTimezone", "system.defaultTimezone", "timezone"] },
      },
      select: { valueJson: true },
    });
    if (typeof setting?.valueJson === "string" && setting.valueJson.trim()) {
      return setting.valueJson.trim();
    }
  } catch {
    // fallback
  }
  return "Asia/Kolkata";
}

export function parseMeWallClockTime(
  dateYmd: string,
  timeVal?: string | null,
  timeZone: string = "Asia/Kolkata"
): Date | null {
  if (!timeVal) return null;
  const trimmed = String(timeVal).trim();
  if (!trimmed) return null;

  // FIX-084: Only trust `new Date(trimmed)` directly when an explicit ISO-8601 timezone offset
  // (`Z` or `±HH:MM`) is present. Legacy naive `YYYY-MM-DDTHH:mm:ss` strings without an offset
  // fall through to tenant-timezone wall-clock resolution instead of assuming UTC server time.
  if (trimmed.includes("T")) {
    if (/(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)) {
      const dt = new Date(trimmed);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const naiveMatch = /^(\d{4}-\d{2}-\d{2})T(\d{1,2}:\d{2})(?::(\d{2}))?/.exec(trimmed);
    if (naiveMatch) {
      return parseMeWallClockTime(naiveMatch[1], naiveMatch[2], timeZone);
    }
    const dt = new Date(trimmed);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const [y, m, d] = String(dateYmd).slice(0, 10).split("-").map(Number);
  const [hh, mm] = trimmed.split(":").map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  try {
    const guessUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date(guessUtcMs));
    const partNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const wallHour = partNum("hour") === 24 ? 0 : partNum("hour");
    const tzWallAsUtcMs = Date.UTC(
      partNum("year"),
      partNum("month") - 1,
      partNum("day"),
      wallHour,
      partNum("minute"),
      partNum("second")
    );
    return new Date(guessUtcMs - (tzWallAsUtcMs - guessUtcMs));
  } catch {
    return new Date(Date.UTC(y, m - 1, d, hh, mm, 0, 0) - 330 * 60_000);
  }
}

// Helper to get self employee
async function getSelfEmployee(req: AuthRequest) {
  const tenantId = req.tenantId!;
  const employee = await rawPrisma.employee.findFirst({
    where: { tenantId, userId: req.user!.userId },
    include: { branch: true, department: true, designation: true },
  });
  if (!employee) throw new Error("Employee profile not found for user");
  return employee;
}

// GET /api/v1/me/attendance/status (Today's active punch status & shift — M-P0-20 unified via AttendanceService.getTodayStatus)
meAttendanceRouter.get("/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const todayStatus = await AttendanceService.getTodayStatus(tenantId, employee.id, {
      departmentId: employee.departmentId,
      branchId: employee.branchId,
    });

    return res.json({
      isCheckedIn: todayStatus.isCheckedIn,
      checkInTime: todayStatus.checkInTime,
      checkOutTime: todayStatus.checkOutTime,
      elapsedSeconds: todayStatus.elapsedSeconds,
      status: todayStatus.status,
      punctualityStatus: todayStatus.punctualityStatus,
      timerColor: todayStatus.timerColor,
      graceMinutes: todayStatus.graceMinutes,
      graceUsedMinutes: todayStatus.graceUsedMinutes,
      effectiveShiftStartTime: todayStatus.effectiveShiftStartTime,
      approvedLeaveToday: todayStatus.approvedLeaveToday,
      checkInLocation: todayStatus.checkInLocation,
      checkOutLocation: todayStatus.checkOutLocation,
      shift: todayStatus.shift,
      policy: todayStatus.policy
        ? { name: todayStatus.policy.name, graceMinutes: todayStatus.policy.graceMinutes, version: todayStatus.policy.version }
        : null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function handleMeAttendancePunch(
  req: AuthRequest,
  res: Response,
  forcedType?: "check_in" | "check_out"
) {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const { type: bodyType, latitude, longitude, notes, verificationToken, faceToken, selfiePhotoUrl } = req.body || {};
    const type = forcedType || bodyType;

    if (!type || !["check_in", "check_out"].includes(type)) {
      return res.status(400).json({ error: "type must be 'check_in' or 'check_out'" });
    }

    // M-P0-11: Reject synthetic face-baseline:* verification tokens
    AttendanceService.assertValidBiometricToken(verificationToken || faceToken || selfiePhotoUrl || notes);

    const ipAddress = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";

    const result = await AttendanceService.recordPunch(tenantId, employee.id, {
      type,
      latitude: latitude ? Number(latitude) : undefined,
      longitude: longitude ? Number(longitude) : undefined,
      notes,
      verificationToken: verificationToken || faceToken || null,
      selfiePhotoUrl: selfiePhotoUrl || null,
      source: "WEB",
      ipAddress,
    });

    return res.json(result);
  } catch (err: any) {
    if (err.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 400;
    return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
}

// POST /api/v1/me/attendance/punch (Check-in / Check-out)
meAttendanceRouter.post(
  "/punch",
  requireNonAlumniActiveEmployee,
  enforceIdempotency,
  async (req: AuthRequest, res: Response) => handleMeAttendancePunch(req, res)
);

// POST /api/v1/me/attendance/check-in
meAttendanceRouter.post(
  "/check-in",
  requireNonAlumniActiveEmployee,
  enforceIdempotency,
  async (req: AuthRequest, res: Response) => handleMeAttendancePunch(req, res, "check_in")
);

// POST /api/v1/me/attendance/check-out
meAttendanceRouter.post(
  "/check-out",
  requireNonAlumniActiveEmployee,
  enforceIdempotency,
  async (req: AuthRequest, res: Response) => handleMeAttendancePunch(req, res, "check_out")
);

// GET /api/v1/me/attendance/records (Full multi-month/yearly history or specific month, newest-first)
meAttendanceRouter.get("/records", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const hasMonth = req.query.month !== undefined && String(req.query.month).trim() !== "";
    const hasYear = req.query.year !== undefined && String(req.query.year).trim() !== "";
    const scope = String(req.query.scope || "").toLowerCase();

    const where: any = {
      tenantId,
      employeeId: employee.id,
    };

    if (scope !== "all" && hasMonth && hasYear) {
      const month = parseInt(String(req.query.month), 10);
      const year = parseInt(String(req.query.year), 10);
      if (!Number.isNaN(month) && !Number.isNaN(year) && month >= 1 && month <= 12) {
        const start = new Date(Date.UTC(year, month - 1, 1));
        const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
        where.date = { gte: start, lte: end };
      }
    } else if (scope !== "all" && hasYear && !hasMonth) {
      const year = parseInt(String(req.query.year), 10);
      if (!Number.isNaN(year)) {
        const start = new Date(Date.UTC(year, 0, 1));
        const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        where.date = { gte: start, lte: end };
      }
    }

    const limitParam = parseInt(String(req.query.limit || "400"), 10);
    const take = Number.isNaN(limitParam) ? 400 : Math.min(Math.max(limitParam, 1), 1000);

    const records = await rawPrisma.attendance.findMany({
      where,
      orderBy: [{ date: "desc" }, { checkIn: "desc" }],
      take,
    });

    const summary = computeMonthlyAttendanceSummary(records as any);
    const availableYears = Array.from(
      new Set(
        records
          .map((r) => (r.date instanceof Date ? r.date.getUTCFullYear() : new Date(r.date).getUTCFullYear()))
          .filter((y) => !Number.isNaN(y))
      )
    ).sort((a, b) => b - a);

    return res.json({
      records,
      availableYears,
      summary,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/me/attendance/regularizations
meAttendanceRouter.get("/regularizations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);

    const items = await rawPrisma.attendanceRegularization.findMany({
      where: { tenantId, employeeId: employee.id },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(items);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/me/attendance/regularizations
meAttendanceRouter.post("/regularizations", requireNonAlumniActiveEmployee, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const { attendanceDate, proposedIn, proposedOut, reason } = req.body;

    const cleanDate = String(attendanceDate || "").trim().slice(0, 10);
    const cleanReason = String(reason || "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ error: "attendanceDate must be in YYYY-MM-DD format." });
    }
    if (cleanReason.length < 3 || cleanReason.length > 300) {
      return res.status(400).json({ error: "Reason must be between 3 and 300 characters." });
    }

    const date = new Date(`${cleanDate}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({ error: "Invalid attendance date." });
    }
    const tenantTz = await resolveMeTenantTimeZone(tenantId);
    const parsedIn = parseMeWallClockTime(cleanDate, proposedIn, tenantTz);
    const parsedOut = parseMeWallClockTime(cleanDate, proposedOut, tenantTz);

    const windowCheck = validateRegularizationWindow(parsedIn, parsedOut);
    if (windowCheck.ok === false) {
      return res.status(400).json({ error: windowCheck.error });
    }

    await AttendanceService.assertMonthUnlocked(tenantId, date);

    const reg = await rawPrisma.attendanceRegularization.create({
      data: {
        tenantId,
        employeeId: employee.id,
        attendanceDate: date,
        proposedIn: parsedIn,
        proposedOut: parsedOut,
        reason: cleanReason,
        status: "PENDING",
      },
    });
    return res.status(201).json(reg);
  } catch (err: any) {
    if (err.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/me/attendance/regularizations/:id/withdraw
meAttendanceRouter.post(
  "/regularizations/:id/withdraw",
  requireNonAlumniActiveEmployee,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenantId!;
      const employee = await getSelfEmployee(req);
      const id = String(req.params.id || "").trim();

      const existing = await rawPrisma.attendanceRegularization.findFirst({
        where: { id, tenantId, employeeId: employee.id },
      });
      if (!existing) {
        return res.status(404).json({ error: "Regularization request not found." });
      }
      if (String(existing.status || "").toUpperCase() !== "PENDING") {
        return res.status(400).json({ error: "Only pending regularization requests can be withdrawn." });
      }

      const updated = await rawPrisma.attendanceRegularization.update({
        where: { id: existing.id },
        data: {
          status: "WITHDRAWN",
          reviewComments: "Withdrawn by employee",
        },
      });
      return res.json({ success: true, data: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

// GET /api/v1/me/attendance/shifts
meAttendanceRouter.get("/shifts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 7));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 14));

    const [rosters, swaps] = await Promise.all([
      rawPrisma.shiftRoster.findMany({
        where: {
          tenantId,
          employeeId: employee.id,
          rosterDate: { gte: start, lte: end },
        },
        include: { shift: true },
        orderBy: { rosterDate: "asc" },
        take: resolveSafeTake(req),
      }),
      rawPrisma.shiftSwapRequest.findMany({
        where: {
          tenantId,
          OR: [{ requesterEmployeeId: employee.id }, { targetEmployeeId: employee.id }],
        },
        include: { requesterEmployee: true, targetEmployee: true },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
      }),
    ]);

    return res.json({ rosters, swaps });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/me/attendance/policies
meAttendanceRouter.get("/policies", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);

    const policy = await rawPrisma.attendancePolicy.findFirst({
      where: {
        tenantId,
        OR: [
          { departmentId: employee.departmentId },
          { branchId: employee.branchId },
          { isDefault: true },
        ],
      },
      orderBy: { isDefault: "asc" },
    });

    return res.json(policy || { name: "Standard Corporate Policy", graceMinutes: 15, halfDayHours: 4.0, fullDayHours: 8.0 });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/me/attendance/requests (Unified OT, WFH & Shift Swaps)
meAttendanceRouter.get("/requests", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);

    const [overtime, wfh, swaps] = await Promise.all([
      rawPrisma.overtimeRequest.findMany({
        where: { tenantId, employeeId: employee.id },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
      }),
      rawPrisma.wfhRequest.findMany({
        where: { tenantId, employeeId: employee.id },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
      }),
      rawPrisma.shiftSwapRequest.findMany({
        where: {
          tenantId,
          OR: [{ requesterEmployeeId: employee.id }, { targetEmployeeId: employee.id }],
        },
        include: {
          requesterEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          targetEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
      }),
    ]);

    return res.json({ overtime, wfh, swaps });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/me/attendance/requests (Submit OT, WFH, or Shift Swap)
meAttendanceRouter.post("/requests", requireNonAlumniActiveEmployee, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const {
      type,
      date,
      fromDate,
      toDate,
      shiftDate,
      swapDate,
      targetEmployeeId,
      hours,
      startTime,
      endTime,
      reason,
    } = req.body;
    const cleanReason = String(reason || "").trim();

    if (cleanReason.length < 3 || cleanReason.length > 300) {
      return res.status(400).json({ error: "Reason must be between 3 and 300 characters." });
    }

    if (type === "OVERTIME") {
      const cleanDate = String(date || "").trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return res.status(400).json({ error: "Overtime date must be in YYYY-MM-DD format." });
      }
      const otDate = new Date(`${cleanDate}T00:00:00.000Z`);
      if (Number.isNaN(otDate.getTime())) {
        return res.status(400).json({ error: "Invalid overtime date." });
      }

      let resolvedHours: number | null = null;
      if (startTime || endTime) {
        resolvedHours = computeOvertimeHoursFromWindow(startTime, endTime);
        if (resolvedHours === null) {
          return res.status(400).json({
            error: "Overtime end time must be strictly later than start time (HH:MM).",
          });
        }
      } else {
        const parsed = Number(hours);
        resolvedHours = Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
      }

      if (resolvedHours === null || resolvedHours < 0.25 || resolvedHours > 16) {
        return res.status(400).json({
          error: "Overtime hours must be between 0.25 and 16 hours.",
        });
      }

      const windowNote =
        startTime && endTime ? `[${String(startTime).trim()}–${String(endTime).trim()}] ` : "";
      const ot = await rawPrisma.overtimeRequest.create({
        data: {
          tenantId,
          employeeId: employee.id,
          overtimeDate: otDate,
          hoursRequested: resolvedHours,
          reason: `${windowNote}${cleanReason}`.slice(0, 300),
          status: "pending",
        },
      });
      return res.status(201).json(ot);
    } else if (type === "WFH") {
      const cleanFrom = String(fromDate || date || "").trim().slice(0, 10);
      const cleanTo = String(toDate || fromDate || date || "").trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(cleanTo)) {
        return res.status(400).json({ error: "WFH dates must be in YYYY-MM-DD format." });
      }
      const startDt = new Date(`${cleanFrom}T00:00:00.000Z`);
      const endDt = new Date(`${cleanTo}T00:00:00.000Z`);
      if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime()) || endDt < startDt) {
        return res.status(400).json({ error: "WFH end date must be on or after start date." });
      }

      const wfh = await rawPrisma.wfhRequest.create({
        data: {
          tenantId,
          employeeId: employee.id,
          fromDate: startDt,
          toDate: endDt,
          reason: cleanReason,
          status: "pending",
        },
      });
      return res.status(201).json(wfh);
    } else if (type === "SHIFT_SWAP") {
      const cleanShiftDate = String(shiftDate || swapDate || date || "").trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanShiftDate)) {
        return res.status(400).json({ error: "Shift swap date must be in YYYY-MM-DD format." });
      }
      const parsedShiftDate = new Date(`${cleanShiftDate}T00:00:00.000Z`);
      if (Number.isNaN(parsedShiftDate.getTime())) {
        return res.status(400).json({ error: "Invalid shift swap date." });
      }
      const cleanTargetId = String(targetEmployeeId || "").trim();
      if (!cleanTargetId) {
        return res.status(400).json({ error: "A target peer employee (targetEmployeeId) is required for shift swaps." });
      }
      if (cleanTargetId === employee.id) {
        return res.status(400).json({ error: "Cannot request a shift swap with yourself." });
      }
      const targetEmp = await rawPrisma.employee.findFirst({
        where: { id: cleanTargetId, tenantId },
        select: { id: true },
      });
      if (!targetEmp) {
        return res.status(404).json({ error: "Target peer employee not found in this workspace." });
      }

      const swap = await rawPrisma.shiftSwapRequest.create({
        data: {
          tenantId,
          requesterEmployeeId: employee.id,
          targetEmployeeId: targetEmp.id,
          shiftDate: parsedShiftDate,
          reason: cleanReason,
          status: "pending_peer",
        },
        include: {
          requesterEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          targetEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        },
      });
      return res.status(201).json(swap);
    }

    return res.status(400).json({ error: "Unknown request type" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/me/attendance/timesheets
meAttendanceRouter.get("/timesheets", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);

    const timesheets = await rawPrisma.timesheet.findMany({
      where: { tenantId, employeeId: employee.id },
      include: { project: true },
      orderBy: { date: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(timesheets);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/me/attendance/timesheets
meAttendanceRouter.post("/timesheets", requireNonAlumniActiveEmployee, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const { date, hours, description, projectId } = req.body;

    if (!date || !hours) {
      return res.status(400).json({ error: "date and hours are required" });
    }

    const tDate = new Date(date);
    tDate.setUTCHours(0, 0, 0, 0);

    await AttendanceService.assertMonthUnlocked(tenantId, tDate);

    const timesheet = await rawPrisma.timesheet.create({
      data: {
        tenantId,
        employeeId: employee.id,
        date: tDate,
        hours: Number(hours),
        description: description || null,
        projectId: projectId || null,
        status: "pending",
      },
    });
    return res.status(201).json(timesheet);
  } catch (err: any) {
    if (err.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/me/attendance/timesheets/:id (Self-cancel pending timesheet entry)
meAttendanceRouter.delete("/timesheets/:id", requireNonAlumniActiveEmployee, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const employee = await getSelfEmployee(req);
    const { id } = req.params;

    const existing = await rawPrisma.timesheet.findFirst({
      where: { id, tenantId, employeeId: employee.id },
    });
    if (!existing) {
      return res.status(404).json({ error: "Timesheet entry not found." });
    }
    if (String(existing.status || "").toLowerCase() !== "pending") {
      return res.status(403).json({
        error: "Only pending timesheet entries can be cancelled by employees.",
        code: "TIMESHEET_NOT_PENDING",
      });
    }

    await AttendanceService.assertMonthUnlocked(tenantId, existing.date);
    await rawPrisma.timesheet.delete({ where: { id: existing.id } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || employee.id,
      action: "ME_TIMESHEET_DELETE",
      entityType: "Timesheet",
      entityId: existing.id,
      oldState: { date: existing.date, hours: Number(existing.hours || 0), status: existing.status },
    }).catch(() => {});

    return res.json({ success: true, deletedId: existing.id, message: "Timesheet entry deleted." });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/me/attendance/daily-reports (M-P1-11: Dedicated Setting-backed daily reports without polluting /me/todo)
meAttendanceRouter.get("/daily-reports", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const userId = req.user!.userId;
    const employee = await getSelfEmployee(req);

    const [settingRows, legacyTodoRows] = await Promise.all([
      rawPrisma.setting?.findMany
        ? rawPrisma.setting
            .findMany({
              where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "daily_work_reports",
                key: { startsWith: `daily_report_${employee.id}_` },
              },
              orderBy: { updatedAt: "desc" },
              take: 60,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.workspaceTodo?.findMany
        ? rawPrisma.workspaceTodo
            .findMany({
              where: { tenantId, userId, tag: "daily_report" },
              orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
              take: 60,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const byDate = new Map<string, any>();

    for (const s of settingRows || []) {
      const val = (s.valueJson && typeof s.valueJson === "object" ? s.valueJson : null) as any;
      if (!val || !val.date) continue;
      byDate.set(String(val.date).slice(0, 10), {
        id: String(val.id || s.id),
        date: String(val.date).slice(0, 10),
        hours: Number(val.hours ?? 8),
        tasksCompleted: Number(val.tasksCompleted ?? 0),
        summary: String(val.summary || ""),
        blockers: String(val.blockers || ""),
        planForTomorrow: String(val.planForTomorrow || ""),
        status: val.status || "submitted",
        submittedAt: val.submittedAt || s.updatedAt?.toISOString?.() || new Date().toISOString(),
      });
    }

    for (const row of legacyTodoRows || []) {
      let parsed: any = {};
      try {
        parsed = row.description ? JSON.parse(row.description) : {};
      } catch {
        parsed = { summary: row.description || "" };
      }
      const rDate = String(
        parsed.date || (row.dueDate ? row.dueDate.toISOString().slice(0, 10) : row.createdAt.toISOString().slice(0, 10))
      ).slice(0, 10);
      if (!byDate.has(rDate)) {
        byDate.set(rDate, {
          id: row.id,
          date: rDate,
          hours: Number(parsed.hours ?? 8),
          tasksCompleted: Number(parsed.tasksCompleted ?? 0),
          summary: parsed.summary || row.title,
          blockers: parsed.blockers || "",
          planForTomorrow: parsed.planForTomorrow || "",
          status: parsed.status || (row.completed ? "submitted" : "draft"),
          submittedAt: parsed.submittedAt || row.updatedAt.toISOString(),
        });
      }
    }

    const reports = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
    return res.json({ success: true, data: reports });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load daily reports" });
  }
});

// POST /api/v1/me/attendance/daily-reports (M-P1-11: Persists cleanly without polluting workspaceTodo / /me/todo)
meAttendanceRouter.post("/daily-reports", requireNonAlumniActiveEmployee, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const userId = req.user!.userId;
    const employee = await getSelfEmployee(req);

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
    const key = `daily_report_${employee.id}_${reportDate}`;
    const submittedAt = new Date().toISOString();

    const payload = {
      id: key,
      employeeId: employee.id,
      userId,
      employeeName: `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.email,
      employeeEmail: employee.email,
      department: employee.department?.name || "Operations",
      date: reportDate,
      hours: Number(hours) || 0,
      tasksCompleted: Number(tasksCompleted) || 0,
      summary: String(summary).trim(),
      blockers: String(blockers || "").trim(),
      planForTomorrow: String(planForTomorrow || "").trim(),
      status: parsedStatus,
      submittedAt,
    };

    const saved = await rawPrisma.setting.upsert({
      where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key } },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "daily_work_reports",
        key,
        valueJson: payload as any,
        valueType: "json",
        updatedBy: userId,
      },
      update: {
        group: "daily_work_reports",
        valueJson: payload as any,
        valueType: "json",
        updatedBy: userId,
        version: { increment: 1 },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        ...payload,
        id: saved.id || payload.id,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save daily report" });
  }
});
