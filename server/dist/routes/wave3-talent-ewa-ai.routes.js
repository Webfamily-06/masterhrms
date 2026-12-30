"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrPeopleAnalyticsAiRouter = exports.meEwaRouter = exports.hrEwaRouter = exports.meSuccessionSkillsRouter = exports.hrSuccessionSkillsRouter = void 0;
exports.invalidateSuccessionOverviewCache = invalidateSuccessionOverviewCache;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const wave3_enterprise_engine_service_1 = require("../services/wave3-enterprise-engine.service");
const engagement_engine_service_1 = require("../services/engagement-engine.service");
const pagination_1 = require("../lib/pagination");
const HR_ADMIN_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "payroll_admin",
];
const VALID_SKILL_CATEGORIES = ["technical", "leadership", "domain", "compliance", "functional", "soft_skills"];
const VALID_EWA_ACTIONS = ["disburse", "recover", "reject"];
const VALID_EWA_ADAPTERS = [
    "sandbox_ewa_imps_v1",
    "refyne",
    "salaryse",
    "razorpayx",
    "razorpayx_imps",
    "cashfree_payouts",
    "manual_neft",
];
function requireHrOrAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_ADMIN_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Admin role required." });
}
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    const email = req.user?.email;
    return db.employee.findFirst({
        where: { tenantId, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true, salary: true, departmentId: true },
    });
}
// =========================================================================
// A12: SUCCESSION PLANNING & SKILLS MATRIX (/api/hr/succession-skills, /api/me/career-skills)
// =========================================================================
exports.hrSuccessionSkillsRouter = (0, express_1.Router)();
exports.hrSuccessionSkillsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("succession-skills"), requireHrOrAdmin);
const SUCCESSION_OVERVIEW_CACHE_TTL_MS = 15_000;
const successionOverviewCache = new Map();
function invalidateSuccessionOverviewCache(tenantId) {
    if (!tenantId) {
        const count = successionOverviewCache.size;
        successionOverviewCache.clear();
        return count;
    }
    return successionOverviewCache.delete(tenantId) ? 1 : 0;
}
exports.hrSuccessionSkillsRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const now = Date.now();
        const bypassCache = req.query.refresh === "true" || req.query.nocache === "1";
        if (!bypassCache) {
            const cached = successionOverviewCache.get(tenantId);
            if (cached && cached.expiresAt > now) {
                return res.json(cached.payload);
            }
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const [skills, assessments, criticalRoles, departments, employees] = await Promise.all([
            db.competencySkill.findMany({
                where: { tenantId },
                select: { id: true, name: true, category: true, description: true, targetLevel: true, createdAt: true },
                orderBy: { name: "asc" },
                take: 200,
            }),
            db.employeeSkillAssessment.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    employeeId: true,
                    skillId: true,
                    currentLevel: true,
                    targetLevel: true,
                    assessedBy: true,
                    notes: true,
                    assessedAt: true,
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
                    skill: { select: { id: true, name: true, category: true } },
                },
                orderBy: { assessedAt: "desc" },
                take: 100,
            }),
            db.successionCriticalRole.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    roleTitle: true,
                    departmentId: true,
                    incumbentEmployeeId: true,
                    criticality: true,
                    riskOfLoss: true,
                    createdAt: true,
                    department: { select: { id: true, name: true } },
                    incumbent: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                    nominations: {
                        select: {
                            id: true,
                            criticalRoleId: true,
                            candidateEmployeeId: true,
                            readinessHorizon: true,
                            nineBoxCell: true,
                            developmentPlanNotes: true,
                            status: true,
                            createdAt: true,
                            candidate: { select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true } },
                        },
                    },
                },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            db.department.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                orderBy: { name: "asc" },
                take: 150,
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true },
                orderBy: { firstName: "asc" },
                take: 250,
            }),
        ]);
        const benchMetrics = (0, wave3_enterprise_engine_service_1.computeBenchStrengthMetrics)(criticalRoles);
        const enrichedAssessments = assessments.map((a) => ({
            ...a,
            gapInfo: (0, wave3_enterprise_engine_service_1.computeSkillGap)(a.currentLevel, a.targetLevel),
        }));
        const payload = {
            benchMetrics,
            skills,
            assessments: enrichedAssessments,
            criticalRoles,
            departments,
            employees,
            stats: {
                totalSkills: skills.length,
                totalAssessments: assessments.length,
                criticalSkillGaps: enrichedAssessments.filter((a) => a.gapInfo.status === "critical_gap").length,
            },
        };
        if (successionOverviewCache.size >= 300) {
            const oldestKey = successionOverviewCache.keys().next().value;
            if (oldestKey !== undefined)
                successionOverviewCache.delete(oldestKey);
        }
        successionOverviewCache.set(tenantId, { payload, expiresAt: now + SUCCESSION_OVERVIEW_CACHE_TTL_MS });
        return res.json(payload);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load succession & skills overview." });
    }
});
exports.hrSuccessionSkillsRouter.post("/skills", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, category = "technical", description, targetLevel = 4 } = req.body;
        const cleanName = String(name || "").trim();
        if (!cleanName)
            return res.status(400).json({ error: "Skill name is required." });
        if (!VALID_SKILL_CATEGORIES.includes(String(category))) {
            return res.status(400).json({ error: "Invalid skill category." });
        }
        const parsedTarget = Math.round(Number(targetLevel ?? 4));
        if (!Number.isFinite(parsedTarget) || parsedTarget < 1 || parsedTarget > 5) {
            return res.status(400).json({ error: "Target level must be an integer between 1 and 5." });
        }
        const created = await db.competencySkill.create({
            data: {
                tenantId,
                name: cleanName,
                category,
                description: description ? String(description).trim() : null,
                targetLevel: parsedTarget,
            },
        });
        invalidateSuccessionOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        if (err?.code === "P2002") {
            return res.status(409).json({ error: "A competency skill with this name already exists." });
        }
        return res.status(500).json({ error: err.message || "Failed to add skill." });
    }
});
exports.hrSuccessionSkillsRouter.post("/assessments", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || "HR";
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, skillId, currentLevel = 3, targetLevel = 4, notes } = req.body;
        if (!employeeId || !skillId)
            return res.status(400).json({ error: "Employee and skill are required." });
        const parsedCurrent = Math.round(Number(currentLevel));
        const parsedTarget = Math.round(Number(targetLevel));
        if (!Number.isFinite(parsedCurrent) || parsedCurrent < 1 || parsedCurrent > 5) {
            return res.status(400).json({ error: "Current level must be an integer between 1 and 5." });
        }
        if (!Number.isFinite(parsedTarget) || parsedTarget < 1 || parsedTarget > 5) {
            return res.status(400).json({ error: "Target level must be an integer between 1 and 5." });
        }
        const [emp, skill] = await Promise.all([
            db.employee.findFirst({ where: { id: String(employeeId), tenantId }, select: { id: true } }),
            db.competencySkill.findFirst({ where: { id: String(skillId), tenantId }, select: { id: true } }),
        ]);
        if (!emp)
            return res.status(404).json({ error: "Employee not found in this workspace." });
        if (!skill)
            return res.status(404).json({ error: "Competency skill not found in this workspace." });
        const saved = await db.employeeSkillAssessment.upsert({
            where: { employeeId_skillId: { employeeId: emp.id, skillId: skill.id } },
            create: {
                tenantId,
                employeeId: emp.id,
                skillId: skill.id,
                currentLevel: parsedCurrent,
                targetLevel: parsedTarget,
                assessedBy: actor,
                notes: notes ? String(notes).trim() : null,
            },
            update: {
                currentLevel: parsedCurrent,
                targetLevel: parsedTarget,
                assessedBy: actor,
                notes: notes !== undefined ? String(notes || "").trim() || null : undefined,
                assessedAt: new Date(),
            },
        });
        invalidateSuccessionOverviewCache(tenantId);
        return res.status(201).json(saved);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to record skill assessment." });
    }
});
exports.hrSuccessionSkillsRouter.post("/critical-roles", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { roleTitle, departmentId, incumbentEmployeeId, criticality = "mission_critical", riskOfLoss = "medium" } = req.body;
        const cleanTitle = String(roleTitle || "").trim();
        if (!cleanTitle)
            return res.status(400).json({ error: "Critical role title is required." });
        if (departmentId) {
            const dept = await db.department.findFirst({ where: { id: String(departmentId), tenantId }, select: { id: true } });
            if (!dept)
                return res.status(404).json({ error: "Selected department not found." });
        }
        if (incumbentEmployeeId) {
            const inc = await db.employee.findFirst({ where: { id: String(incumbentEmployeeId), tenantId }, select: { id: true } });
            if (!inc)
                return res.status(404).json({ error: "Selected incumbent employee not found." });
        }
        const created = await db.successionCriticalRole.create({
            data: {
                tenantId,
                roleTitle: cleanTitle,
                departmentId: departmentId || null,
                incumbentEmployeeId: incumbentEmployeeId || null,
                criticality: ["mission_critical", "high", "strategic"].includes(String(criticality)) ? criticality : "mission_critical",
                riskOfLoss: ["low", "medium", "high"].includes(String(riskOfLoss)) ? riskOfLoss : "medium",
            },
        });
        invalidateSuccessionOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to register critical role." });
    }
});
exports.hrSuccessionSkillsRouter.post("/critical-roles/:roleId/nominate", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { candidateEmployeeId, readinessHorizon = "1_2_years", nineBoxCell, developmentPlanNotes } = req.body;
        if (!candidateEmployeeId)
            return res.status(400).json({ error: "Candidate employee is required." });
        const [role, candidate] = await Promise.all([
            db.successionCriticalRole.findFirst({ where: { id: req.params.roleId, tenantId } }),
            db.employee.findFirst({ where: { id: String(candidateEmployeeId), tenantId }, select: { id: true } }),
        ]);
        if (!role)
            return res.status(404).json({ error: "Critical role not found." });
        if (!candidate)
            return res.status(404).json({ error: "Candidate employee not found." });
        if (role.incumbentEmployeeId && role.incumbentEmployeeId === candidate.id) {
            return res.status(400).json({ error: "The current incumbent cannot be nominated as their own successor." });
        }
        const dup = await db.successionNomination.findFirst({
            where: { tenantId, criticalRoleId: role.id, candidateEmployeeId: candidate.id, status: "active" },
            select: { id: true },
        });
        if (dup) {
            return res.status(409).json({ error: "This employee is already an active successor nominee for this role." });
        }
        const created = await db.successionNomination.create({
            data: {
                tenantId,
                criticalRoleId: role.id,
                candidateEmployeeId: candidate.id,
                readinessHorizon: ["ready_now", "1_2_years", "2_3_years"].includes(String(readinessHorizon))
                    ? readinessHorizon
                    : "1_2_years",
                nineBoxCell: nineBoxCell || null,
                developmentPlanNotes: developmentPlanNotes ? String(developmentPlanNotes).trim() : null,
            },
        });
        invalidateSuccessionOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to nominate successor." });
    }
});
exports.meSuccessionSkillsRouter = (0, express_1.Router)();
exports.meSuccessionSkillsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("succession-skills"));
exports.meSuccessionSkillsRouter.get("/my-profile", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.json({ employee: null, assessments: [], nominations: [] });
        const [assessments, nominations] = await Promise.all([
            db.employeeSkillAssessment.findMany({
                where: { tenantId, employeeId: emp.id },
                include: { skill: true },
                orderBy: { assessedAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.successionNomination.findMany({
                where: { tenantId, candidateEmployeeId: emp.id, status: "active" },
                include: { criticalRole: { include: { department: { select: { name: true } } } } },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
        ]);
        return res.json({
            employee: emp,
            assessments: assessments.map((a) => ({ ...a, gapInfo: (0, wave3_enterprise_engine_service_1.computeSkillGap)(a.currentLevel, a.targetLevel) })),
            nominations,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load career skills profile." });
    }
});
// =========================================================================
// A13: EARNED WAGE ACCESS (/api/hr/ewa, /api/me/ewa)
// =========================================================================
exports.hrEwaRouter = (0, express_1.Router)();
exports.hrEwaRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("earned-wage-access"), requireHrOrAdmin);
exports.hrEwaRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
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
                disbursedAmountInr: Math.round(requests
                    .filter((r) => ["disbursed", "recovered_in_payroll"].includes(r.status))
                    .reduce((s, r) => s + Number(r.requestedAmountInr || 0), 0)),
                pendingRecoveryInr: Math.round(requests
                    .filter((r) => r.status === "disbursed")
                    .reduce((s, r) => s + Number(r.requestedAmountInr || 0), 0)),
                pendingApprovalCount: requests.filter((r) => r.status === "requested").length,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load EWA overview." });
    }
});
exports.hrEwaRouter.put("/policy", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { maxDrawdownPctOfEarned = 50, flatConvenienceFeeInr = 49, minDaysWorkedRequired = 5, payoutAdapter = "sandbox_ewa_imps_v1", autoRecoverInPayroll = true, isActive = true, } = req.body;
        const parsedMaxPct = Number(maxDrawdownPctOfEarned);
        const parsedFee = Number(flatConvenienceFeeInr);
        const parsedMinDays = Math.round(Number(minDaysWorkedRequired));
        if (!Number.isFinite(parsedMaxPct) || parsedMaxPct < 10 || parsedMaxPct > 80) {
            return res.status(400).json({ error: "Max drawdown cap must be between 10% and 80% of earned wage." });
        }
        if (!Number.isFinite(parsedFee) || parsedFee < 0 || parsedFee > 5000) {
            return res.status(400).json({ error: "Flat convenience fee must be between 0 and 5,000." });
        }
        if (!Number.isFinite(parsedMinDays) || parsedMinDays < 1 || parsedMinDays > 31) {
            return res.status(400).json({ error: "Minimum worked days required must be an integer between 1 and 31." });
        }
        const cleanAdapter = VALID_EWA_ADAPTERS.includes(String(payoutAdapter))
            ? String(payoutAdapter)
            : "sandbox_ewa_imps_v1";
        const saved = await db.ewaPolicyConfig.upsert({
            where: { tenantId },
            create: {
                tenantId,
                maxDrawdownPctOfEarned: parsedMaxPct,
                flatConvenienceFeeInr: parsedFee,
                minDaysWorkedRequired: parsedMinDays,
                payoutAdapter: cleanAdapter,
                autoRecoverInPayroll: Boolean(autoRecoverInPayroll),
                isActive: Boolean(isActive),
            },
            update: {
                maxDrawdownPctOfEarned: parsedMaxPct,
                flatConvenienceFeeInr: parsedFee,
                minDaysWorkedRequired: parsedMinDays,
                payoutAdapter: cleanAdapter,
                autoRecoverInPayroll: Boolean(autoRecoverInPayroll),
                isActive: Boolean(isActive),
            },
        });
        return res.json(saved);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update EWA policy." });
    }
});
exports.hrEwaRouter.post("/requests/:id/action", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { action } = req.body; // disburse | recover | reject
        if (!VALID_EWA_ACTIONS.includes(String(action))) {
            return res.status(400).json({ error: "Action must be one of: disburse, recover, reject." });
        }
        const existing = await db.ewaDrawdownRequest.findFirst({ where: { id: req.params.id, tenantId } });
        if (!existing)
            return res.status(404).json({ error: "EWA drawdown request not found." });
        if (["recovered_in_payroll", "rejected"].includes(existing.status)) {
            return res.status(400).json({ error: `Cannot perform '${action}' on an already ${existing.status} request.` });
        }
        if (action === "disburse" && existing.status !== "requested") {
            return res.status(400).json({ error: "Only requested drawdowns can be disbursed." });
        }
        if (action === "recover" && existing.status !== "disbursed") {
            return res.status(400).json({ error: "Only disbursed drawdowns can be marked recovered." });
        }
        let data = {};
        if (action === "disburse") {
            data = {
                status: "disbursed",
                payoutUtr: `IMPS-EWA-${Date.now().toString().slice(-8)}`,
                disbursedAt: new Date(),
            };
        }
        else if (action === "recover") {
            data = { status: "recovered_in_payroll", recoveredAt: new Date() };
        }
        else {
            data = { status: "rejected" };
        }
        const updated = await db.ewaDrawdownRequest.update({ where: { id: existing.id }, data });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to process EWA action." });
    }
});
exports.meEwaRouter = (0, express_1.Router)();
exports.meEwaRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("earned-wage-access"));
async function resolveActiveMonthlySalaryForEwa(db, tenantId, emp) {
    const activeAssignment = db.employeeSalaryAssignment
        ? await db.employeeSalaryAssignment
            .findFirst({
            where: { tenantId, employeeId: emp.id, isCurrent: true },
            select: { id: true, ctcMonthly: true },
            orderBy: { effectiveFrom: "desc" },
        })
            .catch(() => null)
        : null;
    const assignmentMonthly = Number(activeAssignment?.ctcMonthly || 0);
    if (Number.isFinite(assignmentMonthly) && assignmentMonthly > 0) {
        return assignmentMonthly;
    }
    const empSalary = Number(emp.salary || 0);
    if (Number.isFinite(empSalary) && empSalary > 0) {
        return empSalary;
    }
    return 0;
}
exports.meEwaRouter.get("/my-ewa", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.json({ employee: null, eligibility: null, requests: [] });
        const now = new Date();
        const month = now.getMonth() + 1;
        const year = now.getFullYear();
        const monthStart = new Date(Date.UTC(year, month - 1, 1));
        const [policy, attCount, monthReqs, allReqs, monthlyNetBaseInr] = await Promise.all([
            db.ewaPolicyConfig.findUnique({ where: { tenantId } }),
            db.attendance.count({ where: { tenantId, employeeId: emp.id, date: { gte: monthStart } } }),
            // @bounded-exception: payroll-financial-aggregation — Full single-employee monthly EWA drawdowns required for accurate wage cap
            db.ewaDrawdownRequest.findMany({
                where: { tenantId, employeeId: emp.id, periodMonth: month, periodYear: year, status: { not: "rejected" } },
            }),
            db.ewaDrawdownRequest.findMany({
                where: { tenantId, employeeId: emp.id },
                orderBy: { createdAt: "desc" },
                take: 20,
            }),
            resolveActiveMonthlySalaryForEwa(db, tenantId, emp),
        ]);
        const daysWorkedSoFar = Math.max(0, Number(attCount || 0));
        const drawnThisMonth = monthReqs.reduce((s, r) => s + Number(r.requestedAmountInr || 0), 0);
        const minDaysWorkedRequired = Number(policy?.minDaysWorkedRequired ?? 5);
        const flatConvenienceFeeInr = Number(policy?.flatConvenienceFeeInr ?? 49);
        if (monthlyNetBaseInr <= 0) {
            return res.json({
                employee: emp,
                eligibility: {
                    eligible: false,
                    daysWorkedSoFar,
                    minDaysWorkedRequired,
                    earnedWageAccruedInr: 0,
                    alreadyDrawnThisMonthInr: drawnThisMonth,
                    maxEligibleInr: 0,
                    flatConvenienceFeeInr,
                    reason: "No active salary structure assigned",
                },
                requests: allReqs,
            });
        }
        const eligibility = (0, wave3_enterprise_engine_service_1.calculateEarnedWageEligibility)({
            monthlyNetBaseInr,
            daysWorkedSoFar,
            maxDrawdownPctOfEarned: Number(policy?.maxDrawdownPctOfEarned ?? 50),
            alreadyDrawnThisMonthInr: drawnThisMonth,
            flatConvenienceFeeInr,
            minDaysWorkedRequired,
        });
        return res.json({
            employee: emp,
            eligibility: eligibility.eligible
                ? eligibility
                : {
                    ...eligibility,
                    reason: daysWorkedSoFar < minDaysWorkedRequired
                        ? `Minimum ${minDaysWorkedRequired} worked days required this month`
                        : "No remaining accrued wage balance available for drawdown",
                },
            requests: allReqs,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load EWA eligibility." });
    }
});
exports.meEwaRouter.post("/drawdown", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const requestedAmount = Number(req.body.requestedAmountInr || 0);
        if (requestedAmount < 500)
            return res.status(400).json({ error: "Minimum drawdown amount is INR 500." });
        const now = new Date();
        const month = now.getMonth() + 1;
        const year = now.getFullYear();
        const monthStart = new Date(Date.UTC(year, month - 1, 1));
        // CHK-06.03: Serialize concurrent EWA drawdowns per employee with SELECT ... FOR UPDATE inside $transaction
        const executeDrawdown = async (tx) => {
            if (typeof tx.$queryRaw === "function") {
                await tx.$queryRaw `SELECT id FROM employees WHERE id = ${emp.id} AND tenant_id = ${tenantId} FOR UPDATE`;
            }
            const [policy, attCount, monthReqs, monthlyNetBaseInr] = await Promise.all([
                tx.ewaPolicyConfig.findUnique({ where: { tenantId } }),
                tx.attendance.count({ where: { tenantId, employeeId: emp.id, date: { gte: monthStart } } }),
                // @bounded-exception: mutation-batch-or-cascade — Internal POST /drawdown (ewaDrawdownRequest) requires complete scoped set for transactional/business integrity
                tx.ewaDrawdownRequest.findMany({
                    where: { tenantId, employeeId: emp.id, periodMonth: month, periodYear: year, status: { not: "rejected" } },
                }),
                resolveActiveMonthlySalaryForEwa(tx, tenantId, emp),
            ]);
            if (monthlyNetBaseInr <= 0) {
                return { errorStatus: 400, errorBody: { error: "No active salary structure assigned", code: "NO_ACTIVE_SALARY" } };
            }
            const drawnThisMonth = monthReqs.reduce((s, r) => s + Number(r.requestedAmountInr || 0), 0);
            const daysWorkedSoFar = Math.max(0, Number(attCount || 0));
            const elig = (0, wave3_enterprise_engine_service_1.calculateEarnedWageEligibility)({
                monthlyNetBaseInr,
                daysWorkedSoFar,
                maxDrawdownPctOfEarned: Number(policy?.maxDrawdownPctOfEarned ?? 50),
                alreadyDrawnThisMonthInr: drawnThisMonth,
                flatConvenienceFeeInr: Number(policy?.flatConvenienceFeeInr ?? 49),
                minDaysWorkedRequired: Number(policy?.minDaysWorkedRequired ?? 5),
            });
            if (!elig.eligible || requestedAmount > elig.maxEligibleInr) {
                return {
                    errorStatus: 409,
                    errorBody: {
                        error: `Requested amount exceeds available accrued eligibility (Max INR ${elig.maxEligibleInr.toLocaleString("en-IN")}).`,
                        code: "EWA_LIMIT_EXCEEDED",
                    },
                };
            }
            const netDisbursed = Math.max(0, requestedAmount - elig.flatConvenienceFeeInr);
            const created = await tx.ewaDrawdownRequest.create({
                data: {
                    tenantId,
                    employeeId: emp.id,
                    requestCode: `EWA-${year}${String(month).padStart(2, "0")}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`,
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
            return { created };
        };
        const txOutcome = typeof db.$transaction === "function" ? await db.$transaction(executeDrawdown) : await executeDrawdown(db);
        if ("errorStatus" in txOutcome && txOutcome.errorStatus) {
            return res.status(txOutcome.errorStatus).json(txOutcome.errorBody);
        }
        return res.status(201).json(txOutcome.created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to execute EWA drawdown." });
    }
});
// =========================================================================
// A14: PEOPLE ANALYTICS & AI WORKFORCE INTELLIGENCE (/api/hr/people-analytics-ai)
// =========================================================================
exports.hrPeopleAnalyticsAiRouter = (0, express_1.Router)();
exports.hrPeopleAnalyticsAiRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("people-analytics-ai"), requireHrOrAdmin);
async function buildLivePeopleAnalytics(db, tenantId) {
    const today = new Date();
    const todayDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const sixtyDaysAgo = new Date(todayDate.getTime() - 60 * 86400000);
    const [employees, exits, enpsResponses, appraisals, presentToday, recentAbsences, salaryAssignments] = await Promise.all([
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (employee) totals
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
        db.employeeExit.count({ where: { tenantId } }).catch(() => 0),
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (engagementSurveyResponse) totals
        db.engagementSurveyResponse.findMany({ where: { tenantId }, select: { enpsScore: true } }).catch(() => []),
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (appraisalParticipant) totals
        db.appraisalParticipant.findMany({
            where: { tenantId },
            select: { employeeId: true, calibratedRating: true, computedWeightedScore: true },
            orderBy: { createdAt: "desc" },
        }).catch(() => []),
        db.attendance.count({
            where: {
                tenantId,
                date: todayDate,
                status: { in: ["present", "late", "half_day"] },
            },
        }).catch(() => 0),
        db.attendance.groupBy({
            by: ["employeeId"],
            where: { tenantId, date: { gte: sixtyDaysAgo }, status: "absent" },
            _count: { id: true },
        }).catch(() => []),
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (employeeSalaryAssignment) totals
        db.employeeSalaryAssignment.findMany({
            where: { tenantId, isCurrent: true },
            select: { employeeId: true, ctcMonthly: true, effectiveFrom: true },
        }).catch(() => []),
    ]);
    const ratingByEmp = new Map();
    for (const a of appraisals) {
        if (!ratingByEmp.has(a.employeeId)) {
            const r = Number(a.calibratedRating ?? a.computedWeightedScore ?? 0);
            if (r > 0)
                ratingByEmp.set(a.employeeId, r);
        }
    }
    const absentsByEmp = new Map();
    for (const row of recentAbsences) {
        absentsByEmp.set(row.employeeId, Number(row._count?.id || 0));
    }
    const salaryByEmp = new Map();
    for (const s of salaryAssignments) {
        salaryByEmp.set(s.employeeId, {
            ctcMonthly: Number(s.ctcMonthly || 0),
            effectiveFrom: s.effectiveFrom ? new Date(s.effectiveFrom) : null,
        });
    }
    let femaleCount = 0;
    let maleCount = 0;
    let otherCount = 0;
    let monthlyPayrollBurnInr = 0;
    const deptCounts = new Map();
    const flightRiskList = employees.map((e) => {
        const g = String(e.gender || "").toLowerCase();
        if (g.startsWith("f"))
            femaleCount++;
        else if (g.startsWith("m"))
            maleCount++;
        else
            otherCount++;
        const assignInfo = salaryByEmp.get(e.id);
        const monthlySal = Number(e.salary || 0) > 0 ? Number(e.salary) : Number(assignInfo?.ctcMonthly || 0);
        monthlyPayrollBurnInr += monthlySal;
        const deptName = e.department?.name || "Unassigned";
        const curDept = deptCounts.get(deptName) || { name: deptName, count: 0, monthlyCost: 0 };
        curDept.count += 1;
        curDept.monthlyCost += monthlySal;
        deptCounts.set(deptName, curDept);
        const joined = e.joinedAt ? new Date(e.joinedAt) : today;
        const tenureMonths = Math.max(0, (today.getFullYear() - joined.getFullYear()) * 12 + (today.getMonth() - joined.getMonth()));
        const lastRevDate = assignInfo?.effectiveFrom || joined;
        const monthsSinceLastRevision = Math.max(0, (today.getFullYear() - lastRevDate.getFullYear()) * 12 + (today.getMonth() - lastRevDate.getMonth()));
        const risk = (0, wave3_enterprise_engine_service_1.scoreEmployeeFlightRisk)({
            tenureMonths,
            lastAppraisalRating: ratingByEmp.get(e.id) ?? null,
            monthsSinceLastRevision,
            absentDaysLast60d: absentsByEmp.get(e.id) ?? 0,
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
    const enps = (0, engagement_engine_service_1.computeEnpsMetrics)(enpsResponses.map((r) => r.enpsScore));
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
            topHighRiskNames: highRisk.slice(0, 5).map((r) => `${r.employeeName} (${r.riskScore}/100)`),
        },
        departmentBreakdown: Array.from(deptCounts.values()).sort((a, b) => b.monthlyCost - a.monthlyCost),
        flightRiskWatchlist: flightRiskList.sort((a, b) => b.riskScore - a.riskScore).slice(0, 20),
    };
}
exports.hrPeopleAnalyticsAiRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const data = await buildLivePeopleAnalytics(db, tenantId);
        return res.json(data);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to compute People Analytics." });
    }
});
exports.hrPeopleAnalyticsAiRouter.post("/ask", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const question = String(req.body.question || "").trim();
        if (!question)
            return res.status(400).json({ error: "Question is required." });
        if (question.length > 500)
            return res.status(400).json({ error: "Question must be 500 characters or fewer." });
        const { metrics } = await buildLivePeopleAnalytics(db, tenantId);
        const reply = (0, wave3_enterprise_engine_service_1.answerNaturalLanguageHrQuery)(question, metrics);
        return res.json({ question, ...reply, metricsSnapshot: metrics });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to answer HR query." });
    }
});
