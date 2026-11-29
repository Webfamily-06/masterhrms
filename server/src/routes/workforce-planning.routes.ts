import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import { evaluatePositionBudgetVariance } from "../services/wave2-enterprise-engine.service";

const HR_WF_ROLES = ["super_admin", "tenant_admin", "company_admin", "hr_admin", "hr_manager", "hr", "recruiter"];

function requireWfAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_WF_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Recruitment Admin role required." });
}

export const hrWorkforcePlanningRouter = Router();
hrWorkforcePlanningRouter.use(
  requireAuth,
  resolveTenantContext,
  requireAddon("workforce-planning"),
  requireWfAdmin
);

hrWorkforcePlanningRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [positions, requisitions, departments, branches, designations] = await Promise.all([
      db.workforcePosition.findMany({
        where: { tenantId },
        include: {
          department: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
          designation: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.manpowerRequisition.findMany({
        where: { tenantId },
        include: {
          position: { select: { id: true, positionCode: true, title: true } },
          department: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.department.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.designation.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);

    const totalSanctioned = positions.reduce((s: number, p: any) => s + Number(p.sanctionedHeadcount || 0), 0);
    const totalFilled = positions.reduce((s: number, p: any) => s + Number(p.filledHeadcount || 0), 0);
    const totalBudgetInr = positions.reduce((s: number, p: any) => s + Number(p.totalBudgetAmount || 0), 0);

    return res.json({
      stats: {
        totalPositions: positions.length,
        totalSanctioned,
        totalFilled,
        openVacancies: Math.max(0, totalSanctioned - totalFilled),
        totalBudgetInr: Math.round(totalBudgetInr),
        pendingRequisitions: requisitions.filter((r: any) => r.status === "pending_approval").length,
        jobsCreatedFromReq: requisitions.filter((r: any) => Boolean(r.linkedJobPostingId)).length,
      },
      positions,
      requisitions,
      departments,
      branches,
      designations,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load workforce planning overview." });
  }
});

hrWorkforcePlanningRouter.post("/positions", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      title,
      departmentId,
      branchId,
      designationId,
      fiscalYear = "2026-27",
      sanctionedHeadcount = 1,
      filledHeadcount = 0,
      budgetedAnnualCtcPerSeat = 800000,
    } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: "Position title is required." });

    const seats = Math.max(1, Number(sanctionedHeadcount));
    const perSeat = Math.max(0, Number(budgetedAnnualCtcPerSeat));
    const positionCode = `POS-${fiscalYear.slice(0, 4)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const created = await db.workforcePosition.create({
      data: {
        tenantId,
        positionCode,
        title: String(title).trim(),
        departmentId: departmentId || null,
        branchId: branchId || null,
        designationId: designationId || null,
        fiscalYear,
        sanctionedHeadcount: seats,
        filledHeadcount: Math.max(0, Number(filledHeadcount || 0)),
        budgetedAnnualCtcPerSeat: perSeat,
        totalBudgetAmount: seats * perSeat,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create sanctioned position." });
  }
});

hrWorkforcePlanningRouter.post("/requisitions", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "Hiring Manager";
    const db = getTenantDb();
    const {
      positionId,
      departmentId,
      branchId,
      designationId,
      roleTitle,
      requisitionType = "new_budgeted",
      openingsCount = 1,
      targetAnnualCtc = 800000,
      justification,
    } = req.body;

    let resolvedTitle = roleTitle;
    let resolvedDeptId = departmentId || null;
    let resolvedBranchId = branchId || null;
    let resolvedDesigId = designationId || null;
    let variance: any = null;

    if (positionId) {
      const pos = await db.workforcePosition.findFirst({ where: { id: positionId, tenantId } });
      if (pos) {
        resolvedTitle = resolvedTitle || pos.title;
        resolvedDeptId = resolvedDeptId || pos.departmentId;
        resolvedBranchId = resolvedBranchId || pos.branchId;
        resolvedDesigId = resolvedDesigId || pos.designationId;
        variance = evaluatePositionBudgetVariance({
          sanctionedHeadcount: pos.sanctionedHeadcount,
          filledHeadcount: pos.filledHeadcount,
          budgetedAnnualCtcPerSeat: Number(pos.budgetedAnnualCtcPerSeat),
          proposedOpenings: Number(openingsCount),
          targetAnnualCtc: Number(targetAnnualCtc),
        });
      }
    }

    if (!resolvedTitle?.trim()) return res.status(400).json({ error: "Role title is required." });

    const requisitionCode = `MPR-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const created = await db.manpowerRequisition.create({
      data: {
        tenantId,
        requisitionCode,
        positionId: positionId || null,
        departmentId: resolvedDeptId,
        branchId: resolvedBranchId,
        designationId: resolvedDesigId,
        roleTitle: String(resolvedTitle).trim(),
        requisitionType: variance?.requiresFinanceException ? "unbudgeted_exception" : requisitionType,
        openingsCount: Math.max(1, Number(openingsCount)),
        targetAnnualCtc: Number(targetAnnualCtc),
        justification: justification || null,
        requestedById: actor,
        status: "pending_approval",
      },
    });
    return res.status(201).json({ requisition: created, variance });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to raise manpower requisition." });
  }
});

hrWorkforcePlanningRouter.post("/requisitions/:id/approve", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || req.user?.userId || "Admin";
    const db = getTenantDb();
    const { decision = "approved", autoCreateJob = true } = req.body;

    const reqRec = await db.manpowerRequisition.findFirst({
      where: { id: req.params.id, tenantId },
      include: { branch: { select: { name: true } } },
    });
    if (!reqRec) return res.status(404).json({ error: "Manpower requisition not found." });

    if (decision === "rejected") {
      const updated = await db.manpowerRequisition.update({
        where: { id: reqRec.id },
        data: { status: "rejected", approvedBy: actor, approvedAt: new Date() },
      });
      return res.json({ requisition: updated });
    }

    let linkedJob: any = null;
    if (autoCreateJob && !reqRec.linkedJobPostingId) {
      const slugBase = reqRec.roleTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 120);
      const slug = `${slugBase}-${crypto.randomBytes(2).toString("hex")}`;
      const targetCtc = Number(reqRec.targetAnnualCtc || 0);

      linkedJob = await db.jobPosting.create({
        data: {
          tenantId,
          departmentId: reqRec.departmentId || null,
          branchId: reqRec.branchId || null,
          designationId: reqRec.designationId || null,
          title: reqRec.roleTitle,
          slug,
          jobCode: reqRec.requisitionCode,
          description:
            reqRec.justification ||
            `Approved manpower requisition ${reqRec.requisitionCode} for ${reqRec.openingsCount} opening(s).`,
          location: reqRec.branch?.name || "On-Site / Hybrid",
          salaryMin: targetCtc > 0 ? Math.round(targetCtc * 0.85) : null,
          salaryMax: targetCtc > 0 ? targetCtc : null,
          budgetMax: targetCtc > 0 ? targetCtc * reqRec.openingsCount : null,
          openingsCount: reqRec.openingsCount,
          headcountApproved: reqRec.openingsCount,
          isApproved: true,
          status: "published",
          publishedAt: new Date(),
          approvedAt: new Date(),
        },
      });
    }

    const updated = await db.manpowerRequisition.update({
      where: { id: reqRec.id },
      data: {
        status: linkedJob ? "job_posted" : "approved",
        approvedBy: actor,
        approvedAt: new Date(),
        linkedJobPostingId: linkedJob?.id || reqRec.linkedJobPostingId || null,
      },
    });

    return res.json({
      requisition: updated,
      jobPosting: linkedJob,
      message: linkedJob
        ? `Requisition approved and live ATS Job Posting (${linkedJob.jobCode}) created automatically.`
        : "Requisition approved.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to approve manpower requisition." });
  }
});
