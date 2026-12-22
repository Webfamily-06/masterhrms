"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrAttendanceRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const pagination_1 = require("../lib/pagination");
const attendance_service_1 = require("../services/attendance.service");
const attendance_automation_service_1 = require("../services/attendance-automation.service");
const audit_service_1 = require("../services/audit.service");
const socket_1 = require("../socket");
const attendance_export_service_js_1 = require("../services/attendance-export.service.js");
const sandwich_leave_service_js_1 = require("../services/sandwich-leave.service.js");
const contract_lifecycle_service_js_1 = require("../services/contract-lifecycle.service.js");
const leave_service_1 = require("../services/leave.service");
exports.hrAttendanceRouter = (0, express_1.Router)();
exports.hrAttendanceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
function isElevatedHrAttendanceAdmin(req) {
    const perms = req.user?.permissions || [];
    return (leave_service_1.LeaveService.isElevatedHrUser(req.user?.roles) ||
        perms.includes("*") ||
        perms.includes("hrm.attendance.manage"));
}
async function resolveTenantTimeZone(tenantId) {
    try {
        const setting = await prisma_1.rawPrisma.setting?.findFirst?.({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                key: { in: ["defaultTimezone", "system.defaultTimezone", "timezone"] },
            },
            select: { valueJson: true },
        });
        const raw = setting?.valueJson;
        if (typeof raw === "string" && raw.trim())
            return raw.trim();
    }
    catch {
        // Fallback to IST
    }
    return "Asia/Kolkata";
}
/**
 * M-P1-10: Parse wall-clock "HH:mm" in the tenant's IANA timezone (default Asia/Kolkata)
 * into the exact UTC Date without shifting local wall-clock times by +5h30m.
 * Full ISO timestamps containing "T" are parsed directly.
 */
function parseWallClockTimeOnDate(dateYmd, timeVal, timeZone = "Asia/Kolkata") {
    if (!timeVal)
        return null;
    const trimmed = String(timeVal).trim();
    if (!trimmed)
        return null;
    if (trimmed.includes("T")) {
        const dt = new Date(trimmed);
        return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const [y, m, d] = String(dateYmd).slice(0, 10).split("-").map(Number);
    const [hh, mm] = trimmed.split(":").map(Number);
    if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm))
        return null;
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
        const partNum = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
        const wallHour = partNum("hour") === 24 ? 0 : partNum("hour");
        const tzWallAsUtcMs = Date.UTC(partNum("year"), partNum("month") - 1, partNum("day"), wallHour, partNum("minute"), partNum("second"));
        const offsetMs = tzWallAsUtcMs - guessUtcMs;
        return new Date(guessUtcMs - offsetMs);
    }
    catch {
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
exports.hrAttendanceRouter.use(async (req, res, next) => {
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
        if (req.method !== "GET" &&
            !isShiftSwapAction &&
            ADMIN_MUTATION_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`))) {
            return res.status(403).json({
                error: "Forbidden: HR Administrator privileges are required for attendance configuration and overrides.",
                code: "HR_ADMIN_REQUIRED",
            });
        }
        // Check Reporting Manager status for team views & approval actions
        const tenantId = req.tenantId;
        const callerEmp = await prisma_1.rawPrisma.employee.findFirst({
            where: { tenantId, userId: req.user.userId },
            select: { id: true },
        });
        const directReportCount = callerEmp
            ? await prisma_1.rawPrisma.employee.count({ where: { tenantId, managerId: callerEmp.id } })
            : 0;
        const isManager = Boolean(req.user?.roles?.some((r) => ["manager", "team_lead", "department_head"].includes(String(r).toLowerCase()))) ||
            directReportCount > 0;
        if (!isManager) {
            return res.status(403).json({
                error: "Forbidden: HR Administrator or Reporting Manager privileges are required.",
                code: "FORBIDDEN",
            });
        }
        req.callerManagerEmployeeId = callerEmp?.id || null;
        return next();
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Authorization check failed" });
    }
});
async function assertNotSelfOrOutOfScopeApproval(req, tenantId, targetEmployeeId) {
    const callerUserId = req.user.userId;
    const targetEmp = await prisma_1.rawPrisma.employee.findFirst({
        where: { id: targetEmployeeId, tenantId },
        select: { id: true, userId: true, managerId: true },
    });
    if (!targetEmp) {
        return { ok: false, status: 404, error: "Target employee not found", code: "NOT_FOUND" };
    }
    const callerEmp = await prisma_1.rawPrisma.employee.findFirst({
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
exports.hrAttendanceRouter.get("/departments", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const departments = await prisma_1.rawPrisma.department.findMany({
            where: { tenantId },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
        });
        return res.json({ data: departments });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/records
exports.hrAttendanceRouter.get("/records", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const pagination = (0, pagination_1.parsePaginationParams)(req, "date", 50);
        const { employeeId, branchId, departmentId, date, month, year, status } = req.query;
        const where = { tenantId };
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        if (status && status !== "all")
            where.status = String(status);
        if (date) {
            const parts = String(date).split("-");
            if (parts.length === 3) {
                where.date = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
            }
            else {
                where.date = new Date(String(date));
            }
        }
        else if (month && year) {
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
            prisma_1.rawPrisma.attendance.count({ where }),
            prisma_1.rawPrisma.attendance.findMany({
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
        const enriched = records.map((r) => ({
            ...r,
            ...attendance_service_1.AttendanceService.extractPunchLocations(r.notes),
        }));
        return res.json((0, pagination_1.formatPaginatedResponse)(enriched, total, pagination));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list attendance records" });
    }
});
// GET /api/v1/hr/attendance/matrix
exports.hrAttendanceRouter.get("/matrix", async (req, res) => {
    try {
        const tenantId = req.tenantId;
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
        // Resolve employees
        const empWhere = { tenantId, status: "active" };
        if (employeeId && employeeId !== "all")
            empWhere.id = String(employeeId);
        if (branchId && branchId !== "all")
            empWhere.branchId = String(branchId);
        if (departmentId && departmentId !== "all")
            empWhere.departmentId = String(departmentId);
        if (search) {
            empWhere.OR = [
                { firstName: { contains: String(search), mode: "insensitive" } },
                { lastName: { contains: String(search), mode: "insensitive" } },
                { employeeCode: { contains: String(search), mode: "insensitive" } },
            ];
        }
        // Wave 1: Count + paged employees + lightweight tenant-wide metadata in parallel
        const [totalEmployees, employees, attendancePolicies, holidays, sandwichSetting] = await Promise.all([
            prisma_1.rawPrisma.employee.count({ where: empWhere }),
            prisma_1.rawPrisma.employee.findMany({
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
            prisma_1.rawPrisma.attendancePolicy.findMany({
                where: { tenantId },
                select: {
                    branchId: true,
                    departmentId: true,
                    isDefault: true,
                    workingDays: true,
                    graceMinutes: true,
                    halfDayHours: true,
                    fullDayHours: true,
                    isOvertimeAllowed: true,
                },
            }),
            prisma_1.rawPrisma.holiday.findMany({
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
            }),
            sandwich_leave_service_js_1.SandwichLeaveService.getSandwichPolicySetting(tenantId),
        ]);
        const pagedEmployeeIds = employees.map((e) => e.id);
        // Wave 2: Fetch attendance/leaves/rosters strictly for the paged employee IDs with lean column selects
        const [attendanceRecords, approvedLeaves, shiftRosters] = pagedEmployeeIds.length === 0
            ? [[], [], []]
            : await Promise.all([
                prisma_1.rawPrisma.attendance.findMany({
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
                }),
                prisma_1.rawPrisma.leaveRequest.findMany({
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
                }),
                prisma_1.rawPrisma.shiftRoster.findMany({
                    where: {
                        tenantId,
                        employeeId: { in: pagedEmployeeIds },
                        rosterDate: { gte: startOfMonth, lte: endOfMonth },
                    },
                    select: {
                        employeeId: true,
                        rosterDate: true,
                        status: true,
                    },
                }),
            ]);
        const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
        const now = new Date();
        const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        // O(1) lookup map: `${empId}_${day}` -> attendance record
        const attendanceMap = new Map();
        for (const r of attendanceRecords) {
            const d = new Date(r.date);
            const dayNum = d.getUTCDate();
            attendanceMap.set(`${r.employeeId}_${dayNum}`, r);
        }
        // O(1) lookup map for leaves: `${empId}_${day}` -> leave (clamped to current month bounds)
        const leaveMap = new Map();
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
        const rosterMap = new Map();
        for (const sr of shiftRosters) {
            const d = new Date(sr.rosterDate);
            const dayNum = d.getUTCDate();
            rosterMap.set(`${sr.employeeId}_${dayNum}`, sr);
        }
        // O(1) lookup map for holidays by day-of-month
        const holidaysByDay = new Map();
        for (const h of holidays) {
            const hd = new Date(h.date);
            if (hd.getUTCFullYear() === year && hd.getUTCMonth() === month - 1) {
                const dNum = hd.getUTCDate();
                const list = holidaysByDay.get(dNum);
                if (list)
                    list.push(h);
                else
                    holidaysByDay.set(dNum, [h]);
            }
        }
        // Policy resolver per employee (branch/department match or fallback to default)
        const defaultPolicy = attendancePolicies.find((p) => p.isDefault) || attendancePolicies[0];
        const getEmployeePolicy = (emp) => {
            let policy = attendancePolicies.find((p) => p.branchId === emp.branchId && p.departmentId === emp.departmentId);
            if (!policy && emp.branchId) {
                policy = attendancePolicies.find((p) => p.branchId === emp.branchId && !p.departmentId);
            }
            if (!policy && emp.departmentId) {
                policy = attendancePolicies.find((p) => !p.branchId && p.departmentId === emp.departmentId);
            }
            return (policy ||
                defaultPolicy || {
                workingDays: "Mon,Tue,Wed,Thu,Fri",
                graceMinutes: 15,
                halfDayHours: 4.0,
                fullDayHours: 8.0,
                isOvertimeAllowed: true,
            });
        };
        // Check organization sandwich leave policy in bounded batches so we never exhaust the Prisma connection pool
        const sandwichMap = new Map();
        if (sandwichSetting.sandwichRuleEnabled) {
            const BATCH_SIZE = 3;
            for (let i = 0; i < employees.length; i += BATCH_SIZE) {
                const batch = employees.slice(i, i + BATCH_SIZE);
                await Promise.all(batch.map(async (emp) => {
                    try {
                        const sw = await sandwich_leave_service_js_1.SandwichLeaveService.evaluateEmployeeSandwichLeave(tenantId, emp.id, startOfMonth, endOfMonth, { sandwichRuleOverride: true });
                        if (sw.sandwichDates.length > 0) {
                            sandwichMap.set(emp.id, new Set(sw.sandwichDates));
                        }
                    }
                    catch {
                        // fallback gracefully
                    }
                }));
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
            const days = [];
            for (let day = 1; day <= daysInMonth; day++) {
                const curDate = new Date(Date.UTC(year, month - 1, day));
                const dayOfWeek = dayNames[curDate.getUTCDay()];
                const isFuture = curDate > todayUtc;
                const isToday = curDate.getTime() === todayUtc.getTime();
                // Check if holiday applies to this employee via O(1) day bucket lookup
                const dayHolidays = holidaysByDay.get(day);
                const holiday = dayHolidays?.find((h) => {
                    if (!h.branchIds || h.branchIds.length === 0)
                        return true;
                    return emp.branchId ? h.branchIds.includes(emp.branchId) : true;
                });
                // Check shift roster
                const roster = rosterMap.get(`${emp.id}_${day}`);
                let isWorkingDay = false;
                if (roster) {
                    if (roster.status === "weekly_off") {
                        isWorkingDay = false;
                    }
                    else {
                        isWorkingDay = true;
                    }
                }
                else {
                    isWorkingDay = workingDaysConfig.includes(dayOfWeek);
                }
                // Working day count excluding holidays
                if (isWorkingDay && !holiday) {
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
                let checkIn = null;
                let checkOut = null;
                let notes = "";
                if (isFuture) {
                    statusCode = "FUTURE";
                    displayLabel = "-";
                }
                else if (record) {
                    hours = record.hours ? Number(record.hours) : 0;
                    totalHours += hours;
                    checkIn = record.checkIn ? new Date(record.checkIn).toISOString() : null;
                    checkOut = record.checkOut ? new Date(record.checkOut).toISOString() : null;
                    notes = record.notes || "";
                    isLate = !!(record.lateMinutes && record.lateMinutes > 0) || record.status === "late";
                    isEarlyOut = !!(record.earlyOutMinutes && record.earlyOutMinutes > 0);
                    isOvertime = !!(record.overtimeMinutes && record.overtimeMinutes > 0);
                    if (record.overtimeMinutes)
                        totalOvertimeMinutes += Number(record.overtimeMinutes);
                    if (record.status === "present" || record.status === "late") {
                        statusCode = "PRESENT";
                        displayLabel = "P";
                        presentCount++;
                        if (isLate)
                            lateCount++;
                    }
                    else if (record.status === "half_day") {
                        statusCode = "HALF_DAY";
                        displayLabel = "HD";
                        halfDayCount++;
                    }
                    else if (record.status === "on_leave") {
                        statusCode = "ON_LEAVE";
                        displayLabel = "L";
                        leaveCount++;
                    }
                    else if (record.status === "absent") {
                        statusCode = "ABSENT";
                        displayLabel = "A";
                        absentCount++;
                    }
                    else {
                        statusCode = "PRESENT";
                        displayLabel = "P";
                        presentCount++;
                    }
                }
                else if (leave) {
                    statusCode = "ON_LEAVE";
                    displayLabel = "L";
                    leaveCount++;
                    notes = `Approved Leave: ${leave.leaveType?.name || "Leave"}`;
                }
                else if (empSandwichDates && empSandwichDates.has(curDate.toISOString().slice(0, 10))) {
                    statusCode = "SANDWICH_LEAVE";
                    displayLabel = "SL";
                    sandwichCount++;
                    leaveCount++;
                    notes = "Sandwich Leave: Intervening non-working day bounded by approved leaves";
                }
                else if (holiday) {
                    statusCode = "HOLIDAY";
                    displayLabel = "H";
                    holidayCount++;
                    notes = `Holiday: ${holiday.name}`;
                }
                else if (!isWorkingDay) {
                    statusCode = "WEEKLY_OFF";
                    displayLabel = "WO";
                    weeklyOffCount++;
                }
                else if (isToday) {
                    statusCode = "NOT_ADDED";
                    displayLabel = "?";
                }
                else {
                    // Elapsed working day without punch is Absent
                    statusCode = "ABSENT";
                    displayLabel = "A";
                    absentCount++;
                }
                const locations = attendance_service_1.AttendanceService.extractPunchLocations(notes);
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
            const attendancePercentage = empWorkingDays > 0 ? Math.round((totalActiveDays / empWorkingDays) * 100) : 100;
            return {
                employee: {
                    id: emp.id,
                    name: `${emp.firstName} ${emp.lastName}`.trim(),
                    code: emp.employeeCode,
                    designation: emp.designation?.name || "Staff",
                    department: emp.department?.name || "General",
                    branch: emp.branch?.name || "HQ",
                    avatarUrl: emp.user?.profile?.avatarUrl || null,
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
        const totalOvertimeHours = Math.round(matrixRows.reduce((acc, r) => acc + r.summary.totalOvertimeMinutes, 0) / 60);
        const totalWorkingDays = matrixRows.length > 0 ? Math.max(...matrixRows.map((r) => r.summary.totalWorkingDays)) : 0;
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate attendance matrix" });
    }
});
// POST /api/v1/hr/attendance/records (Manual adjustments)
exports.hrAttendanceRouter.post("/records", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { employeeId, date, checkIn, checkOut, status, hours, notes } = req.body;
        if (!employeeId || !date || !notes) {
            return res.status(400).json({ error: "employeeId, date, and notes (reason) are required." });
        }
        // Contract boundary validation
        const boundary = await contract_lifecycle_service_js_1.ContractLifecycleService.validateAttendanceContractBoundary({
            tenantId,
            employeeId,
            date,
        });
        if (!boundary.allowed) {
            return res.status(400).json({ error: boundary.reason });
        }
        const record = await attendance_service_1.AttendanceService.adjustAttendance(tenantId, { employeeId, date, checkIn, checkOut, status, hours: Number(hours), notes }, req.user.userId);
        return res.status(201).json(record);
    }
    catch (err) {
        if (err.code === "PERIOD_LOCKED") {
            return res.status(423).json({ error: err.message });
        }
        return res.status(500).json({ error: err.message || "Failed to adjust attendance" });
    }
});
// POST /api/v1/hr/attendance/records/bulk (Bulk Attendance Entry)
exports.hrAttendanceRouter.post("/records/bulk", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { employeeIds, date, checkIn, checkOut, status = "present", hours, breakMinutes, notes, overwriteExisting = true, } = req.body;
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
        await attendance_service_1.AttendanceService.assertMonthUnlocked(tenantId, targetDate);
        // Validate employees belong to tenant (deduplicated)
        const uniqueEmpIds = Array.from(new Set(employeeIds.map(String).filter(Boolean)));
        const validEmployees = await prisma_1.rawPrisma.employee.findMany({
            where: {
                id: { in: uniqueEmpIds },
                tenantId,
            },
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
        });
        if (validEmployees.length === 0) {
            return res.status(404).json({ error: "No valid employees found for tenant.", invalidEmployeeIds: uniqueEmpIds });
        }
        const validEmpIdSet = new Set(validEmployees.map((e) => e.id));
        const invalidEmployeeIds = uniqueEmpIds.filter((id) => !validEmpIdSet.has(id));
        // Validate contract boundaries across employees
        for (const emp of validEmployees) {
            const boundary = await contract_lifecycle_service_js_1.ContractLifecycleService.validateAttendanceContractBoundary({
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
        const inTime = checkIn ? new Date(`${date.slice(0, 10)}T${checkIn.length === 5 ? checkIn + ":00" : checkIn}`) : null;
        const outTime = checkOut ? new Date(`${date.slice(0, 10)}T${checkOut.length === 5 ? checkOut + ":00" : checkOut}`) : null;
        let computedHours = hours ? Number(hours) : null;
        if (computedHours === null && inTime && outTime) {
            const diffMs = outTime.getTime() - inTime.getTime();
            if (diffMs > 0) {
                const breakMs = (breakMinutes ? Number(breakMinutes) : 60) * 60 * 1000;
                computedHours = Math.max(0, Math.round(((diffMs - breakMs) / (1000 * 60 * 60)) * 10) / 10);
            }
        }
        const results = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const outcome = [];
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
                        status,
                        hours: computedHours,
                        notes,
                        source: "MANUAL",
                    },
                    update: {
                        checkIn: inTime !== null ? inTime : undefined,
                        checkOut: outTime !== null ? outTime : undefined,
                        status,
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
            await audit_service_1.AuditService.logAudit({
                tenantId,
                userId: req.user.userId,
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
            }, tx);
            return outcome;
        });
        const succeeded = results.filter((r) => r.status === "success").length;
        const skipped = results.filter((r) => r.status === "skipped").length;
        const failed = invalidEmployeeIds.length;
        const isPartial = failed > 0;
        (0, socket_1.broadcastToTenant)(tenantId, "attendance.bulk_updated", {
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
    }
    catch (err) {
        if (err.code === "PERIOD_LOCKED") {
            return res.status(423).json({ error: err.message });
        }
        return res.status(500).json({ error: err.message || "Failed to process bulk attendance" });
    }
});
// GET /api/v1/hr/attendance/month-lock
exports.hrAttendanceRouter.get("/month-lock", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
        const lock = await prisma_1.rawPrisma.attendanceMonthLock.findUnique({
            where: {
                tenantId_year_month: { tenantId, year, month },
            },
        });
        return res.json({ year, month, isLocked: !!lock?.isLocked, lockedAt: lock?.lockedAt, notes: lock?.notes });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/month-lock
exports.hrAttendanceRouter.post("/month-lock", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { year, month, isLocked, notes } = req.body;
        if (!year || !month || typeof isLocked !== "boolean") {
            return res.status(400).json({ error: "year, month, and isLocked boolean are required." });
        }
        const lock = await attendance_service_1.AttendanceService.setMonthLock(tenantId, Number(year), Number(month), isLocked, req.user.userId, notes);
        return res.json(lock);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/live (Today attendance punch live board — M-P1-11 distinct-employee math)
exports.hrAttendanceRouter.get("/live", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const now = new Date();
        const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        const [totalActive, punches, leaves] = await Promise.all([
            prisma_1.rawPrisma.employee.count({ where: { tenantId, status: "active" } }),
            prisma_1.rawPrisma.attendance.findMany({
                where: { tenantId, date: today },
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
            }),
            prisma_1.rawPrisma.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "approved",
                    startDate: { lte: today },
                    endDate: { gte: today },
                },
                include: { employee: true, leaveType: true },
            }),
        ]);
        // Count distinct employees across punches and approved leaves so on_leave rows are never double-subtracted
        const leaveEmployeeIds = new Set(leaves.map((l) => l.employeeId));
        const presentOrPunchedEmployeeIds = new Set();
        for (const p of punches) {
            const st = String(p.status || "").toLowerCase();
            if (st === "on_leave") {
                leaveEmployeeIds.add(p.employeeId);
            }
            else if (p.checkIn || p.checkOut || ["present", "late", "half_day", "wfh"].includes(st)) {
                presentOrPunchedEmployeeIds.add(p.employeeId);
            }
        }
        const accountedEmployeeIds = new Set([
            ...presentOrPunchedEmployeeIds,
            ...leaveEmployeeIds,
        ]);
        const checkedInCount = punches.filter((p) => String(p.status || "").toLowerCase() !== "on_leave" && Boolean(p.checkIn) && !p.checkOut).length;
        const checkedOutCount = punches.filter((p) => String(p.status || "").toLowerCase() !== "on_leave" && Boolean(p.checkOut)).length;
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/daily-reports (M-P1-11: Unifies ESS daily work reports + attendance + late-inclusive totalPresent)
exports.hrAttendanceRouter.get("/daily-reports", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { date, status, sort = "desc", year } = req.query;
        const d = date ? new Date(String(date)) : new Date();
        const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
        const targetDateStr = safeDate.toISOString().slice(0, 10);
        const targetDate = new Date(Date.UTC(safeDate.getUTCFullYear(), safeDate.getUTCMonth(), safeDate.getUTCDate()));
        const nextDay = new Date(Date.UTC(safeDate.getUTCFullYear(), safeDate.getUTCMonth(), safeDate.getUTCDate() + 1));
        const trendYear = year && !Number.isNaN(Number(year)) ? Number(year) : targetDate.getUTCFullYear();
        const yearStart = new Date(Date.UTC(trendYear, 0, 1));
        const yearEnd = new Date(Date.UTC(trendYear, 11, 31, 23, 59, 59, 999));
        const attWhere = {
            tenantId,
            date: { gte: targetDate, lt: nextDay },
        };
        if (status && status !== "all") {
            attWhere.status = String(status);
        }
        const [attendanceList, totalPresent, totalAbsent, completedProjectTasks, pendingProjectTasks, yearRecords, dailyReportSettings, legacyDailyTodoReports,] = await Promise.all([
            prisma_1.rawPrisma.attendance.findMany({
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
            }),
            // M-P1-11: Include late & half_day punches inside totalPresent
            prisma_1.rawPrisma.attendance.count({
                where: {
                    tenantId,
                    date: { gte: targetDate, lt: nextDay },
                    status: { in: ["present", "late", "half_day"] },
                },
            }),
            prisma_1.rawPrisma.attendance.count({
                where: {
                    tenantId,
                    date: { gte: targetDate, lt: nextDay },
                    status: { in: ["absent", "on_leave"] },
                },
            }),
            prisma_1.rawPrisma.projectTask?.count
                ? prisma_1.rawPrisma.projectTask
                    .count({
                    where: { project: { tenantId }, status: "completed" },
                })
                    .catch(() => 0)
                : Promise.resolve(0),
            prisma_1.rawPrisma.projectTask?.count
                ? prisma_1.rawPrisma.projectTask
                    .count({
                    where: { project: { tenantId }, status: { not: "completed" } },
                })
                    .catch(() => 0)
                : Promise.resolve(0),
            prisma_1.rawPrisma.attendance.findMany({
                where: {
                    tenantId,
                    date: { gte: yearStart, lte: yearEnd },
                    status: { in: ["present", "late", "half_day", "absent"] },
                },
                select: { date: true, status: true },
            }),
            prisma_1.rawPrisma.setting?.findMany
                ? prisma_1.rawPrisma.setting
                    .findMany({
                    where: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        group: "daily_work_reports",
                    },
                })
                    .catch(() => [])
                : Promise.resolve([]),
            prisma_1.rawPrisma.workspaceTodo?.findMany
                ? prisma_1.rawPrisma.workspaceTodo
                    .findMany({
                    where: {
                        tenantId,
                        tag: "daily_report",
                        dueDate: { gte: targetDate, lt: nextDay },
                    },
                })
                    .catch(() => [])
                : Promise.resolve([]),
        ]);
        const reportByEmpId = new Map();
        const reportByUserId = new Map();
        for (const s of dailyReportSettings || []) {
            const val = (s.valueJson && typeof s.valueJson === "object" ? s.valueJson : null);
            if (!val)
                continue;
            const rDate = String(val.date || "").slice(0, 10);
            if (rDate !== targetDateStr)
                continue;
            const parsed = {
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
            if (parsed.employeeId)
                reportByEmpId.set(parsed.employeeId, parsed);
            if (parsed.userId)
                reportByUserId.set(parsed.userId, parsed);
        }
        for (const row of legacyDailyTodoReports || []) {
            let parsedJson = {};
            try {
                parsedJson = row.description ? JSON.parse(row.description) : {};
            }
            catch {
                parsedJson = { summary: row.description || "" };
            }
            const rDate = String(parsedJson.date || targetDateStr).slice(0, 10);
            if (rDate !== targetDateStr)
                continue;
            if (row.userId && reportByUserId.has(row.userId))
                continue;
            const parsed = {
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
            if (parsed.employeeId)
                reportByEmpId.set(parsed.employeeId, parsed);
            if (parsed.userId)
                reportByUserId.set(parsed.userId, parsed);
        }
        // Resolve employees for any daily reports that don't have a matching attendance punch on this date
        const matchedReportIds = new Set();
        const records = attendanceList.map((a) => {
            const dr = reportByEmpId.get(a.employeeId) ||
                (a.employee?.userId ? reportByUserId.get(a.employee.userId) : undefined) ||
                null;
            if (dr)
                matchedReportIds.add(dr.id);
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
        const allParsedReports = Array.from(new Map([...reportByEmpId.values(), ...reportByUserId.values()].map((r) => [r.id, r])).values());
        const unmatchedReports = allParsedReports.filter((r) => !matchedReportIds.has(r.id));
        if (unmatchedReports.length > 0 && (!status || status === "all" || status === "present")) {
            const lookupEmpIds = unmatchedReports.map((r) => r.employeeId).filter(Boolean);
            const lookupUserIds = unmatchedReports.map((r) => r.userId).filter(Boolean);
            const extraEmps = lookupEmpIds.length > 0 || lookupUserIds.length > 0
                ? await prisma_1.rawPrisma.employee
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
                })
                    .catch(() => [])
                : [];
            const empById = new Map(extraEmps.map((e) => [e.id, e]));
            const empByUserId = new Map(extraEmps.filter((e) => e.userId).map((e) => [e.userId, e]));
            for (const dr of unmatchedReports) {
                const emp = (dr.employeeId && empById.get(dr.employeeId)) || (dr.userId && empByUserId.get(dr.userId)) || null;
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
        const presentByMonth = new Array(12).fill(0);
        const absentByMonth = new Array(12).fill(0);
        for (const r of yearRecords) {
            const mIdx = new Date(r.date).getUTCMonth();
            if (r.status === "absent")
                absentByMonth[mIdx]++;
            else
                presentByMonth[mIdx]++;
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load daily reports" });
    }
});
// Helper: compute net working hours from HH:mm start/end & break minutes
function computeWorkingHours(startTime, endTime, breakMinutes) {
    const [sh, sm] = String(startTime || "09:00").split(":").map(Number);
    const [eh, em] = String(endTime || "18:00").split(":").map(Number);
    if (isNaN(sh) || isNaN(eh))
        return 8.0;
    let startTotal = sh * 60 + (sm || 0);
    let endTotal = eh * 60 + (em || 0);
    if (endTotal <= startTotal)
        endTotal += 24 * 60; // overnight / night shift
    const netMinutes = Math.max(0, endTotal - startTotal - (Number(breakMinutes) || 0));
    return Math.round((netMinutes / 60) * 10) / 10;
}
// GET /api/v1/hr/attendance/policies
exports.hrAttendanceRouter.get("/policies", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const [policies, metaRows] = await Promise.all([
            prisma_1.rawPrisma.attendancePolicy.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
            }),
            prisma_1.rawPrisma.setting.findMany({
                where: { scope: "TENANT", scopeId: tenantId, group: "policy_meta" },
            }),
        ]);
        const metaMap = new Map();
        for (const m of metaRows) {
            metaMap.set(m.key, m.valueJson || {});
        }
        const enriched = policies.map((p) => {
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/policies
exports.hrAttendanceRouter.post("/policies", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { name, code, description, workingDays, graceMinutes, lateArrivalGrace, earlyDepartureGrace, overtimeRatePerHour, halfDayHours, fullDayHours, isDefault, branchId, departmentId, status, } = req.body;
        if (!name?.trim()) {
            return res.status(400).json({ error: "Policy Name is required." });
        }
        const lateGrace = Number(lateArrivalGrace ?? graceMinutes ?? 15);
        const earlyGrace = Number(earlyDepartureGrace ?? lateGrace);
        const otRate = Number(overtimeRatePerHour ?? 150);
        const policyStatus = status === "inactive" ? "inactive" : "active";
        const policy = await prisma_1.rawPrisma.attendancePolicy.create({
            data: {
                tenantId,
                name: name.trim(),
                code: code || `POL-${Date.now()}`,
                description: description?.trim() || null,
                workingDays: workingDays || "Mon,Tue,Wed,Thu,Fri",
                graceMinutes: isNaN(lateGrace) ? 15 : lateGrace,
                halfDayHours: Number(halfDayHours) || 4.0,
                fullDayHours: Number(fullDayHours) || 8.0,
                isDefault: !!isDefault,
                branchId: branchId || null,
                departmentId: departmentId || null,
            },
        });
        await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/policies/:id
exports.hrAttendanceRouter.put("/policies/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.attendancePolicy.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Attendance policy not found." });
        }
        const { name, description, graceMinutes, lateArrivalGrace, earlyDepartureGrace, overtimeRatePerHour, status, } = req.body;
        const lateGrace = Number(lateArrivalGrace ?? graceMinutes ?? existing.graceMinutes ?? 15);
        const earlyGrace = Number(earlyDepartureGrace ?? lateGrace);
        const otRate = Number(overtimeRatePerHour ?? 150);
        const policyStatus = status === "inactive" ? "inactive" : "active";
        const updated = await prisma_1.rawPrisma.attendancePolicy.update({
            where: { id },
            data: {
                name: name !== undefined ? String(name).trim() : undefined,
                description: description !== undefined ? String(description).trim() : undefined,
                graceMinutes: isNaN(lateGrace) ? undefined : lateGrace,
            },
        });
        const metaKey = `policy_meta:${id}`;
        const existingMeta = await prisma_1.rawPrisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
        });
        const metaPayload = {
            lateArrivalGrace: lateGrace,
            earlyDepartureGrace: earlyGrace,
            overtimeRatePerHour: otRate,
            status: policyStatus,
        };
        if (existingMeta) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existingMeta.id },
                data: { valueJson: metaPayload, updatedBy: actorId },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PATCH /api/v1/hr/attendance/policies/:id/status
exports.hrAttendanceRouter.patch("/policies/:id/status", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { id } = req.params;
        const nextStatus = req.body?.status === "inactive" ? "inactive" : "active";
        const existing = await prisma_1.rawPrisma.attendancePolicy.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Attendance policy not found." });
        }
        const metaKey = `policy_meta:${id}`;
        const existingMeta = await prisma_1.rawPrisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
        });
        const prev = existingMeta?.valueJson || {};
        const nextMeta = { ...prev, status: nextStatus };
        if (existingMeta) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existingMeta.id },
                data: { valueJson: nextMeta, updatedBy: actorId },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/policies/:id
exports.hrAttendanceRouter.delete("/policies/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.attendancePolicy.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Attendance policy not found." });
        }
        await prisma_1.rawPrisma.setting.deleteMany({
            where: { scope: "TENANT", scopeId: tenantId, key: `policy_meta:${id}` },
        });
        await prisma_1.rawPrisma.attendancePolicy.delete({ where: { id } });
        return res.json({ success: true, message: "Attendance policy deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/regularizations
exports.hrAttendanceRouter.get("/regularizations", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const regularizations = await prisma_1.rawPrisma.attendanceRegularization.findMany({
            where: { tenantId },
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
        });
        return res.json(regularizations);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/regularizations (HR manual regularization entry)
exports.hrAttendanceRouter.post("/regularizations", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { employeeId, attendanceDate, proposedIn, proposedOut, reason } = req.body;
        if (!employeeId || !attendanceDate || !reason?.trim()) {
            return res.status(400).json({ error: "Employee, attendance date, and reason are required." });
        }
        const emp = await prisma_1.rawPrisma.employee.findFirst({ where: { id: employeeId, tenantId } });
        if (!emp)
            return res.status(404).json({ error: "Employee not found." });
        const tenantTz = await resolveTenantTimeZone(tenantId);
        const targetDateStr = String(attendanceDate).slice(0, 10);
        const targetDate = new Date(`${targetDateStr}T00:00:00.000Z`);
        const existingAtt = await prisma_1.rawPrisma.attendance.findUnique({
            where: {
                tenantId_employeeId_date: {
                    tenantId,
                    employeeId,
                    date: targetDate,
                },
            },
        });
        const created = await prisma_1.rawPrisma.attendanceRegularization.create({
            data: {
                tenantId,
                employeeId,
                attendanceDate: targetDate,
                proposedIn: parseWallClockTimeOnDate(targetDateStr, proposedIn, tenantTz),
                proposedOut: parseWallClockTimeOnDate(targetDateStr, proposedOut, tenantTz),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/regularizations/:id
exports.hrAttendanceRouter.put("/regularizations/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { attendanceDate, proposedIn, proposedOut, reason } = req.body;
        const existing = await prisma_1.rawPrisma.attendanceRegularization.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Regularization request not found." });
        }
        const tenantTz = await resolveTenantTimeZone(tenantId);
        const baseDateStr = attendanceDate
            ? String(attendanceDate).slice(0, 10)
            : existing.attendanceDate.toISOString().slice(0, 10);
        const baseDate = new Date(`${baseDateStr}T00:00:00.000Z`);
        const parsedIn = proposedIn !== undefined ? parseWallClockTimeOnDate(baseDateStr, proposedIn, tenantTz) : undefined;
        const parsedOut = proposedOut !== undefined ? parseWallClockTimeOnDate(baseDateStr, proposedOut, tenantTz) : undefined;
        const updated = await prisma_1.rawPrisma.attendanceRegularization.update({
            where: { id },
            data: {
                attendanceDate: baseDate,
                proposedIn: parsedIn === null ? undefined : parsedIn,
                proposedOut: parsedOut === null ? undefined : parsedOut,
                reason: reason !== undefined ? String(reason).trim() : undefined,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/regularizations/:id
exports.hrAttendanceRouter.delete("/regularizations/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.attendanceRegularization.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Regularization request not found." });
        }
        await prisma_1.rawPrisma.attendanceRegularization.delete({ where: { id } });
        return res.json({ success: true, message: "Regularization request deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/regularizations/:id/action
exports.hrAttendanceRouter.post("/regularizations/:id/action", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { action, comments } = req.body; // 'approve' | 'reject'
        const reg = await prisma_1.rawPrisma.attendanceRegularization.findUnique({
            where: { id },
            include: { employee: true },
        });
        if (!reg || reg.tenantId !== tenantId) {
            return res.status(404).json({ error: "Regularization request not found" });
        }
        const authCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, reg.employeeId);
        if (!authCheck.ok) {
            return res.status(authCheck.status).json({ error: authCheck.error, code: authCheck.code });
        }
        if (action === "approve") {
            await attendance_service_1.AttendanceService.assertMonthUnlocked(tenantId, reg.attendanceDate);
            const updated = await prisma_1.rawPrisma.$transaction(async (tx) => {
                const item = await tx.attendanceRegularization.update({
                    where: { id },
                    data: {
                        status: "APPROVED",
                        approverId: req.user.userId,
                        reviewedAt: new Date(),
                        reviewComments: comments || null,
                    },
                });
                // Update attendance record
                const hours = reg.proposedIn && reg.proposedOut
                    ? Math.round(((reg.proposedOut.getTime() - reg.proposedIn.getTime()) / (1000 * 60 * 60)) * 100) / 100
                    : 8.0;
                await tx.attendance.upsert({
                    where: {
                        tenantId_employeeId_date: {
                            tenantId,
                            employeeId: reg.employeeId,
                            date: reg.attendanceDate,
                        },
                    },
                    create: {
                        tenantId,
                        employeeId: reg.employeeId,
                        date: reg.attendanceDate,
                        checkIn: reg.proposedIn,
                        checkOut: reg.proposedOut,
                        hours,
                        status: "present",
                        notes: `Regularized: ${reg.reason}`,
                        source: "REGULARIZATION",
                    },
                    update: {
                        checkIn: reg.proposedIn || undefined,
                        checkOut: reg.proposedOut || undefined,
                        hours,
                        status: "present",
                        notes: `Regularized: ${reg.reason}`,
                        source: "REGULARIZATION",
                    },
                });
                return item;
            });
            return res.json(updated);
        }
        else {
            const rejected = await prisma_1.rawPrisma.attendanceRegularization.update({
                where: { id },
                data: {
                    status: "REJECTED",
                    approverId: req.user.userId,
                    reviewedAt: new Date(),
                    reviewComments: comments || null,
                },
            });
            return res.json(rejected);
        }
    }
    catch (err) {
        if (err.code === "PERIOD_LOCKED")
            return res.status(423).json({ error: err.message });
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/shifts
exports.hrAttendanceRouter.get("/shifts", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const [shifts, metaRows] = await Promise.all([
            prisma_1.rawPrisma.shiftDefinition.findMany({
                where: { tenantId },
                orderBy: { createdAt: "asc" },
            }),
            prisma_1.rawPrisma.setting.findMany({
                where: { scope: "TENANT", scopeId: tenantId, group: "shift_meta" },
            }),
        ]);
        const metaMap = new Map();
        for (const m of metaRows)
            metaMap.set(m.key, m.valueJson || {});
        const enriched = shifts.map((s) => {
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/shifts
exports.hrAttendanceRouter.post("/shifts", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { name, code, description, startTime, endTime, breakMinutes, breakStartTime, breakEndTime, gracePeriodMinutes, isNightShift, isOvertimeEligible, color, status, } = req.body;
        if (!name?.trim()) {
            return res.status(400).json({ error: "Shift Name is required." });
        }
        const startVal = startTime || "09:00";
        const endVal = endTime || "18:00";
        const breakVal = Number(breakMinutes ?? 60);
        const graceVal = Number(gracePeriodMinutes ?? 15);
        const nightFlag = Boolean(isNightShift);
        const shiftStatus = status === "inactive" ? "inactive" : "active";
        const shift = await prisma_1.rawPrisma.shiftDefinition.create({
            data: {
                tenantId,
                name: name.trim(),
                code: code || name.trim().slice(0, 4).toUpperCase(),
                startTime: startVal,
                endTime: endVal,
                breakMinutes: isNaN(breakVal) ? 60 : breakVal,
                isOvertimeEligible: isOvertimeEligible !== false,
                color: color || (nightFlag ? "slate" : "blue"),
            },
        });
        const metaPayload = {
            description: description?.trim() || "",
            breakStartTime: breakStartTime || "",
            breakEndTime: breakEndTime || "",
            gracePeriodMinutes: isNaN(graceVal) ? 15 : graceVal,
            isNightShift: nightFlag,
            status: shiftStatus,
        };
        await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/shifts/:id
exports.hrAttendanceRouter.put("/shifts/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift not found." });
        }
        const { name, description, startTime, endTime, breakMinutes, breakStartTime, breakEndTime, gracePeriodMinutes, isNightShift, status, } = req.body;
        const updated = await prisma_1.rawPrisma.shiftDefinition.update({
            where: { id },
            data: {
                name: name !== undefined ? String(name).trim() : undefined,
                startTime: startTime || undefined,
                endTime: endTime || undefined,
                breakMinutes: breakMinutes !== undefined ? Number(breakMinutes) : undefined,
            },
        });
        const metaKey = `shift_meta:${id}`;
        const existingMeta = await prisma_1.rawPrisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
        });
        const prev = existingMeta?.valueJson || {};
        const metaPayload = {
            description: description !== undefined ? String(description).trim() : prev.description || "",
            breakStartTime: breakStartTime !== undefined ? breakStartTime : prev.breakStartTime || "",
            breakEndTime: breakEndTime !== undefined ? breakEndTime : prev.breakEndTime || "",
            gracePeriodMinutes: gracePeriodMinutes !== undefined ? Number(gracePeriodMinutes) : Number(prev.gracePeriodMinutes ?? 15),
            isNightShift: isNightShift !== undefined ? Boolean(isNightShift) : Boolean(prev.isNightShift),
            status: status === "inactive" ? "inactive" : status === "active" ? "active" : prev.status || "active",
        };
        if (existingMeta) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existingMeta.id },
                data: { valueJson: metaPayload, updatedBy: actorId },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PATCH /api/v1/hr/attendance/shifts/:id/status
exports.hrAttendanceRouter.patch("/shifts/:id/status", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const actorId = req.user?.userId || "system";
        const { id } = req.params;
        const nextStatus = req.body?.status === "inactive" ? "inactive" : "active";
        const existing = await prisma_1.rawPrisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift not found." });
        }
        const metaKey = `shift_meta:${id}`;
        const existingMeta = await prisma_1.rawPrisma.setting.findFirst({
            where: { scope: "TENANT", scopeId: tenantId, key: metaKey },
        });
        const prev = existingMeta?.valueJson || {};
        const nextMeta = { ...prev, status: nextStatus };
        if (existingMeta) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existingMeta.id },
                data: { valueJson: nextMeta, updatedBy: actorId },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/shifts/:id
exports.hrAttendanceRouter.delete("/shifts/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift not found." });
        }
        await prisma_1.rawPrisma.setting.deleteMany({
            where: { scope: "TENANT", scopeId: tenantId, key: `shift_meta:${id}` },
        });
        await prisma_1.rawPrisma.shiftDefinition.delete({ where: { id } });
        return res.json({ success: true, message: "Shift deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/shifts/rosters
exports.hrAttendanceRouter.get("/shifts/rosters", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const now = new Date();
        const month = parseInt(String(req.query.month || now.getUTCMonth() + 1), 10);
        const year = parseInt(String(req.query.year || now.getUTCFullYear()), 10);
        const start = new Date(Date.UTC(year, month - 1, 1));
        const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));
        const rosters = await prisma_1.rawPrisma.shiftRoster.findMany({
            where: {
                tenantId,
                rosterDate: { gte: start, lte: end },
            },
            include: {
                employee: {
                    select: { id: true, firstName: true, lastName: true, employeeCode: true },
                },
                shift: true,
            },
            orderBy: { rosterDate: "asc" },
        });
        return res.json(rosters);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/shifts/rosters
exports.hrAttendanceRouter.post("/shifts/rosters", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { employeeId, shiftId, rosterDate, notes } = req.body;
        const date = new Date(rosterDate);
        date.setUTCHours(0, 0, 0, 0);
        const roster = await prisma_1.rawPrisma.shiftRoster.upsert({
            where: {
                tenantId_employeeId_rosterDate: {
                    tenantId,
                    employeeId,
                    rosterDate: date,
                },
            },
            create: {
                tenantId,
                employeeId,
                shiftId,
                rosterDate: date,
                notes,
            },
            update: {
                shiftId,
                notes,
            },
        });
        return res.status(201).json(roster);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/shifts/swaps
exports.hrAttendanceRouter.get("/shifts/swaps", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const swaps = await prisma_1.rawPrisma.shiftSwapRequest.findMany({
            where: { tenantId },
            include: {
                requesterEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
                targetEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
            },
            orderBy: { createdAt: "desc" },
        });
        return res.json(swaps);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/shifts/swaps/:id/action
exports.hrAttendanceRouter.post("/shifts/swaps/:id/action", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { action, notes } = req.body; // 'approve' | 'reject'
        const swap = await prisma_1.rawPrisma.shiftSwapRequest.findUnique({ where: { id } });
        if (!swap || swap.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift swap request not found" });
        }
        const swapAuthCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, swap.requesterEmployeeId);
        if (!swapAuthCheck.ok) {
            return res.status(swapAuthCheck.status).json({ error: swapAuthCheck.error, code: swapAuthCheck.code });
        }
        const updated = await prisma_1.rawPrisma.shiftSwapRequest.update({
            where: { id },
            data: {
                status: action === "approve" ? "approved" : "rejected",
                managerNotes: notes || null,
                approvedAt: action === "approve" ? new Date() : null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/timesheets
exports.hrAttendanceRouter.get("/timesheets", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { status, employeeId } = req.query;
        const where = { tenantId };
        if (status && status !== "all")
            where.status = String(status);
        if (employeeId && employeeId !== "all")
            where.employeeId = String(employeeId);
        const timesheets = await prisma_1.rawPrisma.timesheet.findMany({
            where,
            include: {
                employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
                project: { select: { id: true, name: true } },
            },
            orderBy: { date: "desc" },
        });
        return res.json(timesheets);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/timesheets/:id/action
exports.hrAttendanceRouter.post("/timesheets/:id/action", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { action, reviewNotes } = req.body;
        const item = await prisma_1.rawPrisma.timesheet.findUnique({ where: { id } });
        if (!item || item.tenantId !== tenantId) {
            return res.status(404).json({ error: "Timesheet not found" });
        }
        const tsAuthCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, item.employeeId);
        if (!tsAuthCheck.ok) {
            return res.status(tsAuthCheck.status).json({ error: tsAuthCheck.error, code: tsAuthCheck.code });
        }
        const updated = await prisma_1.rawPrisma.timesheet.update({
            where: { id },
            data: {
                status: action === "approve" ? "approved" : "rejected",
                reviewedBy: req.user.userId,
                reviewedAt: new Date(),
                reviewNotes: reviewNotes || null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/overtime
exports.hrAttendanceRouter.get("/overtime", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const requests = await prisma_1.rawPrisma.overtimeRequest.findMany({
            where: { tenantId },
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
        });
        return res.json(requests);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/overtime/:id/action
exports.hrAttendanceRouter.post("/overtime/:id/action", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { action, reviewRemarks } = req.body;
        const item = await prisma_1.rawPrisma.overtimeRequest.findUnique({ where: { id } });
        if (!item || item.tenantId !== tenantId) {
            return res.status(404).json({ error: "Overtime request not found" });
        }
        const otAuthCheck = await assertNotSelfOrOutOfScopeApproval(req, tenantId, item.employeeId);
        if (!otAuthCheck.ok) {
            return res.status(otAuthCheck.status).json({ error: otAuthCheck.error, code: otAuthCheck.code });
        }
        const updated = await prisma_1.rawPrisma.overtimeRequest.update({
            where: { id },
            data: {
                status: action === "approve" ? "approved" : "rejected",
                reviewedBy: req.user.userId,
                reviewedAt: new Date(),
                reviewRemarks: reviewRemarks || null,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/devices
exports.hrAttendanceRouter.get("/devices", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const devices = await prisma_1.rawPrisma.biometricDevice.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
        });
        return res.json(devices);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/devices
exports.hrAttendanceRouter.post("/devices", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { deviceName, deviceModel, deviceType, ipAddress, port, serialNumber, location } = req.body;
        const device = await prisma_1.rawPrisma.biometricDevice.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/devices/:id/sync
exports.hrAttendanceRouter.post("/devices/:id/sync", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const device = await prisma_1.rawPrisma.biometricDevice.findUnique({ where: { id } });
        if (!device || device.tenantId !== tenantId) {
            return res.status(404).json({ error: "Device not found" });
        }
        const updated = await prisma_1.rawPrisma.biometricDevice.update({
            where: { id },
            data: {
                lastSyncAt: new Date(),
                status: "online",
                totalPunchLogs: { increment: 1 },
            },
        });
        return res.json({ message: "Device sync triggered successfully", device: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/shifts/:id
exports.hrAttendanceRouter.put("/shifts/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { name, code, startTime, endTime, breakMinutes, isOvertimeEligible, color } = req.body;
        const existing = await prisma_1.rawPrisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift not found" });
        }
        const updated = await prisma_1.rawPrisma.shiftDefinition.update({
            where: { id },
            data: {
                name: name !== undefined ? name : undefined,
                code: code !== undefined ? code : undefined,
                startTime: startTime !== undefined ? startTime : undefined,
                endTime: endTime !== undefined ? endTime : undefined,
                breakMinutes: breakMinutes !== undefined ? Number(breakMinutes) : undefined,
                isOvertimeEligible: isOvertimeEligible !== undefined ? !!isOvertimeEligible : undefined,
                color: color !== undefined ? color : undefined,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/shifts/:id
exports.hrAttendanceRouter.delete("/shifts/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Shift not found" });
        }
        const activeRostersCount = await prisma_1.rawPrisma.shiftRoster.count({
            where: { tenantId, shiftId: id },
        });
        if (activeRostersCount > 0) {
            return res.status(400).json({
                error: `Cannot delete shift with ${activeRostersCount} active roster assignments. Reassign rosters first.`,
            });
        }
        await prisma_1.rawPrisma.shiftDefinition.delete({ where: { id } });
        return res.json({ message: "Shift definition deleted successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/policies/:id
exports.hrAttendanceRouter.put("/policies/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { name, code, description, workingDays, graceMinutes, halfDayHours, fullDayHours, isOvertimeAllowed, overtimeMultiplier, minOvertimeMinutes, regularizationLimit, isDefault, } = req.body;
        const existing = await prisma_1.rawPrisma.attendancePolicy.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Policy not found" });
        }
        if (isDefault) {
            await prisma_1.rawPrisma.attendancePolicy.updateMany({
                where: { tenantId, isDefault: true },
                data: { isDefault: false },
            });
        }
        const updated = await prisma_1.rawPrisma.attendancePolicy.update({
            where: { id },
            data: {
                name: name !== undefined ? name : undefined,
                code: code !== undefined ? code : undefined,
                description: description !== undefined ? description : undefined,
                workingDays: workingDays !== undefined ? workingDays : undefined,
                graceMinutes: graceMinutes !== undefined ? Number(graceMinutes) : undefined,
                halfDayHours: halfDayHours !== undefined ? Number(halfDayHours) : undefined,
                fullDayHours: fullDayHours !== undefined ? Number(fullDayHours) : undefined,
                isOvertimeAllowed: isOvertimeAllowed !== undefined ? !!isOvertimeAllowed : undefined,
                overtimeMultiplier: overtimeMultiplier !== undefined ? Number(overtimeMultiplier) : undefined,
                minOvertimeMinutes: minOvertimeMinutes !== undefined ? Number(minOvertimeMinutes) : undefined,
                regularizationLimit: regularizationLimit !== undefined ? Number(regularizationLimit) : undefined,
                isDefault: isDefault !== undefined ? !!isDefault : undefined,
                version: { increment: 1 },
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/policies/:id
exports.hrAttendanceRouter.delete("/policies/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.attendancePolicy.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Policy not found" });
        }
        if (existing.isDefault) {
            return res.status(400).json({ error: "Cannot delete active default policy. Assign another default policy first." });
        }
        await prisma_1.rawPrisma.attendancePolicy.delete({ where: { id } });
        return res.json({ message: "Attendance policy deleted successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/timesheets
exports.hrAttendanceRouter.post("/timesheets", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { employeeId, date, hours, description, projectId, taskId } = req.body;
        if (!employeeId || !date || hours === undefined) {
            return res.status(400).json({ error: "employeeId, date, and hours are required." });
        }
        const targetDate = new Date(date);
        targetDate.setUTCHours(0, 0, 0, 0);
        const timesheet = await prisma_1.rawPrisma.timesheet.create({
            data: {
                tenantId,
                employeeId,
                date: targetDate,
                hours: Number(hours),
                description: description || null,
                projectId: projectId || null,
                taskId: taskId || null,
                status: "pending",
            },
        });
        return res.status(201).json(timesheet);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// PUT /api/v1/hr/attendance/timesheets/:id
exports.hrAttendanceRouter.put("/timesheets/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const { hours, description, date, projectId, taskId } = req.body;
        const existing = await prisma_1.rawPrisma.timesheet.findUnique({ where: { id } });
        if (!existing || existing.tenantId !== tenantId) {
            return res.status(404).json({ error: "Timesheet not found" });
        }
        if (existing.status === "approved") {
            return res.status(403).json({ error: "Approved timesheet cannot be modified without reopening." });
        }
        const updated = await prisma_1.rawPrisma.timesheet.update({
            where: { id },
            data: {
                hours: hours !== undefined ? Number(hours) : undefined,
                description: description !== undefined ? description : undefined,
                date: date ? new Date(date) : undefined,
                projectId: projectId !== undefined ? projectId : undefined,
                taskId: taskId !== undefined ? taskId : undefined,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// DELETE /api/v1/hr/attendance/timesheets/:id (M-P1-28: Audited delete for HR/Admin on unlocked periods or self-pending)
exports.hrAttendanceRouter.delete("/timesheets/:id", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.timesheet.findFirst({ where: { id, tenantId } });
        if (!existing) {
            return res.status(404).json({ error: "Timesheet not found" });
        }
        await attendance_service_1.AttendanceService.assertMonthUnlocked(tenantId, existing.date);
        const isHrAdmin = isElevatedHrAttendanceAdmin(req);
        if (!isHrAdmin && existing.status === "approved") {
            return res.status(403).json({
                error: "Forbidden: Only HR Administrators can delete an approved timesheet entry.",
                code: "APPROVED_TIMESHEET_DELETE_FORBIDDEN",
            });
        }
        await prisma_1.rawPrisma.timesheet.delete({ where: { id: existing.id } });
        await audit_service_1.AuditService.logMutation({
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
        }).catch(() => { });
        return res.json({
            success: true,
            deletedId: existing.id,
            message: "Timesheet entry deleted successfully",
        });
    }
    catch (err) {
        if (err?.code === "PERIOD_LOCKED") {
            return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
        }
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/hr/attendance/automation/jobs
exports.hrAttendanceRouter.get("/automation/jobs", async (req, res) => {
    try {
        const jobs = await attendance_automation_service_1.AttendanceAutomationService.getJobExecutions();
        return res.json(jobs);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// POST /api/v1/hr/attendance/automation/run
exports.hrAttendanceRouter.post("/automation/run", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { jobType, date, year, month } = req.body;
        const targetDate = date ? new Date(date) : new Date();
        let result;
        switch (jobType) {
            case "period_init":
                result = await attendance_automation_service_1.AttendanceAutomationService.initializePeriod(tenantId, year || targetDate.getUTCFullYear(), month || targetDate.getUTCMonth() + 1);
                break;
            case "shift_resolve":
                result = await attendance_automation_service_1.AttendanceAutomationService.resolveShiftRosters(tenantId, targetDate);
                break;
            case "leave_sync":
                result = await attendance_automation_service_1.AttendanceAutomationService.syncLeavesToAttendance(tenantId, targetDate);
                break;
            case "daily_process":
                result = await attendance_automation_service_1.AttendanceAutomationService.processDailyAttendance(tenantId, targetDate);
                break;
            case "missing_detect":
                result = await attendance_automation_service_1.AttendanceAutomationService.detectMissingAttendance(tenantId, targetDate);
                break;
            case "overtime_calc":
                result = await attendance_automation_service_1.AttendanceAutomationService.calculateOvertime(tenantId, targetDate);
                break;
            case "reconcile_month":
                result = await attendance_automation_service_1.AttendanceAutomationService.reconcileMonthlyAttendance(tenantId, year || targetDate.getUTCFullYear(), month || targetDate.getUTCMonth() + 1);
                break;
            case "process_timesheets":
                result = await attendance_automation_service_1.AttendanceAutomationService.processTimesheets(tenantId);
                break;
            default:
                return res.status(400).json({ error: `Unknown jobType: ${jobType}` });
        }
        return res.json({ message: `Job ${jobType} completed`, result });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ==========================================
// ADVANCED ATTENDANCE EXPORTS & SETTINGS
// ==========================================
// GET /api/v1/hr/attendance/export/excel/monthly
exports.hrAttendanceRouter.get("/export/excel/monthly", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
        const cycle = (String(req.query.cycle || "25_24"));
        const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
        const resolvedEmployeeIds = employeeIds
            ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
            : employeeId && String(employeeId).includes(",")
                ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;
        const workbook = await attendance_export_service_js_1.AttendanceExportService.generateMonthlyExcelWorkbook(tenantId, year, month, cycle, {
            branchId: branchId ? String(branchId) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            employeeId: employeeId ? String(employeeId) : undefined,
            employeeIds: resolvedEmployeeIds,
            employmentType: employmentType ? String(employmentType) : undefined,
            includeInactive: includeInactive === "true",
        });
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="attendance_monthly_${year}_${month}.xlsx"`);
        await workbook.xlsx.write(res);
        res.end();
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate monthly Excel export" });
    }
});
// GET /api/v1/hr/attendance/export/excel/yearly
exports.hrAttendanceRouter.get("/export/excel/yearly", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const cycle = (String(req.query.cycle || "25_24"));
        const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
        const resolvedEmployeeIds = employeeIds
            ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
            : employeeId && String(employeeId).includes(",")
                ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;
        const workbook = await attendance_export_service_js_1.AttendanceExportService.generateYearlyConsolidatedWorkbook(tenantId, year, cycle, {
            branchId: branchId ? String(branchId) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            employeeId: employeeId ? String(employeeId) : undefined,
            employeeIds: resolvedEmployeeIds,
            employmentType: employmentType ? String(employmentType) : undefined,
            includeInactive: includeInactive === "true",
        });
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        res.setHeader("Content-Disposition", `attachment; filename="attendance_yearly_consolidated_${year}.xlsx"`);
        await workbook.xlsx.write(res);
        res.end();
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate yearly consolidated Excel export" });
    }
});
// GET /api/v1/hr/attendance/export/pdf/monthly
exports.hrAttendanceRouter.get("/export/pdf/monthly", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const month = parseInt(String(req.query.month || new Date().getUTCMonth() + 1), 10);
        const cycle = (String(req.query.cycle || "25_24"));
        const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
        const resolvedEmployeeIds = employeeIds
            ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
            : employeeId && String(employeeId).includes(",")
                ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;
        const pdfBuffer = await attendance_export_service_js_1.AttendanceExportService.generateMonthlyPdf(tenantId, year, month, cycle, {
            branchId: branchId ? String(branchId) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            employeeId: employeeId ? String(employeeId) : undefined,
            employeeIds: resolvedEmployeeIds,
            employmentType: employmentType ? String(employmentType) : undefined,
            includeInactive: includeInactive === "true",
        });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="attendance_monthly_${year}_${month}.pdf"`);
        return res.send(pdfBuffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate monthly PDF export" });
    }
});
// GET /api/v1/hr/attendance/export/pdf/yearly
exports.hrAttendanceRouter.get("/export/pdf/yearly", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const cycle = (String(req.query.cycle || "25_24"));
        const { branchId, departmentId, employeeId, employeeIds, employmentType, includeInactive } = req.query;
        const resolvedEmployeeIds = employeeIds
            ? String(employeeIds).split(",").map((s) => s.trim()).filter(Boolean)
            : employeeId && String(employeeId).includes(",")
                ? String(employeeId).split(",").map((s) => s.trim()).filter(Boolean)
                : undefined;
        const pdfBuffer = await attendance_export_service_js_1.AttendanceExportService.generateYearlyConsolidatedPdf(tenantId, year, cycle, {
            branchId: branchId ? String(branchId) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            employeeId: employeeId ? String(employeeId) : undefined,
            employeeIds: resolvedEmployeeIds,
            employmentType: employmentType ? String(employmentType) : undefined,
            includeInactive: includeInactive === "true",
        });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="attendance_yearly_consolidated_${year}.pdf"`);
        return res.send(pdfBuffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate yearly consolidated PDF export" });
    }
});
// GET /api/v1/hr/attendance/export/consolidated-data
exports.hrAttendanceRouter.get("/export/consolidated-data", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const year = parseInt(String(req.query.year || new Date().getUTCFullYear()), 10);
        const cycle = (String(req.query.cycle || "25_24"));
        const { branchId, departmentId, employeeId, employmentType, includeInactive } = req.query;
        const data = await attendance_export_service_js_1.AttendanceExportService.getConsolidatedData(tenantId, year, cycle, {
            branchId: branchId ? String(branchId) : undefined,
            departmentId: departmentId ? String(departmentId) : undefined,
            employeeId: employeeId ? String(employeeId) : undefined,
            employmentType: employmentType ? String(employmentType) : undefined,
            includeInactive: includeInactive === "true",
        });
        return res.json(data);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve consolidated data" });
    }
});
// GET /api/v1/hr/attendance/settings/sandwich-policy
exports.hrAttendanceRouter.get("/settings/sandwich-policy", async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const setting = await sandwich_leave_service_js_1.SandwichLeaveService.getSandwichPolicySetting(tenantId);
        return res.json(setting);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve sandwich policy" });
    }
});
// PATCH /api/v1/hr/attendance/settings/sandwich-policy
exports.hrAttendanceRouter.patch("/settings/sandwich-policy", async (req, res) => {
    try {
        const elevatedRoles = ["super_admin", "admin", "hr_admin", "hr_manager", "HR Manager", "Workspace Admin", "tenant_admin"];
        if (!req.user?.roles?.some((r) => elevatedRoles.includes(r))) {
            return res.status(403).json({ error: "Forbidden: HR Administrator role required to modify organization sandwich policy." });
        }
        const tenantId = req.tenantId;
        const { enabled } = req.body;
        if (typeof enabled !== "boolean") {
            return res.status(400).json({ error: "enabled (boolean) is required" });
        }
        const updated = await sandwich_leave_service_js_1.SandwichLeaveService.setSandwichPolicySetting(tenantId, enabled);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update sandwich policy" });
    }
});
