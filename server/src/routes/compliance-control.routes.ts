import { Router, Response } from "express";
import { z } from "zod";
import { rawPrisma as prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { writeSuperAuditLog } from "../lib/super-audit";
import { StatutoryRuleRegistryService, CreateStatutoryRuleInput } from "../services/statutory-rule-registry.service";
import {
  calculateStatutoryEPF,
  calculateStatutoryESI,
  calculateProfessionalTax,
  calculateLabourWelfareFund,
  calculateGratuityAccrual,
  calculateAnnualTDS,
  computeEmployeePayrollBreakdown,
} from "../services/payroll-engine.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const complianceControlRouter = Router();

// Middleware: all compliance control routes require Super Admin authorization
complianceControlRouter.use(requireAuth, requireSuperAdmin);

const registryService = new StatutoryRuleRegistryService(prisma as any);

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => !val || /^https?:\/\//i.test(val), "sourceUrl must start with http:// or https://")
  .optional()
  .nullable();

const createDraftSchema = z.object({
  ruleIdentifier: z.string().trim().min(3, "ruleIdentifier must be at least 3 characters").max(120),
  ruleType: z.string().trim().min(2).max(40),
  category: z.string().trim().min(2).max(60).optional().default("CENTRAL_STATUTORY"),
  jurisdictionLevel: z.enum(["CENTRAL", "STATE"]).optional().default("CENTRAL"),
  stateCode: z.string().trim().min(2).max(16).optional().default("ALL"),
  applicableCategory: z.string().trim().max(60).optional().default("ALL"),
  financialYear: z.string().trim().regex(/^\d{4}-\d{4}$/, "financialYear must match YYYY-YYYY").optional().default("2026-2027"),
  configJson: z.record(z.any()),
  version: z.coerce.number().int().positive().max(10000).optional(),
  effectiveFrom: z.string().trim().min(4),
  effectiveTo: z.string().trim().optional().nullable(),
  sourceAuthority: z.string().trim().max(240).optional().nullable(),
  notificationRef: z.string().trim().max(240).optional().nullable(),
  sourceUrl: optionalSafeUrlSchema,
  changeLog: z.string().trim().max(2000).optional().nullable(),
  isGlobal: z.boolean().optional().default(true),
  tenantId: z.string().trim().optional().nullable(),
});

const updateDraftSchema = z.object({
  configJson: z.record(z.any()).optional(),
  effectiveFrom: z.string().trim().min(4).optional(),
  effectiveTo: z.string().trim().optional().nullable(),
  sourceAuthority: z.string().trim().max(240).optional().nullable(),
  notificationRef: z.string().trim().max(240).optional().nullable(),
  sourceUrl: optionalSafeUrlSchema,
  changeLog: z.string().trim().max(2000).optional().nullable(),
});

const simulationScenarioSchema = z.object({
  label: z.string().trim().min(1).max(120),
  monthlyGross: z.coerce.number().finite().positive().max(100_000_000),
  basic: z.coerce.number().finite().positive().max(100_000_000).optional(),
});

const simulateBodySchema = z.object({
  candidateRule: z.object({
    ruleType: z.string().trim().min(2).max(40),
    stateCode: z.string().trim().max(16).optional(),
    configJson: z.record(z.any()),
  }),
  state: z.string().trim().min(2).max(16).optional().default("TN"),
  regime: z.enum(["new", "old"]).optional().default("new"),
  scenarios: z.array(simulationScenarioSchema).min(1).max(100, "At most 100 simulation scenarios are allowed per request").optional(),
});

/**
 * GET /api/super/compliance/rules
 * Searchable, filterable statutory rule registry with audit details
 */
complianceControlRouter.get("/rules", async (req: AuthRequest, res: Response) => {
  try {
    const {
      category,
      ruleType,
      stateCode,
      jurisdictionLevel,
      publicationStatus,
      financialYear,
      search,
      limit = "50",
      offset = "0",
    } = req.query;

    const where: any = {};

    if (category) where.category = String(category);
    if (ruleType) where.ruleType = String(ruleType).toUpperCase();
    if (stateCode) where.stateCode = String(stateCode).toUpperCase();
    if (jurisdictionLevel) where.jurisdictionLevel = String(jurisdictionLevel).toUpperCase();
    if (publicationStatus) where.publicationStatus = String(publicationStatus).toLowerCase();
    if (financialYear) where.financialYear = String(financialYear);

    if (search) {
      where.OR = [
        { ruleIdentifier: { contains: String(search), mode: "insensitive" } },
        { ruleType: { contains: String(search), mode: "insensitive" } },
        { stateCode: { contains: String(search), mode: "insensitive" } },
        { sourceAuthority: { contains: String(search), mode: "insensitive" } },
      ];
    }

    const take = Math.min(parseInt(String(limit), 10) || 50, 100);
    const skip = parseInt(String(offset), 10) || 0;

    const [rules, totalCount] = await Promise.all([
      prisma.statutoryRule.findMany({
        where,
        orderBy: [{ ruleType: "asc" }, { stateCode: "asc" }, { version: "desc" }, { effectiveFrom: "desc" }],
        take,
        skip,
        include: {
          auditLogs: {
            orderBy: { createdAt: "desc" },
            take: 5,
          },
        },
      }),
      prisma.statutoryRule.count({ where }),
    ]);

    return res.json({
      success: true,
      count: rules.length,
      totalCount,
      rules,
    });
  } catch (err: any) {
    console.error("[GET /api/super/compliance/rules] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch statutory rule registry." });
  }
});

/**
 * GET /api/super/compliance/rules/:id
 * Retrieve a single rule with audit log history and linked previous versions
 */
complianceControlRouter.get("/rules/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const rule = await prisma.statutoryRule.findUnique({
      where: { id },
      include: {
        auditLogs: {
          orderBy: { createdAt: "desc" },
          take: 100,
        },
      },
    });

    if (!rule) {
      return res.status(404).json({ error: "Statutory rule not found." });
    }

    let previousVersion: any = null;
    if (rule.previousVersionId) {
      previousVersion = await prisma.statutoryRule.findUnique({
        where: { id: rule.previousVersionId },
      });
    }

    return res.json({
      success: true,
      rule,
      previousVersion,
      auditLogs: rule.auditLogs,
    });
  } catch (err: any) {
    console.error(`[GET /api/super/compliance/rules/${req.params.id}] error:`, err);
    return res.status(500).json({ error: err.message || "Failed to fetch rule details." });
  }
});

/**
 * POST /api/super/compliance/rules/draft
 * Create a new statutory rule draft with effective-date scheduling and source metadata
 */
complianceControlRouter.post("/rules/draft", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createDraftSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid statutory rule draft payload.",
        details: parsed.error.issues,
      });
    }
    const {
      ruleIdentifier,
      ruleType,
      category,
      jurisdictionLevel,
      stateCode,
      applicableCategory,
      financialYear,
      configJson,
      version,
      effectiveFrom,
      effectiveTo,
      sourceAuthority,
      notificationRef,
      sourceUrl,
      changeLog,
      isGlobal,
      tenantId,
    } = parsed.data;
    const fromDate = new Date(effectiveFrom);
    if (Number.isNaN(fromDate.getTime())) {
      return res.status(400).json({ error: "Invalid effectiveFrom date." });
    }
    if (effectiveTo) {
      const toDate = new Date(effectiveTo);
      if (Number.isNaN(toDate.getTime()) || toDate <= fromDate) {
        return res.status(400).json({ error: "effectiveTo must be a valid date strictly after effectiveFrom." });
      }
    }

    const actorEmail = req.user?.email || (req.user as any)?.id || "system";

    const draft = await registryService.createDraft({
      tenantId: isGlobal ? null : (tenantId || null),
      ruleIdentifier,
      ruleType: String(ruleType).toUpperCase(),
      category: category as any,
      jurisdictionLevel: jurisdictionLevel as any,
      stateCode: stateCode ? String(stateCode).toUpperCase() : "ALL",
      applicableCategory,
      configJson,
      version: version ? Number(version) : undefined,
      effectiveFrom,
      effectiveTo: effectiveTo || null,
      financialYear,
      sourceAuthority: sourceAuthority || undefined,
      notificationRef: notificationRef || undefined,
      sourceUrl: sourceUrl || undefined,
      changeLog: changeLog || undefined,
      isGlobal: Boolean(isGlobal),
      actorEmail,
      actorRole: "SUPER_ADMIN",
    });

    await writeSuperAuditLog(req, {
      action: "compliance_rule.draft_create",
      entityType: "StatutoryRule",
      entityId: draft.id,
      after: { ruleIdentifier: draft.ruleIdentifier, ruleType: draft.ruleType, version: draft.version },
    });

    return res.status(201).json({
      success: true,
      message: `Draft statutory rule ${ruleIdentifier} v${draft.version} created successfully.`,
      rule: draft,
    });
  } catch (err: any) {
    console.error("[POST /api/super/compliance/rules/draft] error:", err);
    return res.status(400).json({ error: err.message || "Failed to create draft statutory rule." });
  }
});

/**
 * PUT /api/super/compliance/rules/:id
 * Update an existing draft statutory rule
 */
complianceControlRouter.put("/rules/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.statutoryRule.findUnique({ where: { id } });

    if (!existing) {
      return res.status(404).json({ error: "Statutory rule not found." });
    }

    if (existing.publicationStatus !== "draft" && existing.publicationStatus !== "under_review") {
      return res.status(400).json({
        error: `Cannot modify rule in status '${existing.publicationStatus}'. Only draft or under_review rules can be edited.`,
      });
    }

    const parsed = updateDraftSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid draft update payload.",
        details: parsed.error.issues,
      });
    }
    const {
      configJson,
      effectiveFrom,
      effectiveTo,
      sourceAuthority,
      notificationRef,
      sourceUrl,
      changeLog,
    } = parsed.data;

    const fromDate = effectiveFrom ? new Date(effectiveFrom) : existing.effectiveFrom;
    const toDate = effectiveTo !== undefined ? (effectiveTo ? new Date(effectiveTo) : null) : existing.effectiveTo;

    if (toDate && toDate <= fromDate) {
      return res.status(400).json({ error: "effectiveTo must be strictly after effectiveFrom." });
    }

    const updated = await prisma.statutoryRule.update({
      where: { id },
      data: {
        ...(configJson ? { configJson } : {}),
        effectiveFrom: fromDate,
        effectiveTo: toDate,
        ...(sourceAuthority !== undefined ? { sourceAuthority } : {}),
        ...(notificationRef !== undefined ? { notificationRef } : {}),
        ...(sourceUrl !== undefined ? { sourceUrl } : {}),
        ...(changeLog ? { changeLog } : {}),
      },
    });

    const actorEmail = req.user?.email || (req.user as any)?.id || "system";

    await prisma.statutoryRuleAuditLog.create({
      data: {
        ruleId: id,
        action: "DRAFT_UPDATED",
        actorEmail,
        actorRole: "SUPER_ADMIN",
        beforeState: existing as any,
        afterState: updated as any,
        notes: `Updated draft v${updated.version}`,
      },
    });

    await writeSuperAuditLog(req, {
      action: "compliance_rule.draft_update",
      entityType: "StatutoryRule",
      entityId: id,
      after: { ruleIdentifier: updated.ruleIdentifier, version: updated.version },
    });

    return res.json({
      success: true,
      message: "Statutory rule draft updated successfully.",
      rule: updated,
    });
  } catch (err: any) {
    console.error(`[PUT /api/super/compliance/rules/${req.params.id}] error:`, err);
    return res.status(500).json({ error: err.message || "Failed to update draft rule." });
  }
});

/**
 * POST /api/super/compliance/rules/:id/submit
 * Submit a draft rule for compliance review (Maker-Checker Step 1)
 */
complianceControlRouter.post("/rules/:id/submit", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const actorEmail = req.user?.email || (req.user as any)?.id || "system";

    const updated = await registryService.submitForReview(id, actorEmail, "SUPER_ADMIN");
    await writeSuperAuditLog(req, { action: "compliance_rule.submit", entityType: "StatutoryRule", entityId: id, after: { status: updated.publicationStatus } });

    return res.json({
      success: true,
      message: "Rule successfully submitted for compliance review.",
      rule: updated,
    });
  } catch (err: any) {
    console.error(`[POST /api/super/compliance/rules/${req.params.id}/submit] error:`, err);
    return res.status(400).json({ error: err.message || "Failed to submit rule for review." });
  }
});

/**
 * POST /api/super/compliance/rules/:id/approve
 * Compliance review approval (Maker-Checker Step 2)
 */
complianceControlRouter.post("/rules/:id/approve", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const actorEmail = req.user?.email || "compliance@masterhrms.com";
    // Maker-checker is ALWAYS enforced server-side; clients cannot opt out of self-approval protection.
    const enforceMakerChecker = true;

    const updated = await registryService.approveRule(
      id,
      actorEmail,
      "COMPLIANCE_OFFICER",
      Boolean(enforceMakerChecker)
    );
    await writeSuperAuditLog(req, { action: "compliance_rule.approve", entityType: "StatutoryRule", entityId: id, after: { status: updated.publicationStatus } });

    return res.json({
      success: true,
      message: "Rule approved for publication.",
      rule: updated,
    });
  } catch (err: any) {
    console.error(`[POST /api/super/compliance/rules/${req.params.id}/approve] error:`, err);
    return res.status(400).json({ error: err.message || "Failed to approve rule." });
  }
});

/**
 * POST /api/super/compliance/rules/:id/publish
 * Publish & activate an approved statutory rule (Maker-Checker Step 3)
 * Automatically marks previous active version as superseded.
 */
complianceControlRouter.post("/rules/:id/publish", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const actorEmail = req.user?.email || (req.user as any)?.id || "system";

    const published = await registryService.publishRule(id, actorEmail, "SUPER_ADMIN");
    await writeSuperAuditLog(req, { action: "compliance_rule.publish", entityType: "StatutoryRule", entityId: id, after: { ruleIdentifier: published.ruleIdentifier, version: published.version } });

    return res.json({
      success: true,
      message: `Rule ${published.ruleIdentifier} v${published.version} successfully published and activated.`,
      rule: published,
    });
  } catch (err: any) {
    console.error(`[POST /api/super/compliance/rules/${req.params.id}/publish] error:`, err);
    return res.status(400).json({ error: err.message || "Failed to publish rule." });
  }
});

/**
 * POST /api/super/compliance/rules/:id/rollback
 * Rollback active rule to previous approved version
 */
complianceControlRouter.post("/rules/:id/rollback", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { targetVersionId } = req.body;

    if (!targetVersionId) {
      return res.status(400).json({ error: "targetVersionId is required for rollback." });
    }

    const actorEmail = req.user?.email || (req.user as any)?.id || "system";
    const restored = await registryService.rollbackRule(id, targetVersionId, actorEmail, "SUPER_ADMIN");
    await writeSuperAuditLog(req, { action: "compliance_rule.rollback", entityType: "StatutoryRule", entityId: id, after: { targetVersionId, restoredVersion: restored.version } });

    return res.json({
      success: true,
      message: `Successfully rolled back to v${restored.version}.`,
      rule: restored,
    });
  } catch (err: any) {
    console.error(`[POST /api/super/compliance/rules/${req.params.id}/rollback] error:`, err);
    return res.status(400).json({ error: err.message || "Failed to rollback rule." });
  }
});

/**
 * POST /api/super/compliance/simulate
 * Impact simulation for representative employee scenarios
 * Compares current active rule configuration vs proposed candidate rule configuration
 */
complianceControlRouter.post("/simulate", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = simulateBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid simulation request payload.",
        details: parsed.error.issues,
      });
    }
    const {
      candidateRule,
      state,
      regime,
      scenarios = [
        { label: "Junior Staff (₹15,000)", monthlyGross: 15000, basic: 7500 },
        { label: "Mid-level Associate (₹25,000)", monthlyGross: 25000, basic: 12500 },
        { label: "Senior Engineer (₹65,000)", monthlyGross: 65000, basic: 32500 },
        { label: "Lead Manager (₹1,25,000)", monthlyGross: 125000, basic: 62500 },
        { label: "Executive (₹2,50,000)", monthlyGross: 250000, basic: 125000 },
      ],
    } = parsed.data;

    // Resolve currently active rules
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /simulate (statutoryRule) requires complete scoped set for transactional/business integrity
    const activeRules = await prisma.statutoryRule.findMany({
      where: {
        publicationStatus: "published",
        isActive: true,
        OR: [
          { stateCode: "ALL" },
          { stateCode: state.toUpperCase() },
        ],
      },
    });

    // Create synthetic candidate rule with HIGH precedence for candidate run
    const candidateSynthetic = {
      ...candidateRule,
      id: "candidate-sim-id",
      version: 9999,
      publicationStatus: "published",
      isActive: true,
      effectiveFrom: new Date("2026-04-01"),
      effectiveTo: null,
    };

    // Filter out existing rule of same ruleType/stateCode and inject candidate
    const candidateRules = [
      ...activeRules.filter(
        (r) => !(r.ruleType === candidateRule.ruleType && r.stateCode === (candidateRule.stateCode || "ALL"))
      ),
      candidateSynthetic,
    ];

    const results = scenarios.map((sc: any) => {
      const basic = sc.basic || sc.monthlyGross * 0.5;
      const hra = sc.monthlyGross * 0.2;
      const allowance = sc.monthlyGross - basic - hra;

      const employeeMock = {
        id: "sim-emp-1",
        employeeCode: "SIM001",
        firstName: "Simulation",
        lastName: "Scenario",
        email: "sim@masterhrms.internal",
        baseMonthlyCtc: sc.monthlyGross,
        taxRegime: regime as any,
        state,
        pfEligible: true,
        esiEligible: true,
        ptEligible: true,
        tdsEligible: true,
      };

      const attendanceMock = {
        totalWorkingDays: 30,
        payableDays: 30,
        lossOfPayDays: 0,
        presentDays: 30,
        halfDays: 0,
        approvedLeaveDays: 0,
        prorationFactor: 1.0,
      };

      // 1. Current Active Baseline Run
      const baseline = computeEmployeePayrollBreakdown(
        employeeMock,
        attendanceMock,
        {
          periodMonth: 4,
          periodYear: 2026,
          statutoryRules: activeRules as any,
        }
      );

      // 2. Candidate Run
      const proposed = computeEmployeePayrollBreakdown(
        employeeMock,
        attendanceMock,
        {
          periodMonth: 4,
          periodYear: 2026,
          statutoryRules: candidateRules as any,
        }
      );

      const epfDiff = proposed.deductions.providentFund - baseline.deductions.providentFund;
      const esiDiff = proposed.deductions.esi - baseline.deductions.esi;
      const ptDiff = proposed.deductions.professionalTax - baseline.deductions.professionalTax;
      const lwfDiff = proposed.deductions.lwf - baseline.deductions.lwf;
      const tdsDiff = proposed.deductions.tds - baseline.deductions.tds;
      const netPayDiff = proposed.netPay - baseline.netPay;
      const employerCostDiff = proposed.employerContributions.totalEmployerCost - baseline.employerContributions.totalEmployerCost;

      return {
        scenario: sc.label,
        monthlyGross: sc.monthlyGross,
        baseline: {
          epfEmployee: baseline.deductions.providentFund,
          esiEmployee: baseline.deductions.esi,
          pt: baseline.deductions.professionalTax,
          lwfEmployee: baseline.deductions.lwf,
          tds: baseline.deductions.tds,
          netPay: baseline.netPay,
          epfEmployer: baseline.employerContributions.epf,
          esiEmployer: baseline.employerContributions.esiEmployer,
          gratuityAccrual: baseline.employerContributions.gratuityAccrual,
          totalEmployerCost: baseline.employerContributions.totalEmployerCost,
        },
        proposed: {
          epfEmployee: proposed.deductions.providentFund,
          esiEmployee: proposed.deductions.esi,
          pt: proposed.deductions.professionalTax,
          lwfEmployee: proposed.deductions.lwf,
          tds: proposed.deductions.tds,
          netPay: proposed.netPay,
          epfEmployer: proposed.employerContributions.epf,
          esiEmployer: proposed.employerContributions.esiEmployer,
          gratuityAccrual: proposed.employerContributions.gratuityAccrual,
          totalEmployerCost: proposed.employerContributions.totalEmployerCost,
        },
        variance: {
          epfEmployee: Math.round(epfDiff * 100) / 100,
          esiEmployee: Math.round(esiDiff * 100) / 100,
          pt: Math.round(ptDiff * 100) / 100,
          lwfEmployee: Math.round(lwfDiff * 100) / 100,
          tds: Math.round(tdsDiff * 100) / 100,
          netPay: Math.round(netPayDiff * 100) / 100,
          employerTotalCostVariance: Math.round(employerCostDiff * 100) / 100,
        },
      };
    });

    return res.json({
      success: true,
      ruleType: candidateRule.ruleType,
      state,
      regime,
      scenariosEvaluated: scenarios.length,
      results,
    });
  } catch (err: any) {
    console.error("[POST /api/super/compliance/simulate] error:", err);
    return res.status(500).json({ error: err.message || "Failed to run compliance impact simulation." });
  }
});

/**
 * GET /api/super/compliance/audit-trail
 * Fetch immutable audit logs for statutory rule changes
 */
complianceControlRouter.get("/audit-trail", async (req: AuthRequest, res: Response) => {
  try {
    const { ruleId, limit = "100" } = req.query;

    const where: any = {};
    if (ruleId) where.ruleId = String(ruleId);

    const take = Math.min(parseInt(String(limit), 10) || 100, 200);

    const logs = await prisma.statutoryRuleAuditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      include: {
        rule: {
          select: {
            ruleIdentifier: true,
            ruleType: true,
            version: true,
            stateCode: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (err: any) {
    console.error("[GET /api/super/compliance/audit-trail] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch statutory audit logs." });
  }
});

/**
 * GET /api/super/compliance/affected-tenants
 * Identifies tenants affected by a statutory rule amendment
 */
complianceControlRouter.get("/affected-tenants", async (req: AuthRequest, res: Response) => {
  try {
    const { jurisdiction = "CENTRAL", stateCode = "ALL" } = req.query;
    const juris = String(jurisdiction).toUpperCase();
    const state = String(stateCode).toUpperCase().trim();

    // CENTRAL rules (or ALL states) affect every workspace; STATE rules only affect workspaces
    // that employ staff in that state (by work state code or residential state).
    const isStateScoped = juris !== "CENTRAL" && state && state !== "ALL";
    const where: any = isStateScoped
      ? {
          employees: {
            some: {
              OR: [
                { workStateCode: { equals: state, mode: "insensitive" } },
                { state: { equals: state, mode: "insensitive" } },
              ],
            },
          },
        }
      : {};

    const tenants = await prisma.tenant.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        _count: {
          select: { employees: true },
        },
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({
      success: true,
      jurisdiction: juris,
      stateCode: state,
      affectedTenantsCount: tenants.length,
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        employeeCount: t._count.employees,
      })),
    });
  } catch (err: any) {
    console.error("[GET /api/super/compliance/affected-tenants] error:", err);
    return res.status(500).json({ error: err.message || "Failed to identify affected tenants." });
  }
});
