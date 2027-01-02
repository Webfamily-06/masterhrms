import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/addons";
import {
  isHrAdminActor,
  isManagerOrAboveActor,
  requireHrAdminGuard,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AuditService } from "../services/audit.service";

export const okrRouter = Router();

// Apply Auth and Add-on Entitlement requirement to all OKR endpoints
okrRouter.use(requireAuth, resolveTenantContext);
okrRouter.use(requireAddon("okr-performance"));

/**
 * -------------------------------------------------------------
 * 1. OKR REVIEW CYCLES
 * -------------------------------------------------------------
 */
okrRouter.get("/cycles", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const cycles = await prisma.okrCycle.findMany({
      where: { tenantId },
      orderBy: { startDate: "desc" },
      include: {
        _count: {
          select: { objectives: true, reviews: true },
        },
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({ cycles });
  } catch (err: any) {
    console.error("[okr/cycles] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load OKR cycles." });
  }
});

okrRouter.post(
  "/cycles",
  requireHrAdminGuard({
    allowedPermissions: ["hrm.okr.manage", "hrm.performance.manage"],
    deniedMessage: "Forbidden: HR or Performance Administrator privileges are required to create OKR cycles.",
  }),
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { name, periodType = "quarterly", startDate, endDate } = req.body;

    if (!name || !startDate || !endDate) {
      return res.status(400).json({ error: "Cycle name, start date, and end date are required." });
    }

    const cycle = await prisma.okrCycle.create({
      data: {
        tenantId,
        name,
        periodType,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        status: "active",
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "OKR_CYCLE_CREATED",
      entityType: "OkrCycle",
      entityId: cycle.id,
      newState: { name: cycle.name, status: cycle.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({ cycle });
  } catch (err: any) {
    console.error("[okr/cycles:create] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create OKR cycle." });
  }
});

/**
 * -------------------------------------------------------------
 * 2. OKR OBJECTIVES LIST & DETAILED HIERARCHICAL TREE
 * -------------------------------------------------------------
 */
okrRouter.get("/objectives", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { cycleId, ownerId, departmentId, alignmentType, category } = req.query;

    const whereClause: any = { tenantId };
    if (cycleId && cycleId !== "all") whereClause.cycleId = String(cycleId);
    if (ownerId && ownerId !== "all") whereClause.ownerId = String(ownerId);
    if (departmentId && departmentId !== "all") whereClause.departmentId = String(departmentId);
    if (alignmentType && alignmentType !== "all") whereClause.alignmentType = String(alignmentType);
    if (category && category !== "all") whereClause.category = String(category);

    const objectives = await prisma.okrObjective.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      include: {
        owner: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            position: true,
            department: { select: { name: true } },
          },
        },
        parent: {
          select: { id: true, title: true, alignmentType: true },
        },
        children: {
          select: { id: true, title: true, progress: true, alignmentType: true },
        },
        keyResults: {
          include: {
            checkins: {
              orderBy: { createdAt: "desc" },
              take: 5,
              include: {
                employee: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    // Aggregations
    const totalCount = objectives.length;
    const avgProgress =
      totalCount > 0
        ? Math.round(
            objectives.reduce((sum, obj) => sum + Number(obj.progress), 0) / totalCount
          )
        : 0;

    return res.json({
      objectives,
      summary: {
        totalObjectives: totalCount,
        averageProgress: avgProgress,
        achievedCount: objectives.filter((o) => Number(o.progress) >= 100).length,
        inProgressCount: objectives.filter((o) => Number(o.progress) > 0 && Number(o.progress) < 100).length,
        notStartedCount: objectives.filter((o) => Number(o.progress) === 0).length,
      },
    });
  } catch (err: any) {
    console.error("[okr/objectives] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load objectives." });
  }
});

/**
 * Hierarchical Tree: Company -> Department -> Individual
 */
okrRouter.get("/tree", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { cycleId } = req.query;

    const whereClause: any = { tenantId };
    if (cycleId && cycleId !== "all") whereClause.cycleId = String(cycleId);

    // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped okrObjective set required for GET /tree integrity
    const allObjectives = await prisma.okrObjective.findMany({
      where: whereClause,
      include: {
        owner: { select: { firstName: true, lastName: true, position: true } },
        keyResults: true,
        children: {
          include: {
            owner: { select: { firstName: true, lastName: true } },
            keyResults: true,
            children: {
              include: {
                owner: { select: { firstName: true, lastName: true } },
                keyResults: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // Root nodes: parentId is null
    const rootObjectives = allObjectives.filter((o) => !o.parentId);

    return res.json({ tree: rootObjectives });
  } catch (err: any) {
    console.error("[okr/tree] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load OKR tree." });
  }
});

/**
 * Single OKR Detail
 */
okrRouter.get("/objectives/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const objective = await (typeof (prisma as any).okrObjective?.findFirst === "function"
      ? prisma.okrObjective.findFirst({ where: { id, tenantId }, include: {
        cycle: true,
        owner: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            position: true,
            department: { select: { name: true } },
          },
        },
        parent: {
          select: { id: true, title: true, alignmentType: true, progress: true },
        },
        children: {
          include: {
            owner: { select: { firstName: true, lastName: true } },
            keyResults: true,
          },
        },
        keyResults: {
          include: {
            checkins: {
              orderBy: { createdAt: "desc" },
              include: {
                employee: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      } }) : prisma.okrObjective.findUnique({ where: { id } }));

    if (!objective || objective.tenantId !== tenantId) {
      return res.status(404).json({ error: "Objective not found." });
    }

    return res.json({ objective });
  } catch (err: any) {
    console.error("[okr/objective:detail] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load objective details." });
  }
});

okrRouter.post("/objectives", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      cycleId,
      parentId,
      category = "Strategy",
      title,
      description,
      ownerId: requestedOwnerId,
      departmentId,
      alignmentType = "individual",
      keyResults = [],
    } = req.body;

    const isHrOrAdmin = isHrAdminActor(req, ["hrm.okr.manage", "hrm.performance.manage"]);
    const isManagerOrAbove = isManagerOrAboveActor(req, ["hrm.okr.manage", "hrm.performance.manage"]);
    const normalizedAlignment = String(alignmentType || "individual").toLowerCase().trim();

    if (
      ["company", "organization", "department", "team"].includes(normalizedAlignment) &&
      !isHrOrAdmin &&
      !isManagerOrAbove
    ) {
      return res.status(403).json({
        error: "Forbidden: Manager, HR, or Administrator privileges are required to create company or department OKRs.",
      });
    }

    const callerEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    const ownerId =
      isHrOrAdmin || isManagerOrAbove
        ? String(requestedOwnerId || callerEmp?.id || "").trim()
        : String(callerEmp?.id || "").trim();

    if (!isHrOrAdmin && !isManagerOrAbove && requestedOwnerId && String(requestedOwnerId) !== ownerId) {
      return res.status(403).json({
        error: "Forbidden: You can only create individual OKRs owned by yourself.",
      });
    }

    if (!cycleId || !title || !ownerId) {
      return res.status(400).json({ error: "Cycle, title, and owner are required." });
    }

    const [cycleRecord, ownerRecord, deptRecord] = await Promise.all([
      prisma.okrCycle.findFirst({ where: { id: String(cycleId), tenantId }, select: { id: true } }),
      prisma.employee.findFirst({ where: { id: ownerId, tenantId }, select: { id: true, managerId: true } }),
      departmentId
        ? prisma.department.findFirst({ where: { id: String(departmentId), tenantId }, select: { id: true } })
        : Promise.resolve({ id: "ok" }),
    ]);

    if (!cycleRecord) {
      return res.status(404).json({ error: "OKR cycle not found in this workspace." });
    }
    if (!ownerRecord) {
      return res.status(400).json({ error: "Invalid ownerId for this workspace." });
    }
    if (
      !isHrOrAdmin &&
      isManagerOrAbove &&
      ownerRecord.id !== callerEmp?.id &&
      ownerRecord.managerId !== callerEmp?.id
    ) {
      return res.status(403).json({
        error: "Forbidden: Managers can only create OKRs for themselves or their direct reports.",
        code: "OKR_MANAGER_SCOPE_FORBIDDEN",
      });
    }
    if (departmentId && !deptRecord) {
      return res.status(400).json({ error: "Invalid departmentId for this workspace." });
    }

    const objective = await prisma.okrObjective.create({
      data: {
        tenantId,
        cycleId,
        parentId: parentId || null,
        category,
        title,
        description,
        ownerId,
        departmentId: departmentId || null,
        alignmentType,
        progress: 0,
        status: "in_progress",
        keyResults: {
          create: keyResults.map((kr: any) => ({
            title: kr.title || "Measurable Result",
            measurementType: kr.measurementType || "percentage",
            startValue: Number(kr.startValue) || 0,
            targetValue: Number(kr.targetValue) || 100,
            currentValue: Number(kr.startValue) || 0,
            weight: Number(kr.weight) || 1.0,
            status: "in_progress",
          })),
        },
      },
      include: {
        keyResults: true,
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "OKR_OBJECTIVE_CREATED",
      entityType: "OkrObjective",
      entityId: objective.id,
      newState: { title: objective.title, cycleId: objective.cycleId, status: objective.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({ objective });
  } catch (err: any) {
    console.error("[okr/objectives:create] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create objective." });
  }
});

/**
 * -------------------------------------------------------------
 * 3. CHECK-INS & LIVE PROGRESS EVALUATION
 * -------------------------------------------------------------
 */
okrRouter.get("/checkins", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const checkins = await prisma.okrCheckin.findMany({
      where: { keyResult: { objective: { tenantId } } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        employee: { select: { firstName: true, lastName: true, position: true } },
        keyResult: {
          select: {
            title: true,
            measurementType: true,
            targetValue: true,
            objective: { select: { id: true, title: true, alignmentType: true } },
          },
        },
      },
    });

    return res.json({ checkins });
  } catch (err: any) {
    console.error("[okr/checkins:list] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load checkins." });
  }
});

okrRouter.post("/checkins", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      keyResultId,
      employeeId: requestedEmployeeId,
      progressValue,
      confidenceScore = 8,
      notes,
      blockers,
    } = req.body;

    const canActOnBehalf = isManagerOrAboveActor(req, ["hrm.okr.manage", "hrm.performance.manage"]);
    const callerEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    const employeeId = canActOnBehalf && requestedEmployeeId
      ? String(requestedEmployeeId)
      : String(callerEmp?.id || "");

    if (!keyResultId || !employeeId || progressValue === undefined) {
      return res.status(400).json({ error: "KeyResult ID, employee ID, and progress value are required." });
    }

    const kr = await prisma.okrKeyResult.findFirst({
      where: { id: String(keyResultId), objective: { tenantId } },
      select: {
        id: true,
        objective: {
          select: {
            ownerId: true,
            tenantId: true,
            owner: { select: { managerId: true } },
          },
        },
      },
    });
    if (!kr) {
      return res.status(404).json({ error: "Key result not found in this workspace." });
    }
    const isHrOrAdminCheckin = isHrAdminActor(req, ["hrm.okr.manage", "hrm.performance.manage"]);
    const isOwner = kr.objective.ownerId === callerEmp?.id;
    const isDirectManager = Boolean(callerEmp?.id && (kr.objective as any)?.owner?.managerId === callerEmp.id);
    if (!isHrOrAdminCheckin && !isOwner && !(canActOnBehalf && isDirectManager)) {
      return res.status(403).json({
        error: "Forbidden: You can only post check-ins on your own or your direct reports' OKR key results.",
        code: "OKR_CHECKIN_SCOPE_FORBIDDEN",
      });
    }

    // 1. Create checkin record
    const checkin = await prisma.okrCheckin.create({
      data: {
        keyResultId: kr.id,
        employeeId,
        progressValue: Number(progressValue),
        confidenceScore: Number(confidenceScore),
        notes,
        blockers,
      },
    });

    // 2. Update Key Result current value
    const updatedKr = await prisma.okrKeyResult.update({
      where: { id: keyResultId },
      data: {
        currentValue: Number(progressValue),
      },
      include: {
        objective: {
          include: {
            keyResults: true,
          },
        },
      },
    });

    // 3. Recalculate Objective Overall Progress (%)
    const allKrs = updatedKr.objective.keyResults;
    let totalWeight = 0;
    let weightedProgressSum = 0;

    allKrs.forEach((kr) => {
      const start = Number(kr.startValue);
      const target = Number(kr.targetValue);
      const current = Number(kr.currentValue);
      const weight = Number(kr.weight || 1.0);

      const span = target - start || 1;
      const pct = Math.min(100, Math.max(0, ((current - start) / span) * 100));

      weightedProgressSum += pct * weight;
      totalWeight += weight;
    });

    const objectiveProgress = totalWeight > 0 ? Math.round(weightedProgressSum / totalWeight) : 0;

    await prisma.okrObjective.update({
      where: { id: updatedKr.objectiveId },
      data: {
        progress: objectiveProgress,
        status: objectiveProgress >= 100 ? "achieved" : objectiveProgress > 0 ? "in_progress" : "not_started",
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "OKR_CHECKIN_CREATED",
      entityType: "OkrCheckin",
      entityId: checkin.id,
      newState: { keyResultId: checkin.keyResultId, objectiveProgress },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.json({
      checkin,
      keyResult: updatedKr,
      objectiveProgress,
    });
  } catch (err: any) {
    console.error("[okr/checkins:create] error:", err);
    return res.status(500).json({ error: err.message || "Failed to record check-in." });
  }
});

/**
 * -------------------------------------------------------------
 * 4. 360° APPRAISAL REVIEWS & RATINGS
 * -------------------------------------------------------------
 */
okrRouter.get("/reviews", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { cycleId, employeeId, reviewerId } = req.query;

    const whereClause: any = {
      cycle: { tenantId },
    };
    if (!isHrAdminActor(req, ["hrm.okr.manage", "hrm.performance.manage"])) {
      const callerEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!callerEmp) {
        return res.json({
          reviews: [],
          summary: { totalReviews: 0, completedCount: 0, pendingCount: 0, averageScore: "0.0" },
        });
      }
      whereClause.OR = [
        { employeeId: callerEmp.id },
        { reviewerId: callerEmp.id },
        { employee: { managerId: callerEmp.id } },
      ];
    }
    if (cycleId && cycleId !== "all") whereClause.cycleId = String(cycleId);
    if (employeeId) whereClause.employeeId = String(employeeId);
    if (reviewerId) whereClause.reviewerId = String(reviewerId);

    const reviews = await prisma.okrReview.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      include: {
        cycle: { select: { name: true } },
        employee: { select: { firstName: true, lastName: true, position: true } },
        reviewer: { select: { firstName: true, lastName: true } },
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const totalReviews = reviews.length;
    const completedReviews = reviews.filter((r) => r.status === "approved" || r.status === "submitted");
    const avgScore =
      completedReviews.length > 0
        ? (
            completedReviews.reduce((sum, r) => sum + Number(r.ratingScore || 0), 0) /
            completedReviews.length
          ).toFixed(1)
        : "0.0";

    return res.json({
      reviews,
      summary: {
        totalReviews,
        completedCount: completedReviews.length,
        pendingCount: totalReviews - completedReviews.length,
        averageScore: avgScore,
      },
    });
  } catch (err: any) {
    console.error("[okr/reviews] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load reviews." });
  }
});

okrRouter.post("/reviews", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { cycleId, employeeId, reviewerId: requestedReviewerId, reviewType = "self", ratingScore, feedbackText } = req.body;

    const isHrAdmin = isHrAdminActor(req, ["hrm.okr.manage", "hrm.performance.manage"]);
    const isManager = isManagerOrAboveActor(req, ["hrm.okr.review", "hrm.performance.manage"]);
    const normalizedType = String(reviewType || "self").toLowerCase().trim();

    if (normalizedType === "hr" && !isHrAdmin) {
      return res.status(403).json({
        error: "Forbidden: HR or Administrator privileges are required to submit HR reviews.",
      });
    }
    if (normalizedType === "manager" && !isManager && !isHrAdmin) {
      return res.status(403).json({
        error: "Forbidden: Manager, HR, or Administrator privileges are required to submit manager appraisal reviews.",
      });
    }

    const parsedRatingScore = Number(ratingScore);
    if (
      ratingScore === undefined ||
      ratingScore === null ||
      ratingScore === "" ||
      !Number.isFinite(parsedRatingScore) ||
      parsedRatingScore < 0 ||
      parsedRatingScore > 100
    ) {
      return res.status(400).json({
        error: "ratingScore must be a valid number between 0 and 5 (or 0 and 100).",
      });
    }

    const callerEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    const reviewerId = isHrAdmin && requestedReviewerId
      ? String(requestedReviewerId)
      : String(callerEmp?.id || "");

    if (!cycleId || !employeeId || !reviewerId) {
      return res.status(400).json({ error: "Cycle, employee, reviewer, and rating score are required." });
    }

    const [cycle, targetEmp] = await Promise.all([
      prisma.okrCycle.findFirst({ where: { id: String(cycleId), tenantId }, select: { id: true } }),
      prisma.employee.findFirst({ where: { id: String(employeeId), tenantId }, select: { id: true, managerId: true } }),
    ]);
    if (!cycle || !targetEmp) {
      return res.status(404).json({ error: "OKR cycle or target employee not found in this workspace." });
    }

    if (!isHrAdmin) {
      if (normalizedType === "self" && targetEmp.id !== callerEmp?.id) {
        return res.status(403).json({
          error: "Forbidden: You cannot submit a self-review on behalf of another employee.",
        });
      }
      if (normalizedType !== "self" && targetEmp.id === callerEmp?.id) {
        return res.status(403).json({
          error: "Forbidden: You cannot submit a peer or manager review for yourself.",
        });
      }
      if (normalizedType === "manager" && targetEmp.managerId !== callerEmp?.id) {
        return res.status(403).json({
          error: "Forbidden: Managers can only submit appraisal reviews for their direct reports.",
          code: "OKR_REVIEW_SCOPE_FORBIDDEN",
        });
      }
    }

    const review = await prisma.okrReview.create({
      data: {
        cycleId: cycle.id,
        employeeId: targetEmp.id,
        reviewerId,
        reviewType: normalizedType,
        ratingScore: parsedRatingScore,
        feedbackText,
        status: "submitted",
      },
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "OKR_REVIEW_SUBMITTED",
      entityType: "OkrReview",
      entityId: review.id,
      newState: { cycleId: review.cycleId, status: review.status },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    return res.status(201).json({ review });
  } catch (err: any) {
    console.error("[okr/reviews:create] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit review." });
  }
});

/**
 * -------------------------------------------------------------
 * 4. OKR PERFORMANCE INDICATORS & APPRAISALS
 * -------------------------------------------------------------
 */
okrRouter.get("/indicators", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { categoryId, departmentId, includeInactive } = req.query;
    const where: any = {
      tenantId,
      ...(includeInactive === "true" ? {} : { isActive: true }),
      ...(categoryId ? { categoryId: String(categoryId) } : {}),
      ...(departmentId ? { applicableDepartmentId: String(departmentId) } : {}),
    };

    const indicators = await prisma.performanceIndicator.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, code: true } },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 200,
    });

    return res.json({ indicators });
  } catch (err: any) {
    console.error("[okr/indicators] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load performance indicators." });
  }
});

okrRouter.get("/appraisals", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { cycleId, employeeId, stage } = req.query;
    const where: any = {
      tenantId,
      ...(cycleId ? { cycleId: String(cycleId) } : {}),
      ...(employeeId ? { employeeId: String(employeeId) } : {}),
      ...(stage ? { stage: String(stage) } : {}),
    };

    if (!isHrAdminActor(req, ["hrm.okr.manage", "hrm.performance.manage"])) {
      const callerEmp = await resolveActorEmployee(tenantId, req.user?.userId);
      if (!callerEmp) {
        return res.json({ appraisals: [] });
      }
      where.OR = [
        { employeeId: callerEmp.id },
        { managerId: callerEmp.id },
        { employee: { managerId: callerEmp.id } },
      ];
    }

    const appraisals = await prisma.appraisalParticipant.findMany({
      where,
      include: {
        cycle: { select: { id: true, name: true, status: true, startDate: true, endDate: true } },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            position: true,
          },
        },
        manager: {
          select: { id: true, firstName: true, lastName: true },
        },
        department: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 100,
    });

    return res.json({ appraisals });
  } catch (err: any) {
    console.error("[okr/appraisals] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load appraisals." });
  }
});
