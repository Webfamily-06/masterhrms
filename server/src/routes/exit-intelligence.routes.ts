import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  calculateNoticeBuyout,
  computeAttritionRootCauseBreakdown,
} from "../services/wave2-enterprise-engine.service";

const HR_EXIT_ROLES = ["super_admin", "tenant_admin", "company_admin", "hr_admin", "hr_manager", "hr"];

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

    const baseSalary = Number(monthlyBaseSalary ?? emp.salary ?? 0);
    const buyout = calculateNoticeBuyout({
      requiredNoticeDays: Number(requiredNoticeDays),
      servedNoticeDays: Number(servedNoticeDays),
      monthlyBaseSalary: baseSalary,
      employerWaived: Boolean(employerWaived),
    });

    const created = await db.exitIntelligenceRecord.create({
      data: {
        tenantId,
        employeeId: emp.id,
        employeeExitId: employeeExitId || null,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        employeeCode: emp.employeeCode,
        departmentName: emp.department?.name || null,
        lastWorkingDay: lastWorkingDay ? new Date(lastWorkingDay) : new Date(),
        requiredNoticeDays: Number(requiredNoticeDays),
        servedNoticeDays: Number(servedNoticeDays),
        shortfallDays: buyout.shortfallDays,
        monthlyBaseSalary: baseSalary,
        buyoutAmountInr: buyout.buyoutAmountInr,
        buyoutDirection: buyout.buyoutDirection,
        primaryExitReason,
        overallExperienceRating: overallExperienceRating != null ? Number(overallExperienceRating) : null,
        managerRating: managerRating != null ? Number(managerRating) : null,
        wouldRecommendCompany: Boolean(wouldRecommendCompany),
        exitInterviewAnswersJson: exitInterviewAnswersJson || null,
        rehireEligibility,
        rehireNotes: rehireNotes || null,
        alumniOptIn: Boolean(alumniOptIn),
        alumniEmail: alumniEmail || emp.email,
        alumniPhone: alumniPhone || emp.phone || null,
        boomerangStatus: "alumni",
      },
    });

    if (employeeExitId) {
      await db.employeeExit
        .updateMany({
          where: { id: employeeExitId, tenantId },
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
    const db = getTenantDb();
    const { boomerangStatus, rehireEligibility, rehireNotes } = req.body;
    const updated = await db.exitIntelligenceRecord.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        ...(boomerangStatus ? { boomerangStatus } : {}),
        ...(rehireEligibility ? { rehireEligibility } : {}),
        ...(rehireNotes !== undefined ? { rehireNotes } : {}),
      },
    });
    return res.json({ updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update alumni/boomerang record." });
  }
});
