import { Router, Response } from "express";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import {
  isHrAdminActor,
  isManagerOrAboveActor,
  requireFinanceOrOpsGuard,
  requireHrAdminGuard,
} from "../middleware/domain-rbac.middleware";
import { AuditService } from "../services/audit.service";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { isWorkingDay, type SaturdayPolicy } from "../lib/working-days";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

const db = proxiedPrisma;
export const masterhrmsSuiteBridgesRouter = Router();

masterhrmsSuiteBridgesRouter.use(requireAuth as any, resolveTenantContext as any);

function getTenantId(req: AuthRequest, res: Response): string | null {
  const tid = req.tenantId || req.user?.tenantId;
  if (!tid) {
    res.status(400).json({ error: "Tenant context is required" });
    return null;
  }
  return tid;
}

async function resolveCallerEmployeeId(tenantId: string, req: AuthRequest): Promise<string | null> {
  if (!req.user?.userId) return null;
  const emp = await db.employee.findFirst({
    where: {
      tenantId,
      OR: [
        { userId: req.user.userId },
        ...(req.user.email ? [{ email: req.user.email.toLowerCase() }] : []),
      ],
    },
    select: { id: true },
  });
  return emp?.id || null;
}

// ─── 1. Monthly Attendance Matrix Calendar (MasterHRMS Suite) ─────────────

masterhrmsSuiteBridgesRouter.get("/attendance/matrix", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    // P4-HR02-005: Enforce HR / Manager RBAC on suite attendance matrix (block plain employees; scope managers to direct reports)
    const isHrAdmin = isHrAdminActor(req, ["hrm.attendance.manage", "hrm.attendance.view"]);
    const isMgrRole = isManagerOrAboveActor(req, ["hrm.attendance.manage"]);
    const callerEmpId = isHrAdmin ? null : await resolveCallerEmployeeId(tenantId, req);

    let scopedManagerIds: string[] | null = null;
    if (!isHrAdmin) {
      const directReports = callerEmpId
        ? await db.employee.findMany({
            where: { tenantId, managerId: callerEmpId, status: "active" },
            select: { id: true },
            take: 500,
          })
        : [];
      if (!isMgrRole && directReports.length === 0) {
        return res.status(403).json({
          error: "Forbidden: HR Administrator or Reporting Manager privileges are required to view the team attendance matrix.",
          code: "FORBIDDEN",
        });
      }
      scopedManagerIds = Array.from(
        new Set([...(callerEmpId ? [callerEmpId] : []), ...directReports.map((d) => d.id)])
      );
      if (scopedManagerIds.length === 0) {
        return res.json({
          success: true,
          month: String(req.query.month || ""),
          year: new Date().getUTCFullYear(),
          monthNumber: new Date().getUTCMonth() + 1,
          daysInMonth: 30,
          departments: [],
          rows: [],
        });
      }
    }

    const now = new Date();
    const monthParam = String(req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    const [yrStr, moStr] = monthParam.split("-");
    const year = Math.max(2020, Math.min(2099, parseInt(yrStr || "", 10) || now.getFullYear()));
    const monthIdx = Math.max(0, Math.min(11, (parseInt(moStr || "", 10) || now.getMonth() + 1) - 1));
    const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
    const startDate = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthIdx, daysInMonth, 23, 59, 59));

    const deptId = req.query.departmentId && req.query.departmentId !== "all" ? String(req.query.departmentId) : undefined;
    const empWhere: any = {
      tenantId,
      status: "active",
      ...(deptId ? { departmentId: deptId } : {}),
      ...(scopedManagerIds ? { id: { in: scopedManagerIds } } : {}),
    };

    const [employees, attendances, leaves, holidays, departments, defaultPolicy] = await Promise.all([
      db.employee.findMany({
        where: empWhere,
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          departmentId: true,
          department: { select: { id: true, name: true } },
        },
        orderBy: { firstName: "asc" },
        take: 250,
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (attendance) totals
      db.attendance.findMany({
        where: {
          tenantId,
          date: { gte: startDate, lte: endDate },
          ...(scopedManagerIds ? { employeeId: { in: scopedManagerIds } } : {}),
        },
        select: {
          id: true,
          employeeId: true,
          date: true,
          status: true,
          checkIn: true,
          checkOut: true,
          hours: true,
          lateMinutes: true,
          overtimeMinutes: true,
        },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (leaveRequest) totals
      db.leaveRequest.findMany({
        where: {
          tenantId,
          status: "approved",
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { employeeId: true, startDate: true, endDate: true },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (holiday) totals
      db.holiday.findMany({
        where: { tenantId, date: { gte: startDate, lte: endDate } },
        select: { date: true, name: true },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (department) totals
      db.department.findMany({
        where: { tenantId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      db.attendancePolicy.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }).catch(() => null),
    ]);

    // FIX-089: Use unified tenant workingDays & saturdayPolicy instead of hardcoded Sat/Sun
    const workingDaysConfig = defaultPolicy?.workingDays || "Mon,Tue,Wed,Thu,Fri";
    const saturdayPolicy = ((defaultPolicy as any)?.saturdayPolicy || "all_working") as SaturdayPolicy;

    const holidayDays = new Set<number>();
    for (const h of holidays) {
      holidayDays.add(new Date(h.date).getUTCDate());
    }

    const attByEmpDay = new Map<string, any>();
    for (const a of attendances) {
      const d = new Date(a.date).getUTCDate();
      attByEmpDay.set(`${a.employeeId}:${d}`, a);
    }

    const leaveEmpDays = new Set<string>();
    for (const lv of leaves) {
      const s = new Date(lv.startDate);
      const e = new Date(lv.endDate);
      for (let d = 1; d <= daysInMonth; d++) {
        const cur = new Date(Date.UTC(year, monthIdx, d));
        if (cur >= new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate())) &&
          cur <= new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()))) {
          leaveEmpDays.add(`${lv.employeeId}:${d}`);
        }
      }
    }

    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const rows = employees.map((emp) => {
      const cells: Record<number, { code: string; status: string; checkIn?: string | null; checkOut?: string | null; hours?: number }> = {};
      let present = 0;
      let late = 0;
      let absent = 0;
      let onLeave = 0;
      let halfDay = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const cellDate = new Date(Date.UTC(year, monthIdx, d));
        const dow = cellDate.getUTCDay();
        const att = attByEmpDay.get(`${emp.id}:${d}`);
        if (att) {
          const st = String(att.status || "present").toLowerCase();
          const hrs = Math.round(Number(att.hours || 0) * 10) / 10;
          if (st === "late" || Number(att.lateMinutes || 0) > 0) {
            cells[d] = { code: "L", status: "late", checkIn: att.checkIn, checkOut: att.checkOut, hours: hrs };
            present++;
            late++;
          } else if (st === "half_day") {
            cells[d] = { code: "H", status: "half_day", checkIn: att.checkIn, checkOut: att.checkOut, hours: hrs };
            halfDay++;
          } else if (st === "absent") {
            cells[d] = { code: "A", status: "absent" };
            absent++;
          } else if (st === "on_leave" || st === "leave") {
            cells[d] = { code: "LV", status: "leave" };
            onLeave++;
          } else {
            cells[d] = { code: "P", status: st, checkIn: att.checkIn, checkOut: att.checkOut, hours: hrs };
            present++;
          }
        } else if (leaveEmpDays.has(`${emp.id}:${d}`)) {
          cells[d] = { code: "LV", status: "leave" };
          onLeave++;
        } else if (holidayDays.has(d)) {
          cells[d] = { code: "HO", status: "holiday" };
        } else if (!isWorkingDay(cellDate, workingDaysConfig, saturdayPolicy)) {
          cells[d] = { code: "WO", status: "weekend" };
        } else if (cellDate <= todayUtc) {
          cells[d] = { code: "A", status: "absent" };
          absent++;
        } else {
          cells[d] = { code: "-", status: "upcoming" };
        }
      }

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode || emp.id.slice(0, 6).toUpperCase(),
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        department: emp.department?.name || "Unassigned",
        summary: { present, late, halfDay, onLeave, absent },
        cells,
      };
    });

    return res.json({
      success: true,
      month: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
      year,
      monthNumber: monthIdx + 1,
      daysInMonth,
      departments,
      rows,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load attendance matrix" });
  }
});

masterhrmsSuiteBridgesRouter.post(
  "/attendance/matrix/cell",
  requireHrAdminGuard({
    allowedRoles: ["manager"],
    allowedPermissions: ["hrm.attendance.manage"],
    deniedMessage: "Forbidden: HR Administrator or Manager privileges are required to modify the attendance matrix.",
  }),
  async (req: AuthRequest, res: Response) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    try {
      const { employeeId, date, status, allowLeaveOverride } = req.body || {};
      if (!employeeId || !date || !status) {
        return res.status(400).json({ error: "employeeId, date (YYYY-MM-DD), and status are required" });
      }

      // P4-HR04-001: Verify target employee belongs to caller's tenant (and manager's scope if non-HR)
      const targetEmp = await db.employee.findFirst({
        where: { id: String(employeeId), tenantId },
        select: { id: true, managerId: true },
      });
      if (!targetEmp) {
        return res.status(404).json({ error: "Employee not found in this workspace.", code: "EMPLOYEE_NOT_FOUND" });
      }
      if (!isHrAdminActor(req, ["hrm.attendance.manage"])) {
        const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
        if (!callerEmpId || targetEmp.managerId !== callerEmpId) {
          return res.status(403).json({
            error: "Forbidden: You can only edit attendance for your direct reports.",
            code: "EMPLOYEE_SCOPE_FORBIDDEN",
          });
        }
      }

      const targetDate = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);
      if (Number.isNaN(targetDate.getTime())) {
        return res.status(400).json({ error: "Invalid date format (expected YYYY-MM-DD)." });
      }
      // FIX-009: Enforce attendance month lock on manual matrix edits
      await AttendanceService.assertMonthUnlocked(tenantId, targetDate);

      // P4-HR02-010: Never pass invalid `"wfh"` string to Prisma AttendanceStatus enum!
      const rawStatus = String(status).trim().toLowerCase();
      const isWfh = rawStatus === "wfh";
      const validPrismaStatuses = ["present", "absent", "late", "half_day", "on_leave"];
      if (!isWfh && !validPrismaStatuses.includes(rawStatus)) {
        return res.status(400).json({
          error: `Invalid attendance status '${status}'. Allowed: present, absent, late, half_day, on_leave, wfh.`,
          code: "INVALID_STATUS",
        });
      }
      const normStatus = isWfh ? "present" : rawStatus;

      const existing = await db.attendance.findFirst({
        where: { tenantId, employeeId: targetEmp.id, date: targetDate },
      });

      // P4-HR02-010: Block overwriting approved full-day on_leave without explicit override
      if (!allowLeaveOverride && normStatus !== "on_leave") {
        const approvedFullLeave = await db.leaveRequest.findFirst({
          where: {
            tenantId,
            employeeId: targetEmp.id,
            status: "approved",
            halfDay: false,
            startDate: { lte: targetDate },
            endDate: { gte: targetDate },
          },
          select: { id: true },
        });
        if (existing?.status === "on_leave" || approvedFullLeave) {
          return res.status(409).json({
            error: "Cannot overwrite an approved leave day without reversing the leave or passing allowLeaveOverride.",
            code: "APPROVED_LEAVE_CONFLICT",
          });
        }
      }

      const wfhNote = isWfh ? "[WFH] Work From Home (Matrix)" : undefined;
      const record = existing
        ? await db.attendance.update({
          where: { id: existing.id },
          data: {
            status: normStatus as any,
            ...(wfhNote ? { notes: [existing.notes, wfhNote].filter(Boolean).join(" | ") } : {}),
          },
        })
        : await db.attendance.create({
          data: {
            tenantId,
            employeeId: targetEmp.id,
            date: targetDate,
            status: normStatus as any,
            checkIn: null,
            notes: wfhNote || "Updated via Attendance Matrix",
            source: "MANUAL",
          },
        });

      return res.json({ success: true, record, ...(isWfh ? { workMode: "wfh" } : {}) });
    } catch (err: any) {
      if (err instanceof MonthLockedError || err?.name === "MonthLockedError" || err?.statusCode === 423) {
        return res.status(423).json({ error: err.message, code: "ATTENDANCE_MONTH_LOCKED" });
      }
      return res.status(400).json({ error: err?.message || "Failed to update attendance cell" });
    }
  });

// ─── 2. MasterHRMS Break Tracker (Start / Stop / List Breaks) ──────────────────────

masterhrmsSuiteBridgesRouter.get("/attendance/breaks", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    // P4-HR02-005: Strict self-or-HR/manager RBAC on GET /attendance/breaks
    const isHrAdmin = isHrAdminActor(req, ["hrm.attendance.manage", "hrm.attendance.view"]);
    const isMgrRole = isManagerOrAboveActor(req, ["hrm.attendance.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const requestedEmpId = req.query.employeeId ? String(req.query.employeeId).trim() : undefined;

    let employeeFilter: any = undefined;
    if (isHrAdmin) {
      if (requestedEmpId) {
        employeeFilter = requestedEmpId;
      } else if (String(req.query.mine || "") === "1" && callerEmpId) {
        employeeFilter = callerEmpId;
      }
    } else if (isMgrRole) {
      const directReports = callerEmpId
        ? await db.employee.findMany({
            where: { tenantId, managerId: callerEmpId },
            select: { id: true },
            take: 500,
          })
        : [];
      const allowedIds = Array.from(
        new Set([...(callerEmpId ? [callerEmpId] : []), ...directReports.map((d) => d.id)])
      );
      if (requestedEmpId) {
        if (!allowedIds.includes(requestedEmpId)) {
          return res.status(403).json({
            error: "Forbidden: Requested employee is outside your team scope.",
            code: "FORBIDDEN",
          });
        }
        employeeFilter = requestedEmpId;
      } else if (String(req.query.mine || "") === "1") {
        employeeFilter = callerEmpId || "__none__";
      } else {
        employeeFilter = allowedIds.length > 0 ? { in: allowedIds } : "__none__";
      }
    } else {
      // Standard employee: strictly own breaks; reject cross-employee IDOR with 403
      if (!callerEmpId) {
        return res.json({
          success: true,
          breaks: [],
          activeBreak: null,
          onBreak: false,
          totalMinutesToday: 0,
          breakStartedAt: null,
          totalBreakSeconds: 0,
        });
      }
      if (requestedEmpId && requestedEmpId !== callerEmpId) {
        return res.status(403).json({
          error: "Forbidden: You can only view your own attendance breaks.",
          code: "FORBIDDEN",
        });
      }
      employeeFilter = callerEmpId;
    }

    const rows = await db.attendanceBreak.findMany({
      where: {
        tenantId,
        ...(employeeFilter !== undefined ? { employeeId: employeeFilter } : {}),
      },
      orderBy: { startTime: "desc" },
      take: 100,
    });
    const activeBreak = rows.find((b) => !b.endTime) || null;
    const todayKey = new Date().toISOString().slice(0, 10);
    const totalMinutesToday = rows
      .filter((b) => new Date(b.startTime).toISOString().slice(0, 10) === todayKey)
      .reduce((sum, b) => sum + Number(b.durationMinutes || 0), 0);
    return res.json({
      success: true,
      breaks: rows,
      activeBreak,
      onBreak: Boolean(activeBreak),
      totalMinutesToday,
      breakStartedAt: activeBreak?.startTime ?? null,
      totalBreakSeconds: totalMinutesToday * 60,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch breaks" });
  }
});

masterhrmsSuiteBridgesRouter.post("/attendance/breaks/start", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const canManageOthers = isHrAdminActor(req, ["hrm.attendance.manage"]) || isManagerOrAboveActor(req);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canManageOthers && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    if (!employeeId) return res.status(400).json({ error: "Employee profile required to start a break" });

    const openExisting = await db.attendanceBreak.findFirst({
      where: { tenantId, employeeId, endTime: null },
    });
    if (openExisting) {
      return res.status(409).json({ error: "An active break is already running", activeBreak: openExisting });
    }

    const brk = await db.attendanceBreak.create({
      data: {
        tenantId,
        employeeId,
        attendanceId: req.body?.attendanceId || null,
        breakType: String(req.body?.breakType || "lunch"),
        isPaid: Boolean(req.body?.isPaid),
        notes: req.body?.notes ? String(req.body.notes) : null,
      },
    });

    return res.status(201).json({ success: true, break: brk });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to start break" });
  }
});

masterhrmsSuiteBridgesRouter.post("/attendance/breaks/stop", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const canManageOthers = isHrAdminActor(req, ["hrm.attendance.manage"]) || isManagerOrAboveActor(req);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canManageOthers && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    if (!canManageOthers && !employeeId) {
      return res.status(403).json({ error: "Employee profile required to stop your break." });
    }
    const breakId = req.body?.breakId ? String(req.body.breakId) : undefined;

    const openBreak = breakId
      ? await db.attendanceBreak.findFirst({
        where: { id: breakId, tenantId, ...(canManageOthers ? {} : { employeeId }) },
      })
      : await db.attendanceBreak.findFirst({
        where: { tenantId, employeeId, endTime: null },
        orderBy: { startTime: "desc" },
      });

    if (!openBreak) return res.status(404).json({ error: "No active break found" });

    const endTime = new Date();
    const durationMinutes = Math.max(1, Math.round((endTime.getTime() - new Date(openBreak.startTime).getTime()) / 60000));
    const updated = await db.attendanceBreak.update({
      where: { id: openBreak.id },
      data: { endTime, durationMinutes },
    });

    return res.json({ success: true, break: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to stop break" });
  }
});

// ─── 3. MasterHRMS Order-to-Accounting Posting History & Sync Queue ──────────

const requireAccountingPostingAccess = requireFinanceOrOpsGuard({
  allowedPermissions: ["finance.accounting.manage", "finance.ledger.view"],
  deniedMessage: "Forbidden: Finance or Administrator privileges are required for accounting postings.",
});

masterhrmsSuiteBridgesRouter.get("/accounting/postings", requireAccountingPostingAccess, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const logs = await db.accountingPostingLog.findMany({
      where: { tenantId },
      orderBy: { lastAttemptAt: "desc" },
      take: 150,
    });
    const stats = {
      total: logs.length,
      synced: logs.filter((l) => l.status === "synced").length,
      pending: logs.filter((l) => l.status === "pending").length,
      failed: logs.filter((l) => l.status === "failed").length,
      totalSyncedAmount: logs.filter((l) => l.status === "synced").reduce((s, l) => s + Number(l.amount || 0), 0),
    };
    return res.json({ success: true, stats, postings: logs });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch accounting posting history" });
  }
});

masterhrmsSuiteBridgesRouter.post("/accounting/postings/sync-all", requireAccountingPostingAccess, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const [sales, purchases, collections] = await Promise.all([
      db.sale.findMany({
        where: { tenantId, paymentStatus: { in: ["paid", "partial"] } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.purchase.findMany({
        where: { tenantId, paymentStatus: { in: ["paid", "partial"] } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.fieldPaymentCollection.findMany({
        where: { tenantId, status: "verified" },
        orderBy: { collectedAt: "desc" },
        take: 50,
      }),
    ]);

    let syncedCount = 0;
    const upsertLog = async (sourceType: string, sourceId: string, ref: string, amount: number) => {
      await db.accountingPostingLog.upsert({
        where: { tenantId_sourceType_sourceId: { tenantId, sourceType, sourceId } },
        update: {
          status: "synced",
          amount,
          errorMessage: null,
          lastAttemptAt: new Date(),
        },
        create: {
          tenantId,
          sourceType,
          sourceId,
          sourceReference: ref,
          amount,
          status: "synced",
          lastAttemptAt: new Date(),
        },
      });
      syncedCount++;
    };

    for (const s of sales) {
      await upsertLog("sales_order", s.id, (s as any).reference || `SO-${s.id.slice(0, 6)}`, Number(s.total || 0));
    }
    for (const p of purchases) {
      await upsertLog("purchase_order", p.id, (p as any).reference || `PO-${p.id.slice(0, 6)}`, Number(p.total || 0));
    }
    for (const c of collections) {
      await upsertLog("field_collection", c.id, c.referenceNo || `COL-${c.id.slice(0, 6)}`, Number(c.amount || 0));
    }

    return res.json({ success: true, syncedCount, message: `Synced ${syncedCount} financial postings to ledger history.` });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to sync postings" });
  }
});

masterhrmsSuiteBridgesRouter.post("/accounting/postings/:id/retry", requireAccountingPostingAccess, async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const existing = await db.accountingPostingLog.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "Posting log not found" });

    const updated = await db.accountingPostingLog.update({
      where: { id: existing.id },
      data: {
        status: "synced",
        errorMessage: null,
        retryCount: existing.retryCount + 1,
        lastAttemptAt: new Date(),
      },
    });
    return res.json({ success: true, posting: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to retry posting" });
  }
});

// ─── 4. MasterHRMS Resource Capacity Planning ────────────────────────────────────

masterhrmsSuiteBridgesRouter.get("/projects/capacity", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  const isAuthorized =
    roles.some((r) =>
      [
        "superadmin",
        "admin",
        "workspaceadmin",
        "tenantadmin",
        "organizationadmin",
        "owner",
        "hr",
        "hradmin",
        "hrmanager",
        "manager",
        "projectmanager",
        "operationsmanager",
        "teamlead",
      ].includes(r)
    ) ||
    wsRole.includes("admin") ||
    wsRole.includes("manager") ||
    wsRole.includes("hr") ||
    wsRole.includes("lead");
  if (!isAuthorized) {
    return res.status(403).json({ error: "Forbidden: Manager, HR, or Admin role required to view resource capacity." });
  }

  try {
    const [employees, projects, tasks, timesheets] = await Promise.all([
      db.employee.findMany({
        where: { tenantId, status: "active" },
        select: { id: true, firstName: true, lastName: true, position: true, userId: true, department: { select: { name: true } } },
        take: 150,
      }),
      db.project.findMany({
        where: { tenantId },
        select: { id: true, name: true, status: true, budget: true },
        take: 100,
      }),
      db.projectTask.findMany({
        where: { project: { tenantId } },
        select: { id: true, assignedTo: true, assignees: true, billable: true, status: true, estimatedHours: true, projectId: true },
        take: 500,
      }),
      db.timesheet.findMany({
        where: { tenantId },
        select: { id: true, employeeId: true, taskId: true, hours: true, status: true },
        take: 500,
      }),
    ]);

    const taskBillableMap = new Map(tasks.map((t) => [t.id, t.billable !== false]));
    const weeklyCapacityHours = 40;
    const resources = employees.map((emp) => {
      const fullNameLower = `${emp.firstName} ${emp.lastName}`.trim().toLowerCase();
      const empTasks = tasks.filter((t) => {
        if (t.assignedTo && (t.assignedTo === emp.id || (emp.userId && t.assignedTo === emp.userId) || t.assignedTo.toLowerCase() === fullNameLower)) {
          return true;
        }
        if (Array.isArray(t.assignees)) {
          return (t.assignees as any[]).some(
            (a) =>
              a === emp.id ||
              (emp.userId && a === emp.userId) ||
              a?.employeeId === emp.id ||
              a?.id === emp.id ||
              (emp.userId && a?.userId === emp.userId)
          );
        }
        return false;
      });
      const openTasks = empTasks.filter((t) => !["done", "completed", "cancelled"].includes(String(t.status || "").toLowerCase()));
      const allocatedHours = openTasks.reduce((s, t) => s + Number(t.estimatedHours || 4), 0);
      const empSheets = timesheets.filter((ts) => ts.employeeId === emp.id);
      const loggedHours = empSheets.reduce((s, ts) => s + Number(ts.hours || 0), 0);
      const billableHours = empSheets
        .filter((ts) => (ts.taskId ? taskBillableMap.get(ts.taskId) !== false : true))
        .reduce((s, ts) => s + Number(ts.hours || 0), 0);
      const utilizationPct = Math.min(150, Math.round((Math.max(allocatedHours, loggedHours) / weeklyCapacityHours) * 100));
      const band = utilizationPct > 95 ? "overallocated" : utilizationPct >= 70 ? "optimal" : "available";

      return {
        employeeId: emp.id,
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        role: emp.position || "Contributor",
        department: emp.department?.name || "Delivery",
        weeklyCapacityHours,
        openTaskCount: openTasks.length,
        allocatedHours: Math.round(allocatedHours * 10) / 10,
        loggedHours: Math.round(loggedHours * 10) / 10,
        billableHours: Math.round(billableHours * 10) / 10,
        utilizationPct,
        band,
      };
    });

    return res.json({
      success: true,
      summary: {
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => !["completed", "cancelled", "archived"].includes(String(p.status || "").toLowerCase())).length,
        totalResources: resources.length,
        overallocated: resources.filter((r) => r.band === "overallocated").length,
        optimal: resources.filter((r) => r.band === "optimal").length,
        available: resources.filter((r) => r.band === "available").length,
      },
      resources,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to calculate resource capacity" });
  }
});

// ─── 5. Disciplinary Appeals Workflow (MasterHRMS Suite) ──────────────────

masterhrmsSuiteBridgesRouter.get("/disciplinary/appeals", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const isHr = isHrAdminActor(req, ["hrm.disciplinary.manage"]);
    let scopedEmployeeId: string | null = null;
    if (!isHr) {
      scopedEmployeeId = await resolveCallerEmployeeId(tenantId, req);
      if (!scopedEmployeeId) {
        return res.json({ success: true, appeals: [], warnings: [] });
      }
    }

    const scopeWhere = scopedEmployeeId ? { tenantId, employeeId: scopedEmployeeId } : { tenantId };
    const empWhere = scopedEmployeeId ? { tenantId, id: scopedEmployeeId } : { tenantId };

    const [appeals, warnings, employees] = await Promise.all([
      db.disciplinaryAppeal.findMany({ where: scopeWhere, orderBy: { createdAt: "desc" }, take: 150 }),
      db.disciplinaryWarning.findMany({ where: scopeWhere, orderBy: { createdAt: "desc" }, take: 150 }),
      db.employee.findMany({
        where: empWhere,
        select: { id: true, firstName: true, lastName: true, employeeCode: true },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
    ]);

    const empMap = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
    const warnMap = new Map(warnings.map((w: any) => [w.id, w]));

    const enriched = appeals.map((a) => ({
      ...a,
      employeeName: empMap.get(a.employeeId) || "Employee",
      warningSubject: (warnMap.get(a.warningId) as any)?.subject || (warnMap.get(a.warningId) as any)?.title || "Disciplinary Warning",
    }));

    return res.json({ success: true, appeals: enriched, warnings });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch disciplinary appeals" });
  }
});

masterhrmsSuiteBridgesRouter.post("/disciplinary/appeals", async (req: AuthRequest, res: Response) => {
  const tenantId = getTenantId(req, res);
  if (!tenantId) return;

  try {
    const { warningId, reason, supportingEvidenceUrl } = req.body || {};
    const canActOnBehalf = isHrAdminActor(req, ["hrm.disciplinary.manage"]);
    const callerEmpId = await resolveCallerEmployeeId(tenantId, req);
    const employeeId = canActOnBehalf && req.body?.employeeId
      ? String(req.body.employeeId)
      : String(callerEmpId || "");
    if (!warningId || !employeeId || !reason?.trim()) {
      return res.status(400).json({ error: "warningId, employeeId, and appeal reason are required" });
    }

    // M-P0-05: Verify warningId exists, belongs to tenantId, and belongs to the target/caller employee
    const warning = await db.disciplinaryWarning.findFirst({
      where: { id: String(warningId), tenantId },
      select: { id: true, employeeId: true, status: true },
    });
    if (!warning) {
      return res.status(404).json({
        error: "Disciplinary warning not found in this workspace.",
        code: "WARNING_NOT_FOUND",
      });
    }
    if (!canActOnBehalf && warning.employeeId !== employeeId) {
      return res.status(403).json({
        error: "Forbidden: You can only file an appeal for your own disciplinary warnings.",
        code: "FORBIDDEN",
      });
    }
    if (canActOnBehalf && warning.employeeId !== employeeId) {
      return res.status(400).json({
        error: "The specified warning does not belong to the specified employee.",
        code: "EMPLOYEE_MISMATCH",
      });
    }

    const appeal = await db.disciplinaryAppeal.create({
      data: {
        tenantId,
        warningId: warning.id,
        employeeId: warning.employeeId,
        reason: String(reason).trim(),
        supportingEvidenceUrl: supportingEvidenceUrl ? String(supportingEvidenceUrl) : null,
        status: "submitted",
      },
    });
    return res.status(201).json({ success: true, appeal });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to submit appeal" });
  }
});

masterhrmsSuiteBridgesRouter.patch(
  "/disciplinary/appeals/:id/review",
  requireHrAdminGuard({
    allowedPermissions: ["hrm.disciplinary.manage"],
    deniedMessage: "Forbidden: HR Administrator privileges are required to review disciplinary appeals.",
  }),
  async (req: AuthRequest, res: Response) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    try {
      const existing = await db.disciplinaryAppeal.findFirst({ where: { id: req.params.id, tenantId } });
      if (!existing) return res.status(404).json({ error: "Appeal not found" });

      const allowed = ["under_review", "upheld", "modified", "overturned"];
      const nextStatus = allowed.includes(String(req.body?.status)) ? String(req.body.status) : "under_review";

      const updated = await db.disciplinaryAppeal.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          reviewerId: req.user?.userId || null,
          decisionNotes: req.body?.decisionNotes ? String(req.body.decisionNotes) : null,
          reviewedAt: new Date(),
        },
      });
      return res.json({ success: true, appeal: updated });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || "Failed to review appeal" });
    }
  });

// M-P1-28: Audited HR/Admin DELETE for disciplinary appeals
masterhrmsSuiteBridgesRouter.delete(
  "/disciplinary/appeals/:id",
  requireHrAdminGuard({
    allowedPermissions: ["hrm.disciplinary.manage"],
    deniedMessage: "Forbidden: HR Administrator privileges are required to delete disciplinary appeals.",
  }),
  async (req: AuthRequest, res: Response) => {
    const tenantId = getTenantId(req, res);
    if (!tenantId) return;

    try {
      const existing = await db.disciplinaryAppeal.findFirst({
        where: { id: req.params.id, tenantId },
      });
      if (!existing) {
        return res.status(404).json({ error: "Disciplinary appeal not found." });
      }

      await db.disciplinaryAppeal.delete({ where: { id: existing.id } });

      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "system",
        actorEmail: req.user?.email,
        action: "disciplinary.appeal.deleted",
        entityType: "DisciplinaryAppeal",
        entityId: existing.id,
        oldState: {
          warningId: existing.warningId,
          employeeId: existing.employeeId,
          status: existing.status,
          reason: existing.reason,
        },
      }).catch(() => {});

      return res.json({ success: true, deletedId: existing.id, message: "Disciplinary appeal deleted." });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to delete disciplinary appeal." });
    }
  }
);
