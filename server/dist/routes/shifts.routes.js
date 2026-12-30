"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shiftsRouter = void 0;
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const tenant_1 = require("../lib/tenant");
const audit_service_1 = require("../services/audit.service");
const shift_schema_1 = require("../schemas/shift.schema");
const pagination_1 = require("../lib/pagination");
exports.shiftsRouter = (0, express_1.Router)();
exports.shiftsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
const SHIFT_ADMIN_PERMS = [
    "hrm.shifts.manage",
    "hrm.shifts.manage_all",
    "hrm.attendance.manage",
    "hrm.attendances.manage_all",
    "shifts.manage",
];
const SHIFT_MANAGER_ROLES = ["manager", "operations_manager", "shift_manager"];
const requireShiftAdmin = (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: SHIFT_ADMIN_PERMS,
    allowedRoles: SHIFT_MANAGER_ROLES,
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required for shift management.",
});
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
};
async function resolveShiftEmployeeId(tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    if (!userId)
        return null;
    const emp = await prisma_1.prisma.employee.findFirst({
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
exports.shiftsRouter.get("/", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const shifts = await prisma_1.prisma.shiftDefinition.findMany({
            where: { tenantId },
            orderBy: { createdAt: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(shifts);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list shifts." });
    }
});
// POST /api/shifts (Create shift definition)
exports.shiftsRouter.post("/", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const parsed = shift_schema_1.createShiftSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                error: "VALIDATION_FAILED",
                details: parsed.error.format(),
                message: parsed.error.issues[0]?.message || "Validation failed for shift creation.",
            });
        }
        const { name, code, startTime, endTime, breakMinutes, allowance, isOvertimeEligible, color } = parsed.data;
        const shift = await prisma_1.prisma.shiftDefinition.create({
            data: {
                tenantId,
                name,
                code: String(code).toUpperCase().trim(),
                startTime: startTime || "09:30",
                endTime: endTime || "18:30",
                breakMinutes: breakMinutes ? Number(breakMinutes) : 60,
                allowance: allowance ? Number(allowance) : 0,
                isOvertimeEligible: isOvertimeEligible !== undefined ? Boolean(isOvertimeEligible) : true,
                color: color || "blue",
            },
        });
        return res.status(201).json(shift);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create shift definition." });
    }
});
// PUT /api/shifts/:id (Update shift definition)
exports.shiftsRouter.put("/:id", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Shift definition not found." });
        }
        const parsed = shift_schema_1.updateShiftSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                error: "VALIDATION_FAILED",
                details: parsed.error.format(),
                message: parsed.error.issues[0]?.message || "Validation failed for shift update.",
            });
        }
        const { name, code, startTime, endTime, breakMinutes, allowance, isOvertimeEligible, color } = parsed.data;
        const updated = await prisma_1.prisma.shiftDefinition.update({
            where: { id },
            data: {
                ...(name && { name }),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update shift definition." });
    }
});
// DELETE /api/shifts/:id (Delete shift definition)
exports.shiftsRouter.delete("/:id", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user?.tenantId;
        const existing = await prisma_1.prisma.shiftDefinition.findUnique({ where: { id } });
        if (!existing || (tenantId && existing.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Shift definition not found." });
        }
        // Check if shift is currently assigned to rosters
        const rosterCount = await prisma_1.prisma.shiftRoster.count({ where: { shiftId: id } });
        if (rosterCount > 0) {
            return res.status(400).json({
                error: `Cannot delete shift: It is currently assigned to ${rosterCount} roster schedules. Reassign them first.`,
            });
        }
        await prisma_1.prisma.shiftDefinition.delete({ where: { id } });
        return res.json({ success: true, message: "Shift definition deleted." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete shift definition." });
    }
});
// GET /api/shifts/roster (Get weekly or monthly roster matrix)
exports.shiftsRouter.get("/roster", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { startDate, endDate, departmentId } = req.query;
        const start = startDate ? new Date(String(startDate)) : new Date(Date.now() - 7 * 24 * 3600 * 1000);
        const end = endDate ? new Date(String(endDate)) : new Date(Date.now() + 14 * 24 * 3600 * 1000);
        const empWhere = { tenantId, status: "active" };
        if (!(0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
            const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
            if (!callerEmpId)
                return res.json([]);
            empWhere.id = callerEmpId;
        }
        else if (departmentId && departmentId !== "all") {
            empWhere.departmentId = String(departmentId);
        }
        const employees = await prisma_1.prisma.employee.findMany({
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
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(employees);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch roster schedule." });
    }
});
// POST /api/shifts/roster/assign (Assign shift for single day)
exports.shiftsRouter.post("/roster/assign", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { employeeId, shiftId, rosterDate, notes } = req.body;
        if (!employeeId || !shiftId || !rosterDate) {
            return res.status(400).json({ error: "Employee, shift, and roster date are required." });
        }
        const date = new Date(rosterDate);
        if (String(shiftId).toLowerCase() === "off") {
            await prisma_1.prisma.shiftRoster.deleteMany({
                where: {
                    tenantId,
                    employeeId: String(employeeId),
                    rosterDate: date,
                },
            });
            return res.json({ success: true, unassigned: true, employeeId, rosterDate });
        }
        const roster = await prisma_1.prisma.shiftRoster.upsert({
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
                notes: notes || null,
                status: "assigned",
            },
            update: {
                shiftId,
                notes: notes || null,
                status: "assigned",
            },
            include: {
                shift: true,
                employee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
            },
        });
        return res.json(roster);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to assign shift." });
    }
});
// POST /api/shifts/roster/bulk-assign (Auto-assign shift pattern for date range — PARTIAL-002 Hardened)
exports.shiftsRouter.post("/roster/bulk-assign", auth_1.requireAuth, (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: SHIFT_ADMIN_PERMS,
    allowedRoles: SHIFT_MANAGER_ROLES,
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to bulk-assign shift rosters.",
}), async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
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
        const primaryShift = await prisma_1.prisma.shiftDefinition.findFirst({
            where: { id: String(shiftId), tenantId },
            select: { id: true },
        });
        if (!primaryShift) {
            return res.status(404).json({ error: "Shift definition not found in this workspace.", code: "SHIFT_NOT_FOUND" });
        }
        // Validate employeeIds belong to this tenant (prevents cross-tenant assignment & partial FK crash)
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /roster/bulk-assign (employee) requires complete scoped set for transactional/business integrity
        const validEmployees = await prisma_1.prisma.employee.findMany({
            where: { tenantId, id: { in: uniqueEmpIds } },
            select: { id: true },
        });
        const validEmpIds = validEmployees.map((e) => e.id);
        const validSet = new Set(validEmpIds);
        const failedItems = uniqueEmpIds
            .filter((id) => !validSet.has(id))
            .map((employeeId) => ({ employeeId, reason: "Employee not found in this workspace." }));
        if (validEmpIds.length === 0) {
            return res.status(404).json({
                success: false,
                error: "No valid workspace employees found for shift assignment.",
                code: "NO_VALID_EMPLOYEES",
                failedCount: failedItems.length,
                failedItems,
            });
        }
        // Get off shift definition (fallback to OFF)
        let offShift = offShiftId ? String(offShiftId) : undefined;
        if (offShift) {
            const validOff = await prisma_1.prisma.shiftDefinition.findFirst({ where: { id: offShift, tenantId }, select: { id: true } });
            if (!validOff)
                offShift = undefined;
        }
        if (includeWeekendOff && !offShift) {
            const defOff = await prisma_1.prisma.shiftDefinition.findFirst({
                where: { tenantId, code: "OFF" },
            });
            offShift = defOff?.id || primaryShift.id;
        }
        let createdCount = 0;
        await prisma_1.prisma.$transaction(async (tx) => {
            for (const empId of validEmpIds) {
                for (let i = 0; i < totalDays; i++) {
                    const currentDay = new Date(start);
                    currentDay.setDate(start.getDate() + i);
                    const dayOfWeek = currentDay.getDay(); // 0 = Sun, 6 = Sat
                    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                    const targetShiftId = includeWeekendOff && isWeekend && offShift ? offShift : primaryShift.id;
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
                            status: "assigned",
                        },
                        update: {
                            shiftId: targetShiftId,
                            status: "assigned",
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
    }
    catch (err) {
        console.error("[bulk-assign] error:", err);
        return res.status(500).json({ error: "Failed to bulk assign roster." });
    }
});
// GET /api/shifts/swaps (List shift swap requests)
exports.shiftsRouter.get("/swaps", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { status } = req.query;
        const where = { tenantId };
        if (!(0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
            const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
            if (!callerEmpId)
                return res.json([]);
            where.OR = [{ requesterEmployeeId: callerEmpId }, { targetEmployeeId: callerEmpId }];
        }
        if (status && status !== "all") {
            where.status = String(status);
        }
        const swaps = await prisma_1.prisma.shiftSwapRequest.findMany({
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
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json(swaps);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list shift swaps." });
    }
});
// POST /api/shifts/swaps (Create shift swap request)
exports.shiftsRouter.post("/swaps", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { requesterEmployeeId, targetEmployeeId, shiftDate, reason } = req.body;
        const isAdmin = (0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES);
        const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
        const effectiveRequesterId = isAdmin ? String(requesterEmployeeId || callerEmpId || "") : callerEmpId;
        if (!effectiveRequesterId || !targetEmployeeId || !shiftDate || !reason) {
            return res.status(400).json({ error: "Requester, target peer, date, and reason are required." });
        }
        if (effectiveRequesterId === targetEmployeeId) {
            return res.status(400).json({ error: "Cannot request a shift swap with yourself." });
        }
        const swap = await prisma_1.prisma.shiftSwapRequest.create({
            data: {
                tenantId,
                requesterEmployeeId: effectiveRequesterId,
                targetEmployeeId,
                shiftDate: new Date(shiftDate),
                reason,
                status: "pending_peer",
            },
            include: {
                requesterEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
                targetEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
            },
        });
        return res.status(201).json(swap);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create swap request." });
    }
});
// PUT /api/shifts/swaps/:id/peer-action (Peer accepts or declines swap)
exports.shiftsRouter.put("/swaps/:id/peer-action", auth_1.requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { action } = req.body; // accept or decline
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        if (action !== "accept" && action !== "decline") {
            return res.status(400).json({ error: "Valid action ('accept' or 'decline') is required." });
        }
        const swap = await prisma_1.prisma.shiftSwapRequest.findUnique({ where: { id } });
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
        if (!(0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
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
        const updated = await prisma_1.prisma.shiftSwapRequest.update({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to process peer action." });
    }
});
// Handler for Shift Swap Manager Decision (Approve or Reject)
async function handleShiftSwapManagerAction(req, res) {
    try {
        const { id } = req.params;
        const { action, managerNotes } = req.body; // approve or reject
        const tenantId = req.user?.tenantId;
        const swap = await prisma_1.prisma.shiftSwapRequest.findUnique({
            where: { id },
            include: {
                requesterEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
                targetEmployee: { select: SAFE_SHIFT_EMPLOYEE_SELECT },
            },
        });
        if (!swap || (tenantId && swap.tenantId !== tenantId)) {
            return res.status(404).json({ error: "Swap request not found." });
        }
        if (action === "reject") {
            const rejected = await prisma_1.prisma.shiftSwapRequest.update({
                where: { id },
                data: {
                    status: "rejected",
                    managerNotes: managerNotes || "Rejected by Manager",
                },
            });
            return res.json({ success: true, message: "Shift swap rejected by manager.", swap: rejected });
        }
        // Execute atomic shift swap in database!
        await prisma_1.prisma.$transaction(async (tx) => {
            // Find both rosters on that date
            const requesterRoster = await tx.shiftRoster.findUnique({
                where: {
                    tenantId_employeeId_rosterDate: {
                        tenantId: swap.tenantId,
                        employeeId: swap.requesterEmployeeId,
                        rosterDate: swap.shiftDate,
                    },
                },
            });
            const targetRoster = await tx.shiftRoster.findUnique({
                where: {
                    tenantId_employeeId_rosterDate: {
                        tenantId: swap.tenantId,
                        employeeId: swap.targetEmployeeId,
                        rosterDate: swap.shiftDate,
                    },
                },
            });
            if (requesterRoster && targetRoster) {
                // Swap their shiftIds
                await tx.shiftRoster.update({
                    where: { id: requesterRoster.id },
                    data: { shiftId: targetRoster.shiftId, status: "swapped" },
                });
                await tx.shiftRoster.update({
                    where: { id: targetRoster.id },
                    data: { shiftId: requesterRoster.shiftId, status: "swapped" },
                });
            }
            await tx.shiftSwapRequest.update({
                where: { id },
                data: {
                    status: "approved",
                    managerNotes: managerNotes || "Approved by Manager",
                    approvedAt: new Date(),
                },
            });
        });
        return res.json({
            success: true,
            message: `Shift swap approved and executed between ${swap.requesterEmployee.firstName} and ${swap.targetEmployee.firstName}!`,
            swapId: id,
        });
    }
    catch (err) {
        console.error("[manager-action] error:", err);
        return res.status(500).json({ error: err.message || "Failed to process manager action." });
    }
}
// PUT /api/shifts/swaps/:id/manager-action (Manager approves and executes swap)
exports.shiftsRouter.put("/swaps/:id/manager-action", auth_1.requireAuth, requireShiftAdmin, handleShiftSwapManagerAction);
// PUT & POST /api/shifts/swaps/:id/approve (FN-017 Canonical Route Alias)
exports.shiftsRouter.put("/swaps/:id/approve", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    req.body = { ...req.body, action: "approve" };
    return handleShiftSwapManagerAction(req, res);
});
exports.shiftsRouter.post("/swaps/:id/approve", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    req.body = { ...req.body, action: "approve" };
    return handleShiftSwapManagerAction(req, res);
});
// PUT & POST /api/shifts/swaps/:id/reject (Canonical Rejection Route Alias)
exports.shiftsRouter.put("/swaps/:id/reject", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    req.body = { ...req.body, action: "reject" };
    return handleShiftSwapManagerAction(req, res);
});
exports.shiftsRouter.post("/swaps/:id/reject", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    req.body = { ...req.body, action: "reject" };
    return handleShiftSwapManagerAction(req, res);
});
// DELETE /api/shifts/swaps/:id (M-P1-28: Audited cancel/delete for HR/Admin or requester while pending_peer)
exports.shiftsRouter.delete("/swaps/:id", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { id } = req.params;
        const existing = await prisma_1.prisma.shiftSwapRequest.findFirst({
            where: { id, tenantId },
        });
        if (!existing) {
            return res.status(404).json({ error: "Shift swap request not found." });
        }
        const isAdminOrHr = (0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES);
        const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
        const isOwnPending = Boolean(callerEmpId && existing.requesterEmployeeId === callerEmpId) &&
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
        await prisma_1.prisma.shiftSwapRequest.delete({ where: { id: existing.id } });
        await audit_service_1.AuditService.logMutation({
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
        }).catch(() => { });
        return res.json({
            success: true,
            deletedId: existing.id,
            message: "Shift swap request deleted successfully.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete shift swap request." });
    }
});
// POST /api/shifts/reconcile (Roster-to-Attendance Auto-Reconciliation)
exports.shiftsRouter.post("/reconcile", auth_1.requireAuth, requireShiftAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { date, startDate, endDate, departmentId } = req.body;
        const start = startDate ? new Date(startDate) : (date ? new Date(date) : new Date(Date.now() - 24 * 3600 * 1000));
        const end = endDate ? new Date(endDate) : (date ? new Date(date) : new Date());
        const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
        const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
        const empWhere = { tenantId, status: "active" };
        if (!(0, hr_rbac_middleware_1.isHrOrAdminUser)(req, SHIFT_ADMIN_PERMS, SHIFT_MANAGER_ROLES)) {
            const callerEmpId = await resolveShiftEmployeeId(tenantId, req);
            if (!callerEmpId)
                return res.json([]);
            empWhere.id = callerEmpId;
        }
        else if (departmentId && departmentId !== "all") {
            empWhere.departmentId = String(departmentId);
        }
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (employee) totals
        const employees = await prisma_1.prisma.employee.findMany({
            where: empWhere,
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
        });
        let totalEvaluated = 0;
        let markedAbsent = 0;
        let markedOnLeave = 0;
        let markedLate = 0;
        let alreadyPresent = 0;
        const cur = new Date(startDay);
        while (cur <= endDay) {
            const targetDate = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate());
            for (const emp of employees) {
                totalEvaluated++;
                const att = await prisma_1.prisma.attendance.findUnique({
                    where: {
                        tenantId_employeeId_date: {
                            tenantId,
                            employeeId: emp.id,
                            date: targetDate,
                        },
                    },
                });
                const approvedLeave = await prisma_1.prisma.leaveRequest.findFirst({
                    where: {
                        tenantId,
                        employeeId: emp.id,
                        status: "approved",
                        startDate: { lte: targetDate },
                        endDate: { gte: targetDate },
                    },
                    include: { leaveType: true },
                });
                if (approvedLeave) {
                    if (!att || att.status !== "on_leave") {
                        await prisma_1.prisma.attendance.upsert({
                            where: {
                                tenantId_employeeId_date: { tenantId, employeeId: emp.id, date: targetDate },
                            },
                            update: { status: "on_leave", notes: `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}` },
                            create: {
                                tenantId,
                                employeeId: emp.id,
                                date: targetDate,
                                status: "on_leave",
                                notes: `Approved Leave: ${approvedLeave.leaveType?.name || "Leave"}`,
                            },
                        });
                        markedOnLeave++;
                    }
                    continue;
                }
                const roster = await prisma_1.prisma.shiftRoster.findUnique({
                    where: {
                        tenantId_employeeId_rosterDate: {
                            tenantId,
                            employeeId: emp.id,
                            rosterDate: targetDate,
                        },
                    },
                    include: { shift: true },
                });
                const isScheduledOff = roster?.shift?.code === "OFF";
                if (att && att.checkIn) {
                    if (roster && roster.shift && roster.shift.startTime && roster.shift.startTime !== "00:00") {
                        const [shH, shM] = roster.shift.startTime.split(":").map(Number);
                        const shiftStart = new Date(targetDate);
                        shiftStart.setHours(shH, shM, 0, 0);
                        const graceThreshold = new Date(shiftStart.getTime() + 15 * 60 * 1000);
                        if (new Date(att.checkIn) > graceThreshold && att.status === "present") {
                            await prisma_1.prisma.attendance.update({
                                where: { id: att.id },
                                data: { status: "late", notes: `Auto-reconciled: Checked in past 15-min shift grace period.` },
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
                if (!att && !isScheduledOff) {
                    const isPastDate = targetDate.getTime() < new Date(new Date().setHours(0, 0, 0, 0)).getTime();
                    if (isPastDate) {
                        await prisma_1.prisma.attendance.create({
                            data: {
                                tenantId,
                                employeeId: emp.id,
                                date: targetDate,
                                status: "absent",
                                notes: `Auto-reconciled: No punch recorded for scheduled ${roster?.shift?.name || "Shift"}.`,
                            },
                        });
                        markedAbsent++;
                    }
                }
            }
            cur.setDate(cur.getDate() + 1);
        }
        return res.json({
            success: true,
            message: `Shift roster auto-reconciliation complete for ${employees.length} employees.`,
            metrics: {
                totalEvaluated,
                markedAbsent,
                markedOnLeave,
                markedLate,
                alreadyPresent,
            },
        });
    }
    catch (err) {
        console.error("Shifts reconcile error:", err);
        return res.status(500).json({ error: err.message || "Failed to reconcile shifts with attendance." });
    }
});
