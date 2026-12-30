"use strict";
/**
 * Wave 2.3 — Biometric Overnight Reconciliation Cron Worker
 * ──────────────────────────────────────────────────────────
 * Runs nightly (configured for 02:00 AM IST in index.ts).
 *
 * Responsibilities:
 *  1. Replay any pending entries in biometric_offline_buffer.
 *  2. Retry unmatched punch logs — re-attempt employee resolution after
 *     new employees may have been created during the day.
 *  3. For each tenant, compute payable days and Loss-Of-Pay (LOP) for
 *     the previous calendar month using canonical tenant working-days
 *     policies (`attendance_policies.working_days`, `tenant_system_settings.working_days`,
 *     alternating Saturday policies, tenant timezone, and applicable public holidays).
 *
 * This worker does NOT modify payroll data directly; it only updates
 * Attendance records and cleans up punch log sync statuses.
 * The payroll engine reads Attendance records at payroll run time.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeEmployeeMonthlyReconciliation = computeEmployeeMonthlyReconciliation;
exports.computeLopSummary = computeLopSummary;
exports.runBiometricReconciliation = runBiometricReconciliation;
const prisma_1 = require("../prisma");
const biometric_routes_1 = require("../routes/biometric.routes");
const working_days_1 = require("../lib/working-days");
// ─── Step 1: Replay Offline Buffer ───────────────────────────────────────────
async function replayOfflineBuffer() {
    const pending = await prisma_1.rawPrisma.biometricOfflineBuffer.findMany({
        where: { status: "pending" },
        orderBy: { punchTime: "asc" },
        take: 2000, // process at most 2000 at a time to avoid OOM
    });
    console.log(`[RECONCILE] Offline buffer: ${pending.length} pending entries`);
    let processed = 0;
    let failed = 0;
    for (const entry of pending) {
        try {
            const punchResult = await (0, biometric_routes_1.processBiometricPunch)({
                tenantId: entry.tenantId,
                deviceId: entry.deviceId ?? undefined,
                employeeCode: entry.employeeCode,
                punchTime: entry.punchTime,
                punchType: entry.punchType,
                verificationMode: entry.verificationMode,
                rawPayload: entry.rawPayload,
            });
            const isDuplicate = punchResult?.isDuplicate;
            await prisma_1.rawPrisma.biometricOfflineBuffer.update({
                where: { id: entry.id },
                data: { status: isDuplicate ? "duplicate" : "processed", processedAt: new Date() },
            });
            if (!isDuplicate)
                processed++;
        }
        catch (err) {
            const isDuplicate = err?.message?.toLowerCase().includes("duplicate") || err?.code === "P2002";
            await prisma_1.rawPrisma.biometricOfflineBuffer.update({
                where: { id: entry.id },
                data: {
                    status: isDuplicate ? "duplicate" : "failed",
                    failureReason: String(err?.message || err).slice(0, 500),
                    processedAt: new Date(),
                },
            });
            if (!isDuplicate)
                failed++;
        }
    }
    return { attempted: pending.length, processed, failed };
}
// ─── Step 2: Retry Unmatched Punch Logs ──────────────────────────────────────
async function retryUnmatchedLogs() {
    const unmatched = await prisma_1.rawPrisma.biometricPunchLog.findMany({
        where: { syncStatus: "unmatched_employee" },
        take: 5000,
    });
    console.log(`[RECONCILE] Unmatched punch logs: ${unmatched.length}`);
    let resolved = 0;
    for (const log of unmatched) {
        const code = log.employeeCode;
        const stripped = code.replace(/^0+/, "") || code;
        const candidates = [
            code,
            stripped,
            `0${stripped}`,
            `00${stripped}`,
            `EMP-${code}`,
            `EMP-${stripped}`,
            `EMP-0${stripped}`,
        ];
        const employee = await prisma_1.rawPrisma.employee.findFirst({
            where: {
                tenantId: log.tenantId,
                employeeCode: { in: candidates },
            },
        });
        let resolvedEmployee = employee;
        if (!resolvedEmployee) {
            const mapping = await prisma_1.rawPrisma.biometricEmployeeMapping.findFirst({
                where: {
                    tenantId: log.tenantId,
                    deviceId: log.deviceId,
                    devicePin: code,
                    isActive: true,
                },
                include: { employee: true },
            });
            if (mapping?.employee)
                resolvedEmployee = mapping.employee;
        }
        if (resolvedEmployee) {
            await prisma_1.rawPrisma.biometricPunchLog.update({
                where: { id: log.id },
                data: { employeeId: resolvedEmployee.id, syncStatus: "processed" },
            });
            resolved++;
        }
    }
    return { retried: unmatched.length, resolved };
}
/**
 * Pure, deterministic reconciliation calculator using the canonical `isWorkingDay()`
 * contract from `server/src/lib/working-days.ts`.
 * Respects tenant attendance policies, `tenant_system_settings.working_days`,
 * alternating Saturday rules (e.g. 2nd & 4th Saturday off), public holidays, and
 * tenant timezone boundaries.
 */
function computeEmployeeMonthlyReconciliation(input) {
    const resolved = (0, working_days_1.resolveEmployeeWorkingDaysConfig)({
        policies: input.policies,
        tenantWorkingDaysSetting: input.tenantWorkingDaysSetting,
        tenantSaturdayPolicySetting: input.tenantSaturdayPolicySetting,
        tenantTimeZone: input.tenantTimeZone,
        employee: input.employee,
    });
    const holidayKeys = (0, working_days_1.buildApplicableHolidayKeySet)(input.holidays, input.employee, resolved.timeZone);
    const daysInMonth = new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
    const monthLabel = `${input.year}-${String(input.month).padStart(2, "0")}`;
    const scheduledWorkingDateKeys = new Set();
    let holidayDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
        const utcDay = new Date(Date.UTC(input.year, input.month - 1, day));
        if (!(0, working_days_1.isWorkingDay)(utcDay, resolved.workingDaysInput, resolved.saturdayPolicy)) {
            continue;
        }
        const dateKey = `${monthLabel}-${String(day).padStart(2, "0")}`;
        if (holidayKeys.has(dateKey)) {
            holidayDays++;
            continue;
        }
        scheduledWorkingDateKeys.add(dateKey);
    }
    const workingDays = scheduledWorkingDateKeys.size;
    // FIX-034: Never classify 'late' or 'wfh' days as absent/LOP
    const presentDays = input.attendances.filter((a) => {
        const st = String(a.status || "").toLowerCase();
        return ["present", "late", "wfh"].includes(st) && (Boolean(a.checkIn) || st === "wfh");
    }).length;
    const halfDays = input.attendances.filter((a) => String(a.status || "").toLowerCase() === "half_day" && Boolean(a.checkIn)).length;
    // Count unique approved leave days that fall on scheduled non-holiday working days in the month
    const startKey = `${monthLabel}-01`;
    const endKey = `${monthLabel}-${String(daysInMonth).padStart(2, "0")}`;
    const coveredLeaveKeys = new Set();
    for (const leave of input.approvedLeaves) {
        const rawStart = leave.startDate instanceof Date ? leave.startDate : new Date(leave.startDate);
        const rawEnd = leave.endDate instanceof Date ? leave.endDate : new Date(leave.endDate);
        if (Number.isNaN(rawStart.getTime()) || Number.isNaN(rawEnd.getTime()))
            continue;
        // Leave dates stored as @db.Date come back as UTC midnight; full timestamps respect tenant timezone
        const isStartMidnight = rawStart.getUTCHours() === 0 &&
            rawStart.getUTCMinutes() === 0 &&
            rawStart.getUTCSeconds() === 0 &&
            rawStart.getUTCMilliseconds() === 0;
        const isEndMidnight = rawEnd.getUTCHours() === 0 &&
            rawEnd.getUTCMinutes() === 0 &&
            rawEnd.getUTCSeconds() === 0 &&
            rawEnd.getUTCMilliseconds() === 0;
        const leaveStartKey = isStartMidnight
            ? rawStart.toISOString().slice(0, 10)
            : (0, working_days_1.formatDateKeyInTimeZone)(rawStart, resolved.timeZone);
        const leaveEndKey = isEndMidnight
            ? rawEnd.toISOString().slice(0, 10)
            : (0, working_days_1.formatDateKeyInTimeZone)(rawEnd, resolved.timeZone);
        const clampedStartKey = leaveStartKey < startKey ? startKey : leaveStartKey;
        const clampedEndKey = leaveEndKey > endKey ? endKey : leaveEndKey;
        if (clampedStartKey > clampedEndKey)
            continue;
        const cursor = (0, working_days_1.parseDateKeyToUtcDate)(clampedStartKey);
        const endCursor = (0, working_days_1.parseDateKeyToUtcDate)(clampedEndKey);
        while (cursor <= endCursor) {
            const key = cursor.toISOString().slice(0, 10);
            if ((0, working_days_1.isWorkingDay)(cursor, resolved.workingDaysInput, resolved.saturdayPolicy) &&
                !holidayKeys.has(key)) {
                coveredLeaveKeys.add(key);
            }
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
    }
    const leaveDays = coveredLeaveKeys.size;
    const effectivePresentDays = presentDays + halfDays * 0.5 + leaveDays;
    const lopDays = Math.max(0, workingDays - effectivePresentDays);
    return {
        tenantId: input.tenantId,
        employeeId: input.employee.id,
        month: monthLabel,
        workingDays,
        holidayDays,
        presentDays,
        halfDays,
        lopDays,
        leaveDays,
        effectivePaidDays: Math.min(workingDays, effectivePresentDays),
        timeZone: resolved.timeZone,
        saturdayPolicy: resolved.saturdayPolicy,
        policySource: resolved.source,
    };
}
function extractSettingValue(value) {
    if (typeof value !== "string")
        return value;
    const trimmed = value.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
        try {
            return JSON.parse(trimmed);
        }
        catch {
            return value;
        }
    }
    return value;
}
async function computeLopSummary(options) {
    const db = options?.db || prisma_1.rawPrisma;
    const referenceDate = options?.referenceDate || new Date();
    const tenants = options?.tenantId
        ? [{ id: options.tenantId }]
        : await db.tenant.findMany({ select: { id: true } });
    const summaries = [];
    for (const tenant of tenants) {
        // Load tenant-level working_days, saturday_policy, and system timezone from existing `settings` table
        const settingsRows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                scopeId: tenant.id,
                group: { in: ["tenant_system_settings", "attendance", "system"] },
                key: { in: ["working_days", "saturday_policy", "system", "timezone"] },
            },
            select: { group: true, key: true, value: true },
        });
        const tenantWorkingDaysRow = settingsRows.find((s) => s.group === "tenant_system_settings" && s.key === "working_days") ||
            settingsRows.find((s) => s.key === "working_days");
        const tenantSaturdayPolicyRow = settingsRows.find((s) => s.group === "tenant_system_settings" && s.key === "saturday_policy") ||
            settingsRows.find((s) => s.key === "saturday_policy");
        const systemRow = settingsRows.find((s) => s.group === "tenant_system_settings" && s.key === "system") ||
            settingsRows.find((s) => s.key === "system");
        const tzRow = settingsRows.find((s) => s.key === "timezone");
        const parsedSystem = extractSettingValue(systemRow?.value);
        const tenantTimeZone = (typeof parsedSystem?.timezone === "string" && parsedSystem.timezone) ||
            (typeof parsedSystem?.timeZone === "string" && parsedSystem.timeZone) ||
            (typeof tzRow?.value === "string" && tzRow.value) ||
            "Asia/Kolkata";
        const window = (0, working_days_1.getPreviousMonthWindow)(referenceDate, tenantTimeZone);
        // Query ONLY existing production columns on attendance_policies (no unmigrated columns!)
        const policies = await db.attendancePolicy.findMany({
            where: { tenantId: tenant.id },
            select: {
                id: true,
                branchId: true,
                departmentId: true,
                isDefault: true,
                workingDays: true,
            },
        });
        const holidays = await db.holiday.findMany({
            where: {
                tenantId: tenant.id,
                status: "active",
                date: { gte: window.start, lt: window.end },
            },
            select: {
                date: true,
                type: true,
                branchIds: true,
                stateCodes: true,
                status: true,
            },
        });
        const employees = await db.employee.findMany({
            where: { tenantId: tenant.id, status: "active" },
            select: {
                id: true,
                branchId: true,
                departmentId: true,
                state: true,
                workStateCode: true,
            },
        });
        // Pad query window by ±1 day to capture timezone-offset boundary punches/leaves safely
        const paddedStart = new Date(window.start.getTime() - 24 * 60 * 60 * 1000);
        const paddedEnd = new Date(window.end.getTime() + 24 * 60 * 60 * 1000);
        for (const emp of employees) {
            const attendances = await db.attendance.findMany({
                where: {
                    tenantId: tenant.id,
                    employeeId: emp.id,
                    date: { gte: window.start, lt: window.end },
                },
                select: { date: true, status: true, checkIn: true },
            });
            const leaves = await db.leaveRequest.findMany({
                where: {
                    tenantId: tenant.id,
                    employeeId: emp.id,
                    status: "approved",
                    startDate: { lt: paddedEnd },
                    endDate: { gte: paddedStart },
                },
                select: { startDate: true, endDate: true },
            });
            summaries.push(computeEmployeeMonthlyReconciliation({
                tenantId: tenant.id,
                employee: emp,
                year: window.year,
                month: window.month,
                policies,
                tenantWorkingDaysSetting: extractSettingValue(tenantWorkingDaysRow?.value),
                tenantSaturdayPolicySetting: extractSettingValue(tenantSaturdayPolicyRow?.value),
                tenantTimeZone,
                holidays,
                attendances,
                approvedLeaves: leaves,
            }));
        }
    }
    return summaries;
}
// ─── Main Entry Point ─────────────────────────────────────────────────────────
async function runBiometricReconciliation() {
    const ts = new Date().toISOString();
    console.log(`\n[RECONCILE] ════════════════════════════════════════`);
    console.log(`[RECONCILE] Starting nightly biometric reconciliation`);
    console.log(`[RECONCILE] Timestamp: ${ts}`);
    try {
        // 1. Replay offline buffer
        const bufferResult = await replayOfflineBuffer();
        console.log(`[RECONCILE] Offline buffer — attempted: ${bufferResult.attempted}, processed: ${bufferResult.processed}, failed: ${bufferResult.failed}`);
        // 2. Retry unmatched punch logs
        const retryResult = await retryUnmatchedLogs();
        console.log(`[RECONCILE] Unmatched retry — retried: ${retryResult.retried}, resolved: ${retryResult.resolved}`);
        // 3. Compute LOP summary for last month using tenant-aware working-day policy
        const summaries = await computeLopSummary();
        const totalLop = summaries.reduce((acc, s) => acc + s.lopDays, 0);
        console.log(`[RECONCILE] LOP computation — employees processed: ${summaries.length}, total LOP days: ${totalLop}`);
        const nonZeroLop = summaries.filter((s) => s.lopDays > 0);
        if (nonZeroLop.length > 0) {
            console.log(`[RECONCILE] Employees with LOP: ${nonZeroLop.length}`);
            for (const s of nonZeroLop.slice(0, 10)) {
                console.log(`  [RECONCILE] → emp=${s.employeeId} month=${s.month} working=${s.workingDays} holidays=${s.holidayDays} present=${s.presentDays} leave=${s.leaveDays} lop=${s.lopDays} (${s.policySource})`);
            }
        }
        console.log(`[RECONCILE] Nightly reconciliation completed successfully`);
        console.log(`[RECONCILE] ════════════════════════════════════════\n`);
    }
    catch (err) {
        console.error("[RECONCILE] FATAL: Nightly reconciliation failed:", err);
    }
}
