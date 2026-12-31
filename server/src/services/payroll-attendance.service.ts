import { PrismaClient } from '@prisma/client';
import Decimal from 'decimal.js';
import { AttendanceService } from './attendance.service';
import { isWorkingDay, parseSaturdayPolicy, type SaturdayPolicy } from '../lib/working-days';

export interface AttendanceWindowOptions {
  periodMonth: number;
  periodYear: number;
  cutoffStartDay?: number; // e.g. 25 for 25th of prev month; default 1 (calendar month)
  cutoffEndDay?: number;   // e.g. 24 for 24th of current month; default 0 (last day of month)
}

export interface EmployeeAttendanceSummary {
  employeeId: string;
  employeeCode: string;
  totalMonthDays: number;
  totalWorkingDays: number;
  presentDays: number;
  halfDays: number;
  approvedPaidLeaveDays: number;
  approvedUnpaidLeaveDays: number;
  calculatedLopDays: number;
  manualLopAdjustment: number;
  finalLopDays: number;
  payableDays: number;
  prorationFactor: Decimal;
  overtimeHours: number;
  isAttendanceLocked: boolean;
  auditNotes?: string;
}

function toUtcDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function toUtcMidnight(value: Date | string): Date {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export class PayrollAttendanceService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Determine date range for cutoff window
   */
  getCutoffDateRange(options: AttendanceWindowOptions): { startDate: Date; endDate: Date; totalMonthDays: number } {
    const { periodMonth, periodYear, cutoffStartDay = 1, cutoffEndDay = 0 } = options;

    const daysInCurrentMonth = new Date(Date.UTC(periodYear, periodMonth, 0)).getUTCDate();

    let startDate: Date;
    let endDate: Date;

    if (cutoffStartDay === 1 && (cutoffEndDay === 0 || cutoffEndDay === daysInCurrentMonth)) {
      // Standard calendar month
      startDate = new Date(Date.UTC(periodYear, periodMonth - 1, 1, 0, 0, 0));
      endDate = new Date(Date.UTC(periodYear, periodMonth - 1, daysInCurrentMonth, 23, 59, 59));
    } else {
      // Custom cutoff: e.g. 25th of previous month to 24th of current month
      const prevMonth = periodMonth === 1 ? 12 : periodMonth - 1;
      const prevYear = periodMonth === 1 ? periodYear - 1 : periodYear;
      startDate = new Date(Date.UTC(prevYear, prevMonth - 1, cutoffStartDay, 0, 0, 0));
      endDate = new Date(Date.UTC(periodYear, periodMonth - 1, cutoffEndDay, 23, 59, 59));
    }

    return {
      startDate,
      endDate,
      totalMonthDays: daysInCurrentMonth,
    };
  }

  /**
   * Calculate attendance & LOP summary for an employee or all active employees in tenant.
   * P4-HR02-006:
   * - Credits non-working weekends (respecting tenant workingDays/saturdayPolicy & ShiftRoster OFF)
   *   and active tenant/branch mandatory public holidays instead of docking them as LOP.
   * - Deduplicates overtime per calendar date (max of punch OT vs approved OT request) to prevent double-counting.
   * - Uses LeaveType.isPaid boolean instead of fragile name regex.
   * - Clamps cross-month leaves strictly to [startDate, endDate].
   */
  async computeTenantAttendance(
    tenantId: string,
    options: AttendanceWindowOptions,
    lopOverrides?: Record<string, { lopDays: number; reason: string }>
  ): Promise<Map<string, EmployeeAttendanceSummary>> {
    const { startDate, endDate, totalMonthDays } = this.getCutoffDateRange(options);
    const startDay = toUtcMidnight(startDate);
    const endDay = toUtcMidnight(endDate);

    // Verify if P3 attendance month is locked
    const isAttendanceLocked = await AttendanceService.isMonthLocked(
      tenantId,
      new Date(Date.UTC(options.periodYear, options.periodMonth - 1, 1))
    );

    const [
      employees,
      attendanceRecords,
      leaveRequests,
      overtimeRequests,
      policies,
      holidays,
      shiftRosters,
    ] = await Promise.all([
      this.prisma.employee.findMany({
        where: { tenantId, status: 'active' },
        select: { id: true, employeeCode: true, branchId: true, departmentId: true },
      }),
      this.prisma.attendance.findMany({
        where: {
          tenantId,
          date: { gte: startDate, lte: endDate },
        },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          tenantId,
          status: 'approved',
          OR: [{ startDate: { lte: endDate }, endDate: { gte: startDate } }],
        },
        include: { leaveType: true },
      }),
      this.prisma.overtimeRequest.findMany({
        where: {
          tenantId,
          status: 'approved',
          overtimeDate: { gte: startDate, lte: endDate },
        },
      }),
      (this.prisma as any).attendancePolicy?.findMany
        ? this.prisma.attendancePolicy.findMany({ where: { tenantId } }).catch(() => [])
        : Promise.resolve([]),
      (this.prisma as any).holiday?.findMany
        ? this.prisma.holiday
            .findMany({
              where: {
                tenantId,
                status: 'active',
                date: { gte: startDate, lte: endDate },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      (this.prisma as any).shiftRoster?.findMany
        ? this.prisma.shiftRoster
            .findMany({
              where: {
                tenantId,
                rosterDate: { gte: startDay, lte: endDay },
              },
              include: { shift: { select: { code: true } } },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    // Enumerate UTC calendar days in [startDay, endDay]
    const windowDays: Date[] = [];
    for (
      let cur = new Date(startDay.getTime());
      cur.getTime() <= endDay.getTime();
      cur = new Date(cur.getTime() + 86_400_000)
    ) {
      windowDays.push(cur);
    }
    const totalWindowDays = Math.max(1, windowDays.length);

    // Filter mandatory holidays only (exclude optional/restricted holidays)
    const mandatoryHolidays = (holidays || []).filter((h: any) => {
      const t = String(h.type || 'public').toLowerCase();
      return t !== 'optional' && t !== 'restricted';
    });

    const holidaysByDateKey = new Map<string, any[]>();
    for (const h of mandatoryHolidays) {
      const key = toUtcDateKey(h.date);
      const list = holidaysByDateKey.get(key);
      if (list) list.push(h);
      else holidaysByDateKey.set(key, [h]);
    }

    const rosterByEmpDate = new Map<string, any>();
    for (const r of shiftRosters || []) {
      rosterByEmpDate.set(`${r.employeeId}_${toUtcDateKey(r.rosterDate)}`, r);
    }

    const defaultPolicy =
      (policies || []).find((p: any) => p.isDefault) || (policies || [])[0] || null;

    const resolveEmployeePolicy = (emp: { branchId?: string | null; departmentId?: string | null }) => {
      const list = policies || [];
      return (
        list.find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && p.departmentId && emp.departmentId && p.departmentId === emp.departmentId) ||
        list.find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && !p.departmentId) ||
        list.find((p: any) => p.departmentId && emp.departmentId && p.departmentId === emp.departmentId && !p.branchId) ||
        defaultPolicy
      );
    };

    const result = new Map<string, EmployeeAttendanceSummary>();

    for (const emp of employees) {
      const empPunches = attendanceRecords.filter((a) => a.employeeId === emp.id);
      const empLeaves = leaveRequests.filter((l) => l.employeeId === emp.id);
      const empOvertimes = overtimeRequests.filter((o) => o.employeeId === emp.id);
      const empPolicy = resolveEmployeePolicy(emp);
      const workingDaysCfg = empPolicy?.workingDays || 'Mon,Tue,Wed,Thu,Fri';
      const satPolicy: SaturdayPolicy = parseSaturdayPolicy(
        (empPolicy as any)?.saturdayPolicy,
        workingDaysCfg
      );

      // Map punches by dateKey and deduplicate OT per dateKey
      const punchByDate = new Map<string, any>();
      const punchOtHoursByDate = new Map<string, number>();
      let presentPunches = 0;
      let halfDayPunches = 0;

      for (const p of empPunches) {
        const key = toUtcDateKey(p.date);
        punchByDate.set(key, p);
        if (p.status === 'present' || p.status === 'late') {
          presentPunches++;
        } else if (p.status === 'half_day') {
          halfDayPunches++;
        }
        if (p.overtimeMinutes && p.overtimeMinutes > 0) {
          punchOtHoursByDate.set(key, (punchOtHoursByDate.get(key) || 0) + Number(p.overtimeMinutes) / 60);
        }
      }

      const requestOtHoursByDate = new Map<string, number>();
      for (const o of empOvertimes) {
        const key = toUtcDateKey(o.overtimeDate);
        const hrs = Math.max(0, Number(o.hoursRequested || 0));
        requestOtHoursByDate.set(key, (requestOtHoursByDate.get(key) || 0) + hrs);
      }

      // Deduplicate OT per date: if both punch OT and approved OT request exist on the same day, take max
      const allOtDates = new Set<string>([...punchOtHoursByDate.keys(), ...requestOtHoursByDate.keys()]);
      let totalOvertimeHoursRaw = 0;
      for (const dKey of allOtDates) {
        totalOvertimeHoursRaw += Math.max(
          punchOtHoursByDate.get(dKey) || 0,
          requestOtHoursByDate.get(dKey) || 0
        );
      }
      const totalOvertimeHours = Math.round(totalOvertimeHoursRaw * 100) / 100;

      // Clamp approved leaves strictly to [startDay, endDay] and bucket per dateKey
      const paidLeaveCreditByDate = new Map<string, number>();
      const unpaidLeaveByDate = new Map<string, number>();

      for (const l of empLeaves) {
        // Use authoritative LeaveType.isPaid boolean (never brittle name regex)
        const isPaid =
          l.leaveType && typeof (l.leaveType as any).isPaid === 'boolean'
            ? Boolean((l.leaveType as any).isPaid)
            : true;
        const lStart = toUtcMidnight(l.startDate);
        const lEnd = toUtcMidnight(l.endDate);
        const clampedStartMs = Math.max(startDay.getTime(), lStart.getTime());
        const clampedEndMs = Math.min(endDay.getTime(), lEnd.getTime());
        if (clampedStartMs > clampedEndMs) continue;

        const isHalfDayLeave = Boolean((l as any).halfDay) || Number(l.days || 0) === 0.5;
        const targetMap = isPaid ? paidLeaveCreditByDate : unpaidLeaveByDate;

        for (let ms = clampedStartMs; ms <= clampedEndMs; ms += 86_400_000) {
          const dKey = toUtcDateKey(new Date(ms));
          const credit = isHalfDayLeave ? 0.5 : 1.0;
          targetMap.set(dKey, Math.min(1.0, (targetMap.get(dKey) || 0) + credit));
        }
      }

      // Day-by-day working-day, holiday, weekend, leave & punch reconciliation
      let empWorkingDays = 0;
      let paidLeaveDays = 0;
      let unpaidLeaveDays = 0;
      let totalCreditedDays = 0;

      for (const dayDate of windowDays) {
        const dKey = toUtcDateKey(dayDate);

        // Check if mandatory public holiday applies to this employee
        const dayHolidays = holidaysByDateKey.get(dKey) || [];
        const isHoliday = dayHolidays.some((h: any) => {
          if (!Array.isArray(h.branchIds) || h.branchIds.length === 0) return true;
          return emp.branchId ? h.branchIds.includes(emp.branchId) : true;
        });

        // Check shift roster override vs policy workingDays/saturdayPolicy
        const roster = rosterByEmpDate.get(`${emp.id}_${dKey}`);
        let isScheduledWorkingDay: boolean;
        if (isHoliday) {
          isScheduledWorkingDay = false;
        } else if (roster) {
          const isOff =
            String(roster.status || '').toLowerCase() === 'weekly_off' ||
            String(roster.shift?.code || '').toUpperCase() === 'OFF';
          isScheduledWorkingDay = !isOff;
        } else {
          isScheduledWorkingDay = isWorkingDay(dayDate, workingDaysCfg, satPolicy);
        }

        if (!isScheduledWorkingDay) {
          // Non-working weekend / weekly off / mandatory public holiday is credited (never docked as LOP)
          totalCreditedDays += 1.0;
          continue;
        }

        empWorkingDays++;
        const paidLv = paidLeaveCreditByDate.get(dKey) || 0;
        const unpaidLv = unpaidLeaveByDate.get(dKey) || 0;
        paidLeaveDays += paidLv;
        unpaidLeaveDays += unpaidLv;

        const punch = punchByDate.get(dKey);
        let punchCredit = 0;
        if (punch) {
          if (punch.status === 'present' || punch.status === 'late') {
            punchCredit = 1.0;
          } else if (punch.status === 'half_day') {
            punchCredit = 0.5;
          }
        }
        totalCreditedDays += Math.min(1.0, punchCredit + paidLv);
      }

      paidLeaveDays = Math.round(paidLeaveDays * 10) / 10;
      unpaidLeaveDays = Math.round(unpaidLeaveDays * 10) / 10;

      let calculatedLop = 0;
      let payableDays = totalMonthDays;

      if (empPunches.length > 0) {
        calculatedLop = Math.max(0, Math.round((totalWindowDays - totalCreditedDays) * 10) / 10);
        payableDays = Math.max(0, Math.min(totalMonthDays, Math.round((totalMonthDays - calculatedLop) * 10) / 10));
      } else {
        // No explicit biometric/web punches uploaded for this month: default to full month minus approved unpaid leaves
        calculatedLop = Math.min(totalMonthDays, unpaidLeaveDays);
        payableDays = Math.max(0, Math.round((totalMonthDays - calculatedLop) * 10) / 10);
      }

      // Check manual LOP override
      let manualLopAdjustment = 0;
      let auditNotes: string | undefined;
      if (lopOverrides && lopOverrides[emp.id]) {
        const override = lopOverrides[emp.id];
        manualLopAdjustment = override.lopDays - calculatedLop;
        calculatedLop = override.lopDays;
        payableDays = Math.max(0, totalMonthDays - calculatedLop);
        auditNotes = `LOP manually overridden to ${override.lopDays} days. Reason: ${override.reason}`;
      }

      const prorationFactor = new Decimal(payableDays).dividedBy(new Decimal(totalMonthDays));

      result.set(emp.id, {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        totalMonthDays,
        totalWorkingDays: empWorkingDays,
        presentDays: presentPunches,
        halfDays: halfDayPunches,
        approvedPaidLeaveDays: paidLeaveDays,
        approvedUnpaidLeaveDays: unpaidLeaveDays,
        calculatedLopDays: calculatedLop,
        manualLopAdjustment,
        finalLopDays: calculatedLop,
        payableDays,
        prorationFactor,
        overtimeHours: totalOvertimeHours,
        isAttendanceLocked,
        auditNotes,
      });
    }

    return result;
  }
}
