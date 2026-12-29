import { Router, Response } from "express";
import { requireAuth, requireRole, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import { AuditService } from "../services/audit.service";
import {
  computeBellCurveVariance,
  computeWeightedAppraisalScore,
  DEFAULT_BELL_CURVE_TARGETS,
  DEFAULT_APPRAISAL_WEIGHTAGES,
  resolveNineBoxCell,
} from "../services/appraisal-comp-engine.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

const HR_ADMIN_ROLES = ["super_admin", "admin", "tenant_admin", "workspace_admin", "hr_admin", "hr", "hr_manager"];
const requireHrOrManager = requireRole(...HR_ADMIN_ROLES, "manager");
const requireHrOnly = requireRole(...HR_ADMIN_ROLES);

export const hrAppraisalsRouter = Router();
export const meAppraisalsRouter = Router();

hrAppraisalsRouter.use(requireAuth, resolveTenantContext, requireAddon("appraisal-cycles"));
meAppraisalsRouter.use(requireAuth, resolveTenantContext, requireAddon("appraisal-cycles"));

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  const employeeId = (req.user as any)?.employeeId;
  if (employeeId) {
    const byId = await db.employee.findFirst({ where: { id: employeeId, tenantId } });
    if (byId) return byId;
  }
  if (userId) {
    const byUser = await db.employee.findFirst({ where: { userId, tenantId } });
    if (byUser) return byUser;
  }
  if (email) {
    return db.employee.findFirst({ where: { email: String(email).toLowerCase(), tenantId } });
  }
  return null;
}

async function recomputeParticipantScore(db: any, participantId: string) {
  const participant = await db.appraisalParticipant.findUnique({
    where: { id: participantId },
    include: {
      cycle: true,
      peerFeedbacks: { where: { status: "submitted" } },
    },
  });
  if (!participant) return null;

  const submittedPeers = participant.peerFeedbacks.filter((f: any) => f.rating !== null);
  const peer360Score =
    submittedPeers.length > 0
      ? Math.round(
          (submittedPeers.reduce((s: number, f: any) => s + Number(f.rating || 0), 0) / submittedPeers.length) * 100
        ) / 100
      : null;

  const computedWeightedScore = computeWeightedAppraisalScore({
    selfScore: participant.selfScore !== null ? Number(participant.selfScore) : null,
    managerScore: participant.managerScore !== null ? Number(participant.managerScore) : null,
    peer360Score,
    skipManagerScore: participant.skipManagerScore !== null ? Number(participant.skipManagerScore) : null,
    weightages: (participant.cycle?.weightageJson as any) || DEFAULT_APPRAISAL_WEIGHTAGES,
    maxScale: participant.cycle?.ratingScaleMax || 5,
  });

  const effectivePerf =
    participant.calibratedRating !== null
      ? Number(participant.calibratedRating)
      : computedWeightedScore || Number(participant.managerScore || participant.selfScore || 0);

  const nineBox = effectivePerf > 0
    ? resolveNineBoxCell(effectivePerf, participant.potentialRating || "medium")
    : null;

  return db.appraisalParticipant.update({
    where: { id: participantId },
    data: {
      peer360Score,
      computedWeightedScore: computedWeightedScore > 0 ? computedWeightedScore : null,
      ...(nineBox ? { nineBoxCell: nineBox.cellKey } : {}),
    },
  });
}

// =========================================================================
// HR APPRAISAL CYCLES API (/api/hr/appraisals)
// =========================================================================

hrAppraisalsRouter.get("/cycles", requireHrOrManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const cycles = await db.appraisalCycle.findMany({
      where: { tenantId },
      include: {
        _count: { select: { participants: true } },
        participants: { select: { stage: true, calibratedRating: true, computedWeightedScore: true } },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const enriched = cycles.map((c: any) => {
      const total = c.participants.length;
      const completed = c.participants.filter((p: any) =>
        ["calibrated", "published", "acknowledged"].includes(p.stage)
      ).length;
      return {
        ...c,
        participants: undefined,
        participantCount: total,
        completedCount: completed,
        completionPct: total > 0 ? Math.round((completed / total) * 100) : 0,
      };
    });
    return res.json({ cycles: enriched });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list appraisal cycles." });
  }
});

hrAppraisalsRouter.post("/cycles", requireHrOnly, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || (req.user as any)?.id || "system";
    const db = getTenantDb();
    const {
      name,
      code,
      cycleType = "annual",
      financialYear = "2026-27",
      description,
      startDate,
      endDate,
      ratingScaleMax = 5,
      requireCalibration = true,
      weightageJson,
      bellCurveTargetsJson,
      stageConfigJson,
    } = req.body;

    const cleanName = String(name || "").trim();
    const cleanFy = String(financialYear || "2026-27").trim() || "2026-27";
    if (!cleanName || !startDate || !endDate) {
      return res.status(400).json({ error: "Cycle name, startDate, and endDate are required." });
    }
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      return res.status(400).json({ error: "Start date and end date must be valid dates." });
    }
    if (parsedEnd <= parsedStart) {
      return res.status(400).json({ error: "Cycle end date must be after the start date." });
    }
    const cleanCycleType = ["annual", "half_yearly", "semi_annual", "quarterly", "probation"].includes(String(cycleType))
      ? String(cycleType)
      : "annual";

    const existingCount = await db.appraisalCycle.count({ where: { tenantId } });
    const suffix = String(existingCount + 1).padStart(3, "0");
    const generatedCode =
      code?.trim() ||
      `APR-${cleanFy.replace(/[^0-9]/g, "").slice(0, 4) || new Date().getFullYear()}-${suffix}-${Date.now().toString().slice(-3)}`;

    const cycle = await db.appraisalCycle.create({
      data: {
        tenantId,
        code: generatedCode,
        name: cleanName,
        cycleType: cleanCycleType,
        financialYear: cleanFy,
        description: description ? String(description).trim() : null,
        startDate: parsedStart,
        endDate: parsedEnd,
        status: "draft",
        ratingScaleMax: Number(ratingScaleMax) || 5,
        requireCalibration: Boolean(requireCalibration),
        weightageJson: weightageJson || DEFAULT_APPRAISAL_WEIGHTAGES,
        bellCurveTargetsJson: bellCurveTargetsJson || DEFAULT_BELL_CURVE_TARGETS,
        stageConfigJson: stageConfigJson || {
          selfReviewEnabled: true,
          peer360Enabled: true,
          managerReviewEnabled: true,
          skipLevelEnabled: true,
          minPeers: 2,
          maxPeers: 5,
        },
        createdById: actorId,
      },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "APPRAISAL_CYCLE_CREATED",
      entityType: "AppraisalCycle",
      entityId: cycle.id,
      details: { code: cycle.code, name: cycle.name },
    }).catch(() => {});

    return res.status(201).json(cycle);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create appraisal cycle." });
  }
});

hrAppraisalsRouter.post("/cycles/:id/launch", requireHrOnly, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || (req.user as any)?.id || "system";
    const db = getTenantDb();

    const cycle = await db.appraisalCycle.findFirst({ where: { id: req.params.id, tenantId } });
    if (!cycle) return res.status(404).json({ error: "Appraisal cycle not found." });

    // @bounded-exception: mutation-batch-or-cascade — Internal POST /cycles/:id/launch (employee) requires complete scoped set for transactional/business integrity
    const activeEmployees = await db.employee.findMany({
      where: { tenantId, status: { not: "terminated" } },
      select: { id: true, managerId: true, departmentId: true },
    });

    const managerLookup = new Map<string, string | null>(
      activeEmployees.map((e: any) => [e.id, e.managerId || null])
    );

    let enrolledCount = 0;
    for (const emp of activeEmployees as any[]) {
      const skipManagerId = emp.managerId ? managerLookup.get(emp.managerId) || null : null;
      await db.appraisalParticipant.upsert({
        where: { cycleId_employeeId: { cycleId: cycle.id, employeeId: emp.id } },
        create: {
          tenantId,
          cycleId: cycle.id,
          employeeId: emp.id,
          managerId: emp.managerId || null,
          skipManagerId: skipManagerId && skipManagerId !== emp.id ? skipManagerId : null,
          departmentId: emp.departmentId || null,
          stage: "self_review",
        },
        update: {
          managerId: emp.managerId || null,
          skipManagerId: skipManagerId && skipManagerId !== emp.id ? skipManagerId : null,
          departmentId: emp.departmentId || null,
        },
      });
      enrolledCount += 1;
    }

    const updated = await db.appraisalCycle.update({
      where: { id: cycle.id },
      data: { status: "active" },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "APPRAISAL_CYCLE_LAUNCHED",
      entityType: "AppraisalCycle",
      entityId: cycle.id,
      details: { enrolledCount },
    }).catch(() => {});

    return res.json({ cycle: updated, enrolledCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to launch appraisal cycle." });
  }
});

hrAppraisalsRouter.get("/cycles/:id/analytics", requireHrOrManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const cycle = await db.appraisalCycle.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!cycle) return res.status(404).json({ error: "Appraisal cycle not found." });

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /cycles/:id/analytics (appraisalParticipant) totals
    const participants = await db.appraisalParticipant.findMany({
      where: { tenantId, cycleId: cycle.id },
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
        skipManager: { select: { id: true, firstName: true, lastName: true } },
        department: { select: { id: true, name: true } },
        peerFeedbacks: {
          select: { id: true, status: true, rating: true, relationship: true, isAnonymous: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const stageCounts: Record<string, number> = {
      pending: 0,
      self_review: 0,
      self_submitted: 0,
      manager_submitted: 0,
      skip_approved: 0,
      calibrated: 0,
      published: 0,
      acknowledged: 0,
    };

    const effectiveRatings: number[] = [];
    const nineBoxMap: Record<string, { cellKey: string; label: string; performanceBand: string; potentialBand: string; count: number; employees: any[] }> = {};

    for (const p of participants as any[]) {
      stageCounts[p.stage] = (stageCounts[p.stage] || 0) + 1;
      const ratingVal =
        p.calibratedRating !== null
          ? Number(p.calibratedRating)
          : p.computedWeightedScore !== null
          ? Number(p.computedWeightedScore)
          : p.managerScore !== null
          ? Number(p.managerScore)
          : 0;
      if (ratingVal > 0) {
        effectiveRatings.push(ratingVal);
        const nb = resolveNineBoxCell(ratingVal, p.potentialRating || "medium");
        if (!nineBoxMap[nb.cellKey]) {
          nineBoxMap[nb.cellKey] = {
            cellKey: nb.cellKey,
            label: nb.label,
            performanceBand: nb.performanceBand,
            potentialBand: nb.potentialBand,
            count: 0,
            employees: [],
          };
        }
        nineBoxMap[nb.cellKey].count += 1;
        nineBoxMap[nb.cellKey].employees.push({
          participantId: p.id,
          employeeId: p.employeeId,
          employeeName: `${p.employee?.firstName || ""} ${p.employee?.lastName || ""}`.trim(),
          departmentName: p.department?.name || "General",
          rating: ratingVal,
          potential: p.potentialRating || "medium",
        });
      }
    }

    const bellCurve = computeBellCurveVariance(
      effectiveRatings,
      (cycle.bellCurveTargetsJson as any) || DEFAULT_BELL_CURVE_TARGETS
    );

    return res.json({
      cycle,
      totalParticipants: participants.length,
      stageCounts,
      bellCurve,
      nineBox: Object.values(nineBoxMap),
      participants: participants.map((p: any) => ({
        id: p.id,
        employeeId: p.employeeId,
        employeeCode: p.employee?.employeeCode,
        employeeName: `${p.employee?.firstName || ""} ${p.employee?.lastName || ""}`.trim(),
        position: p.employee?.position || "Staff",
        departmentName: p.department?.name || "General",
        managerName: p.manager ? `${p.manager.firstName} ${p.manager.lastName}`.trim() : "Unassigned",
        skipManagerName: p.skipManager ? `${p.skipManager.firstName} ${p.skipManager.lastName}`.trim() : null,
        stage: p.stage,
        selfScore: p.selfScore !== null ? Number(p.selfScore) : null,
        managerScore: p.managerScore !== null ? Number(p.managerScore) : null,
        skipManagerScore: p.skipManagerScore !== null ? Number(p.skipManagerScore) : null,
        peer360Score: p.peer360Score !== null ? Number(p.peer360Score) : null,
        peerFeedbackCount: p.peerFeedbacks.filter((f: any) => f.status === "submitted").length,
        computedWeightedScore: p.computedWeightedScore !== null ? Number(p.computedWeightedScore) : null,
        calibratedRating: p.calibratedRating !== null ? Number(p.calibratedRating) : null,
        potentialRating: p.potentialRating || "medium",
        nineBoxCell: p.nineBoxCell,
        calibrationReason: p.calibrationReason,
        publishedAt: p.publishedAt,
        acknowledgedAt: p.acknowledgedAt,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load appraisal analytics." });
  }
});

hrAppraisalsRouter.post("/cycles/:id/calibrate", requireHrOnly, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || (req.user as any)?.id || "system";
    const db = getTenantDb();

    const cycle = await db.appraisalCycle.findFirst({ where: { id: req.params.id, tenantId } });
    if (!cycle) return res.status(404).json({ error: "Appraisal cycle not found." });
    if (cycle.status === "published") {
      return res.status(400).json({ error: "Cannot re-calibrate ratings after an appraisal cycle has been published." });
    }

    const items = Array.isArray(req.body.calibrations)
      ? req.body.calibrations
      : [req.body];

    const updated: any[] = [];
    for (const item of items) {
      if (!item.participantId) continue;
      const existing = await db.appraisalParticipant.findFirst({
        where: { id: item.participantId, cycleId: req.params.id, tenantId },
      });
      if (!existing) continue;

      const rawRating =
        item.calibratedRating !== undefined && item.calibratedRating !== ""
          ? Number(item.calibratedRating)
          : Number(existing.computedWeightedScore ?? 3);
      if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
        return res.status(400).json({ error: "Calibrated rating must be a number between 1.0 and 5.0." });
      }
      const rating = Math.round(rawRating * 10) / 10;
      const potential = ["low", "medium", "high"].includes(String(item.potentialRating || "").toLowerCase())
        ? String(item.potentialRating).toLowerCase()
        : existing.potentialRating || "medium";
      const nineBox = resolveNineBoxCell(rating, potential);

      const row = await db.appraisalParticipant.update({
        where: { id: existing.id },
        data: {
          calibratedRating: rating,
          potentialRating: potential,
          nineBoxCell: nineBox.cellKey,
          calibrationReason:
            item.calibrationReason !== undefined
              ? String(item.calibrationReason || "").trim() || null
              : existing.calibrationReason,
          stage: "calibrated",
        },
      });
      updated.push(row);
    }

    await db.appraisalCycle.updateMany({
      where: { id: req.params.id, tenantId, status: { in: ["active", "self_review", "manager_review"] } },
      data: { status: "calibration" },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "APPRAISAL_CALIBRATED",
      entityType: "AppraisalCycle",
      entityId: req.params.id,
      details: { calibratedCount: updated.length },
    }).catch(() => {});

    return res.json({ updatedCount: updated.length, participants: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to calibrate participants." });
  }
});

hrAppraisalsRouter.post("/cycles/:id/publish", requireHrOnly, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || (req.user as any)?.id || "system";
    const db = getTenantDb();

    const cycle = await db.appraisalCycle.findFirst({ where: { id: req.params.id, tenantId } });
    if (!cycle) return res.status(404).json({ error: "Appraisal cycle not found." });

    const now = new Date();
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /cycles/:id/publish (appraisalParticipant) requires complete scoped set for transactional/business integrity
    const participants = await db.appraisalParticipant.findMany({
      where: { tenantId, cycleId: cycle.id },
    });

    for (const p of participants as any[]) {
      const finalRating =
        p.calibratedRating !== null
          ? Number(p.calibratedRating)
          : p.computedWeightedScore !== null
          ? Number(p.computedWeightedScore)
          : Number(p.managerScore || p.selfScore || 3);
      const nb = resolveNineBoxCell(finalRating, p.potentialRating || "medium");
      await db.appraisalParticipant.update({
        where: { id: p.id },
        data: {
          calibratedRating: finalRating,
          potentialRating: p.potentialRating || "medium",
          nineBoxCell: nb.cellKey,
          stage: "published",
          publishedAt: now,
        },
      });
    }

    const updated = await db.appraisalCycle.update({
      where: { id: cycle.id },
      data: { status: "published", publishedAt: now },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "APPRAISAL_CYCLE_PUBLISHED",
      entityType: "AppraisalCycle",
      entityId: cycle.id,
      details: { publishedParticipants: participants.length },
    }).catch(() => {});

    return res.json({ cycle: updated, publishedCount: participants.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to publish appraisal cycle." });
  }
});

hrAppraisalsRouter.get("/continuous-feedback", requireHrOrManager, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const items = await db.continuousFeedback.findMany({
      where: { tenantId },
      include: {
        fromEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
        toEmployee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return res.json({ feedback: items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch continuous feedback." });
  }
});

hrAppraisalsRouter.post("/continuous-feedback", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const sender = await resolveCurrentEmployee(db, tenantId, req);
    const { toEmployeeId, fromEmployeeId, type = "praise", visibility = "public", message, tags } = req.body;
    const cleanMessage = String(message || "").trim();

    if (!toEmployeeId || !cleanMessage) {
      return res.status(400).json({ error: "Recipient employee and feedback message are required." });
    }
    const validTypes = ["praise", "coaching", "constructive", "one_on_one"];
    const validVis = ["public", "private_both", "private_manager"];
    if (!validTypes.includes(String(type))) {
      return res.status(400).json({ error: "Invalid feedback type." });
    }
    if (!validVis.includes(String(visibility))) {
      return res.status(400).json({ error: "Invalid feedback visibility." });
    }

    const recipient = await db.employee.findFirst({
      where: { id: String(toEmployeeId), tenantId },
      select: { id: true },
    });
    if (!recipient) {
      return res.status(404).json({ error: "Recipient employee not found in this workspace." });
    }

    const userRoles = req.user?.roles || [];
    const isAdminSender = userRoles.some((r) =>
      ["super_admin", "tenant_admin", "workspace_admin", "admin", "hr_admin", "hr_manager", "hr"].includes(r)
    );

    let resolvedFrom = sender?.id;
    if (!resolvedFrom && isAdminSender && fromEmployeeId) {
      const explicitSender = await db.employee.findFirst({
        where: { id: String(fromEmployeeId), tenantId },
        select: { id: true },
      });
      resolvedFrom = explicitSender?.id;
    }
    if (!resolvedFrom && isAdminSender) {
      // Allow HR/Tenant/Super Admins without a personal Employee profile to attribute via a workspace admin employee or first active peer
      const fallbackEmp = await db.employee.findFirst({
        where: { tenantId, id: { not: recipient.id }, status: { not: "terminated" } },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      resolvedFrom = fallbackEmp?.id || recipient.id;
    }
    if (!resolvedFrom) {
      return res.status(400).json({ error: "Your account is not linked to an employee profile in this workspace." });
    }
    if (sender?.id && sender.id === recipient.id) {
      return res.status(400).json({ error: "You cannot submit continuous feedback to yourself." });
    }

    const created = await db.continuousFeedback.create({
      data: {
        tenantId,
        fromEmployeeId: resolvedFrom,
        toEmployeeId: recipient.id,
        type,
        visibility,
        message: cleanMessage,
        tagsJson: Array.isArray(tags) ? tags : [],
      },
      include: {
        fromEmployee: { select: { id: true, firstName: true, lastName: true } },
        toEmployee: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit continuous feedback." });
  }
});

// =========================================================================
// EMPLOYEE & MANAGER SELF-SERVICE APPRAISALS API (/api/me/appraisals)
// =========================================================================

meAppraisalsRouter.get("/my-overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) {
      return res.json({ employee: null, myAppraisals: [], peerInbox: [], teamReviews: [], continuousFeedback: [], colleagues: [] });
    }

    const [myAppraisals, peerInbox, teamReviews, continuousFeedback, colleagues] = await Promise.all([
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalParticipant) totals
      db.appraisalParticipant.findMany({
        where: { tenantId, employeeId: emp.id },
        include: {
          cycle: true,
          manager: { select: { id: true, firstName: true, lastName: true } },
          peerFeedbacks: {
            select: { id: true, relationship: true, status: true, rating: true, strengths: true, improvements: true, isAnonymous: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalPeerFeedback) totals
      db.appraisalPeerFeedback.findMany({
        where: { tenantId, reviewerId: emp.id },
        include: {
          participant: {
            include: {
              cycle: { select: { id: true, name: true, financialYear: true } },
              employee: { select: { id: true, firstName: true, lastName: true, position: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalParticipant) totals
      db.appraisalParticipant.findMany({
        where: {
          tenantId,
          OR: [{ managerId: emp.id }, { skipManagerId: emp.id }],
        },
        include: {
          cycle: { select: { id: true, name: true, financialYear: true, status: true } },
          employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, position: true } },
          department: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.continuousFeedback.findMany({
        where: {
          tenantId,
          OR: [{ toEmployeeId: emp.id }, { fromEmployeeId: emp.id }, { visibility: "public" }],
        },
        include: {
          fromEmployee: { select: { id: true, firstName: true, lastName: true } },
          toEmployee: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" }, id: { not: emp.id } },
        select: { id: true, firstName: true, lastName: true, position: true },
        orderBy: { firstName: "asc" },
        take: 100,
      }),
    ]);

    return res.json({
      employee: { id: emp.id, firstName: emp.firstName, lastName: emp.lastName },
      myAppraisals,
      peerInbox,
      teamReviews: teamReviews.map((r: any) => ({
        ...r,
        reviewRole: r.managerId === emp.id ? "manager" : "skip_manager",
      })),
      continuousFeedback,
      colleagues,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load appraisal overview." });
  }
});

meAppraisalsRouter.post("/participants/:id/self-review", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const participant = await db.appraisalParticipant.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!participant) return res.status(404).json({ error: "Appraisal record not found." });
    if (!emp || participant.employeeId !== emp.id) {
      return res.status(403).json({ error: "Forbidden: You can only submit your own self-review." });
    }

    const { selfScore, selfComments, selfGoalsJson } = req.body;
    await db.appraisalParticipant.update({
      where: { id: participant.id },
      data: {
        selfScore: Math.min(5, Math.max(1, Number(selfScore || 3))),
        selfComments: selfComments || null,
        selfGoalsJson: selfGoalsJson || null,
        selfSubmittedAt: new Date(),
        stage: "self_submitted",
      },
    });
    const updated = await recomputeParticipantScore(db, participant.id);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit self-review." });
  }
});

meAppraisalsRouter.post("/participants/:id/peers", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const participant = await db.appraisalParticipant.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!participant) return res.status(404).json({ error: "Appraisal record not found." });
    if (!emp || (participant.employeeId !== emp.id && participant.managerId !== emp.id)) {
      return res.status(403).json({ error: "Forbidden: Only the employee or reporting manager can nominate peers." });
    }

    const reviewerIds: string[] = Array.isArray(req.body.reviewerIds) ? req.body.reviewerIds : [];
    const relationship = req.body.relationship || "peer";
    const created: any[] = [];

    for (const revId of reviewerIds) {
      if (!revId || revId === participant.employeeId) continue;
      const row = await db.appraisalPeerFeedback.upsert({
        where: { participantId_reviewerId: { participantId: participant.id, reviewerId: revId } },
        create: {
          tenantId,
          participantId: participant.id,
          reviewerId: revId,
          relationship,
          isAnonymous: true,
          status: "pending",
        },
        update: {},
      });
      created.push(row);
    }

    return res.status(201).json({ nominatedCount: created.length, nominations: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to nominate 360° peers." });
  }
});

meAppraisalsRouter.post("/peer-feedback/:feedbackId/submit", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const fb = await db.appraisalPeerFeedback.findFirst({
      where: { id: req.params.feedbackId, tenantId },
    });
    if (!fb) return res.status(404).json({ error: "Peer feedback request not found." });
    if (!emp || fb.reviewerId !== emp.id) {
      return res.status(403).json({ error: "Forbidden: Only the assigned peer reviewer may submit this feedback." });
    }

    const { rating, strengths, improvements } = req.body;
    const updatedFb = await db.appraisalPeerFeedback.update({
      where: { id: fb.id },
      data: {
        rating: Math.min(5, Math.max(1, Number(rating || 3))),
        strengths: strengths || null,
        improvements: improvements || null,
        status: "submitted",
        submittedAt: new Date(),
      },
    });
    await recomputeParticipantScore(db, fb.participantId);
    return res.json(updatedFb);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit 360° peer feedback." });
  }
});

meAppraisalsRouter.post("/participants/:id/manager-review", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const participant = await db.appraisalParticipant.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!participant) return res.status(404).json({ error: "Appraisal record not found." });

    const isHr = req.user?.roles?.some((r) => HR_ADMIN_ROLES.includes(r));
    if (!isHr && (!emp || participant.managerId !== emp.id)) {
      return res.status(403).json({ error: "Forbidden: Only the reporting manager or HR can submit manager review." });
    }

    const { managerScore, managerComments, potentialRating = "medium" } = req.body;
    await db.appraisalParticipant.update({
      where: { id: participant.id },
      data: {
        managerScore: Math.min(5, Math.max(1, Number(managerScore || 3))),
        managerComments: managerComments || null,
        potentialRating: ["low", "medium", "high"].includes(String(potentialRating).toLowerCase())
          ? String(potentialRating).toLowerCase()
          : "medium",
        managerSubmittedAt: new Date(),
        stage: "manager_submitted",
      },
    });
    const updated = await recomputeParticipantScore(db, participant.id);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit manager review." });
  }
});

meAppraisalsRouter.post("/participants/:id/skip-review", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const participant = await db.appraisalParticipant.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!participant) return res.status(404).json({ error: "Appraisal record not found." });

    const isHr = req.user?.roles?.some((r) => HR_ADMIN_ROLES.includes(r));
    if (!isHr && (!emp || participant.skipManagerId !== emp.id)) {
      return res.status(403).json({ error: "Forbidden: Only the skip-level manager or HR can approve skip-level review." });
    }

    const { skipManagerScore, skipManagerComments } = req.body;
    await db.appraisalParticipant.update({
      where: { id: participant.id },
      data: {
        skipManagerScore: Math.min(5, Math.max(1, Number(skipManagerScore || 3))),
        skipManagerComments: skipManagerComments || null,
        skipApprovedAt: new Date(),
        stage: "skip_approved",
      },
    });
    const updated = await recomputeParticipantScore(db, participant.id);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit skip-level review." });
  }
});

meAppraisalsRouter.post("/participants/:id/acknowledge", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    const participant = await db.appraisalParticipant.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!participant) return res.status(404).json({ error: "Appraisal record not found." });
    if (!emp || participant.employeeId !== emp.id) {
      return res.status(403).json({ error: "Forbidden: Only the employee can acknowledge their appraisal." });
    }

    const updated = await db.appraisalParticipant.update({
      where: { id: participant.id },
      data: {
        stage: "acknowledged",
        acknowledgedAt: new Date(),
        employeeAckRemarks: req.body.remarks || null,
      },
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to acknowledge appraisal." });
  }
});

meAppraisalsRouter.post("/continuous-feedback", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const sender = await resolveCurrentEmployee(db, tenantId, req);
    const { toEmployeeId, type = "praise", visibility = "private_both", message, tags } = req.body;
    if (!sender || !toEmployeeId || !message?.trim()) {
      return res.status(400).json({ error: "Recipient employee and feedback message are required." });
    }
    const created = await db.continuousFeedback.create({
      data: {
        tenantId,
        fromEmployeeId: sender.id,
        toEmployeeId,
        type,
        visibility,
        message: String(message).trim(),
        tagsJson: Array.isArray(tags) ? tags : [],
      },
      include: {
        fromEmployee: { select: { id: true, firstName: true, lastName: true } },
        toEmployee: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to send feedback." });
  }
});
