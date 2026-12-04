import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { getTenantDb } from "../context/tenant-context";
import { LifecycleService } from "../services/lifecycle.service";
import { ProbationService } from "../services/probation.service.js";

export const meLifecycleRouter = Router();

meLifecycleRouter.use(requireAuth, resolveTenantContext);

async function resolveEmployee(req: AuthRequest) {
  const tenantId = req.user?.tenantId!;
  const user = req.user!;
  const userId = user.userId || (user as any).id;
  if (!tenantId || !userId) return null;
  const db = getTenantDb();
  return await db.employee.findFirst({
    where: {
      tenantId,
      userId,
      status: { notIn: ["terminated", "inactive"] },
    },
  });
}

// =========================================================================
// 1. MY AWARDS (ME-LC-01)
// =========================================================================
meLifecycleRouter.get("/awards", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const awards = await db.award.findMany({
      where: { tenantId, employeeId: employee.id },
      include: {
        awardType: true,
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { awardDate: "desc" },
    });
    return res.json(awards);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load awards." });
  }
});

// =========================================================================
// 2. MY PROMOTIONS & CAREER PROGRESSION (ME-LC-02)
// =========================================================================
meLifecycleRouter.get("/promotions", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const promotions = await db.promotionRecord.findMany({
      where: { tenantId, employeeId: employee.id },
      orderBy: { promotionDate: "desc" },
    });
    return res.json(promotions);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load promotions." });
  }
});

// =========================================================================
// 3. MY TRANSFERS (ME-LC-03)
// =========================================================================
meLifecycleRouter.get("/transfers", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const [transfers, branches, departments, designations] = await Promise.all([
      db.employeeTransfer.findMany({
        where: { tenantId, employeeId: employee.id },
        orderBy: { effectiveDate: "desc" },
      }),
      db.branch.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      db.department.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      db.designation.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    ]);

    const branchMap = new Map(branches.map((b: any) => [b.id, b.name]));
    const deptMap = new Map(departments.map((d: any) => [d.id, d.name]));
    const desigMap = new Map(designations.map((d: any) => [d.id, d.name]));

    const enriched = transfers.map((t: any) => ({
      ...t,
      fromBranchName: (t.fromBranchId && branchMap.get(t.fromBranchId)) || "—",
      toBranchName: (t.toBranchId && branchMap.get(t.toBranchId)) || "—",
      fromDeptName: (t.fromDeptId && deptMap.get(t.fromDeptId)) || "—",
      toDeptName: (t.toDeptId && deptMap.get(t.toDeptId)) || "—",
      fromDesignationName:
        t.fromDesignation || (t.fromDesignationId && desigMap.get(t.fromDesignationId)) || "—",
      toDesignationName:
        t.toDesignation || (t.toDesignationId && desigMap.get(t.toDesignationId)) || "—",
    }));

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load transfers." });
  }
});

meLifecycleRouter.post("/transfers/request", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const db = getTenantDb();
    const { toBranchId, toDeptId, reason } = req.body;

    const request = await db.employeeTransfer.create({
      data: {
        tenantId,
        employeeId: employee.id,
        fromBranchId: employee.branchId,
        toBranchId: toBranchId || null,
        fromDeptId: employee.departmentId,
        toDeptId: toDeptId || null,
        effectiveDate: new Date(),
        reason: reason || "Employee requested transfer",
        status: "PENDING",
      },
    });

    return res.status(201).json(request);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to request transfer." });
  }
});

// =========================================================================
// 4. MY DISCIPLINARY WARNINGS (ME-LC-04)
// =========================================================================
meLifecycleRouter.get("/warnings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const warnings = await db.disciplinaryWarning.findMany({
      where: { tenantId, employeeId: employee.id },
      include: { warningType: true },
      orderBy: { warningDate: "desc" },
    });
    return res.json(warnings);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load warnings." });
  }
});

meLifecycleRouter.put("/warnings/:id/acknowledge", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const updated = await LifecycleService.acknowledgeWarning(tenantId, employee.id, req.params.id);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to acknowledge warning." });
  }
});

meLifecycleRouter.put("/warnings/:id/response", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const { response } = req.body;
    if (!response) return res.status(400).json({ error: "Response text is required." });

    const updated = await LifecycleService.submitWarningResponse(tenantId, employee.id, req.params.id, response);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit response." });
  }
});

// =========================================================================
// 5. MY RESIGNATION (ME-LC-05)
// =========================================================================
meLifecycleRouter.get("/resignation", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json(null);

    const db = getTenantDb();
    const exit = await db.employeeExit.findFirst({
      where: { tenantId, employeeId: employee.id, exitType: "resignation" },
      include: { checklists: true },
      orderBy: { createdAt: "desc" },
    });
    return res.json(exit);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load resignation status." });
  }
});

meLifecycleRouter.post("/resignation", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const exit = await LifecycleService.submitResignation(tenantId, employee.id, req.body);
    return res.status(201).json(exit);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit resignation." });
  }
});

meLifecycleRouter.post("/resignation/:id/withdraw", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const updated = await LifecycleService.withdrawResignation(
      tenantId,
      employee.id,
      req.params.id,
      req.body.reason || "Employee withdrew resignation."
    );
    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to withdraw resignation." });
  }
});

// =========================================================================
// 6. MY EXIT & CLEARANCE (ME-LC-06)
// =========================================================================
meLifecycleRouter.get("/exit", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json(null);

    const db = getTenantDb();
    const exit = await db.employeeExit.findFirst({
      where: { tenantId, employeeId: employee.id },
      include: { checklists: true },
      orderBy: { createdAt: "desc" },
    });
    if (!exit) return res.json(null);

    const clearanceTasks = (exit.checklists || []).map((c: any) => ({
      ...c,
      status: String(c.status || "pending").toLowerCase(),
      signOffBy: c.completedBy || null,
    }));
    const isCleared =
      clearanceTasks.length > 0
        ? clearanceTasks.every((c: any) => c.status === "cleared" || c.status === "completed")
        : Boolean(exit.itClearance && exit.financeClearance && exit.hrClearance);

    return res.json({
      ...exit,
      resignation: {
        id: exit.id,
        intendedLastWorkingDay: exit.lastWorkingDay,
        resignationDate: exit.resignationDate,
        reason: exit.reason,
        status: exit.status,
      },
      clearanceTasks,
      isCleared,
      exitInterviewScheduled: Boolean((exit as any).exitInterviewDone || exit.exitInterviewDate),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load exit details." });
  }
});

// =========================================================================
// 7. MY BUSINESS TRIPS (ME-LC-07)
// =========================================================================
meLifecycleRouter.get("/trips", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const trips = await db.employeeTrip.findMany({
      where: { tenantId, employeeId: employee.id },
      include: { expenses: true },
      orderBy: { fromDate: "desc" },
    });
    return res.json(trips);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load trips." });
  }
});

meLifecycleRouter.post("/trips", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    // REM-008 (DEFECT-012): Validate required trip fields & dates cleanly instead of throwing 500 Prisma trace
    const body = req.body || {};
    const purpose = String(body.purpose || "").trim();
    const destination = String(body.destination || "").trim();
    const rawFrom = body.fromDate || body.startDate;
    const rawTo = body.toDate || body.endDate;
    if (!purpose || !destination || !rawFrom || !rawTo) {
      return res.status(400).json({ error: "Purpose, destination, fromDate, and toDate are required." });
    }
    const parsedFrom = new Date(rawFrom);
    const parsedTo = new Date(rawTo);
    if (Number.isNaN(parsedFrom.getTime()) || Number.isNaN(parsedTo.getTime())) {
      return res.status(400).json({ error: "Invalid fromDate or toDate format." });
    }
    if (parsedTo < parsedFrom) {
      return res.status(400).json({ error: "toDate cannot be earlier than fromDate." });
    }

    const trip = await LifecycleService.createTrip(tenantId, employee.id, {
      ...body,
      purpose,
      destination,
      fromDate: parsedFrom,
      toDate: parsedTo,
    });
    return res.status(201).json(trip);
  } catch (err: any) {
    const rawMsg = String(err?.message || "");
    const safeMsg = /prisma|invocation|\/Users\/|\/src\//i.test(rawMsg)
      ? "Failed to create trip request."
      : rawMsg || "Failed to create trip request.";
    return res.status(400).json({ error: safeMsg });
  }
});

meLifecycleRouter.post("/trips/:id/expenses", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const expense = await LifecycleService.addTripExpense(tenantId, req.params.id, req.body);
    return res.status(201).json(expense);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add trip expense." });
  }
});

// =========================================================================
// 8. MY COMPLAINTS & GRIEVANCES (ME-LC-08)
// STRICT SECURITY (P6-BR-014): Complaints filed against me are NEVER visible!
// =========================================================================
meLifecycleRouter.get("/complaints", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    // Only return complaints FILED BY the logged-in employee
    const complaints = await db.employeeComplaint.findMany({
      where: { tenantId, complainantId: employee.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        ticketCode: true,
        category: true,
        severity: true,
        incidentDate: true,
        subject: true,
        description: true,
        status: true,
        actionTaken: true,
        resolvedAt: true,
        createdAt: true,
      },
    });
    return res.json(complaints);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load complaints." });
  }
});

meLifecycleRouter.post("/complaints", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);

    const complaint = await LifecycleService.fileComplaint(tenantId, {
      ...req.body,
      complainantId: employee?.id,
    });
    return res.status(201).json(complaint);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to file complaint." });
  }
});

// =========================================================================
// 8. MY PROBATION & TEAM PROBATION REVIEWS (ME-LC-08)
// =========================================================================

// GET /api/v1/me/lifecycle/probation (My own probation status)
meLifecycleRouter.get("/probation", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const db = getTenantDb();
    const probation = await db.probationRecord.findFirst({
      where: { tenantId, employeeId: employee.id },
      orderBy: { createdAt: "desc" },
    });

    if (!probation) return res.json(null);

    const cls = ProbationService.classifyProbation(probation, new Date());
    return res.json({
      ...probation,
      classification: cls.classification,
      daysRemaining: cls.daysRemaining,
      isOverdue: cls.isOverdue,
      isDueSoon: cls.isDueSoon,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load probation." });
  }
});

// GET /api/v1/me/lifecycle/team/probation (Subordinates' probation reviews assigned to me)
meLifecycleRouter.get("/team/probation", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const now = new Date();

    const teamProbations = await db.probationRecord.findMany({
      where: {
        tenantId,
        employee: { managerId: employee.id },
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            position: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { endDate: "asc" },
    });

    const evaluated = teamProbations.map((p) => {
      const cls = ProbationService.classifyProbation(p, now);
      return {
        ...p,
        classification: cls.classification,
        daysRemaining: cls.daysRemaining,
        isOverdue: cls.isOverdue,
        isDueSoon: cls.isDueSoon,
        stage: cls.stage,
      };
    });

    return res.json(evaluated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load team probation records." });
  }
});

// POST /api/v1/me/lifecycle/team/probation/:id/review (Manager submits review)
meLifecycleRouter.post("/team/probation/:id/review", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || "system";

    const updated = await ProbationService.submitManagerReview({
      tenantId,
      actorUserId: actorId,
      probationId: req.params.id,
      review: req.body,
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to submit probation review." });
  }
});
