"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.complianceRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const prisma_1 = require("../prisma");
const compliance_rules_service_1 = require("../services/compliance-rules.service");
const payroll_engine_service_1 = require("../services/payroll-engine.service");
const financial_year_1 = require("../utils/financial-year");
const pagination_1 = require("../lib/pagination");
exports.complianceRouter = (0, express_1.Router)();
exports.complianceRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
/**
 * GET /api/compliance/rules-config
 * Returns active versioned statutory rules configuration constants.
 */
exports.complianceRouter.get("/rules-config", auth_1.requireAuth, async (req, res) => {
    try {
        return res.json({
            success: true,
            config: compliance_rules_service_1.STATUTORY_RULES_CONFIG,
            version: compliance_rules_service_1.STATUTORY_RULES_CONFIG.VERSION,
        });
    }
    catch (err) {
        console.error("[GET /api/compliance/rules-config] error:", err);
        return res.status(500).json({ error: err.message || "Failed to retrieve statutory rules config." });
    }
});
/**
 * GET /api/compliance/forms/eligibility
 * Evaluates compliance and applicability rules across all or specific statutory forms for an employee/tenant.
 */
exports.complianceRouter.get("/forms/eligibility", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context is required." });
        }
        const { employeeId, formCode, financialYear: rawFinancialYear, quarter = "Q1", } = req.query;
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(rawFinancialYear);
        const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.compliance"]);
        let targetEmployeeId = employeeId ? String(employeeId) : undefined;
        if (!isHrPayroll) {
            const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
            if (!actorEmp) {
                return res.status(403).json({ error: "Forbidden: HR/Payroll role or employee profile required." });
            }
            if (targetEmployeeId && targetEmployeeId !== actorEmp.id) {
                return res.status(403).json({ error: "Forbidden: You can only check your own compliance eligibility." });
            }
            targetEmployeeId = actorEmp.id;
        }
        const results = await (0, compliance_rules_service_1.evaluateComplianceRules)({
            tenantId,
            employeeId: targetEmployeeId,
            formCode: formCode ? String(formCode) : undefined,
            financialYear,
            quarter: String(quarter),
        });
        return res.json({
            success: true,
            count: results.length,
            financialYear: String(financialYear),
            quarter: String(quarter),
            rulesVersion: compliance_rules_service_1.STATUTORY_RULES_CONFIG.VERSION,
            results,
        });
    }
    catch (err) {
        console.error("[GET /api/compliance/forms/eligibility] error:", err);
        return res.status(500).json({ error: err.message || "Failed to evaluate form compliance." });
    }
});
/**
 * GET /api/compliance/forms/:formCode/eligibility
 * Evaluates a single form's statutory eligibility.
 */
exports.complianceRouter.get("/forms/:formCode/eligibility", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context is required." });
        }
        const { formCode } = req.params;
        const { employeeId, financialYear: rawFinancialYear, quarter = "Q1", } = req.query;
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(rawFinancialYear);
        const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.compliance"]);
        let targetEmployeeId = employeeId ? String(employeeId) : undefined;
        if (!isHrPayroll) {
            const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
            if (!actorEmp) {
                return res.status(403).json({ error: "Forbidden: HR/Payroll role or employee profile required." });
            }
            if (targetEmployeeId && targetEmployeeId !== actorEmp.id) {
                return res.status(403).json({ error: "Forbidden: You can only check your own compliance eligibility." });
            }
            targetEmployeeId = actorEmp.id;
        }
        const results = await (0, compliance_rules_service_1.evaluateComplianceRules)({
            tenantId,
            employeeId: targetEmployeeId,
            formCode,
            financialYear,
            quarter: String(quarter),
        });
        if (!results.length) {
            return res.status(404).json({ error: `Compliance rule for form ${formCode} not found.` });
        }
        return res.json({
            success: true,
            evaluation: results[0],
        });
    }
    catch (err) {
        console.error(`[GET /api/compliance/forms/${req.params.formCode}/eligibility] error:`, err);
        return res.status(500).json({ error: err.message || "Failed to evaluate form compliance." });
    }
});
/**
 * GET /api/compliance/labour-codes/wage-audit
 * Wave 0: Audits active employees against India's Four Labour Codes (effective Nov 21, 2025):
 *  1. Code on Wages, 2019 s.2(y) — 50% Wage Definition Rule (Basic + DA >= 50% of Remuneration)
 *  2. Code on Social Security, 2020 — Fixed-Term Employment (1-Year Pro-Rata Gratuity)
 *  3. Mandatory Appointment Letter issuance tracking
 */
exports.complianceRouter.get("/labour-codes/wage-audit", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.compliance"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to run Labour Codes wage audits.",
}), async (req, res) => {
    try {
        const db = prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const [employees, appointmentLetters] = await Promise.all([
            db.employee.findMany({
                where: { tenantId, status: { not: "terminated" } },
                include: {
                    department: { select: { id: true, name: true } },
                    salaryAssignments: {
                        where: { isCurrent: true },
                        include: { items: { include: { component: true } } },
                        take: 1,
                    },
                },
                orderBy: { firstName: "asc" },
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            db.generatedLetter.findMany({
                where: {
                    tenantId,
                    OR: [
                        { title: { contains: "appointment", mode: "insensitive" } },
                        { title: { contains: "offer", mode: "insensitive" } },
                    ],
                },
                select: { employeeId: true, issuedAt: true },
                take: (0, pagination_1.resolveSafeTake)(req),
            }).catch(() => []),
        ]);
        const letterByEmp = new Map();
        for (const l of appointmentLetters) {
            if (l.employeeId && !letterByEmp.has(l.employeeId)) {
                letterByEmp.set(l.employeeId, l.issuedAt);
            }
        }
        let compliantCount = 0;
        let nonCompliantCount = 0;
        let totalMonthlyWageAddBack = 0;
        let totalMonthlyPfImpact = 0;
        let totalMonthlyGratuityImpact = 0;
        let fixedTermCount = 0;
        let fixedTermEligibleCount = 0;
        let missingAppointmentLettersCount = 0;
        const auditRows = employees.map((emp) => {
            const assign = emp.salaryAssignments?.[0];
            let basicMonthly = 0;
            let daMonthly = 0;
            let excludedMonthly = 0;
            let structureSource = "unconfigured";
            if (assign?.items?.length) {
                structureSource = "salary_assignment";
                for (const item of assign.items) {
                    if (item.component?.isActive === false)
                        continue;
                    if (String(item.component?.type || "").toLowerCase() === "deduction")
                        continue;
                    const code = String(item.component?.code || "").toUpperCase();
                    const name = String(item.component?.name || "").toUpperCase();
                    const amt = Number(item.monthlyAmount || 0);
                    if (code === "BASIC" || code === "BASIC_SALARY" || name.includes("BASIC")) {
                        basicMonthly += amt;
                    }
                    else if (code === "DA" || name.includes("DEARNESS")) {
                        daMonthly += amt;
                    }
                    else {
                        excludedMonthly += amt;
                    }
                }
                if (basicMonthly === 0 && Number(assign?.ctcMonthly || 0) > 0) {
                    basicMonthly = Number(assign.ctcMonthly);
                }
            }
            else {
                const monthlyCtc = Number(assign?.ctcMonthly || emp.salary || 0);
                if (monthlyCtc > 0) {
                    structureSource = "default_50_split";
                    basicMonthly = Math.round(monthlyCtc * 0.5 * 100) / 100;
                    excludedMonthly = Math.max(0, Math.round((monthlyCtc - basicMonthly) * 100) / 100);
                }
            }
            const wageEval = (0, payroll_engine_service_1.calculateCodeOnWagesBase)({
                basicSalary: basicMonthly,
                dearnessAllowance: daMonthly,
                excludedAllowances: excludedMonthly,
                employmentType: emp.employmentType,
            });
            const pfBefore = emp.pfEligible !== false ? (0, payroll_engine_service_1.calculateStatutoryEPF)(wageEval.coreWages, true).employeePf : 0;
            const pfAfter = emp.pfEligible !== false ? (0, payroll_engine_service_1.calculateStatutoryEPF)(wageEval.computedStatutoryWages, true).employeePf : 0;
            const pfMonthlyDelta = Math.max(0, pfAfter - pfBefore);
            const gratBefore = (0, payroll_engine_service_1.calculateGratuityAccrual)(wageEval.coreWages).monthlyAccrual;
            const gratAfter = (0, payroll_engine_service_1.calculateGratuityAccrual)(wageEval.computedStatutoryWages).monthlyAccrual;
            const gratuityMonthlyDelta = Math.max(0, Math.round((gratAfter - gratBefore) * 100) / 100);
            const gratuityStanding = (0, payroll_engine_service_1.calculateStatutoryGratuity)({
                lastDrawnStatutoryWages: wageEval.computedStatutoryWages,
                joinedAt: emp.joinedAt,
                employmentType: emp.employmentType,
            });
            const isFixedTerm = String(emp.employmentType || "").toLowerCase() === "fixed_term";
            if (isFixedTerm) {
                fixedTermCount += 1;
                if (gratuityStanding.isEligible)
                    fixedTermEligibleCount += 1;
            }
            if (wageEval.totalRemuneration > 0) {
                if (wageEval.isCompliant50PercentRule)
                    compliantCount += 1;
                else
                    nonCompliantCount += 1;
            }
            totalMonthlyWageAddBack += wageEval.statutoryWageAddBack;
            totalMonthlyPfImpact += pfMonthlyDelta;
            totalMonthlyGratuityImpact += gratuityMonthlyDelta;
            const appointmentLetterIssuedAt = emp.appointmentLetterIssuedAt || letterByEmp.get(emp.id) || null;
            const hasAppointmentLetter = Boolean(appointmentLetterIssuedAt);
            if (!hasAppointmentLetter)
                missingAppointmentLettersCount += 1;
            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim(),
                departmentName: emp.department?.name || "General",
                employmentType: emp.employmentType || "full_time",
                contractEndDate: emp.contractEndDate || null,
                structureSource,
                totalRemuneration: wageEval.totalRemuneration,
                coreWages: wageEval.coreWages,
                coreWageRatioPct: wageEval.coreWageRatioPct,
                statutoryWageAddBack: wageEval.statutoryWageAddBack,
                computedStatutoryWages: wageEval.computedStatutoryWages,
                isCompliant50PercentRule: wageEval.isCompliant50PercentRule,
                pfMonthlyDelta,
                gratuityMonthlyDelta,
                gratuityStanding,
                hasAppointmentLetter,
                appointmentLetterIssuedAt,
                appointmentLetterNumber: emp.appointmentLetterNumber || null,
            };
        });
        const evaluatedCount = compliantCount + nonCompliantCount;
        const complianceScorePct = evaluatedCount > 0 ? Math.round((compliantCount / evaluatedCount) * 100) : 100;
        return res.json({
            success: true,
            effectiveDate: compliance_rules_service_1.STATUTORY_RULES_CONFIG.LABOUR_CODES_EFFECTIVE_DATE,
            centralRulesDate: compliance_rules_service_1.STATUTORY_RULES_CONFIG.LABOUR_CODES_CENTRAL_RULES_DATE,
            summary: {
                totalActiveEmployees: employees.length,
                evaluatedEmployees: evaluatedCount,
                compliant50PercentCount: compliantCount,
                nonCompliant50PercentCount: nonCompliantCount,
                complianceScorePct,
                totalMonthlyWageAddBack: Math.round(totalMonthlyWageAddBack * 100) / 100,
                totalMonthlyPfImpact: Math.round(totalMonthlyPfImpact * 100) / 100,
                totalMonthlyGratuityImpact: Math.round(totalMonthlyGratuityImpact * 100) / 100,
                fixedTermCount,
                fixedTermEligibleCount,
                missingAppointmentLettersCount,
            },
            employees: auditRows,
            generatedAt: new Date().toISOString(),
        });
    }
    catch (err) {
        console.error("[GET /api/compliance/labour-codes/wage-audit] error:", err);
        return res.status(500).json({ error: err.message || "Failed to execute Labour Codes wage audit." });
    }
});
/**
 * GET /api/compliance/forms/form-130 & /api/compliance/forms/form-16
 * Live Salary TDS Certificate generator:
 *  - Tax Year 2026-27+ => Form No. 130 under Section 395(4)(b) & Section 392 (Income-tax Act, 2025)
 *  - FY 2025-26 & prior => Form No. 16 under Section 203 & Section 192 (Income-tax Act, 1961)
 * Zero hardcoded mock fallback figures.
 */
const handleSalaryTdsCertificate = async (req, res) => {
    try {
        const db = prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const { employeeId: rawEmployeeId, financialYear: rawFy } = req.query;
        const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.compliance"]);
        let employeeId = rawEmployeeId ? String(rawEmployeeId) : undefined;
        if (!isHrPayroll) {
            const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
            if (!actorEmp) {
                return res.status(403).json({
                    error: "Forbidden: HR/Payroll privileges or an active employee profile is required to view Form 16 / Form 130.",
                    code: "COMPLIANCE_ACCESS_DENIED",
                });
            }
            if (employeeId && employeeId !== actorEmp.id) {
                return res.status(403).json({
                    error: "Forbidden: You may only access your own Form 16 / Form 130 tax certificate.",
                    code: "FORBIDDEN_OTHER_EMPLOYEE_TAX_DATA",
                });
            }
            employeeId = actorEmp.id;
        }
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(rawFy) || "2026-27";
        const framework = (0, compliance_rules_service_1.resolveIncomeTaxActFramework)(financialYear);
        const fyParts = financialYear.split("-");
        const startYear = Number(fyParts[0]) || 2026;
        const endYear = startYear + 1;
        const [tenant, companyProfile, employee, payslips, taxDeclaration] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId } }),
            db.companyProfile.findUnique({ where: { tenantId } }).catch(() => null),
            employeeId
                ? db.employee.findFirst({
                    where: { id: String(employeeId), tenantId },
                    include: { department: true },
                })
                : Promise.resolve(null),
            // @bounded-exception: internal-service-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity
            db.payslip.findMany({
                where: {
                    tenantId,
                    ...(employeeId ? { employeeId: String(employeeId) } : {}),
                    OR: [
                        { periodYear: startYear, periodMonth: { gte: 4 } },
                        { periodYear: endYear, periodMonth: { lte: 3 } },
                    ],
                },
                orderBy: [{ periodYear: "asc" }, { periodMonth: "asc" }],
            }),
            employeeId
                ? db.employeeTaxDeclaration.findFirst({
                    where: { tenantId, employeeId: String(employeeId), financialYear },
                }).catch(() => null)
                : Promise.resolve(null),
        ]);
        const extractTds = (p) => {
            const bd = p?.breakdown;
            return Number(bd?.deductions?.tds ?? bd?.taxation?.monthlyTdsDeduction ?? 0);
        };
        const grossSalary = Math.round(payslips.reduce((sum, p) => sum + Number(p.grossSalary || 0), 0) * 100) / 100;
        const taxDeducted = Math.round(payslips.reduce((sum, p) => sum + extractTds(p), 0) * 100) / 100;
        const regime = String(taxDeclaration?.taxRegime || employee?.taxRegime || "new").toLowerCase();
        const standardDeduction = grossSalary > 0
            ? Math.min(grossSalary, regime === "old"
                ? compliance_rules_service_1.STATUTORY_RULES_CONFIG.STANDARD_DEDUCTION_OLD_REGIME
                : compliance_rules_service_1.STATUTORY_RULES_CONFIG.STANDARD_DEDUCTION_NEW_REGIME)
            : 0;
        const section80C = regime === "old" ? Number(taxDeclaration?.section80C || 0) : 0;
        const section80D = regime === "old" ? Number(taxDeclaration?.section80D || 0) : 0;
        const section80G = regime === "old" ? Number(taxDeclaration?.section80G || 0) : 0;
        const chapterTotal = section80C + section80D + section80G;
        const taxableIncome = Math.max(0, Math.round((grossSalary - standardDeduction - chapterTotal) * 100) / 100);
        const quarterBuckets = [
            { quarter: "Q1", months: [4, 5, 6] },
            { quarter: "Q2", months: [7, 8, 9] },
            { quarter: "Q3", months: [10, 11, 12] },
            { quarter: "Q4", months: [1, 2, 3] },
        ];
        const quarterlySummary = quarterBuckets.map((qb) => {
            const qSlips = payslips.filter((p) => qb.months.includes(Number(p.periodMonth)));
            const amt = Math.round(qSlips.reduce((s, p) => s + Number(p.grossSalary || 0), 0) * 100) / 100;
            const tds = Math.round(qSlips.reduce((s, p) => s + extractTds(p), 0) * 100) / 100;
            return {
                quarter: qb.quarter,
                payslipCount: qSlips.length,
                amountPaid: amt,
                taxDeducted: tds,
                taxDeposited: tds,
            };
        });
        const addressParts = [
            companyProfile?.registeredAddress,
            companyProfile?.registeredCity,
            companyProfile?.registeredState,
            companyProfile?.registeredPostalCode,
        ].filter(Boolean);
        const certPrefix = framework.act === "ITA_2025" ? "F130" : "F16";
        return res.json({
            success: true,
            formCode: framework.salaryCertificateCode,
            formNumber: framework.salaryCertificateNumber,
            actFramework: framework,
            financialYear,
            assessmentYear: framework.assessmentYear,
            payslipCount: payslips.length,
            partA: {
                certificateNumber: `${certPrefix}-${tenantId.substring(0, 8).toUpperCase()}-${startYear}`,
                deductor: {
                    name: companyProfile?.legalName || tenant?.name || "Organization",
                    address: addressParts.join(", ") || "Not configured in Company Profile",
                    pan: companyProfile?.pan || null,
                    tan: companyProfile?.tan || null,
                },
                deductee: {
                    name: employee ? `${employee.firstName} ${employee.lastName}`.trim() : "All Tenant Employees (Aggregate)",
                    pan: employee?.pan || null,
                    employeeCode: employee?.employeeCode || null,
                },
                assessmentYear: framework.assessmentYear,
                financialYear,
                quarterlySummary,
                totalTdsDeposited: taxDeducted,
            },
            partB: {
                taxRegime: regime,
                grossSalary,
                allowancesExemptUs10: 0,
                standardDeduction,
                incomeChargeableSalaries: Math.max(0, Math.round((grossSalary - standardDeduction) * 100) / 100),
                chapterVIA: {
                    section80C,
                    section80D,
                    section80G,
                    totalDeductions: chapterTotal,
                },
                taxableIncome,
                taxPayable: taxDeducted,
                reliefUs89: 0,
                netTaxPayable: taxDeducted,
            },
            generatedAt: new Date().toISOString(),
        });
    }
    catch (err) {
        console.error("[GET /api/compliance/forms/form-130|form-16] error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate salary TDS certificate." });
    }
};
exports.complianceRouter.get("/forms/form-130", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.compliance"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to generate Form 130.",
}), handleSalaryTdsCertificate);
exports.complianceRouter.get("/forms/form-16", auth_1.requireAuth, handleSalaryTdsCertificate);
/**
 * GET /api/compliance/forms/form-138 & /api/compliance/forms/form-24q
 * Live Quarterly Salary TDS Return generator:
 *  - Tax Year 2026-27+ => Form No. 138 under Section 392 (Income-tax Act, 2025)
 *  - FY 2025-26 & prior => Form No. 24Q under Section 192 (Income-tax Act, 1961)
 * Zero hardcoded mock fallback figures.
 */
const handleQuarterlySalaryTdsReturn = async (req, res) => {
    try {
        const db = prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const { financialYear: rawFy, quarter: rawQuarter = "Q1" } = req.query;
        const financialYear = (0, financial_year_1.normalizeFinancialYear)(rawFy) || "2026-27";
        const quarter = String(rawQuarter).toUpperCase();
        const framework = (0, compliance_rules_service_1.resolveIncomeTaxActFramework)(financialYear);
        const fyParts = financialYear.split("-");
        const startYear = Number(fyParts[0]) || 2026;
        const endYear = startYear + 1;
        const quarterMonthMap = {
            Q1: { year: startYear, months: [4, 5, 6] },
            Q2: { year: startYear, months: [7, 8, 9] },
            Q3: { year: startYear, months: [10, 11, 12] },
            Q4: { year: endYear, months: [1, 2, 3] },
        };
        const qScope = quarterMonthMap[quarter] || quarterMonthMap.Q1;
        const [tenant, companyProfile, payslips] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId } }),
            db.companyProfile.findUnique({ where: { tenantId } }).catch(() => null),
            // @bounded-exception: internal-service-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity
            db.payslip.findMany({
                where: {
                    tenantId,
                    periodYear: qScope.year,
                    periodMonth: { in: qScope.months },
                },
                include: {
                    employee: {
                        select: { id: true, employeeCode: true, firstName: true, lastName: true, pan: true },
                    },
                },
                orderBy: [{ periodYear: "asc" }, { periodMonth: "asc" }],
            }),
        ]);
        const deducteeRecords = payslips.map((p, index) => {
            const bd = p?.breakdown;
            const tdsTotal = Math.round(Number(bd?.deductions?.tds ?? bd?.taxation?.monthlyTdsDeduction ?? 0) * 100) / 100;
            const cess = Math.round((tdsTotal * 4) / 104 * 100) / 100;
            const baseTds = Math.max(0, Math.round((tdsTotal - cess) * 100) / 100);
            const payDate = new Date(p.periodYear, p.periodMonth, 0).toISOString().split("T")[0];
            return {
                recordId: `DED-${index + 1}`,
                employeeId: p.employeeId,
                employeeCode: p.employee?.employeeCode || "—",
                employeeName: p.employee ? `${p.employee.firstName || ""} ${p.employee.lastName || ""}`.trim() : "Employee",
                pan: p.employee?.pan || null,
                period: `${p.periodYear}-${String(p.periodMonth).padStart(2, "0")}`,
                amountPaid: Math.round(Number(p.grossSalary || 0) * 100) / 100,
                dateOfPayment: payDate,
                tdsAmount: baseTds,
                surcharge: 0,
                educationCess: cess,
                totalTaxDeducted: tdsTotal,
                totalTaxDeposited: tdsTotal,
                dateOfDeduction: payDate,
            };
        });
        const totalAmountPaid = Math.round(deducteeRecords.reduce((s, r) => s + r.amountPaid, 0) * 100) / 100;
        const totalTaxDeposited = Math.round(deducteeRecords.reduce((s, r) => s + r.totalTaxDeposited, 0) * 100) / 100;
        return res.json({
            success: true,
            formCode: framework.quarterlyReturnCode,
            formNumber: framework.quarterlyReturnNumber,
            actFramework: framework,
            financialYear,
            quarter,
            deductor: {
                tan: companyProfile?.tan || null,
                pan: companyProfile?.pan || null,
                name: companyProfile?.legalName || tenant?.name || "Organization",
                type: companyProfile?.businessType || "Company",
            },
            challanDetails: totalTaxDeposited > 0
                ? [
                    {
                        bsrCode: null,
                        challanDate: null,
                        challanNumber: null,
                        tdsAllocated: totalTaxDeposited,
                        surcharge: 0,
                        cess: 0,
                        interest: 0,
                        totalDeposit: totalTaxDeposited,
                        note: "Enter BSR code and CIN after depositing TDS challan via TIN-NSDL / e-Pay Tax portal.",
                    },
                ]
                : [],
            annexureI: {
                totalRecords: deducteeRecords.length,
                totalAmountPaid,
                totalTaxDeducted: totalTaxDeposited,
                records: deducteeRecords,
            },
            generatedAt: new Date().toISOString(),
        });
    }
    catch (err) {
        console.error("[GET /api/compliance/forms/form-138|form-24q] error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate quarterly TDS return." });
    }
};
exports.complianceRouter.get("/forms/form-138", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.compliance"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to generate Form 138.",
}), handleQuarterlySalaryTdsReturn);
exports.complianceRouter.get("/forms/form-24q", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["hrm.payroll", "hrm.compliance"],
    deniedMessage: "Forbidden: HR or Payroll Administrator privileges are required to generate Form 24Q.",
}), handleQuarterlySalaryTdsReturn);
/**
 * GET /api/compliance/forms/:formType
 * FN-024: EPF Form 19, 10C, 31 & ESI Form 1 statutory PDF forms.
 */
exports.complianceRouter.get("/forms/:formType", auth_1.requireAuth, async (req, res) => {
    try {
        const db = prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context required." });
        }
        const { formType } = req.params;
        const { employeeId: rawEmployeeId } = req.query;
        const isHrPayroll = (0, domain_rbac_middleware_1.isPayrollOrFinanceActor)(req, ["hrm.payroll", "hrm.compliance"]);
        let employeeId = rawEmployeeId ? String(rawEmployeeId) : undefined;
        if (!isHrPayroll) {
            const actorEmp = await (0, domain_rbac_middleware_1.resolveActorEmployee)(tenantId, req.user?.userId);
            if (!actorEmp) {
                return res.status(403).json({ error: "Forbidden: HR/Payroll role or employee profile required." });
            }
            if (employeeId && employeeId !== actorEmp.id) {
                return res.status(403).json({ error: "Forbidden: You can only generate statutory forms for your own employee record." });
            }
            employeeId = actorEmp.id;
        }
        const normalizedType = formType.trim().toLowerCase();
        const VALID_TYPES = new Set(["form-19", "form-10c", "form-31", "esi-form-1", "form_19", "form_10c", "form_31", "esi_form_1"]);
        if (!VALID_TYPES.has(normalizedType)) {
            return res.status(400).json({
                error: `Invalid formType '${formType}'. Valid forms: form-19 (EPF Settlement), form-10c (Pension), form-31 (PF Advance), esi-form-1 (ESI Declaration).`,
            });
        }
        let employee = null;
        if (employeeId) {
            employee = await db.employee.findFirst({
                where: { id: String(employeeId), tenantId },
                include: { department: true },
            });
        }
        const tenant = await db.tenant.findUnique({
            where: { id: tenantId },
        });
        const commonMetadata = {
            formType: normalizedType,
            establishmentName: tenant?.name || "Acme Enterprises Ltd",
            establishmentCode: "DLCPM0012345000",
            generatedAt: new Date().toISOString(),
            employeeDetails: {
                id: employee?.id || "EMP-PREVIEW",
                name: employee ? `${employee.firstName} ${employee.lastName}` : "Employee Name",
                uan: employee?.uan || "100987654321",
                pfAccountNumber: "DLCPM0012345000/1029",
                esiNumber: employee?.esiNumber || "31000987650001001",
                dateOfJoining: employee?.joinedAt ? employee.joinedAt.toISOString().split("T")[0] : "2022-01-15",
                dateOfExit: null,
            },
        };
        let formPayload = {};
        if (normalizedType.includes("19")) {
            formPayload = {
                title: "Employees' Provident Fund Scheme, 1952 — Form 19 (Final Settlement of PF)",
                purpose: "Final Provident Fund Withdrawal / Full Settlement",
                paymentMode: "Direct Credit (NEFT/RTGS)",
                requiresMemberSignature: true,
                requiresEmployerAttestation: true,
            };
        }
        else if (normalizedType.includes("10c")) {
            formPayload = {
                title: "Employees' Pension Scheme, 1995 — Form 10C (Scheme Certificate / Withdrawal Benefit)",
                purpose: "Pension Fund Withdrawal or Scheme Certificate Claim",
                requiresMemberSignature: true,
                requiresEmployerAttestation: true,
            };
        }
        else if (normalizedType.includes("31")) {
            formPayload = {
                title: "Employees' Provident Fund Scheme, 1952 — Form 31 (Advance from PF)",
                purpose: "Partial Non-Refundable PF Advance (Medical, Housing, Marriage, Education)",
                requiresMemberSignature: true,
            };
        }
        else if (normalizedType.includes("esi")) {
            formPayload = {
                title: "Employees' State Insurance Corporation — Form 1 (Declaration Form)",
                purpose: "Insured Person Registration & Family Particulars Declaration",
                branchOffice: "Regional Office, New Delhi",
                dispensary: "Central ESI Dispensary",
            };
        }
        return res.json({
            success: true,
            ...commonMetadata,
            formData: formPayload,
        });
    }
    catch (err) {
        console.error(`[GET /api/compliance/forms/${req.params.formType}] error:`, err);
        return res.status(500).json({ error: err.message || "Failed to generate compliance form." });
    }
});
