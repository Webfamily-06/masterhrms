"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrClraRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const wave2_enterprise_engine_service_1 = require("../services/wave2-enterprise-engine.service");
const HR_CLRA_ROLES = [
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
];
const VALID_CLRA_SKILLS = ["unskilled", "semi_skilled", "skilled", "highly_skilled"];
function requireClraAdmin(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.some((r) => HR_CLRA_ROLES.includes(r)))
        return next();
    return res.status(403).json({ error: "Forbidden: HR or Plant Compliance Admin role required." });
}
exports.hrClraRouter = (0, express_1.Router)();
exports.hrClraRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("clra-management"), requireClraAdmin);
exports.hrClraRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [agencies, workers, establishments] = await Promise.all([
            db.contractorAgency.findMany({
                where: { tenantId },
                include: {
                    establishment: { select: { id: true, name: true, stateCode: true, clraLicenceNo: true } },
                    _count: { select: { workers: true } },
                },
                orderBy: { createdAt: "desc" },
            }),
            db.contractWorker.findMany({
                where: { tenantId },
                include: {
                    contractorAgency: { select: { id: true, agencyName: true, clraLicenseNumber: true } },
                    establishment: { select: { id: true, name: true, stateCode: true } },
                },
                orderBy: { createdAt: "desc" },
            }),
            db.establishment.findMany({
                where: { tenantId },
                select: { id: true, name: true, stateCode: true, clraLicenceNo: true },
                orderBy: { name: "asc" },
            }),
        ]);
        const now = new Date();
        const enrichedWorkers = workers.map((w) => {
            const audit = (0, wave2_enterprise_engine_service_1.evaluateClraWorkerCompliance)({
                dailyWageInr: Number(w.dailyWageInr),
                workStateCode: w.workStateCode,
                skillCategory: w.skillCategory,
                gatePassValidUntil: w.gatePassValidUntil,
                asOfDate: now,
            });
            return {
                ...w,
                audit,
                estimatedMonthlyWageInr: Math.round(Number(w.dailyWageInr || 0) * Number(w.daysWorkedCurrentMonth || 0)),
            };
        });
        const nonCompliantWages = enrichedWorkers.filter((w) => !w.audit.wageCompliant).length;
        const expiredGatePasses = enrichedWorkers.filter((w) => !w.audit.gatePassValid).length;
        const expiringLicenses = agencies.filter((a) => new Date(a.licenseValidUntil).getTime() - now.getTime() < 30 * 86400000).length;
        return res.json({
            stats: {
                totalAgencies: agencies.length,
                totalWorkers: enrichedWorkers.length,
                nonCompliantWages,
                expiredGatePasses,
                expiringLicenses,
                monthlyContractWageBillInr: enrichedWorkers.reduce((s, w) => s + w.estimatedMonthlyWageInr, 0),
            },
            agencies,
            workers: enrichedWorkers,
            establishments,
            minWageBenchmarks: wave2_enterprise_engine_service_1.INDIA_STATE_MIN_DAILY_WAGES,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load CLRA management overview." });
    }
});
exports.hrClraRouter.post("/agencies", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { establishmentId, agencyName, contactPerson, phone, email, gstin, clraLicenseNumber, licenseValidUntil, maxLicensedWorkers = 50, epfSubCode, esicSubCode, } = req.body;
        if (!agencyName?.trim() || !contactPerson?.trim() || !clraLicenseNumber?.trim()) {
            return res.status(400).json({ error: "Agency name, contact person, and CLRA license number are required." });
        }
        const parsedMaxWorkers = Math.round(Number(maxLicensedWorkers));
        if (!Number.isFinite(parsedMaxWorkers) || parsedMaxWorkers < 1 || parsedMaxWorkers > 100000) {
            return res.status(400).json({ error: "Licensed worker cap must be a positive integer (1 to 100,000)." });
        }
        let parsedValidUntil = new Date(Date.now() + 365 * 86400000);
        if (licenseValidUntil) {
            parsedValidUntil = new Date(licenseValidUntil);
            if (Number.isNaN(parsedValidUntil.getTime())) {
                return res.status(400).json({ error: "Invalid CLRA license expiry date." });
            }
        }
        const created = await db.contractorAgency.create({
            data: {
                tenantId,
                establishmentId: establishmentId || null,
                agencyName: String(agencyName).trim(),
                contactPerson: String(contactPerson).trim(),
                phone: String(phone || "—").trim(),
                email: email ? String(email).trim().toLowerCase() : null,
                gstin: gstin ? String(gstin).trim().toUpperCase() : null,
                clraLicenseNumber: String(clraLicenseNumber).trim().toUpperCase(),
                licenseValidUntil: parsedValidUntil,
                maxLicensedWorkers: parsedMaxWorkers,
                epfSubCode: epfSubCode ? String(epfSubCode).trim() : null,
                esicSubCode: esicSubCode ? String(esicSubCode).trim() : null,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to register contractor agency." });
    }
});
exports.hrClraRouter.post("/workers", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { contractorAgencyId, establishmentId, fullName, phone, aadhaarMasked, skillCategory = "semi_skilled", workStateCode = "TN", dailyWageInr, gatePassValidUntil, daysWorkedCurrentMonth = 26, } = req.body;
        const parsedWage = Number(dailyWageInr);
        const parsedDays = Math.round(Number(daysWorkedCurrentMonth ?? 0));
        if (!contractorAgencyId || !fullName?.trim() || !Number.isFinite(parsedWage) || parsedWage <= 0) {
            return res.status(400).json({ error: "Contractor agency, worker full name, and a positive daily wage are required." });
        }
        if (!Number.isFinite(parsedDays) || parsedDays < 0 || parsedDays > 31) {
            return res.status(400).json({ error: "Days worked must be a whole number between 0 and 31." });
        }
        if (!VALID_CLRA_SKILLS.includes(String(skillCategory))) {
            return res.status(400).json({ error: "Invalid skill category selected." });
        }
        const agency = await db.contractorAgency.findFirst({
            where: { id: contractorAgencyId, tenantId },
            include: { _count: { select: { workers: true } } },
        });
        if (!agency)
            return res.status(404).json({ error: "Contractor agency not found." });
        if (agency._count.workers >= agency.maxLicensedWorkers) {
            return res.status(400).json({
                error: `CLRA License worker cap exceeded (${agency._count.workers}/${agency.maxLicensedWorkers}). Renew license capacity first.`,
            });
        }
        const passExpiry = gatePassValidUntil
            ? new Date(gatePassValidUntil)
            : new Date(Date.now() + 180 * 86400000);
        if (Number.isNaN(passExpiry.getTime())) {
            return res.status(400).json({ error: "Invalid gate pass validity date." });
        }
        const audit = (0, wave2_enterprise_engine_service_1.evaluateClraWorkerCompliance)({
            dailyWageInr: parsedWage,
            workStateCode,
            skillCategory,
            gatePassValidUntil: passExpiry,
        });
        const workerCode = `CW-${new Date().getFullYear()}-${crypto_1.default.randomBytes(2).toString("hex").toUpperCase()}`;
        const gatePassNumber = `GP-${String(workStateCode).toUpperCase()}-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const created = await db.contractWorker.create({
            data: {
                tenantId,
                contractorAgencyId,
                establishmentId: establishmentId || agency.establishmentId || null,
                workerCode,
                fullName: String(fullName).trim(),
                phone: phone ? String(phone).trim() : null,
                aadhaarMasked: aadhaarMasked || null,
                skillCategory,
                workStateCode: String(workStateCode).toUpperCase(),
                dailyWageInr: parsedWage,
                statutoryMinDailyWageInr: audit.statutoryMinDailyWageInr,
                wageCompliant: audit.wageCompliant,
                gatePassNumber,
                gatePassValidUntil: passExpiry,
                daysWorkedCurrentMonth: parsedDays,
            },
        });
        return res.status(201).json({ worker: created, audit });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to register contract worker." });
    }
});
exports.hrClraRouter.post("/workers/:id/attendance", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { daysWorkedCurrentMonth, dailyWageInr } = req.body;
        const worker = await db.contractWorker.findFirst({ where: { id: req.params.id, tenantId } });
        if (!worker)
            return res.status(404).json({ error: "Contract worker not found." });
        const nextWage = dailyWageInr != null ? Number(dailyWageInr) : Number(worker.dailyWageInr);
        if (!Number.isFinite(nextWage) || nextWage <= 0) {
            return res.status(400).json({ error: "Daily wage must be a positive number." });
        }
        const nextDays = daysWorkedCurrentMonth != null ? Math.round(Number(daysWorkedCurrentMonth)) : worker.daysWorkedCurrentMonth;
        if (!Number.isFinite(nextDays) || nextDays < 0 || nextDays > 31) {
            return res.status(400).json({ error: "Days worked must be between 0 and 31." });
        }
        const audit = (0, wave2_enterprise_engine_service_1.evaluateClraWorkerCompliance)({
            dailyWageInr: nextWage,
            workStateCode: worker.workStateCode,
            skillCategory: worker.skillCategory,
            gatePassValidUntil: worker.gatePassValidUntil,
        });
        const updated = await db.contractWorker.update({
            where: { id: worker.id },
            data: {
                daysWorkedCurrentMonth: nextDays,
                dailyWageInr: nextWage,
                statutoryMinDailyWageInr: audit.statutoryMinDailyWageInr,
                wageCompliant: audit.wageCompliant,
            },
        });
        return res.json({ worker: updated, audit });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update contract worker attendance/wage." });
    }
});
