/**
 * O(1) Map-indexed Attendance Reconciliation planner.
 * P4-HR02-012:
 * - Normalizes all calendar dates in UTC (never server-local getFullYear/setHours).
 * - Evaluates shift start times in the tenant's IANA timezone (default Asia/Kolkata).
 * - Respects tenant workingDays, saturdayPolicy, ShiftRoster (status === "weekly_off" OR shift.code === "OFF"),
 *   and active mandatory Holidays instead of marking non-working days / holidays absent.
 * - Preserves approved half-day leaves instead of overwriting worked punches as full `on_leave`.
 * - Respects shift/policy grace minutes instead of hardcoded 15m.
 */
import { isWorkingDay, parseSaturdayPolicy, type SaturdayPolicy } from "./working-days";

export interface ReconcileEmployee {
  id: string;
  branchId?: string | null;
  departmentId?: string | null;
}

export interface ReconcileAttendanceRow {
  id: string;
  employeeId: string;
  date: Date | string;
  status: string;
  checkIn?: Date | string | null;
  notes?: string | null;
}

export interface ReconcileLeaveRow {
  employeeId: string;
  startDate: Date | string;
  endDate: Date | string;
  halfDay?: boolean | null;
  days?: number | string | { toNumber?: () => number } | null;
  leaveType?: { name?: string | null } | null;
}

export interface ReconcileRosterRow {
  employeeId: string;
  rosterDate: Date | string;
  status?: string | null;
  shift?: {
    code?: string | null;
    name?: string | null;
    startTime?: string | null;
    gracePeriodMinutes?: number | null;
  } | null;
}

export interface ReconcileHolidayRow {
  date: Date | string;
  name?: string | null;
  type?: string | null;
  status?: string | null;
  branchIds?: string[] | null;
}

export interface ReconcilePolicyConfig {
  workingDays?: unknown;
  saturdayPolicy?: SaturdayPolicy | string | null;
  graceMinutes?: number | null;
}

export interface ReconcileCreateAction {
  tenantId: string;
  employeeId: string;
  date: Date;
  status: "on_leave" | "absent" | "half_day";
  notes: string;
}

export interface ReconcileUpdateAction {
  id: string;
  status: "on_leave" | "late";
  notes: string;
}

export interface ReconcilePlanResult {
  creates: ReconcileCreateAction[];
  updates: ReconcileUpdateAction[];
  metrics: {
    totalEvaluated: number;
    markedAbsent: number;
    markedOnLeave: number;
    markedLate: number;
    alreadyPresent: number;
  };
}

/**
 * Formats a Date into a deterministic UTC YYYY-MM-DD lookup key.
 */
export function toUtcDateKey(value: Date | string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
    return value.trim().slice(0, 10);
  }
  const d = value instanceof Date ? value : new Date(value);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Backward-compatible export (now UTC-safe). */
export const toLocalDateKey = toUtcDateKey;

function toUtcMidnightDate(value: Date | string): Date {
  const key = toUtcDateKey(value);
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guessUtcMs));
    const num = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const wallHour = num("hour") === 24 ? 0 : num("hour");
    const tzWallAsUtcMs = Date.UTC(num("year"), num("month") - 1, num("day"), wallHour, num("minute"), num("second"));
    return new Date(guessUtcMs - (tzWallAsUtcMs - guessUtcMs));
  } catch {
    return new Date(guessUtcMs);
  }
}

export function buildReconcileLookupMaps(input: {
  startDay: Date;
  endDay: Date;
  attendanceRows: ReconcileAttendanceRow[];
  leaveRows: ReconcileLeaveRow[];
  rosterRows: ReconcileRosterRow[];
  holidays?: ReconcileHolidayRow[];
}) {
  const attendanceMap = new Map<string, ReconcileAttendanceRow>();
  for (const row of input.attendanceRows) {
    const key = `${row.employeeId}_${toUtcDateKey(row.date)}`;
    if (!attendanceMap.has(key)) {
      attendanceMap.set(key, row);
    }
  }

  const leaveMap = new Map<string, ReconcileLeaveRow>();
  const startMs = toUtcMidnightDate(input.startDay).getTime();
  const endMs = toUtcMidnightDate(input.endDay).getTime();

  for (const leave of input.leaveRows) {
    const lsDay = toUtcMidnightDate(leave.startDate);
    const leDay = toUtcMidnightDate(leave.endDate);
    const iterStartMs = Math.max(startMs, lsDay.getTime());
    const iterEndMs = Math.min(endMs, leDay.getTime());

    for (let ms = iterStartMs; ms <= iterEndMs; ms += 86_400_000) {
      const key = `${leave.employeeId}_${toUtcDateKey(new Date(ms))}`;
      if (!leaveMap.has(key)) {
        leaveMap.set(key, leave);
      }
    }
  }

  const rosterMap = new Map<string, ReconcileRosterRow>();
  for (const roster of input.rosterRows) {
    const key = `${roster.employeeId}_${toUtcDateKey(roster.rosterDate)}`;
    if (!rosterMap.has(key)) {
      rosterMap.set(key, roster);
    }
  }

  const holidayMap = new Map<string, ReconcileHolidayRow[]>();
  for (const h of input.holidays || []) {
    if (h.status && String(h.status).toLowerCase() !== "active") continue;
    const t = String(h.type || "public").toLowerCase();
    if (t === "optional" || t === "restricted") continue;
    const key = toUtcDateKey(h.date);
    const list = holidayMap.get(key);
    if (list) list.push(h);
    else holidayMap.set(key, [h]);
  }

  return { attendanceMap, leaveMap, rosterMap, holidayMap };
}

export function planAttendanceReconciliation(input: {
  tenantId: string;
  startDay: Date;
  endDay: Date;
  employees: ReconcileEmployee[];
  attendanceRows: ReconcileAttendanceRow[];
  leaveRows: ReconcileLeaveRow[];
  rosterRows: ReconcileRosterRow[];
  holidays?: ReconcileHolidayRow[];
  policy?: ReconcilePolicyConfig | null;
  employeePolicies?: Map<string, ReconcilePolicyConfig>;
  timeZone?: string;
  todayStartMs?: number;
}): ReconcilePlanResult {
  const useTenantPolicyCalendar =
    input.policy !== undefined ||
    (input.employeePolicies !== undefined && input.employeePolicies.size > 0) ||
    input.holidays !== undefined ||
    input.timeZone !== undefined;

  if (!useTenantPolicyCalendar) {
    // Legacy pure-helper local-day parity mode (when caller omits tenant policy/holidays/timeZone)
    const toLocalKey = (v: Date | string) => {
      const d = v instanceof Date ? v : new Date(v);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const lAttMap = new Map<string, ReconcileAttendanceRow>();
    for (const r of input.attendanceRows) {
      const k = `${r.employeeId}_${toLocalKey(r.date)}`;
      if (!lAttMap.has(k)) lAttMap.set(k, r);
    }
    const lRosterMap = new Map<string, ReconcileRosterRow>();
    for (const r of input.rosterRows) {
      const k = `${r.employeeId}_${toLocalKey(r.rosterDate)}`;
      if (!lRosterMap.has(k)) lRosterMap.set(k, r);
    }
    const lLeaveMap = new Map<string, ReconcileLeaveRow>();
    const sLocal = new Date(input.startDay.getFullYear(), input.startDay.getMonth(), input.startDay.getDate());
    const eLocal = new Date(input.endDay.getFullYear(), input.endDay.getMonth(), input.endDay.getDate());
    for (const l of input.leaveRows) {
      const ls = new Date(l.startDate);
      const le = new Date(l.endDate);
      const c = new Date(sLocal.getFullYear(), sLocal.getMonth(), sLocal.getDate());
      while (c <= eLocal) {
        if (ls.getTime() <= c.getTime() && le.getTime() >= c.getTime()) {
          const k = `${l.employeeId}_${toLocalKey(c)}`;
          if (!lLeaveMap.has(k)) lLeaveMap.set(k, l);
        }
        c.setDate(c.getDate() + 1);
      }
    }
    const todayLocalMs =
      input.todayStartMs !== undefined
        ? input.todayStartMs
        : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const createsLegacy: ReconcileCreateAction[] = [];
    const updatesLegacy: ReconcileUpdateAction[] = [];
    let totalEvaluatedL = 0, markedAbsentL = 0, markedOnLeaveL = 0, markedLateL = 0, alreadyPresentL = 0;
    const cur = new Date(sLocal.getFullYear(), sLocal.getMonth(), sLocal.getDate());
    while (cur <= eLocal) {
      const targetDate = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate());
      const dateKey = toLocalKey(targetDate);
      const isPast = targetDate.getTime() < todayLocalMs;
      for (const emp of input.employees) {
        totalEvaluatedL++;
        const lk = `${emp.id}_${dateKey}`;
        const att = lAttMap.get(lk);
        const approvedLeave = lLeaveMap.get(lk);
        if (approvedLeave) {
          if (!att || att.status !== "on_leave") {
            const notes = `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}`;
            if (att) updatesLegacy.push({ id: att.id, status: "on_leave", notes });
            else createsLegacy.push({ tenantId: input.tenantId, employeeId: emp.id, date: targetDate, status: "on_leave", notes });
            markedOnLeaveL++;
          }
          continue;
        }
        const roster = lRosterMap.get(lk);
        const isOff = String(roster?.status || "").toLowerCase() === "weekly_off" || String(roster?.shift?.code || "").toUpperCase() === "OFF";
        if (att && att.checkIn) {
          if (roster?.shift?.startTime && roster.shift.startTime !== "00:00") {
            const [shH, shM] = roster.shift.startTime.split(":").map(Number);
            const shiftStart = new Date(targetDate);
            shiftStart.setHours(shH, shM, 0, 0);
            const graceThreshold = new Date(shiftStart.getTime() + 15 * 60 * 1000);
            if (new Date(att.checkIn) > graceThreshold && att.status === "present") {
              updatesLegacy.push({ id: att.id, status: "late", notes: "Auto-reconciled: Checked in past 15-min shift grace period." });
              markedLateL++;
            } else {
              alreadyPresentL++;
            }
          } else {
            alreadyPresentL++;
          }
          continue;
        }
        if (!att && !isOff && isPast) {
          createsLegacy.push({
            tenantId: input.tenantId,
            employeeId: emp.id,
            date: targetDate,
            status: "absent",
            notes: `Auto-reconciled: No punch recorded for scheduled ${roster?.shift?.name || "Shift"}.`,
          });
          markedAbsentL++;
        }
      }
      cur.setDate(cur.getDate() + 1);
    }
    return {
      creates: createsLegacy,
      updates: updatesLegacy,
      metrics: {
        totalEvaluated: totalEvaluatedL,
        markedAbsent: markedAbsentL,
        markedOnLeave: markedOnLeaveL,
        markedLate: markedLateL,
        alreadyPresent: alreadyPresentL,
      },
    };
  }

  const { attendanceMap, leaveMap, rosterMap, holidayMap } = buildReconcileLookupMaps({
    startDay: input.startDay,
    endDay: input.endDay,
    attendanceRows: input.attendanceRows,
    leaveRows: input.leaveRows,
    rosterRows: input.rosterRows,
    holidays: input.holidays,
  });

  const timeZone = input.timeZone || "Asia/Kolkata";
  const now = new Date();
  let todayMidnightMs: number;
  if (input.todayStartMs !== undefined) {
    todayMidnightMs = input.todayStartMs;
  } else {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(now);
      const num = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
      todayMidnightMs = Date.UTC(num("year"), num("month") - 1, num("day"));
    } catch {
      todayMidnightMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    }
  }

  const defaultWorkingDays = input.policy?.workingDays ?? "Mon,Tue,Wed,Thu,Fri";
  const defaultSatPolicy = parseSaturdayPolicy(input.policy?.saturdayPolicy, defaultWorkingDays);
  const defaultGraceMinutes = Number(input.policy?.graceMinutes ?? 15);

  const creates: ReconcileCreateAction[] = [];
  const updates: ReconcileUpdateAction[] = [];

  let totalEvaluated = 0;
  let markedAbsent = 0;
  let markedOnLeave = 0;
  let markedLate = 0;
  let alreadyPresent = 0;

  const startUtc = toUtcMidnightDate(input.startDay);
  const endUtc = toUtcMidnightDate(input.endDay);

  for (let ms = startUtc.getTime(); ms <= endUtc.getTime(); ms += 86_400_000) {
    const targetDate = new Date(ms);
    const dateKey = toUtcDateKey(targetDate);
    const isPastDate = targetDate.getTime() < todayMidnightMs;
    const dayHolidays = holidayMap.get(dateKey) || [];

    for (const emp of input.employees) {
      totalEvaluated++;
      const lookupKey = `${emp.id}_${dateKey}`;
      const empPolicy = input.employeePolicies?.get(emp.id);
      const workingDaysCfg = empPolicy?.workingDays ?? defaultWorkingDays;
      const satPolicy: SaturdayPolicy = empPolicy
        ? parseSaturdayPolicy(empPolicy.saturdayPolicy, workingDaysCfg)
        : defaultSatPolicy;
      const policyGraceMinutes = Number(empPolicy?.graceMinutes ?? defaultGraceMinutes);

      const att = attendanceMap.get(lookupKey);
      const approvedLeave = leaveMap.get(lookupKey);

      if (approvedLeave) {
        const isHalfDayLeave = Boolean(approvedLeave.halfDay) || Number(approvedLeave.days || 0) === 0.5;
        if (isHalfDayLeave) {
          // Preserve worked punches on approved half-day leaves (never overwrite as full on_leave)
          if (att) {
            alreadyPresent++;
          } else if (isPastDate) {
            creates.push({
              tenantId: input.tenantId,
              employeeId: emp.id,
              date: targetDate,
              status: "half_day",
              notes: `Approved Half-Day Leave: ${approvedLeave.leaveType?.name || "Leave"}`,
            });
            markedOnLeave++;
          }
          continue;
        }

        if (!att || att.status !== "on_leave") {
          const notes = `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}`;
          if (att) {
            updates.push({ id: att.id, status: "on_leave", notes });
          } else {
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
      const isHoliday = dayHolidays.some((h) => {
        if (!Array.isArray(h.branchIds) || h.branchIds.length === 0) return true;
        return emp.branchId ? h.branchIds.includes(emp.branchId) : true;
      });
      const isRosterOff =
        String(roster?.status || "").toLowerCase() === "weekly_off" ||
        String(roster?.shift?.code || "").toUpperCase() === "OFF";
      const isScheduledOff =
        isHoliday ||
        isRosterOff ||
        (!roster && !isWorkingDay(targetDate, workingDaysCfg, satPolicy));

      if (att && att.checkIn) {
        if (roster?.shift?.startTime && roster.shift.startTime !== "00:00") {
          const [shH, shM] = roster.shift.startTime.split(":").map(Number);
          const shiftStartUtc = zonedWallTimeToUtc(
            targetDate.getUTCFullYear(),
            targetDate.getUTCMonth() + 1,
            targetDate.getUTCDate(),
            shH,
            shM,
            timeZone
          );
          const effectiveGrace = Number(roster.shift.gracePeriodMinutes ?? policyGraceMinutes);
          const graceThreshold = new Date(shiftStartUtc.getTime() + effectiveGrace * 60 * 1000);
          if (new Date(att.checkIn).getTime() > graceThreshold.getTime() && att.status === "present") {
            updates.push({
              id: att.id,
              status: "late",
              notes: `Auto-reconciled: Checked in past ${effectiveGrace}-min shift grace period.`,
            });
            markedLate++;
          } else {
            alreadyPresent++;
          }
        } else {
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
