import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { getTenantDb } from "../context/tenant-context";
import { PerformanceService } from "../services/performance.service";
import { me1on1Router } from "./hr-copilot-1on1.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const mePerformanceRouter = Router();
mePerformanceRouter.use(requireAuth, resolveTenantContext);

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
// 1. MY PERFORMANCE REVIEWS (ME-PF-01)
// =========================================================================
mePerformanceRouter.get("/reviews", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const reviews = await db.okrReview.findMany({
      where: {
        cycle: { tenantId },
        employeeId: employee.id,
      },
      include: {
        cycle: true,
        reviewer: { select: { id: true, firstName: true, lastName: true, position: true } },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    // Mask manager ratings if not yet released/approved
    const sanitized = reviews.map((r) => {
      const isReleased = r.status === "approved" || r.status === "acknowledged";
      return {
        id: r.id,
        cycleId: r.cycleId,
        cycleName: r.cycle.name,
        reviewType: r.reviewType,
        status: r.status,
        reviewerName: `${r.reviewer.firstName} ${r.reviewer.lastName}`,
        ratingScore: isReleased ? r.ratingScore : null,
        feedbackText: isReleased ? r.feedbackText : null,
        createdAt: r.createdAt,
      };
    });

    return res.json(sanitized);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load reviews." });
  }
});

// Submit Self Assessment (M-P0-24: clean 400 validation, zero Prisma 500 stack trace)
mePerformanceRouter.post("/reviews/self", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const body = req.body || {};
    const cycleId = typeof body.cycleId === "string" ? body.cycleId.trim() : "";
    if (!cycleId) {
      return res.status(400).json({ error: "cycleId is required to submit a self-assessment.", code: "VALIDATION_ERROR" });
    }
    if (body.ratingScore !== undefined && body.ratingScore !== null && !Number.isFinite(Number(body.ratingScore))) {
      return res.status(400).json({ error: "ratingScore must be a valid number.", code: "VALIDATION_ERROR" });
    }

    const review = await PerformanceService.submitReview(tenantId, employee.id, {
      ...body,
      cycleId,
      employeeId: employee.id,
      reviewerId: employee.id,
      reviewType: "self",
    });

    return res.status(201).json(review);
  } catch (err: any) {
    const status = err?.statusCode || 500;
    const message = status < 500 ? err.message : "Failed to submit self-assessment.";
    return res.status(status).json({ error: message, ...(err?.code ? { code: err.code } : {}) });
  }
});

// Acknowledge Final Review
mePerformanceRouter.put("/reviews/:id/acknowledge", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const db = getTenantDb();
    const review = await db.okrReview.findFirst({
      where: { id: req.params.id, employeeId: employee.id, cycle: { tenantId } },
    });

    if (!review) {
      return res.status(404).json({ error: "Review not found.", code: "REVIEW_NOT_FOUND" });
    }

    if (review.status === "acknowledged") {
      return res.json(review);
    }

    const updated = await db.okrReview.update({
      where: { id: review.id },
      data: { status: "acknowledged" },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to acknowledge review." });
  }
});

// =========================================================================
// 2. MY GOALS (ME-PF-02)
// =========================================================================
mePerformanceRouter.get("/goals", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.json([]);

    const db = getTenantDb();
    const goals = await db.okrObjective.findMany({
      where: { tenantId, ownerId: employee.id },
      include: {
        cycle: true,
        keyResults: {
          include: {
            checkins: { orderBy: { createdAt: "desc" }, take: 5 },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(goals);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load goals." });
  }
});

// Goal Check-in (M-P0-24: clean 400 validation, zero Prisma 500 stack trace)
mePerformanceRouter.post("/goals/checkin", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const employee = await resolveEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found." });

    const body = req.body || {};
    const keyResultId = typeof body.keyResultId === "string" ? body.keyResultId.trim() : "";
    if (!keyResultId) {
      return res.status(400).json({ error: "keyResultId is required for a goal check-in.", code: "VALIDATION_ERROR" });
    }
    if (body.progressValue === undefined || body.progressValue === null || !Number.isFinite(Number(body.progressValue))) {
      return res.status(400).json({ error: "A numeric progressValue is required for a goal check-in.", code: "VALIDATION_ERROR" });
    }

    const result = await PerformanceService.checkinKeyResult(tenantId, employee.id, {
      ...body,
      keyResultId,
      progressValue: Number(body.progressValue),
    });
    return res.json(result);
  } catch (err: any) {
    const status = err?.statusCode || 500;
    const message = status < 500 ? err.message : "Failed to record check-in.";
    return res.status(status).json({ error: message, ...(err?.code ? { code: err.code } : {}) });
  }
});

// =========================================================================
// 3. REVIEW CYCLES (ME-PF-03)
// =========================================================================
mePerformanceRouter.get("/cycles", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const cycles = await PerformanceService.listCycles(tenantId);
    return res.json(cycles);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load review cycles." });
  }
});

// =========================================================================
// 4. PERFORMANCE INDICATORS (ME-PF-04)
// =========================================================================
mePerformanceRouter.get("/indicators", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const indicators = await PerformanceService.listIndicators(tenantId);
    return res.json(indicators);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load indicators." });
  }
});

// =========================================================================
// 5. MANAGER TEAM PERFORMANCE (P5-MGR07-003 — STRICT DIRECT-REPORT SCOPE)
// =========================================================================
mePerformanceRouter.get("/team/goals", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const manager = await resolveEmployee(req);
    if (!manager) return res.json([]);

    const db = getTenantDb();
    const goals = await db.okrObjective.findMany({
      where: {
        tenantId,
        owner: { managerId: manager.id },
      },
      include: {
        cycle: true,
        owner: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
        keyResults: {
          include: { checkins: { orderBy: { createdAt: "desc" }, take: 3 } },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(goals);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load team goals." });
  }
});

mePerformanceRouter.get("/team/reviews", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const manager = await resolveEmployee(req);
    if (!manager) return res.json([]);

    const db = getTenantDb();
    const reviews = await db.okrReview.findMany({
      where: {
        cycle: { tenantId },
        employee: { managerId: manager.id },
      },
      include: {
        cycle: true,
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
        reviewer: { select: { id: true, firstName: true, lastName: true, position: true } },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(reviews);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load team reviews." });
  }
});

mePerformanceRouter.post("/team/reviews", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const manager = await resolveEmployee(req);
    if (!manager) return res.status(404).json({ error: "Employee profile not found." });

    const body = req.body || {};
    const cycleId = typeof body.cycleId === "string" ? body.cycleId.trim() : "";
    const targetEmployeeId = typeof body.employeeId === "string" ? body.employeeId.trim() : "";
    if (!cycleId || !targetEmployeeId) {
      return res.status(400).json({ error: "cycleId and employeeId are required.", code: "VALIDATION_ERROR" });
    }
    if (targetEmployeeId === manager.id) {
      return res.status(403).json({
        error: "Forbidden: You cannot submit a manager review for yourself.",
        code: "SELF_REVIEW_FORBIDDEN",
      });
    }

    const db = getTenantDb();
    const report = await db.employee.findFirst({
      where: { id: targetEmployeeId, tenantId },
      select: { id: true, managerId: true },
    });
    if (!report) {
      return res.status(404).json({ error: "Direct report not found in this workspace." });
    }
    if (report.managerId !== manager.id) {
      return res.status(403).json({
        error: "Forbidden: You can only submit manager reviews for your direct reports.",
        code: "TEAM_REVIEW_SCOPE_FORBIDDEN",
      });
    }

    const review = await PerformanceService.submitReview(tenantId, manager.id, {
      ...body,
      cycleId,
      employeeId: targetEmployeeId,
      reviewerId: manager.id,
      reviewType: "manager",
    });

    return res.status(201).json(review);
  } catch (err: any) {
    const status = err?.statusCode || 500;
    const message = status < 500 ? err.message : "Failed to submit team review.";
    return res.status(status).json({ error: message, ...(err?.code ? { code: err.code } : {}) });
  }
});

mePerformanceRouter.use("/one-on-ones", me1on1Router);
