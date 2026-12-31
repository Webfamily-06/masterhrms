import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  calculateNoticeBuyout,
  computeAttritionRootCauseBreakdown,
} from "../services/wave2-enterprise-engine.service";
import { AuditService } from "../services/audit.service";
import { LifecycleService } from "../services/lifecycle.service";
import { lockWorkspaceCapacity } from "../services/workspace-policy.service";

function normalizeRehireEligibility(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === "") return undefined;
  const norm = String(raw).trim().toLowerCase();
  if (norm === "not_eligible" || norm === "not eligible" || norm === "do_not_rehire") {
    return "ineligible";
  }
  return norm;
}

const HR_EXIT_ROLES = [
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
];
const VALID_BOOMERANG_STATUSES = ["alumni", "contacted", "interviewing", "rehired", "declined"];
const VALID_REHIRE_ELIGIBILITY = ["eligible", "conditional", "ineligible"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireExitAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_EXIT_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR Admin role required." });
}

export const hrExitIntelligenceRouter = Router();
hrExitIntelligenceRouter.use(
  requireAuth,
  resolveTenantContext,
  requireAddon("exit-intelligence"),
  requireExitAdmin
);

hrExitIntelligenceRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [records, exits, employees] = await Promise.all([
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (exitIntelligenceRecord) totals
      db.exitIntelligenceRecord.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      }),
      db.employeeExit.findMany({
        where: { tenantId },
        include: { employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, email: true, phone: true, department: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      db.employee.findMany({
        where: { tenantId },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, email: true, phone: true, department: { select: { name: true } } },
        orderBy: { firstName: "asc" },
        take: 200,
      }),
    ]);

    const analytics = computeAttritionRootCauseBreakdown(records as any[]);
    const alumniDirectory = records.filter((r: any) => r.alumniOptIn);

    return res.json({
      analytics,
      records,
      alumniDirectory,
      exits,
      employees,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load Exit 2.0 overview." });
  }
});

hrExitIntelligenceRouter.post("/records", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      employeeId,
      employeeExitId,
      lastWorkingDay,
      requiredNoticeDays = 60,
      servedNoticeDays = 60,
      monthlyBaseSalary,
      employerWaived = false,
      primaryExitReason = "career_growth",
      overallExperienceRating = 4,
      managerRating = 4,
      wouldRecommendCompany = true,
      rehireEligibility = "eligible",
      rehireNotes,
      alumniOptIn = true,
      alumniEmail,
      alumniPhone,
      exitInterviewAnswersJson,
    } = req.body;

    if (!employeeId) return res.status(400).json({ error: "Employee selection is required." });
    const emp = await db.employee.findFirst({
      where: { id: employeeId, tenantId },
      include: { department: { select: { name: true } } },
    });
    if (!emp) return res.status(404).json({ error: "Employee not found." });

    const existingExitRecord = await db.exitIntelligenceRecord.findFirst({
      where: { tenantId, employeeId: emp.id },
      select: { id: true },
    });
    if (existingExitRecord) {
      return res.status(409).json({ error: "An Exit 2.0 intelligence record already exists for this employee." });
    }

    const parsedReqNotice = Math.round(Number(requiredNoticeDays));
    const parsedServedNotice = Math.round(Number(servedNoticeDays));
    const baseSalary = Number(monthlyBaseSalary ?? emp.salary ?? 0);
    if (!Number.isFinite(parsedReqNotice) || parsedReqNotice < 0 || parsedReqNotice > 365) {
      return res.status(400).json({ error: "Required notice days must be an integer between 0 and 365." });
    }
    if (!Number.isFinite(parsedServedNotice) || parsedServedNotice < 0 || parsedServedNotice > 365) {
      return res.status(400).json({ error: "Served notice days must be an integer between 0 and 365." });
    }
    if (!Number.isFinite(baseSalary) || baseSalary < 0) {
      return res.status(400).json({ error: "Monthly base salary must be a non-negative number." });
    }
    const parsedExpRating =
      overallExperienceRating != null && overallExperienceRating !== ""
        ? Math.round(Number(overallExperienceRating))
        : null;
    const parsedMgrRating =
      managerRating != null && managerRating !== "" ? Math.round(Number(managerRating)) : null;
    if (parsedExpRating !== null && (!Number.isFinite(parsedExpRating) || parsedExpRating < 1 || parsedExpRating > 5)) {
      return res.status(400).json({ error: "Experience rating must be an integer between 1 and 5." });
    }
    if (parsedMgrRating !== null && (!Number.isFinite(parsedMgrRating) || parsedMgrRating < 1 || parsedMgrRating > 5)) {
      return res.status(400).json({ error: "Manager rating must be an integer between 1 and 5." });
    }
    const cleanEmail = String(alumniEmail || emp.email || "").trim().toLowerCase();
    if (cleanEmail && !EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: "Please provide a valid alumni email address." });
    }
    // P4-HR01-006: Resolve linked EmployeeExit (explicit or latest for employee) so LWD & exitInterviewConducted sync accurately
    let linkedExit: any = null;
    if (employeeExitId) {
      linkedExit = await db.employeeExit.findFirst({
        where: { id: employeeExitId, tenantId },
        select: { id: true, lastWorkingDay: true },
      });
      if (!linkedExit) {
        return res.status(404).json({ error: "Linked employee exit record not found in this workspace." });
      }
    } else if (typeof db.employeeExit?.findFirst === "function") {
      linkedExit = await db.employeeExit.findFirst({
        where: { tenantId, employeeId: emp.id },
        orderBy: { createdAt: "desc" },
        select: { id: true, lastWorkingDay: true },
      });
    }

    const effectiveExitId = linkedExit?.id || employeeExitId || null;
    const parsedLwd = lastWorkingDay
      ? new Date(lastWorkingDay)
      : linkedExit?.lastWorkingDay
      ? new Date(linkedExit.lastWorkingDay)
      : new Date();
    if (Number.isNaN(parsedLwd.getTime())) {
      return res.status(400).json({ error: "Invalid last working day date." });
    }

    const normalizedRehireEligibility = normalizeRehireEligibility(rehireEligibility) ?? "eligible";
    if (!VALID_REHIRE_ELIGIBILITY.includes(normalizedRehireEligibility)) {
      return res.status(400).json({ error: "Invalid rehire eligibility value." });
    }

    const buyout = calculateNoticeBuyout({
      requiredNoticeDays: parsedReqNotice,
      servedNoticeDays: parsedServedNotice,
      monthlyBaseSalary: baseSalary,
      employerWaived: Boolean(employerWaived),
    });

    const created = await db.exitIntelligenceRecord.create({
      data: {
        tenantId,
        employeeId: emp.id,
        employeeExitId: effectiveExitId,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeCode,
        departmentName: emp.department?.name || null,
        lastWorkingDay: parsedLwd,
        requiredNoticeDays: parsedReqNotice,
        servedNoticeDays: parsedServedNotice,
        shortfallDays: buyout.shortfallDays,
        monthlyBaseSalary: baseSalary,
        buyoutAmountInr: buyout.buyoutAmountInr,
        buyoutDirection: buyout.buyoutDirection,
        primaryExitReason,
        overallExperienceRating: parsedExpRating,
        managerRating: parsedMgrRating,
        wouldRecommendCompany: Boolean(wouldRecommendCompany),
        exitInterviewAnswersJson: exitInterviewAnswersJson || null,
        rehireEligibility: normalizedRehireEligibility,
        rehireNotes: rehireNotes || null,
        alumniOptIn: Boolean(alumniOptIn),
        alumniEmail: cleanEmail || emp.email,
        alumniPhone: alumniPhone || emp.phone || null,
        boomerangStatus: "alumni",
      },
    });

    if (effectiveExitId) {
      await db.employeeExit
        .updateMany({
          where: { id: effectiveExitId, tenantId },
          data: { exitInterviewConducted: true, exitInterviewDate: new Date() },
        })
        .catch(() => {});
    }

    return res.status(201).json({ record: created, buyout });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to record Exit 2.0 intelligence." });
  }
});

hrExitIntelligenceRouter.patch("/records/:id/boomerang", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.userId || "hr_admin";
    const db = getTenantDb();
    const { boomerangStatus, rehireEligibility, rehireNotes } = req.body;
    const normalizedEligibility = normalizeRehireEligibility(rehireEligibility);

    if (boomerangStatus && !VALID_BOOMERANG_STATUSES.includes(String(boomerangStatus))) {
      return res.status(400).json({ error: "Invalid boomerang status." });
    }
    if (normalizedEligibility && !VALID_REHIRE_ELIGIBILITY.includes(normalizedEligibility)) {
      return res.status(400).json({ error: "Invalid rehire eligibility." });
    }

    const existing = await db.exitIntelligenceRecord.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Exit intelligence record not found." });
    }

    const effectiveEligibility = normalizedEligibility || existing.rehireEligibility;
    const isRehireTransition =
      boomerangStatus === "rehired" && existing.boomerangStatus !== "rehired";

    if (isRehireTransition && effectiveEligibility === "ineligible") {
      return res.status(409).json({
        error: "Cannot mark an ineligible alumnus as rehired. Update rehire eligibility with justification first.",
        code: "REHIRE_INELIGIBLE",
      });
    }

    let reactivatedEmployee = false;
    const result = await db.$transaction(async (tx: any) => {
      if (isRehireTransition) {
        await lockWorkspaceCapacity(tx, tenantId, "employees", 1);
        if (existing.employeeId) {
          const linkedEmp = await tx.employee.findFirst({
            where: { id: existing.employeeId, tenantId },
            select: { id: true, status: true },
          });
          if (linkedEmp && linkedEmp.status !== "active") {
            await tx.employee.update({
              where: { id: linkedEmp.id },
              data: {
                status: "active",
                rehireEligible: true,
              },
            });
            reactivatedEmployee = true;
          }
        }
      }

      const upd = await tx.exitIntelligenceRecord.updateMany({
        where: { id: existing.id, tenantId },
        data: {
          ...(boomerangStatus ? { boomerangStatus } : {}),
          ...(normalizedEligibility ? { rehireEligibility: normalizedEligibility } : {}),
          ...(rehireNotes !== undefined ? { rehireNotes } : {}),
        },
      });

      await AuditService.logMutation(
        {
          tenantId,
          actorId,
          action: isRehireTransition ? "BOOMERANG_EMPLOYEE_REHIRED" : "BOOMERANG_STATUS_UPDATED",
          entityType: "ExitIntelligenceRecord",
          entityId: existing.id,
          oldState: {
            boomerangStatus: existing.boomerangStatus,
            rehireEligibility: existing.rehireEligibility,
          },
          newState: {
            boomerangStatus: boomerangStatus || existing.boomerangStatus,
            rehireEligibility: effectiveEligibility,
            reactivatedEmployee,
          },
        },
        tx
      ).catch(() => {});

      return upd;
    });

    if (isRehireTransition && existing.employeeId) {
      await LifecycleService.recordEvent({
        tenantId,
        employeeId: existing.employeeId,
        eventType: "REHIRED",
        effectiveDate: new Date(),
        previousState: { status: "terminated", boomerangStatus: existing.boomerangStatus },
        newState: { status: "active", boomerangStatus: "rehired" },
        changedFields: ["status"],
        actorId,
        source: "exit_intelligence",
        reason: rehireNotes || "Boomerang alumnus rehired via Exit Intelligence",
        referenceId: existing.id,
      }).catch(() => {});
    }

    return res.json({
      updatedCount: result.count,
      reactivatedEmployee,
      boomerangStatus: boomerangStatus || existing.boomerangStatus,
    });
  } catch (err: any) {
    const status = err?.status || err?.statusCode;
    if (status && status >= 400 && status < 500) {
      return res.status(status).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
    return res.status(500).json({ error: err.message || "Failed to update alumni/boomerang record." });
  }
});
