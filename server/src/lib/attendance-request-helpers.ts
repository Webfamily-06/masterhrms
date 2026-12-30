/**
 * Pure attendance, overtime, regularization, and monthly KPI calculation helpers
 * shared across server API routes and unit tests (Wave FS-2).
 */

export interface AttendanceRecordLike {
  status?: string | null;
  workHours?: number | string | null;
  totalHours?: number | string | null;
  hours?: number | string | null;
}

export interface EnrichedAttendanceSummary {
  totalRecords: number;
  present: number;
  halfDay: number;
  late: number;
  leave: number;
  absent: number;
  totalWorkHours: number;
  avgWorkHours: number;
  attendanceRatePct: number;
  onTimeRatePct: number;
}

function parseHmToMinutes(raw?: string | null): number | null {
  if (!raw) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw).trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Computes overtime hours from a HH:MM start/end window.
 * Returns null if invalid or if end <= start.
 */
export function computeOvertimeHoursFromWindow(
  startTime?: string | null,
  endTime?: string | null
): number | null {
  const startMin = parseHmToMinutes(startTime);
  const endMin = parseHmToMinutes(endTime);
  if (startMin === null || endMin === null || endMin <= startMin) {
    return null;
  }
  return Math.round(((endMin - startMin) / 60) * 100) / 100;
}

/**
 * Validates that proposed check-out occurs strictly after proposed check-in when both are supplied.
 */
export function validateRegularizationWindow(
  proposedIn: Date | null,
  proposedOut: Date | null
): { ok: boolean; error?: string } {
  if (proposedIn && proposedOut && proposedOut.getTime() <= proposedIn.getTime()) {
    return {
      ok: false,
      error: "Proposed check-out time must be later than proposed check-in time.",
    };
  }
  return { ok: true };
}

/**
 * Computes strictly real database-derived monthly attendance KPIs (no synthetic fallback values).
 */
export function computeMonthlyAttendanceSummary(
  records: readonly AttendanceRecordLike[]
): EnrichedAttendanceSummary {
  let present = 0;
  let halfDay = 0;
  let late = 0;
  let leave = 0;
  let absent = 0;
  let totalWorkHours = 0;

  for (const r of records) {
    const status = String(r.status || "").toLowerCase();
    if (status === "present") present += 1;
    else if (status === "half_day") halfDay += 1;
    else if (status === "late") late += 1;
    else if (status === "on_leave" || status === "leave") leave += 1;
    else if (status === "absent") absent += 1;

    const hrs = Number(r.workHours ?? r.totalHours ?? r.hours ?? 0);
    if (Number.isFinite(hrs) && hrs > 0) {
      totalWorkHours += hrs;
    }
  }

  const totalRecords = records.length;
  const attendedDays = present + late + halfDay;
  const denominator = attendedDays + absent + leave;
  const attendanceRatePct =
    denominator > 0 ? Math.round(((present + late + halfDay * 0.5) / denominator) * 100) : 0;
  const onTimeRatePct =
    attendedDays > 0 ? Math.round((present / attendedDays) * 100) : 0;
  const avgWorkHours =
    attendedDays > 0 ? Math.round((totalWorkHours / attendedDays) * 100) / 100 : 0;

  return {
    totalRecords,
    present,
    halfDay,
    late,
    leave,
    absent,
    totalWorkHours: Math.round(totalWorkHours * 100) / 100,
    avgWorkHours,
    attendanceRatePct,
    onTimeRatePct,
  };
}
