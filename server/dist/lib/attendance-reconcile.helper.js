"use strict";
/**
 * O(1) Map-indexed Attendance Reconciliation planner.
 * Replaces the legacy O(Days * Employees * 3) sequential database scan loop
 * while maintaining 100% behavioral parity with the original reconciliation rules.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.toLocalDateKey = toLocalDateKey;
exports.buildReconcileLookupMaps = buildReconcileLookupMaps;
exports.planAttendanceReconciliation = planAttendanceReconciliation;
/**
 * Formats a local-midnight Date into a deterministic YYYY-MM-DD lookup key.
 */
function toLocalDateKey(value) {
    const d = value instanceof Date ? value : new Date(value);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
function buildReconcileLookupMaps(input) {
    const attendanceMap = new Map();
    for (const row of input.attendanceRows) {
        const key = `${row.employeeId}_${toLocalDateKey(row.date)}`;
        if (!attendanceMap.has(key)) {
            attendanceMap.set(key, row);
        }
    }
    const leaveMap = new Map();
    const startMs = new Date(input.startDay.getFullYear(), input.startDay.getMonth(), input.startDay.getDate()).getTime();
    const endMs = new Date(input.endDay.getFullYear(), input.endDay.getMonth(), input.endDay.getDate()).getTime();
    for (const leave of input.leaveRows) {
        const ls = new Date(leave.startDate);
        const le = new Date(leave.endDate);
        // Clamp iteration strictly to [startDay, endDay]
        const lsDay = new Date(ls.getFullYear(), ls.getMonth(), ls.getDate());
        const leDay = new Date(le.getFullYear(), le.getMonth(), le.getDate());
        const iterStartMs = Math.max(startMs, lsDay.getTime());
        const iterEndMs = Math.min(endMs, leDay.getTime());
        const cur = new Date(iterStartMs);
        while (cur.getTime() <= iterEndMs) {
            // Exact parity with Prisma `startDate <= targetDate && endDate >= targetDate`
            const targetMs = cur.getTime();
            if (ls.getTime() <= targetMs && le.getTime() >= targetMs) {
                const key = `${leave.employeeId}_${toLocalDateKey(cur)}`;
                if (!leaveMap.has(key)) {
                    leaveMap.set(key, leave);
                }
            }
            cur.setDate(cur.getDate() + 1);
        }
    }
    const rosterMap = new Map();
    for (const roster of input.rosterRows) {
        const key = `${roster.employeeId}_${toLocalDateKey(roster.rosterDate)}`;
        if (!rosterMap.has(key)) {
            rosterMap.set(key, roster);
        }
    }
    return { attendanceMap, leaveMap, rosterMap };
}
function planAttendanceReconciliation(input) {
    const { attendanceMap, leaveMap, rosterMap } = buildReconcileLookupMaps({
        startDay: input.startDay,
        endDay: input.endDay,
        attendanceRows: input.attendanceRows,
        leaveRows: input.leaveRows,
        rosterRows: input.rosterRows,
    });
    const todayMidnightMs = input.todayStartMs ??
        new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    const creates = [];
    const updates = [];
    let totalEvaluated = 0;
    let markedAbsent = 0;
    let markedOnLeave = 0;
    let markedLate = 0;
    let alreadyPresent = 0;
    const cur = new Date(input.startDay.getFullYear(), input.startDay.getMonth(), input.startDay.getDate());
    const endMidnight = new Date(input.endDay.getFullYear(), input.endDay.getMonth(), input.endDay.getDate());
    while (cur <= endMidnight) {
        const targetDate = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate());
        const dateKey = toLocalDateKey(targetDate);
        const isPastDate = targetDate.getTime() < todayMidnightMs;
        for (const emp of input.employees) {
            totalEvaluated++;
            const lookupKey = `${emp.id}_${dateKey}`;
            const att = attendanceMap.get(lookupKey);
            const approvedLeave = leaveMap.get(lookupKey);
            if (approvedLeave) {
                if (!att || att.status !== "on_leave") {
                    const notes = `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}`;
                    if (att) {
                        updates.push({ id: att.id, status: "on_leave", notes });
                    }
                    else {
                        creates.push({
                            tenantId: input.tenantId,
                            employeeId: emp.id,
                            date: targetDate,
                            status: "on_leave",
                            notes,
                        });
                    }
                    markedOnLeave++;
                }
                continue;
            }
            const roster = rosterMap.get(lookupKey);
            const isScheduledOff = roster?.shift?.code === "OFF";
            if (att && att.checkIn) {
                if (roster?.shift?.startTime && roster.shift.startTime !== "00:00") {
                    const [shH, shM] = roster.shift.startTime.split(":").map(Number);
                    const shiftStart = new Date(targetDate);
                    shiftStart.setHours(shH, shM, 0, 0);
                    const graceThreshold = new Date(shiftStart.getTime() + 15 * 60 * 1000);
                    if (new Date(att.checkIn) > graceThreshold && att.status === "present") {
                        updates.push({
                            id: att.id,
                            status: "late",
                            notes: "Auto-reconciled: Checked in past 15-min shift grace period.",
                        });
                        markedLate++;
                    }
                    else {
                        alreadyPresent++;
                    }
                }
                else {
                    alreadyPresent++;
                }
                continue;
            }
            if (!att && !isScheduledOff && isPastDate) {
                creates.push({
                    tenantId: input.tenantId,
                    employeeId: emp.id,
                    date: targetDate,
                    status: "absent",
                    notes: `Auto-reconciled: No punch recorded for scheduled ${roster?.shift?.name || "Shift"}.`,
                });
                markedAbsent++;
            }
        }
        cur.setDate(cur.getDate() + 1);
    }
    return {
        creates,
        updates,
        metrics: {
            totalEvaluated,
            markedAbsent,
            markedOnLeave,
            markedLate,
            alreadyPresent,
        },
    };
}
