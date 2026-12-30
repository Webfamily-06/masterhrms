"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrExitIntelligenceRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const wave2_enterprise_engine_service_1 = require("../services/wave2-enterprise-engine.service");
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
function requireExitAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_EXIT_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR Admin role required." });
}
exports.hrExitIntelligenceRouter = (0, express_1.Router)();
exports.hrExitIntelligenceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("exit-intelligence"), requireExitAdmin);
exports.hrExitIntelligenceRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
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
        const analytics = (0, wave2_enterprise_engine_service_1.computeAttritionRootCauseBreakdown)(records);
        const alumniDirectory = records.filter((r) => r.alumniOptIn);
        return res.json({
            analytics,
            records,
            alumniDirectory,
            exits,
            employees,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Exit 2.0 overview." });
    }
});
exports.hrExitIntelligenceRouter.post("/records", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, employeeExitId, lastWorkingDay, requiredNoticeDays = 60, servedNoticeDays = 60, monthlyBaseSalary, employerWaived = false, primaryExitReason = "career_growth", overallExperienceRating = 4, managerRating = 4, wouldRecommendCompany = true, rehireEligibility = "eligible", rehireNotes, alumniOptIn = true, alumniEmail, alumniPhone, exitInterviewAnswersJson, } = req.body;
        if (!employeeId)
            return res.status(400).json({ error: "Employee selection is required." });
        const emp = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            include: { department: { select: { name: true } } },
        });
        if (!emp)
            return res.status(404).json({ error: "Employee not found." });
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
        const parsedExpRating = overallExperienceRating != null && overallExperienceRating !== ""
            ? Math.round(Number(overallExperienceRating))
            : null;
        const parsedMgrRating = managerRating != null && managerRating !== "" ? Math.round(Number(managerRating)) : null;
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
        const parsedLwd = lastWorkingDay ? new Date(lastWorkingDay) : new Date();
        if (Number.isNaN(parsedLwd.getTime())) {
            return res.status(400).json({ error: "Invalid last working day date." });
        }
        if (rehireEligibility && !VALID_REHIRE_ELIGIBILITY.includes(String(rehireEligibility))) {
            return res.status(400).json({ error: "Invalid rehire eligibility value." });
        }
        const buyout = (0, wave2_enterprise_engine_service_1.calculateNoticeBuyout)({
            requiredNoticeDays: parsedReqNotice,
            servedNoticeDays: parsedServedNotice,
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
                rehireEligibility,
                rehireNotes: rehireNotes || null,
                alumniOptIn: Boolean(alumniOptIn),
                alumniEmail: cleanEmail || emp.email,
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
                .catch(() => { });
        }
        return res.status(201).json({ record: created, buyout });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to record Exit 2.0 intelligence." });
    }
});
exports.hrExitIntelligenceRouter.patch("/records/:id/boomerang", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { boomerangStatus, rehireEligibility, rehireNotes } = req.body;
        if (boomerangStatus && !VALID_BOOMERANG_STATUSES.includes(String(boomerangStatus))) {
            return res.status(400).json({ error: "Invalid boomerang status." });
        }
        if (rehireEligibility && !VALID_REHIRE_ELIGIBILITY.includes(String(rehireEligibility))) {
            return res.status(400).json({ error: "Invalid rehire eligibility." });
        }
        const updated = await db.exitIntelligenceRecord.updateMany({
            where: { id: req.params.id, tenantId },
            data: {
                ...(boomerangStatus ? { boomerangStatus } : {}),
                ...(rehireEligibility ? { rehireEligibility } : {}),
                ...(rehireNotes !== undefined ? { rehireNotes } : {}),
            },
        });
        if (updated.count === 0) {
            return res.status(404).json({ error: "Exit intelligence record not found." });
        }
        return res.json({ updatedCount: updated.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update alumni/boomerang record." });
    }
});
