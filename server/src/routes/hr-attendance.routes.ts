import { Router, Response, NextFunction } from "express";
import { rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { parsePaginationParams, formatPaginatedResponse } from "../lib/pagination";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { AttendanceAutomationService } from "../services/attendance-automation.service";
import { AuditService } from "../services/audit.service";
import { NotificationService } from "../services/notification.service";
import { broadcastToTenant } from "../socket";
import { buildDataScopeFilter, DataScope } from "../lib/data-scope";
import { AttendanceExportService, AttendanceCycle } from "../services/attendance-export.service.js";
import { SandwichLeaveService } from "../services/sandwich-leave.service.js";
import { ContractLifecycleService } from "../services/contract-lifecycle.service.js";
import { LeaveService } from "../services/leave.service";
import { isWorkingDay, parseSaturdayPolicy } from "../lib/working-days";
import {
  createShiftSchema,
  updateShiftSchema,
  calculateShiftDurationMinutes,
} from "../schemas/shift.schema";

export const hrAttendanceRouter = Router();

hrAttendanceRouter.use(requireAuth, resolveTenantContext);

function isElevatedHrAttendanceAdmin(req: AuthRequest): boolean {
  const perms = req.user?.permissions || [];
  return (
    LeaveService.isElevatedHrUser(req.user?.roles) ||
    perms.includes("*") ||
    perms.includes("hrm.attendance.manage")
  );
}

async function resolveTenantTimeZone(tenantId: string): Promise<string> {
  try {
    const setting = await rawPrisma.setting?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        key: { in: ["defaultTimezone", "system.defaultTimezone", "timezone"] },
      },
      select: { valueJson: true },
    });
    const raw = setting?.valueJson;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
  } catch {
    // Fallback to IST
  }
  return "Asia/Kolkata";
}

/**
 * M-P1-10: Parse wall-clock "HH:mm" in the tenant's IANA timezone (default Asia/Kolkata)
 * into the exact UTC Date without shifting local wall-clock times by +5h30m.
 * Full ISO timestamps containing "T" are parsed directly.
 */
function parseWallClockTimeOnDate(
  dateYmd: string,
  timeVal?: string | null,
  timeZone: string = "Asia/Kolkata"
): Date | null {
  if (!timeVal) return null;
  const trimmed = String(timeVal).trim();
  if (!trimmed) return null;
  if (trimmed.includes("T")) {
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
    const offsetMs = tzWallAsUtcMs - guessUtcMs;
    return new Date(guessUtcMs - offsetMs);
  } catch {
    // Fallback for Asia/Kolkata (+05:30)
    return new Date(Date.UTC(y, m - 1, d, hh, mm, 0, 0) - 330 * 60_000);
  }
}

// Router-level RBAC guard:
// - Read-only reference metadata (/departments, /policies, /shifts, /month-lock) remains accessible to authenticated workspace users (e.g., Employee Edit & ESS display).
// - Administrative configuration & manual override mutations require elevated HR/Workspace Admin privileges (403 HR_ADMIN_REQUIRED).
// - Operational HR/Team views, approvals, and exports require either elevated HR/Admin OR Reporting Manager privileges (403 FORBIDDEN).
const READONLY_REFERENCE_PATHS = new Set(["/departments", "/policies", "/shifts", "/month-lock"]);
const ADMIN_MUTATION_PREFIXES = [
  "/records",
  "/month-lock",
  "/policies",
  "/shifts",
  "/devices",
  "/automation",
  "/settings",
];

hrAttendanceRouter.use(async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (req.method === "GET" && READONLY_REFERENCE_PATHS.has(req.path)) {
      return next();
    }

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    if (isHrAdmin) {
      return next();
    }

    // Non-GET administrative mutations on policies, shifts, rosters, month-locks, bulk/manual records, devices, automation
    const isShiftSwapAction = req.path.startsWith("/shifts/swaps/");
    if (
      req.method !== "GET" &&
      !isShiftSwapAction &&
      ADMIN_MUTATION_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`))
    ) {
      return res.status(403).json({
        error: "Forbidden: HR Administrator privileges are required for attendance configuration and overrides.",
        code: "HR_ADMIN_REQUIRED",
      });
    }

    // Check Reporting Manager status for team views & approval actions
    const tenantId = req.tenantId!;
    const callerEmp = await rawPrisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true },
    });
    const directReportCount = callerEmp
      ? await rawPrisma.employee.count({ where: { tenantId, managerId: callerEmp.id } })
      : 0;
    const isManager =
      Boolean(req.user?.roles?.some((r) => ["manager", "team_lead", "department_head"].includes(String(r).toLowerCase()))) ||
      directReportCount > 0;

    if (!isManager) {
      return res.status(403).json({
        error: "Forbidden: HR Administrator or Reporting Manager privileges are required.",
        code: "FORBIDDEN",
      });
    }

    (req as any).callerManagerEmployeeId = callerEmp?.id || null;
    return next();
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Authorization check failed" });
  }
});

async function assertNotSelfOrOutOfScopeApproval(
  req: AuthRequest,
  tenantId: string,
  targetEmployeeId: string
): Promise<{ ok: boolean; status?: number; error?: string; code?: string }> {
  const callerUserId = req.user!.userId;
  const targetEmp = await rawPrisma.employee.findFirst({
    where: { id: targetEmployeeId, tenantId },
    select: { id: true, userId: true, managerId: true },
  });
  if (!targetEmp) {
    return { ok: false, status: 404, error: "Target employee not found", code: "NOT_FOUND" };
  }
  const callerEmp = await rawPrisma.employee.findFirst({
    where: { tenantId, userId: callerUserId },
    select: { id: true },
  });
  if (targetEmp.userId === callerUserId || (callerEmp && callerEmp.id === targetEmp.id)) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden: Self-approval is not permitted.",
      code: "SELF_APPROVAL_FORBIDDEN",
    };
  }
  if (!isElevatedHrAttendanceAdmin(req)) {
    if (!callerEmp || targetEmp.managerId !== callerEmp.id) {
      return {
        ok: false,
        status: 403,
        error: "Forbidden: You can only review requests for your direct reports.",
        code: "EMPLOYEE_SCOPE_FORBIDDEN",
      };
    }
  }
  return { ok: true };
}

// GET /api/v1/hr/attendance/departments
hrAttendanceRouter.get("/departments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const departments = await rawPrisma.department.findMany({
      where: { tenantId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
      take: 500,
    });
    return res.json({ data: departments });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/records
hrAttendanceRouter.get("/records", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const pagination = parsePaginationParams(req, "date", 50);
    const { employeeId, branchId, departmentId, date, month, year, status } = req.query;

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json(formatPaginatedResponse([], 0, pagination));
    }

    const where: any = { tenantId };
    if (!isHrAdmin) {
      where.employee = { ...where.employee, managerId: callerManagerEmployeeId };
    }

    if (employeeId && employeeId !== "all") where.employeeId = String(employeeId);
    if (status && status !== "all") where.status = String(status).trim().toLowerCase();

    if (date) {
      const parts = String(date).split("-");
      if (parts.length === 3) {
        where.date = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
      } else {
        where.date = new Date(String(date));
      }
    } else if (month && year) {
      const y = parseInt(String(year), 10);
      const m = parseInt(String(month), 10) - 1;
      const start = new Date(Date.UTC(y, m, 1));
      const end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      where.date = { gte: start, lte: end };
    }

    if (branchId && branchId !== "all") {
      where.employee = { ...where.employee, branchId: String(branchId) };
    }
    if (departmentId && departmentId !== "all") {
      where.employee = { ...where.employee, departmentId: String(departmentId) };
    }

    if (pagination.search) {
      where.OR = [
        { employee: { firstName: { contains: pagination.search, mode: "insensitive" } } },
        { employee: { lastName: { contains: pagination.search, mode: "insensitive" } } },
        { employee: { employeeCode: { contains: pagination.search, mode: "insensitive" } } },
      ];
    }

    const [total, records] = await Promise.all([
      rawPrisma.attendance.count({ where }),
      rawPrisma.attendance.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              branch: { select: { id: true, name: true } },
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { date: pagination.sortType },
        skip: pagination.skip,
        take: pagination.limit,
      }),
    ]);

    const enriched = records.map((r: any) => ({
      ...r,
      ...AttendanceService.extractPunchLocations(r.notes),
    }));

    return res.json(formatPaginatedResponse(enriched, total, pagination));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list attendance records" });
  }
});

// GET /api/v1/hr/attendance/matrix
hrAttendanceRouter.get("/matrix", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
    const { employeeId, branchId, departmentId, search } = req.query;

    // Backward-compatible pagination (caps unbounded employee fan-out while preserving default page view)
    const rawPage = parseInt(String(req.query.page || "1"), 10);
    const rawLimit = parseInt(String(req.query.limit || "50"), 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 200) : 50;
    const skip = (page - 1) * limit;

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const endOfMonth = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));

    // Resolve employees (P4-HR02-005: scope reporting managers strictly to direct reports)
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json({
        year,
        month,
        daysInMonth,
        totalWorkingDays: 0,
        pagination: { page, limit, total: 0, totalPages: 1, hasMore: false },
        summary: {
          totalEmployees: 0,
          pageEmployees: 0,
          totalPresentDays: 0,
          totalLateDays: 0,
          totalHalfDays: 0,
          totalLeaveDays: 0,
          totalSandwichDays: 0,
          totalAbsentDays: 0,
          totalOvertimeHours: 0,
        },
        matrix: [],
      });
    }

    const empWhere: any = { tenantId, status: "active" };
    if (!isHrAdmin) {
      empWhere.managerId = callerManagerEmployeeId;
    }
    if (employeeId && employeeId !== "all") empWhere.id = String(employeeId);
    if (branchId && branchId !== "all") empWhere.branchId = String(branchId);
    if (departmentId && departmentId !== "all") empWhere.departmentId = String(departmentId);
    if (search) {
      empWhere.OR = [
        { firstName: { contains: String(search), mode: "insensitive" } },
        { lastName: { contains: String(search), mode: "insensitive" } },
        { employeeCode: { contains: String(search), mode: "insensitive" } },
      ];
    }

    // Wave 1: Count + paged employees + lightweight tenant-wide metadata in parallel
    const [totalEmployees, employees, attendancePolicies, holidays, sandwichSetting] = await Promise.all([
      rawPrisma.employee.count({ where: empWhere }),
      rawPrisma.employee.findMany({
        where: empWhere,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          branchId: true,
          departmentId: true,
          designation: { select: { name: true } },
          department: { select: { name: true } },
          branch: { select: { name: true } },
          user: {
            select: {
              profile: {
                select: {
                  avatarUrl: true,
                },
              },
            },
          },
        },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        skip,
        take: limit,
      }),
      rawPrisma.attendancePolicy.findMany({
        where: { tenantId },
        select: {
          branchId: true,
          departmentId: true,
          isDefault: true,
          workingDays: true,
          saturdayPolicy: true,
          graceMinutes: true,
          halfDayHours: true,
          fullDayHours: true,
          isOvertimeAllowed: true,
        },
        take: 500,
      }),
      rawPrisma.holiday.findMany({
        where: {
          tenantId,
          status: "active",
          date: { gte: startOfMonth, lte: endOfMonth },
        },
        select: {
          name: true,
          date: true,
          branchIds: true,
        },
        take: 500,
      }),
      SandwichLeaveService.getSandwichPolicySetting(tenantId),
    ]);

    const pagedEmployeeIds = employees.map((e) => e.id);
    // P4-HR02-004: Safe computed ceiling scoped strictly to pagedEmployeeIds * daysInMonth (prevents silent take: 500 truncation!)
    const maxDailyRows = Math.max(500, pagedEmployeeIds.length * daysInMonth + 50);

    // Wave 2: Fetch attendance/leaves/rosters strictly for the paged employee IDs with lean column selects
    const [attendanceRecords, approvedLeaves, shiftRosters] =
      pagedEmployeeIds.length === 0
        ? [[], [], []]
        : await Promise.all([
            rawPrisma.attendance.findMany({
              where: {
                tenantId,
                employeeId: { in: pagedEmployeeIds },
                date: { gte: startOfMonth, lte: endOfMonth },
              },
              select: {
                employeeId: true,
                date: true,
                status: true,
                hours: true,
                checkIn: true,
                checkOut: true,
                notes: true,
                lateMinutes: true,
                earlyOutMinutes: true,
                overtimeMinutes: true,
                source: true,
                checkInIp: true,
                checkOutIp: true,
              },
              orderBy: [{ employeeId: "asc" }, { date: "asc" }],
              take: maxDailyRows,
            }),
            rawPrisma.leaveRequest.findMany({
              where: {
                tenantId,
                employeeId: { in: pagedEmployeeIds },
                status: "approved",
                startDate: { lte: endOfMonth },
                endDate: { gte: startOfMonth },
              },
              select: {
                employeeId: true,
                startDate: true,
                endDate: true,
                leaveType: { select: { name: true } },
              },
              orderBy: [{ employeeId: "asc" }, { startDate: "asc" }],
              take: maxDailyRows,
            }),
            rawPrisma.shiftRoster.findMany({
              where: {
                tenantId,
                employeeId: { in: pagedEmployeeIds },
                rosterDate: { gte: startOfMonth, lte: endOfMonth },
              },
              select: {
                employeeId: true,
                rosterDate: true,
                status: true,
                shift: { select: { code: true } },
              },
              orderBy: [{ employeeId: "asc" }, { rosterDate: "asc" }],
              take: maxDailyRows,
            }),
          ]);

    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    // O(1) lookup map: `${empId}_${day}` -> attendance record
    const attendanceMap = new Map<string, any>();
    for (const r of attendanceRecords) {
      const d = new Date(r.date);
      const dayNum = d.getUTCDate();
      attendanceMap.set(`${r.employeeId}_${dayNum}`, r);
    }

    // O(1) lookup map for leaves: `${empId}_${day}` -> leave (clamped to current month bounds)
    const leaveMap = new Map<string, any>();
    for (const l of approvedLeaves) {
      const lStart = new Date(l.startDate);
      const lEnd = new Date(l.endDate);
      const clampedStart = lStart < startOfMonth ? 1 : lStart.getUTCDate();
      const clampedEnd = lEnd > endOfMonth ? daysInMonth : lEnd.getUTCDate();
      for (let day = clampedStart; day <= clampedEnd; day++) {
        const curDate = new Date(Date.UTC(year, month - 1, day));
        if (curDate >= lStart && curDate <= lEnd) {
          leaveMap.set(`${l.employeeId}_${day}`, l);
        }
      }
    }

    // O(1) lookup map for shift rosters: `${empId}_${day}` -> roster
    const rosterMap = new Map<string, any>();
    for (const sr of shiftRosters) {
      const d = new Date(sr.rosterDate);
      const dayNum = d.getUTCDate();
      rosterMap.set(`${sr.employeeId}_${dayNum}`, sr);
    }

    // O(1) lookup map for holidays by day-of-month
    const holidaysByDay = new Map<number, typeof holidays>();
    for (const h of holidays) {
      const hd = new Date(h.date);
      if (hd.getUTCFullYear() === year && hd.getUTCMonth() === month - 1) {
        const dNum = hd.getUTCDate();
        const list = holidaysByDay.get(dNum);
        if (list) list.push(h);
        else holidaysByDay.set(dNum, [h]);
      }
    }

    // Policy resolver per employee (branch/department match or fallback to default)
    const defaultPolicy = attendancePolicies.find((p) => p.isDefault) || attendancePolicies[0];
    const getEmployeePolicy = (emp: any) => {
      let policy = attendancePolicies.find(
        (p) => p.branchId === emp.branchId && p.departmentId === emp.departmentId
      );
      if (!policy && emp.branchId) {
        policy = attendancePolicies.find((p) => p.branchId === emp.branchId && !p.departmentId);
      }
      if (!policy && emp.departmentId) {
        policy = attendancePolicies.find((p) => !p.branchId && p.departmentId === emp.departmentId);
      }
      return (
        policy ||
        defaultPolicy || {
          workingDays: "Mon,Tue,Wed,Thu,Fri",
          graceMinutes: 15,
          halfDayHours: 4.0,
          fullDayHours: 8.0,
          isOvertimeAllowed: true,
        }
      );
    };

    // Check organization sandwich leave policy in bounded batches so we never exhaust the Prisma connection pool
    const sandwichMap = new Map<string, Set<string>>();
    if (sandwichSetting.sandwichRuleEnabled) {
      const BATCH_SIZE = 3;
      for (let i = 0; i < employees.length; i += BATCH_SIZE) {
        const batch = employees.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (emp) => {
            try {
              const sw = await SandwichLeaveService.evaluateEmployeeSandwichLeave(
                tenantId,
                emp.id,
                startOfMonth,
                endOfMonth,
                { sandwichRuleOverride: true }
              );
              if (sw.sandwichDates.length > 0) {
                sandwichMap.set(emp.id, new Set(sw.sandwichDates));
              }
            } catch {
              // fallback gracefully
            }
          })
        );
      }
    }

    const matrixRows = employees.map((emp) => {
      const empPolicy = getEmployeePolicy(emp);
      const workingDaysConfig = (empPolicy.workingDays || "Mon,Tue,Wed,Thu,Fri").toLowerCase();
      let empWorkingDays = 0;

      let presentCount = 0;
      let lateCount = 0;
      let halfDayCount = 0;
      let leaveCount = 0;
      let sandwichCount = 0;
      let absentCount = 0;
      let weeklyOffCount = 0;
      let holidayCount = 0;
      let totalHours = 0;
      let totalOvertimeMinutes = 0;

      const empSandwichDates = sandwichMap.get(emp.id);
      const days: any[] = [];

      for (let day = 1; day <= daysInMonth; day++) {
        const curDate = new Date(Date.UTC(year, month - 1, day));
        const dayOfWeek = dayNames[curDate.getUTCDay()];
        const isFuture = curDate > todayUtc;
        const isToday = curDate.getTime() === todayUtc.getTime();

        // Check if holiday applies to this employee via O(1) day bucket lookup
        const dayHolidays = holidaysByDay.get(day);
        const holiday = dayHolidays?.find((h) => {
          if (!h.branchIds || h.branchIds.length === 0) return true;
          return emp.branchId ? h.branchIds.includes(emp.branchId) : true;
        });

        // Check shift roster (P4-HR04-002: treat BOTH status === "weekly_off" AND shift.code === "OFF" as off)
        const roster = rosterMap.get(`${emp.id}_${day}`);
        let isDayWorking = false;

        if (roster) {
          const isRosterOff =
            String(roster.status || "").toLowerCase() === "weekly_off" ||
            String(roster.shift?.code || "").toUpperCase() === "OFF";
          isDayWorking = !isRosterOff;
        } else {
          const satPolicy = parseSaturdayPolicy((empPolicy as any)?.saturdayPolicy, empPolicy.workingDays);
          isDayWorking = isWorkingDay(curDate, empPolicy.workingDays || "Mon,Tue,Wed,Thu,Fri", satPolicy);
        }

        // Working day count excluding holidays
        if (isDayWorking && !holiday) {
          empWorkingDays++;
        }

        const record = attendanceMap.get(`${emp.id}_${day}`);
        const leave = leaveMap.get(`${emp.id}_${day}`);

        let statusCode = "NOT_ADDED";
        let displayLabel = "?";
        let hours = 0;
        let isLate = false;
        let isEarlyOut = false;
        let isOvertime = false;
        let checkIn: string | null = null;
        let checkOut: string | null = null;
        let notes = "";

        if (isFuture) {
          statusCode = "FUTURE";
          displayLabel = "-";
        } else if (record) {
          hours = record.hours ? Number(record.hours) : 0;
          totalHours += hours;
          checkIn = record.checkIn ? new Date(record.checkIn).toISOString() : null;
          checkOut = record.checkOut ? new Date(record.checkOut).toISOString() : null;
          notes = record.notes || "";
          isLate = !!(record.lateMinutes && record.lateMinutes > 0) || record.status === "late";
          isEarlyOut = !!(record.earlyOutMinutes && record.earlyOutMinutes > 0);
          isOvertime = !!(record.overtimeMinutes && record.overtimeMinutes > 0);
          if (record.overtimeMinutes) totalOvertimeMinutes += Number(record.overtimeMinutes);

          if (record.status === "present" || record.status === "late") {
            statusCode = "PRESENT";
            displayLabel = "P";
            presentCount++;
            if (isLate) lateCount++;
          } else if (record.status === "half_day") {
            statusCode = "HALF_DAY";
            displayLabel = "HD";
            halfDayCount++;
          } else if (record.status === "on_leave") {
            statusCode = "ON_LEAVE";
            displayLabel = "L";
            leaveCount++;
          } else if (record.status === "absent") {
            statusCode = "ABSENT";
            displayLabel = "A";
            absentCount++;
          } else {
            statusCode = "PRESENT";
            displayLabel = "P";
            presentCount++;
          }
        } else if (leave) {
          statusCode = "ON_LEAVE";
          displayLabel = "L";
          leaveCount++;
          notes = `Approved Leave: ${leave.leaveType?.name || "Leave"}`;
        } else if (empSandwichDates && empSandwichDates.has(curDate.toISOString().slice(0, 10))) {
          statusCode = "SANDWICH_LEAVE";
          displayLabel = "SL";
          sandwichCount++;
          leaveCount++;
          notes = "Sandwich Leave: Intervening non-working day bounded by approved leaves";
        } else if (holiday) {
          statusCode = "HOLIDAY";
          displayLabel = "H";
          holidayCount++;
          notes = `Holiday: ${holiday.name}`;
        } else if (!isDayWorking) {
          statusCode = "WEEKLY_OFF";
          displayLabel = "WO";
          weeklyOffCount++;
        } else if (isToday) {
          statusCode = "NOT_ADDED";
          displayLabel = "?";
        } else {
          // Elapsed working day without punch is Absent
          statusCode = "ABSENT";
          displayLabel = "A";
          absentCount++;
        }

        const locations = AttendanceService.extractPunchLocations(notes);

        days.push({
          day,
          date: curDate.toISOString().slice(0, 10),
          statusCode,
          displayLabel,
          hours,
          isLate,
          isEarlyOut,
          isOvertime,
          checkIn,
          checkOut,
          lateMinutes: record?.lateMinutes || 0,
          earlyOutMinutes: record?.earlyOutMinutes || 0,
          overtimeMinutes: record?.overtimeMinutes || 0,
          notes,
          source: record?.source || (leave ? "LEAVE" : holiday ? "HOLIDAY" : undefined),
          checkInIp: record?.checkInIp || null,
          checkOutIp: record?.checkOutIp || null,
          checkInLocation: locations.checkInLocation,
          checkOutLocation: locations.checkOutLocation,
        });
      }

      const totalActiveDays = presentCount + halfDayCount * 0.5;
      const attendancePercentage =
        empWorkingDays > 0 ? Math.round((totalActiveDays / empWorkingDays) * 100) : 100;

      return {
        employee: {
          id: emp.id,
          name: `${emp.firstName} ${emp.lastName}`.trim(),
          code: emp.employeeCode,
          designation: emp.designation?.name || "Staff",
          department: emp.department?.name || "General",
          branch: emp.branch?.name || "HQ",
          avatarUrl: (emp as any).user?.profile?.avatarUrl || null,
        },
        days,
        summary: {
          presentCount,
          lateCount,
          halfDayCount,
          leaveCount,
          sandwichLeaveCount: sandwichCount,
          absentCount,
          weeklyOffCount,
          holidayCount,
          totalHours: Math.round(totalHours * 10) / 10,
          totalOvertimeMinutes,
          attendancePercentage,
          totalActiveDays: Math.round(totalActiveDays * 10) / 10,
          totalWorkingDays: empWorkingDays,
          attendanceScore: `${Math.round(totalActiveDays * 10) / 10}/${empWorkingDays}`,
        },
      };
    });

    // Month totals
    const totalPresentDays = matrixRows.reduce((acc, r) => acc + r.summary.presentCount, 0);
    const totalLateDays = matrixRows.reduce((acc, r) => acc + r.summary.lateCount, 0);
    const totalHalfDays = matrixRows.reduce((acc, r) => acc + r.summary.halfDayCount, 0);
    const totalLeaveDays = matrixRows.reduce((acc, r) => acc + r.summary.leaveCount, 0);
    const totalSandwichDays = matrixRows.reduce((acc, r) => acc + r.summary.sandwichLeaveCount, 0);
    const totalAbsentDays = matrixRows.reduce((acc, r) => acc + r.summary.absentCount, 0);
    const totalOvertimeHours = Math.round(
      matrixRows.reduce((acc, r) => acc + r.summary.totalOvertimeMinutes, 0) / 60
    );
    const totalWorkingDays =
      matrixRows.length > 0 ? Math.max(...matrixRows.map((r) => r.summary.totalWorkingDays)) : 0;

    const totalPages = Math.max(1, Math.ceil(totalEmployees / limit));

    return res.json({
      year,
      month,
      daysInMonth,
      totalWorkingDays,
      pagination: {
        page,
        limit,
        total: totalEmployees,
        totalPages,
        hasMore: page * limit < totalEmployees,
      },
      summary: {
        totalEmployees,
        pageEmployees: employees.length,
        totalPresentDays,
        totalLateDays,
        totalHalfDays,
        totalLeaveDays,
        totalSandwichDays,
        totalAbsentDays,
        totalOvertimeHours,
      },
      matrix: matrixRows,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate attendance matrix" });
  }
});

// POST /api/v1/hr/attendance/records (Manual adjustments)
hrAttendanceRouter.post("/records", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { employeeId, date, checkIn, checkOut, status, hours, notes, allowLeaveOverride } = req.body;

    if (!employeeId || !date || !notes) {
      return res.status(400).json({ error: "employeeId, date, and notes (reason) are required." });
    }

    // P4-HR02-010: Fix NaN crash when hours is omitted or blank; reject negative/invalid hours
    let parsedHours: number | undefined = undefined;
    if (hours !== undefined && hours !== null && hours !== "") {
      const h = Number(hours);
      if (!Number.isFinite(h) || h < 0 || h > 24) {
        return res.status(400).json({
          error: "hours must be a valid number between 0 and 24.",
          code: "INVALID_HOURS",
        });
      }
      parsedHours = h;
    }

    // Contract boundary validation
    const boundary = await ContractLifecycleService.validateAttendanceContractBoundary({
      tenantId,
      employeeId,
      date,
    });
    if (!boundary.allowed) {
      return res.status(400).json({ error: boundary.reason });
    }

    const record = await AttendanceService.adjustAttendance(
      tenantId,
      {
        employeeId,
        date,
        checkIn,
        checkOut,
        status: status ? (String(status).trim().toLowerCase() as any) : undefined,
        hours: parsedHours,
        notes,
        allowLeaveOverride: Boolean(allowLeaveOverride),
      },
      req.user!.userId
    );

    return res.status(201).json(record);
  } catch (err: any) {
    if (err.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({ error: err.message || "Failed to adjust attendance", ...(err?.code ? { code: err.code } : {}) });
  }
});

// POST /api/v1/hr/attendance/records/bulk (Bulk Attendance Entry)
hrAttendanceRouter.post("/records/bulk", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const {
      employeeIds,
      date,
      checkIn,
      checkOut,
      status = "present",
      hours,
      breakMinutes,
      notes,
      overwriteExisting = true,
    } = req.body;

    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ error: "employeeIds must be a non-empty array of employee IDs." });
    }
    if (!date) {
      return res.status(400).json({ error: "date is required." });
    }
    if (!notes) {
      return res.status(400).json({ error: "notes (reason) is required for audit compliance." });
    }

    const targetDate = new Date(date);
    if (Number.isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: "Invalid date format.", code: "INVALID_DATE" });
    }
    targetDate.setUTCHours(0, 0, 0, 0);

    // Verify month is unlocked
    await AttendanceService.assertMonthUnlocked(tenantId, targetDate);

    // Validate employees belong to tenant (deduplicated)
    const uniqueEmpIds = Array.from(new Set(employeeIds.map(String).filter(Boolean)));
    const validEmployees = await rawPrisma.employee.findMany({
      where: {
        id: { in: uniqueEmpIds },
        tenantId,
      },
      select: { id: true, firstName: true, lastName: true, employeeCode: true },
      take: 500,
    });

    if (validEmployees.length === 0) {
      return res.status(404).json({ error: "No valid employees found for tenant.", invalidEmployeeIds: uniqueEmpIds });
    }
    const validEmpIdSet = new Set(validEmployees.map((e) => e.id));
    const invalidEmployeeIds = uniqueEmpIds.filter((id) => !validEmpIdSet.has(id));

    // Validate contract boundaries across employees
    for (const emp of validEmployees) {
      const boundary = await ContractLifecycleService.validateAttendanceContractBoundary({
        tenantId,
        employeeId: emp.id,
        date: targetDate,
      });
      if (!boundary.allowed) {
        return res.status(400).json({
          error: `Contract boundary violation for employee ${emp.employeeCode} (${emp.firstName} ${emp.lastName}): ${boundary.reason}`,
        });
      }
    }

    // P4-HR02-010: Parse bulk wall-clock timestamps in tenant TZ (not server-local TZ), validate time range & hours
    const tenantTz = await resolveTenantTimeZone(tenantId);
    const dateYmd = String(date).slice(0, 10);
    const inTime = checkIn ? parseWallClockTimeOnDate(dateYmd, String(checkIn), tenantTz) : null;
    const outTime = checkOut ? parseWallClockTimeOnDate(dateYmd, String(checkOut), tenantTz) : null;

    if (inTime && outTime && outTime.getTime() <= inTime.getTime()) {
      return res.status(400).json({
        error: "checkOut time must be strictly after checkIn time.",
        code: "INVALID_TIME_RANGE",
      });
    }

    let computedHours: number | null = null;
    if (hours !== undefined && hours !== null && hours !== "") {
      const h = Number(hours);
      if (!Number.isFinite(h) || h < 0 || h > 24) {
        return res.status(400).json({ error: "hours must be a valid number between 0 and 24.", code: "INVALID_HOURS" });
      }
      computedHours = Math.round(h * 100) / 100;
    } else if (inTime && outTime) {
      const diffMs = outTime.getTime() - inTime.getTime();
      const breakMs = (breakMinutes !== undefined ? Number(breakMinutes) : 60) * 60 * 1000;
      computedHours = Math.max(0, Math.round(((diffMs - breakMs) / (1000 * 60 * 60)) * 10) / 10);
    }

    const allowLeaveOverride = Boolean(req.body?.allowLeaveOverride);
    const normalizedStatus = String(status || "present").trim().toLowerCase() as any;

    const results = await rawPrisma.$transaction(async (tx) => {
      const outcome: any[] = [];
      for (const emp of validEmployees) {
        const existing = await tx.attendance.findUnique({
          where: {
            tenantId_employeeId_date: {
              tenantId,
              employeeId: emp.id,
              date: targetDate,
            },
          },
        });

        if (existing && !overwriteExisting) {
          outcome.push({
            employeeId: emp.id,
            employeeCode: emp.employeeCode,
            name: `${emp.firstName} ${emp.lastName}`.trim(),
            status: "skipped",
            reason: "Record already exists and overwriteExisting is false",
          });
          continue;
        }

        // P4-HR02-010: Skip approved full-day leaves instead of silently overwriting
        if (!allowLeaveOverride && normalizedStatus !== "on_leave") {
          const approvedFullLeave = await tx.leaveRequest.findFirst({
            where: {
              tenantId,
              employeeId: emp.id,
              status: "approved",
              halfDay: false,
              startDate: { lte: targetDate },
              endDate: { gte: targetDate },
            },
            select: { id: true },
          });
          if (existing?.status === "on_leave" || approvedFullLeave) {
            outcome.push({
              employeeId: emp.id,
              employeeCode: emp.employeeCode,
              name: `${emp.firstName} ${emp.lastName}`.trim(),
              status: "skipped",
              reason: "Employee is on approved leave for this date (leave protected)",
            });
            continue;
          }
        }

        const upserted = await tx.attendance.upsert({
          where: {
            tenantId_employeeId_date: {
              tenantId,
              employeeId: emp.id,
              date: targetDate,
            },
          },
          create: {
            tenantId,
            employeeId: emp.id,
            date: targetDate,
            checkIn: inTime,
            checkOut: outTime,
            status: normalizedStatus,
            hours: computedHours,
            notes,
            source: "MANUAL",
          },
          update: {
            checkIn: inTime !== null ? inTime : undefined,
            checkOut: outTime !== null ? outTime : undefined,
            status: normalizedStatus,
            hours: computedHours !== null ? computedHours : undefined,
            notes,
            source: "MANUAL",
          },
        });

        outcome.push({
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          name: `${emp.firstName} ${emp.lastName}`.trim(),
          status: "success",
          recordId: upserted.id,
        });
      }

      // Batch Audit Log
      await AuditService.logAudit(
        {
          tenantId,
          userId: req.user!.userId,
          action: "ATTENDANCE_BULK_ADJUSTMENT",
          entityType: "Attendance",
          entityId: tenantId,
          afterState: {
            totalRequested: employeeIds.length,
            succeeded: outcome.filter((o) => o.status === "success").length,
            date: targetDate.toISOString(),
            status,
            notes,
          },
        },
        tx
      );

      return outcome;
    });

    const succeeded = results.filter((r) => r.status === "success").length;
    const skipped = results.filter((r) => r.status === "skipped").length;
    const failed = invalidEmployeeIds.length;
    const isPartial = failed > 0;

    broadcastToTenant(tenantId, "attendance.bulk_updated", {
      date: targetDate.toISOString(),
      succeeded,
    });

    return res.status(isPartial ? 207 : 201).json({
      success: !isPartial,
      partial: isPartial,
      totalRequested: uniqueEmpIds.length,
      succeeded,
      skipped,
      failed,
      invalidEmployeeIds: invalidEmployeeIds.length > 0 ? invalidEmployeeIds : undefined,
      results,
    });
  } catch (err: any) {
    if (err.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message });
    }
    return res.status(500).json({ error: err.message || "Failed to process bulk attendance" });
  }
});

// GET /api/v1/hr/attendance/month-lock
hrAttendanceRouter.get("/month-lock", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);

    const lock = await rawPrisma.attendanceMonthLock.findUnique({
      where: {
        tenantId_year_month: { tenantId, year, month },
      },
    });

    return res.json({ year, month, isLocked: !!lock?.isLocked, lockedAt: lock?.lockedAt, notes: lock?.notes });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/month-lock
hrAttendanceRouter.post("/month-lock", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { year, month, isLocked, notes } = req.body;

    if (!year || !month || typeof isLocked !== "boolean") {
      return res.status(400).json({ error: "year, month, and isLocked boolean are required." });
    }

    const lock = await AttendanceService.setMonthLock(
      tenantId,
      Number(year),
      Number(month),
      isLocked,
      req.user!.userId,
      notes
    );

    return res.json(lock);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/live (Today attendance punch live board — M-P1-11 distinct-employee math, P5-MGR03-001 manager-scoped)
hrAttendanceRouter.get("/live", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json({
        summary: {
          totalActive: 0,
          checkedIn: 0,
          checkedOut: 0,
          late: 0,
          onLeave: 0,
          notYetIn: 0,
        },
        todayPunches: [],
      });
    }

    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const empScopeFilter = isHrAdmin ? {} : { managerId: callerManagerEmployeeId };
    const [totalActive, punches, leaves] = await Promise.all([
      rawPrisma.employee.count({ where: { tenantId, status: "active", ...empScopeFilter } }),
      rawPrisma.attendance.findMany({
        where: {
          tenantId,
          date: today,
          ...(isHrAdmin ? {} : { employee: { managerId: callerManagerEmployeeId } }),
        },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              branch: { select: { name: true } },
              department: { select: { name: true } },
            },
          },
        },
        take: 500,
      }),
      rawPrisma.leaveRequest.findMany({
        where: {
          tenantId,
          status: "approved",
          startDate: { lte: today },
          endDate: { gte: today },
          ...(isHrAdmin ? {} : { employee: { managerId: callerManagerEmployeeId } }),
        },
        include: { employee: true, leaveType: true },
        take: 500,
      }),
    ]);

    // Count distinct employees across punches and approved leaves so on_leave rows are never double-subtracted
    const leaveEmployeeIds = new Set<string>(leaves.map((l) => l.employeeId));
    const presentOrPunchedEmployeeIds = new Set<string>();

    for (const p of punches) {
      const st = String(p.status || "").toLowerCase();
      if (st === "on_leave") {
        leaveEmployeeIds.add(p.employeeId);
      } else if (p.checkIn || p.checkOut || ["present", "late", "half_day", "wfh"].includes(st)) {
        presentOrPunchedEmployeeIds.add(p.employeeId);
      }
    }

    const accountedEmployeeIds = new Set<string>([
      ...presentOrPunchedEmployeeIds,
      ...leaveEmployeeIds,
    ]);

    const checkedInCount = punches.filter(
      (p) => String(p.status || "").toLowerCase() !== "on_leave" && Boolean(p.checkIn) && !p.checkOut
    ).length;
    const checkedOutCount = punches.filter(
      (p) => String(p.status || "").toLowerCase() !== "on_leave" && Boolean(p.checkOut)
    ).length;
    const lateCount = punches.filter((p) => String(p.status || "").toLowerCase() === "late").length;
    const onLeaveCount = leaveEmployeeIds.size;
    const notYetInCount = Math.max(0, totalActive - accountedEmployeeIds.size);

    return res.json({
      summary: {
        totalActive,
        checkedIn: checkedInCount,
        checkedOut: checkedOutCount,
        late: lateCount,
        onLeave: onLeaveCount,
        notYetIn: notYetInCount,
      },
      todayPunches: punches,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/daily-reports (M-P1-11: Unifies ESS daily work reports + attendance + late-inclusive totalPresent, P5-MGR03-001 manager-scoped)
hrAttendanceRouter.get("/daily-reports", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    const { date, status, sort = "desc", year } = req.query;

    const d = date ? new Date(String(date)) : new Date();
    const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
    const targetDateStr = safeDate.toISOString().slice(0, 10);
    const targetDate = new Date(Date.UTC(safeDate.getUTCFullYear(), safeDate.getUTCMonth(), safeDate.getUTCDate()));
    const nextDay = new Date(Date.UTC(safeDate.getUTCFullYear(), safeDate.getUTCMonth(), safeDate.getUTCDate() + 1));

    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json({
        date: targetDateStr,
        reports: [],
        summary: { totalPresent: 0, totalAbsent: 0, submittedReports: 0, completedTasks: 0, pendingTasks: 0 },
        monthlyTrend: [],
      });
    }

    const trendYear = year && !Number.isNaN(Number(year)) ? Number(year) : targetDate.getUTCFullYear();
    const yearStart = new Date(Date.UTC(trendYear, 0, 1));
    const yearEnd = new Date(Date.UTC(trendYear, 11, 31, 23, 59, 59, 999));

    const mgrEmployeeScope = isHrAdmin ? {} : { employee: { managerId: callerManagerEmployeeId } };
    const attWhere: any = {
      tenantId,
      date: { gte: targetDate, lt: nextDay },
      ...mgrEmployeeScope,
    };
    if (status && status !== "all") {
      attWhere.status = String(status);
    }

    const [
      attendanceList,
      totalPresent,
      totalAbsent,
      completedProjectTasks,
      pendingProjectTasks,
      yearRecords,
      dailyReportSettings,
      legacyDailyTodoReports,
    ] = await Promise.all([
      rawPrisma.attendance.findMany({
        where: attWhere,
        orderBy: { date: sort === "asc" ? "asc" : "desc" },
        include: {
          employee: {
            select: {
              id: true,
              userId: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              position: true,
              email: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
        take: 500,
      }),
      // M-P1-11: Include late & half_day punches inside totalPresent
      rawPrisma.attendance.count({
        where: {
          tenantId,
          date: { gte: targetDate, lt: nextDay },
          status: { in: ["present", "late", "half_day"] },
          ...mgrEmployeeScope,
        },
      }),
      rawPrisma.attendance.count({
        where: {
          tenantId,
          date: { gte: targetDate, lt: nextDay },
          status: { in: ["absent", "on_leave"] },
          ...mgrEmployeeScope,
        },
      }),
      isHrAdmin && rawPrisma.projectTask?.count
        ? rawPrisma.projectTask
            .count({
              where: { project: { tenantId }, status: "completed" },
            })
            .catch(() => 0)
        : Promise.resolve(0),
      isHrAdmin && rawPrisma.projectTask?.count
        ? rawPrisma.projectTask
            .count({
              where: { project: { tenantId }, status: { not: "completed" } },
            })
            .catch(() => 0)
        : Promise.resolve(0),
      // P4-HR02-004: Aggregate yearly attendance trends via groupBy (never silently truncated by take: 500!)
      typeof (rawPrisma.attendance as any).groupBy === "function"
        ? (rawPrisma.attendance as any)
            .groupBy({
              by: ["date", "status"],
              where: {
                tenantId,
                date: { gte: yearStart, lte: yearEnd },
                status: { in: ["present", "late", "half_day", "absent"] },
                ...mgrEmployeeScope,
              },
              _count: { _all: true },
            })
            .catch(() => [])
        : rawPrisma.attendance.findMany({
            where: {
              tenantId,
              date: { gte: yearStart, lte: yearEnd },
              status: { in: ["present", "late", "half_day", "absent"] },
              ...mgrEmployeeScope,
            },
            select: { date: true, status: true },
          }),
      rawPrisma.setting?.findMany
        ? rawPrisma.setting
            .findMany({
              where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "daily_work_reports",
              },
              take: 500,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.workspaceTodo?.findMany
        ? rawPrisma.workspaceTodo
            .findMany({
              where: {
                tenantId,
                tag: "daily_report",
                dueDate: { gte: targetDate, lt: nextDay },
              },
              take: 500,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    // Extract ESS Daily Reports matching targetDateStr from Setting store & legacy workspaceTodo
    type ParsedDailyReport = {
      id: string;
      employeeId?: string | null;
      userId?: string | null;
      employeeName?: string;
      employeeEmail?: string;
      department?: string;
      date: string;
      hours: number;
      tasksCompleted: number;
      summary: string;
      blockers: string;
      planForTomorrow: string;
      reportStatus: string;
      submittedAt: string;
    };

    const reportByEmpId = new Map<string, ParsedDailyReport>();
    const reportByUserId = new Map<string, ParsedDailyReport>();

    for (const s of dailyReportSettings || []) {
      const val = (s.valueJson && typeof s.valueJson === "object" ? s.valueJson : null) as any;
      if (!val) continue;
      const rDate = String(val.date || "").slice(0, 10);
      if (rDate !== targetDateStr) continue;
      const parsed: ParsedDailyReport = {
        id: String(val.id || s.id),
        employeeId: val.employeeId || null,
        userId: val.userId || null,
        employeeName: val.employeeName || undefined,
        employeeEmail: val.employeeEmail || undefined,
        department: val.department || undefined,
        date: rDate,
        hours: Number(val.hours ?? 0),
        tasksCompleted: Number(val.tasksCompleted ?? 0),
        summary: String(val.summary || ""),
        blockers: String(val.blockers || ""),
        planForTomorrow: String(val.planForTomorrow || ""),
        reportStatus: String(val.status || "submitted"),
        submittedAt: String(val.submittedAt || s.updatedAt?.toISOString?.() || new Date().toISOString()),
      };
      if (parsed.employeeId) reportByEmpId.set(parsed.employeeId, parsed);
      if (parsed.userId) reportByUserId.set(parsed.userId, parsed);
    }

    for (const row of legacyDailyTodoReports || []) {
      let parsedJson: any = {};
      try {
        parsedJson = row.description ? JSON.parse(row.description) : {};
      } catch {
        parsedJson = { summary: row.description || "" };
      }
      const rDate = String(parsedJson.date || targetDateStr).slice(0, 10);
      if (rDate !== targetDateStr) continue;
      if (row.userId && reportByUserId.has(row.userId)) continue;
      const parsed: ParsedDailyReport = {
        id: row.id,
        employeeId: parsedJson.employeeId || null,
        userId: row.userId || null,
        date: rDate,
        hours: Number(parsedJson.hours ?? 0),
        tasksCompleted: Number(parsedJson.tasksCompleted ?? 0),
        summary: String(parsedJson.summary || row.title || ""),
        blockers: String(parsedJson.blockers || ""),
        planForTomorrow: String(parsedJson.planForTomorrow || ""),
        reportStatus: String(parsedJson.status || (row.completed ? "submitted" : "draft")),
        submittedAt: String(parsedJson.submittedAt || row.updatedAt?.toISOString?.() || new Date().toISOString()),
      };
      if (parsed.employeeId) reportByEmpId.set(parsed.employeeId, parsed);
      if (parsed.userId) reportByUserId.set(parsed.userId, parsed);
    }

    // Resolve employees for any daily reports that don't have a matching attendance punch on this date
    const matchedReportIds = new Set<string>();
    const records: any[] = attendanceList.map((a) => {
      const dr =
        reportByEmpId.get(a.employeeId) ||
        (a.employee?.userId ? reportByUserId.get(a.employee.userId) : undefined) ||
        null;
      if (dr) matchedReportIds.add(dr.id);
      return {
        id: a.id,
        employeeId: a.employeeId,
        name: `${a.employee?.firstName || ""} ${a.employee?.lastName || ""}`.trim() || "Employee",
        email: a.employee?.email || "",
        department: a.employee?.department?.name || "Operations",
        position: a.employee?.position || "Staff",
        date: a.date.toISOString(),
        checkIn: a.checkIn?.toISOString() || null,
        checkOut: a.checkOut?.toISOString() || null,
        status: a.status,
        hours: a.hours ? Number(a.hours) : dr ? dr.hours : 0,
        tasksCompleted: dr ? dr.tasksCompleted : 0,
        dailyReport: dr,
        reportSummary: dr?.summary || null,
        reportBlockers: dr?.blockers || null,
        reportStatus: dr?.reportStatus || null,
      };
    });

    // Include standalone ESS daily reports (submitted even when no attendance punch exists for that date)
    const allParsedReports = Array.from(
      new Map([...reportByEmpId.values(), ...reportByUserId.values()].map((r) => [r.id, r])).values()
    );
    const unmatchedReports = allParsedReports.filter((r) => !matchedReportIds.has(r.id));

    if (unmatchedReports.length > 0 && (!status || status === "all" || status === "present")) {
      const lookupEmpIds = unmatchedReports.map((r) => r.employeeId).filter(Boolean) as string[];
      const lookupUserIds = unmatchedReports.map((r) => r.userId).filter(Boolean) as string[];
      const extraEmps =
        lookupEmpIds.length > 0 || lookupUserIds.length > 0
          ? await rawPrisma.employee
              .findMany({
                where: {
                  tenantId,
                  OR: [
                    ...(lookupEmpIds.length > 0 ? [{ id: { in: lookupEmpIds } }] : []),
                    ...(lookupUserIds.length > 0 ? [{ userId: { in: lookupUserIds } }] : []),
                  ],
                },
                select: {
                  id: true,
                  userId: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                  position: true,
                  department: { select: { name: true } },
                },
                take: 500,
              })
              .catch(() => [])
          : [];

      const empById = new Map(extraEmps.map((e: any) => [e.id, e]));
      const empByUserId = new Map(extraEmps.filter((e: any) => e.userId).map((e: any) => [e.userId, e]));

      for (const dr of unmatchedReports) {
        const emp: any = (dr.employeeId && empById.get(dr.employeeId)) || (dr.userId && empByUserId.get(dr.userId)) || null;
        records.push({
          id: `dr-${dr.id}`,
          employeeId: emp?.id || dr.employeeId || null,
          name: emp
            ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim()
            : dr.employeeName || "Employee",
          email: emp?.email || dr.employeeEmail || "",
          department: emp?.department?.name || dr.department || "Operations",
          position: emp?.position || "Staff",
          date: targetDate.toISOString(),
          checkIn: null,
          checkOut: null,
          status: dr.reportStatus === "draft" ? "draft" : "submitted",
          hours: dr.hours,
          tasksCompleted: dr.tasksCompleted,
          dailyReport: dr,
          reportSummary: dr.summary,
          reportBlockers: dr.blockers,
          reportStatus: dr.reportStatus,
        });
      }
    }

    const dailyReportTasksSum = allParsedReports.reduce((acc, r) => acc + Number(r.tasksCompleted || 0), 0);
    const draftReportsCount = allParsedReports.filter((r) => r.reportStatus === "draft").length;

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const presentByMonth = new Array<number>(12).fill(0);
    const absentByMonth = new Array<number>(12).fill(0);
    for (const r of yearRecords as any[]) {
      const mIdx = new Date(r.date).getUTCMonth();
      const cnt = Number(r?._count?._all ?? 1);
      if (r.status === "absent") absentByMonth[mIdx] += cnt;
      else presentByMonth[mIdx] += cnt;
    }
    const monthlyTrends = months.map((m, idx) => ({
      month: m,
      present: presentByMonth[idx],
      absent: absentByMonth[idx],
    }));

    return res.json({
      success: true,
      date: targetDateStr,
      year: trendYear,
      metrics: {
        totalPresent,
        totalAbsent,
        completedTasks: Number(completedProjectTasks || 0) + dailyReportTasksSum,
        pendingTasks: Number(pendingProjectTasks || 0) + draftReportsCount,
        dailyReportsSubmitted: allParsedReports.filter((r) => r.reportStatus !== "draft").length,
      },
      records,
      dailyReports: allParsedReports,
      monthlyTrends,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load daily reports" });
  }
});

// Helper: compute net working hours from HH:mm start/end & break minutes
function computeWorkingHours(startTime: string, endTime: string, breakMinutes: number): number {
  const [sh, sm] = String(startTime || "09:00").split(":").map(Number);
  const [eh, em] = String(endTime || "18:00").split(":").map(Number);
  if (isNaN(sh) || isNaN(eh)) return 8.0;
  let startTotal = sh * 60 + (sm || 0);
  let endTotal = eh * 60 + (em || 0);
  if (endTotal <= startTotal) endTotal += 24 * 60; // overnight / night shift
  const netMinutes = Math.max(0, endTotal - startTotal - (Number(breakMinutes) || 0));
  return Math.round((netMinutes / 60) * 10) / 10;
}

// GET /api/v1/hr/attendance/policies
hrAttendanceRouter.get("/policies", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const [policies, metaRows] = await Promise.all([
      rawPrisma.attendancePolicy.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      rawPrisma.setting.findMany({
        where: { scope: "TENANT", scopeId: tenantId, group: "policy_meta" },
        take: 500,
      }),
    ]);

    const metaMap = new Map<string, any>();
    for (const m of metaRows) {
      metaMap.set(m.key, m.valueJson || {});
    }

    const enriched = policies.map((p: any) => {
      const meta = metaMap.get(`policy_meta:${p.id}`) || {};
      return {
        ...p,
        lateArrivalGrace: Number(p.graceMinutes ?? meta.lateArrivalGrace ?? 15),
        earlyDepartureGrace: Number(meta.earlyDepartureGrace ?? p.graceMinutes ?? 15),
        overtimeRatePerHour: Number(meta.overtimeRatePerHour ?? 150),
        status: meta.status || "active",
      };
    });

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/policies (P4-HR04-002: persist all policy fields)
hrAttendanceRouter.post("/policies", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const {
      name,
      code,
      description,
      workingDays,
      saturdayPolicy,
      graceMinutes,
      lateArrivalGrace,
      earlyDepartureGrace,
      overtimeRatePerHour,
      halfDayHours,
      fullDayHours,
      isOvertimeAllowed,
      overtimeMultiplier,
      minOvertimeMinutes,
      autoCheckoutTime,
      regularizationLimit,
      regularizationDays,
      verificationModes,
      enforcementMode,
      geofenceRequired,
      ipRestrictionRequired,
      qrRequired,
      isDefault,
      branchId,
      departmentId,
      status,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ error: "Policy Name is required." });
    }

    const lateGrace = Number(lateArrivalGrace ?? graceMinutes ?? 15);
    const earlyGrace = Number(earlyDepartureGrace ?? lateGrace);
    const otRate = Number(overtimeRatePerHour ?? 150);
    const policyStatus = status === "inactive" ? "inactive" : "active";
    const safeEnforcementMode = ["OFF", "WARN", "BLOCK"].includes(String(enforcementMode || "").toUpperCase())
      ? String(enforcementMode).toUpperCase()
      : "WARN";
    const safeSatPolicy = ["all_working", "all_off", "second_fourth_off", "first_third_off"].includes(
      String(saturdayPolicy || "")
    )
      ? String(saturdayPolicy)
      : "all_working";

    const policy = await rawPrisma.attendancePolicy.create({
      data: {
        tenantId,
        name: name.trim(),
        code: code || `POL-${Date.now()}`,
        description: description?.trim() || null,
        workingDays: workingDays || "Mon,Tue,Wed,Thu,Fri",
        saturdayPolicy: safeSatPolicy,
        graceMinutes: isNaN(lateGrace) ? 15 : Math.max(0, lateGrace),
        halfDayHours: halfDayHours !== undefined ? Math.max(0.5, Number(halfDayHours)) : 4.0,
        fullDayHours: fullDayHours !== undefined ? Math.max(1, Number(fullDayHours)) : 8.0,
        isOvertimeAllowed: isOvertimeAllowed !== undefined ? Boolean(isOvertimeAllowed) : true,
        overtimeMultiplier: overtimeMultiplier !== undefined ? Math.max(1, Number(overtimeMultiplier)) : 1.0,
        minOvertimeMinutes: minOvertimeMinutes !== undefined ? Math.max(0, Number(minOvertimeMinutes)) : 60,
        autoCheckoutTime: autoCheckoutTime ? String(autoCheckoutTime).trim() : null,
        regularizationLimit: regularizationLimit !== undefined ? Math.max(0, Number(regularizationLimit)) : 3,
        regularizationDays: regularizationDays !== undefined ? Math.max(0, Number(regularizationDays)) : 7,
        verificationModes: verificationModes ? String(verificationModes).trim() : "WEB,MOBILE,GEO",
        enforcementMode: safeEnforcementMode,
        geofenceRequired: Boolean(geofenceRequired),
        ipRestrictionRequired: Boolean(ipRestrictionRequired),
        qrRequired: Boolean(qrRequired),
        isDefault: !!isDefault,
        branchId: branchId || null,
        departmentId: departmentId || null,
      },
    });

    await rawPrisma.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "policy_meta",
        key: `policy_meta:${policy.id}`,
        valueJson: {
          lateArrivalGrace: lateGrace,
          earlyDepartureGrace: earlyGrace,
          overtimeRatePerHour: otRate,
          status: policyStatus,
        },
        valueType: "json",
        isSecret: false,
        updatedBy: actorId,
      },
    });

    return res.status(201).json({
      ...policy,
      lateArrivalGrace: lateGrace,
      earlyDepartureGrace: earlyGrace,
      overtimeRatePerHour: otRate,
      status: policyStatus,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/hr/attendance/policies/:id (P4-HR04-002: persist all policy fields on update)
hrAttendanceRouter.put("/policies/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const { id } = req.params;
    const existing = await rawPrisma.attendancePolicy.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Attendance policy not found." });
    }

    const {
      name,
      description,
      workingDays,
      saturdayPolicy,
      graceMinutes,
      lateArrivalGrace,
      earlyDepartureGrace,
      overtimeRatePerHour,
      halfDayHours,
      fullDayHours,
      isOvertimeAllowed,
      overtimeMultiplier,
      minOvertimeMinutes,
      autoCheckoutTime,
      regularizationLimit,
      regularizationDays,
      verificationModes,
      enforcementMode,
      geofenceRequired,
      ipRestrictionRequired,
      qrRequired,
      isDefault,
      branchId,
      departmentId,
      status,
    } = req.body;

    const lateGrace = Number(lateArrivalGrace ?? graceMinutes ?? existing.graceMinutes ?? 15);
    const earlyGrace = Number(earlyDepartureGrace ?? lateGrace);
    const otRate = Number(overtimeRatePerHour ?? 150);
    const policyStatus = status === "inactive" ? "inactive" : "active";

    const updateData: any = {
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
      ...(!isNaN(lateGrace) ? { graceMinutes: Math.max(0, lateGrace) } : {}),
      ...(workingDays !== undefined ? { workingDays: String(workingDays) } : {}),
      ...(saturdayPolicy !== undefined &&
      ["all_working", "all_off", "second_fourth_off", "first_third_off"].includes(String(saturdayPolicy))
        ? { saturdayPolicy: String(saturdayPolicy) }
        : {}),
      ...(halfDayHours !== undefined ? { halfDayHours: Math.max(0.5, Number(halfDayHours)) } : {}),
      ...(fullDayHours !== undefined ? { fullDayHours: Math.max(1, Number(fullDayHours)) } : {}),
      ...(isOvertimeAllowed !== undefined ? { isOvertimeAllowed: Boolean(isOvertimeAllowed) } : {}),
      ...(overtimeMultiplier !== undefined ? { overtimeMultiplier: Math.max(1, Number(overtimeMultiplier)) } : {}),
      ...(minOvertimeMinutes !== undefined ? { minOvertimeMinutes: Math.max(0, Number(minOvertimeMinutes)) } : {}),
      ...(autoCheckoutTime !== undefined ? { autoCheckoutTime: autoCheckoutTime ? String(autoCheckoutTime).trim() : null } : {}),
      ...(regularizationLimit !== undefined ? { regularizationLimit: Math.max(0, Number(regularizationLimit)) } : {}),
      ...(regularizationDays !== undefined ? { regularizationDays: Math.max(0, Number(regularizationDays)) } : {}),
      ...(verificationModes !== undefined ? { verificationModes: String(verificationModes).trim() } : {}),
      ...(enforcementMode !== undefined && ["OFF", "WARN", "BLOCK"].includes(String(enforcementMode).toUpperCase())
        ? { enforcementMode: String(enforcementMode).toUpperCase() }
        : {}),
      ...(geofenceRequired !== undefined ? { geofenceRequired: Boolean(geofenceRequired) } : {}),
      ...(ipRestrictionRequired !== undefined ? { ipRestrictionRequired: Boolean(ipRestrictionRequired) } : {}),
      ...(qrRequired !== undefined ? { qrRequired: Boolean(qrRequired) } : {}),
      ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
      ...(branchId !== undefined ? { branchId: branchId || null } : {}),
      ...(departmentId !== undefined ? { departmentId: departmentId || null } : {}),
    };

    const updated = await rawPrisma.attendancePolicy.update({
      where: { id },
      data: updateData,
    });

    const metaKey = `policy_meta:${id}`;
    const existingMeta = await rawPrisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
    });
    const metaPayload = {
      lateArrivalGrace: lateGrace,
      earlyDepartureGrace: earlyGrace,
      overtimeRatePerHour: otRate,
      status: policyStatus,
    };
    if (existingMeta) {
      await rawPrisma.setting.update({
        where: { id: existingMeta.id },
        data: { valueJson: metaPayload, updatedBy: actorId },
      });
    } else {
      await rawPrisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "policy_meta",
          key: metaKey,
          valueJson: metaPayload,
          valueType: "json",
          isSecret: false,
          updatedBy: actorId,
        },
      });
    }

    return res.json({ ...updated, ...metaPayload });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/hr/attendance/policies/:id/status
hrAttendanceRouter.patch("/policies/:id/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const { id } = req.params;
    const nextStatus = req.body?.status === "inactive" ? "inactive" : "active";

    const existing = await rawPrisma.attendancePolicy.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Attendance policy not found." });
    }

    const metaKey = `policy_meta:${id}`;
    const existingMeta = await rawPrisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
    });
    const prev = (existingMeta?.valueJson as any) || {};
    const nextMeta = { ...prev, status: nextStatus };

    if (existingMeta) {
      await rawPrisma.setting.update({
        where: { id: existingMeta.id },
        data: { valueJson: nextMeta, updatedBy: actorId },
      });
    } else {
      await rawPrisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "policy_meta",
          key: metaKey,
          valueJson: nextMeta,
          valueType: "json",
          isSecret: false,
          updatedBy: actorId,
        },
      });
    }

    return res.json({ success: true, id, status: nextStatus });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/hr/attendance/policies/:id
hrAttendanceRouter.delete("/policies/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const existing = await rawPrisma.attendancePolicy.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Attendance policy not found." });
    }
    await rawPrisma.setting.deleteMany({
      where: { scope: "TENANT", scopeId: tenantId, key: `policy_meta:${id}` },
    });
    await rawPrisma.attendancePolicy.delete({ where: { id } });
    return res.json({ success: true, message: "Attendance policy deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/regularizations
hrAttendanceRouter.get("/regularizations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const regLimit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json([]);
    }
    const where: any = { tenantId };
    if (!isHrAdmin) {
      where.employee = { managerId: callerManagerEmployeeId };
    }
    const regularizations = await rawPrisma.attendanceRegularization.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            user: { select: { profile: { select: { avatarUrl: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: regLimit,
    });

    // P4-HR02-014: Join matching Attendance rows so UI renders real originalIn / originalOut instead of `--:--`
    const empIds = Array.from(new Set(regularizations.map((r) => r.employeeId)));
    const dates = regularizations.map((r) => r.attendanceDate).filter(Boolean);
    const origMap = new Map<string, { checkIn: Date | null; checkOut: Date | null }>();
    if (empIds.length > 0 && dates.length > 0 && rawPrisma.attendance?.findMany) {
      const minDate = new Date(Math.min(...dates.map((d) => new Date(d).getTime())));
      const maxDate = new Date(Math.max(...dates.map((d) => new Date(d).getTime())));
      const origRows = await rawPrisma.attendance
        .findMany({
          where: { tenantId, employeeId: { in: empIds }, date: { gte: minDate, lte: maxDate } },
          select: { employeeId: true, date: true, checkIn: true, checkOut: true },
        })
        .catch(() => []);
      for (const row of origRows || []) {
        const key = `${row.employeeId}_${new Date(row.date).toISOString().slice(0, 10)}`;
        origMap.set(key, { checkIn: row.checkIn, checkOut: row.checkOut });
      }
    }

    const enriched = regularizations.map((r) => {
      const key = `${r.employeeId}_${new Date(r.attendanceDate).toISOString().slice(0, 10)}`;
      const orig = origMap.get(key);
      return {
        ...r,
        originalIn: orig?.checkIn ?? null,
        originalOut: orig?.checkOut ?? null,
      };
    });

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/regularizations (HR manual regularization entry)
hrAttendanceRouter.post("/regularizations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { employeeId, attendanceDate, proposedIn, proposedOut, reason } = req.body;
    if (!employeeId || !attendanceDate || !reason?.trim()) {
      return res.status(400).json({ error: "Employee, attendance date, and reason are required." });
    }

    const emp = await rawPrisma.employee.findFirst({ where: { id: employeeId, tenantId } });
    if (!emp) return res.status(404).json({ error: "Employee not found." });

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || emp.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only create regularizations for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }

    const tenantTz = await resolveTenantTimeZone(tenantId);
    const targetDateStr = String(attendanceDate).slice(0, 10);
    const targetDate = new Date(`${targetDateStr}T00:00:00.000Z`);
    if (Number.isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: "Invalid attendanceDate." });
    }

    // P4-HR02-010: Enforce month lock and time range validation
    await AttendanceService.assertMonthUnlocked(tenantId, targetDate);

    const parsedIn = parseWallClockTimeOnDate(targetDateStr, proposedIn, tenantTz);
    const parsedOut = parseWallClockTimeOnDate(targetDateStr, proposedOut, tenantTz);
    if (parsedIn && parsedOut && parsedOut.getTime() <= parsedIn.getTime()) {
      return res.status(400).json({
        error: "proposedOut must be strictly after proposedIn.",
        code: "INVALID_TIME_RANGE",
      });
    }

    if (typeof AttendanceService.assertRegularizationPolicyLimits === "function") {
      await AttendanceService.assertRegularizationPolicyLimits(tenantId, employeeId, targetDate, {
        skipForHrAdmin: isHrAdmin,
      });
    }

    const created = await rawPrisma.attendanceRegularization.create({
      data: {
        tenantId,
        employeeId,
        attendanceDate: targetDate,
        proposedIn: parsedIn,
        proposedOut: parsedOut,
        reason: String(reason).trim(),
        status: "PENDING",
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            user: { select: { profile: { select: { avatarUrl: true } } } },
          },
        },
      },
    });

    return res.status(201).json(created);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
});

// PUT /api/v1/hr/attendance/regularizations/:id
hrAttendanceRouter.put("/regularizations/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { attendanceDate, proposedIn, proposedOut, reason } = req.body;

    const existing = await rawPrisma.attendanceRegularization.findUnique({
      where: { id },
      include: { employee: { select: { id: true, managerId: true } } },
    });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Regularization request not found." });
    }

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || existing.employee?.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only modify regularizations for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }

    // P4-HR02-010: Block editing already-decided (APPROVED/REJECTED) regularizations & enforce month lock
    if (String(existing.status || "").toUpperCase() !== "PENDING") {
      return res.status(409).json({
        error: `Cannot edit a regularization request that is already ${existing.status}.`,
        code: "REGULARIZATION_ALREADY_DECIDED",
      });
    }

    const tenantTz = await resolveTenantTimeZone(tenantId);
    const baseDateStr = attendanceDate
      ? String(attendanceDate).slice(0, 10)
      : existing.attendanceDate.toISOString().slice(0, 10);
    const baseDate = new Date(`${baseDateStr}T00:00:00.000Z`);

    await AttendanceService.assertMonthUnlocked(tenantId, existing.attendanceDate);
    if (baseDate.getTime() !== existing.attendanceDate.getTime()) {
      await AttendanceService.assertMonthUnlocked(tenantId, baseDate);
    }

    const parsedIn = proposedIn !== undefined ? parseWallClockTimeOnDate(baseDateStr, proposedIn, tenantTz) : undefined;
    const parsedOut = proposedOut !== undefined ? parseWallClockTimeOnDate(baseDateStr, proposedOut, tenantTz) : undefined;
    const effIn = parsedIn !== undefined ? parsedIn : existing.proposedIn;
    const effOut = parsedOut !== undefined ? parsedOut : existing.proposedOut;
    if (effIn && effOut && new Date(effOut).getTime() <= new Date(effIn).getTime()) {
      return res.status(400).json({
        error: "proposedOut must be strictly after proposedIn.",
        code: "INVALID_TIME_RANGE",
      });
    }

    const updated = await rawPrisma.attendanceRegularization.update({
      where: { id },
      data: {
        attendanceDate: baseDate,
        proposedIn: parsedIn === null ? undefined : parsedIn,
        proposedOut: parsedOut === null ? undefined : parsedOut,
        reason: reason !== undefined ? String(reason).trim() : undefined,
      },
    });

    return res.json(updated);
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/hr/attendance/regularizations/:id
hrAttendanceRouter.delete("/regularizations/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const existing = await rawPrisma.attendanceRegularization.findUnique({
      where: { id },
      include: { employee: { select: { id: true, managerId: true } } },
    });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Regularization request not found." });
    }
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || existing.employee?.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only delete regularizations for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }
    // P4-HR02-010: Block deleting already-APPROVED regularizations & enforce month lock
    if (String(existing.status || "").toUpperCase() === "APPROVED") {
      return res.status(409).json({
        error: "Cannot delete an already-approved attendance regularization.",
        code: "REGULARIZATION_ALREADY_APPROVED",
      });
    }
    await AttendanceService.assertMonthUnlocked(tenantId, existing.attendanceDate);
    await rawPrisma.attendanceRegularization.delete({ where: { id } });
    return res.json({ success: true, message: "Regularization request deleted." });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/regularizations/:id/action (P4-HR02-010 Hardened)
hrAttendanceRouter.post("/regularizations/:id/action", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { action, comments, remarks, allowLeaveOverride } = req.body || {}; // 'approve' | 'reject'
    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
    }

    const effectiveComments = comments ?? remarks;
    const callerEmp = await rawPrisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true },
    });

    const updated = await AttendanceService.decideRegularization(
      tenantId,
      id,
      action,
      callerEmp?.id || "",
      req.user!.userId,
      req.user?.roles || [],
      effectiveComments,
      { allowLeaveOverride: Boolean(allowLeaveOverride) }
    );

    return res.json(updated);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
});

// GET /api/v1/hr/attendance/shifts
hrAttendanceRouter.get("/shifts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const [shifts, metaRows] = await Promise.all([
      rawPrisma.shiftDefinition.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
        take: 500,
      }),
      rawPrisma.setting.findMany({
        where: { scope: "TENANT", scopeId: tenantId, group: "shift_meta" },
        take: 500,
      }),
    ]);

    const metaMap = new Map<string, any>();
    for (const m of metaRows) metaMap.set(m.key, m.valueJson || {});

    const enriched = shifts.map((s: any) => {
      const meta = metaMap.get(`shift_meta:${s.id}`) || {};
      const startHour = parseInt(String(s.startTime || "09:00").split(":")[0], 10);
      const inferredNight = !isNaN(startHour) && (startHour >= 20 || startHour < 5);
      const isNightShift = meta.isNightShift !== undefined ? Boolean(meta.isNightShift) : inferredNight;
      const workingHours = computeWorkingHours(s.startTime, s.endTime, s.breakMinutes);
      return {
        ...s,
        description: meta.description || "",
        breakStartTime: meta.breakStartTime || "",
        breakEndTime: meta.breakEndTime || "",
        gracePeriodMinutes: Number(meta.gracePeriodMinutes ?? 15),
        isNightShift,
        status: meta.status || "active",
        workingHours,
      };
    });

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/shifts (P4-HR04-002: Zod validation + duplicate name/code check)
hrAttendanceRouter.post("/shifts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const {
      name,
      code,
      description,
      startTime,
      endTime,
      breakMinutes,
      breakStartTime,
      breakEndTime,
      gracePeriodMinutes,
      isNightShift,
      isOvertimeEligible,
      color,
      status,
    } = req.body || {};

    const inferredCode = code || (name ? String(name).trim().slice(0, 6).toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "SHF" : "");
    const parsed = createShiftSchema.safeParse({
      name,
      code: inferredCode,
      startTime: startTime ?? "09:00",
      endTime: endTime ?? "18:00",
      breakMinutes: breakMinutes ?? 60,
      gracePeriodMinutes: gracePeriodMinutes !== undefined ? gracePeriodMinutes : 15,
      isOvertimeEligible: isOvertimeEligible !== false,
      color: color || (Boolean(isNightShift) ? "slate" : "blue"),
    });
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        details: parsed.error.format(),
        message: parsed.error.issues[0]?.message || "Invalid shift configuration.",
      });
    }

    const v = parsed.data;
    const duplicate = await rawPrisma.shiftDefinition.findFirst({
      where: {
        tenantId,
        OR: [
          { code: v.code },
          { name: { equals: v.name, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, code: true },
    });
    if (duplicate) {
      return res.status(409).json({
        error: `A shift with name '${duplicate.name}' or code '${duplicate.code}' already exists.`,
        code: "DUPLICATE_SHIFT",
      });
    }

    const graceVal = v.gracePeriodMinutes ?? 15;
    const nightFlag = Boolean(isNightShift);
    const shiftStatus = status === "inactive" ? "inactive" : "active";

    const shift = await rawPrisma.shiftDefinition.create({
      data: {
        tenantId,
        name: v.name,
        code: v.code,
        startTime: v.startTime,
        endTime: v.endTime,
        breakMinutes: v.breakMinutes,
        isOvertimeEligible: v.isOvertimeEligible,
        color: v.color,
      },
    });

    const metaPayload = {
      description: description?.trim() || "",
      breakStartTime: breakStartTime || "",
      breakEndTime: breakEndTime || "",
      gracePeriodMinutes: graceVal,
      isNightShift: nightFlag,
      status: shiftStatus,
    };

    await rawPrisma.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "shift_meta",
        key: `shift_meta:${shift.id}`,
        valueJson: metaPayload,
        valueType: "json",
        isSecret: false,
        updatedBy: actorId,
      },
    });

    return res.status(201).json({
      ...shift,
      ...metaPayload,
      workingHours: computeWorkingHours(shift.startTime, shift.endTime, shift.breakMinutes),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/hr/attendance/shifts/:id (P4-HR04-002: Zod validation + break<duration + duplicate check)
hrAttendanceRouter.put("/shifts/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const { id } = req.params;
    const existing = await rawPrisma.shiftDefinition.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Shift not found." });
    }

    const {
      name,
      code,
      description,
      startTime,
      endTime,
      breakMinutes,
      breakStartTime,
      breakEndTime,
      gracePeriodMinutes,
      isNightShift,
      isOvertimeEligible,
      color,
      status,
    } = req.body || {};

    const parsed = updateShiftSchema.safeParse({
      ...(name !== undefined ? { name } : {}),
      ...(code !== undefined ? { code } : {}),
      ...(startTime !== undefined ? { startTime } : {}),
      ...(endTime !== undefined ? { endTime } : {}),
      ...(breakMinutes !== undefined ? { breakMinutes } : {}),
      ...(gracePeriodMinutes !== undefined ? { gracePeriodMinutes } : {}),
      ...(isOvertimeEligible !== undefined ? { isOvertimeEligible } : {}),
      ...(color !== undefined ? { color } : {}),
    });
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        details: parsed.error.format(),
        message: parsed.error.issues[0]?.message || "Invalid shift update payload.",
      });
    }

    const v = parsed.data;
    const effStart = v.startTime ?? existing.startTime;
    const effEnd = v.endTime ?? existing.endTime;
    const effBreak = v.breakMinutes !== undefined ? v.breakMinutes : existing.breakMinutes;
    const effDuration = calculateShiftDurationMinutes(effStart, effEnd);
    if (effDuration > 0 && effBreak >= effDuration) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        message: "breakMinutes must be strictly less than total shift duration.",
      });
    }

    if (v.name || v.code) {
      const orConds: any[] = [];
      if (v.code) orConds.push({ code: v.code });
      if (v.name) orConds.push({ name: { equals: v.name, mode: "insensitive" } });
      const duplicate = await rawPrisma.shiftDefinition.findFirst({
        where: { tenantId, id: { not: id }, OR: orConds },
        select: { id: true, name: true, code: true },
      });
      if (duplicate) {
        return res.status(409).json({
          error: `Another shift with name '${duplicate.name}' or code '${duplicate.code}' already exists.`,
          code: "DUPLICATE_SHIFT",
        });
      }
    }

    const updated = await rawPrisma.shiftDefinition.update({
      where: { id },
      data: {
        ...(v.name !== undefined ? { name: v.name } : {}),
        ...(v.code !== undefined ? { code: v.code } : {}),
        ...(v.startTime !== undefined ? { startTime: v.startTime } : {}),
        ...(v.endTime !== undefined ? { endTime: v.endTime } : {}),
        ...(v.breakMinutes !== undefined ? { breakMinutes: v.breakMinutes } : {}),
        ...(v.isOvertimeEligible !== undefined ? { isOvertimeEligible: v.isOvertimeEligible } : {}),
        ...(v.color !== undefined ? { color: v.color } : {}),
      },
    });

    const metaKey = `shift_meta:${id}`;
    const existingMeta = await rawPrisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
    });
    const prev = (existingMeta?.valueJson as any) || {};
    const metaPayload = {
      description: description !== undefined ? String(description).trim() : prev.description || "",
      breakStartTime: breakStartTime !== undefined ? breakStartTime : prev.breakStartTime || "",
      breakEndTime: breakEndTime !== undefined ? breakEndTime : prev.breakEndTime || "",
      gracePeriodMinutes:
        v.gracePeriodMinutes !== undefined ? v.gracePeriodMinutes : Number(prev.gracePeriodMinutes ?? 15),
      isNightShift: isNightShift !== undefined ? Boolean(isNightShift) : Boolean(prev.isNightShift),
      status: status === "inactive" ? "inactive" : status === "active" ? "active" : prev.status || "active",
    };

    if (existingMeta) {
      await rawPrisma.setting.update({
        where: { id: existingMeta.id },
        data: { valueJson: metaPayload, updatedBy: actorId },
      });
    } else {
      await rawPrisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "shift_meta",
          key: metaKey,
          valueJson: metaPayload,
          valueType: "json",
          isSecret: false,
          updatedBy: actorId,
        },
      });
    }

    return res.json({
      ...updated,
      ...metaPayload,
      workingHours: computeWorkingHours(updated.startTime, updated.endTime, updated.breakMinutes),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/v1/hr/attendance/shifts/:id/status
hrAttendanceRouter.patch("/shifts/:id/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const actorId = req.user?.userId || "system";
    const { id } = req.params;
    const nextStatus = req.body?.status === "inactive" ? "inactive" : "active";

    const existing = await rawPrisma.shiftDefinition.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Shift not found." });
    }

    const metaKey = `shift_meta:${id}`;
    const existingMeta = await rawPrisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
    });
    const prev = (existingMeta?.valueJson as any) || {};
    const nextMeta = { ...prev, status: nextStatus };

    if (existingMeta) {
      await rawPrisma.setting.update({
        where: { id: existingMeta.id },
        data: { valueJson: nextMeta, updatedBy: actorId },
      });
    } else {
      await rawPrisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "shift_meta",
          key: metaKey,
          valueJson: nextMeta,
          valueType: "json",
          isSecret: false,
          updatedBy: actorId,
        },
      });
    }

    return res.json({ success: true, id, status: nextStatus });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/hr/attendance/shifts/:id (P4-HR04-002: prevent silent cascade deletion of rosters)
hrAttendanceRouter.delete("/shifts/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const existing = await rawPrisma.shiftDefinition.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Shift not found." });
    }
    const rosterCount = await rawPrisma.shiftRoster.count({
      where: { tenantId, shiftId: id },
    });
    if (rosterCount > 0) {
      return res.status(409).json({
        error: `Cannot delete shift: It is currently assigned to ${rosterCount} roster schedule(s). Reassign them first.`,
        code: "SHIFT_IN_USE",
      });
    }
    await rawPrisma.setting.deleteMany({
      where: { scope: "TENANT", scopeId: tenantId, key: `shift_meta:${id}` },
    });
    await rawPrisma.shiftDefinition.delete({ where: { id } });
    return res.json({ success: true, message: "Shift deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/shifts/rosters (P4-HR02-004: safe computed ceiling instead of silent take: 500)
hrAttendanceRouter.get("/shifts/rosters", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const now = new Date();
    const month = parseInt(String(req.query.month || now.getUTCMonth() + 1), 10);
    const year = parseInt(String(req.query.year || now.getUTCFullYear()), 10);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) return res.json([]);

    const where: any = {
      tenantId,
      rosterDate: { gte: start, lte: end },
      ...(req.query.employeeId && req.query.employeeId !== "all"
        ? { employeeId: String(req.query.employeeId) }
        : {}),
      ...(!isHrAdmin ? { employee: { managerId: callerManagerEmployeeId } } : {}),
    };

    const empCount = await rawPrisma.employee.count({
      where: { tenantId, status: "active", ...(!isHrAdmin ? { managerId: callerManagerEmployeeId } : {}) },
    });
    const safeCeiling = Math.max(500, Math.min(20000, empCount * daysInMonth + 50));

    const rosters = await rawPrisma.shiftRoster.findMany({
      where,
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
        shift: true,
      },
      orderBy: [{ rosterDate: "asc" }, { employeeId: "asc" }],
      take: safeCeiling,
    });
    return res.json(rosters);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/shifts/rosters (P4-HR04-001 & P4-HR04-002: tenant ownership & weekly_off)
hrAttendanceRouter.post("/shifts/rosters", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { employeeId, shiftId, rosterDate, notes } = req.body;
    if (!employeeId || !shiftId || !rosterDate) {
      return res.status(400).json({ error: "employeeId, shiftId, and rosterDate are required." });
    }

    const emp = await rawPrisma.employee.findFirst({
      where: { id: String(employeeId), tenantId },
      select: { id: true },
    });
    if (!emp) {
      return res.status(404).json({ error: "Employee not found in this workspace.", code: "EMPLOYEE_NOT_FOUND" });
    }

    const date = new Date(rosterDate);
    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({ error: "Invalid rosterDate." });
    }
    date.setUTCHours(0, 0, 0, 0);

    let effectiveShiftId = String(shiftId);
    let slotStatus = "assigned";
    if (effectiveShiftId.toLowerCase() === "off") {
      let offShift = await rawPrisma.shiftDefinition.findFirst({ where: { tenantId, code: "OFF" } });
      if (!offShift) {
        offShift = await rawPrisma.shiftDefinition.create({
          data: {
            tenantId,
            name: "Weekly Off",
            code: "OFF",
            startTime: "00:00",
            endTime: "00:00",
            breakMinutes: 0,
            allowance: 0,
            color: "slate",
            isOvertimeEligible: false,
          },
        });
      }
      effectiveShiftId = offShift.id;
      slotStatus = "weekly_off";
    } else {
      const shift = await rawPrisma.shiftDefinition.findFirst({
        where: { id: effectiveShiftId, tenantId },
        select: { id: true, code: true },
      });
      if (!shift) {
        return res.status(404).json({ error: "Shift definition not found in this workspace.", code: "SHIFT_NOT_FOUND" });
      }
      if (String(shift.code || "").toUpperCase() === "OFF") slotStatus = "weekly_off";
    }

    const roster = await rawPrisma.shiftRoster.upsert({
      where: {
        tenantId_employeeId_rosterDate: {
          tenantId,
          employeeId: emp.id,
          rosterDate: date,
        },
      },
      create: {
        tenantId,
        employeeId: emp.id,
        shiftId: effectiveShiftId,
        rosterDate: date,
        notes: notes || null,
        status: slotStatus,
      },
      update: {
        shiftId: effectiveShiftId,
        notes: notes || null,
        status: slotStatus,
      },
    });
    return res.status(201).json(roster);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/shifts/swaps (P4-HR02-005: scope reporting managers strictly to direct reports)
hrAttendanceRouter.get("/shifts/swaps", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const swapLimit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json([]);
    }
    const where: any = { tenantId };
    if (!isHrAdmin) {
      where.OR = [
        { requesterEmployee: { managerId: callerManagerEmployeeId } },
        { targetEmployee: { managerId: callerManagerEmployeeId } },
      ];
    }
    const swaps = await rawPrisma.shiftSwapRequest.findMany({
      where,
      include: {
        requesterEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
        targetEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      },
      orderBy: { createdAt: "desc" },
      take: swapLimit,
    });
    return res.json(swaps);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/shifts/swaps/:id/action (P4-HR04-001: atomic real roster swap + guards + audit + notifications)
hrAttendanceRouter.post("/shifts/swaps/:id/action", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { action, notes, managerNotes } = req.body || {}; // 'approve' | 'reject'
    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
    }

    const swap = await rawPrisma.shiftSwapRequest.findUnique({
      where: { id },
      include: {
        requesterEmployee: { select: { id: true, userId: true, firstName: true, lastName: true, managerId: true } },
        targetEmployee: { select: { id: true, userId: true, firstName: true, lastName: true, managerId: true } },
      },
    });
    if (!swap || swap.tenantId !== tenantId) {
      return res.status(404).json({ error: "Shift swap request not found" });
    }

    // Block self-approval by requester OR target employee, and check reporting manager scope
    const reqCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, swap.requesterEmployeeId);
    if (!reqCheck.ok) {
      return res.status(reqCheck.status!).json({ error: reqCheck.error, code: reqCheck.code });
    }
    const callerEmp = await rawPrisma.employee.findFirst({
      where: { tenantId, userId: req.user!.userId },
      select: { id: true },
    });
    if (
      (callerEmp && callerEmp.id === swap.targetEmployeeId) ||
      (swap.targetEmployee?.userId && swap.targetEmployee.userId === req.user!.userId)
    ) {
      return res.status(403).json({
        error: "Forbidden: You cannot approve or reject a shift swap request involving yourself.",
        code: "SELF_APPROVAL_FORBIDDEN",
      });
    }

    // Enforce pending_manager state machine (no peer-consent bypass, no double-swap reversal!)
    if (swap.status !== "pending_manager") {
      return res.status(409).json({
        error:
          swap.status === "pending_peer"
            ? "Cannot authorize shift swap before the substitute peer accepts."
            : `Shift swap request has already been ${swap.status}.`,
        code: swap.status === "pending_peer" ? "PEER_CONSENT_REQUIRED" : "SWAP_ALREADY_DECIDED",
      });
    }

    const effectiveNotes = notes ?? managerNotes ?? null;

    if (action === "reject") {
      const claimed = await rawPrisma.shiftSwapRequest.updateMany({
        where: { id, tenantId, status: "pending_manager" },
        data: {
          status: "rejected",
          managerNotes: effectiveNotes,
          approvedAt: null,
        },
      });
      if (claimed.count === 0) {
        return res.status(409).json({ error: "Shift swap request was already processed.", code: "SWAP_ALREADY_DECIDED" });
      }
      const rejected = await rawPrisma.shiftSwapRequest.findUnique({ where: { id } });
      await AuditService.logMutation({
        tenantId,
        actorId: req.user!.userId,
        action: "SHIFT_SWAP_REJECTED",
        entityType: "ShiftSwapRequest",
        entityId: id,
        newState: { status: "rejected", managerNotes: effectiveNotes },
      }).catch(() => {});

      for (const recipient of [swap.requesterEmployee, swap.targetEmployee]) {
        if (recipient?.userId) {
          NotificationService.createNotification({
            tenantId,
            userId: recipient.userId,
            title: "Shift Swap Rejected",
            message: `Your shift swap request for ${new Date(swap.shiftDate).toISOString().slice(0, 10)} was rejected.`,
            type: "ATTENDANCE",
            actionUrl: "/me/attendance",
          }).catch(() => {});
        }
      }
      return res.json(rejected);
    }

    await AttendanceService.assertMonthUnlocked(tenantId, swap.shiftDate);

    const updated = await rawPrisma.$transaction(async (tx) => {
      const claimed = await tx.shiftSwapRequest.updateMany({
        where: { id, tenantId, status: "pending_manager" },
        data: {
          status: "approved",
          managerNotes: effectiveNotes,
          approvedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        const err: any = new Error("Shift swap request was already processed by another reviewer.");
        err.statusCode = 409;
        err.code = "SWAP_ALREADY_DECIDED";
        throw err;
      }

      const [requesterRoster, targetRoster, allTenantShifts] = await Promise.all([
        tx.shiftRoster.findUnique({
          where: {
            tenantId_employeeId_rosterDate: {
              tenantId,
              employeeId: swap.requesterEmployeeId,
              rosterDate: swap.shiftDate,
            },
          },
        }),
        tx.shiftRoster.findUnique({
          where: {
            tenantId_employeeId_rosterDate: {
              tenantId,
              employeeId: swap.targetEmployeeId,
              rosterDate: swap.shiftDate,
            },
          },
        }),
        tx.shiftDefinition.findMany({
          where: { tenantId, code: { not: "OFF" } },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      const defaultShift = allTenantShifts[0] || null;
      const resolveAssignedShiftId = (empShiftName?: string | null) => {
        const needle = String(empShiftName || "").trim().toLowerCase();
        if (needle) {
          const matched = allTenantShifts.find(
            (s: any) =>
              String(s.name || "").trim().toLowerCase() === needle ||
              String(s.code || "").trim().toLowerCase() === needle
          );
          if (matched) return matched.id;
        }
        return defaultShift?.id;
      };

      const requesterOrigShiftId = requesterRoster?.shiftId || resolveAssignedShiftId((swap.requesterEmployee as any)?.shift);
      const targetOrigShiftId = targetRoster?.shiftId || resolveAssignedShiftId((swap.targetEmployee as any)?.shift);
      if (!requesterOrigShiftId || !targetOrigShiftId) {
        const err: any = new Error("Cannot execute shift swap: no shifts configured for this workspace.");
        err.statusCode = 400;
        err.code = "SHIFT_ROSTER_MISSING";
        throw err;
      }

      await tx.shiftRoster.upsert({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId: swap.requesterEmployeeId,
            rosterDate: swap.shiftDate,
          },
        },
        create: {
          tenantId,
          employeeId: swap.requesterEmployeeId,
          shiftId: targetOrigShiftId,
          rosterDate: swap.shiftDate,
          status: "swapped",
          notes: `Swapped with ${swap.targetEmployee?.firstName || "peer"}`,
        },
        update: {
          shiftId: targetOrigShiftId,
          status: "swapped",
          notes: `Swapped with ${swap.targetEmployee?.firstName || "peer"}`,
        },
      });

      await tx.shiftRoster.upsert({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId: swap.targetEmployeeId,
            rosterDate: swap.shiftDate,
          },
        },
        create: {
          tenantId,
          employeeId: swap.targetEmployeeId,
          shiftId: requesterOrigShiftId,
          rosterDate: swap.shiftDate,
          status: "swapped",
          notes: `Swapped with ${swap.requesterEmployee?.firstName || "peer"}`,
        },
        update: {
          shiftId: requesterOrigShiftId,
          status: "swapped",
          notes: `Swapped with ${swap.requesterEmployee?.firstName || "peer"}`,
        },
      });

      await AuditService.logAudit(
        {
          tenantId,
          userId: req.user!.userId,
          action: "SHIFT_SWAP_APPROVED",
          entityType: "ShiftSwapRequest",
          entityId: id,
          afterState: {
            requesterEmployeeId: swap.requesterEmployeeId,
            targetEmployeeId: swap.targetEmployeeId,
            requesterNewShiftId: targetOrigShiftId,
            targetNewShiftId: requesterOrigShiftId,
            shiftDate: swap.shiftDate,
          },
        },
        tx
      );

      return tx.shiftSwapRequest.findUnique({ where: { id } });
    });

    for (const recipient of [swap.requesterEmployee, swap.targetEmployee]) {
      if (recipient?.userId) {
        NotificationService.createNotification({
          tenantId,
          userId: recipient.userId,
          title: "Shift Swap Approved",
          message: `Your shift swap for ${new Date(swap.shiftDate).toISOString().slice(0, 10)} has been approved and updated in the roster.`,
          type: "ATTENDANCE",
          actionUrl: "/me/attendance",
        }).catch(() => {});
      }
    }

    return res.json(updated);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
  }
});

// GET /api/v1/hr/attendance/timesheets (P4-HR02-013 & P4-HR02-014: date range filtering + lowercase status)
hrAttendanceRouter.get("/timesheets", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { status, employeeId, startDate, endDate } = req.query;
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json([]);
    }
    const where: any = { tenantId };
    if (!isHrAdmin) {
      where.employee = { managerId: callerManagerEmployeeId };
    }
    if (status && status !== "all") where.status = String(status).trim().toLowerCase();
    if (employeeId && employeeId !== "all") where.employeeId = String(employeeId);
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: new Date(`${String(startDate).slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(endDate ? { lte: new Date(`${String(endDate).slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }

    const tsLimit = Math.min(1000, Math.max(1, Number(req.query.limit) || 500));
    const timesheets = await rawPrisma.timesheet.findMany({
      where,
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
        project: { select: { id: true, name: true } },
      },
      orderBy: { date: "desc" },
      take: tsLimit,
    });
    return res.json(timesheets);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/timesheets/:id/action (P4-HR02-013: block locked/decided, enforce month lock, notify)
hrAttendanceRouter.post("/timesheets/:id/action", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { action, reviewNotes } = req.body || {};
    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
    }

    const item = await rawPrisma.timesheet.findUnique({
      where: { id },
      include: { employee: { select: { id: true, userId: true } } },
    });
    if (!item || item.tenantId !== tenantId) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    if (item.status === "locked") {
      return res.status(409).json({
        error: "Timesheet is locked for payroll and cannot be modified.",
        code: "TIMESHEET_LOCKED",
      });
    }
    if (item.status !== "pending") {
      return res.status(409).json({
        error: `Timesheet has already been ${item.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    const tsAuthCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, item.employeeId);
    if (!tsAuthCheck.ok) {
      return res.status(tsAuthCheck.status!).json({ error: tsAuthCheck.error, code: tsAuthCheck.code });
    }

    await AttendanceService.assertMonthUnlocked(tenantId, item.date);

    const nextStatus = action === "approve" ? "approved" : "rejected";
    const claimed = await rawPrisma.timesheet.updateMany({
      where: { id, tenantId, status: "pending" },
      data: {
        status: nextStatus,
        reviewedBy: req.user!.userId,
        reviewedAt: new Date(),
        reviewNotes: reviewNotes || null,
      },
    });
    if (claimed.count === 0) {
      return res.status(409).json({ error: "Timesheet was already processed.", code: "ALREADY_DECIDED" });
    }

    const updated = await rawPrisma.timesheet.findUnique({ where: { id } });
    await AuditService.logMutation({
      tenantId,
      actorId: req.user!.userId,
      action: action === "approve" ? "TIMESHEET_APPROVED" : "TIMESHEET_REJECTED",
      entityType: "Timesheet",
      entityId: id,
      newState: { status: nextStatus, reviewNotes: reviewNotes || null },
    }).catch(() => {});

    if (item.employee?.userId) {
      NotificationService.createNotification({
        tenantId,
        userId: item.employee.userId,
        title: action === "approve" ? "Timesheet Approved" : "Timesheet Rejected",
        message:
          action === "approve"
            ? `Your timesheet for ${new Date(item.date).toISOString().slice(0, 10)} (${item.hours}h) was approved.`
            : `Your timesheet for ${new Date(item.date).toISOString().slice(0, 10)} was rejected${reviewNotes ? `: ${reviewNotes}` : "."}`,
        type: "ATTENDANCE",
        actionUrl: "/me/attendance",
      }).catch(() => {});
    }

    return res.json(updated);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/overtime (P4-HR02-005: scope reporting managers strictly to direct reports)
hrAttendanceRouter.get("/overtime", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && !callerManagerEmployeeId) {
      return res.json([]);
    }
    const where: any = { tenantId };
    if (!isHrAdmin) {
      where.employee = { managerId: callerManagerEmployeeId };
    }
    const requests = await rawPrisma.overtimeRequest.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            user: { select: { profile: { select: { avatarUrl: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return res.json(requests);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/overtime/:id/action (P4-HR02-011: status guard, month lock, Attendance sync, notification)
hrAttendanceRouter.post("/overtime/:id/action", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { action, reviewRemarks } = req.body || {};
    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
    }

    const item = await rawPrisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: { select: { id: true, userId: true } } },
    });
    if (!item || item.tenantId !== tenantId) {
      return res.status(404).json({ error: "Overtime request not found" });
    }

    if (item.status !== "pending") {
      return res.status(409).json({
        error: `Overtime request has already been ${item.status}.`,
        code: "ALREADY_DECIDED",
      });
    }

    const otAuthCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, item.employeeId);
    if (!otAuthCheck.ok) {
      return res.status(otAuthCheck.status!).json({ error: otAuthCheck.error, code: otAuthCheck.code });
    }

    if (action === "approve") {
      await AttendanceService.assertMonthUnlocked(tenantId, item.overtimeDate);
    }

    const nextStatus = action === "approve" ? "approved" : "rejected";
    const claimed = await rawPrisma.overtimeRequest.updateMany({
      where: { id, tenantId, status: "pending" },
      data: {
        status: nextStatus,
        reviewedBy: req.user!.userId,
        reviewedAt: new Date(),
        reviewRemarks: reviewRemarks || null,
      },
    });
    if (claimed.count === 0) {
      return res.status(409).json({ error: "Overtime request was already processed.", code: "ALREADY_DECIDED" });
    }

    if (action === "approve") {
      const otDateUtc = new Date(
        Date.UTC(
          new Date(item.overtimeDate).getUTCFullYear(),
          new Date(item.overtimeDate).getUTCMonth(),
          new Date(item.overtimeDate).getUTCDate()
        )
      );
      const approvedOtMinutes = Math.round(Number(item.hoursRequested || 0) * 60);
      const att = await rawPrisma.attendance.findUnique({
        where: { tenantId_employeeId_date: { tenantId, employeeId: item.employeeId, date: otDateUtc } },
      });
      if (att) {
        await rawPrisma.attendance.update({
          where: { id: att.id },
          data: {
            overtimeMinutes: Math.max(Number(att.overtimeMinutes || 0), approvedOtMinutes),
            notes: [att.notes, `[Approved OT: ${item.hoursRequested}h]`].filter(Boolean).join(" | "),
          },
        });
      } else {
        await rawPrisma.attendance.create({
          data: {
            tenantId,
            employeeId: item.employeeId,
            date: otDateUtc,
            status: "present",
            overtimeMinutes: approvedOtMinutes,
            notes: `[Approved OT: ${item.hoursRequested}h]`,
            source: "OVERTIME_APPROVAL",
          },
        });
      }
    }

    const updated = await rawPrisma.overtimeRequest.findUnique({ where: { id } });

    if (item.employee?.userId) {
      NotificationService.createNotification({
        tenantId,
        userId: item.employee.userId,
        title: action === "approve" ? "Overtime Request Approved" : "Overtime Request Rejected",
        message:
          action === "approve"
            ? `Your overtime request (${item.hoursRequested}h) has been approved.`
            : `Your overtime request (${item.hoursRequested}h) was rejected${reviewRemarks ? `: ${reviewRemarks}` : "."}`,
        type: "ATTENDANCE",
        actionUrl: "/me/attendance",
      }).catch(() => {});
    }

    return res.json(updated);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/devices
hrAttendanceRouter.get("/devices", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const devices = await rawPrisma.biometricDevice.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return res.json(devices);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/devices
hrAttendanceRouter.post("/devices", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { deviceName, deviceModel, deviceType, ipAddress, port, serialNumber, location } = req.body;

    const device = await rawPrisma.biometricDevice.create({
      data: {
        tenantId,
        deviceName,
        deviceModel: deviceModel || "ZKTeco MB20",
        deviceType: deviceType || "hybrid",
        ipAddress: ipAddress || null,
        port: Number(port) || 4370,
        serialNumber: serialNumber || `DEV-${Date.now()}`,
        location: location || "HQ Entrance",
        apiKey: `BIO-${tenantId.slice(0, 8)}-${Date.now()}`,
      },
    });
    return res.status(201).json(device);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/devices/:id/sync (P4-HR02-013: honest sync against pending buffer — never fake punch increments or forced "online")
hrAttendanceRouter.post("/devices/:id/sync", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const device = await rawPrisma.biometricDevice.findUnique({ where: { id } });
    if (!device || device.tenantId !== tenantId) {
      return res.status(404).json({ error: "Device not found" });
    }

    // Reconcile actual pending offline buffer records for this device/tenant (zero fabricated punches)
    const pendingLogs = (await rawPrisma.biometricOfflineBuffer
      ?.findMany?.({
        where: {
          tenantId,
          status: "pending",
          ...(device.serialNumber ? { deviceSn: device.serialNumber } : {}),
        },
        orderBy: { punchTime: "asc" },
        take: 250,
      })
      .catch(() => [])) || [];

    let syncedPunches = 0;
    let failedPunches = 0;
    for (const log of pendingLogs) {
      try {
        const emp = await rawPrisma.employee.findFirst({
          where: { tenantId, employeeCode: log.employeeCode, status: "active" },
          select: { id: true },
        });
        if (!emp) {
          failedPunches++;
          continue;
        }
        await AttendanceService.recordPunch(tenantId, emp.id, {
          type: String(log.punchType || "").toLowerCase() === "out" ? "check_out" : "check_in",
          timestamp: log.punchTime,
          source: "BIOMETRIC",
          deviceId: device.serialNumber || device.id,
        });
        await rawPrisma.biometricOfflineBuffer.update({
          where: { id: log.id },
          data: { status: "processed", processedAt: new Date() },
        });
        syncedPunches++;
      } catch {
        failedPunches++;
      }
    }

    const updated = await rawPrisma.biometricDevice.update({
      where: { id },
      data: {
        lastSyncAt: new Date(),
        ...(syncedPunches > 0 ? { totalPunchLogs: { increment: syncedPunches } } : {}),
      },
    });

    return res.json({
      success: true,
      syncedPunches,
      failedPunches,
      pendingChecked: pendingLogs.length,
      deviceStatus: updated.status,
      message:
        syncedPunches > 0
          ? `Synced ${syncedPunches} queued biometric punch log(s) from device buffer.`
          : `Sync check completed: 0 new buffered punches found for device '${device.deviceName}'. Device connectivity status unchanged (${updated.status}).`,
      device: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// CA-15: Removed unreachable shadowed duplicate PUT/DELETE /shifts/:id handlers (canonical handlers live earlier in router).
// FIX-054: Duplicate shadowed PUT/DELETE /policies/:id handlers removed (canonical handlers remain at lines 1559 & 1676).

// POST /api/v1/hr/attendance/timesheets (P4-HR02-013: validate hours in (0,24] & month lock)
hrAttendanceRouter.post("/timesheets", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { employeeId, date, hours, hoursWorked, description, projectId, taskId } = req.body || {};
    const rawHours = hours !== undefined ? hours : hoursWorked;

    if (!employeeId || !date || rawHours === undefined) {
      return res.status(400).json({ error: "employeeId, date, and hours are required." });
    }

    const numHours = Number(rawHours);
    if (!Number.isFinite(numHours) || numHours <= 0 || numHours > 24) {
      return res.status(400).json({
        error: "hours must be a valid number greater than 0 and at most 24.",
        code: "INVALID_HOURS",
      });
    }

    const emp = await rawPrisma.employee.findFirst({
      where: { id: String(employeeId), tenantId },
      select: { id: true, managerId: true },
    });
    if (!emp) {
      return res.status(404).json({ error: "Employee not found in this organization." });
    }

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || emp.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only create timesheets for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }

    const targetDate = new Date(date);
    if (Number.isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: "Invalid timesheet date." });
    }
    targetDate.setUTCHours(0, 0, 0, 0);

    await AttendanceService.assertMonthUnlocked(tenantId, targetDate);

    const timesheet = await rawPrisma.timesheet.create({
      data: {
        tenantId,
        employeeId: emp.id,
        date: targetDate,
        hours: Math.round(numHours * 100) / 100,
        description: description || null,
        projectId: projectId || null,
        taskId: taskId || null,
        status: "pending",
      },
    });
    return res.status(201).json(timesheet);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/hr/attendance/timesheets/:id (P4-HR02-013: block locked/approved, validate hours, enforce month lock)
hrAttendanceRouter.put("/timesheets/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { hours, hoursWorked, description, date, projectId, taskId } = req.body || {};
    const rawHours = hours !== undefined ? hours : hoursWorked;

    const existing = await rawPrisma.timesheet.findUnique({
      where: { id },
      include: { employee: { select: { id: true, managerId: true } } },
    });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || existing.employee?.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only modify timesheets for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }

    if (existing.status === "locked") {
      return res.status(409).json({
        error: "Timesheet is locked for payroll and cannot be modified.",
        code: "TIMESHEET_LOCKED",
      });
    }
    if (existing.status === "approved") {
      return res.status(403).json({ error: "Approved timesheet cannot be modified without reopening." });
    }

    let safeHours: number | undefined = undefined;
    if (rawHours !== undefined) {
      const h = Number(rawHours);
      if (!Number.isFinite(h) || h <= 0 || h > 24) {
        return res.status(400).json({
          error: "hours must be a valid number greater than 0 and at most 24.",
          code: "INVALID_HOURS",
        });
      }
      safeHours = Math.round(h * 100) / 100;
    }

    await AttendanceService.assertMonthUnlocked(tenantId, existing.date);
    let nextDate: Date | undefined = undefined;
    if (date) {
      const parsedDt = new Date(date);
      if (Number.isNaN(parsedDt.getTime())) {
        return res.status(400).json({ error: "Invalid timesheet date." });
      }
      parsedDt.setUTCHours(0, 0, 0, 0);
      await AttendanceService.assertMonthUnlocked(tenantId, parsedDt);
      nextDate = parsedDt;
    }

    const updated = await rawPrisma.timesheet.update({
      where: { id },
      data: {
        hours: safeHours,
        description: description !== undefined ? description : undefined,
        date: nextDate,
        projectId: projectId !== undefined ? projectId : undefined,
        taskId: taskId !== undefined ? taskId : undefined,
      },
    });
    return res.json(updated);
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/v1/hr/attendance/timesheets/:id (M-P1-28: Audited delete for HR/Admin on unlocked periods or self-pending)
hrAttendanceRouter.delete("/timesheets/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { id } = req.params;

    const existing = await rawPrisma.timesheet.findFirst({
      where: { id, tenantId },
      include: { employee: { select: { id: true, managerId: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: "Timesheet not found" });
    }

    const isHrAdmin = isElevatedHrAttendanceAdmin(req);
    const callerManagerEmployeeId = (req as any).callerManagerEmployeeId as string | null | undefined;
    if (!isHrAdmin && (!callerManagerEmployeeId || existing.employee?.managerId !== callerManagerEmployeeId)) {
      return res.status(403).json({
        error: "Forbidden: You can only delete timesheets for your direct reports or as an HR Administrator.",
        code: "OUT_OF_SCOPE",
      });
    }

    await AttendanceService.assertMonthUnlocked(tenantId, existing.date);

    if (!isHrAdmin && existing.status === "approved") {
      return res.status(403).json({
        error: "Forbidden: Only HR Administrators can delete an approved timesheet entry.",
        code: "APPROVED_TIMESHEET_DELETE_FORBIDDEN",
      });
    }

    await rawPrisma.timesheet.delete({ where: { id: existing.id } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "TIMESHEET_DELETE",
      entityType: "Timesheet",
      entityId: existing.id,
      oldState: {
        employeeId: existing.employeeId,
        date: existing.date,
        hours: Number(existing.hours || 0),
        status: existing.status,
      },
    }).catch(() => {});

    return res.json({
      success: true,
      deletedId: existing.id,
      message: "Timesheet entry deleted successfully",
    });
  } catch (err: any) {
    if (err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/hr/attendance/automation/jobs (P4-HR02-001: strictly scoped to req.tenantId!)
hrAttendanceRouter.get("/automation/jobs", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const jobs = await AttendanceAutomationService.getJobExecutions(tenantId);
    return res.json(jobs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/hr/attendance/automation/run
hrAttendanceRouter.post("/automation/run", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const { jobType, date, year, month } = req.body;
    const targetDate = date ? new Date(date) : new Date();

    let result;
    switch (jobType) {
      case "period_init":
        result = await AttendanceAutomationService.initializePeriod(
          tenantId,
          year || targetDate.getUTCFullYear(),
          month || targetDate.getUTCMonth() + 1
        );
        break;
      case "shift_resolve":
        result = await AttendanceAutomationService.resolveShiftRosters(tenantId, targetDate);
        break;
      case "leave_sync":
        result = await AttendanceAutomationService.syncLeavesToAttendance(tenantId, targetDate);
        break;
      case "daily_process":
        result = await AttendanceAutomationService.processDailyAttendance(tenantId, targetDate);
        break;
      case "missing_detect":
        result = await AttendanceAutomationService.detectMissingAttendance(tenantId, targetDate);
        break;
      case "overtime_calc":
        result = await AttendanceAutomationService.calculateOvertime(tenantId, targetDate);
        break;
      case "reconcile_month":
        result = await AttendanceAutomationService.reconcileMonthlyAttendance(
          tenantId,
          year || targetDate.getUTCFullYear(),
          month || targetDate.getUTCMonth() + 1
        );
        break;
      case "process_timesheets":
        result = await AttendanceAutomationService.processTimesheets(tenantId);
        break;
      default:
        return res.status(400).json({ error: `Unknown jobType: ${jobType}` });
    }

    return res.json({ message: `Job ${jobType} completed`, result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ==========================================
// ADVANCED ATTENDANCE EXPORTS & SETTINGS
// ==========================================

// GET /api/v1/hr/attendance/export/excel/monthly
hrAttendanceRouter.get("/export/excel/monthly", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
    const cycle = (String(req.query.cycle || "25_24")) as AttendanceCycle;
    const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
    const resolvedEmployeeIds = employeeIds
      ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
      : employeeId && String(employeeId).includes(",")
      ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const workbook = await AttendanceExportService.generateMonthlyExcelWorkbook(
      tenantId,
      year,
      month,
      cycle,
      {
        branchId: branchId ? String(branchId) : undefined,
        departmentId: departmentId ? String(departmentId) : undefined,
        employeeId: employeeId ? String(employeeId) : undefined,
        employeeIds: resolvedEmployeeIds,
        employmentType: employmentType ? String(employmentType) : undefined,
        includeInactive: includeInactive === "true",
      }
    );

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="attendance_monthly_${year}_${month}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate monthly Excel export" });
  }
});

// GET /api/v1/hr/attendance/export/excel/yearly
hrAttendanceRouter.get("/export/excel/yearly", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const cycle = (String(req.query.cycle || "25_24")) as AttendanceCycle;
    const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
    const resolvedEmployeeIds = employeeIds
      ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
      : employeeId && String(employeeId).includes(",")
      ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const workbook = await AttendanceExportService.generateYearlyConsolidatedWorkbook(
      tenantId,
      year,
      cycle,
      {
        branchId: branchId ? String(branchId) : undefined,
        departmentId: departmentId ? String(departmentId) : undefined,
        employeeId: employeeId ? String(employeeId) : undefined,
        employeeIds: resolvedEmployeeIds,
        employmentType: employmentType ? String(employmentType) : undefined,
        includeInactive: includeInactive === "true",
      }
    );

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="attendance_yearly_consolidated_${year}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate yearly consolidated Excel export" });
  }
});

// GET /api/v1/hr/attendance/export/pdf/monthly
hrAttendanceRouter.get("/export/pdf/monthly", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
    const cycle = (String(req.query.cycle || "25_24")) as AttendanceCycle;
    const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
    const resolvedEmployeeIds = employeeIds
      ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
      : employeeId && String(employeeId).includes(",")
      ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const pdfBuffer = await AttendanceExportService.generateMonthlyPdf(
      tenantId,
      year,
      month,
      cycle,
      {
        branchId: branchId ? String(branchId) : undefined,
        departmentId: departmentId ? String(departmentId) : undefined,
        employeeId: employeeId ? String(employeeId) : undefined,
        employeeIds: resolvedEmployeeIds,
        employmentType: employmentType ? String(employmentType) : undefined,
        includeInactive: includeInactive === "true",
      }
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="attendance_monthly_${year}_${month}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate monthly PDF export" });
  }
});

// GET /api/v1/hr/attendance/export/pdf/yearly
hrAttendanceRouter.get("/export/pdf/yearly", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const cycle = (String(req.query.cycle || "25_24")) as AttendanceCycle;
    const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
    const resolvedEmployeeIds = employeeIds
      ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
      : employeeId && String(employeeId).includes(",")
      ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const pdfBuffer = await AttendanceExportService.generateYearlyConsolidatedPdf(
      tenantId,
      year,
      cycle,
      {
        branchId: branchId ? String(branchId) : undefined,
        departmentId: departmentId ? String(departmentId) : undefined,
        employeeId: employeeId ? String(employeeId) : undefined,
        employeeIds: resolvedEmployeeIds,
        employmentType: employmentType ? String(employmentType) : undefined,
        includeInactive: includeInactive === "true",
      }
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="attendance_yearly_consolidated_${year}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate yearly consolidated PDF export" });
  }
});

// GET /api/v1/hr/attendance/export/consolidated-data
hrAttendanceRouter.get("/export/consolidated-data", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
    const cycle = (String(req.query.cycle || "25_24")) as AttendanceCycle;
    const { branchId, departmentId, employeeId, employmentType, includeInactive } = req.query;

    const data = await AttendanceExportService.getConsolidatedData(
      tenantId,
      year,
      cycle,
      {
        branchId: branchId ? String(branchId) : undefined,
        departmentId: departmentId ? String(departmentId) : undefined,
        employeeId: employeeId ? String(employeeId) : undefined,
        employmentType: employmentType ? String(employmentType) : undefined,
        includeInactive: includeInactive === "true",
      }
    );

    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve consolidated data" });
  }
});

// GET /api/v1/hr/attendance/settings/sandwich-policy
hrAttendanceRouter.get("/settings/sandwich-policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId!;
    const setting = await SandwichLeaveService.getSandwichPolicySetting(tenantId);
    return res.json(setting);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve sandwich policy" });
  }
});

// PATCH /api/v1/hr/attendance/settings/sandwich-policy
hrAttendanceRouter.patch("/settings/sandwich-policy", async (req: AuthRequest, res: Response) => {
  try {
    const elevatedRoles = ["super_admin", "admin", "hr_admin", "hr_manager", "HR Manager", "Workspace Admin", "tenant_admin"];
    if (!req.user?.roles?.some((r) => elevatedRoles.includes(r))) {
      return res.status(403).json({ error: "Forbidden: HR Administrator role required to modify organization sandwich policy." });
    }
    const tenantId = req.tenantId!;
    const { enabled } = req.body;
    if (typeof enabled !== "boolean") {
      return res.status(400).json({ error: "enabled (boolean) is required" });
    }

    const updated = await SandwichLeaveService.setSandwichPolicySetting(tenantId, enabled);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update sandwich policy" });
  }
});
