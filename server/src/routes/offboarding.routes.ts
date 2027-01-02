import { Router, Response } from "express";
import crypto from "crypto";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import { parsePaginationParams, formatPaginatedResponse } from "../lib/pagination";
import { RelievingLetterService } from "../services/relieving-letter.service";
import { revokeAllSessions } from "../services/device-session.service";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { NotificationService } from "../services/notification.service";
import { dispatchLifecycleProvisioningEvent } from "../services/supergroups.service";

export const offboardingRouter = Router();

// Enforce Auth, Tenant Context, and HR/Manager/Admin RBAC on all Offboarding routes
offboardingRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrOrAdmin({
    allowedPermissions: ["hrm.lifecycle", "hrm.offboarding", "offboarding.manage"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required for offboarding management.",
  })
);

const DEFAULT_CHECKLIST_TEMPLATE = [
  { department: "IT", title: "Recover company laptop, monitors, and security keys" },
  { department: "IT", title: "Revoke Google Workspace, GitHub, VPN, and SSO credentials" },
  { department: "Finance", title: "Audit pending expense reimbursements and travel advances" },
  { department: "Finance", title: "Calculate final earned salary, leave encashment, and statutory gratuity" },
  { department: "HR", title: "Conduct formal confidential exit interview & record handover notes" },
  { department: "Admin", title: "Collect physical office badge, parking pass, and cabinet keys" },
];

// GET /api/offboarding/exits (List all employee exit records)
offboardingRouter.get("/exits", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { status, departmentId, search, exitType } = req.query;

    const where: any = { tenantId };
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (exitType && exitType !== "all") {
      where.exitType = String(exitType);
    }
    if (departmentId && departmentId !== "all") {
      where.employee = { departmentId: String(departmentId) };
    }
    if (search) {
      where.OR = [
        { exitCode: { contains: String(search), mode: "insensitive" } },
        { relievingLetterCode: { contains: String(search), mode: "insensitive" } },
        { reason: { contains: String(search), mode: "insensitive" } },
        { employee: { firstName: { contains: String(search), mode: "insensitive" } } },
        { employee: { lastName: { contains: String(search), mode: "insensitive" } } },
      ];
    }

    const pagination = parsePaginationParams(req, "createdAt", 20);

    const [total, exits] = await Promise.all([
      prisma.employeeExit.count({ where }),
      prisma.employeeExit.findMany({
        where,
        include: {
          employee: {
            include: { department: true },
          },
          checklists: {
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(exits, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(exits);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list offboarding records." });
  }
});

// POST /api/offboarding/exits (Initiate Employee Exit)
offboardingRouter.post("/exits", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const {
      employeeId,
      resignationDate,
      lastWorkingDay,
      reason,
      exitType,
      noticePeriodDays,
      fnfSettlementAmount,
    } = req.body;

    if (!employeeId || !reason) {
      return res.status(400).json({ error: "Employee and exit reason are required." });
    }

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const emp =
      typeof (prisma as any).employee?.findFirst === "function"
        ? await prisma.employee.findFirst({ where: { id: employeeId, tenantId } })
        : await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp || emp.tenantId !== tenantId) {
      return res.status(404).json({ error: "Employee not found." });
    }

    // P4-HR01-010: Guard against duplicate active exit cases for the same employee
    if (typeof (prisma as any).employeeExit?.findFirst === "function") {
      const existingActive = await prisma.employeeExit.findFirst({
        where: {
          tenantId,
          employeeId,
          status: { notIn: ["rejected", "withdrawn", "cancelled"] },
        },
        select: { id: true, exitCode: true, status: true },
      });
      if (existingActive) {
        return res.status(409).json({
          error: `An active or completed exit case (${existingActive.exitCode}) already exists for this employee.`,
          code: "ACTIVE_EXIT_EXISTS",
          existingExitId: existingActive.id,
        });
      }
    }

    const resDate = resignationDate ? new Date(resignationDate) : new Date();
    const lwdDate = lastWorkingDay ? new Date(lastWorkingDay) : new Date(resDate.getTime() + (Number(noticePeriodDays) || 60) * 24 * 3600 * 1000);
    if (Number.isNaN(resDate.getTime()) || Number.isNaN(lwdDate.getTime())) {
      return res.status(400).json({ error: "Invalid resignationDate or lastWorkingDay date format." });
    }
    const resDayStart = new Date(resDate);
    resDayStart.setUTCHours(0, 0, 0, 0);
    const lwdDayStart = new Date(lwdDate);
    lwdDayStart.setUTCHours(0, 0, 0, 0);
    if (lwdDayStart < resDayStart) {
      return res.status(400).json({
        error: "Last working day cannot be earlier than the resignation date.",
        code: "INVALID_EXIT_DATES",
      });
    }

    // P4-HR01-010: Collision-safe exit code (crypto hex instead of 4-digit Math.random)
    const exitCode = `EXIT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const exit = await prisma.employeeExit.create({
      data: {
        tenantId,
        employeeId,
        exitCode,
        resignationDate: resDate,
        lastWorkingDay: lwdDate,
        reason,
        exitType: exitType || "resignation",
        noticePeriodDays: noticePeriodDays ? Number(noticePeriodDays) : 60,
        fnfSettlementAmount: fnfSettlementAmount ? Number(fnfSettlementAmount) : 0,
        status: "serving_notice",
        checklists: {
          create: DEFAULT_CHECKLIST_TEMPLATE.map((item) => ({
            department: item.department,
            title: item.title,
            isCompleted: false,
          })),
        },
      },
      include: {
        employee: { include: { department: true } },
        checklists: true,
      },
    });

    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    if (typeof (prisma as any).employeeEvent?.create === "function") {
      await (prisma as any).employeeEvent
        .create({
          data: {
            tenantId,
            employeeId,
            eventType: "EXIT_INITIATED",
            effectiveDate: resDate,
            newState: { exitCode, exitType: exitType || "resignation", lastWorkingDay: lwdDate.toISOString(), status: "serving_notice" },
            changedFields: ["status"],
            actorId,
            source: "offboarding",
            reason,
            referenceId: exit.id,
          },
        })
        .catch(() => {});
    }
    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "OFFBOARDING_EXIT_INITIATED",
      entityType: "EmployeeExit",
      entityId: exit.id,
      newState: { exitCode, employeeId, exitType: exitType || "resignation", lastWorkingDay: lwdDate.toISOString() },
    }).catch(() => {});
    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "offboarding.initiated",
      entityType: "EmployeeExit",
      entityId: exit.id,
      actorId,
      payload: { exitId: exit.id, exitCode, employeeId, lastWorkingDay: lwdDate.toISOString() },
    }).catch(() => {});
    if (emp.userId) {
      await NotificationService.createNotification({
        tenantId,
        userId: emp.userId,
        title: `Offboarding Initiated (${exitCode})`,
        message: `Your offboarding case ${exitCode} has been initiated with last working day ${lwdDate.toISOString().slice(0, 10)}.`,
        type: "OFFBOARDING_INITIATED",
        actionUrl: "/me/lifecycle/exit",
        metadata: { exitId: exit.id, exitCode },
      }).catch(() => {});
    }

    return res.status(201).json(exit);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to initiate offboarding." });
  }
});

// GET /api/offboarding/exits/:id (Exit details + checklist)
offboardingRouter.get("/exits/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const exitInclude = {
      employee: { include: { department: true } },
      checklists: { orderBy: { createdAt: "asc" as const } },
    };
    const exit =
      typeof (prisma as any).employeeExit?.findFirst === "function"
        ? await prisma.employeeExit.findFirst({ where: { id, tenantId }, include: exitInclude })
        : await prisma.employeeExit.findUnique({ where: { id }, include: exitInclude });

    if (!exit || exit.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    return res.json(exit);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch exit details." });
  }
});

// PUT /api/offboarding/exits/:id (Update Exit Record)
offboardingRouter.put("/exits/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const { resignationDate, lastWorkingDay, reason, exitType, noticePeriodDays } = req.body;

    const existing =
      typeof (prisma as any).employeeExit?.findFirst === "function"
        ? await prisma.employeeExit.findFirst({ where: { id, tenantId } })
        : await prisma.employeeExit.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    const updated = await prisma.employeeExit.update({
      where: { id },
      data: {
        ...(resignationDate ? { resignationDate: new Date(resignationDate) } : {}),
        ...(lastWorkingDay ? { lastWorkingDay: new Date(lastWorkingDay) } : {}),
        ...(reason !== undefined ? { reason } : {}),
        ...(exitType ? { exitType } : {}),
        ...(noticePeriodDays !== undefined ? { noticePeriodDays: Number(noticePeriodDays) } : {}),
      },
      include: {
        employee: { include: { department: true } },
        checklists: true,
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update exit record." });
  }
});

// PUT /api/offboarding/exits/:id/clearance (Update Department Clearance)
offboardingRouter.put("/exits/:id/clearance", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { department, isCleared, notes } = req.body; // department: "IT" | "Finance" | "HR" | "Admin"
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).employeeExit?.findFirst === "function"
        ? await prisma.employeeExit.findFirst({ where: { id, tenantId } })
        : await prisma.employeeExit.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    const dataToUpdate: any = {};
    const now = isCleared ? new Date() : null;

    if (department === "IT") {
      if (isCleared) {
        // @bounded-exception: mutation-batch-or-cascade — Internal PUT /exits/:id/clearance (asset) requires complete scoped set for transactional/business integrity
        const [unreturnedAssets, unreturnedAssignments] = await Promise.all([
          prisma.asset.findMany({
            where: {
              tenantId: existing.tenantId,
              assignedEmployeeId: existing.employeeId,
              status: { in: ["assigned", "active", "issued"] },
            },
          }),
          prisma.assetAssignment.findMany({
            where: {
              employeeId: existing.employeeId,
              returnedAt: null,
              status: { in: ["active", "assigned", "issued"] },
              asset: { tenantId: existing.tenantId },
            },
            include: { asset: { select: { id: true, name: true, assetTag: true } } },
          }),
        ]);

        const seenAssetIds = new Set<string>();
        const unreturnedLabels: string[] = [];
        for (const a of unreturnedAssets as any[]) {
          if (!seenAssetIds.has(a.id)) {
            seenAssetIds.add(a.id);
            unreturnedLabels.push(`${a.name} (${a.assetTag})`);
          }
        }
        for (const asg of unreturnedAssignments as any[]) {
          const aid = asg.asset?.id || asg.assetId;
          if (aid && !seenAssetIds.has(aid)) {
            seenAssetIds.add(aid);
            unreturnedLabels.push(
              asg.asset ? `${asg.asset.name} (${asg.asset.assetTag})` : `Asset #${aid}`
            );
          }
        }

        if (unreturnedLabels.length > 0) {
          return res.status(400).json({
            error: `IT Clearance blocked: Employee currently holds ${unreturnedLabels.length} unreturned company asset(s) [${unreturnedLabels.join(", ")}]. Mark assets returned before approving IT clearance.`,
          });
        }
      }

      dataToUpdate.itClearance = Boolean(isCleared);
      dataToUpdate.itNotes = notes || existing.itNotes;
      dataToUpdate.itClearedAt = now;
    } else if (department === "Finance") {
      dataToUpdate.financeClearance = Boolean(isCleared);
      dataToUpdate.financeNotes = notes || existing.financeNotes;
      dataToUpdate.financeClearedAt = now;
    } else if (department === "HR") {
      dataToUpdate.hrClearance = Boolean(isCleared);
      dataToUpdate.hrNotes = notes || existing.hrNotes;
      dataToUpdate.hrClearedAt = now;
    } else if (department === "Admin") {
      dataToUpdate.adminClearance = Boolean(isCleared);
      dataToUpdate.adminNotes = notes || existing.adminNotes;
      dataToUpdate.adminClearedAt = now;
    }

    // Check if all clearances are complete
    const finalIT = department === "IT" ? isCleared : existing.itClearance;
    const finalFinance = department === "Finance" ? isCleared : existing.financeClearance;
    const finalHR = department === "HR" ? isCleared : existing.hrClearance;
    const finalAdmin = department === "Admin" ? isCleared : existing.adminClearance;

    if (finalIT && finalFinance && finalHR && finalAdmin && existing.status === "serving_notice") {
      dataToUpdate.status = "clearance_pending";
    }

    const updated = await prisma.employeeExit.update({
      where: { id },
      data: dataToUpdate,
      include: {
        employee: { include: { department: true } },
        checklists: true,
      },
    });

    return res.json({
      success: true,
      message: `${department} clearance ${isCleared ? "approved" : "revoked"}!`,
      exit: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update clearance." });
  }
});

// PUT /api/offboarding/exits/:id/checklist/:itemId (Toggle Checklist Item)
offboardingRouter.put("/exits/:id/checklist/:itemId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id, itemId } = req.params;
    const { isCompleted } = req.body;
    const tenantId = req.user?.tenantId;
    const userName = req.user?.email || "Manager";

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const existingItem = await prisma.exitChecklistItem.findUnique({
      where: { id: itemId },
      include: { exit: { select: { id: true, tenantId: true } } },
    });
    if (!existingItem || existingItem.exitId !== id || existingItem.exit?.tenantId !== tenantId) {
      return res.status(404).json({ error: "Checklist item not found." });
    }

    const updated = await prisma.exitChecklistItem.update({
      where: { id: itemId },
      data: {
        isCompleted: Boolean(isCompleted),
        completedBy: isCompleted ? userName : null,
        completedAt: isCompleted ? new Date() : null,
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update checklist item." });
  }
});

// POST /api/offboarding/exits/:id/settle-fnf & /api/offboarding/exits/:id/settle (1-Click Full & Final Settlement & Relieving - FN-057)
const handleFnfSettlement = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { fnfSettlementAmount, exitInterviewNotes, adminOverride, overrideReason } = req.body || {};
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }
    const exit =
      typeof (prisma as any).employeeExit?.findFirst === "function"
        ? await prisma.employeeExit.findFirst({ where: { id, tenantId }, include: { employee: true } })
        : await prisma.employeeExit.findUnique({ where: { id }, include: { employee: true } });

    if (!exit || exit.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    // P4-HR01-003: Idempotency guard — block re-settling an already completed/paid exit
    if (
      String(exit.status || "").toLowerCase() === "completed" ||
      String(exit.fnfSettlementStatus || "").toLowerCase() === "paid" ||
      Boolean(exit.fnfSettledAt)
    ) {
      return res.status(409).json({
        error: "Full & Final settlement has already been completed for this exit record.",
        code: "FNF_ALREADY_SETTLED",
      });
    }

    // FIX-015: Enforce all 4 clearances + zero unreturned assets unless explicit Admin override with reason
    const pendingClearances: string[] = [];
    if (!exit.itClearance) pendingClearances.push("itClearance");
    if (!exit.financeClearance) pendingClearances.push("financeClearance");
    if (!exit.hrClearance) pendingClearances.push("hrClearance");
    if (!exit.adminClearance) pendingClearances.push("adminClearance");

    const unreturnedAssignmentsCount = await prisma.assetAssignment.count({
      where: {
        employeeId: exit.employeeId,
        returnedAt: null,
        status: { in: ["active", "assigned", "issued"] },
        asset: { tenantId: exit.tenantId },
      },
    });
    const unreturnedDirectAssetsCount =
      typeof (prisma as any).asset?.count === "function"
        ? await prisma.asset.count({
            where: {
              tenantId: exit.tenantId,
              assignedEmployeeId: exit.employeeId,
              status: { in: ["assigned", "active", "issued"] },
            },
          })
        : 0;
    const unreturnedAssetsCount = Math.max(unreturnedAssignmentsCount, unreturnedDirectAssetsCount);

    const callerRoles = Array.isArray(req.user?.roles)
      ? req.user!.roles.map((r: string) => String(r).toLowerCase())
      : [];
    const canAdminOverride = callerRoles.some((r) =>
      ["super_admin", "admin", "tenant_admin", "workspace_admin", "company_admin", "owner", "hr_admin"].includes(r)
    );
    const hasValidOverride =
      Boolean(adminOverride) &&
      canAdminOverride &&
      typeof overrideReason === "string" &&
      overrideReason.trim().length >= 10;

    if ((pendingClearances.length > 0 || unreturnedAssetsCount > 0) && !hasValidOverride) {
      return res.status(409).json({
        error: "Cannot settle Full & Final until all department clearances are complete and assigned assets are returned (or an admin override with reason ≥10 chars is provided).",
        code: "OFFB_CLEARANCES_INCOMPLETE",
        pendingClearances,
        unreturnedAssetsCount,
      });
    }

    // Auto-generate Relieving Letter Code (e.g. REL-7482)
    const randomRelCode = Math.floor(1000 + Math.random() * 9000);
    const relievingLetterCode = exit.relievingLetterCode || `REL-${randomRelCode}`;
    const settledAmount = fnfSettlementAmount !== undefined ? Number(fnfSettlementAmount) : Number(exit.fnfSettlementAmount || 0);
    const overrideNote = hasValidOverride
      ? `\n[ADMIN OVERRIDE by ${req.user?.email || req.user?.userId} at ${new Date().toISOString()}]: ${String(overrideReason).trim()}`
      : "";

    // Execute atomic transaction: Update exit status, create FnfSettlement row, and mark employee terminated
    const result = await prisma.$transaction(async (tx: any) => {
      const updatedExit = await tx.employeeExit.update({
        where: { id },
        data: {
          status: "completed",
          fnfSettlementAmount: settledAmount,
          fnfSettlementStatus: "paid",
          fnfSettledAt: new Date(),
          relievingLetterCode,
          exitInterviewNotes: ((exitInterviewNotes || exit.exitInterviewNotes || "") + overrideNote).trim() || null,
          itClearance: hasValidOverride ? true : exit.itClearance,
          financeClearance: hasValidOverride ? true : exit.financeClearance,
          hrClearance: hasValidOverride ? true : exit.hrClearance,
          adminClearance: hasValidOverride ? true : exit.adminClearance,
        },
        include: {
          employee: { include: { department: true } },
          checklists: true,
        },
      });

      const existingSettlement = await tx.fnfSettlement.findFirst({
        where: { tenantId: exit.tenantId, exitId: exit.id },
        select: { id: true },
      });
      if (!existingSettlement) {
        const empName = [exit.employee?.firstName, exit.employee?.lastName].filter(Boolean).join(" ").trim() || "Employee";
        await tx.fnfSettlement.create({
          data: {
            tenantId: exit.tenantId,
            exitId: exit.id,
            employeeId: exit.employeeId,
            employeeName: empName,
            lastWorkingDay: exit.lastWorkingDay || new Date(),
            resignationReason: exit.reason || null,
            netPayable: settledAmount,
            status: "paid",
            remarks: overrideNote ? overrideNote.trim() : "Settled via offboarding workflow.",
          },
        });
      }

      // Update Employee Status to Inactive / Terminated
      await tx.employee.update({
        where: { id: exit.employeeId },
        data: {
          status: "terminated",
        },
      });

      // P4-HR01-003: Revoke tenant roles & bump permissionVersion atomically on F&F settlement
      const empUserId = exit.employee?.userId;
      if (empUserId) {
        await tx.userRole?.deleteMany?.({ where: { userId: empUserId, tenantId: exit.tenantId } }).catch?.(() => {});
        await tx.userRoleAssignment
          ?.deleteMany?.({ where: { userId: empUserId, tenantId: exit.tenantId } })
          .catch?.(() => {});
        await tx.user
          ?.update?.({ where: { id: empUserId }, data: { permissionVersion: { increment: 1 } } })
          .catch?.(() => {});
      }

      return updatedExit;
    });

    // CA-14 + P4-HR01-003: Immediately revoke active sessions, invalidate auth cache, emit AuditLog/EmployeeEvent/SCIM
    const terminatedUserId = exit.employee?.userId;
    if (terminatedUserId) {
      await revokeAllSessions(terminatedUserId).catch((e: any) => {
        console.warn("[settle-fnf] Session revocation warning:", e?.message);
      });
      invalidateAuthCache(terminatedUserId, exit.tenantId);
    }

    const actorId = req.user?.userId || (req.user as any)?.id || "hr_admin";
    if (typeof (prisma as any).employeeEvent?.create === "function") {
      await (prisma as any).employeeEvent
        .create({
          data: {
            tenantId: exit.tenantId,
            employeeId: exit.employeeId,
            eventType: "FNF_SETTLED",
            effectiveDate: new Date(),
            previousState: { status: exit.status, fnfSettlementStatus: exit.fnfSettlementStatus },
            newState: {
              status: "completed",
              fnfSettlementStatus: "paid",
              fnfSettlementAmount: settledAmount,
              relievingLetterCode,
              forceOverride: hasValidOverride,
            },
            changedFields: ["status", "fnfSettlementStatus", "fnfSettlementAmount"],
            actorId,
            source: "offboarding",
            reason: hasValidOverride ? `FnF settled with override: ${String(overrideReason).trim()}` : "Full & Final settled",
            referenceId: exit.id,
          },
        })
        .catch(() => {});
    }
    await AuditService.logMutation({
      tenantId: exit.tenantId,
      actorId,
      action: "OFFBOARDING_FNF_SETTLED",
      entityType: "EmployeeExit",
      entityId: exit.id,
      newState: {
        status: "completed",
        employeeId: exit.employeeId,
        fnfSettlementAmount: settledAmount,
        relievingLetterCode,
        forceOverride: hasValidOverride,
      },
    }).catch(() => {});
    await dispatchLifecycleProvisioningEvent(exit.tenantId, "employee.exited", {
      ...exit.employee,
      id: exit.employeeId,
      status: "terminated",
    }).catch(() => {});

    // Formal Relieving Letter PDF Generation, Encryption & Storage (FN-057 / GAP-01 / P4-HR06-001 userId handoff)
    let relievingDocument = null;
    try {
      relievingDocument = await RelievingLetterService.generateAndStoreRelievingLetter(
        exit.tenantId,
        result.id,
        req.user?.userId || (req.user as any)?.id
      );
    } catch (docErr: any) {
      console.warn(`[settle-fnf] Warning: Relieving letter PDF auto-generation deferred: ${docErr?.message}`);
    }

    return res.json({
      success: true,
      message: `Full & Final settlement of ₹${result.fnfSettlementAmount} completed for ${result.employee.firstName}! Relieving Letter code ${result.relievingLetterCode} generated.`,
      exit: result,
      relievingDocument,
    });
  } catch (err: any) {
    console.error("[settle-fnf] error:", err);
    return res.status(500).json({ error: err.message || "Failed to settle FnF." });
  }
};

offboardingRouter.post("/exits/:id/settle-fnf", requireAuth, handleFnfSettlement);
offboardingRouter.post("/exits/:id/settle", requireAuth, handleFnfSettlement);

// GET /api/offboarding/exits/:id/relieving-letter (Retrieve or regenerate formal relieving letter metadata)
offboardingRouter.get("/exits/:id/relieving-letter", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const exit = await prisma.employeeExit.findUnique({
      where: { id },
      include: { employee: true },
    });

    if (!exit || exit.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    // Look up existing StoredDocument or CompanyDocument
    const existingCompanyDoc = await prisma.companyDocument.findFirst({
      where: {
        tenantId,
        employeeId: exit.employeeId,
        category: "Exit & Relieving",
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingCompanyDoc) {
      return res.json({
        success: true,
        relievingLetterCode: exit.relievingLetterCode || existingCompanyDoc.documentCode,
        companyDocumentId: existingCompanyDoc.id,
        downloadUrl: existingCompanyDoc.fileUrl,
        fileName: existingCompanyDoc.fileName,
        status: existingCompanyDoc.status,
        issuedAt: existingCompanyDoc.createdAt,
      });
    }

    // If exit is completed or settled, generate and store on-demand (P4-HR06-001 userId handoff)
    if (exit.status === "completed" || exit.fnfSettlementStatus === "paid") {
      const generated = await RelievingLetterService.generateAndStoreRelievingLetter(
        tenantId,
        exit.id,
        req.user?.userId || (req.user as any)?.id
      );
      return res.json({
        success: true,
        ...generated,
      });
    }

    return res.status(400).json({
      error: "Relieving letter cannot be issued until Full & Final settlement is completed.",
      status: exit.status,
    });
  } catch (err: any) {
    console.error("[get-relieving-letter] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch relieving letter." });
  }
});

// DELETE /api/offboarding/exits/:id (Delete exit case)
offboardingRouter.delete("/exits/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(403).json({ error: "Forbidden: Tenant context is required." });
    }

    const existing =
      typeof (prisma as any).employeeExit?.findFirst === "function"
        ? await prisma.employeeExit.findFirst({ where: { id, tenantId } })
        : await prisma.employeeExit.findUnique({ where: { id } });
    if (!existing || existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Exit record not found." });
    }

    if (existing.status === "completed") {
      return res.status(400).json({ error: "Cannot delete an already completed and relieved exit record." });
    }

    await prisma.employeeExit.delete({ where: { id } });
    return res.json({ success: true, message: "Exit record deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete exit record." });
  }
});

// GET /api/offboarding/summary (Aggregate exit metrics)
offboardingRouter.get("/summary", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (employeeExit) totals
    const allExits: any[] = await prisma.employeeExit.findMany({ where: { tenantId } });

    const servingNoticeCount = allExits.filter((e: any) => e.status === "serving_notice").length;
    const clearancePendingCount = allExits.filter((e: any) => e.status === "clearance_pending").length;
    const completedCount = allExits.filter((e: any) => e.status === "completed").length;

    let totalFnfAmount = 0;
    for (const e of allExits) {
      totalFnfAmount += Number(e.fnfSettlementAmount) || 0;
    }

    return res.json({
      totalExits: allExits.length,
      servingNoticeCount,
      clearancePendingCount,
      completedCount,
      totalFnfAmount,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate offboarding summary." });
  }
});
