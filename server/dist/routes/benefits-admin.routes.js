"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.meBenefitsRouter = exports.hrBenefitsRouter = void 0;
exports.invalidateBenefitsOverviewCache = invalidateBenefitsOverviewCache;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const wave2_enterprise_engine_service_1 = require("../services/wave2-enterprise-engine.service");
const pagination_1 = require("../lib/pagination");
const HR_BENEFITS_ROLES = [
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
const VALID_BENEFIT_PLAN_TYPES = ["gmc_health", "gpa_accident", "gtl_term_life", "corporate_nps"];
function requireBenefitsAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_BENEFITS_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Payroll Admin role required." });
}
async function resolveCurrentEmployee(db, tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    const email = req.user?.email;
    return db.employee.findFirst({
        where: { tenantId, OR: [...(userId ? [{ userId }] : []), ...(email ? [{ email }] : [])] },
        select: { id: true, employeeCode: true, firstName: true, lastName: true, salary: true, taxRegime: true },
    });
}
// =========================================================================
// HR BENEFITS ADMINISTRATION API (/api/hr/benefits)
// =========================================================================
exports.hrBenefitsRouter = (0, express_1.Router)();
exports.hrBenefitsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("benefits-admin"), requireBenefitsAdmin);
const BENEFITS_OVERVIEW_CACHE_TTL_MS = 15_000;
const benefitsOverviewCache = new Map();
function invalidateBenefitsOverviewCache(tenantId) {
    if (!tenantId) {
        const count = benefitsOverviewCache.size;
        benefitsOverviewCache.clear();
        return count;
    }
    return benefitsOverviewCache.delete(tenantId) ? 1 : 0;
}
exports.hrBenefitsRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const now = Date.now();
        const bypassCache = req.query.refresh === "true" || req.query.nocache === "1";
        if (!bypassCache) {
            const cached = benefitsOverviewCache.get(tenantId);
            if (cached && cached.expiresAt > now) {
                return res.json(cached.payload);
            }
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const [plans, enrollments, claims, esopGrants, employees] = await Promise.all([
            db.benefitPlan.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    name: true,
                    planType: true,
                    insurerName: true,
                    policyNumber: true,
                    baseSumInsured: true,
                    employerContributionAnnual: true,
                    employeeTopUpRatePct: true,
                    maxDependents: true,
                    enrollmentOpenUntil: true,
                    status: true,
                    createdAt: true,
                    _count: { select: { enrollments: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            db.employeeBenefitEnrollment.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    benefitPlanId: true,
                    employeeId: true,
                    baseSumInsured: true,
                    topUpSumInsured: true,
                    annualEmployeeDeduction: true,
                    monthlyPayrollDeduction: true,
                    employerNpsPct: true,
                    ecardNumber: true,
                    status: true,
                    enrolledAt: true,
                    benefitPlan: { select: { id: true, name: true, planType: true, insurerName: true } },
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
                orderBy: { enrolledAt: "desc" },
                take: 100,
            }),
            db.benefitClaim.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    enrollmentId: true,
                    employeeId: true,
                    claimNumber: true,
                    hospitalName: true,
                    admissionDate: true,
                    claimAmount: true,
                    approvedAmount: true,
                    claimType: true,
                    status: true,
                    remarks: true,
                    createdAt: true,
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                    enrollment: { select: { id: true, benefitPlan: { select: { name: true } } } },
                },
                orderBy: { createdAt: "desc" },
                take: 60,
            }),
            db.esopGrant.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    employeeId: true,
                    grantCode: true,
                    grantDate: true,
                    totalOptions: true,
                    exercisePriceInr: true,
                    fairMarketValueInr: true,
                    vestingMonths: true,
                    cliffMonths: true,
                    vestingFrequency: true,
                    exercisedOptions: true,
                    status: true,
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
                orderBy: { grantDate: "desc" },
                take: 100,
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true },
                orderBy: { firstName: "asc" },
                take: 250,
            }),
        ]);
        const enrichedGrants = esopGrants.map((g) => ({
            ...g,
            vesting: (0, wave2_enterprise_engine_service_1.calculateEsopVesting)({
                totalOptions: g.totalOptions,
                grantDate: g.grantDate,
                vestingMonths: g.vestingMonths,
                cliffMonths: g.cliffMonths,
                exercisedOptions: g.exercisedOptions,
                exercisePriceInr: Number(g.exercisePriceInr),
                fairMarketValueInr: Number(g.fairMarketValueInr),
            }),
        }));
        const payload = {
            stats: {
                activePlans: plans.filter((p) => p.status === "active").length,
                enrolledEmployees: enrollments.length,
                monthlyPayrollDeductionsInr: Math.round(enrollments.reduce((s, e) => s + Number(e.monthlyPayrollDeduction || 0), 0)),
                openClaims: claims.filter((c) => ["submitted", "under_review"].includes(c.status)).length,
                totalEsopOptions: esopGrants.reduce((s, g) => s + Number(g.totalOptions || 0), 0),
            },
            plans,
            enrollments,
            claims,
            esopGrants: enrichedGrants,
            employees,
        };
        if (benefitsOverviewCache.size >= 300) {
            const oldestKey = benefitsOverviewCache.keys().next().value;
            if (oldestKey !== undefined)
                benefitsOverviewCache.delete(oldestKey);
        }
        benefitsOverviewCache.set(tenantId, { payload, expiresAt: now + BENEFITS_OVERVIEW_CACHE_TTL_MS });
        return res.json(payload);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load benefits overview." });
    }
});
exports.hrBenefitsRouter.post("/plans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { name, planType = "gmc_health", insurerName, policyNumber, baseSumInsured = 500000, employerContributionAnnual = 12000, employeeTopUpRatePct = 1.25, maxDependents = 5, enrollmentOpenUntil, } = req.body;
        const cleanName = String(name || "").trim();
        if (!cleanName)
            return res.status(400).json({ error: "Plan name is required." });
        if (!VALID_BENEFIT_PLAN_TYPES.includes(String(planType))) {
            return res.status(400).json({ error: "Invalid benefit plan type." });
        }
        const parsedSum = Number(baseSumInsured);
        const parsedContrib = Number(employerContributionAnnual);
        const parsedTopUp = Number(employeeTopUpRatePct);
        const parsedMaxDep = Math.round(Number(maxDependents));
        if (!Number.isFinite(parsedSum) || parsedSum < 0) {
            return res.status(400).json({ error: "Base sum insured must be a non-negative number." });
        }
        if (!Number.isFinite(parsedContrib) || parsedContrib < 0) {
            return res.status(400).json({ error: "Employer annual contribution must be a non-negative number." });
        }
        if (!Number.isFinite(parsedTopUp) || parsedTopUp < 0 || parsedTopUp > 100) {
            return res.status(400).json({ error: "Employee top-up rate (%) must be between 0 and 100." });
        }
        if (!Number.isFinite(parsedMaxDep) || parsedMaxDep < 0 || parsedMaxDep > 20) {
            return res.status(400).json({ error: "Max dependents must be between 0 and 20." });
        }
        let parsedOpenUntil = null;
        if (enrollmentOpenUntil) {
            parsedOpenUntil = new Date(enrollmentOpenUntil);
            if (Number.isNaN(parsedOpenUntil.getTime())) {
                return res.status(400).json({ error: "Invalid enrollment open until date." });
            }
        }
        const created = await db.benefitPlan.create({
            data: {
                tenantId,
                name: cleanName,
                planType,
                insurerName: insurerName ? String(insurerName).trim() : null,
                policyNumber: policyNumber ? String(policyNumber).trim() : null,
                baseSumInsured: parsedSum,
                employerContributionAnnual: parsedContrib,
                employeeTopUpRatePct: parsedTopUp,
                maxDependents: parsedMaxDep,
                enrollmentOpenUntil: parsedOpenUntil,
            },
        });
        invalidateBenefitsOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create benefit plan." });
    }
});
exports.hrBenefitsRouter.post("/claims/:id/review", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { status, approvedAmount, remarks } = req.body;
        if (!["under_review", "approved", "settled", "rejected"].includes(status)) {
            return res.status(400).json({ error: "Invalid claim status." });
        }
        if (approvedAmount != null && (!Number.isFinite(Number(approvedAmount)) || Number(approvedAmount) < 0)) {
            return res.status(400).json({ error: "Approved amount must be a non-negative number." });
        }
        const updated = await db.benefitClaim.updateMany({
            where: { id: req.params.id, tenantId },
            data: {
                status,
                approvedAmount: approvedAmount != null ? Number(approvedAmount) : undefined,
                remarks: remarks ?? undefined,
            },
        });
        if (updated.count === 0) {
            return res.status(404).json({ error: "Benefit claim not found." });
        }
        invalidateBenefitsOverviewCache(tenantId);
        return res.json({ updatedCount: updated.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update claim." });
    }
});
exports.hrBenefitsRouter.post("/esop-grants", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, grantDate, totalOptions, exercisePriceInr = 10, fairMarketValueInr = 250, vestingMonths = 48, cliffMonths = 12, } = req.body;
        const parsedOptions = Number(totalOptions);
        const parsedExercise = Number(exercisePriceInr);
        const parsedFmv = Number(fairMarketValueInr);
        const parsedVesting = Math.round(Number(vestingMonths));
        const parsedCliff = Math.round(Number(cliffMonths));
        if (!employeeId || !Number.isInteger(parsedOptions) || parsedOptions <= 0) {
            return res.status(400).json({ error: "Employee and a positive integer count of total options are required." });
        }
        if (!Number.isFinite(parsedExercise) || parsedExercise < 0 || !Number.isFinite(parsedFmv) || parsedFmv < 0) {
            return res.status(400).json({ error: "Exercise price and FMV must be non-negative numbers." });
        }
        if (!Number.isFinite(parsedVesting) || parsedVesting < 1 || !Number.isFinite(parsedCliff) || parsedCliff < 0 || parsedCliff > parsedVesting) {
            return res.status(400).json({ error: "Vesting schedule is invalid (cliff must not exceed vesting duration)." });
        }
        const parsedGrantDate = grantDate ? new Date(grantDate) : new Date();
        if (Number.isNaN(parsedGrantDate.getTime())) {
            return res.status(400).json({ error: "Invalid ESOP grant date." });
        }
        const empExists = await db.employee.findFirst({ where: { id: String(employeeId), tenantId }, select: { id: true } });
        if (!empExists) {
            return res.status(404).json({ error: "Selected employee not found in this workspace." });
        }
        const grantCode = `ESOP-${new Date().getFullYear()}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
        const created = await db.esopGrant.create({
            data: {
                tenantId,
                employeeId: empExists.id,
                grantCode,
                grantDate: parsedGrantDate,
                totalOptions: parsedOptions,
                exercisePriceInr: parsedExercise,
                fairMarketValueInr: parsedFmv,
                vestingMonths: parsedVesting,
                cliffMonths: parsedCliff,
            },
        });
        invalidateBenefitsOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create ESOP grant." });
    }
});
// =========================================================================
// EMPLOYEE SELF-SERVICE BENEFITS, CLAIMS & ESOP (/api/me/benefits)
// =========================================================================
exports.meBenefitsRouter = (0, express_1.Router)();
exports.meBenefitsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("benefits-admin"));
exports.meBenefitsRouter.get("/my-benefits", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp) {
            return res.json({ employee: null, availablePlans: [], enrollments: [], claims: [], esopGrants: [] });
        }
        const [availablePlans, enrollments, claims, esopGrants] = await Promise.all([
            db.benefitPlan.findMany({ where: { tenantId, status: "active" }, orderBy: { createdAt: "desc" }, take: (0, pagination_1.resolveSafeTake)(req) }),
            db.employeeBenefitEnrollment.findMany({
                where: { tenantId, employeeId: emp.id },
                include: { benefitPlan: true },
                orderBy: { enrolledAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.benefitClaim.findMany({
                where: { tenantId, employeeId: emp.id },
                include: { enrollment: { include: { benefitPlan: { select: { name: true } } } } },
                orderBy: { createdAt: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.esopGrant.findMany({
                where: { tenantId, employeeId: emp.id },
                orderBy: { grantDate: "desc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
        ]);
        const annualBasic = Number(emp.salary || 0) * 12 * 0.5;
        const npsEstimate = (0, wave2_enterprise_engine_service_1.calculateCorporateNpsTaxShield)({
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
            esopGrants: esopGrants.map((g) => ({
                ...g,
                vesting: (0, wave2_enterprise_engine_service_1.calculateEsopVesting)({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load my benefits." });
    }
});
exports.meBenefitsRouter.post("/enroll", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const { benefitPlanId, topUpSumInsured = 0, employerNpsPct, dependents = [] } = req.body;
        const plan = await db.benefitPlan.findFirst({ where: { id: benefitPlanId, tenantId, status: "active" } });
        if (!plan)
            return res.status(404).json({ error: "Active benefit plan not found." });
        const depList = Array.isArray(dependents) ? dependents.slice(0, plan.maxDependents) : [];
        const ded = (0, wave2_enterprise_engine_service_1.calculateBenefitTopUpDeduction)({
            topUpSumInsured: Number(topUpSumInsured || 0),
            ratePct: Number(plan.employeeTopUpRatePct || 1.25),
            dependentsCount: depList.length,
        });
        const ecardNumber = `ECARD-${plan.planType.slice(0, 3).toUpperCase()}-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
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
        invalidateBenefitsOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to enroll in benefit plan." });
    }
});
exports.meBenefitsRouter.post("/claims", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const { enrollmentId, hospitalName, admissionDate, claimAmount, claimType = "cashless", remarks } = req.body;
        if (!enrollmentId || !hospitalName?.trim() || !Number(claimAmount)) {
            return res.status(400).json({ error: "Enrollment, hospital name, and claim amount are required." });
        }
        const claimNumber = `CLM-${new Date().getFullYear()}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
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
        invalidateBenefitsOverviewCache(tenantId);
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit insurance claim." });
    }
});
