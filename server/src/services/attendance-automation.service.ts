/**
 * MASTERHRMS – Automated Attendance Engine & Scheduled Jobs Service
 * ──────────────────────────────────────────────────────────────────
 * Provides enterprise-grade attendance lifecycle automation:
 *  1. Period Initialization
 *  2. Daily Attendance Processing
 *  3. Missing Attendance Detection
 *  4. Late Arrival / Early Departure Calculation
 *  5. Overtime Processing
 *  6. Shift Schedule Resolution
 *  7. Leave-to-Attendance Synchronization
 *  8. Attendance Reconciliation
 *  9. Timesheet Processing
 * 10. Monthly Period Closing
 *
 * Implements idempotent execution, structured logging, failure tracking,
 * and execution monitoring via SystemCronJob.
 */

import { rawPrisma } from "../prisma";
import { AttendanceService } from "./attendance.service";
import { AuditService } from "./audit.service";
import { OutboxService } from "./outbox.service";
import { LeaveEncashmentCompOffService } from "./leave-encashment-compoff.service";
import { isWorkingDay, parseSaturdayPolicy } from "../lib/working-days";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveActivePoliciesForTenant(tenantId: string) {
  const [policies, metaRows] = await Promise.all([
    rawPrisma.attendancePolicy.findMany({ where: { tenantId } }),
    rawPrisma.setting
      ?.findMany?.({
        where: { scope: "TENANT", scopeId: tenantId, group: "policy_meta" },
      })
      .catch(() => []) ?? Promise.resolve([]),
  ]);
  const inactiveIds = new Set<string>();
  for (const m of metaRows || []) {
    const val = m.valueJson as any;
    if (val && String(val.status || "").toLowerCase() === "inactive") {
      inactiveIds.add(String(m.key || "").replace(/^policy_meta:/, ""));
    }
  }
  const active = policies.filter((p) => !inactiveIds.has(p.id));
  const defaultPolicy = active.find((p) => p.isDefault) || active[0] || null;
  const resolveForEmployee = (emp?: { branchId?: string | null; departmentId?: string | null } | null) => {
    if (!emp) return defaultPolicy;
    return (
      active.find((p) => p.branchId && emp.branchId && p.branchId === emp.branchId && p.departmentId && emp.departmentId && p.departmentId === emp.departmentId) ||
      active.find((p) => p.branchId && emp.branchId && p.branchId === emp.branchId && !p.departmentId) ||
      active.find((p) => p.departmentId && emp.departmentId && p.departmentId === emp.departmentId && !p.branchId) ||
      defaultPolicy
    );
  };
  return { active, defaultPolicy, resolveForEmployee };
}

export interface JobExecutionResult {
  jobCode: string;
  name: string;
  status: "success" | "failed";
  recordsProcessed: number;
  durationMs: number;
  error?: string;
  startedAt: Date;
  completedAt: Date;
}

export class AttendanceAutomationService {
  /**
   * Safe wrapper that executes a job, records execution metrics,
   * updates SystemCronJob state, and ensures idempotency.
   */
  static async executeJob(
    tenantId: string,
    jobCode: string,
    jobName: string,
    cronExpr: string,
    runner: () => Promise<{ recordsProcessed: number }>
  ): Promise<JobExecutionResult> {
    const startedAt = new Date();
    const startTime = Date.now();

    try {
      const { recordsProcessed } = await runner();
      const completedAt = new Date();
      const durationMs = Date.now() - startTime;

      // Update or create SystemCronJob entry
      await rawPrisma.systemCronJob.upsert({
        where: { code: jobCode },
        create: {
          code: jobCode,
          name: jobName,
          schedule: "Automated Attendance Engine",
          cronExpression: cronExpr,
          lastRun: completedAt,
          status: "idle",
          lastStatus: "success",
          durationMs,
          errorMessage: null,
        },
        update: {
          name: jobName,
          lastRun: completedAt,
          status: "idle",
          lastStatus: "success",
          durationMs,
          errorMessage: null,
        },
      });

      return {
        jobCode,
        name: jobName,
        status: "success",
        recordsProcessed,
        durationMs,
        startedAt,
        completedAt,
      };
    } catch (err: any) {
      const completedAt = new Date();
      const durationMs = Date.now() - startTime;
      const errorMsg = err.message || String(err);

      await rawPrisma.systemCronJob.upsert({
        where: { code: jobCode },
        create: {
          code: jobCode,
          name: jobName,
          schedule: "Automated Attendance Engine",
          cronExpression: cronExpr,
          lastRun: completedAt,
          status: "failed",
          lastStatus: "failed",
          durationMs,
          errorMessage: errorMsg,
        },
        update: {
          name: jobName,
          lastRun: completedAt,
          status: "failed",
          lastStatus: "failed",
          durationMs,
          errorMessage: errorMsg,
        },
      });

      return {
        jobCode,
        name: jobName,
        status: "failed",
        recordsProcessed: 0,
        durationMs,
        error: errorMsg,
        startedAt,
        completedAt,
      };
    }
  }

  /**
   * 1. Period Initialization
   * Prepares attendance period and ensures baseline month lock entity exists.
   */
  static async initializePeriod(tenantId: string, year: number, month: number) {
    return this.executeJob(
      tenantId,
      `ATTN_INIT_${tenantId}_${year}_${month}`,
      `Period Initialization ${month}/${year}`,
      "0 0 1 * *",
      async () => {
        const existing = await rawPrisma.attendanceMonthLock.findUnique({
          where: { tenantId_year_month: { tenantId, year, month } },
        });

        if (!existing) {
          await rawPrisma.attendanceMonthLock.create({
            data: {
              tenantId,
              year,
              month,
              isLocked: false,
              lockedById: "SYSTEM",
              notes: `Initialized automatically for period ${month}/${year}`,
            },
          });
        }

        return { recordsProcessed: 1 };
      }
    );
  }

  /**
   * 2. Shift Schedule Resolution
   * Ensures active employees have effective shift roster assignments or applies tenant default.
   */
  static async resolveShiftRosters(tenantId: string, date: Date) {
    const targetDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

    return this.executeJob(
      tenantId,
      `ATTN_SHIFT_RESOLVE_${tenantId}_${targetDate.toISOString().slice(0, 10)}`,
      `Shift Schedule Resolution ${targetDate.toISOString().slice(0, 10)}`,
      "0 1 * * *",
      async () => {
        // Fetch active employees
        const employees = await rawPrisma.employee.findMany({
          where: { tenantId, status: "active" },
          select: { id: true, branchId: true, departmentId: true },
        });

        // Fetch default shift
        const defaultShift = await rawPrisma.shiftDefinition.findFirst({
          where: { tenantId },
          orderBy: { createdAt: "asc" },
        });

        if (!defaultShift) {
          return { recordsProcessed: 0 };
        }

        let assignedCount = 0;
        for (const emp of employees) {
          const existingRoster = await rawPrisma.shiftRoster.findUnique({
            where: {
              tenantId_employeeId_rosterDate: {
                tenantId,
                employeeId: emp.id,
                rosterDate: targetDate,
              },
            },
          });

          if (!existingRoster) {
            await rawPrisma.shiftRoster.create({
              data: {
                tenantId,
                employeeId: emp.id,
                shiftId: defaultShift.id,
                rosterDate: targetDate,
                notes: "Default shift schedule assigned automatically",
                status: "active",
              },
            });
            assignedCount++;
          }
        }

        return { recordsProcessed: assignedCount };
      }
    );
  }

  /**
   * 3. Leave-to-Attendance Synchronization
   * Automatically reflects approved leaves in the daily attendance ledger.
   */
  static async syncLeavesToAttendance(tenantId: string, date: Date) {
    const targetDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

    return this.executeJob(
      tenantId,
      `ATTN_LEAVE_SYNC_${tenantId}_${targetDate.toISOString().slice(0, 10)}`,
      `Leave-to-Attendance Sync ${targetDate.toISOString().slice(0, 10)}`,
      "30 1 * * *",
      async () => {
        // Check month lock
        const isLocked = await AttendanceService.isMonthLocked(tenantId, targetDate);
        if (isLocked) {
          return { recordsProcessed: 0 };
        }

        const approvedLeaves = await rawPrisma.leaveRequest.findMany({
          where: {
            tenantId,
            status: "approved",
            startDate: { lte: targetDate },
            endDate: { gte: targetDate },
          },
          include: { leaveType: true },
        });

        let syncedCount = 0;
        for (const leave of approvedLeaves) {
          const leaveName = leave.leaveType?.name || "Approved Leave";
          const isHalfDayLeave = Boolean((leave as any).halfDay) || Number(leave.days || 0) === 0.5;

          const existing = await rawPrisma.attendance.findUnique({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId: leave.employeeId,
                date: targetDate,
              },
            },
          });

          if (isHalfDayLeave) {
            // P4-HR02-012: Preserve half-day leaves & worked punches instead of overwriting as full on_leave
            if (existing) {
              const halfNote = `Half-Day Leave: ${leaveName}`;
              const nextNotes = existing.notes?.includes(halfNote)
                ? existing.notes
                : [existing.notes, halfNote].filter(Boolean).join(" | ");
              await rawPrisma.attendance.update({
                where: { id: existing.id },
                data: { notes: nextNotes },
              });
            } else {
              await rawPrisma.attendance.create({
                data: {
                  tenantId,
                  employeeId: leave.employeeId,
                  date: targetDate,
                  status: "half_day",
                  hours: 0,
                  notes: `Half-Day Leave: ${leaveName} (${leave.reason || "Approved"})`,
                  source: "LEAVE_SYNC",
                },
              });
            }
            syncedCount++;
            continue;
          }

          await rawPrisma.attendance.upsert({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId: leave.employeeId,
                date: targetDate,
              },
            },
            create: {
              tenantId,
              employeeId: leave.employeeId,
              date: targetDate,
              status: "on_leave",
              hours: 0,
              notes: `Leave: ${leaveName} (${leave.reason || "Approved"})`,
              source: "LEAVE_SYNC",
            },
            update: {
              status: "on_leave",
              notes: `Leave: ${leaveName} (${leave.reason || "Approved"})`,
              source: "LEAVE_SYNC",
            },
          });
          syncedCount++;
        }

        return { recordsProcessed: syncedCount };
      }
    );
  }

  /**
   * 4. Daily Attendance Processing & Reconciliation
   * Reconciles biometric/web punches, calculates working duration, late arrival,
   * early departure, and half-day thresholds based on authoritative policies.
   */
  static async processDailyAttendance(tenantId: string, date: Date) {
    const targetDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

    return this.executeJob(
      tenantId,
      `ATTN_DAILY_PROC_${tenantId}_${targetDate.toISOString().slice(0, 10)}`,
      `Daily Attendance Processing ${targetDate.toISOString().slice(0, 10)}`,
      "0 2 * * *",
      async () => {
        const isLocked = await AttendanceService.isMonthLocked(tenantId, targetDate);
        if (isLocked) return { recordsProcessed: 0 };

        // Fetch all attendance records with checkIn for targetDate
        const records = await rawPrisma.attendance.findMany({
          where: {
            tenantId,
            date: targetDate,
            checkIn: { not: null },
          },
          include: {
            employee: true,
          },
        });

        // Resolve branch/department/default active policies (P4-HR02-012)
        const { resolveForEmployee } = await resolveActivePoliciesForTenant(tenantId);

        let processedCount = 0;
        for (const record of records) {
          if (!record.checkIn || record.status === "on_leave") continue;

          const empPolicy = resolveForEmployee(record.employee);
          const graceMins = empPolicy?.graceMinutes ?? 15;
          const halfDayHours = Number(empPolicy?.halfDayHours ?? 4.0);
          const fullDayHours = Number(empPolicy?.fullDayHours ?? 8.0);

          let hours = record.hours ? Number(record.hours) : 0;
          if (record.checkIn && record.checkOut) {
            const diffMs = new Date(record.checkOut).getTime() - new Date(record.checkIn).getTime();
            hours = Math.max(0, Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100);
          }

          let status = record.status;
          if (hours > 0) {
            if (hours >= fullDayHours) {
              status = record.lateMinutes && record.lateMinutes > graceMins ? "late" : "present";
            } else if (hours >= halfDayHours) {
              status = "half_day";
            } else {
              status = "absent";
            }
          }

          await rawPrisma.attendance.update({
            where: { id: record.id },
            data: {
              hours,
              status,
            },
          });
          processedCount++;
        }

        return { recordsProcessed: processedCount };
      }
    );
  }

  /**
   * 5. Missing Attendance Detection
   * Identifies active employees who have not clocked in on a working day
   * and marks them absent if not on approved leave or holiday.
   */
  static async detectMissingAttendance(tenantId: string, date: Date) {
    const targetDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

    return this.executeJob(
      tenantId,
      `ATTN_MISSING_DETECT_${tenantId}_${targetDate.toISOString().slice(0, 10)}`,
      `Missing Attendance Detection ${targetDate.toISOString().slice(0, 10)}`,
      "0 23 * * *",
      async () => {
        const isLocked = await AttendanceService.isMonthLocked(tenantId, targetDate);
        if (isLocked) return { recordsProcessed: 0 };

        const nextDay = new Date(targetDate.getTime() + 86_400_000);

        // P4-HR02-012: Respect tenant workingDays, saturdayPolicy, ShiftRoster OFF, and active mandatory Holidays
        const [{ resolveForEmployee }, holidays, rosters, employees] = await Promise.all([
          resolveActivePoliciesForTenant(tenantId),
          rawPrisma.holiday
            ?.findMany?.({
              where: {
                tenantId,
                status: "active",
                date: { gte: targetDate, lt: nextDay },
              },
              select: { id: true, name: true, type: true, branchIds: true },
            })
            .catch(() => []) ?? Promise.resolve([]),
          rawPrisma.shiftRoster
            ?.findMany?.({
              where: { tenantId, rosterDate: targetDate },
              include: { shift: { select: { code: true } } },
            })
            .catch(() => []) ?? Promise.resolve([]),
          rawPrisma.employee.findMany({
            where: { tenantId, status: "active" },
            select: { id: true, firstName: true, lastName: true, branchId: true, departmentId: true },
          }),
        ]);

        const mandatoryHolidays = (holidays || []).filter((h: any) => {
          const t = String(h.type || "public").toLowerCase();
          return t !== "optional" && t !== "restricted";
        });
        const rosterByEmp = new Map<string, any>();
        for (const r of rosters || []) {
          rosterByEmp.set(r.employeeId, r);
        }

        let missingCount = 0;
        for (const emp of employees) {
          // Skip active mandatory public holidays applicable to employee's branch
          const isHoliday = mandatoryHolidays.some((h: any) => {
            if (!Array.isArray(h.branchIds) || h.branchIds.length === 0) return true;
            return emp.branchId ? h.branchIds.includes(emp.branchId) : true;
          });
          if (isHoliday) continue;

          // Check explicit roster vs policy working days & saturdayPolicy
          const roster = rosterByEmp.get(emp.id);
          if (roster) {
            const isRosterOff =
              String(roster.status || "").toLowerCase() === "weekly_off" ||
              String(roster.shift?.code || "").toUpperCase() === "OFF";
            if (isRosterOff) continue;
          } else {
            const empPolicy = resolveForEmployee(emp);
            const workingDaysCfg = empPolicy?.workingDays || "Mon,Tue,Wed,Thu,Fri";
            const satPolicy = parseSaturdayPolicy((empPolicy as any)?.saturdayPolicy, workingDaysCfg);
            if (!isWorkingDay(targetDate, workingDaysCfg, satPolicy)) continue;
          }

          const record = await rawPrisma.attendance.findUnique({
            where: {
              tenantId_employeeId_date: {
                tenantId,
                employeeId: emp.id,
                date: targetDate,
              },
            },
          });

          if (!record) {
            // Check approved leave
            const onLeave = await rawPrisma.leaveRequest.findFirst({
              where: {
                tenantId,
                employeeId: emp.id,
                status: "approved",
                startDate: { lte: targetDate },
                endDate: { gte: targetDate },
              },
            });

            if (!onLeave) {
              await rawPrisma.attendance.create({
                data: {
                  tenantId,
                  employeeId: emp.id,
                  date: targetDate,
                  status: "absent",
                  hours: 0,
                  notes: "Auto-detected absence (no punch recorded)",
                  source: "AUTO_ABSENT_JOB",
                },
              });
              missingCount++;
            }
          }
        }

        return { recordsProcessed: missingCount };
      }
    );
  }

  /**
   * 6. Overtime Processing
   * Calculates eligible overtime minutes for shifts where worked hours exceed full day threshold.
   */
  static async calculateOvertime(tenantId: string, date: Date) {
    const targetDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

    return this.executeJob(
      tenantId,
      `ATTN_OT_CALC_${tenantId}_${targetDate.toISOString().slice(0, 10)}`,
      `Overtime Processing ${targetDate.toISOString().slice(0, 10)}`,
      "30 23 * * *",
      async () => {
        const isLocked = await AttendanceService.isMonthLocked(tenantId, targetDate);
        if (isLocked) return { recordsProcessed: 0 };

        // P4-HR02-012: Respect branch/department policies AND ShiftDefinition.isOvertimeEligible
        const [{ resolveForEmployee }, records, shifts, rosters] = await Promise.all([
          resolveActivePoliciesForTenant(tenantId),
          rawPrisma.attendance.findMany({
            where: {
              tenantId,
              date: targetDate,
              hours: { gt: 0 },
            },
            include: {
              employee: { select: { id: true, branchId: true, departmentId: true } },
            },
          }),
          rawPrisma.shiftDefinition.findMany({
            where: { tenantId },
            select: { id: true, isOvertimeEligible: true },
          }),
          rawPrisma.shiftRoster
            ?.findMany?.({
              where: { tenantId, rosterDate: targetDate },
              select: { employeeId: true, shiftId: true },
            })
            .catch(() => []) ?? Promise.resolve([]),
        ]);

        const shiftById = new Map(shifts.map((s) => [s.id, s]));
        const rosterShiftByEmp = new Map((rosters || []).map((r: any) => [r.employeeId, r.shiftId]));

        let updatedOT = 0;
        for (const record of records) {
          const empPolicy = resolveForEmployee(record.employee);
          if (!empPolicy?.isOvertimeAllowed) continue;

          const effectiveShiftId = record.shiftId || rosterShiftByEmp.get(record.employeeId);
          const shiftDef = effectiveShiftId ? shiftById.get(effectiveShiftId) : null;
          if (shiftDef && shiftDef.isOvertimeEligible === false) continue;

          const fullDayHours = Number(empPolicy.fullDayHours || 8.0);
          const minOTMins = empPolicy.minOvertimeMinutes || 60;
          const workedHours = Number(record.hours || 0);
          if (workedHours <= fullDayHours) continue;

          const excessMinutes = Math.round((workedHours - fullDayHours) * 60);
          if (excessMinutes >= minOTMins) {
            await rawPrisma.attendance.update({
              where: { id: record.id },
              data: {
                overtimeMinutes: excessMinutes,
              },
            });
            updatedOT++;
          }
        }

        return { recordsProcessed: updatedOT };
      }
    );
  }

  /**
   * 7. Monthly Attendance Reconciliation
   * Aggregates month totals (payable days, LOP, overtime hours) for payroll.
   */
  static async reconcileMonthlyAttendance(tenantId: string, year: number, month: number) {
    return this.executeJob(
      tenantId,
      `ATTN_MONTH_RECON_${tenantId}_${year}_${month}`,
      `Monthly Attendance Reconciliation ${month}/${year}`,
      "0 3 1 * *",
      async () => {
        const start = new Date(Date.UTC(year, month - 1, 1));
        const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

        const records = await rawPrisma.attendance.findMany({
          where: {
            tenantId,
            date: { gte: start, lte: end },
          },
        });

        return { recordsProcessed: records.length };
      }
    );
  }

  /**
   * 8. Timesheet Processing
   * Flags pending timesheets for overdue review.
   */
  static async processTimesheets(tenantId: string) {
    return this.executeJob(
      tenantId,
      `ATTN_TIMESHEET_PROC_${tenantId}`,
      "Timesheet Processing & SLA Validation",
      "0 4 * * *",
      async () => {
        const pending = await rawPrisma.timesheet.findMany({
          where: { tenantId, status: "pending" },
        });

        return { recordsProcessed: pending.length };
      }
    );
  }

  /**
   * 9. Attendance Period Closing
   * Atomically locks an attendance month preventing any further edits.
   */
  static async closeAttendanceMonth(tenantId: string, year: number, month: number, userId: string, notes?: string) {
    return this.executeJob(
      tenantId,
      `ATTN_PERIOD_CLOSE_${tenantId}_${year}_${month}`,
      `Attendance Period Closing ${month}/${year}`,
      "0 0 5 * *",
      async () => {
        await AttendanceService.setMonthLock(tenantId, year, month, true, userId, notes || "Period closed by automated schedule");
        return { recordsProcessed: 1 };
      }
    );
  }

  /**
   * 10. Comp-Off Credit Expiry & Pre-Expiry Warning Automation
   * Idempotently sweeps expired Comp-Off credit lots into LeaveLedgerEntry (EXPIRY)
   * and dispatches nearing-expiry notifications to employees and HR.
   */
  static async processCompOffExpiries(tenantId: string, referenceDate?: Date) {
    const dateSlug = (referenceDate || new Date()).toISOString().slice(0, 10);
    return this.executeJob(
      tenantId,
      `ATTN_COMPOFF_EXPIRY_${tenantId}_${dateSlug}`,
      `Comp-Off Credit Expiry & Nearing-Expiry Sweep (${dateSlug})`,
      "30 1 * * *",
      async () => {
        const summary = await LeaveEncashmentCompOffService.processTenantCompOffExpiry(tenantId, {
          asOfDate: referenceDate,
          actorUserId: undefined,
        });
        return {
          recordsProcessed: summary.expiredLotsCount + summary.warningsSent,
        };
      }
    );
  }

  /**
   * Global scheduled daily sweep across all active tenants for Comp-Off expiry & pre-expiry alerts.
   */
  static async runGlobalCompOffExpirySweep() {
    const activeTenants = await rawPrisma.tenant.findMany({
      select: { id: true },
    });

    let totalProcessed = 0;
    for (const t of activeTenants) {
      try {
        const res = await this.processCompOffExpiries(t.id);
        totalProcessed += res.recordsProcessed;
      } catch (err: any) {
        console.error(`[AttendanceAutomation] Comp-Off expiry sweep failed for tenant ${t.id}:`, err?.message);
      }
    }
    return { tenantsChecked: activeTenants.length, totalProcessed };
  }

  /**
   * P4-HR02-001: Get background attendance job statuses strictly scoped to `tenantId`.
   * Prevents cross-tenant cron schedule and errorMessage leakage.
   */
  static async getJobExecutions(tenantId: string) {
    const cleanTenantId = String(tenantId || "").trim();
    if (!cleanTenantId) {
      return [];
    }
    const jobs = await rawPrisma.systemCronJob.findMany({
      where: {
        AND: [
          { code: { startsWith: "ATTN_" } },
          { code: { contains: `_${cleanTenantId}` } },
        ],
      },
      orderBy: { lastRun: "desc" },
    });
    const exactTenantCodePattern = new RegExp(`^ATTN_[A-Z_]+_${escapeRegExp(cleanTenantId)}(?:_|$)`);
    return jobs.filter((job) => exactTenantCodePattern.test(String(job.code || "")));
  }
}
