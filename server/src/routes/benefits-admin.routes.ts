import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  calculateBenefitTopUpDeduction,
  calculateCorporateNpsTaxShield,
  calculateEsopVesting,
} from "../services/wave2-enterprise-engine.service";

const HR_BENEFITS_ROLES = [
  "super_admin",
  "tenant_admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
  "payroll_admin",
];

function requireBenefitsAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_BENEFITS_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Payroll Admin role required." });
}

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  return db.employee.findFirst({
    where: { tenantId, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, taxRegime: true },
  });
}

// =========================================================================
// HR BENEFITS ADMINISTRATION API (/api/hr/benefits)
// =========================================================================

export const hrBenefitsRouter = Router();
hrBenefitsRouter.use(requireAuth, resolveTenantContext, requireAddon("benefits-admin"), requireBenefitsAdmin);

hrBenefitsRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [plans, enrollments, claims, esopGrants, employees] = await Promise.all([
      db.benefitPlan.findMany({
        where: { tenantId },
        include: { _count: { select: { enrollments: true } } },
        orderBy: { createdAt: "desc" },
      }),
      db.employeeBenefitEnrollment.findMany({
        where: { tenantId },
        include: {
          benefitPlan: { select: { id: true, name: true, planType: true, insurerName: true } },
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { enrolledAt: "desc" },
        take: 100,
      }),
      db.benefitClaim.findMany({
        where: { tenantId },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          enrollment: { include: { benefitPlan: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      db.esopGrant.findMany({
        where: { tenantId },
        include: { employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } } },
        orderBy: { grantDate: "desc" },
      }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, employeeCode: true, firstName: true, lastName: true },
        orderBy: { firstName: "asc" },
        take: 250,
      }),
    ]);

    const enrichedGrants = esopGrants.map((g: any) => ({
      ...g,
      vesting: calculateEsopVesting({
        totalOptions: g.totalOptions,
        grantDate: g.grantDate,
        vestingMonths: g.vestingMonths,
        cliffMonths: g.cliffMonths,
        exercisedOptions: g.exercisedOptions,
        exercisePriceInr: Number(g.exercisePriceInr),
        fairMarketValueInr: Number(g.fairMarketValueInr),
      }),
    }));

    return res.json({
      stats: {
        activePlans: plans.filter((p: any) => p.status === "active").length,
        enrolledEmployees: enrollments.length,
        monthlyPayrollDeductionsInr: Math.round(
          enrollments.reduce((s: number, e: any) => s + Number(e.monthlyPayrollDeduction || 0), 0)
        ),
        openClaims: claims.filter((c: any) => ["submitted", "under_review"].includes(c.status)).length,
        totalEsopOptions: esopGrants.reduce((s: number, g: any) => s + Number(g.totalOptions || 0), 0),
      },
      plans,
      enrollments,
      claims,
      esopGrants: enrichedGrants,
      employees,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load benefits overview." });
  }
});

hrBenefitsRouter.post("/plans", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      name,
      planType = "gmc_health",
      insurerName,
      policyNumber,
      baseSumInsured = 500000,
      employerContributionAnnual = 12000,
      employeeTopUpRatePct = 1.25,
      maxDependents = 5,
      enrollmentOpenUntil,
    } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: "Plan name is required." });

    const created = await db.benefitPlan.create({
      data: {
        tenantId,
        name: String(name).trim(),
        planType,
        insurerName: insurerName || null,
        policyNumber: policyNumber || null,
        baseSumInsured: Number(baseSumInsured),
        employerContributionAnnual: Number(employerContributionAnnual),
        employeeTopUpRatePct: Number(employeeTopUpRatePct),
        maxDependents: Number(maxDependents),
        enrollmentOpenUntil: enrollmentOpenUntil ? new Date(enrollmentOpenUntil) : null,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create benefit plan." });
  }
});

hrBenefitsRouter.post("/claims/:id/review", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { status, approvedAmount, remarks } = req.body;
    if (!["under_review", "approved", "settled", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Invalid claim status." });
    }
    const updated = await db.benefitClaim.updateMany({
      where: { id: req.params.id, tenantId },
      data: {
        status,
        approvedAmount: approvedAmount != null ? Number(approvedAmount) : undefined,
        remarks: remarks ?? undefined,
      },
    });
    return res.json({ updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update claim." });
  }
});

hrBenefitsRouter.post("/esop-grants", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      employeeId,
      grantDate,
      totalOptions,
      exercisePriceInr = 10,
      fairMarketValueInr = 250,
      vestingMonths = 48,
      cliffMonths = 12,
    } = req.body;
    if (!employeeId || !Number(totalOptions)) {
      return res.status(400).json({ error: "Employee and total options are required." });
    }

    const grantCode = `ESOP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const created = await db.esopGrant.create({
      data: {
        tenantId,
        employeeId,
        grantCode,
        grantDate: grantDate ? new Date(grantDate) : new Date(),
        totalOptions: Number(totalOptions),
        exercisePriceInr: Number(exercisePriceInr),
        fairMarketValueInr: Number(fairMarketValueInr),
        vestingMonths: Number(vestingMonths),
        cliffMonths: Number(cliffMonths),
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create ESOP grant." });
  }
});

// =========================================================================
// EMPLOYEE SELF-SERVICE BENEFITS, CLAIMS & ESOP (/api/me/benefits)
// =========================================================================

export const meBenefitsRouter = Router();
meBenefitsRouter.use(requireAuth, resolveTenantContext, requireAddon("benefits-admin"));

meBenefitsRouter.get("/my-benefits", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) {
      return res.json({ employee: null, availablePlans: [], enrollments: [], claims: [], esopGrants: [] });
    }

    const [availablePlans, enrollments, claims, esopGrants] = await Promise.all([
      db.benefitPlan.findMany({ where: { tenantId, status: "active" }, orderBy: { createdAt: "desc" } }),
      db.employeeBenefitEnrollment.findMany({
        where: { tenantId, employeeId: emp.id },
        include: { benefitPlan: true },
        orderBy: { enrolledAt: "desc" },
      }),
      db.benefitClaim.findMany({
        where: { tenantId, employeeId: emp.id },
        include: { enrollment: { include: { benefitPlan: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      db.esopGrant.findMany({
        where: { tenantId, employeeId: emp.id },
        orderBy: { grantDate: "desc" },
      }),
    ]);

    const annualBasic = Number(emp.salary || 0) * 12 * 0.5;
    const npsEstimate = calculateCorporateNpsTaxShield({
      annualBasicSalary: annualBasic,
      employerNpsPct: emp.taxRegime === "old" ? 10 : 14,
      taxRegime: emp.taxRegime === "old" ? "old" : "new",
    });

    return res.json({
      employee: emp,
      availablePlans,
      enrollments,
      claims,
      npsEstimate,
      esopGrants: esopGrants.map((g: any) => ({
        ...g,
        vesting: calculateEsopVesting({
          totalOptions: g.totalOptions,
          grantDate: g.grantDate,
          vestingMonths: g.vestingMonths,
          cliffMonths: g.cliffMonths,
          exercisedOptions: g.exercisedOptions,
          exercisePriceInr: Number(g.exercisePriceInr),
          fairMarketValueInr: Number(g.fairMarketValueInr),
        }),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load my benefits." });
  }
});

meBenefitsRouter.post("/enroll", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const { benefitPlanId, topUpSumInsured = 0, employerNpsPct, dependents = [] } = req.body;
    const plan = await db.benefitPlan.findFirst({ where: { id: benefitPlanId, tenantId, status: "active" } });
    if (!plan) return res.status(404).json({ error: "Active benefit plan not found." });

    const depList = Array.isArray(dependents) ? dependents.slice(0, plan.maxDependents) : [];
    const ded = calculateBenefitTopUpDeduction({
      topUpSumInsured: Number(topUpSumInsured || 0),
      ratePct: Number(plan.employeeTopUpRatePct || 1.25),
      dependentsCount: depList.length,
    });

    const ecardNumber = `ECARD-${plan.planType.slice(0, 3).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const created = await db.employeeBenefitEnrollment.create({
      data: {
        tenantId,
        benefitPlanId: plan.id,
        employeeId: emp.id,
        baseSumInsured: plan.baseSumInsured,
        topUpSumInsured: Number(topUpSumInsured || 0),
        annualEmployeeDeduction: ded.annualEmployeeDeduction,
        monthlyPayrollDeduction: ded.monthlyPayrollDeduction,
        employerNpsPct: employerNpsPct != null ? Number(employerNpsPct) : null,
        dependentsJson: depList,
        ecardNumber,
        status: "active",
      },
      include: { benefitPlan: true },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to enroll in benefit plan." });
  }
});

meBenefitsRouter.post("/claims", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const { enrollmentId, hospitalName, admissionDate, claimAmount, claimType = "cashless", remarks } = req.body;
    if (!enrollmentId || !hospitalName?.trim() || !Number(claimAmount)) {
      return res.status(400).json({ error: "Enrollment, hospital name, and claim amount are required." });
    }

    const claimNumber = `CLM-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const created = await db.benefitClaim.create({
      data: {
        tenantId,
        enrollmentId,
        employeeId: emp.id,
        claimNumber,
        hospitalName: String(hospitalName).trim(),
        admissionDate: admissionDate ? new Date(admissionDate) : new Date(),
        claimAmount: Number(claimAmount),
        claimType,
        remarks: remarks || null,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit insurance claim." });
  }
});
