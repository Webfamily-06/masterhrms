import { Router, Response } from "express";
import Decimal from "decimal.js";
import PDFDocument from "pdfkit";
import { getTenantDb } from "../context/tenant-context";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import { getCurrentFinancialYear, normalizeFinancialYear } from "../utils/financial-year";
import { readEmployeePii } from "../lib/pii-encryption";
import {
  EMPLOYEE_AVATAR_SELECT,
  enrichPayslip,
  servePayslipPdf,
  servePayslipExcel,
} from "./hr-payroll.routes";
import { mePayrollPhase3Router } from "./payroll-phase3.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import {
  computeExpenseCategorySummary,
  validateIndianTaxDeclaration,
} from "../lib/ess-validation-helpers";

export const mePayrollRouter = Router();

// Apply Auth & Tenant Context
mePayrollRouter.use(requireAuth, resolveTenantContext);
mePayrollRouter.use("/phase3", mePayrollPhase3Router);

/**
 * Helper to resolve authenticated Employee record
 */
async function resolveCurrentEmployee(req: AuthRequest) {
  const tenantId = req.user?.tenantId;
  const userId = req.user?.userId;
  if (!tenantId || !userId) return null;

  const db = getTenantDb();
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

function isPrivilegedPayrollViewer(req: AuthRequest): boolean {
  const roles = (Array.isArray(req.user?.roles) ? req.user.roles : [])
    .map((r: any) => String(r || "").toUpperCase());
  const role = String((req.user as any)?.role || "").toUpperCase();
  const allRoles = role ? [...roles, role] : roles;
  return allRoles.some((r) =>
    ["ADMIN", "TENANT_ADMIN", "OWNER", "SUPER_ADMIN", "HR", "HR_ADMIN", "HR_MANAGER", "PAYROLL_ADMIN", "PAYROLL_MANAGER", "FINANCE_MANAGER", "FINANCE"].includes(r)
  );
}

// =========================================================================
// 1. EMPLOYEE PAYSLIPS (ME-PAY-01)
// =========================================================================

/**
 * GET /payslips — List published payslips for authenticated employee
 */
mePayrollRouter.get("/payslips", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const { periodMonth, month, periodYear, year, status, search } = req.query;
    const resolvedMonth = periodMonth || month;
    const resolvedYear = periodYear || year;
    const where: any = {
      tenantId,
      employeeId: employee.id,
      isPublished: true, // STRICT: only published payslips visible to employee
    };
    if (resolvedMonth) where.periodMonth = Number(resolvedMonth);
    if (resolvedYear) where.periodYear = Number(resolvedYear);

    const db = getTenantDb();
    const rawPayslips = await db.payslip.findMany({
      where,
      include: {
        employee: { select: EMPLOYEE_AVATAR_SELECT },
      },
      orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }, { createdAt: "desc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const enriched = rawPayslips.map(enrichPayslip);
    const counts = {
      all: enriched.length,
      generated: enriched.filter((p: any) => p.displayStatus === "generated").length,
      downloaded: enriched.filter((p: any) => p.displayStatus === "downloaded").length,
    };

    let filtered = enriched;
    if (status && status !== "all") {
      filtered = filtered.filter((p: any) => p.displayStatus === String(status).toLowerCase());
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      filtered = filtered.filter((p: any) => {
        const period = `${p.periodYear}-${String(p.periodMonth).padStart(2, "0")}`;
        return period.includes(q) || String(p.displayStatus || "").toLowerCase().includes(q);
      });
    }

    return res.json({ payslips: filtered, counts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /payslips/:id/download/pdf — Download own payslip PDF (or any tenant payslip for HR/Admin roles)
 */
mePayrollRouter.get("/payslips/:id/download/pdf", async (req: AuthRequest, res: Response) => {
  if (isPrivilegedPayrollViewer(req)) {
    return servePayslipPdf(req, res);
  }
  const employee = await resolveCurrentEmployee(req);
  if (!employee) return res.status(404).json({ error: "Employee profile not found" });
  return servePayslipPdf(req, res, { employeeId: employee.id, publishedOnly: true });
});

/**
 * GET /payslips/:id/download/excel — Download own payslip Excel (or any tenant payslip for HR/Admin roles)
 */
mePayrollRouter.get("/payslips/:id/download/excel", async (req: AuthRequest, res: Response) => {
  if (isPrivilegedPayrollViewer(req)) {
    return servePayslipExcel(req, res);
  }
  const employee = await resolveCurrentEmployee(req);
  if (!employee) return res.status(404).json({ error: "Employee profile not found" });
  return servePayslipExcel(req, res, { employeeId: employee.id, publishedOnly: true });
});

/**
 * GET /payslips/:id — View single payslip details
 */
mePayrollRouter.get("/payslips/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const payslipId = req.params.id;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const db = getTenantDb();
    const payslip = await db.payslip.findFirst({
      where: {
        id: payslipId,
        tenantId,
        employeeId: employee.id, // STRICT: ownership check
        isPublished: true,
      },
    });

    if (!payslip) return res.status(404).json({ error: "Payslip not found or not published" });

    return res.json({ payslip });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 2. MY SALARY BREAKDOWN (ME-PAY-02)
// =========================================================================

/**
 * GET /salary — Current structure, CTC breakdown & revision history
 */
mePayrollRouter.get("/salary", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const db = getTenantDb();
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
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({
      currentSalary: currentAssignment,
      revisionHistory,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 3. TAX & INVESTMENTS (ME-PAY-03)
// =========================================================================

/**
 * GET /tax — View investment declarations & regime status
 */
mePayrollRouter.get("/tax", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const fy = req.query.financialYear
      ? normalizeFinancialYear(req.query.financialYear as string)
      : getCurrentFinancialYear();

    const db = getTenantDb();
    const declaration = await db.employeeTaxDeclaration.findFirst({
      where: { tenantId, employeeId: employee.id, financialYear: fy },
      include: { proofs: true },
    });

    return res.json({
      financialYear: fy,
      declaration,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /tax/declare — Submit or update investment declaration
 */
mePayrollRouter.post("/tax/declare", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId || "employee";
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const {
      financialYear,
      taxRegime,
      houseRentPaid,
      landlordPan,
      landlordName,
      section80C,
      section80D,
      section80G,
      homeLoanInterest,
      otherIncome,
    } = req.body;

    const validation = validateIndianTaxDeclaration({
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

    const db = getTenantDb();
    const fy = normalizeFinancialYear(financialYear);

    const totalDeductionClaimed = new Decimal(clean.section80C)
      .plus(new Decimal(clean.section80D))
      .plus(new Decimal(clean.section80G))
      .plus(new Decimal(clean.homeLoanInterest));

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
        houseRentPaid: new Decimal(clean.houseRentPaid),
        landlordPan: clean.landlordPan,
        landlordName: clean.landlordName,
        section80C: new Decimal(clean.section80C),
        section80D: new Decimal(clean.section80D),
        section80G: new Decimal(clean.section80G),
        homeLoanInterest: new Decimal(clean.homeLoanInterest),
        otherIncome: new Decimal(clean.otherIncome),
        totalDeductionClaimed,
        status: "submitted",
      },
      create: {
        tenantId,
        employeeId: employee.id,
        financialYear: fy,
        taxRegime: clean.taxRegime,
        houseRentPaid: new Decimal(clean.houseRentPaid),
        landlordPan: clean.landlordPan,
        landlordName: clean.landlordName,
        section80C: new Decimal(clean.section80C),
        section80D: new Decimal(clean.section80D),
        section80G: new Decimal(clean.section80G),
        homeLoanInterest: new Decimal(clean.homeLoanInterest),
        otherIncome: new Decimal(clean.otherIncome),
        totalDeductionClaimed,
        status: "submitted",
      },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "TAX_DECLARATION_SUBMITTED",
      resourceType: "EmployeeTaxDeclaration",
      resourceId: declaration.id,
      details: { financialYear: fy, taxRegime: clean.taxRegime },
    });

    return res.json({ declaration, warnings: clean.warnings });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /tax-declaration/proofs — Upload / attach a Proof of Investment (POI) document
 */
mePayrollRouter.post("/tax-declaration/proofs", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId || "employee";
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const { section, fileName, fileUrl, fileType, declaredAmount, financialYear } = req.body || {};
    if (!section || !String(section).trim() || !fileName || !String(fileName).trim() || !fileUrl || !String(fileUrl).trim()) {
      return res.status(400).json({ error: "section, fileName, and fileUrl are required" });
    }

    const db = getTenantDb();
    const fy = financialYear ? normalizeFinancialYear(String(financialYear)) : getCurrentFinancialYear();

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
        declaredAmount: new Decimal(Number(declaredAmount || 0)),
        status: "pending",
      },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "TAX_PROOF_UPLOADED",
      resourceType: "TaxDeclarationProof",
      resourceId: proof.id,
      details: { financialYear: fy, section: proof.section, fileName: proof.fileName },
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      proof,
      data: proof,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to attach investment proof" });
  }
});

/**
 * DELETE /tax-declaration/proofs/:id — Remove own pending investment proof
 */
mePayrollRouter.delete("/tax-declaration/proofs/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const db = getTenantDb();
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
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete investment proof" });
  }
});

// =========================================================================
// 4. REIMBURSEMENTS & LOANS (ME-PAY-04)
// =========================================================================

/**
 * GET /reimbursements-loans — Personal expense claims and loan EMI schedules
 */
mePayrollRouter.get("/reimbursements-loans", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const db = getTenantDb();
    const claims = await db.expenseClaim.findMany({
      where: { tenantId, employeeId: employee.id },
      include: { category: true },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
    });

    const loans = await db.employeeLoan.findMany({
      where: { tenantId, employeeId: employee.id },
      include: {
        installments: { orderBy: { installmentNumber: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
    });

    const expenseSummary = computeExpenseCategorySummary(claims as any);

    return res.json({ claims, loans, expenseSummary });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /reimbursements — Employee submits a new expense reimbursement claim
 */
mePayrollRouter.post("/reimbursements", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId || "employee";
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const { title, merchant, amount, expenseDate, description, receiptUrl, categoryId, category } = req.body || {};
    const numAmount = Number(amount);
    if (!title || !String(title).trim() || !Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: "Claim title and valid positive amount are required." });
    }
    const parsedDate = expenseDate ? new Date(expenseDate) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: "Expense date must be a valid ISO date." });
    }

    const db = getTenantDb();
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

    const sanitizedReceiptUrl =
      typeof receiptUrl === "string" && receiptUrl.trim().length > 0 ? receiptUrl.trim() : null;

    const created = await db.expenseClaim.create({
      data: {
        tenantId,
        employeeId: employee.id,
        categoryId: cat.id,
        claimCode: `CLM-${Date.now().toString().slice(-6)}`,
        merchant: String(merchant || title).trim().slice(0, 120),
        title: String(title).trim().slice(0, 150),
        amount: new Decimal(numAmount),
        expenseDate: parsedDate,
        description: description ? String(description).trim() : null,
        receiptUrl: sanitizedReceiptUrl,
        status: "pending",
        reimbursementMethod: "payroll_addition",
      },
      include: { category: true },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "EXPENSE_CLAIM_SUBMITTED",
      resourceType: "ExpenseClaim",
      resourceId: created.id,
      details: { claimCode: created.claimCode, amount: numAmount },
    }).catch(() => {});

    return res.status(201).json({
      claim: {
        ...created,
        amount: Number(created.amount || 0),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to submit reimbursement claim" });
  }
});

/**
 * POST /loans/request — Employee submits a loan request
 */
mePayrollRouter.post("/loans/request", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const actorId = req.user?.userId || "employee";
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const { principal, tenureMonths, deductionStartMonth, reason, loanType } = req.body;
    if (!principal || !tenureMonths || !deductionStartMonth) {
      return res.status(400).json({ error: "principal, tenureMonths, and deductionStartMonth required" });
    }

    const db = getTenantDb();
    const principalDec = new Decimal(principal);
    const emi = principalDec.dividedBy(tenureMonths).toDecimalPlaces(2);

    const loan = await db.employeeLoan.create({
      data: {
        tenantId,
        employeeId: employee.id,
        loanType: loanType || "salary_advance",
        principal: principalDec,
        tenureMonths: Number(tenureMonths),
        monthlyEmi: emi,
        disbursedAmount: new Decimal(0),
        outstandingBalance: principalDec,
        status: "pending",
        deductionStartMonth,
        reason,
      },
    });

    await AuditService.log({
      tenantId,
      actorId,
      action: "LOAN_REQUESTED",
      resourceType: "EmployeeLoan",
      resourceId: loan.id,
      details: { principal: principal.toString(), tenureMonths },
    });

    await OutboxService.createEvent(tenantId, "loan.requested", "EmployeeLoan", loan.id, {
      employeeId: employee.id,
      principal: principal.toString(),
    });

    return res.status(201).json({ loan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 5. STATUTORY FORMS (ME-PAY-05)
// =========================================================================

/**
 * GET /statutory-forms — Prefilled statutory declarations and documents
 */
mePayrollRouter.get("/statutory-forms", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const pii = readEmployeePii(employee as any);
    const maskTail = (val?: string | null) => {
      if (!val) return "Not provided";
      const clean = String(val).trim();
      if (!clean) return "Not provided";
      return clean.length <= 4 ? `••••${clean}` : `••••${clean.slice(-4)}`;
    };
    return res.json({
      employeeInfo: {
        id: employee.id,
        code: employee.employeeCode,
        name: `${employee.firstName} ${employee.lastName}`,
        pan: maskTail(pii.pan),
        uan: maskTail(pii.uan),
      },
      availableForms: [
        { code: "FORM_16", title: "Form 16 Annual Tax Certificate", available: true, year: "2025-26" },
        { code: "FORM_12BB", title: "Form 12BB Investment Declaration Statement", available: true, year: "2026-27" },
        { code: "PF_FORM_11", title: "EPF Form 11 New Joiner Declaration", available: true },
        { code: "PF_FORM_31", title: "EPF Form 31 Advance Claim Certificate", available: true },
      ],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /statutory-forms/:code/download — Generate & stream prefilled statutory certificate PDF
 */
mePayrollRouter.get("/statutory-forms/:code/download", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required" });

    const employee = await resolveCurrentEmployee(req);
    if (!employee) return res.status(404).json({ error: "Employee profile not found" });

    const code = String(req.params.code || "FORM_16").toUpperCase();
    const db = getTenantDb();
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

    const ytdGross = payslips.reduce((sum: number, p: any) => sum + Number(p.grossSalary || 0), 0);
    const ytdDeductions = payslips.reduce((sum: number, p: any) => sum + Number(p.deductions || 0), 0);
    const ytdNet = payslips.reduce((sum: number, p: any) => sum + Number(p.netSalary || 0), 0);

    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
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
    const pdfPii = readEmployeePii(employee as any);
    const maskPdfTail = (val?: string | null) => {
      if (!val) return "Not Provided";
      const clean = String(val).trim();
      if (!clean) return "Not Provided";
      return clean.length <= 4 ? `••••${clean}` : `••••${clean.slice(-4)}`;
    };
    doc.text(`PAN: ${maskPdfTail(pdfPii.pan)}`);
    doc.text(`UAN: ${maskPdfTail(pdfPii.uan)}`);
    doc.moveDown(1);

    doc.fontSize(11).font("Helvetica-Bold").text("Payroll & Statutory Summary (Last 12 Published Payslips)");
    doc.fontSize(10).font("Helvetica");
    doc.text(`Published Payslips Included: ${payslips.length}`);
    doc.text(`Total Gross Earnings: INR ${ytdGross.toLocaleString("en-IN")}`);
    doc.text(`Total Deductions (PF/Tax/PT): INR ${ytdDeductions.toLocaleString("en-IN")}`);
    doc.text(`Total Net Disbursed: INR ${ytdNet.toLocaleString("en-IN")}`);
    if (taxDecl) {
      const declaredRegime = String(taxDecl.taxRegime || (taxDecl as any).regime || "new").toUpperCase();
      doc.moveDown(0.5);
      doc.text(`Declared Tax Regime: ${declaredRegime} (${taxDecl.financialYear || getCurrentFinancialYear()})`);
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
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate statutory form" });
  }
});
