import { Router, Response } from "express";
import { AttendanceStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin, isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { AuditService } from "../services/audit.service";
import { AttendanceService, MonthLockedError } from "../services/attendance.service";
import { NotificationService } from "../services/notification.service";
import {
  createShiftSchema,
  updateShiftSchema,
  calculateShiftDurationMinutes,
} from "../schemas/shift.schema";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { isWorkingDay, parseSaturdayPolicy } from "../lib/working-days";
import { planAttendanceReconciliation } from "../lib/attendance-reconcile.helper";

async function findOrCreateOffShift(tenantId: string, dbClient: any = prisma) {
  let offShift = await dbClient.shiftDefinition.findFirst({
    where: { tenantId, code: "OFF" },
  });
  if (!offShift) {
    offShift = await dbClient.shiftDefinition.create({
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
  return offShift;
}

export const shiftsRouter = Router();
shiftsRouter.use(requireAuth, resolveTenantContext);

const SHIFT_ADMIN_PERMS = [
  "hrm.shifts.manage",
  "hrm.shifts.manage_all",
  "hrm.attendance.manage",
  "hrm.attendances.manage_all",
  "shifts.manage",
];
const SHIFT_MANAGER_ROLES = ["manager", "operations_manager", "shift_manager"];
const requireShiftAdmin = requireHrOrAdmin({
  allowedPermissions: SHIFT_ADMIN_PERMS,
  allowedRoles: SHIFT_MANAGER_ROLES,
  deniedMessage: "Access denied: HR Administrator or Manager privileges are required for shift management.",
});
const requireStrictShiftHrAdmin = requireHrOrAdmin({
  allowedPermissions: SHIFT_ADMIN_PERMS,
  deniedMessage: "Access denied: HR Administrator privileges are required to modify tenant-wide shift definitions or rotations.",
});
function isStrictShiftHrAdmin(req: AuthRequest): boolean {
  return isHrOrAdminUser(req, SHIFT_ADMIN_PERMS);
}

// Safe Employee projection allowlist for shift roster/swap endpoints (M-P0-01):
// Explicitly strips salary, bankAccount, bankIfsc, pan, aadhaar, uan, esiNumber, phone, DOB, etc.
const SAFE_SHIFT_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  position: true,
  status: true,
  departmentId: true,
  branchId: true,
  designationId: true,
  department: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

async function resolveShiftEmployeeId(tenantId: string, req: AuthRequest): Promise<string | null> {
  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return null;
  const emp = await prisma.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true },
  });
  return emp?.id || null;
}

// Default standard seed shifts for new workspaces
const DEFAULT_SEED_SHIFTS = [
  { name: "General Shift", code: "GEN", startTime: "09:30", endTime: "18:30", breakMinutes: 60, allowance: 0, color: "blue", isOvertimeEligible: true },
  { name: "Morning Shift", code: "MORN", startTime: "07:00", endTime: "15:30", breakMinutes: 30, allowance: 250, color: "amber", isOvertimeEligible: true },
  { name: "Evening Shift", code: "EVE", startTime: "15:00", endTime: "23:30", breakMinutes: 30, allowance: 350, color: "purple", isOvertimeEligible: true },
  { name: "Night Differential", code: "NIGHT", startTime: "23:00", endTime: "07:30", breakMinutes: 30, allowance: 600, color: "indigo", isOvertimeEligible: true },
  { name: "Weekly Off", code: "OFF", startTime: "00:00", endTime: "00:00", breakMinutes: 0, allowance: 0, color: "slate", isOvertimeEligible: false },
];
// GET /api/shifts (List shift definitions)
shiftsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const shifts = await prisma.shiftDefinition.findMany({
      where: { tenantId },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(shifts);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list shifts." });
  }
});

// POST /api/shifts (Create shift definition — HR/Admin only)
shiftsRouter.post("/", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const parsed = createShiftSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        details: parsed.error.format(),
        message: parsed.error.issues[0]?.message || "Validation failed for shift creation.",
      });
    }

    const { name, code, startTime, endTime, breakMinutes, allowance, isOvertimeEligible, color } = parsed.data;
    const normalizedCode = String(code).toUpperCase().trim();
    const normalizedName = name.trim();

    // P4-HR04-002: Prevent duplicate shift name or code within tenant
    const duplicate = await prisma.shiftDefinition.findFirst({
      where: {
        tenantId,
        OR: [
          { code: normalizedCode },
          { name: { equals: normalizedName, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, code: true },
    });
    if (duplicate) {
      return res.status(409).json({
        error: `A shift definition with name '${duplicate.name}' or code '${duplicate.code}' already exists.`,
        code: "DUPLICATE_SHIFT",
      });
    }

    const shift = await prisma.shiftDefinition.create({
      data: {
        tenantId,
        name: normalizedName,
        code: normalizedCode,
        startTime: startTime || "09:30",
        endTime: endTime || "18:30",
        breakMinutes: breakMinutes !== undefined ? Number(breakMinutes) : 60,
        allowance: allowance !== undefined ? Number(allowance) : 0,
        isOvertimeEligible: isOvertimeEligible !== undefined ? Boolean(isOvertimeEligible) : true,
        color: color || "blue",
      },
    });

    return res.status(201).json(shift);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create shift definition." });
  }
});

// PUT /api/shifts/:id (Update shift definition)
shiftsRouter.put("/:id", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.shiftDefinition.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Shift definition not found." });
    }

    const parsed = updateShiftSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        details: parsed.error.format(),
        message: parsed.error.issues[0]?.message || "Validation failed for shift update.",
      });
    }

    const { name, code, startTime, endTime, breakMinutes, allowance, isOvertimeEligible, color } = parsed.data;

    // P4-HR04-002: Validate merged breakMinutes < shiftDuration on partial updates
    const effStart = startTime ?? existing.startTime;
    const effEnd = endTime ?? existing.endTime;
    const effBreak = breakMinutes !== undefined ? Number(breakMinutes) : Number(existing.breakMinutes);
    const effDuration = calculateShiftDurationMinutes(effStart, effEnd);
    if (effDuration > 0 && effBreak >= effDuration) {
      return res.status(400).json({
        error: "VALIDATION_FAILED",
        message: "breakMinutes must be strictly less than total shift duration",
      });
    }

    if (name || code) {
      const orConds: any[] = [];
      if (code) orConds.push({ code: String(code).toUpperCase().trim() });
      if (name) orConds.push({ name: { equals: name.trim(), mode: "insensitive" } });
      const duplicate = await prisma.shiftDefinition.findFirst({
        where: {
          tenantId: existing.tenantId,
          id: { not: id },
          OR: orConds,
        },
        select: { id: true, name: true, code: true },
      });
      if (duplicate) {
        return res.status(409).json({
          error: `Another shift with name '${duplicate.name}' or code '${duplicate.code}' already exists.`,
          code: "DUPLICATE_SHIFT",
        });
      }
    }

    const updated = await prisma.shiftDefinition.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(code && { code: String(code).toUpperCase().trim() }),
        ...(startTime && { startTime }),
        ...(endTime && { endTime }),
        ...(breakMinutes !== undefined && { breakMinutes: Number(breakMinutes) }),
        ...(allowance !== undefined && { allowance: Number(allowance) }),
        ...(isOvertimeEligible !== undefined && { isOvertimeEligible: Boolean(isOvertimeEligible) }),
        ...(color && { color }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update shift definition." });
  }
});

// DELETE /api/shifts/:id (Delete shift definition)
shiftsRouter.delete("/:id", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const existing = await prisma.shiftDefinition.findUnique({ where: { id } });
    if (!existing || (tenantId && existing.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Shift definition not found." });
    }

    // Check if shift is currently assigned to rosters
    const rosterCount = await prisma.shiftRoster.count({ where: { shiftId: id } });
    if (rosterCount > 0) {
      return res.status(400).json({
        error: `Cannot delete shift: It is currently assigned to ${rosterCount} roster schedules. Reassign them first.`,
      });
    }

    await prisma.shiftDefinition.delete({ where: { id } });
    return res.json({ success: true, message: "Shift definition deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete shift definition." });
  }
});

// GET /api/shifts/roster (Get weekly or monthly roster matrix)
shiftsRouter.get("/roster", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { startDate, endDate, departmentId } = req.query;

    const start = startDate ? new Date(String(startDate)) : new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const end = endDate ? new Date(String(endDate)) : new Date(Date.now() + 14 * 24 * 3600 * 1000);

    const empWhere: any = { tenantId, status: "active" };
    if (isStrictShiftHrAdmin(req)) {
      if (departmentId && departmentId !== "all") {
        empWhere.departmentId = String(departmentId);
      }
    } else if (isHrOrAdminUser(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
      const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
      if (!callerEmpId) return res.json([]);
      empWhere.OR = [{ id: callerEmpId }, { managerId: callerEmpId }];
    } else {
      const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
      if (!callerEmpId) return res.json([]);
      empWhere.id = callerEmpId;
    }

    const employees = await prisma.employee.findMany({
      where: empWhere,
      select: {
        ...SAFE_SHIFT_EMPLOYEE_SELECT,
        shiftRosters: {
          where: {
            rosterDate: {
              gte: start,
              lte: end,
            },
          },
          include: {
            shift: true,
          },
        },
        attendance: {
          where: {
            date: {
              gte: start,
              lte: end,
            },
          },
          select: {
            id: true,
            date: true,
            status: true,
            checkIn: true,
            checkOut: true,
            hours: true,
          },
        },
      },
      orderBy: { firstName: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(employees);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch roster schedule." });
  }
});

// POST /api/shifts/roster/assign (Assign shift for single day)
shiftsRouter.post("/roster/assign", requireAuth, requireShiftAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { employeeId, shiftId, rosterDate, notes } = req.body;

    if (!employeeId || !shiftId || !rosterDate) {
      return res.status(400).json({ error: "Employee, shift, and roster date are required." });
    }

    // P4-HR04-001 & P5-MGR05-001: Verify employee belongs to tenant and direct-report scope for managers
    const targetEmp = await prisma.employee.findFirst({
      where: { id: String(employeeId), tenantId },
      select: { id: true, status: true, managerId: true },
    });
    if (!targetEmp) {
      return res.status(404).json({ error: "Employee not found in this workspace.", code: "EMPLOYEE_NOT_FOUND" });
    }
    if (!isStrictShiftHrAdmin(req)) {
      const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
      if (!callerEmpId || targetEmp.managerId !== callerEmpId) {
        return res.status(403).json({
          error: "Forbidden: Managers can only assign shifts to their direct reports.",
          code: "SHIFT_MANAGER_SCOPE_FORBIDDEN",
        });
      }
    }

    const parsedDate = new Date(rosterDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: "Invalid rosterDate format." });
    }
    const date = new Date(Date.UTC(parsedDate.getUTCFullYear(), parsedDate.getUTCMonth(), parsedDate.getUTCDate()));

    // P4-HR04-002: Marking `"off"` persists `status: "weekly_off"` with the tenant's OFF shift instead of deleting the row
    if (String(shiftId).toLowerCase() === "off") {
      const offShift = await findOrCreateOffShift(tenantId);
      const roster = await prisma.shiftRoster.upsert({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId,
            employeeId: targetEmp.id,
            rosterDate: date,
          },
        },
        create: {
          tenantId,
          employeeId: targetEmp.id,
          shiftId: offShift.id,
          rosterDate: date,
          notes: notes || "Weekly Off",
          status: "weekly_off",
        },
        update: {
          shiftId: offShift.id,
          notes: notes || "Weekly Off",
          status: "weekly_off",
        },
        include: {
          shift: true,
          employee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
        },
      });
      return res.json({ ...roster, weeklyOff: true });
    }

    // P4-HR04-001: Verify shift belongs to tenant
    const targetShift = await prisma.shiftDefinition.findFirst({
      where: { id: String(shiftId), tenantId },
      select: { id: true, code: true },
    });
    if (!targetShift) {
      return res.status(404).json({ error: "Shift definition not found in this workspace.", code: "SHIFT_NOT_FOUND" });
    }

    const nextStatus = String(targetShift.code || "").toUpperCase() === "OFF" ? "weekly_off" : "assigned";

    const roster = await prisma.shiftRoster.upsert({
      where: {
        tenantId_employeeId_rosterDate: {
          tenantId,
          employeeId: targetEmp.id,
          rosterDate: date,
        },
      },
      create: {
        tenantId,
        employeeId: targetEmp.id,
        shiftId: targetShift.id,
        rosterDate: date,
        notes: notes || null,
        status: nextStatus,
      },
      update: {
        shiftId: targetShift.id,
        notes: notes || null,
        status: nextStatus,
      },
      include: {
        shift: true,
        employee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
      },
    });

    return res.json(roster);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to assign shift." });
  }
});

// POST /api/shifts/roster/bulk-assign (Auto-assign shift pattern for date range — PARTIAL-002 Hardened)
shiftsRouter.post(
  "/roster/bulk-assign",
  requireAuth,
  requireHrOrAdmin({
    allowedPermissions: SHIFT_ADMIN_PERMS,
    allowedRoles: SHIFT_MANAGER_ROLES,
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to bulk-assign shift rosters.",
  }),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

      const { employeeIds, shiftId, offShiftId, startDate, daysCount, includeWeekendOff } = req.body;

      if (!employeeIds || !Array.isArray(employeeIds) || employeeIds.length === 0 || !shiftId || !startDate) {
        return res.status(400).json({ error: "Employee IDs, shift ID, and start date are required." });
      }

      const uniqueEmpIds = Array.from(new Set(employeeIds.map(String).filter(Boolean)));
      if (uniqueEmpIds.length > 200) {
        return res.status(400).json({ error: "Bulk shift assignment is limited to 200 employees per batch.", code: "BATCH_LIMIT_EXCEEDED" });
      }

      const totalDays = daysCount !== undefined ? Number(daysCount) : 7;
      if (!Number.isInteger(totalDays) || totalDays < 1 || totalDays > 90) {
        return res.status(400).json({ error: "daysCount must be an integer between 1 and 90.", code: "INVALID_DAYS_COUNT" });
      }

      const start = new Date(startDate);
      if (Number.isNaN(start.getTime())) {
        return res.status(400).json({ error: "Invalid startDate format.", code: "INVALID_DATE" });
      }

      // Verify target shift belongs to this tenant
      const primaryShift = await prisma.shiftDefinition.findFirst({
        where: { id: String(shiftId), tenantId },
        select: { id: true },
      });
      if (!primaryShift) {
        return res.status(404).json({ error: "Shift definition not found in this workspace.", code: "SHIFT_NOT_FOUND" });
      }

      // P4-HR04-002: Validate employeeIds belong to this tenant AND are active (exclude terminated/inactive staff)
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /roster/bulk-assign (employee) requires complete scoped set for transactional/business integrity
      const validEmployees = await prisma.employee.findMany({
        where: { tenantId, id: { in: uniqueEmpIds }, status: "active" },
        select: { id: true, branchId: true, departmentId: true, managerId: true },
      });
      if (!isStrictShiftHrAdmin(req)) {
        const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
        const outOfScope = validEmployees.some((e: any) => !callerEmpId || e.managerId !== callerEmpId);
        if (outOfScope) {
          return res.status(403).json({
            error: "Forbidden: Managers can only bulk-assign shifts to their direct reports.",
            code: "SHIFT_MANAGER_SCOPE_FORBIDDEN",
          });
        }
      }
      const validEmpIds = validEmployees.map((e) => e.id);
      const validSet = new Set(validEmpIds);
      const failedItems = uniqueEmpIds
        .filter((id) => !validSet.has(id))
        .map((employeeId) => ({ employeeId, reason: "Active employee not found in this workspace." }));

      if (validEmpIds.length === 0) {
        return res.status(404).json({
          success: false,
          error: "No valid active workspace employees found for shift assignment.",
          code: "NO_VALID_EMPLOYEES",
          failedCount: failedItems.length,
          failedItems,
        });
      }

      // Resolve tenant workingDays & saturdayPolicy instead of hardcoding Sat/Sun in local time
      const tenantPolicies = (await (prisma as any).attendancePolicy?.findMany?.({ where: { tenantId } }).catch(() => [])) || [];
      const defaultPolicy = tenantPolicies.find((p: any) => p.isDefault) || tenantPolicies[0] || null;
      const workingDaysCfg = defaultPolicy?.workingDays || "Mon,Tue,Wed,Thu,Fri";
      const satPolicy = parseSaturdayPolicy(defaultPolicy?.saturdayPolicy, workingDaysCfg);

      // Get off shift definition (find or create OFF)
      let offShift = offShiftId ? String(offShiftId) : undefined;
      if (offShift) {
        const validOff = await prisma.shiftDefinition.findFirst({ where: { id: offShift, tenantId }, select: { id: true } });
        if (!validOff) offShift = undefined;
      }
      if (includeWeekendOff && !offShift) {
        const defOff = await findOrCreateOffShift(tenantId);
        offShift = defOff.id;
      }

      let createdCount = 0;
      const startUtc = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));

      await prisma.$transaction(async (tx: any) => {
        for (const empId of validEmpIds) {
          for (let i = 0; i < totalDays; i++) {
            const currentDay = new Date(startUtc.getTime() + i * 86_400_000);
            const isOffDay = Boolean(includeWeekendOff) && !isWorkingDay(currentDay, workingDaysCfg, satPolicy);

            const targetShiftId = isOffDay && offShift ? offShift : primaryShift.id;
            const slotStatus = isOffDay ? "weekly_off" : "assigned";

            await tx.shiftRoster.upsert({
              where: {
                tenantId_employeeId_rosterDate: {
                  tenantId,
                  employeeId: empId,
                  rosterDate: currentDay,
                },
              },
              create: {
                tenantId,
                employeeId: empId,
                shiftId: targetShiftId,
                rosterDate: currentDay,
                status: slotStatus,
              },
              update: {
                shiftId: targetShiftId,
                status: slotStatus,
              },
            });
            createdCount++;
          }
        }
      });

      const isPartial = failedItems.length > 0;
      return res.status(isPartial ? 207 : 200).json({
        success: !isPartial,
        partial: isPartial,
        createdCount,
        scheduledEmployees: validEmpIds.length,
        requestedEmployees: uniqueEmpIds.length,
        failedCount: failedItems.length,
        failedItems: failedItems.length > 0 ? failedItems : undefined,
        message: `Successfully scheduled ${createdCount} shift roster slot(s) across ${validEmpIds.length} of ${uniqueEmpIds.length} employee(s).`,
      });
    } catch (err: any) {
      console.error("[bulk-assign] error:", err);
      return res.status(500).json({ error: "Failed to bulk assign roster." });
    }
  });

// GET /api/shifts/swaps (List shift swap requests)
shiftsRouter.get("/swaps", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { status } = req.query;
    const where: any = { tenantId };
    if (!isStrictShiftHrAdmin(req)) {
      const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
      if (!callerEmpId) return res.json([]);
      if (isHrOrAdminUser(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
        where.OR = [
          { requesterEmployeeId: callerEmpId },
          { targetEmployeeId: callerEmpId },
          { requesterEmployee: { managerId: callerEmpId } },
          { targetEmployee: { managerId: callerEmpId } },
        ];
      } else {
        where.OR = [{ requesterEmployeeId: callerEmpId }, { targetEmployeeId: callerEmpId }];
      }
    }
    if (status && status !== "all") {
      where.status = String(status);
    }

    const swaps = await prisma.shiftSwapRequest.findMany({
      where,
      include: {
        requesterEmployee: {
          select: SAFE_SHIFT_EMPLOYEE_SELECT,
        },
        targetEmployee: {
          select: SAFE_SHIFT_EMPLOYEE_SELECT,
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(swaps);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list shift swaps." });
  }
});

// POST /api/shifts/swaps (Create shift swap request)
shiftsRouter.post("/swaps", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { requesterEmployeeId, targetEmployeeId, shiftDate, reason } = req.body;
    const isAdmin = isHrOrAdminUser(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES);
    const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
    const effectiveRequesterId = isAdmin ? String(requesterEmployeeId || callerEmpId || "") : callerEmpId;

    if (!effectiveRequesterId || !targetEmployeeId || !shiftDate || !reason) {
      return res.status(400).json({ error: "Requester, target peer, date, and reason are required." });
    }

    if (effectiveRequesterId === targetEmployeeId) {
      return res.status(400).json({ error: "Cannot request a shift swap with yourself." });
    }

    // P4-HR04-001: Verify BOTH requester and target employees belong to this tenant and are active
    const [reqEmp, tgtEmp] = await Promise.all([
      prisma.employee.findFirst({ where: { id: effectiveRequesterId, tenantId, status: "active" }, select: { id: true } }),
      prisma.employee.findFirst({ where: { id: String(targetEmployeeId), tenantId, status: "active" }, select: { id: true } }),
    ]);
    if (!reqEmp || !tgtEmp) {
      return res.status(404).json({
        error: "Requester or substitute peer employee not found as an active member in this workspace.",
        code: "EMPLOYEE_NOT_FOUND",
      });
    }

    const parsedSwapDate = new Date(shiftDate);
    if (Number.isNaN(parsedSwapDate.getTime())) {
      return res.status(400).json({ error: "Invalid shiftDate format." });
    }
    const utcSwapDate = new Date(
      Date.UTC(parsedSwapDate.getUTCFullYear(), parsedSwapDate.getUTCMonth(), parsedSwapDate.getUTCDate())
    );

    const swap = await prisma.shiftSwapRequest.create({
      data: {
        tenantId,
        requesterEmployeeId: reqEmp.id,
        targetEmployeeId: tgtEmp.id,
        shiftDate: utcSwapDate,
        reason,
        status: "pending_peer",
      },
      include: {
        requesterEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
        targetEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
      },
    });

    return res.status(201).json(swap);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create swap request." });
  }
});

// PUT /api/shifts/swaps/:id/peer-action (Peer accepts or declines swap)
shiftsRouter.put("/swaps/:id/peer-action", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // accept or decline
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    if (action !== "accept" && action !== "decline") {
      return res.status(400).json({ error: "Valid action ('accept' or 'decline') is required." });
    }

    const swap = await prisma.shiftSwapRequest.findUnique({ where: { id } });
    if (!swap || swap.tenantId !== tenantId) {
      return res.status(404).json({ error: "Swap request not found." });
    }

    const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
    // M-P0-01: Requester can NEVER perform peer-action on their own outgoing swap
    if (callerEmpId && swap.requesterEmployeeId === callerEmpId) {
      return res.status(403).json({
        error: "Forbidden: You cannot perform peer action on your own outgoing shift swap request.",
        code: "SELF_SWAP_PEER_ACTION_FORBIDDEN",
      });
    }

    if (!isHrOrAdminUser(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
      if (!callerEmpId || swap.targetEmployeeId !== callerEmpId) {
        return res.status(403).json({
          error: "Forbidden: Only the target peer or HR/Manager can respond to this swap request.",
          code: "SWAP_PEER_ACTION_FORBIDDEN",
        });
      }
    }

    if (swap.status !== "pending_peer") {
      return res.status(400).json({ error: `Cannot perform peer action. Current status is '${swap.status}'.` });
    }

    const newStatus = action === "accept" ? "pending_manager" : "rejected";

    const updated = await prisma.shiftSwapRequest.update({
      where: { id },
      data: { status: newStatus },
      include: {
        requesterEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
        targetEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
      },
    });

    return res.json({
      success: true,
      message: action === "accept" ? "Peer agreed. Shift swap forwarded to Manager for final approval." : "Shift swap declined.",
      swap: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to process peer action." });
  }
});

// Handler for Shift Swap Manager Decision (Approve or Reject — P4-HR04-001 Hardened)
async function handleShiftSwapManagerAction(req: AuthRequest, res: Response) {
  try {
    const { id } = req.params;
    const { action, managerNotes, notes } = req.body || {}; // approve or reject
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    if (action !== "approve" && action !== "reject") {
      return res.status(400).json({ error: "Valid action ('approve' or 'reject') is required." });
    }

    const swap = await prisma.shiftSwapRequest.findUnique({
      where: { id },
      include: {
        requesterEmployee: { select: { ...SAFE_SHIFT_EMPLOYEE_SELECT, userId: true, managerId: true } },
        targetEmployee: { select: { ...SAFE_SHIFT_EMPLOYEE_SELECT, userId: true, managerId: true } },
      },
    });

    if (!swap || swap.tenantId !== tenantId) {
      return res.status(404).json({ error: "Swap request not found." });
    }

    // P4-HR04-001: Block self-approval by either requester OR target employee
    const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
    const callerUserId = req.user?.userId;
    if (
      (callerEmpId && (callerEmpId === swap.requesterEmployeeId || callerEmpId === swap.targetEmployeeId)) ||
      (callerUserId &&
        ((swap.requesterEmployee as any)?.userId === callerUserId ||
          (swap.targetEmployee as any)?.userId === callerUserId))
    ) {
      return res.status(403).json({
        error: "Forbidden: You cannot approve or reject a shift swap request involving yourself.",
        code: "SELF_APPROVAL_FORBIDDEN",
      });
    }
    if (!isStrictShiftHrAdmin(req)) {
      const reqMgr = (swap.requesterEmployee as any)?.managerId;
      const tgtMgr = (swap.targetEmployee as any)?.managerId;
      const hasDirectReport = Boolean(callerEmpId && (reqMgr === callerEmpId || tgtMgr === callerEmpId));
      if (!hasDirectReport) {
        return res.status(403).json({
          error: "Forbidden: Managers can only decide shift swap requests involving their direct reports.",
          code: "SHIFT_SWAP_SCOPE_FORBIDDEN",
        });
      }
    }

    // P4-HR04-001: Strict state machine guard — must be `pending_manager` (prevents double-swap undo & peer-consent bypass!)
    if (swap.status !== "pending_manager") {
      return res.status(409).json({
        error:
          swap.status === "pending_peer"
            ? "Cannot authorize shift swap before the substitute peer has accepted."
            : `Shift swap request has already been ${swap.status}.`,
        code: swap.status === "pending_peer" ? "PEER_CONSENT_REQUIRED" : "SWAP_ALREADY_DECIDED",
      });
    }

    const effectiveNotes = managerNotes || notes || null;

    if (action === "reject") {
      const claimed = await prisma.shiftSwapRequest.updateMany({
        where: { id, tenantId, status: "pending_manager" },
        data: {
          status: "rejected",
          managerNotes: effectiveNotes || "Rejected by Manager",
        },
      });
      if (claimed.count === 0) {
        return res.status(409).json({ error: "Swap request was already processed.", code: "SWAP_ALREADY_DECIDED" });
      }
      const rejected = await prisma.shiftSwapRequest.findUnique({ where: { id } });
      await AuditService.logMutation({
        tenantId,
        actorId: callerUserId || "system",
        action: "SHIFT_SWAP_REJECTED",
        entityType: "ShiftSwapRequest",
        entityId: id,
        newState: { status: "rejected", managerNotes: effectiveNotes },
      }).catch(() => {});

      for (const recipient of [swap.requesterEmployee as any, swap.targetEmployee as any]) {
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

      return res.json({ success: true, message: "Shift swap rejected by manager.", swap: rejected });
    }

    // P4-HR04-001: Enforce attendance month lock before mutating rosters
    await AttendanceService.assertMonthUnlocked(tenantId, swap.shiftDate);

    // Execute atomic shift swap in database (upserting rosters even when one side relied on default shift)
    const swapResult = await prisma.$transaction(async (tx: any) => {
      const claimed = await tx.shiftSwapRequest.updateMany({
        where: { id, tenantId, status: "pending_manager" },
        data: {
          status: "approved",
          managerNotes: effectiveNotes || "Approved by Manager",
          approvedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        const err: any = new Error("Shift swap request was already processed by another approver.");
        err.statusCode = 409;
        err.code = "SWAP_ALREADY_DECIDED";
        throw err;
      }

      const [requesterRoster, targetRoster, allTenantShifts] = await Promise.all([
        tx.shiftRoster.findUnique({
          where: {
            tenantId_employeeId_rosterDate: {
              tenantId: swap.tenantId,
              employeeId: swap.requesterEmployeeId,
              rosterDate: swap.shiftDate,
            },
          },
        }),
        tx.shiftRoster.findUnique({
          where: {
            tenantId_employeeId_rosterDate: {
              tenantId: swap.tenantId,
              employeeId: swap.targetEmployeeId,
              rosterDate: swap.shiftDate,
            },
          },
        }),
        tx.shiftDefinition.findMany({
          where: { tenantId: swap.tenantId, code: { not: "OFF" } },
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
        const err: any = new Error("Cannot execute shift swap: no shift schedules or default shift found.");
        err.statusCode = 400;
        err.code = "SHIFT_ROSTER_MISSING";
        throw err;
      }

      await tx.shiftRoster.upsert({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId: swap.tenantId,
            employeeId: swap.requesterEmployeeId,
            rosterDate: swap.shiftDate,
          },
        },
        create: {
          tenantId: swap.tenantId,
          employeeId: swap.requesterEmployeeId,
          shiftId: targetOrigShiftId,
          rosterDate: swap.shiftDate,
          status: "swapped",
          notes: `Swapped with ${swap.targetEmployee.firstName} (Swap #${id.slice(0, 8)})`,
        },
        update: {
          shiftId: targetOrigShiftId,
          status: "swapped",
          notes: `Swapped with ${swap.targetEmployee.firstName} (Swap #${id.slice(0, 8)})`,
        },
      });

      await tx.shiftRoster.upsert({
        where: {
          tenantId_employeeId_rosterDate: {
            tenantId: swap.tenantId,
            employeeId: swap.targetEmployeeId,
            rosterDate: swap.shiftDate,
          },
        },
        create: {
          tenantId: swap.tenantId,
          employeeId: swap.targetEmployeeId,
          shiftId: requesterOrigShiftId,
          rosterDate: swap.shiftDate,
          status: "swapped",
          notes: `Swapped with ${swap.requesterEmployee.firstName} (Swap #${id.slice(0, 8)})`,
        },
        update: {
          shiftId: requesterOrigShiftId,
          status: "swapped",
          notes: `Swapped with ${swap.requesterEmployee.firstName} (Swap #${id.slice(0, 8)})`,
        },
      });

      await AuditService.logAudit(
        {
          tenantId,
          userId: callerUserId || "system",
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

      return { requesterNewShiftId: targetOrigShiftId, targetNewShiftId: requesterOrigShiftId };
    });

    for (const recipient of [swap.requesterEmployee as any, swap.targetEmployee as any]) {
      if (recipient?.userId) {
        NotificationService.createNotification({
          tenantId,
          userId: recipient.userId,
          title: "Shift Swap Approved",
          message: `Your shift swap for ${new Date(swap.shiftDate).toISOString().slice(0, 10)} has been approved and applied to the roster.`,
          type: "ATTENDANCE",
          actionUrl: "/me/attendance",
        }).catch(() => {});
      }
    }

    return res.json({
      success: true,
      message: `Shift swap approved and executed between ${swap.requesterEmployee.firstName} and ${swap.targetEmployee.firstName}!`,
      swapId: id,
      ...swapResult,
    });
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    const status = err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    console.error("[manager-action] error:", err);
    return res.status(status).json({ error: err.message || "Failed to process manager action.", ...(err?.code ? { code: err.code } : {}) });
  }
}

// PUT /api/shifts/swaps/:id/manager-action (Manager approves and executes swap)
shiftsRouter.put("/swaps/:id/manager-action", requireAuth, requireShiftAdmin, handleShiftSwapManagerAction);

// PUT & POST /api/shifts/swaps/:id/approve (FN-017 Canonical Route Alias)
shiftsRouter.put("/swaps/:id/approve", requireAuth, requireShiftAdmin, async (req: AuthRequest, res: Response) => {
  req.body = { ...req.body, action: "approve" };
  return handleShiftSwapManagerAction(req, res);
});
shiftsRouter.post("/swaps/:id/approve", requireAuth, requireShiftAdmin, async (req: AuthRequest, res: Response) => {
  req.body = { ...req.body, action: "approve" };
  return handleShiftSwapManagerAction(req, res);
});

// PUT & POST /api/shifts/swaps/:id/reject (Canonical Rejection Route Alias)
shiftsRouter.put("/swaps/:id/reject", requireAuth, requireShiftAdmin, async (req: AuthRequest, res: Response) => {
  req.body = { ...req.body, action: "reject" };
  return handleShiftSwapManagerAction(req, res);
});
shiftsRouter.post("/swaps/:id/reject", requireAuth, requireShiftAdmin, async (req: AuthRequest, res: Response) => {
  req.body = { ...req.body, action: "reject" };
  return handleShiftSwapManagerAction(req, res);
});

// DELETE /api/shifts/swaps/:id (M-P1-28: Audited cancel/delete for HR/Admin or requester while pending_peer)
shiftsRouter.delete("/swaps/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { id } = req.params;

    const existing = await prisma.shiftSwapRequest.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Shift swap request not found." });
    }

    const isAdminOrHr = isHrOrAdminUser(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES);
    const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
    const isOwnPending =
      Boolean(callerEmpId && existing.requesterEmployeeId === callerEmpId) &&
      ["pending_peer", "pending_manager"].includes(String(existing.status || "").toLowerCase());

    if (!isAdminOrHr && !isOwnPending) {
      return res.status(403).json({
        error: "Forbidden: Only HR/Admin or the requester (while pending) may cancel or delete a shift swap request.",
        code: "SWAP_DELETE_FORBIDDEN",
      });
    }

    if (!isAdminOrHr && String(existing.status || "").toLowerCase() === "approved") {
      return res.status(403).json({
        error: "Approved shift swap requests cannot be deleted by employees.",
        code: "SWAP_ALREADY_APPROVED",
      });
    }

    await prisma.shiftSwapRequest.delete({ where: { id: existing.id } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "SHIFT_SWAP_DELETE",
      entityType: "ShiftSwapRequest",
      entityId: existing.id,
      oldState: {
        requesterEmployeeId: existing.requesterEmployeeId,
        targetEmployeeId: existing.targetEmployeeId,
        shiftDate: existing.shiftDate,
        status: existing.status,
      },
    }).catch(() => {});

    return res.json({
      success: true,
      deletedId: existing.id,
      message: "Shift swap request deleted successfully.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete shift swap request." });
  }
});

// POST /api/shifts/reconcile (Roster-to-Attendance Auto-Reconciliation — P4-HR02-012 Hardened)
shiftsRouter.post("/reconcile", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { date, startDate, endDate, departmentId } = req.body || {};

    const start = startDate ? new Date(startDate) : date ? new Date(date) : new Date(Date.now() - 24 * 3600 * 1000);
    const end = endDate ? new Date(endDate) : date ? new Date(date) : new Date();
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: "Invalid startDate or endDate." });
    }

    const startDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const endDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));

    // P4-HR02-012: Enforce period lock check across every month in [startDay, endDay]
    if (startDay <= endDay) {
      const cursor = new Date(Date.UTC(startDay.getUTCFullYear(), startDay.getUTCMonth(), 1));
      const endMonthStart = new Date(Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), 1));
      while (cursor <= endMonthStart) {
        await AttendanceService.assertMonthUnlocked(tenantId, new Date(cursor));
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }

    const empWhere: any = { tenantId, status: "active" };
    if (departmentId && departmentId !== "all") {
      empWhere.departmentId = String(departmentId);
    }

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (employee) totals
    const employees = await prisma.employee.findMany({
      where: empWhere,
      select: { id: true, branchId: true, departmentId: true },
    });

    const employeeIds = employees.map((e) => e.id);
    const endDayEnd = new Date(
      Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), endDay.getUTCDate(), 23, 59, 59, 999)
    );

    const [attendanceRows, leaveRows, rosterRows, holidays, policies, timeZone] =
      employeeIds.length === 0 || startDay > endDay
        ? [[], [], [], [], [], "Asia/Kolkata"]
        : await Promise.all([
            prisma.attendance.findMany({
              where: { tenantId, employeeId: { in: employeeIds }, date: { gte: startDay, lte: endDayEnd } },
              select: { id: true, employeeId: true, date: true, status: true, checkIn: true, notes: true },
            }),
            prisma.leaveRequest.findMany({
              where: {
                tenantId,
                employeeId: { in: employeeIds },
                status: "approved",
                startDate: { lte: endDayEnd },
                endDate: { gte: startDay },
              },
              select: {
                employeeId: true,
                startDate: true,
                endDate: true,
                halfDay: true,
                days: true,
                leaveType: { select: { name: true } },
              },
            }),
            prisma.shiftRoster.findMany({
              where: { tenantId, employeeId: { in: employeeIds }, rosterDate: { gte: startDay, lte: endDayEnd } },
              select: {
                employeeId: true,
                rosterDate: true,
                status: true,
                shift: { select: { code: true, name: true, startTime: true } },
              },
            }),
            (prisma as any).holiday?.findMany
              ? prisma.holiday
                  .findMany({
                    where: { tenantId, status: "active", date: { gte: startDay, lte: endDayEnd } },
                    select: { date: true, name: true, type: true, status: true, branchIds: true },
                  })
                  .catch(() => [])
              : Promise.resolve([]),
            (prisma as any).attendancePolicy?.findMany
              ? prisma.attendancePolicy.findMany({ where: { tenantId } }).catch(() => [])
              : Promise.resolve([]),
            AttendanceService.resolveTenantTimezone(tenantId).catch(() => "Asia/Kolkata"),
          ]);

    const defaultPolicy =
      (policies || []).find((p: any) => p.isDefault) || (policies || [])[0] || null;
    const employeePolicies = new Map<string, any>();
    for (const emp of employees) {
      const matched =
        (policies || []).find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && p.departmentId && emp.departmentId && p.departmentId === emp.departmentId) ||
        (policies || []).find((p: any) => p.branchId && emp.branchId && p.branchId === emp.branchId && !p.departmentId) ||
        (policies || []).find((p: any) => p.departmentId && emp.departmentId && p.departmentId === emp.departmentId && !p.branchId) ||
        defaultPolicy;
      if (matched) {
        employeePolicies.set(emp.id, {
          workingDays: matched.workingDays,
          saturdayPolicy: (matched as any).saturdayPolicy,
          graceMinutes: matched.graceMinutes,
        });
      }
    }

    const plan = planAttendanceReconciliation({
      tenantId,
      startDay,
      endDay,
      employees,
      attendanceRows,
      leaveRows,
      rosterRows,
      holidays,
      policy: defaultPolicy
        ? {
            workingDays: defaultPolicy.workingDays,
            saturdayPolicy: (defaultPolicy as any).saturdayPolicy,
            graceMinutes: defaultPolicy.graceMinutes,
          }
        : null,
      employeePolicies,
      timeZone,
    });

    if (plan.creates.length > 0) {
      await prisma.attendance.createMany({
        data: plan.creates.map((c) => ({
          tenantId: c.tenantId,
          employeeId: c.employeeId,
          date: c.date,
          status: c.status as AttendanceStatus,
          notes: c.notes,
        })),
        skipDuplicates: true,
      });
    }

    if (plan.updates.length > 0) {
      for (const u of plan.updates) {
        await prisma.attendance.update({
          where: { id: u.id },
          data: { status: u.status as AttendanceStatus, notes: u.notes },
        });
      }
    }

    return res.json({
      success: true,
      message: `Shift roster auto-reconciliation complete for ${employees.length} employees.`,
      metrics: plan.metrics,
    });
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    console.error("Shifts reconcile error:", err);
    return res.status(500).json({ error: err.message || "Failed to reconcile shifts with attendance." });
  }
});

// =========================================================================
// P4-HR04-002: SHIFT ROTATION PATTERNS & ASSIGNMENTS CRUD + GENERATION
// Backed by existing Prisma models ShiftRotationPattern & ShiftRotationAssignment
// =========================================================================

// GET /api/shifts/rotations
shiftsRouter.get("/rotations", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const patterns = await prisma.shiftRotationPattern.findMany({
      where: { tenantId },
      include: {
        department: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        _count: { select: { assignments: true, rosters: true } },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({ success: true, data: patterns });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list shift rotation patterns." });
  }
});

// POST /api/shifts/rotations
shiftsRouter.post("/rotations", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      name,
      code,
      description,
      departmentId,
      branchId,
      cadenceType = "weekly",
      rotationIntervalDays = 7,
      sequenceShiftIds,
      saturdayPolicy = "all_working",
      workingDaysCanonical = "Mon,Tue,Wed,Thu,Fri",
      effectiveFrom,
      effectiveTo,
      autoGenerateDaysAhead = 30,
      isActive = true,
    } = req.body || {};

    if (!name?.trim() || !code?.trim()) {
      return res.status(400).json({ error: "Rotation pattern name and code are required." });
    }
    if (!Array.isArray(sequenceShiftIds) || sequenceShiftIds.length === 0) {
      return res.status(400).json({ error: "sequenceShiftIds must be a non-empty array of shift IDs." });
    }
    const intervalNum = Number(rotationIntervalDays);
    if (!Number.isInteger(intervalNum) || intervalNum < 1 || intervalNum > 90) {
      return res.status(400).json({ error: "rotationIntervalDays must be an integer between 1 and 90." });
    }

    const uniqueShiftIds = Array.from(new Set(sequenceShiftIds.map(String).filter(Boolean)));
    const validShifts = await prisma.shiftDefinition.findMany({
      where: { tenantId, id: { in: uniqueShiftIds } },
      select: { id: true },
    });
    if (validShifts.length !== uniqueShiftIds.length) {
      return res.status(404).json({
        error: "One or more shift IDs in sequenceShiftIds do not exist in this workspace.",
        code: "SHIFT_NOT_FOUND",
      });
    }

    const effFrom = effectiveFrom ? new Date(effectiveFrom) : new Date();
    if (Number.isNaN(effFrom.getTime())) {
      return res.status(400).json({ error: "Invalid effectiveFrom date." });
    }
    const effTo = effectiveTo ? new Date(effectiveTo) : null;
    if (effTo && (Number.isNaN(effTo.getTime()) || effTo < effFrom)) {
      return res.status(400).json({ error: "effectiveTo must be on or after effectiveFrom." });
    }

    const pattern = await prisma.shiftRotationPattern.create({
      data: {
        tenantId,
        name: String(name).trim(),
        code: String(code).trim().toUpperCase(),
        description: description ? String(description).trim() : null,
        departmentId: departmentId || null,
        branchId: branchId || null,
        cadenceType: String(cadenceType || "weekly").trim(),
        rotationIntervalDays: intervalNum,
        sequenceShiftIdsJson: sequenceShiftIds.map(String) as any,
        saturdayPolicy: String(saturdayPolicy || "all_working"),
        workingDaysCanonical: String(workingDaysCanonical || "Mon,Tue,Wed,Thu,Fri"),
        effectiveFrom: new Date(Date.UTC(effFrom.getUTCFullYear(), effFrom.getUTCMonth(), effFrom.getUTCDate())),
        effectiveTo: effTo
          ? new Date(Date.UTC(effTo.getUTCFullYear(), effTo.getUTCMonth(), effTo.getUTCDate()))
          : null,
        autoGenerateDaysAhead: Math.max(1, Math.min(180, Number(autoGenerateDaysAhead || 30))),
        isActive: Boolean(isActive),
        createdBy: req.user?.userId || null,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "SHIFT_ROTATION_PATTERN_CREATED",
      entityType: "ShiftRotationPattern",
      entityId: pattern.id,
      newState: { code: pattern.code, name: pattern.name, rotationIntervalDays: intervalNum },
    }).catch(() => {});

    return res.status(201).json({ success: true, data: pattern });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return res.status(409).json({ error: "A rotation pattern with this code already exists.", code: "DUPLICATE_CODE" });
    }
    return res.status(500).json({ error: err.message || "Failed to create shift rotation pattern." });
  }
});

// PUT /api/shifts/rotations/:id
shiftsRouter.put("/rotations/:id", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.shiftRotationPattern.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Shift rotation pattern not found." });

    const {
      name,
      description,
      departmentId,
      branchId,
      cadenceType,
      rotationIntervalDays,
      sequenceShiftIds,
      saturdayPolicy,
      workingDaysCanonical,
      effectiveFrom,
      effectiveTo,
      autoGenerateDaysAhead,
      isActive,
    } = req.body || {};

    if (sequenceShiftIds !== undefined) {
      if (!Array.isArray(sequenceShiftIds) || sequenceShiftIds.length === 0) {
        return res.status(400).json({ error: "sequenceShiftIds must be a non-empty array of shift IDs." });
      }
      const uniqueIds = Array.from(new Set(sequenceShiftIds.map(String).filter(Boolean)));
      const found = await prisma.shiftDefinition.findMany({
        where: { tenantId, id: { in: uniqueIds } },
        select: { id: true },
      });
      if (found.length !== uniqueIds.length) {
        return res.status(404).json({ error: "One or more shift IDs do not belong to this workspace." });
      }
    }

    const updated = await prisma.shiftRotationPattern.update({
      where: { id: existing.id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(description !== undefined ? { description: description ? String(description).trim() : null } : {}),
        ...(departmentId !== undefined ? { departmentId: departmentId || null } : {}),
        ...(branchId !== undefined ? { branchId: branchId || null } : {}),
        ...(cadenceType !== undefined ? { cadenceType: String(cadenceType) } : {}),
        ...(rotationIntervalDays !== undefined ? { rotationIntervalDays: Math.max(1, Math.min(90, Number(rotationIntervalDays))) } : {}),
        ...(sequenceShiftIds !== undefined ? { sequenceShiftIdsJson: sequenceShiftIds.map(String) as any } : {}),
        ...(saturdayPolicy !== undefined ? { saturdayPolicy: String(saturdayPolicy) } : {}),
        ...(workingDaysCanonical !== undefined ? { workingDaysCanonical: String(workingDaysCanonical) } : {}),
        ...(effectiveFrom !== undefined ? { effectiveFrom: new Date(effectiveFrom) } : {}),
        ...(effectiveTo !== undefined ? { effectiveTo: effectiveTo ? new Date(effectiveTo) : null } : {}),
        ...(autoGenerateDaysAhead !== undefined ? { autoGenerateDaysAhead: Math.max(1, Math.min(180, Number(autoGenerateDaysAhead))) } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "SHIFT_ROTATION_PATTERN_UPDATED",
      entityType: "ShiftRotationPattern",
      entityId: updated.id,
      newState: { name: updated.name, isActive: updated.isActive },
    }).catch(() => {});

    return res.json({ success: true, data: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update shift rotation pattern." });
  }
});

// DELETE /api/shifts/rotations/:id
shiftsRouter.delete("/rotations/:id", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.shiftRotationPattern.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Shift rotation pattern not found." });

    const activeAssignments = await prisma.shiftRotationAssignment.count({
      where: { tenantId, patternId: existing.id, isActive: true },
    });
    if (activeAssignments > 0 && req.query.force !== "true") {
      return res.status(409).json({
        error: `Cannot delete rotation pattern: ${activeAssignments} active employee assignment(s) exist. Unassign them first or pass ?force=true.`,
        code: "ROTATION_IN_USE",
      });
    }

    await prisma.shiftRotationPattern.delete({ where: { id: existing.id } });
    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "SHIFT_ROTATION_PATTERN_DELETED",
      entityType: "ShiftRotationPattern",
      entityId: existing.id,
      oldState: { code: existing.code, name: existing.name },
    }).catch(() => {});

    return res.json({ success: true, deletedId: existing.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete shift rotation pattern." });
  }
});

// GET /api/shifts/rotations/:id/assignments
shiftsRouter.get("/rotations/:id/assignments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pattern = await prisma.shiftRotationPattern.findFirst({
      where: { id: req.params.id, tenantId },
      select: { id: true },
    });
    if (!pattern) return res.status(404).json({ error: "Shift rotation pattern not found." });

    const assignments = await prisma.shiftRotationAssignment.findMany({
      where: { tenantId, patternId: pattern.id },
      include: { employee: { select: SAFE_SHIFT_EMPLOYEE_SELECT } },
      orderBy: { effectiveFrom: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({ success: true, data: assignments });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list rotation assignments." });
  }
});

// POST /api/shifts/rotations/:id/assignments
shiftsRouter.post("/rotations/:id/assignments", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pattern = await prisma.shiftRotationPattern.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!pattern) return res.status(404).json({ error: "Shift rotation pattern not found." });

    const { employeeId, employeeIds, startOffsetIndex = 0, effectiveFrom, effectiveTo } = req.body || {};
    const targetIds: string[] = Array.isArray(employeeIds)
      ? Array.from(new Set(employeeIds.map(String).filter(Boolean)))
      : employeeId
      ? [String(employeeId)]
      : [];

    if (targetIds.length === 0) {
      return res.status(400).json({ error: "employeeId or employeeIds[] is required." });
    }

    const validEmps = await prisma.employee.findMany({
      where: { tenantId, id: { in: targetIds }, status: "active" },
      select: { id: true },
    });
    if (validEmps.length !== targetIds.length) {
      return res.status(404).json({
        error: "One or more employees were not found as active members in this workspace.",
        code: "EMPLOYEE_NOT_FOUND",
      });
    }

    const effFromRaw = effectiveFrom ? new Date(effectiveFrom) : pattern.effectiveFrom;
    const effFrom = new Date(Date.UTC(effFromRaw.getUTCFullYear(), effFromRaw.getUTCMonth(), effFromRaw.getUTCDate()));
    const effTo = effectiveTo
      ? new Date(Date.UTC(new Date(effectiveTo).getUTCFullYear(), new Date(effectiveTo).getUTCMonth(), new Date(effectiveTo).getUTCDate()))
      : null;

    const created: any[] = [];
    for (const emp of validEmps) {
      const assignment = await prisma.shiftRotationAssignment.upsert({
        where: {
          patternId_employeeId_effectiveFrom: {
            patternId: pattern.id,
            employeeId: emp.id,
            effectiveFrom: effFrom,
          },
        },
        create: {
          tenantId,
          patternId: pattern.id,
          employeeId: emp.id,
          startOffsetIndex: Math.max(0, Number(startOffsetIndex) || 0),
          effectiveFrom: effFrom,
          effectiveTo: effTo,
          isActive: true,
        },
        update: {
          startOffsetIndex: Math.max(0, Number(startOffsetIndex) || 0),
          effectiveTo: effTo,
          isActive: true,
        },
      });
      created.push(assignment);
    }

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "system",
      action: "SHIFT_ROTATION_ASSIGNED",
      entityType: "ShiftRotationPattern",
      entityId: pattern.id,
      newState: { employeeCount: created.length, effectiveFrom: effFrom.toISOString() },
    }).catch(() => {});

    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to assign rotation pattern." });
  }
});

// DELETE /api/shifts/rotations/:id/assignments/:assignmentId
shiftsRouter.delete("/rotations/:id/assignments/:assignmentId", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const existing = await prisma.shiftRotationAssignment.findFirst({
      where: { id: req.params.assignmentId, patternId: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Rotation assignment not found." });

    await prisma.shiftRotationAssignment.delete({ where: { id: existing.id } });
    return res.json({ success: true, deletedId: existing.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete rotation assignment." });
  }
});

// POST /api/shifts/rotations/:id/generate — Materialize ShiftRoster entries from a rotation pattern
shiftsRouter.post("/rotations/:id/generate", requireAuth, requireStrictShiftHrAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const pattern = await prisma.shiftRotationPattern.findFirst({
      where: { id: req.params.id, tenantId, isActive: true },
      include: {
        assignments: {
          where: { isActive: true },
          include: { employee: { select: { id: true, status: true } } },
        },
      },
    });
    if (!pattern) return res.status(404).json({ error: "Active shift rotation pattern not found." });

    const sequence = Array.isArray(pattern.sequenceShiftIdsJson)
      ? (pattern.sequenceShiftIdsJson as string[]).filter(Boolean)
      : [];
    if (sequence.length === 0) {
      return res.status(400).json({ error: "Rotation pattern has an empty shift sequence." });
    }

    const rawStart = req.body?.startDate ? new Date(req.body.startDate) : new Date();
    const startUtc = new Date(Date.UTC(rawStart.getUTCFullYear(), rawStart.getUTCMonth(), rawStart.getUTCDate()));
    const daysAhead = Math.max(1, Math.min(90, Number(req.body?.daysAhead ?? pattern.autoGenerateDaysAhead ?? 30)));
    const endUtc = req.body?.endDate
      ? new Date(Date.UTC(new Date(req.body.endDate).getUTCFullYear(), new Date(req.body.endDate).getUTCMonth(), new Date(req.body.endDate).getUTCDate()))
      : new Date(startUtc.getTime() + (daysAhead - 1) * 86_400_000);

    // Enforce month locks across generated range
    const mCursor = new Date(Date.UTC(startUtc.getUTCFullYear(), startUtc.getUTCMonth(), 1));
    const mEnd = new Date(Date.UTC(endUtc.getUTCFullYear(), endUtc.getUTCMonth(), 1));
    while (mCursor <= mEnd) {
      await AttendanceService.assertMonthUnlocked(tenantId, new Date(mCursor));
      mCursor.setUTCMonth(mCursor.getUTCMonth() + 1);
    }

    const offShift = await findOrCreateOffShift(tenantId);
    const satPolicy = parseSaturdayPolicy(pattern.saturdayPolicy, pattern.workingDaysCanonical);
    const interval = Math.max(1, Number(pattern.rotationIntervalDays || 7));
    const activeAssignments = (pattern.assignments || []).filter(
      (a: any) => String(a.employee?.status || "active").toLowerCase() === "active"
    );

    let generatedCount = 0;
    await prisma.$transaction(async (tx: any) => {
      for (const assign of activeAssignments) {
        const assignStart = new Date(
          Date.UTC(
            new Date(assign.effectiveFrom).getUTCFullYear(),
            new Date(assign.effectiveFrom).getUTCMonth(),
            new Date(assign.effectiveFrom).getUTCDate()
          )
        );
        const assignEnd = assign.effectiveTo
          ? new Date(
              Date.UTC(
                new Date(assign.effectiveTo).getUTCFullYear(),
                new Date(assign.effectiveTo).getUTCMonth(),
                new Date(assign.effectiveTo).getUTCDate()
              )
            )
          : null;

        for (let ms = startUtc.getTime(); ms <= endUtc.getTime(); ms += 86_400_000) {
          const dayDate = new Date(ms);
          if (dayDate < assignStart) continue;
          if (assignEnd && dayDate > assignEnd) continue;

          const working = isWorkingDay(dayDate, pattern.workingDaysCanonical, satPolicy);
          const daysElapsed = Math.floor((dayDate.getTime() - assignStart.getTime()) / 86_400_000);
          const cycleIndex = (Math.floor(daysElapsed / interval) + Number(assign.startOffsetIndex || 0)) % sequence.length;
          const targetShiftId = working ? sequence[cycleIndex] : offShift.id;
          const slotStatus = working ? "assigned" : "weekly_off";

          await tx.shiftRoster.upsert({
            where: {
              tenantId_employeeId_rosterDate: {
                tenantId,
                employeeId: assign.employeeId,
                rosterDate: dayDate,
              },
            },
            create: {
              tenantId,
              employeeId: assign.employeeId,
              shiftId: targetShiftId,
              rotationPatternId: pattern.id,
              rosterDate: dayDate,
              status: slotStatus,
            },
            update: {
              shiftId: targetShiftId,
              rotationPatternId: pattern.id,
              status: slotStatus,
            },
          });
          generatedCount++;
        }
      }

      await tx.shiftRotationPattern.update({
        where: { id: pattern.id },
        data: { lastGeneratedUntil: endUtc },
      });
    });

    return res.json({
      success: true,
      patternId: pattern.id,
      generatedCount,
      employeesProcessed: activeAssignments.length,
      startDate: startUtc.toISOString().slice(0, 10),
      endDate: endUtc.toISOString().slice(0, 10),
    });
  } catch (err: any) {
    if (err instanceof MonthLockedError || err?.code === "PERIOD_LOCKED") {
      return res.status(423).json({ error: err.message, code: "PERIOD_LOCKED" });
    }
    return res.status(500).json({ error: err.message || "Failed to generate rotated rosters." });
  }
});

