"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrPlantOpsRouter = exports.hrEnterpriseIntegrationsRouter = exports.meVernacularRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_1 = require("../context/tenant-context");
const prisma_1 = require("../prisma");
const wave3_enterprise_engine_service_1 = require("../services/wave3-enterprise-engine.service");
const HR_ADMIN_ROLES = [
    "super_admin",
    "tenant_admin",
    "company_admin",
    "hr_admin",
    "hr_manager",
    "hr",
    "payroll_admin",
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
        select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true },
    });
}
// =========================================================================
// A15: BLUE-COLLAR & VERNACULAR MODE (/api/me/vernacular)
// =========================================================================
exports.meVernacularRouter = (0, express_1.Router)();
exports.meVernacularRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("vernacular-kiosk"));
exports.meVernacularRouter.get("/home", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp) {
            return res.json({
                employee: null,
                preference: { preferredLocale: "en", iconFirstMode: true },
                dictionary: wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY,
                stats: { presentDaysThisMonth: 0, latestNetSalary: 0 },
            });
        }
        const now = new Date();
        const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        const [pref, presentCount, latestPayslip] = await Promise.all([
            db.vernacularPreference.findUnique({ where: { employeeId: emp.id } }),
            db.attendance.count({ where: { tenantId, employeeId: emp.id, date: { gte: monthStart } } }),
            db.payslip.findFirst({
                where: { tenantId, employeeId: emp.id },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
            }),
        ]);
        return res.json({
            employee: emp,
            preference: pref || { preferredLocale: "en", iconFirstMode: true, voicePromptsEnabled: false },
            dictionary: wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY,
            stats: {
                presentDaysThisMonth: presentCount,
                latestNetSalary: Number(latestPayslip?.netSalary || 0),
                latestPayslipPeriod: latestPayslip
                    ? `${String(latestPayslip.periodMonth).padStart(2, "0")}/${latestPayslip.periodYear}`
                    : null,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load vernacular home." });
    }
});
exports.meVernacularRouter.put("/preference", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const emp = await resolveCurrentEmployee(db, tenantId, req);
        if (!emp)
            return res.status(404).json({ error: "Employee profile not found." });
        const locale = String(req.body.preferredLocale || "en");
        if (!Object.keys(wave3_enterprise_engine_service_1.VERNACULAR_DICTIONARY).includes(locale)) {
            return res.status(400).json({ error: "Unsupported locale. Choose en, hi, ta, te, kn, or mr." });
        }
        const saved = await db.vernacularPreference.upsert({
            where: { employeeId: emp.id },
            create: {
                tenantId,
                employeeId: emp.id,
                preferredLocale: locale,
                iconFirstMode: req.body.iconFirstMode !== false,
                voicePromptsEnabled: Boolean(req.body.voicePromptsEnabled),
            },
            update: {
                preferredLocale: locale,
                iconFirstMode: req.body.iconFirstMode !== false,
                voicePromptsEnabled: Boolean(req.body.voicePromptsEnabled),
            },
        });
        return res.json(saved);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save language preference." });
    }
});
// =========================================================================
// A16: ENTERPRISE INTEGRATIONS (/api/hr/enterprise-integrations)
// =========================================================================
const DEFAULT_INTEGRATION_CATALOG = [
    { integrationKey: "saml_azure_ad", displayName: "Microsoft Entra ID (Azure AD) SAML 2.0", category: "sso" },
    { integrationKey: "okta_oidc", displayName: "Okta Workforce Identity OIDC", category: "sso" },
    { integrationKey: "bank_h2h_hdfc", displayName: "HDFC / ICICI Bank H2H Salary Batch", category: "banking" },
    { integrationKey: "tally_payroll_xml", displayName: "TallyPrime Payroll Journal XML", category: "accounting" },
    { integrationKey: "zoho_books_journal", displayName: "Zoho Books Payroll Journal CSV", category: "accounting" },
    { integrationKey: "slack_approvals_bot", displayName: "Slack Interactive Approval Bot", category: "chatops" },
    { integrationKey: "ms_teams_approvals_bot", displayName: "Microsoft Teams Adaptive Cards Bot", category: "chatops" },
];
exports.hrEnterpriseIntegrationsRouter = (0, express_1.Router)();
exports.hrEnterpriseIntegrationsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("enterprise-integrations"), requireHrOrAdmin);
exports.hrEnterpriseIntegrationsRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const [configs, jobs] = await Promise.all([
            db.enterpriseIntegrationConfig.findMany({ where: { tenantId } }),
            db.integrationExportJob.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 30 }),
        ]);
        const configMap = new Map(configs.map((c) => [c.integrationKey, c]));
        const integrations = DEFAULT_INTEGRATION_CATALOG.map((item) => ({
            ...item,
            ...(configMap.get(item.integrationKey) || { status: "sandbox", configJson: {} }),
        }));
        return res.json({ integrations, jobs });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load enterprise integrations." });
    }
});
exports.hrEnterpriseIntegrationsRouter.put("/configs/:integrationKey", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const key = req.params.integrationKey;
        const meta = DEFAULT_INTEGRATION_CATALOG.find((i) => i.integrationKey === key);
        if (!meta)
            return res.status(404).json({ error: "Unknown integration connector key." });
        const saved = await db.enterpriseIntegrationConfig.upsert({
            where: { tenantId_integrationKey: { tenantId, integrationKey: key } },
            create: {
                tenantId,
                integrationKey: key,
                displayName: meta.displayName,
                category: meta.category,
                status: req.body.status || "configured",
                configJson: req.body.configJson || {},
                lastSyncAt: new Date(),
            },
            update: {
                status: req.body.status || "configured",
                configJson: req.body.configJson || {},
                lastSyncAt: new Date(),
            },
        });
        return res.json(saved);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save integration configuration." });
    }
});
exports.hrEnterpriseIntegrationsRouter.post("/export", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actor = req.user?.email || "Admin";
        const db = (0, tenant_context_1.getTenantDb)();
        const { exportType = "bank_h2h_neft" } = req.body;
        const now = new Date();
        const periodLabel = req.body.periodLabel || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const [tenant, employees, payslips] = await Promise.all([
            (prisma_1.rawPrisma || prisma_1.prisma).tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, bankAccount: true, bankIfsc: true, salary: true },
                take: 200,
            }),
            db.payslip.findMany({
                where: { tenantId },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                take: 100,
            }),
        ]);
        // Build payroll rows from latest payslips or fallback to active employee salaries
        const payslipByEmp = new Map();
        for (const p of payslips) {
            if (!payslipByEmp.has(p.employeeId))
                payslipByEmp.set(p.employeeId, p);
        }
        const bankRows = employees.map((e) => {
            const slip = payslipByEmp.get(e.id);
            const net = Number(slip?.netSalary ?? e.salary ?? 0);
            return {
                employeeCode: e.employeeCode,
                beneficiaryName: `${e.firstName} ${e.lastName}`.trim(),
                bankAccount: e.bankAccount || "PENDING_KYC",
                bankIfsc: e.bankIfsc || "HDFC0000001",
                netSalary: net,
                periodLabel,
            };
        });
        const totalNet = bankRows.reduce((s, r) => s + r.netSalary, 0);
        const totalGross = Math.round(totalNet * 1.15 * 100) / 100;
        const totalDeductions = Math.round((totalGross - totalNet) * 100) / 100;
        const isoDate = now.toISOString().split("T")[0];
        let payloadPreview = "";
        let integrationKey = "bank_h2h_hdfc";
        if (exportType === "tally_payroll_xml") {
            integrationKey = "tally_payroll_xml";
            payloadPreview = (0, wave3_enterprise_engine_service_1.buildTallyPayrollJournalXml)({
                companyName: tenant?.name || "MasterHRMS",
                periodLabel,
                voucherDateYyyymmdd: isoDate.replace(/-/g, ""),
                totalGrossInr: totalGross,
                totalDeductionsInr: totalDeductions,
                totalNetPayableInr: totalNet,
            });
        }
        else if (exportType === "zoho_books_csv") {
            integrationKey = "zoho_books_journal";
            payloadPreview = (0, wave3_enterprise_engine_service_1.buildZohoBooksPayrollCsv)({
                periodLabel,
                journalDate: isoDate,
                totalGrossInr: totalGross,
                totalDeductionsInr: totalDeductions,
                totalNetPayableInr: totalNet,
            });
        }
        else if (exportType === "chatops_test") {
            integrationKey = "slack_approvals_bot";
            payloadPreview = JSON.stringify({
                channel: "#hr-approvals",
                text: `MasterHRMS Approval Card — ${tenant?.name || "Organization"} (${periodLabel})`,
                blocks: [
                    { type: "header", text: { type: "plain_text", text: "Leave / Requisition Approval Ready" } },
                    { type: "section", text: { type: "mrkdwn", text: `Active Staff: *${employees.length}* | Monthly Net Payroll: *INR ${totalNet.toLocaleString("en-IN")}*` } },
                ],
            }, null, 2);
        }
        else {
            integrationKey = "bank_h2h_hdfc";
            payloadPreview = (0, wave3_enterprise_engine_service_1.buildBankH2hNeftCsv)(bankRows);
        }
        const job = await db.integrationExportJob.create({
            data: {
                tenantId,
                integrationKey,
                exportType,
                periodLabel,
                recordCount: bankRows.length,
                totalAmountInr: totalNet,
                payloadPreview,
                status: "generated",
                createdBy: actor,
            },
        });
        return res.status(201).json(job);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate integration export." });
    }
});
// =========================================================================
// A17: PLANT OPERATIONS (VISITOR GATE, CANTEEN & UNIFORM/PPE) (/api/hr/plant-ops)
// =========================================================================
exports.hrPlantOpsRouter = (0, express_1.Router)();
exports.hrPlantOpsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireAddon)("plant-operations"), requireHrOrAdmin);
exports.hrPlantOpsRouter.get("/overview", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const [visitors, meals, ppeIssues, employees, branches] = await Promise.all([
            db.plantVisitorPass.findMany({
                where: { tenantId },
                include: {
                    branch: { select: { name: true } },
                    hostEmployee: { select: { id: true, firstName: true, lastName: true } },
                },
                orderBy: { checkInAt: "desc" },
                take: 60,
            }),
            db.canteenMealLog.findMany({
                where: { tenantId, billingMonth },
                include: { employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } } },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            db.ppeUniformIssue.findMany({
                where: { tenantId },
                include: { employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } } },
                orderBy: { renewalDueAt: "asc" },
                take: 100,
            }),
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                select: { id: true, employeeCode: true, firstName: true, lastName: true },
                orderBy: { firstName: "asc" },
                take: 250,
            }),
            db.branch.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
        ]);
        const canteenSummary = (0, wave3_enterprise_engine_service_1.aggregateCanteenDeductions)(meals.map((m) => ({
            employeeId: m.employeeId,
            fullPriceInr: Number(m.fullPriceInr),
            subsidyInr: Number(m.subsidyInr),
            employeeDeductionInr: Number(m.employeeDeductionInr),
        })));
        const enrichedPpe = ppeIssues.map((p) => ({
            ...p,
            renewal: (0, wave3_enterprise_engine_service_1.evaluatePpeRenewalStatus)(p.renewalDueAt, now),
        }));
        return res.json({
            billingMonth,
            stats: {
                activeVisitorsOnSite: visitors.filter((v) => v.status === "checked_in").length,
                totalMealsThisMonth: canteenSummary.totalMeals,
                canteenPayrollDeductionInr: canteenSummary.totalEmployeeDeductionInr,
                canteenEmployerSubsidyInr: canteenSummary.totalSubsidyInr,
                ppeDueForRenewal: enrichedPpe.filter((p) => p.renewal.status !== "valid").length,
            },
            visitors,
            meals,
            ppeIssues: enrichedPpe,
            employees,
            branches,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Plant Operations overview." });
    }
});
exports.hrPlantOpsRouter.post("/visitors", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { visitorName, companyName, phone, hostEmployeeId, branchId, purpose, vehicleNumber, safetyBriefingDone = true } = req.body;
        if (!visitorName?.trim() || !phone?.trim() || !purpose?.trim()) {
            return res.status(400).json({ error: "Visitor name, phone, and purpose are required." });
        }
        const created = await db.plantVisitorPass.create({
            data: {
                tenantId,
                branchId: branchId || null,
                passNumber: `VIS-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`,
                visitorName: String(visitorName).trim(),
                companyName: companyName || null,
                phone: String(phone).trim(),
                hostEmployeeId: hostEmployeeId || null,
                purpose: String(purpose).trim(),
                vehicleNumber: vehicleNumber || null,
                safetyBriefingDone: Boolean(safetyBriefingDone),
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to issue visitor gate pass." });
    }
});
exports.hrPlantOpsRouter.post("/visitors/:id/checkout", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const updated = await db.plantVisitorPass.updateMany({
            where: { id: req.params.id, tenantId },
            data: { status: "checked_out", checkOutAt: new Date() },
        });
        return res.json({ updatedCount: updated.count });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to check out visitor." });
    }
});
exports.hrPlantOpsRouter.post("/canteen", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, branchId, mealType = "lunch", fullPriceInr = 80, subsidyInr = 50 } = req.body;
        if (!employeeId)
            return res.status(400).json({ error: "Employee is required." });
        const full = Math.max(0, Number(fullPriceInr));
        const sub = Math.min(full, Math.max(0, Number(subsidyInr)));
        const now = new Date();
        const billingMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const created = await db.canteenMealLog.create({
            data: {
                tenantId,
                employeeId,
                branchId: branchId || null,
                mealType,
                fullPriceInr: full,
                subsidyInr: sub,
                employeeDeductionInr: Math.max(0, full - sub),
                billingMonth,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to log canteen meal." });
    }
});
exports.hrPlantOpsRouter.post("/ppe", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const db = (0, tenant_context_1.getTenantDb)();
        const { employeeId, itemType = "safety_shoes", sizeLabel, quantity = 1, renewalMonths = 12, remarks } = req.body;
        if (!employeeId)
            return res.status(400).json({ error: "Employee is required." });
        const renewalDueAt = new Date(Date.now() + Math.max(1, Number(renewalMonths)) * 30 * 86400000);
        const created = await db.ppeUniformIssue.create({
            data: {
                tenantId,
                employeeId,
                itemType,
                sizeLabel: sizeLabel || null,
                quantity: Math.max(1, Number(quantity)),
                renewalDueAt,
                remarks: remarks || null,
            },
        });
        return res.status(201).json(created);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to issue PPE/Uniform gear." });
    }
});
