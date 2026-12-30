"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.meCompensationRouter = exports.hrCompensationRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const audit_service_1 = require("../services/audit.service");
const appraisal_comp_engine_service_1 = require("../services/appraisal-comp-engine.service");
const revision_arrears_integration_service_1 = require("../services/payroll/revision-arrears-integration.service");
const pagination_1 = require("../lib/pagination");
const COMP_ADMIN_ROLES = [
    "super_admin",
    "admin",
    "tenant_admin",
    "workspace_admin",
    "hr_admin",
    "hr",
    "hr_manager",
    "payroll",
    "payroll_admin",
    "payroll_manager",
    "finance",
    "finance_payroll",
];
const requireCompAdmin = (0, auth_1.requireRole)(...COMP_ADMIN_ROLES);
const requireCompAdminOrManager = (0, auth_1.requireRole)(...COMP_ADMIN_ROLES, "manager");
exports.hrCompensationRouter = (0, express_1.Router)();
exports.meCompensationRouter = (0, express_1.Router)();
exports.hrCompensationRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("compensation-planning"));
exports.meCompensationRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("compensation-planning"));
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    const email = req.user?.email;
    const employeeId = req.user?.employeeId;
    if (employeeId) {
        const byId = await db.employee.findFirst({ where: { id: employeeId, tenantId } });
        if (byId)
            return byId;
    }
    if (userId) {
        const byUser = await db.employee.findFirst({ where: { userId, tenantId } });
        if (byUser)
            return byUser;
    }
    if (email) {
        return db.employee.findFirst({ where: { email: String(email).toLowerCase(), tenantId } });
    }
    return null;
}
function medianOf(nums) {
    if (!nums.length)
        return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
async function recalculateBudgetUtilization(db, compCycleId, departmentBudgetId) {
    if (departmentBudgetId) {
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN recalculateBudgetUtilization (compensationProposal) totals
        const deptProps = await db.compensationProposal.findMany({
            where: { compCycleId, departmentBudgetId },
            select: { currentAnnualCtc: true, proposedAnnualCtc: true, lumpSumBonus: true },
        });
        const utilized = deptProps.reduce((s, p) => s + Math.max(0, Number(p.proposedAnnualCtc || 0) - Number(p.currentAnnualCtc || 0)) + Number(p.lumpSumBonus || 0), 0);
        await db.departmentCompBudget.update({
            where: { id: departmentBudgetId },
            data: { utilizedAmount: Math.round(utilized * 100) / 100 },
        });
    }
    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN recalculateBudgetUtilization (compensationProposal) totals
    const allProps = await db.compensationProposal.findMany({
        where: { compCycleId },
        select: { currentAnnualCtc: true, proposedAnnualCtc: true, lumpSumBonus: true },
    });
    const totalAllocated = allProps.reduce((s, p) => s + Math.max(0, Number(p.proposedAnnualCtc || 0) - Number(p.currentAnnualCtc || 0)) + Number(p.lumpSumBonus || 0), 0);
    await db.compensationCycle.update({
        where: { id: compCycleId },
        data: { allocatedBudgetAmount: Math.round(totalAllocated * 100) / 100 },
    });
}
// =========================================================================
// HR & FINANCE COMPENSATION CYCLES API (/api/hr/compensation)
// =========================================================================
exports.hrCompensationRouter.get("/cycles", requireCompAdminOrManager, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [cycles, appraisalCycles] = await Promise.all([
            db.compensationCycle.findMany({
                where: { tenantId },
                include: {
                    linkedAppraisalCycle: { select: { id: true, code: true, name: true, status: true } },
                    _count: { select: { proposals: true, departmentBudgets: true } },
                },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.appraisalCycle.findMany({
                where: { tenantId },
                select: { id: true, code: true, name: true, status: true, financialYear: true },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }).catch(() => []),
        ]);
        return res.json({ cycles, appraisalCycles });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list compensation cycles." });
    }
});
exports.hrCompensationRouter.post("/cycles", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || req.user?.id || "system";
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, code, financialYear = "2026-27", linkedAppraisalCycleId, effectiveDate, currency = "INR", totalBudgetPercent = 10, meritMatrixJson, guardrailsJson, } = req.body;
        const cleanName = String(name || "").trim();
        const cleanFy = String(financialYear || "2026-27").trim() || "2026-27";
        if (!cleanName || !effectiveDate) {
            return res.status(400).json({ error: "Cycle name and effectiveDate are required." });
        }
        const parsedEffDate = new Date(effectiveDate);
        if (Number.isNaN(parsedEffDate.getTime())) {
            return res.status(400).json({ error: "Effective date must be a valid date." });
        }
        const parsedBudget = totalBudgetPercent !== undefined && totalBudgetPercent !== "" ? Number(totalBudgetPercent) : 10;
        if (!Number.isFinite(parsedBudget) || parsedBudget < 0 || parsedBudget > 100) {
            return res.status(400).json({ error: "Total budget percent must be between 0% and 100%." });
        }
        if (linkedAppraisalCycleId) {
            const linked = await db.appraisalCycle.findFirst({
                where: { id: String(linkedAppraisalCycleId), tenantId },
                select: { id: true },
            });
            if (!linked)
                return res.status(404).json({ error: "Linked appraisal cycle not found in this workspace." });
        }
        const existingCount = await db.compensationCycle.count({ where: { tenantId } });
        const generatedCode = code?.trim() ||
            `CMP-${cleanFy.replace(/[^0-9]/g, "").slice(0, 4) || new Date().getFullYear()}-${String(existingCount + 1).padStart(3, "0")}-${Date.now().toString().slice(-3)}`;
        const cycle = await db.compensationCycle.create({
            data: {
                tenantId,
                code: generatedCode,
                name: cleanName,
                financialYear: cleanFy,
                linkedAppraisalCycleId: linkedAppraisalCycleId || null,
                effectiveDate: parsedEffDate,
                currency,
                totalBudgetPercent: parsedBudget,
                status: "draft",
                meritMatrixJson: meritMatrixJson || appraisal_comp_engine_service_1.DEFAULT_MERIT_MATRIX,
                guardrailsJson: guardrailsJson || {
                    maxHikeWithoutExceptionPct: 25,
                    enforceDeptBudgetCap: true,
                    requireCodeOnWages50PctCheck: true,
                },
                createdById: actorId,
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "COMPENSATION_CYCLE_CREATED",
            entityType: "CompensationCycle",
            entityId: cycle.id,
            details: { code: cycle.code, effectiveDate: cycle.effectiveDate },
        }).catch(() => { });
        return res.status(201).json(cycle);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create compensation cycle." });
    }
});
exports.hrCompensationRouter.post("/cycles/:id/initialize", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || req.user?.id || "system";
        const db = (0, tenant_context_1.getTenantDb)();
        const cycle = await db.compensationCycle.findFirst({ where: { id: req.params.id, tenantId } });
        if (!cycle)
            return res.status(404).json({ error: "Compensation cycle not found." });
        const [employees, appraisalParticipants] = await Promise.all([
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /cycles/:id/initialize (employee) requires complete scoped set for transactional/business integrity
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                include: {
                    department: { select: { id: true, name: true } },
                    designation: { select: { id: true, name: true } },
                    salaryAssignments: {
                        where: { isCurrent: true },
                        take: 1,
                    },
                },
            }),
            cycle.linkedAppraisalCycleId
                // @bounded-exception: mutation-batch-or-cascade — Internal POST /cycles/:id/initialize (appraisalParticipant) requires complete scoped set for transactional/business integrity
                ? db.appraisalParticipant.findMany({
                    where: { tenantId, cycleId: cycle.linkedAppraisalCycleId },
                    select: { employeeId: true, calibratedRating: true, computedWeightedScore: true, managerScore: true },
                })
                : Promise.resolve([]),
        ]);
        const ratingByEmp = new Map();
        for (const ap of appraisalParticipants) {
            const r = Number(ap.calibratedRating ?? ap.computedWeightedScore ?? ap.managerScore ?? 3);
            ratingByEmp.set(ap.employeeId, r);
        }
        // Group active salaried employees by department & designation for compa-ratio medians
        const salariesByDesig = new Map();
        const empWithCtc = employees.map((e) => {
            const assign = e.salaryAssignments?.[0];
            const monthly = Number(assign?.ctcMonthly || e.salary || 0);
            const annual = Number(assign?.ctcAnnual || monthly * 12);
            const desigKey = e.designationId || e.departmentId || "org";
            if (annual > 0) {
                const list = salariesByDesig.get(desigKey) || [];
                list.push(annual);
                salariesByDesig.set(desigKey, list);
            }
            return { ...e, monthly, annual, desigKey };
        });
        const deptGroups = new Map();
        for (const e of empWithCtc) {
            const key = e.department?.id || "general";
            const grp = deptGroups.get(key) || {
                deptId: e.department?.id || null,
                deptName: e.department?.name || "General",
                employees: [],
            };
            grp.employees.push(e);
            deptGroups.set(key, grp);
        }
        const budgetPct = Number(cycle.totalBudgetPercent || 10);
        let totalPoolBudget = 0;
        let proposalsCreated = 0;
        // Reset previous draft budgets if re-initializing
        await db.departmentCompBudget.deleteMany({ where: { tenantId, compCycleId: cycle.id } });
        for (const grp of deptGroups.values()) {
            const deptPayrollPool = Math.round(grp.employees.reduce((s, e) => s + e.annual, 0) * 100) / 100;
            const allocatedDeptBudget = Math.round(deptPayrollPool * (budgetPct / 100) * 100) / 100;
            totalPoolBudget += allocatedDeptBudget;
            const deptBudget = await db.departmentCompBudget.create({
                data: {
                    tenantId,
                    compCycleId: cycle.id,
                    departmentId: grp.deptId,
                    departmentName: grp.deptName,
                    headcountEligible: grp.employees.length,
                    currentPayrollPool: deptPayrollPool,
                    budgetPercent: budgetPct,
                    allocatedBudgetAmount: allocatedDeptBudget,
                    utilizedAmount: 0,
                    status: "open",
                },
            });
            for (const emp of grp.employees) {
                const peerMedian = medianOf(salariesByDesig.get(emp.desigKey) || [emp.annual]);
                const compaRatio = (0, appraisal_comp_engine_service_1.computeCompaRatio)(emp.annual, peerMedian);
                const rating = ratingByEmp.get(emp.id) ?? 3;
                const band = (0, appraisal_comp_engine_service_1.resolveMeritMatrixBand)(rating, compaRatio, cycle.meritMatrixJson);
                const guard = (0, appraisal_comp_engine_service_1.evaluateProposalGuardrails)({
                    currentAnnualCtc: emp.annual,
                    proposedHikePct: band.targetPct,
                    recommendedBand: band,
                    maxHikeWithoutExceptionPct: cycle.guardrailsJson?.maxHikeWithoutExceptionPct ?? 25,
                });
                await db.compensationProposal.upsert({
                    where: { compCycleId_employeeId: { compCycleId: cycle.id, employeeId: emp.id } },
                    create: {
                        tenantId,
                        compCycleId: cycle.id,
                        departmentBudgetId: deptBudget.id,
                        employeeId: emp.id,
                        appraisalRating: rating,
                        currentAnnualCtc: emp.annual,
                        currentMonthlyCtc: emp.monthly,
                        compaRatio,
                        recommendedMinPct: band.minPct,
                        recommendedHikePct: band.targetPct,
                        recommendedMaxPct: band.maxPct,
                        proposedHikePct: band.targetPct,
                        proposedAnnualCtc: guard.proposedAnnualCtc,
                        proposedMonthlyCtc: guard.proposedMonthlyCtc,
                        isGuardrailException: guard.isGuardrailException,
                        labourCode50PctCompliant: guard.labourCode50PctCompliant,
                        status: "draft",
                        effectiveDate: cycle.effectiveDate,
                    },
                    update: {
                        departmentBudgetId: deptBudget.id,
                        appraisalRating: rating,
                        compaRatio,
                        recommendedMinPct: band.minPct,
                        recommendedHikePct: band.targetPct,
                        recommendedMaxPct: band.maxPct,
                    },
                });
                proposalsCreated += 1;
            }
            await recalculateBudgetUtilization(db, cycle.id, deptBudget.id);
        }
        const updated = await db.compensationCycle.update({
            where: { id: cycle.id },
            data: {
                totalBudgetAmount: Math.round(totalPoolBudget * 100) / 100,
                status: "open_for_managers",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "COMPENSATION_CYCLE_INITIALIZED",
            entityType: "CompensationCycle",
            entityId: cycle.id,
            details: { proposalsCreated, totalPoolBudget },
        }).catch(() => { });
        return res.json({ cycle: updated, proposalsCreated, totalBudgetAmount: totalPoolBudget });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to initialize compensation cycle." });
    }
});
exports.hrCompensationRouter.get("/cycles/:id/workbench", requireCompAdminOrManager, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [cycle, departmentBudgets, proposals, designations] = await Promise.all([
            db.compensationCycle.findFirst({
                where: { id: req.params.id, tenantId },
                include: { linkedAppraisalCycle: { select: { id: true, name: true, code: true } } },
            }),
            db.departmentCompBudget.findMany({
                where: { tenantId, compCycleId: req.params.id },
                orderBy: { departmentName: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.compensationProposal.findMany({
                where: { tenantId, compCycleId: req.params.id },
                include: {
                    employee: {
                        select: {
                            id: true,
                            employeeCode: true,
                            firstName: true,
                            lastName: true,
                            position: true,
                            employmentType: true,
                            department: { select: { name: true } },
                        },
                    },
                    promotionDesignation: { select: { id: true, name: true } },
                    arrearEntries: { select: { id: true, totalArrearAmount: true, monthsCount: true, status: true } },
                },
                orderBy: { createdAt: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.designation.findMany({
                where: { tenantId },
                select: { id: true, name: true },
                orderBy: { name: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
        ]);
        if (!cycle)
            return res.status(404).json({ error: "Compensation cycle not found." });
        const totalCurrentPool = proposals.reduce((s, p) => s + Number(p.currentAnnualCtc || 0), 0);
        const totalProposedIncrease = proposals.reduce((s, p) => s + Math.max(0, Number(p.proposedAnnualCtc || 0) - Number(p.currentAnnualCtc || 0)), 0);
        const totalLumpSum = proposals.reduce((s, p) => s + Number(p.lumpSumBonus || 0), 0);
        const totalBudget = Number(cycle.totalBudgetAmount || 0);
        const utilizationPct = totalBudget > 0 ? Math.round(((totalProposedIncrease + totalLumpSum) / totalBudget) * 1000) / 10 : 0;
        return res.json({
            cycle,
            departmentBudgets,
            designations,
            summary: {
                totalProposals: proposals.length,
                totalCurrentPool: Math.round(totalCurrentPool * 100) / 100,
                totalProposedIncrease: Math.round(totalProposedIncrease * 100) / 100,
                totalLumpSum: Math.round(totalLumpSum * 100) / 100,
                totalBudget,
                utilizationPct,
                exceptionCount: proposals.filter((p) => p.isGuardrailException).length,
                approvedCount: proposals.filter((p) => ["hr_approved", "finance_approved", "applied"].includes(p.status)).length,
                appliedCount: proposals.filter((p) => p.status === "applied").length,
            },
            proposals: proposals.map((p) => ({
                ...p,
                employeeName: `${p.employee?.firstName || ""} ${p.employee?.lastName || ""}`.trim(),
                employeeCode: p.employee?.employeeCode,
                position: p.employee?.position || "Staff",
                departmentName: p.employee?.department?.name || "General",
                currentAnnualCtc: Number(p.currentAnnualCtc || 0),
                currentMonthlyCtc: Number(p.currentMonthlyCtc || 0),
                compaRatio: Number(p.compaRatio || 1),
                appraisalRating: p.appraisalRating !== null ? Number(p.appraisalRating) : null,
                recommendedMinPct: Number(p.recommendedMinPct || 0),
                recommendedHikePct: Number(p.recommendedHikePct || 0),
                recommendedMaxPct: Number(p.recommendedMaxPct || 0),
                proposedHikePct: Number(p.proposedHikePct || 0),
                proposedAnnualCtc: Number(p.proposedAnnualCtc || 0),
                proposedMonthlyCtc: Number(p.proposedMonthlyCtc || 0),
                lumpSumBonus: Number(p.lumpSumBonus || 0),
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load compensation workbench." });
    }
});
exports.hrCompensationRouter.put("/proposals/:id", requireCompAdminOrManager, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.compensationProposal.findFirst({
            where: { id: req.params.id, tenantId },
            include: { compCycle: true, departmentBudget: true },
        });
        if (!existing)
            return res.status(404).json({ error: "Compensation proposal not found." });
        if (existing.status === "applied") {
            return res.status(400).json({ error: "Cannot edit an already applied salary revision." });
        }
        const proposedHikePct = req.body.proposedHikePct !== undefined && req.body.proposedHikePct !== ""
            ? Number(req.body.proposedHikePct)
            : Number(existing.proposedHikePct);
        const lumpSumBonus = req.body.lumpSumBonus !== undefined && req.body.lumpSumBonus !== ""
            ? Number(req.body.lumpSumBonus)
            : Number(existing.lumpSumBonus ?? 0);
        if (!Number.isFinite(proposedHikePct) || proposedHikePct < -50 || proposedHikePct > 200) {
            return res.status(400).json({ error: "Proposed hike (%) must be a number between -50% and 200%." });
        }
        if (!Number.isFinite(lumpSumBonus) || lumpSumBonus < 0) {
            return res.status(400).json({ error: "Lump-sum bonus must be a non-negative number." });
        }
        const currentAnnual = Number(existing.currentAnnualCtc || 0);
        const oldDelta = Math.max(0, Number(existing.proposedAnnualCtc || currentAnnual) - currentAnnual);
        const deptRemaining = existing.departmentBudget
            ? Number(existing.departmentBudget.allocatedBudgetAmount || 0) -
                Number(existing.departmentBudget.utilizedAmount || 0) +
                oldDelta
            : undefined;
        const guard = (0, appraisal_comp_engine_service_1.evaluateProposalGuardrails)({
            currentAnnualCtc: currentAnnual,
            proposedHikePct,
            recommendedBand: {
                minPct: Number(existing.recommendedMinPct || 0),
                targetPct: Number(existing.recommendedHikePct || 0),
                maxPct: Number(existing.recommendedMaxPct || 100),
            },
            departmentRemainingBudget: deptRemaining,
            maxHikeWithoutExceptionPct: existing.compCycle?.guardrailsJson?.maxHikeWithoutExceptionPct ?? 25,
        });
        if (guard.isGuardrailException && !String(req.body.exceptionReason ?? "").trim() && !String(existing.exceptionReason ?? "").trim()) {
            return res.status(400).json({
                error: "An exception justification reason is required when proposing outside the recommended merit band or budget guardrail.",
            });
        }
        const updated = await db.compensationProposal.update({
            where: { id: existing.id },
            data: {
                proposedHikePct,
                proposedAnnualCtc: guard.proposedAnnualCtc,
                proposedMonthlyCtc: guard.proposedMonthlyCtc,
                lumpSumBonus,
                promotionDesignationId: req.body.promotionDesignationId !== undefined
                    ? req.body.promotionDesignationId || null
                    : existing.promotionDesignationId,
                isGuardrailException: guard.isGuardrailException,
                exceptionReason: req.body.exceptionReason ?? (guard.reasons.join(" ") || null),
                labourCode50PctCompliant: guard.labourCode50PctCompliant,
                remarks: req.body.remarks ?? existing.remarks,
                status: req.body.submitByManager ? "submitted_by_manager" : existing.status,
            },
        });
        await recalculateBudgetUtilization(db, existing.compCycleId, existing.departmentBudgetId);
        return res.json({ proposal: updated, guardrailEvaluation: guard });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update compensation proposal." });
    }
});
exports.hrCompensationRouter.post("/proposals/:id/approve", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "Admin";
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.compensationProposal.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Proposal not found." });
        const stage = String(req.body.stage || "finance").toLowerCase();
        const now = new Date();
        let updateData = {};
        if (stage === "reject") {
            updateData = { status: "rejected", remarks: req.body.remarks || existing.remarks };
        }
        else if (stage === "hr") {
            updateData = { status: "hr_approved", hrApprovedBy: actor, hrApprovedAt: now };
        }
        else {
            updateData = {
                status: "finance_approved",
                hrApprovedBy: existing.hrApprovedBy || actor,
                hrApprovedAt: existing.hrApprovedAt || now,
                financeApprovedBy: actor,
                financeApprovedAt: now,
            };
        }
        const updated = await db.compensationProposal.update({
            where: { id: existing.id },
            data: updateData,
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to approve proposal." });
    }
});
exports.hrCompensationRouter.post("/cycles/:id/approve-all", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || req.user?.userId || "Admin";
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const cycle = await db.compensationCycle.findFirst({ where: { id: req.params.id, tenantId } });
        if (!cycle)
            return res.status(404).json({ error: "Compensation cycle not found." });
        const resUpdate = await db.compensationProposal.updateMany({
            where: {
                tenantId,
                compCycleId: cycle.id,
                status: { in: ["draft", "submitted_by_manager", "hr_approved"] },
            },
            data: {
                status: "finance_approved",
                hrApprovedBy: actor,
                hrApprovedAt: now,
                financeApprovedBy: actor,
                financeApprovedAt: now,
            },
        });
        if (resUpdate.count === 0) {
            return res.status(400).json({ error: "No pending proposals to approve. Initialize proposals first." });
        }
        await db.compensationCycle.update({
            where: { id: cycle.id },
            data: { status: "approved" },
        });
        return res.json({ approvedCount: resUpdate.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to approve cycle proposals." });
    }
});
exports.hrCompensationRouter.post("/cycles/:id/apply", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || req.user?.id || "system";
        const db = (0, tenant_context_1.getTenantDb)();
        const cycle = await db.compensationCycle.findFirst({ where: { id: req.params.id, tenantId } });
        if (!cycle)
            return res.status(404).json({ error: "Compensation cycle not found." });
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /cycles/:id/apply (compensationProposal) requires complete scoped set for transactional/business integrity
        const approvedProposals = await db.compensationProposal.findMany({
            where: {
                tenantId,
                compCycleId: cycle.id,
                status: { in: ["finance_approved", "hr_approved"] },
            },
            include: {
                employee: true,
                promotionDesignation: true,
            },
        });
        if (approvedProposals.length === 0) {
            return res.status(400).json({ error: "No approved proposals found to apply. Approve proposals first." });
        }
        const now = new Date();
        const dayBeforeEffective = new Date(new Date(cycle.effectiveDate).getTime() - 86400000);
        let appliedCount = 0;
        let arrearsCreatedCount = 0;
        let totalArrearsValue = 0;
        for (const prop of approvedProposals) {
            const newAnnual = Number(prop.proposedAnnualCtc || 0);
            const newMonthly = Number(prop.proposedMonthlyCtc || 0);
            const oldMonthly = Number(prop.currentMonthlyCtc || 0);
            // 1. Capture previous current salary assignment (structure + component items) before closing
            const prevAssignment = await db.employeeSalaryAssignment.findFirst({
                where: { tenantId, employeeId: prop.employeeId, isCurrent: true },
                include: { items: { include: { component: true } } },
                orderBy: { effectiveFrom: "desc" },
            });
            await db.employeeSalaryAssignment.updateMany({
                where: { tenantId, employeeId: prop.employeeId, isCurrent: true },
                data: { isCurrent: false, effectiveTo: dayBeforeEffective },
            });
            // 2. Create effective-dated new salary assignment preserving structureId and scaling salary component items
            const scaleFactor = oldMonthly > 0 ? newMonthly / oldMonthly : 1;
            const scaledItems = prevAssignment?.items?.length
                ? prevAssignment.items.map((it) => {
                    const comp = it.component;
                    const calcType = String(comp?.calculationType || "fixed").toLowerCase();
                    const isPct = calcType.includes("percent");
                    const nextMonthly = isPct
                        ? Math.round((newMonthly * Number(comp?.defaultValue || 0)) / 100 * 100) / 100
                        : Math.round(Number(it.monthlyAmount || 0) * scaleFactor * 100) / 100;
                    return {
                        componentId: it.componentId,
                        monthlyAmount: nextMonthly,
                        annualAmount: Math.round(nextMonthly * 12 * 100) / 100,
                    };
                })
                : [];
            const assignment = await db.employeeSalaryAssignment.create({
                data: {
                    tenantId,
                    employeeId: prop.employeeId,
                    structureId: prevAssignment?.structureId || null,
                    ctcAnnual: newAnnual,
                    ctcMonthly: newMonthly,
                    effectiveFrom: prop.effectiveDate,
                    isCurrent: true,
                    taxRegime: prevAssignment?.taxRegime || prop.employee?.taxRegime || "new",
                    remarks: `Applied via Compensation Cycle ${cycle.code} (${prop.proposedHikePct}% increment)`,
                    ...(scaledItems.length > 0 ? { items: { create: scaledItems } } : {}),
                },
            });
            // 3. Update Employee.salary (and designation if promoted)
            await db.employee.update({
                where: { id: prop.employeeId },
                data: {
                    salary: newMonthly,
                    ...(prop.promotionDesignationId
                        ? {
                            designationId: prop.promotionDesignationId,
                            position: prop.promotionDesignation?.name || prop.employee?.position,
                        }
                        : {}),
                },
            });
            // 4. FIX-064: Statutory Retroactive Arrears (EPF/ESI + locked payroll periods + duplicate guard)
            const prevBasicItem = prevAssignment?.items?.find((it) => /basic/i.test(String(it.component?.name || it.component?.code || "")));
            const oldBasicMonthly = prevBasicItem ? Number(prevBasicItem.monthlyAmount || 0) : undefined;
            const newBasicMonthly = oldBasicMonthly !== undefined ? Math.round(oldBasicMonthly * scaleFactor * 100) / 100 : undefined;
            const retroRes = await (0, revision_arrears_integration_service_1.computeAndPersistRevisionArrears)(db, {
                tenantId,
                actorId,
                employeeId: prop.employeeId,
                compProposalId: prop.id,
                cycleCode: cycle.code,
                proposedHikePct: Number(prop.proposedHikePct || 0),
                oldMonthlyCtc: oldMonthly,
                newMonthlyCtc: newMonthly,
                oldBasicMonthly,
                newBasicMonthly,
                epfApplicable: prop.employee?.pfApplicable !== false,
                esiApplicable: Boolean(prop.employee?.esiApplicable),
                effectiveDate: prop.effectiveDate,
                appliedDate: now,
            });
            const arrearCalc = {
                hasArrears: retroRes.hasArrears,
                totalArrearAmount: retroRes.totalNetPayableArrear,
                monthsCount: retroRes.monthsCount,
            };
            if (retroRes.hasArrears && !retroRes.duplicateSkipped) {
                arrearsCreatedCount += 1;
                totalArrearsValue += retroRes.totalNetPayableArrear;
            }
            // 5. Generate formal Salary Revision Letter (with Sandbox e-Sign readiness)
            const empName = `${prop.employee?.firstName || ""} ${prop.employee?.lastName || ""}`.trim();
            const letterHtml = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>Salary Revision &amp; Increment Letter</h2>
          <p><strong>Cycle:</strong> ${cycle.name} (${cycle.code})</p>
          <p><strong>Employee:</strong> ${empName} (${prop.employee?.employeeCode || ""})</p>
          <p><strong>Effective Date:</strong> ${new Date(prop.effectiveDate).toISOString().split("T")[0]}</p>
          <p>We are pleased to revise your Annual CTC from <strong>INR ${Number(prop.currentAnnualCtc).toLocaleString("en-IN")}</strong> to <strong>INR ${newAnnual.toLocaleString("en-IN")}</strong> (+${prop.proposedHikePct}%).</p>
          ${Number(prop.lumpSumBonus || 0) > 0 ? `<p><strong>One-Time Lump-Sum Bonus:</strong> INR ${Number(prop.lumpSumBonus).toLocaleString("en-IN")}</p>` : ""}
          ${arrearCalc.hasArrears ? `<p><strong>Retroactive Arrears Queued for Next Payroll:</strong> INR ${arrearCalc.totalArrearAmount.toLocaleString("en-IN")} (${arrearCalc.monthsCount} month(s))</p>` : ""}
          <p><em>Structurally validated under India Code on Wages, 2019 (50% Wage Rule).</em></p>
        </div>
      `;
            const letter = await db.generatedLetter.create({
                data: {
                    tenantId,
                    employeeId: prop.employeeId,
                    letterType: "salary_revision",
                    title: `Salary Revision Letter — ${cycle.name}`,
                    contentHtml: letterHtml,
                    issuedById: actorId,
                },
            });
            await db.compensationProposal.update({
                where: { id: prop.id },
                data: {
                    status: "applied",
                    appliedAssignmentId: assignment.id,
                    revisionLetterId: letter.id,
                    esignStatus: "pending_esign",
                },
            });
            appliedCount += 1;
        }
        const updatedCycle = await db.compensationCycle.update({
            where: { id: cycle.id },
            data: { status: "applied_to_payroll", appliedAt: now },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "COMPENSATION_CYCLE_APPLIED",
            entityType: "CompensationCycle",
            entityId: cycle.id,
            details: { appliedCount, arrearsCreatedCount, totalArrearsValue },
        }).catch(() => { });
        return res.json({
            cycle: updatedCycle,
            appliedCount,
            arrearsCreatedCount,
            totalArrearsValue: Math.round(totalArrearsValue * 100) / 100,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to apply compensation cycle." });
    }
});
exports.hrCompensationRouter.get("/arrears", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const arrears = await db.payrollArrearEntry.findMany({
            where: { tenantId },
            include: {
                employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } } },
                compProposal: { select: { id: true, proposedHikePct: true, compCycle: { select: { code: true, name: true } } } },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ arrears });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch payroll arrears ledger." });
    }
});
exports.hrCompensationRouter.post("/arrears/:id/mark-paid", requireCompAdmin, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.payrollArrearEntry.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Arrear ledger entry not found." });
        if (existing.status === "paid") {
            return res.status(400).json({ error: "This arrear entry is already marked as paid." });
        }
        await db.payrollArrearEntry.update({
            where: { id: existing.id },
            data: { status: "paid", paidAt: new Date() },
        });
        return res.json({ updatedCount: 1 });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to mark arrear paid." });
    }
});
// =========================================================================
// EMPLOYEE SELF-SERVICE REVISIONS & SANDBOX E-SIGN (/api/me/compensation)
// =========================================================================
exports.meCompensationRouter.get("/my-revisions", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp) {
            return res.json({ revisions: [], arrears: [], letters: [] });
        }
        const [revisions, arrears, letters] = await Promise.all([
            db.compensationProposal.findMany({
                where: { tenantId, employeeId: emp.id, status: "applied" },
                include: {
                    compCycle: { select: { id: true, code: true, name: true, financialYear: true } },
                    promotionDesignation: { select: { name: true } },
                },
                orderBy: { effectiveDate: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.payrollArrearEntry.findMany({
                where: { tenantId, employeeId: emp.id },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.generatedLetter.findMany({
                where: { tenantId, employeeId: emp.id, letterType: "salary_revision" },
                orderBy: { issuedAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
        ]);
        return res.json({ revisions, arrears, letters });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch salary revisions." });
    }
});
exports.meCompensationRouter.post("/revisions/:id/esign", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        const prop = await db.compensationProposal.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!prop)
            return res.status(404).json({ error: "Salary revision not found." });
        if (!emp || prop.employeeId !== emp.id) {
            return res.status(403).json({ error: "Forbidden: Only the employee can e-sign their revision letter." });
        }
        const updated = await db.compensationProposal.update({
            where: { id: prop.id },
            data: {
                esignStatus: "sandbox_signed",
                esignSignedAt: new Date(),
            },
        });
        return res.json({
            proposal: updated,
            adapter: "sandbox_esign_v1",
            message: "Salary revision letter acknowledged via Sandbox e-Sign adapter.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to e-sign revision letter." });
    }
});
