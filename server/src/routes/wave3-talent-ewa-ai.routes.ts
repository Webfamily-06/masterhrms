import { Router, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { getTenantDb } from "../context/tenant-context";
import {
  answerNaturalLanguageHrQuery,
  calculateEarnedWageEligibility,
  computeBenchStrengthMetrics,
  computeSkillGap,
  scoreEmployeeFlightRisk,
} from "../services/wave3-enterprise-engine.service";
import { computeEnpsMetrics } from "../services/engagement-engine.service";

const HR_ADMIN_ROLES = [
  "super_admin",
  "tenant_admin",
  "company_admin",
  "hr_admin",
  "hr_manager",
  "hr",
  "payroll_admin",
];

function requireHrOrAdmin(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.some((r) => HR_ADMIN_ROLES.includes(r))) return next();
  return res.status(403).json({ error: "Forbidden: HR or Admin role required." });
}

async function resolveCurrentEmployee(db: any, tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  const email = req.user?.email;
  return db.employee.findFirst({
    where: { tenantId, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true, salary: true, departmentId: true },
  });
}

// =========================================================================
// A12: SUCCESSION PLANNING & SKILLS MATRIX (/api/hr/succession-skills, /api/me/career-skills)
// =========================================================================

export const hrSuccessionSkillsRouter = Router();
hrSuccessionSkillsRouter.use(requireAuth, resolveTenantContext, requireAddon("succession-skills"), requireHrOrAdmin);

hrSuccessionSkillsRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();

    const [skills, assessments, criticalRoles, departments, employees] = await Promise.all([
      db.competencySkill.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      db.employeeSkillAssessment.findMany({
        where: { tenantId },
        include: {
          employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
          skill: { select: { id: true, name: true, category: true } },
        },
        orderBy: { assessedAt: "desc" },
        take: 100,
      }),
      db.successionCriticalRole.findMany({
        where: { tenantId },
        include: {
          department: { select: { id: true, name: true } },
          incumbent: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          nominations: {
            include: {
              candidate: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.department.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.employee.findMany({
        where: { tenantId, status: { not: "terminated" } },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true },
        orderBy: { firstName: "asc" },
        take: 250,
      }),
    ]);

    const benchMetrics = computeBenchStrengthMetrics(criticalRoles as any[]);
    const enrichedAssessments = assessments.map((a: any) => ({
      ...a,
      gapInfo: computeSkillGap(a.currentLevel, a.targetLevel),
    }));

    return res.json({
      benchMetrics,
      skills,
      assessments: enrichedAssessments,
      criticalRoles,
      departments,
      employees,
      stats: {
        totalSkills: skills.length,
        totalAssessments: assessments.length,
        criticalSkillGaps: enrichedAssessments.filter((a: any) => a.gapInfo.status === "critical_gap").length,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load succession & skills overview." });
  }
});

hrSuccessionSkillsRouter.post("/skills", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { name, category = "technical", description, targetLevel = 4 } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: "Skill name is required." });
    const created = await db.competencySkill.create({
      data: {
        tenantId,
        name: String(name).trim(),
        category,
        description: description || null,
        targetLevel: Math.min(5, Math.max(1, Number(targetLevel || 4))),
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to add skill." });
  }
});

hrSuccessionSkillsRouter.post("/assessments", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actor = req.user?.email || "HR";
    const db = getTenantDb();
    const { employeeId, skillId, currentLevel = 3, targetLevel = 4, notes } = req.body;
    if (!employeeId || !skillId) return res.status(400).json({ error: "Employee and skill are required." });

    const saved = await db.employeeSkillAssessment.upsert({
      where: { employeeId_skillId: { employeeId, skillId } },
      create: {
        tenantId,
        employeeId,
        skillId,
        currentLevel: Math.min(5, Math.max(1, Number(currentLevel))),
        targetLevel: Math.min(5, Math.max(1, Number(targetLevel))),
        assessedBy: actor,
        notes: notes || null,
      },
      update: {
        currentLevel: Math.min(5, Math.max(1, Number(currentLevel))),
        targetLevel: Math.min(5, Math.max(1, Number(targetLevel))),
        assessedBy: actor,
        notes: notes ?? undefined,
        assessedAt: new Date(),
      },
    });
    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to record skill assessment." });
  }
});

hrSuccessionSkillsRouter.post("/critical-roles", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { roleTitle, departmentId, incumbentEmployeeId, criticality = "mission_critical", riskOfLoss = "medium" } = req.body;
    if (!roleTitle?.trim()) return res.status(400).json({ error: "Critical role title is required." });

    const created = await db.successionCriticalRole.create({
      data: {
        tenantId,
        roleTitle: String(roleTitle).trim(),
        departmentId: departmentId || null,
        incumbentEmployeeId: incumbentEmployeeId || null,
        criticality,
        riskOfLoss,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to register critical role." });
  }
});

hrSuccessionSkillsRouter.post("/critical-roles/:roleId/nominate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { candidateEmployeeId, readinessHorizon = "1_2_years", nineBoxCell, developmentPlanNotes } = req.body;
    if (!candidateEmployeeId) return res.status(400).json({ error: "Candidate employee is required." });

    const created = await db.successionNomination.create({
      data: {
        tenantId,
        criticalRoleId: req.params.roleId,
        candidateEmployeeId,
        readinessHorizon,
        nineBoxCell: nineBoxCell || null,
        developmentPlanNotes: developmentPlanNotes || null,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to nominate successor." });
  }
});

export const meSuccessionSkillsRouter = Router();
meSuccessionSkillsRouter.use(requireAuth, resolveTenantContext, requireAddon("succession-skills"));

meSuccessionSkillsRouter.get("/my-profile", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.json({ employee: null, assessments: [], nominations: [] });

    const [assessments, nominations] = await Promise.all([
      db.employeeSkillAssessment.findMany({
        where: { tenantId, employeeId: emp.id },
        include: { skill: true },
        orderBy: { assessedAt: "desc" },
      }),
      db.successionNomination.findMany({
        where: { tenantId, candidateEmployeeId: emp.id, status: "active" },
        include: { criticalRole: { include: { department: { select: { name: true } } } } },
      }),
    ]);

    return res.json({
      employee: emp,
      assessments: assessments.map((a: any) => ({ ...a, gapInfo: computeSkillGap(a.currentLevel, a.targetLevel) })),
      nominations,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load career skills profile." });
  }
});

// =========================================================================
// A13: EARNED WAGE ACCESS (/api/hr/ewa, /api/me/ewa)
// =========================================================================

export const hrEwaRouter = Router();
hrEwaRouter.use(requireAuth, resolveTenantContext, requireAddon("earned-wage-access"), requireHrOrAdmin);

hrEwaRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const [policy, requests] = await Promise.all([
      db.ewaPolicyConfig.findUnique({ where: { tenantId } }),
      db.ewaDrawdownRequest.findMany({
        where: { tenantId },
        include: { employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    return res.json({
      policy: policy || {
        maxDrawdownPctOfEarned: 50,
        flatConvenienceFeeInr: 49,
        minDaysWorkedRequired: 5,
        payoutAdapter: "sandbox_ewa_imps_v1",
        autoRecoverInPayroll: true,
        isActive: true,
      },
      requests,
      stats: {
        totalRequests: requests.length,
        disbursedAmountInr: Math.round(
          requests
            .filter((r: any) => ["disbursed", "recovered_in_payroll"].includes(r.status))
            .reduce((s: number, r: any) => s + Number(r.requestedAmountInr || 0), 0)
        ),
        pendingRecoveryInr: Math.round(
          requests
            .filter((r: any) => r.status === "disbursed")
            .reduce((s: number, r: any) => s + Number(r.requestedAmountInr || 0), 0)
        ),
        pendingApprovalCount: requests.filter((r: any) => r.status === "requested").length,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load EWA overview." });
  }
});

hrEwaRouter.put("/policy", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const {
      maxDrawdownPctOfEarned = 50,
      flatConvenienceFeeInr = 49,
      minDaysWorkedRequired = 5,
      payoutAdapter = "sandbox_ewa_imps_v1",
      autoRecoverInPayroll = true,
      isActive = true,
    } = req.body;

    const saved = await db.ewaPolicyConfig.upsert({
      where: { tenantId },
      create: {
        tenantId,
        maxDrawdownPctOfEarned: Number(maxDrawdownPctOfEarned),
        flatConvenienceFeeInr: Number(flatConvenienceFeeInr),
        minDaysWorkedRequired: Number(minDaysWorkedRequired),
        payoutAdapter,
        autoRecoverInPayroll: Boolean(autoRecoverInPayroll),
        isActive: Boolean(isActive),
      },
      update: {
        maxDrawdownPctOfEarned: Number(maxDrawdownPctOfEarned),
        flatConvenienceFeeInr: Number(flatConvenienceFeeInr),
        minDaysWorkedRequired: Number(minDaysWorkedRequired),
        payoutAdapter,
        autoRecoverInPayroll: Boolean(autoRecoverInPayroll),
        isActive: Boolean(isActive),
      },
    });
    return res.json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update EWA policy." });
  }
});

hrEwaRouter.post("/requests/:id/action", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const { action } = req.body; // disburse | recover | reject
    const existing = await db.ewaDrawdownRequest.findFirst({ where: { id: req.params.id, tenantId } });
    if (!existing) return res.status(404).json({ error: "EWA drawdown request not found." });

    let data: any = {};
    if (action === "disburse") {
      data = {
        status: "disbursed",
        payoutUtr: `IMPS-EWA-${Date.now().toString().slice(-8)}`,
        disbursedAt: new Date(),
      };
    } else if (action === "recover") {
      data = { status: "recovered_in_payroll", recoveredAt: new Date() };
    } else {
      data = { status: "rejected" };
    }

    const updated = await db.ewaDrawdownRequest.update({ where: { id: existing.id }, data });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to process EWA action." });
  }
});

export const meEwaRouter = Router();
meEwaRouter.use(requireAuth, resolveTenantContext, requireAddon("earned-wage-access"));

meEwaRouter.get("/my-ewa", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.json({ employee: null, eligibility: null, requests: [] });

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const monthStart = new Date(Date.UTC(year, month - 1, 1));

    const [policy, attCount, monthReqs, allReqs] = await Promise.all([
      db.ewaPolicyConfig.findUnique({ where: { tenantId } }),
      db.attendance.count({ where: { tenantId, employeeId: emp.id, date: { gte: monthStart } } }),
      db.ewaDrawdownRequest.findMany({
        where: { tenantId, employeeId: emp.id, periodMonth: month, periodYear: year, status: { not: "rejected" } },
      }),
      db.ewaDrawdownRequest.findMany({
        where: { tenantId, employeeId: emp.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    const daysWorkedSoFar = Math.max(attCount, Math.min(now.getDate(), 25)); // fallback to elapsed calendar working days if attendance not yet synced
    const drawnThisMonth = monthReqs.reduce((s: number, r: any) => s + Number(r.requestedAmountInr || 0), 0);

    const eligibility = calculateEarnedWageEligibility({
      monthlyNetBaseInr: Number(emp.salary || 45000),
      daysWorkedSoFar,
      maxDrawdownPctOfEarned: Number(policy?.maxDrawdownPctOfEarned ?? 50),
      alreadyDrawnThisMonthInr: drawnThisMonth,
      flatConvenienceFeeInr: Number(policy?.flatConvenienceFeeInr ?? 49),
      minDaysWorkedRequired: Number(policy?.minDaysWorkedRequired ?? 5),
    });

    return res.json({ employee: emp, eligibility, requests: allReqs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load EWA eligibility." });
  }
});

meEwaRouter.post("/drawdown", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const emp = await resolveCurrentEmployee(db, tenantId, req);
    if (!emp) return res.status(404).json({ error: "Employee profile not found." });

    const requestedAmount = Number(req.body.requestedAmountInr || 0);
    if (requestedAmount < 500) return res.status(400).json({ error: "Minimum drawdown amount is INR 500." });

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const policy = await db.ewaPolicyConfig.findUnique({ where: { tenantId } });
    const monthReqs = await db.ewaDrawdownRequest.findMany({
      where: { tenantId, employeeId: emp.id, periodMonth: month, periodYear: year, status: { not: "rejected" } },
    });
    const drawnThisMonth = monthReqs.reduce((s: number, r: any) => s + Number(r.requestedAmountInr || 0), 0);
    const daysWorkedSoFar = Math.min(now.getDate(), 25);

    const elig = calculateEarnedWageEligibility({
      monthlyNetBaseInr: Number(emp.salary || 45000),
      daysWorkedSoFar,
      maxDrawdownPctOfEarned: Number(policy?.maxDrawdownPctOfEarned ?? 50),
      alreadyDrawnThisMonthInr: drawnThisMonth,
      flatConvenienceFeeInr: Number(policy?.flatConvenienceFeeInr ?? 49),
      minDaysWorkedRequired: Number(policy?.minDaysWorkedRequired ?? 5),
    });

    if (requestedAmount > elig.maxEligibleInr) {
      return res.status(400).json({
        error: `Requested amount exceeds available accrued eligibility (Max INR ${elig.maxEligibleInr.toLocaleString("en-IN")}).`,
      });
    }

    const netDisbursed = Math.max(0, requestedAmount - elig.flatConvenienceFeeInr);
    const created = await db.ewaDrawdownRequest.create({
      data: {
        tenantId,
        employeeId: emp.id,
        requestCode: `EWA-${year}${String(month).padStart(2, "0")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
        periodMonth: month,
        periodYear: year,
        daysWorkedSoFar,
        earnedWageAccruedInr: elig.earnedWageAccruedInr,
        maxEligibleInr: elig.maxEligibleInr,
        requestedAmountInr: requestedAmount,
        convenienceFeeInr: elig.flatConvenienceFeeInr,
        netDisbursedInr: netDisbursed,
        status: "disbursed",
        payoutUtr: `SBX-IMPS-${Date.now().toString().slice(-8)}`,
        disbursedAt: new Date(),
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to execute EWA drawdown." });
  }
});

// =========================================================================
// A14: PEOPLE ANALYTICS & AI WORKFORCE INTELLIGENCE (/api/hr/people-analytics-ai)
// =========================================================================

export const hrPeopleAnalyticsAiRouter = Router();
hrPeopleAnalyticsAiRouter.use(requireAuth, resolveTenantContext, requireAddon("people-analytics-ai"), requireHrOrAdmin);

async function buildLivePeopleAnalytics(db: any, tenantId: string) {
  const today = new Date();
  const todayDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  const [employees, exits, enpsResponses, appraisals, presentToday] = await Promise.all([
    db.employee.findMany({
      where: { tenantId, status: { not: "terminated" } },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        position: true,
        gender: true,
        salary: true,
        joinedAt: true,
        department: { select: { name: true } },
      },
    }),
    db.employeeExit.count({ where: { tenantId } }),
    db.engagementSurveyResponse.findMany({ where: { tenantId }, select: { enpsScore: true }, take: 300 }),
    db.appraisalParticipant.findMany({
      where: { tenantId },
      select: { employeeId: true, calibratedRating: true, computedScore: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    db.attendance.count({ where: { tenantId, date: todayDate } }),
  ]);

  const ratingByEmp = new Map<string, number>();
  for (const a of appraisals as any[]) {
    if (!ratingByEmp.has(a.employeeId)) {
      const r = Number(a.calibratedRating ?? a.computedScore ?? 0);
      if (r > 0) ratingByEmp.set(a.employeeId, r);
    }
  }

  let femaleCount = 0;
  let maleCount = 0;
  let otherCount = 0;
  let monthlyPayrollBurnInr = 0;
  const deptCounts = new Map<string, { name: string; count: number; monthlyCost: number }>();

  const flightRiskList = (employees as any[]).map((e) => {
    const g = String(e.gender || "").toLowerCase();
    if (g.startsWith("f")) femaleCount++;
    else if (g.startsWith("m")) maleCount++;
    else otherCount++;

    const monthlySal = Number(e.salary || 0);
    monthlyPayrollBurnInr += monthlySal;
    const deptName = e.department?.name || "Unassigned";
    const curDept = deptCounts.get(deptName) || { name: deptName, count: 0, monthlyCost: 0 };
    curDept.count += 1;
    curDept.monthlyCost += monthlySal;
    deptCounts.set(deptName, curDept);

    const joined = e.joinedAt ? new Date(e.joinedAt) : today;
    const tenureMonths = Math.max(
      0,
      (today.getFullYear() - joined.getFullYear()) * 12 + (today.getMonth() - joined.getMonth())
    );
    const risk = scoreEmployeeFlightRisk({
      tenureMonths,
      lastAppraisalRating: ratingByEmp.get(e.id) ?? null,
      monthsSinceLastRevision: tenureMonths > 12 ? 15 : tenureMonths,
    });

    return {
      employeeId: e.id,
      employeeCode: e.employeeCode,
      employeeName: `${e.firstName} ${e.lastName}`.trim(),
      position: e.position || "Associate",
      departmentName: deptName,
      tenureMonths,
      ...risk,
    };
  });

  const activeHeadcount = employees.length;
  const femalePct = activeHeadcount > 0 ? Math.round((femaleCount / activeHeadcount) * 1000) / 10 : 0;
  const malePct = activeHeadcount > 0 ? Math.round((maleCount / activeHeadcount) * 1000) / 10 : 0;
  const enps = computeEnpsMetrics((enpsResponses as any[]).map((r) => r.enpsScore));
  const highRisk = flightRiskList.filter((f) => f.band === "high").sort((a, b) => b.riskScore - a.riskScore);

  return {
    metrics: {
      activeHeadcount,
      femaleCount,
      maleCount,
      otherCount,
      femalePct,
      malePct,
      monthlyPayrollBurnInr: Math.round(monthlyPayrollBurnInr),
      highFlightRiskCount: highRisk.length,
      attritionCount: exits,
      avgEnps: enps.totalResponses > 0 ? enps.enpsScore : null,
      presentTodayCount: presentToday,
    },
    departmentBreakdown: Array.from(deptCounts.values()).sort((a, b) => b.monthlyCost - a.monthlyCost),
    flightRiskWatchlist: flightRiskList.sort((a, b) => b.riskScore - a.riskScore).slice(0, 20),
  };
}

hrPeopleAnalyticsAiRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const data = await buildLivePeopleAnalytics(db, tenantId);
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to compute People Analytics." });
  }
});

hrPeopleAnalyticsAiRouter.post("/ask", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb();
    const question = String(req.body.question || "").trim();
    if (!question) return res.status(400).json({ error: "Question is required." });

    const { metrics } = await buildLivePeopleAnalytics(db, tenantId);
    const reply = answerNaturalLanguageHrQuery(question, metrics);
    return res.json({ question, ...reply, metricsSnapshot: metrics });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to answer HR query." });
  }
});
