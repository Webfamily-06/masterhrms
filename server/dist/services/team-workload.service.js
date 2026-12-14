"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamWorkloadService = void 0;
const prisma_1 = require("../prisma");
const db = prisma_1.rawPrisma || prisma_1.prisma;
const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
function roundHours(value) {
    return Math.round(value * 100) / 100;
}
function toUtcDateKey(input) {
    if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
        return input.trim();
    }
    const d = input instanceof Date ? input : new Date(input);
    return d.toISOString().split("T")[0];
}
function parseToUtcMidnight(input) {
    if (!input) {
        const now = new Date();
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    }
    if (typeof input === "string") {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
        if (match) {
            return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
        }
    }
    const parsed = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(parsed.getTime())) {
        throw new Error("Invalid weekStartDate parameter.");
    }
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}
function resolveIsoWeekBounds(weekStartDate) {
    const anchor = parseToUtcMidnight(weekStartDate);
    const dayOfWeek = anchor.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate() + diffToMonday, 0, 0, 0, 0));
    const sundayEnd = new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + 6, 23, 59, 59, 999));
    const slots = WEEKDAY_KEYS.map((key, idx) => {
        const d = new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + idx));
        return {
            key,
            dateKey: d.toISOString().split("T")[0],
            isWeekend: key === "sat" || key === "sun",
        };
    });
    return { weekStart: monday, weekEnd: sundayEnd, slots };
}
function countSpanDays(startDate, endDate, weekdaysOnly) {
    const startUtc = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
    const endUtc = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()));
    if (endUtc.getTime() < startUtc.getTime())
        return 0;
    let count = 0;
    const cursor = new Date(startUtc.getTime());
    // Cap loop guard at 366 days to stay O(1) on abnormally long tasks
    const maxDays = 366;
    let steps = 0;
    while (cursor.getTime() <= endUtc.getTime() && steps < maxDays) {
        const dow = cursor.getUTCDay();
        if (!weekdaysOnly || (dow !== 0 && dow !== 6)) {
            count += 1;
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        steps += 1;
    }
    return count;
}
class TeamWorkloadService {
    /**
     * Get team workload summary aggregating project tasks and timesheets
     */
    static async getWorkloadSummary(tenantId, options) {
        const empWhere = { tenantId, status: "active" };
        if (options?.departmentId) {
            empWhere.departmentId = options.departmentId;
        }
        const employees = await db.employee.findMany({
            where: empWhere,
            select: {
                id: true,
                userId: true,
                email: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
                department: { select: { name: true } },
            },
        });
        const [tasks, timesheets] = await Promise.all([
            db.projectTask.findMany({
                where: { tenantId },
                select: { id: true, assignedTo: true, assignees: true, status: true },
            }),
            db.timesheet.findMany({
                where: {
                    tenantId,
                    ...(options?.startDate || options?.endDate
                        ? {
                            date: {
                                gte: options.startDate,
                                lte: options.endDate,
                            },
                        }
                        : {}),
                },
                select: { id: true, employeeId: true, hours: true },
            }),
        ]);
        const taskMap = new Map();
        const bumpEmpTask = (empId, status) => {
            const cur = taskMap.get(empId) || { total: 0, open: 0, completed: 0 };
            cur.total += 1;
            const st = String(status || "").toLowerCase();
            if (st === "completed" || st === "done") {
                cur.completed += 1;
            }
            else {
                cur.open += 1;
            }
            taskMap.set(empId, cur);
        };
        const empMatchers = employees.map((emp) => ({
            id: String(emp.id),
            userId: emp.userId ? String(emp.userId) : "",
            email: emp.email ? String(emp.email).trim().toLowerCase() : "",
            fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim().toLowerCase(),
        }));
        for (const t of tasks) {
            const assignedStr = t.assignedTo ? String(t.assignedTo).trim() : "";
            const assignedLower = assignedStr.toLowerCase();
            const assigneesArr = Array.isArray(t.assignees) ? t.assignees : [];
            const matchedEmpIds = new Set();
            for (const m of empMatchers) {
                const directMatch = assignedStr === m.id ||
                    (m.userId && assignedStr === m.userId) ||
                    (m.email && assignedLower === m.email) ||
                    (m.fullName && assignedLower === m.fullName);
                const jsonMatch = assigneesArr.some((a) => {
                    if (!a)
                        return false;
                    if (typeof a === "string") {
                        const al = a.trim().toLowerCase();
                        return a === m.id || (m.userId && a === m.userId) || (m.email && al === m.email) || (m.fullName && al === m.fullName);
                    }
                    const aEmpId = a.employeeId ? String(a.employeeId) : "";
                    const aId = a.id ? String(a.id) : "";
                    const aUid = a.userId ? String(a.userId) : "";
                    const aEmail = a.email ? String(a.email).trim().toLowerCase() : "";
                    const aName = a.name ? String(a.name).trim().toLowerCase() : "";
                    return (aEmpId === m.id ||
                        aId === m.id ||
                        (m.userId && (aUid === m.userId || aId === m.userId)) ||
                        (m.email && aEmail === m.email) ||
                        (m.fullName && aName === m.fullName));
                });
                if (directMatch || jsonMatch) {
                    matchedEmpIds.add(m.id);
                }
            }
            for (const empId of matchedEmpIds) {
                bumpEmpTask(empId, t.status);
            }
        }
        const timesheetMap = new Map();
        for (const ts of timesheets) {
            const cur = timesheetMap.get(ts.employeeId) || 0;
            timesheetMap.set(ts.employeeId, cur + Number(ts.hours));
        }
        const workloads = employees.map((emp) => {
            const taskStats = taskMap.get(emp.id) || { total: 0, open: 0, completed: 0 };
            const loggedHours = Math.round((timesheetMap.get(emp.id) || 0) * 100) / 100;
            const standardCapacityHours = 40.0;
            const utilizationRate = Math.round((loggedHours / standardCapacityHours) * 100);
            const isOverAllocated = loggedHours > 40.0 || taskStats.total > 8;
            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
                department: emp.department?.name || null,
                assignedTasksCount: taskStats.total,
                openTasksCount: taskStats.open,
                completedTasksCount: taskStats.completed,
                loggedHours,
                standardCapacityHours,
                utilizationRate,
                isOverAllocated,
            };
        });
        const totalEmployees = workloads.length;
        const totalAssignedTasks = workloads.reduce((sum, w) => sum + w.assignedTasksCount, 0);
        const totalLoggedHours = Math.round(workloads.reduce((sum, w) => sum + w.loggedHours, 0) * 100) / 100;
        const overAllocatedCount = workloads.filter((w) => w.isOverAllocated).length;
        const averageUtilizationRate = totalEmployees > 0
            ? Math.round(workloads.reduce((sum, w) => sum + w.utilizationRate, 0) / totalEmployees)
            : 0;
        return {
            tenantId,
            totalEmployees,
            totalAssignedTasks,
            totalLoggedHours,
            overAllocatedCount,
            averageUtilizationRate,
            workloads,
        };
    }
    /**
     * Get specific employee workload detail
     */
    static async getEmployeeWorkload(tenantId, employeeId) {
        const summary = await this.getWorkloadSummary(tenantId);
        return summary.workloads.find((w) => w.employeeId === employeeId) || null;
    }
    /**
     * Compute a leave-adjusted Mon–Sun daily weekday capacity matrix per employee.
     * Approved LeaveRequest overlaps reduce that day's availableHours to 0;
     * weekdays default to `standardDailyHours` (8h) and Sat/Sun default to 0h.
     */
    static async getWeekdayCapacityMatrix(tenantId, options = {}) {
        const stdDaily = options.standardDailyHours !== undefined &&
            Number.isFinite(options.standardDailyHours) &&
            options.standardDailyHours > 0
            ? options.standardDailyHours
            : 8;
        const { weekStart, weekEnd, slots } = resolveIsoWeekBounds(options.weekStartDate);
        const weekStartStr = slots[0].dateKey;
        const weekEndStr = slots[6].dateKey;
        const dateKeyToSlot = new Map(slots.map((s) => [s.dateKey, s]));
        const empWhere = { tenantId, status: "active" };
        if (options.departmentId) {
            empWhere.departmentId = options.departmentId;
        }
        const employees = await db.employee.findMany({
            where: empWhere,
            select: {
                id: true,
                userId: true,
                email: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
            },
        });
        if (employees.length === 0) {
            return {
                tenantId,
                weekStartDate: weekStartStr,
                weekEndDate: weekEndStr,
                standardDailyHours: stdDaily,
                departmentId: options.departmentId,
                totalEmployees: 0,
                overAllocatedCount: 0,
                totalAllocatedHours: 0,
                totalAvailableHours: 0,
                averageUtilizationRate: 0,
                employees: [],
            };
        }
        const employeeIds = employees.map((e) => e.id);
        const [approvedLeaves, timesheets, openTasks] = await Promise.all([
            db.leaveRequest.findMany({
                where: {
                    tenantId,
                    status: "approved",
                    employeeId: { in: employeeIds },
                    startDate: { lte: weekEnd },
                    endDate: { gte: weekStart },
                },
                select: {
                    id: true,
                    employeeId: true,
                    startDate: true,
                    endDate: true,
                    halfDay: true,
                },
            }),
            db.timesheet.findMany({
                where: {
                    tenantId,
                    employeeId: { in: employeeIds },
                    date: { gte: weekStart, lte: weekEnd },
                    status: { not: "rejected" },
                },
                select: {
                    id: true,
                    employeeId: true,
                    date: true,
                    hours: true,
                    status: true,
                },
            }),
            db.projectTask.findMany({
                where: {
                    tenantId,
                    status: { notIn: ["completed", "done", "cancelled"] },
                },
                select: {
                    id: true,
                    assignedTo: true,
                    assignees: true,
                    status: true,
                    estimatedHours: true,
                    dueDate: true,
                    scheduledStart: true,
                    scheduledEnd: true,
                },
            }),
        ]);
        // Map approved leave date keys per employee within the 7-day Mon–Sun window
        const leaveDatesByEmp = new Map();
        for (const leave of approvedLeaves) {
            if (String(leave.status || "approved").toLowerCase() !== "approved")
                continue;
            const startKey = toUtcDateKey(leave.startDate);
            const endKey = toUtcDateKey(leave.endDate);
            let empLeaves = leaveDatesByEmp.get(leave.employeeId);
            if (!empLeaves) {
                empLeaves = new Set();
                leaveDatesByEmp.set(leave.employeeId, empLeaves);
            }
            for (const slot of slots) {
                if (slot.dateKey >= startKey && slot.dateKey <= endKey) {
                    empLeaves.add(slot.dateKey);
                }
            }
        }
        // Aggregate logged timesheet hours per employee per day
        const timesheetDailyByEmp = new Map();
        for (const ts of timesheets) {
            if (String(ts.status || "pending").toLowerCase() === "rejected")
                continue;
            const dateKey = toUtcDateKey(ts.date);
            const slot = dateKeyToSlot.get(dateKey);
            if (!slot)
                continue;
            const hours = Number(ts.hours);
            if (!Number.isFinite(hours) || hours <= 0)
                continue;
            let empDaily = timesheetDailyByEmp.get(ts.employeeId);
            if (!empDaily) {
                empDaily = new Map();
                timesheetDailyByEmp.set(ts.employeeId, empDaily);
            }
            empDaily.set(slot.key, (empDaily.get(slot.key) || 0) + hours);
        }
        // Group open project tasks per employee (matches assignedTo AND assignees JSON)
        const matrixEmpMatchers = employees.map((emp) => ({
            id: String(emp.id),
            userId: emp.userId ? String(emp.userId) : "",
            email: emp.email ? String(emp.email).trim().toLowerCase() : "",
            fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim().toLowerCase(),
        }));
        const tasksByEmp = new Map();
        for (const task of openTasks) {
            const st = String(task.status || "todo").toLowerCase();
            if (st === "completed" || st === "done" || st === "cancelled")
                continue;
            const assignedStr = task.assignedTo ? String(task.assignedTo).trim() : "";
            const assignedLower = assignedStr.toLowerCase();
            const assigneesArr = Array.isArray(task.assignees) ? task.assignees : [];
            const seenEmp = new Set();
            for (const m of matrixEmpMatchers) {
                const directMatch = assignedStr === m.id ||
                    (m.userId && assignedStr === m.userId) ||
                    (m.email && assignedLower === m.email) ||
                    (m.fullName && assignedLower === m.fullName);
                const jsonMatch = assigneesArr.some((a) => {
                    if (!a)
                        return false;
                    if (typeof a === "string") {
                        const al = a.trim().toLowerCase();
                        return a === m.id || (m.userId && a === m.userId) || (m.email && al === m.email) || (m.fullName && al === m.fullName);
                    }
                    const aEmpId = a.employeeId ? String(a.employeeId) : "";
                    const aId = a.id ? String(a.id) : "";
                    const aUid = a.userId ? String(a.userId) : "";
                    const aEmail = a.email ? String(a.email).trim().toLowerCase() : "";
                    const aName = a.name ? String(a.name).trim().toLowerCase() : "";
                    return (aEmpId === m.id ||
                        aId === m.id ||
                        (m.userId && (aUid === m.userId || aId === m.userId)) ||
                        (m.email && aEmail === m.email) ||
                        (m.fullName && aName === m.fullName));
                });
                if ((directMatch || jsonMatch) && !seenEmp.has(m.id)) {
                    seenEmp.add(m.id);
                    const list = tasksByEmp.get(m.id) || [];
                    list.push(task);
                    tasksByEmp.set(m.id, list);
                }
            }
        }
        const rows = employees.map((emp) => {
            const empLeaves = leaveDatesByEmp.get(emp.id) || new Set();
            const empTimesheets = timesheetDailyByEmp.get(emp.id) || new Map();
            const empTasks = tasksByEmp.get(emp.id) || [];
            const dailyAllocated = new Map();
            for (const slot of slots) {
                dailyAllocated.set(slot.key, empTimesheets.get(slot.key) || 0);
            }
            // Allocate open ProjectTask estimatedHours into matching week day buckets
            const availableWeekdays = slots.filter((s) => !s.isWeekend && !empLeaves.has(s.dateKey));
            const fallbackWeekdays = slots.filter((s) => !s.isWeekend);
            for (const task of empTasks) {
                const estHours = Number(task.estimatedHours ?? 0);
                if (!Number.isFinite(estHours) || estHours <= 0)
                    continue;
                if (task.scheduledStart && task.scheduledEnd) {
                    const sKey = toUtcDateKey(task.scheduledStart);
                    const eKey = toUtcDateKey(task.scheduledEnd);
                    const overlappingAll = slots.filter((s) => s.dateKey >= sKey && s.dateKey <= eKey);
                    if (overlappingAll.length === 0)
                        continue;
                    const overlappingWeekdays = overlappingAll.filter((s) => !s.isWeekend);
                    const targetSlots = overlappingWeekdays.length > 0 ? overlappingWeekdays : overlappingAll;
                    const totalSpan = countSpanDays(new Date(task.scheduledStart), new Date(task.scheduledEnd), overlappingWeekdays.length > 0);
                    const denom = Math.max(totalSpan, targetSlots.length);
                    const perDayHours = estHours / denom;
                    for (const slot of targetSlots) {
                        dailyAllocated.set(slot.key, (dailyAllocated.get(slot.key) || 0) + perDayHours);
                    }
                }
                else if (task.dueDate || task.scheduledStart) {
                    const anchorKey = toUtcDateKey((task.dueDate || task.scheduledStart));
                    const slot = dateKeyToSlot.get(anchorKey);
                    if (slot) {
                        dailyAllocated.set(slot.key, (dailyAllocated.get(slot.key) || 0) + estHours);
                    }
                }
                else {
                    // Undated open task with estimatedHours: distribute across available working weekdays
                    const targets = availableWeekdays.length > 0 ? availableWeekdays : fallbackWeekdays;
                    const perDayHours = estHours / targets.length;
                    for (const slot of targets) {
                        dailyAllocated.set(slot.key, (dailyAllocated.get(slot.key) || 0) + perDayHours);
                    }
                }
            }
            const days = {};
            let totalAllocatedHours = 0;
            let totalAvailableHours = 0;
            let overtimeHours = 0;
            let leaveDaysCount = 0;
            for (const slot of slots) {
                const onLeave = empLeaves.has(slot.dateKey);
                if (onLeave && !slot.isWeekend) {
                    leaveDaysCount += 1;
                }
                const availableHours = slot.isWeekend || onLeave ? 0 : roundHours(stdDaily);
                const allocatedHours = roundHours(dailyAllocated.get(slot.key) || 0);
                const isOvertime = allocatedHours > availableHours;
                totalAllocatedHours += allocatedHours;
                totalAvailableHours += availableHours;
                if (allocatedHours > availableHours) {
                    overtimeHours += allocatedHours - availableHours;
                }
                days[slot.key] = {
                    date: slot.dateKey,
                    day: slot.key,
                    allocatedHours,
                    availableHours,
                    onLeave,
                    isOvertime,
                };
            }
            totalAllocatedHours = roundHours(totalAllocatedHours);
            totalAvailableHours = roundHours(totalAvailableHours);
            overtimeHours = roundHours(overtimeHours);
            let utilizationRate = 0;
            if (totalAvailableHours > 0) {
                const exact = (totalAllocatedHours / totalAvailableHours) * 100;
                const rounded = Math.round(exact);
                utilizationRate =
                    totalAllocatedHours > totalAvailableHours && rounded <= 100 ? 101 : rounded;
            }
            else if (totalAllocatedHours > 0) {
                utilizationRate = 100 + Math.max(1, Math.round((totalAllocatedHours / Math.max(stdDaily, 1)) * 100));
            }
            const overAllocated = utilizationRate > 100;
            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
                departmentId: emp.departmentId ?? emp.department?.id ?? null,
                department: emp.department?.name || null,
                openTasksCount: empTasks.length,
                leaveDaysCount,
                totalAllocatedHours,
                totalAvailableHours,
                overtimeHours,
                utilizationRate,
                overAllocated,
                days,
            };
        });
        const totalEmployees = rows.length;
        const overAllocatedCount = rows.filter((r) => r.overAllocated).length;
        const totalAllocatedHours = roundHours(rows.reduce((sum, r) => sum + r.totalAllocatedHours, 0));
        const totalAvailableHours = roundHours(rows.reduce((sum, r) => sum + r.totalAvailableHours, 0));
        const averageUtilizationRate = totalEmployees > 0
            ? Math.round(rows.reduce((sum, r) => sum + r.utilizationRate, 0) / totalEmployees)
            : 0;
        return {
            tenantId,
            weekStartDate: weekStartStr,
            weekEndDate: weekEndStr,
            standardDailyHours: stdDaily,
            departmentId: options.departmentId,
            totalEmployees,
            overAllocatedCount,
            totalAllocatedHours,
            totalAvailableHours,
            averageUtilizationRate,
            employees: rows,
        };
    }
    /**
     * Generate automated workload rebalancing suggestions pairing overloaded employees
     * (>100% weekly utilization) with underutilized peers (<75% utilization) in the same department.
     */
    static async getRebalancingSuggestions(tenantId, options = {}) {
        const matrix = await this.getWeekdayCapacityMatrix(tenantId, options);
        const byDepartment = new Map();
        for (const emp of matrix.employees) {
            const deptKey = emp.departmentId
                ? `id:${emp.departmentId}`
                : emp.department
                    ? `name:${emp.department.trim().toLowerCase()}`
                    : null;
            if (!deptKey)
                continue;
            const group = byDepartment.get(deptKey) || {
                label: emp.department || emp.departmentId || "Unknown Department",
                departmentId: emp.departmentId ?? null,
                members: [],
            };
            group.members.push(emp);
            byDepartment.set(deptKey, group);
        }
        const suggestions = [];
        const overloadedCount = matrix.employees.filter((e) => e.utilizationRate > 100).length;
        const underutilizedCount = matrix.employees.filter((e) => e.utilizationRate < 75 && e.totalAvailableHours > 0).length;
        const TARGET_RECIPIENT_UTILIZATION = 0.85;
        for (const group of byDepartment.values()) {
            const donors = group.members
                .filter((m) => m.utilizationRate > 100)
                .map((m) => ({
                emp: m,
                remainingExcess: roundHours(Math.max(0, m.totalAllocatedHours - m.totalAvailableHours)),
            }))
                .filter((d) => d.remainingExcess > 0)
                .sort((a, b) => b.remainingExcess - a.remainingExcess ||
                a.emp.employeeId.localeCompare(b.emp.employeeId));
            const recipients = group.members
                .filter((m) => m.utilizationRate < 75 && m.totalAvailableHours > 0)
                .map((m) => ({
                emp: m,
                remainingHeadroom: roundHours(Math.max(0, m.totalAvailableHours * TARGET_RECIPIENT_UTILIZATION - m.totalAllocatedHours)),
            }))
                .filter((r) => r.remainingHeadroom > 0)
                .sort((a, b) => b.remainingHeadroom - a.remainingHeadroom ||
                a.emp.employeeId.localeCompare(b.emp.employeeId));
            for (const donor of donors) {
                for (const recipient of recipients) {
                    if (donor.remainingExcess <= 0)
                        break;
                    if (recipient.remainingHeadroom <= 0)
                        continue;
                    if (donor.emp.employeeId === recipient.emp.employeeId)
                        continue;
                    const shiftHours = roundHours(Math.min(donor.remainingExcess, recipient.remainingHeadroom));
                    if (shiftHours <= 0)
                        continue;
                    suggestions.push({
                        fromEmployeeId: donor.emp.employeeId,
                        fromEmployeeName: donor.emp.employeeName,
                        fromUtilizationRate: donor.emp.utilizationRate,
                        toEmployeeId: recipient.emp.employeeId,
                        toEmployeeName: recipient.emp.employeeName,
                        toUtilizationRate: recipient.emp.utilizationRate,
                        suggestedHoursToShift: shiftHours,
                        departmentId: group.departmentId,
                        department: group.label,
                    });
                    donor.remainingExcess = roundHours(donor.remainingExcess - shiftHours);
                    recipient.remainingHeadroom = roundHours(recipient.remainingHeadroom - shiftHours);
                }
            }
        }
        return {
            tenantId,
            weekStartDate: matrix.weekStartDate,
            weekEndDate: matrix.weekEndDate,
            overloadedCount,
            underutilizedCount,
            suggestions,
        };
    }
}
exports.TeamWorkloadService = TeamWorkloadService;
