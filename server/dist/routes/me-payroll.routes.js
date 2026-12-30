"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mePayrollRouter = void 0;
const express_1 = require("express");
const decimal_js_1 = __importDefault(require("decimal.js"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const tenant_context_1 = require("../context/tenant-context");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const audit_service_1 = require("../services/audit.service");
const outbox_service_1 = require("../services/outbox.service");
const financial_year_1 = require("../utils/financial-year");
const hr_payroll_routes_1 = require("./hr-payroll.routes");
const payroll_phase3_routes_1 = require("./payroll-phase3.routes");
const pagination_1 = require("../lib/pagination");
const ess_validation_helpers_1 = require("../lib/ess-validation-helpers");
exports.mePayrollRouter = (0, express_1.Router)();
// Apply Auth & Tenant Context
exports.mePayrollRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext);
exports.mePayrollRouter.use("/phase3", payroll_phase3_routes_1.mePayrollPhase3Router);
/**
 * Helper to resolve authenticated Employee record
 */
async function resolveCurrentEmployee(req) {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId)
        return null;
    const db = (0, tenant_context_1.getTenantDb)();
    let employee = await db.employee.findFirst({
        where: { tenantId, userId },
    });
    if (!employee) {
        employee = await db.employee.findFirst({
            where: { tenantId, id: userId },
        });
    }
    if (!employee && req.user?.email) {
        employee = await db.employee.findFirst({
            where: {
                tenantId,
                email: { equals: req.user.email, mode: "insensitive" },
            },
        });
    }
    return employee;
}
function isPrivilegedPayrollViewer(req) {
    const roles = (Array.isArray(req.user?.roles) ? req.user.roles : [])
        .map((r) => String(r || "").toUpperCase());
    const role = String(req.user?.role || "").toUpperCase();
    const allRoles = role ? [...roles, role] : roles;
    return allRoles.some((r) => ["ADMIN", "TENANT_ADMIN", "OWNER", "SUPER_ADMIN", "HR", "HR_ADMIN", "HR_MANAGER", "PAYROLL_ADMIN", "PAYROLL_MANAGER", "FINANCE_MANAGER", "FINANCE"].includes(r));
}
// =========================================================================
// 1. EMPLOYEE PAYSLIPS (ME-PAY-01)
// =========================================================================
/**
 * GET /payslips — List published payslips for authenticated employee
 */
exports.mePayrollRouter.get("/payslips", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const { periodMonth, month, periodYear, year, status, search } = req.query;
        const resolvedMonth = periodMonth || month;
        const resolvedYear = periodYear || year;
        const where = {
            tenantId,
            employeeId: employee.id,
            isPublished: true, // STRICT: only published payslips visible to employee
        };
        if (resolvedMonth)
            where.periodMonth = Number(resolvedMonth);
        if (resolvedYear)
            where.periodYear = Number(resolvedYear);
        const db = (0, tenant_context_1.getTenantDb)();
        const rawPayslips = await db.payslip.findMany({
            where,
            include: {
                employee: { select: hr_payroll_routes_1.EMPLOYEE_AVATAR_SELECT },
            },
            orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const enriched = rawPayslips.map(hr_payroll_routes_1.enrichPayslip);
        const counts = {
            all: enriched.length,
            generated: enriched.filter((p) => p.displayStatus === "generated").length,
            downloaded: enriched.filter((p) => p.displayStatus === "downloaded").length,
        };
        let filtered = enriched;
        if (status && status !== "all") {
            filtered = filtered.filter((p) => p.displayStatus === String(status).toLowerCase());
        }
        if (search && String(search).trim()) {
            const q = String(search).trim().toLowerCase();
            filtered = filtered.filter((p) => {
                const period = `${p.periodYear}-${String(p.periodMonth).padStart(2, "0")}`;
                return period.includes(q) || String(p.displayStatus || "").toLowerCase().includes(q);
            });
        }
        return res.json({ payslips: filtered, counts });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /payslips/:id/download/pdf — Download own payslip PDF (or any tenant payslip for HR/Admin roles)
 */
exports.mePayrollRouter.get("/payslips/:id/download/pdf", async (req, res) => {
    if (isPrivilegedPayrollViewer(req)) {
        return (0, hr_payroll_routes_1.servePayslipPdf)(req, res);
    }
    const employee = await resolveCurrentEmployee(req);
    if (!employee)
        return res.status(404).json({ error: "Employee profile not found" });
    return (0, hr_payroll_routes_1.servePayslipPdf)(req, res, { employeeId: employee.id, publishedOnly: true });
});
/**
 * GET /payslips/:id/download/excel — Download own payslip Excel (or any tenant payslip for HR/Admin roles)
 */
exports.mePayrollRouter.get("/payslips/:id/download/excel", async (req, res) => {
    if (isPrivilegedPayrollViewer(req)) {
        return (0, hr_payroll_routes_1.servePayslipExcel)(req, res);
    }
    const employee = await resolveCurrentEmployee(req);
    if (!employee)
        return res.status(404).json({ error: "Employee profile not found" });
    return (0, hr_payroll_routes_1.servePayslipExcel)(req, res, { employeeId: employee.id, publishedOnly: true });
});
/**
 * GET /payslips/:id — View single payslip details
 */
exports.mePayrollRouter.get("/payslips/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const payslipId = req.params.id;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const db = (0, tenant_context_1.getTenantDb)();
        const payslip = await db.payslip.findFirst({
            where: {
                id: payslipId,
                tenantId,
                employeeId: employee.id, // STRICT: ownership check
                isPublished: true,
            },
        });
        if (!payslip)
            return res.status(404).json({ error: "Payslip not found or not published" });
        return res.json({ payslip });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 2. MY SALARY BREAKDOWN (ME-PAY-02)
// =========================================================================
/**
 * GET /salary — Current structure, CTC breakdown & revision history
 */
exports.mePayrollRouter.get("/salary", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const db = (0, tenant_context_1.getTenantDb)();
        const currentAssignment = await db.employeeSalaryAssignment.findFirst({
            where: { tenantId, employeeId: employee.id, isCurrent: true },
            include: {
                structure: true,
                items: {
                    include: { component: true },
                    orderBy: { monthlyAmount: "desc" },
                },
            },
        });
        const revisionHistory = await db.employeeSalaryAssignment.findMany({
            where: { tenantId, employeeId: employee.id },
            orderBy: { effectiveFrom: "desc" },
            select: {
                id: true,
                ctcAnnual: true,
                ctcMonthly: true,
                effectiveFrom: true,
                effectiveTo: true,
                isCurrent: true,
                taxRegime: true,
                remarks: true,
            },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({
            currentSalary: currentAssignment,
            revisionHistory,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 3. TAX & INVESTMENTS (ME-PAY-03)
// =========================================================================
/**
 * GET /tax — View investment declarations & regime status
 */
exports.mePayrollRouter.get("/tax", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const fy = req.query.financialYear
            ? (0, financial_year_1.normalizeFinancialYear)(req.query.financialYear)
            : (0, financial_year_1.getCurrentFinancialYear)();
        const db = (0, tenant_context_1.getTenantDb)();
        const declaration = await db.employeeTaxDeclaration.findFirst({
            where: { tenantId, employeeId: employee.id, financialYear: fy },
            include: { proofs: true },
        });
        return res.json({
            financialYear: fy,
            declaration,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /tax/declare — Submit or update investment declaration
 */
exports.mePayrollRouter.post("/tax/declare", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "employee";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const { financialYear, taxRegime, houseRentPaid, landlordPan, landlordName, section80C, section80D, section80G, homeLoanInterest, otherIncome, } = req.body;
        const validation = (0, ess_validation_helpers_1.validateIndianTaxDeclaration)({
            taxRegime,
            houseRentPaid,
            landlordPan,
            landlordName,
            section80C,
            section80D,
            section80G,
            homeLoanInterest,
            otherIncome,
        });
        if (!validation.ok || !validation.data) {
            return res.status(400).json({ error: validation.error || "Invalid tax declaration input." });
        }
        const clean = validation.data;
        const db = (0, tenant_context_1.getTenantDb)();
        const fy = (0, financial_year_1.normalizeFinancialYear)(financialYear);
        const totalDeductionClaimed = new decimal_js_1.default(clean.section80C)
            .plus(new decimal_js_1.default(clean.section80D))
            .plus(new decimal_js_1.default(clean.section80G))
            .plus(new decimal_js_1.default(clean.homeLoanInterest));
        const declaration = await db.employeeTaxDeclaration.upsert({
            where: {
                tenantId_employeeId_financialYear: {
                    tenantId,
                    employeeId: employee.id,
                    financialYear: fy,
                },
            },
            update: {
                taxRegime: clean.taxRegime,
                houseRentPaid: new decimal_js_1.default(clean.houseRentPaid),
                landlordPan: clean.landlordPan,
                landlordName: clean.landlordName,
                section80C: new decimal_js_1.default(clean.section80C),
                section80D: new decimal_js_1.default(clean.section80D),
                section80G: new decimal_js_1.default(clean.section80G),
                homeLoanInterest: new decimal_js_1.default(clean.homeLoanInterest),
                otherIncome: new decimal_js_1.default(clean.otherIncome),
                totalDeductionClaimed,
                status: "submitted",
            },
            create: {
                tenantId,
                employeeId: employee.id,
                financialYear: fy,
                taxRegime: clean.taxRegime,
                houseRentPaid: new decimal_js_1.default(clean.houseRentPaid),
                landlordPan: clean.landlordPan,
                landlordName: clean.landlordName,
                section80C: new decimal_js_1.default(clean.section80C),
                section80D: new decimal_js_1.default(clean.section80D),
                section80G: new decimal_js_1.default(clean.section80G),
                homeLoanInterest: new decimal_js_1.default(clean.homeLoanInterest),
                otherIncome: new decimal_js_1.default(clean.otherIncome),
                totalDeductionClaimed,
                status: "submitted",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "TAX_DECLARATION_SUBMITTED",
            resourceType: "EmployeeTaxDeclaration",
            resourceId: declaration.id,
            details: { financialYear: fy, taxRegime: clean.taxRegime },
        });
        return res.json({ declaration, warnings: clean.warnings });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /tax-declaration/proofs — Upload / attach a Proof of Investment (POI) document
 */
exports.mePayrollRouter.post("/tax-declaration/proofs", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "employee";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const { section, fileName, fileUrl, fileType, declaredAmount, financialYear } = req.body || {};
        if (!section || !String(section).trim() || !fileName || !String(fileName).trim() || !fileUrl || !String(fileUrl).trim()) {
            return res.status(400).json({ error: "section, fileName, and fileUrl are required" });
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const fy = financialYear ? (0, financial_year_1.normalizeFinancialYear)(String(financialYear)) : (0, financial_year_1.getCurrentFinancialYear)();
        let declaration = await db.employeeTaxDeclaration.findFirst({
            where: { tenantId, employeeId: employee.id, financialYear: fy },
        });
        if (!declaration) {
            declaration = await db.employeeTaxDeclaration.create({
                data: {
                    tenantId,
                    employeeId: employee.id,
                    financialYear: fy,
                    taxRegime: "new",
                    status: "draft",
                },
            });
        }
        const proof = await db.taxDeclarationProof.create({
            data: {
                declarationId: declaration.id,
                section: String(section).trim(),
                fileName: String(fileName).trim(),
                fileUrl: String(fileUrl).trim(),
                fileType: fileType ? String(fileType) : "application/pdf",
                declaredAmount: new decimal_js_1.default(Number(declaredAmount || 0)),
                status: "pending",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "TAX_PROOF_UPLOADED",
            resourceType: "TaxDeclarationProof",
            resourceId: proof.id,
            details: { financialYear: fy, section: proof.section, fileName: proof.fileName },
        }).catch(() => { });
        return res.status(201).json({
            success: true,
            proof,
            data: proof,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to attach investment proof" });
    }
});
/**
 * DELETE /tax-declaration/proofs/:id — Remove own pending investment proof
 */
exports.mePayrollRouter.delete("/tax-declaration/proofs/:id", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const db = (0, tenant_context_1.getTenantDb)();
        const existing = await db.taxDeclarationProof.findFirst({
            where: { id: req.params.id },
            include: { declaration: { select: { tenantId: true, employeeId: true } } },
        });
        if (!existing || existing.declaration?.tenantId !== tenantId || existing.declaration?.employeeId !== employee.id) {
            return res.status(404).json({ error: "Tax proof not found" });
        }
        if (String(existing.status || "").toLowerCase() === "verified") {
            return res.status(400).json({ error: "Verified proof documents cannot be deleted" });
        }
        await db.taxDeclarationProof.delete({ where: { id: existing.id } });
        return res.json({ success: true, deletedId: existing.id });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete investment proof" });
    }
});
// =========================================================================
// 4. REIMBURSEMENTS & LOANS (ME-PAY-04)
// =========================================================================
/**
 * GET /reimbursements-loans — Personal expense claims and loan EMI schedules
 */
exports.mePayrollRouter.get("/reimbursements-loans", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const db = (0, tenant_context_1.getTenantDb)();
        const claims = await db.expenseClaim.findMany({
            where: { tenantId, employeeId: employee.id },
            include: { category: true },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        const loans = await db.employeeLoan.findMany({
            where: { tenantId, employeeId: employee.id },
            include: {
                installments: { orderBy: { installmentNumber: "asc" } },
            },
            orderBy: { createdAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        const expenseSummary = (0, ess_validation_helpers_1.computeExpenseCategorySummary)(claims);
        return res.json({ claims, loans, expenseSummary });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * POST /reimbursements — Employee submits a new expense reimbursement claim
 */
exports.mePayrollRouter.post("/reimbursements", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "employee";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const { title, merchant, amount, expenseDate, description, receiptUrl, categoryId, category } = req.body || {};
        const numAmount = Number(amount);
        if (!title || !String(title).trim() || !Number.isFinite(numAmount) || numAmount <= 0) {
            return res.status(400).json({ error: "Claim title and valid positive amount are required." });
        }
        const parsedDate = expenseDate ? new Date(expenseDate) : new Date();
        if (Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({ error: "Expense date must be a valid ISO date." });
        }
        const db = (0, tenant_context_1.getTenantDb)();
        let cat = categoryId
            ? await db.expenseCategory.findFirst({ where: { id: String(categoryId), tenantId } })
            : null;
        if (!cat && typeof category === "string" && category.trim()) {
            cat = await db.expenseCategory.findFirst({
                where: { tenantId, name: { equals: category.trim(), mode: "insensitive" } },
            });
        }
        if (!cat) {
            cat = await db.expenseCategory.findFirst({ where: { tenantId } });
        }
        if (!cat) {
            cat = await db.expenseCategory.create({
                data: {
                    tenantId,
                    code: "PAYROLL_REIMB",
                    name: "Payroll Reimbursement",
                },
            });
        }
        const sanitizedReceiptUrl = typeof receiptUrl === "string" && receiptUrl.trim().length > 0 ? receiptUrl.trim() : null;
        const created = await db.expenseClaim.create({
            data: {
                tenantId,
                employeeId: employee.id,
                categoryId: cat.id,
                claimCode: `CLM-${Date.now().toString().slice(-6)}`,
                merchant: String(merchant || title).trim().slice(0, 120),
                title: String(title).trim().slice(0, 150),
                amount: new decimal_js_1.default(numAmount),
                expenseDate: parsedDate,
                description: description ? String(description).trim() : null,
                receiptUrl: sanitizedReceiptUrl,
                status: "pending",
                reimbursementMethod: "payroll_addition",
            },
            include: { category: true },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "EXPENSE_CLAIM_SUBMITTED",
            resourceType: "ExpenseClaim",
            resourceId: created.id,
            details: { claimCode: created.claimCode, amount: numAmount },
        }).catch(() => { });
        return res.status(201).json({
            claim: {
                ...created,
                amount: Number(created.amount || 0),
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit reimbursement claim" });
    }
});
/**
 * POST /loans/request — Employee submits a loan request
 */
exports.mePayrollRouter.post("/loans/request", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const actorId = req.user?.userId || "employee";
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const { principal, tenureMonths, deductionStartMonth, reason, loanType } = req.body;
        if (!principal || !tenureMonths || !deductionStartMonth) {
            return res.status(400).json({ error: "principal, tenureMonths, and deductionStartMonth required" });
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const principalDec = new decimal_js_1.default(principal);
        const emi = principalDec.dividedBy(tenureMonths).toDecimalPlaces(2);
        const loan = await db.employeeLoan.create({
            data: {
                tenantId,
                employeeId: employee.id,
                loanType: loanType || "salary_advance",
                principal: principalDec,
                tenureMonths: Number(tenureMonths),
                monthlyEmi: emi,
                disbursedAmount: new decimal_js_1.default(0),
                outstandingBalance: principalDec,
                status: "pending",
                deductionStartMonth,
                reason,
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "LOAN_REQUESTED",
            resourceType: "EmployeeLoan",
            resourceId: loan.id,
            details: { principal: principal.toString(), tenureMonths },
        });
        await outbox_service_1.OutboxService.createEvent(tenantId, "loan.requested", "EmployeeLoan", loan.id, {
            employeeId: employee.id,
            principal: principal.toString(),
        });
        return res.status(201).json({ loan });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// =========================================================================
// 5. STATUTORY FORMS (ME-PAY-05)
// =========================================================================
/**
 * GET /statutory-forms — Prefilled statutory declarations and documents
 */
exports.mePayrollRouter.get("/statutory-forms", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        return res.json({
            employeeInfo: {
                id: employee.id,
                code: employee.employeeCode,
                name: `${employee.firstName} ${employee.lastName}`,
                pan: employee.pan ? `••••${employee.pan.slice(-4)}` : "Not provided",
                uan: employee.uan || "Not provided",
            },
            availableForms: [
                { code: "FORM_16", title: "Form 16 Annual Tax Certificate", available: true, year: "2025-26" },
                { code: "FORM_12BB", title: "Form 12BB Investment Declaration Statement", available: true, year: "2026-27" },
                { code: "PF_FORM_11", title: "EPF Form 11 New Joiner Declaration", available: true },
                { code: "PF_FORM_31", title: "EPF Form 31 Advance Claim Certificate", available: true },
            ],
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
/**
 * GET /statutory-forms/:code/download — Generate & stream prefilled statutory certificate PDF
 */
exports.mePayrollRouter.get("/statutory-forms/:code/download", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(403).json({ error: "Tenant context required" });
        const employee = await resolveCurrentEmployee(req);
        if (!employee)
            return res.status(404).json({ error: "Employee profile not found" });
        const code = String(req.params.code || "FORM_16").toUpperCase();
        const db = (0, tenant_context_1.getTenantDb)();
        const [tenant, payslips, taxDecl] = await Promise.all([
            db.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
            db.payslip.findMany({
                where: { tenantId, employeeId: employee.id, isPublished: true },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                take: 12,
            }),
            db.employeeTaxDeclaration.findFirst({
                where: { tenantId, employeeId: employee.id },
                orderBy: { createdAt: "desc" },
            }),
        ]);
        const ytdGross = payslips.reduce((sum, p) => sum + Number(p.grossSalary || 0), 0);
        const ytdDeductions = payslips.reduce((sum, p) => sum + Number(p.deductions || 0), 0);
        const ytdNet = payslips.reduce((sum, p) => sum + Number(p.netSalary || 0), 0);
        const doc = new pdfkit_1.default({ margin: 48, size: "A4" });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => {
            const pdfBuffer = Buffer.concat(chunks);
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader("Content-Disposition", `attachment; filename="${code}-${employee.employeeCode || employee.id}.pdf"`);
            res.send(pdfBuffer);
        });
        doc.fontSize(18).font("Helvetica-Bold").text(tenant?.name || "Master HRMS Employer", { align: "left" });
        doc.moveDown(0.3);
        doc.fontSize(13).font("Helvetica-Bold").text(`Statutory Certificate: ${code.replace(/_/g, " ")}`);
        doc.fontSize(9).font("Helvetica").fillColor("#555555").text(`Generated on ${new Date().toISOString().slice(0, 10)}`);
        doc.moveDown(1);
        doc.fillColor("#000000").fontSize(11).font("Helvetica-Bold").text("Employee Details");
        doc.fontSize(10).font("Helvetica");
        doc.text(`Name: ${employee.firstName} ${employee.lastName}`);
        doc.text(`Employee Code: ${employee.employeeCode || "N/A"}`);
        doc.text(`PAN: ${employee.pan || "Not Provided"}`);
        doc.text(`UAN: ${employee.uan || "Not Provided"}`);
        doc.moveDown(1);
        doc.fontSize(11).font("Helvetica-Bold").text("Payroll & Statutory Summary (Last 12 Published Payslips)");
        doc.fontSize(10).font("Helvetica");
        doc.text(`Published Payslips Included: ${payslips.length}`);
        doc.text(`Total Gross Earnings: INR ${ytdGross.toLocaleString("en-IN")}`);
        doc.text(`Total Deductions (PF/Tax/PT): INR ${ytdDeductions.toLocaleString("en-IN")}`);
        doc.text(`Total Net Disbursed: INR ${ytdNet.toLocaleString("en-IN")}`);
        if (taxDecl) {
            const declaredRegime = String(taxDecl.taxRegime || taxDecl.regime || "new").toUpperCase();
            doc.moveDown(0.5);
            doc.text(`Declared Tax Regime: ${declaredRegime} (${taxDecl.financialYear || (0, financial_year_1.getCurrentFinancialYear)()})`);
            doc.text(`Declared Chapter VI-A / 80C: INR ${Number(taxDecl.section80C || 0).toLocaleString("en-IN")}`);
            if (Number(taxDecl.section80D || 0) > 0) {
                doc.text(`Declared Section 80D: INR ${Number(taxDecl.section80D).toLocaleString("en-IN")}`);
            }
            if (Number(taxDecl.houseRentPaid || 0) > 0) {
                doc.text(`Declared HRA / Rent Paid: INR ${Number(taxDecl.houseRentPaid).toLocaleString("en-IN")}`);
            }
            if (Number(taxDecl.homeLoanInterest || 0) > 0) {
                doc.text(`Declared Section 24(b) Home Loan Interest: INR ${Number(taxDecl.homeLoanInterest).toLocaleString("en-IN")}`);
            }
        }
        doc.moveDown(1.5);
        doc.fontSize(8).fillColor("#666666").text("System-generated statutory summary statement from Master HRMS Employee Self-Service.");
        doc.end();
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate statutory form" });
    }
});
