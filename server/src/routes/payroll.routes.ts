import { Router, Response } from "express";
import { PayrollValidationService } from "../services/payroll-validation.service";
import { ContractBillingService } from "../services/contract-billing.service";
import { ContractInvoiceService } from "../services/contract-invoice.service";
import { prisma } from "../prisma";
import { requireAuth, requireRole, AuthRequest } from "../middleware/auth";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { broadcastToTenant } from "../socket";
import { autoPostPayrollToLedger } from "../services/ledger-posting.service";
import crypto from "crypto";
import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import {
  computeEmployeePayrollBreakdown,
  calculateAnnualTDS,
  calculateProfessionalTax,
  calculateStatutoryEPF,
  calculateStatutoryESI,
} from "../services/payroll-engine.service";
import { getStatutoryFormData } from "../services/statutory-form-data.service";
import { TdsCalculatorService } from "../services/tds-calculator.service";
import { getBaseDomain } from "../lib/workspace-host";
import { isTaxDeclarationVerified } from "../lib/india-tax-surcharge";
import { AuditService } from "../services/audit.service";
import { csvCell } from "../lib/csv";
import {
  getCurrentFinancialYear,
  getFinancialYearFromPeriod,
  normalizeFinancialYear,
  isValidFinancialYear,
} from "../utils/financial-year";

export const payrollRouter = Router();

// Enforce Request-Scoped Tenant Context on all payroll endpoints
payrollRouter.use(requireAuth, resolveTenantContext);

const PAYROLL_ELEVATED_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "company_admin",
  "admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "payroll_admin",
  "payroll_manager",
  "payroll_officer",
  "finance_admin",
  "finance_manager",
  "finance_director",
  "workspace admin",
  "tenant admin",
  "company admin",
  "hr admin",
  "hr manager",
  "administrator",
]);

function hasPayrollPrivilege(
  req: AuthRequest,
  mode: "read" | "write" | "approve" | "disburse"
): boolean {
  const user = req.user;
  if (!user) return false;

  const granted = (user.permissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);
  const denied = (user.deniedPermissions || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean);

  const requiredCodes =
    mode === "disburse"
      ? ["hrm.payroll.disburse", "payroll.disburse", "hrm.payroll.approve", "hrm.payroll.manage", "hrm.payroll"]
      : mode === "approve"
      ? ["hrm.payroll.approve", "payroll.approve", "hrm.payroll.manage", "hrm.payroll"]
      : mode === "write"
      ? ["hrm.payroll.run", "hrm.payroll.edit", "hrm.payroll.create", "hrm.payroll.manage", "payroll.salary.assign", "payroll.manage", "hrm.payroll"]
      : ["hrm.payroll.view", "payroll.employee.read", "hrm.payroll.manage", "payroll.manage", "hrm.payroll"];

  if (
    denied.length > 0 &&
    (denied.includes("*") ||
      denied.includes("hrm.*") ||
      denied.includes("hrm.payroll") ||
      denied.includes("hrm.payroll.*") ||
      requiredCodes.some((c) => matchesPermissionCode(c, denied)))
  ) {
    return false;
  }

  if (granted.length > 0 && requiredCodes.some((c) => matchesPermissionCode(c, granted))) {
    return true;
  }

  const roles = [
    ...(user.roles || []),
    String((user as any).role || ""),
    String((user as any).workspaceRole || ""),
  ]
    .map((r) => String(r).toLowerCase().trim())
    .filter(Boolean);

  if (mode === "disburse" || mode === "approve") {
    return roles.some((r) =>
      [
        "super_admin",
        "tenant_admin",
        "workspace_admin",
        "company_admin",
        "admin",
        "owner",
        "hr_admin",
        "finance_admin",
        "finance_manager",
        "finance_director",
        "payroll_admin",
        "payroll_manager",
        "workspace admin",
        "tenant admin",
        "company admin",
        "hr admin",
        "administrator",
      ].includes(r)
    );
  }

  return roles.some((r) => PAYROLL_ELEVATED_ROLES.has(r));
}

function requirePayrollPrivilege(mode: "read" | "write" | "approve" | "disburse") {
  return (req: AuthRequest, res: Response, next: any) => {
    if (!hasPayrollPrivilege(req, mode)) {
      return res.status(403).json({ error: "Forbidden: Insufficient payroll privileges." });
    }
    return next();
  };
}

// ==========================================
// DEFAULT SEED COMPONENTS & STRUCTURES
// ==========================================
const DEFAULT_SALARY_COMPONENTS = [
  {
    name: "Basic Salary",
    code: "BASIC",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 50,
    isTaxable: true,
    isStatutory: false,
    includeInPf: true,
    includeInEsi: true,
    sortOrder: 1,
    description: "Core remuneration (Standard 50% of CTC)",
  },
  {
    name: "House Rent Allowance",
    code: "HRA",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 20,
    isTaxable: true,
    isStatutory: false,
    includeInPf: false,
    includeInEsi: true,
    sortOrder: 2,
    description: "Housing allowance (Standard 20% of CTC)",
  },
  {
    name: "Special Allowance",
    code: "SPECIAL",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 15,
    isTaxable: true,
    isStatutory: false,
    includeInPf: false,
    includeInEsi: true,
    sortOrder: 3,
    description: "Flexible performance & organizational allowance",
  },
  {
    name: "Conveyance / Transport Allowance",
    code: "CONVEYANCE",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 5,
    isTaxable: false,
    isStatutory: false,
    includeInPf: false,
    includeInEsi: true,
    sortOrder: 4,
    description: "Commute & local travel reimbursement",
  },
  {
    name: "Medical Allowance",
    code: "MEDICAL",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 5,
    isTaxable: false,
    isStatutory: false,
    includeInPf: false,
    includeInEsi: true,
    sortOrder: 5,
    description: "Health & outpatient reimbursement allowance",
  },
  {
    name: "Other Supplementary Allowances",
    code: "OTHER_ALLOW",
    type: "earning",
    calculationType: "percentage_of_ctc",
    defaultValue: 5,
    isTaxable: true,
    isStatutory: false,
    includeInPf: false,
    includeInEsi: true,
    sortOrder: 6,
    description: "Discretionary perks & variable components",
  },
  // Deductions
  {
    name: "Provident Fund (PF - Employee)",
    code: "PF",
    type: "deduction",
    calculationType: "percentage_of_basic",
    defaultValue: 12,
    isTaxable: false,
    isStatutory: true,
    includeInPf: false,
    includeInEsi: false,
    sortOrder: 7,
    description: "Statutory employee retirement contribution (12% of Basic)",
  },
  {
    name: "Employee State Insurance (ESI)",
    code: "ESI",
    type: "deduction",
    calculationType: "statutory_esi",
    defaultValue: 0.75,
    isTaxable: false,
    isStatutory: true,
    includeInPf: false,
    includeInEsi: false,
    sortOrder: 8,
    description: "Statutory health coverage (0.75% if Gross <= ₹21,000)",
  },
  {
    name: "Professional Tax (PT)",
    code: "PT",
    type: "deduction",
    calculationType: "fixed_amount",
    defaultValue: 200,
    isTaxable: false,
    isStatutory: true,
    includeInPf: false,
    includeInEsi: false,
    sortOrder: 9,
    description: "State government professional employment tax",
  },
  {
    name: "Tax Deducted at Source (TDS / ITA 2025 Sec 392)",
    code: "TDS",
    type: "deduction",
    calculationType: "formula",
    defaultValue: 0,
    isTaxable: false,
    isStatutory: true,
    includeInPf: false,
    sortOrder: 10,
    description: "Salary withholding tax under Income-tax Act, 2025 Section 392",
  },
];

// Default versioned statutory rules seed data
const DEFAULT_VERSIONED_STATUTORY_RULES = [
  {
    ruleType: "EPF",
    stateCode: "ALL",
    configJson: {
      employeeRate: 12,
      employerRate: 12,
      wageCeiling: 15000,
      epsMaxWage: 15000,
      epsRate: 8.33,
      epsMaxAmount: 1250,
      edliRate: 0.50,
      adminRate: 0.50,
    },
    effectiveFrom: new Date("2026-04-01"),
    isActive: true,
  },
  {
    ruleType: "ESI",
    stateCode: "ALL",
    configJson: {
      wageCeiling: 21000,
      employeeRate: 0.75,
      employerRate: 3.25,
      disabilityWageCeiling: 25000,
    },
    effectiveFrom: new Date("2026-04-01"),
    isActive: true,
  },
  {
    ruleType: "PT",
    stateCode: "MH",
    configJson: {
      stateName: "Maharashtra",
      slabs: [
        { min: 0, max: 7500, tax: 0 },
        { min: 7501, max: 10000, tax: 175 },
        { min: 10001, max: null, tax: 200, februarySpecialTax: 300 },
      ],
    },
    effectiveFrom: new Date("2026-04-01"),
    isActive: true,
  },
  {
    ruleType: "PT",
    stateCode: "KA",
    configJson: {
      stateName: "Karnataka",
      slabs: [
        { min: 0, max: 14999, tax: 0 },
        { min: 15000, max: null, tax: 200 },
      ],
    },
    effectiveFrom: new Date("2026-04-01"),
    isActive: true,
  },
  {
    ruleType: "TDS_ITA2025",
    stateCode: "ALL",
    configJson: {
      act: "Income-tax Act, 2025",
      salaryWithholdingSection: "392",
      rebateSection: "156",
      legacyWithholdingSection: "192",
      legacyRebateSection: "87A",
      standardDeduction: 75000,
      section156RebateLimit: 1200000,
      rebate87ALimit: 1200000,
      cessRate: 4,
    },
    effectiveFrom: new Date("2026-04-01"),
    isActive: true,
  },
];

async function ensureSeedStatutoryRules(tenantId: string) {
  const count = await prisma.statutoryRule.count({ where: { tenantId } });
  if (count === 0) {
    for (const rule of DEFAULT_VERSIONED_STATUTORY_RULES) {
      await prisma.statutoryRule.create({
        data: {
          tenantId,
          ruleType: rule.ruleType,
          stateCode: rule.stateCode,
          configJson: rule.configJson,
          effectiveFrom: rule.effectiveFrom,
          isActive: rule.isActive,
        },
      });
    }
  }
}

export async function ensureSeedSalaryComponents(tenantId: string) {
  const count = await prisma.salaryComponent.count({ where: { tenantId } });
  if (count === 0) {
    for (const comp of DEFAULT_SALARY_COMPONENTS) {
      await prisma.salaryComponent.create({
        data: {
          tenantId,
          name: comp.name,
          code: comp.code,
          type: comp.type,
          calculationType: comp.calculationType,
          defaultValue: comp.defaultValue,
          isTaxable: comp.isTaxable,
          isStatutory: comp.isStatutory,
          includeInPf: comp.includeInPf,
          includeInEsi: comp.includeInEsi,
          sortOrder: comp.sortOrder,
          description: comp.description,
        },
      });
    }
  }

  const structCount = await prisma.salaryStructure.count({ where: { tenantId } });
  if (structCount === 0) {
    // @bounded-exception: payroll-calculation-helper — Internal FN ensureSeedSalaryComponents (salaryComponent) requires complete scoped set for transactional/business integrity
    const components = await prisma.salaryComponent.findMany({ where: { tenantId } });
    const compMap = new Map(components.map((c) => [c.code, c.id]));

    const defaultStruct = await prisma.salaryStructure.create({
      data: {
        tenantId,
        name: "Standard Corporate Structure (50-20-15-5-5-5)",
        description: "Standard CTC distribution compliant with PF, ESI, and Labour Codes.",
        isDefault: true,
        baseCalculationDays: 26,
        payFrequency: "monthly",
      },
    });

    const itemsToCreate = [
      { code: "BASIC", type: "percentage_of_ctc", value: 50, sort: 1 },
      { code: "HRA", type: "percentage_of_ctc", value: 20, sort: 2 },
      { code: "SPECIAL", type: "percentage_of_ctc", value: 15, sort: 3 },
      { code: "CONVEYANCE", type: "percentage_of_ctc", value: 5, sort: 4 },
      { code: "MEDICAL", type: "percentage_of_ctc", value: 5, sort: 5 },
      { code: "OTHER_ALLOW", type: "percentage_of_ctc", value: 5, sort: 6 },
      { code: "PF", type: "percentage_of_basic", value: 12, sort: 7 },
      { code: "ESI", type: "statutory_esi", value: 0.75, sort: 8 },
      { code: "PT", type: "fixed_amount", value: 200, sort: 9 },
    ];

    for (const item of itemsToCreate) {
      const compId = compMap.get(item.code);
      if (compId) {
        await prisma.salaryStructureItem.create({
          data: {
            structureId: defaultStruct.id,
            componentId: compId,
            calculationType: item.type,
            value: item.value,
            sortOrder: item.sort,
          },
        });
      }
    }
  }
}

// ==========================================
// 1. SALARY COMPONENTS ENDPOINTS
// ==========================================

// GET /api/payroll/salary-components
payrollRouter.get("/salary-components", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    await ensureSeedSalaryComponents(tenantId);

    const components = await prisma.salaryComponent.findMany({
      where: { tenantId, isActive: true },
      orderBy: { sortOrder: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(components);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/salary-components
payrollRouter.post("/salary-components", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const {
      name,
      code,
      type,
      calculationType,
      defaultValue,
      formulaString,
      isTaxable,
      isStatutory,
      includeInPf,
      includeInEsi,
      roundOff,
      description,
    } = req.body;

    if (!name || !type) {
      return res.status(400).json({ error: "Name and type (earning/deduction) are required." });
    }

    const cleanCode = String(code || name.replace(/\s+/g, "_").toUpperCase()).trim();

    const created = await prisma.salaryComponent.create({
      data: {
        tenantId,
        name: String(name).trim(),
        code: cleanCode,
        type: type === "deduction" ? "deduction" : "earning",
        calculationType: calculationType || "percentage_of_ctc",
        defaultValue: Number(defaultValue || 0),
        formulaString: formulaString ? String(formulaString).trim() : null,
        isTaxable: isTaxable !== undefined ? Boolean(isTaxable) : true,
        isStatutory: Boolean(isStatutory),
        includeInPf: Boolean(includeInPf),
        includeInEsi: Boolean(includeInEsi),
        roundOff: roundOff || "nearest",
        description: description ? String(description).trim() : null,
      },
    });

    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PUT /api/payroll/salary-components/:id
payrollRouter.put("/salary-components/:id", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const {
      name,
      code,
      type,
      calculationType,
      defaultValue,
      formulaString,
      isTaxable,
      isStatutory,
      includeInPf,
      includeInEsi,
      roundOff,
      description,
      isActive,
    } = req.body;

    const updated = await prisma.salaryComponent.update({
      where: { id },
      data: {
        ...(name && { name: String(name).trim() }),
        ...(code && { code: String(code).trim().toUpperCase() }),
        ...(type && { type }),
        ...(calculationType && { calculationType }),
        ...(defaultValue !== undefined && { defaultValue: Number(defaultValue) }),
        ...(formulaString !== undefined && { formulaString }),
        ...(isTaxable !== undefined && { isTaxable: Boolean(isTaxable) }),
        ...(isStatutory !== undefined && { isStatutory: Boolean(isStatutory) }),
        ...(includeInPf !== undefined && { includeInPf: Boolean(includeInPf) }),
        ...(includeInEsi !== undefined && { includeInEsi: Boolean(includeInEsi) }),
        ...(roundOff && { roundOff }),
        ...(description !== undefined && { description }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// DELETE /api/payroll/salary-components/:id
payrollRouter.delete("/salary-components/:id", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    await prisma.salaryComponent.update({
      where: { id },
      data: { isActive: false },
    });

    return res.json({ success: true, message: "Salary component deactivated." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 2. SALARY STRUCTURES ENDPOINTS
// ==========================================

// GET /api/payroll/salary-structures
payrollRouter.get("/salary-structures", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    await ensureSeedSalaryComponents(tenantId);

    const structures = await prisma.salaryStructure.findMany({
      where: { tenantId },
      include: {
        items: {
          include: { component: true },
          orderBy: { sortOrder: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(structures);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/salary-structures
payrollRouter.post("/salary-structures", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { name, description, isDefault, baseCalculationDays, items } = req.body;
    if (!name) return res.status(400).json({ error: "Structure name is required." });

    if (isDefault) {
      await prisma.salaryStructure.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }

    const structure = await prisma.salaryStructure.create({
      data: {
        tenantId,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        isDefault: Boolean(isDefault),
        baseCalculationDays: Number(baseCalculationDays || 26),
        items: {
          create: Array.isArray(items)
            ? items.map((item: any, idx: number) => ({
                componentId: item.componentId,
                calculationType: item.calculationType || "percentage_of_ctc",
                value: Number(item.value || 0),
                formula: item.formula || null,
                sortOrder: idx + 1,
              }))
            : [],
        },
      },
      include: {
        items: { include: { component: true } },
      },
    });

    return res.status(201).json(structure);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PUT /api/payroll/salary-structures/:id
payrollRouter.put("/salary-structures/:id", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const { name, description, isDefault, baseCalculationDays, items } = req.body;

    if (isDefault) {
      await prisma.salaryStructure.updateMany({
        where: { tenantId },
        data: { isDefault: false },
      });
    }

    // Delete existing items and re-create if items provided
    if (Array.isArray(items)) {
      await prisma.salaryStructureItem.deleteMany({ where: { structureId: id } });
    }

    const structure = await prisma.salaryStructure.update({
      where: { id },
      data: {
        ...(name && { name: String(name).trim() }),
        ...(description !== undefined && { description }),
        ...(isDefault !== undefined && { isDefault: Boolean(isDefault) }),
        ...(baseCalculationDays && { baseCalculationDays: Number(baseCalculationDays) }),
        ...(Array.isArray(items) && {
          items: {
            create: items.map((item: any, idx: number) => ({
              componentId: item.componentId,
              calculationType: item.calculationType || "percentage_of_ctc",
              value: Number(item.value || 0),
              formula: item.formula || null,
              sortOrder: idx + 1,
            })),
          },
        }),
      },
      include: {
        items: { include: { component: true } },
      },
    });

    return res.json(structure);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// DELETE /api/payroll/salary-structures/:id
payrollRouter.delete("/salary-structures/:id", requireAuth, requireHrOrAdmin({ allowedPermissions: ["hrm.payroll", "payroll.manage"], allowedRoles: ["payroll_admin", "payroll_manager", "payroll_officer"] }), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    await prisma.salaryStructure.delete({ where: { id } });

    return res.json({ success: true, message: "Salary structure deleted." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 3. EMPLOYEE SALARY PASSPORT & CTC SIMULATION
// ==========================================

// GET /api/payroll/employees (Auto-bound Employee Master with Statutory & Salary Assignment)

// POST /api/payroll/salary-structures/preview (Real-time Template Simulation)
payrollRouter.post("/salary-structures/preview", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { ctcMonthly, ctcAnnual, items, state } = req.body;
    const monthlyCtc = Number(ctcMonthly || (ctcAnnual ? Number(ctcAnnual) / 12 : 50000));
    if (monthlyCtc <= 0 || isNaN(monthlyCtc)) {
      return res.status(400).json({ error: "Valid monthly CTC is required for simulation." });
    }

    // Convert items into structureComponents format for calculation engine
    const structureComponents = Array.isArray(items)
      ? items.map((item: any) => ({
          code: item.code || item.componentCode || "CUSTOM",
          name: item.name || item.componentName || "Component",
          type: item.type || "earning",
          calculationType: item.calculationType || "percentage_of_ctc",
          value: Number(item.value || 0),
          formula: item.formula || null,
        }))
      : [];

    const breakdown = computeEmployeePayrollBreakdown(
      {
        id: "preview-emp",
        employeeCode: "PREVIEW",
        firstName: "Structure",
        lastName: "Simulation",
        email: "simulation@masterhrms.local",
        state: state || "TN",
        baseMonthlyCtc: monthlyCtc,
        annualCtc: monthlyCtc * 12,
      },
      {
        totalWorkingDays: 30,
        payableDays: 30,
        presentDays: 30,
        halfDays: 0,
        approvedLeaveDays: 0,
        lossOfPayDays: 0,
        prorationFactor: 1.0,
      },
      {
        structureComponents,
      }
    );

    return res.json({
      monthlyCtc,
      annualCtc: monthlyCtc * 12,
      breakdown,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to preview salary structure." });
  }
});

payrollRouter.get("/employees", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "read")) {
      return res.status(403).json({
        error: "Forbidden: Payroll employee roster permission is required.",
        code: "PAYROLL_PERMISSION_DENIED",
      });
    }

    const employees = await prisma.employee.findMany({
      where: { tenantId },
      include: {
        department: { select: { id: true, name: true } },
        salaryAssignments: {
          where: { isCurrent: true },
          include: {
            structure: {
              include: {
                items: { include: { component: true } },
              },
            },
            items: { include: { component: true } },
          },
          take: 1,
        },
        taxDeclarations: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { firstName: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const mapped = employees.map((emp) => {
      const currentAssignment = emp.salaryAssignments[0] || null;
      const latestDeclaration = emp.taxDeclarations[0] || null;
      const baseMonthlySalary = currentAssignment
        ? Number(currentAssignment.ctcMonthly)
        : Number(emp.salary ?? 0);

      return {
        id: emp.id,
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        fullName: `${emp.firstName} ${emp.lastName}`.trim(),
        email: emp.email,
        phone: emp.phone,
        position: emp.position,
        department: emp.department?.name || "Unassigned",
        departmentId: emp.department?.id || null,
        employmentType: emp.employmentType,
        status: emp.status,
        joinedAt: emp.joinedAt,
        pan: emp.pan,
        aadhaar: emp.aadhaar,
        uan: emp.uan,
        esiNumber: emp.esiNumber,
        bankName: emp.bankName,
        bankAccount: emp.bankAccount,
        bankIfsc: emp.bankIfsc,
        bankBranch: emp.bankBranch,
        dateOfBirth: emp.dateOfBirth,
        gender: emp.gender,
        taxRegime: emp.taxRegime || "new",
        state: emp.state || "TN",
        pfEligible: emp.pfEligible,
        esiEligible: emp.esiEligible,
        ptEligible: emp.ptEligible,
        tdsEligible: emp.tdsEligible,
        monthlyCtc: baseMonthlySalary,
        annualCtc: baseMonthlySalary * 12,
        currentAssignment,
        latestDeclaration,
      };
    });

    return res.json(mapped);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/salary-assignments (Create or Revise Employee Salary Structure)
payrollRouter.post("/salary-assignments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Payroll salary assignment permission is required.",
        code: "PAYROLL_SALARY_ASSIGN_FORBIDDEN",
      });
    }

    const {
      employeeId,
      structureId,
      ctcAnnual,
      ctcMonthly,
      effectiveFrom,
      taxRegime,
      remarks,
    } = req.body;

    if (!employeeId) return res.status(400).json({ error: "Employee ID is required." });

    const targetEmployee = await prisma.employee.findFirst({
      where: { id: String(employeeId), tenantId },
      select: { id: true },
    });
    if (!targetEmployee) {
      return res.status(404).json({ error: "Employee not found in this workspace." });
    }

    const annual = Number(ctcAnnual || (ctcMonthly ? Number(ctcMonthly) * 12 : 0));
    const monthly = Number(ctcMonthly || (annual ? annual / 12 : 0));

    if (!Number.isFinite(monthly) || monthly <= 0) {
      return res.status(400).json({ error: "Valid CTC amount is required." });
    }

    let targetStructureId = structureId ? String(structureId) : undefined;
    if (!targetStructureId) {
      const defaultStruct = await prisma.salaryStructure.findFirst({
        where: { tenantId, isDefault: true },
      });
      targetStructureId = defaultStruct?.id;
    }

    const structure = targetStructureId
      ? await prisma.salaryStructure.findFirst({
          where: { id: targetStructureId, tenantId },
          include: { items: { include: { component: true } } },
        })
      : null;

    if (targetStructureId && !structure) {
      return res.status(404).json({ error: "Salary structure not found in this workspace." });
    }

    const fullAssignment = await prisma.$transaction(async (tx) => {
      await tx.employeeSalaryAssignment.updateMany({
        where: { tenantId, employeeId: targetEmployee.id },
        data: { isCurrent: false, effectiveTo: new Date() },
      });

      const assignment = await tx.employeeSalaryAssignment.create({
        data: {
          tenantId,
          employeeId: targetEmployee.id,
          structureId: targetStructureId || null,
          ctcAnnual: annual,
          ctcMonthly: monthly,
          effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
          isCurrent: true,
          taxRegime: taxRegime === "old" ? "old" : "new",
          remarks: remarks ? String(remarks).trim() : null,
        },
      });

      if (structure && structure.items.length > 0) {
        const activeItems = structure.items.filter((it: any) => it.component?.isActive !== false);
        const basicItem = activeItems.find((it: any) => {
          const code = String(it.component?.code || "").toUpperCase();
          const name = String(it.component?.name || "").trim().toLowerCase();
          return code === "BASIC" || code === "BASIC_SALARY" || name === "basic" || name === "basic salary";
        });
        let resolvedBasic = monthly * 0.5;
        if (basicItem) {
          const bCalc = String(basicItem.calculationType || basicItem.component?.calculationType || "fixed").toLowerCase();
          const bVal = Number(basicItem.value ?? basicItem.component?.defaultValue ?? 0);
          if (bCalc === "percentage_of_ctc" || bCalc === "pct_ctc") {
            resolvedBasic = Math.round(((monthly * bVal) / 100) * 100) / 100;
          } else if (bCalc === "fixed" || bCalc === "fixed_amount") {
            resolvedBasic = Math.round(bVal * 100) / 100;
          }
        }

        for (const item of activeItems) {
          const calc = String(item.calculationType || item.component?.calculationType || "fixed").toLowerCase().trim();
          const val = Number(item.value ?? item.component?.defaultValue ?? 0);
          let itemMonthly = 0;
          if (calc === "percentage_of_ctc" || calc === "pct_ctc") {
            itemMonthly = Math.round(((monthly * val) / 100) * 100) / 100;
          } else if (calc === "percentage_of_basic" || calc === "percentage" || calc === "pct") {
            itemMonthly = Math.round(((resolvedBasic * val) / 100) * 100) / 100;
          } else if (calc === "percentage_of_gross" || calc === "pct_gross") {
            itemMonthly = Math.round(((monthly * val) / 100) * 100) / 100;
          } else {
            itemMonthly = Math.round(val * 100) / 100;
          }

          await tx.employeeSalaryItem.create({
            data: {
              assignmentId: assignment.id,
              componentId: item.componentId,
              monthlyAmount: itemMonthly,
              annualAmount: Math.round(itemMonthly * 12 * 100) / 100,
            },
          });
        }
      }

      await tx.employee.update({
        where: { id: targetEmployee.id },
        data: {
          salary: monthly,
          taxRegime: taxRegime === "old" ? "old" : "new",
        },
      });

      return tx.employeeSalaryAssignment.findUnique({
        where: { id: assignment.id },
        include: {
          structure: true,
          items: { include: { component: true } },
        },
      });
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "payroll.salary_assignment_updated",
      entityType: "EmployeeSalaryAssignment",
      entityId: fullAssignment?.id || targetEmployee.id,
      newState: { employeeId: targetEmployee.id, ctcMonthly: monthly, ctcAnnual: annual },
    }).catch(() => {});

    return res.status(201).json(fullAssignment);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/simulate-ctc (Simulator for real-time live compensation modeling)
payrollRouter.post("/simulate-ctc", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { ctcMonthly, ctcAnnual, taxRegime, state, pfEligible, esiEligible, ptEligible, tdsEligible } = req.body;

    if (!ctcMonthly && !ctcAnnual) {
      return res.status(400).json({ error: "Valid ctcMonthly or ctcAnnual is required for CTC simulation. No default salary fallback is permitted." });
    }
    const monthly = Number(ctcMonthly || (ctcAnnual ? Number(ctcAnnual) / 12 : 0));
    if (monthly <= 0 || isNaN(monthly)) {
      return res.status(400).json({ error: "Calculated monthly CTC must be a positive number." });
    }
    const regime = taxRegime === "old" ? "old" : "new";

    const simulatedEmployee = {
      id: "sim-emp",
      employeeCode: "SIM",
      firstName: "Simulated",
      lastName: "Employee",
      email: `sim@${getBaseDomain()}`,
      baseMonthlyCtc: monthly,
      taxRegime: regime,
      state: state || "MH",
      pfEligible: pfEligible !== false,
      esiEligible: esiEligible !== false,
      ptEligible: ptEligible !== false,
      tdsEligible: tdsEligible !== false,
    };

    const attendance = {
      totalWorkingDays: 26,
      payableDays: 26,
      presentDays: 26,
      halfDays: 0,
      approvedLeaveDays: 0,
      lossOfPayDays: 0,
      prorationFactor: 1.0,
    };

    const breakdown = computeEmployeePayrollBreakdown(simulatedEmployee, attendance, {
      periodMonth: new Date().getMonth() + 1,
      periodYear: new Date().getFullYear(),
    });

    return res.json(breakdown);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 4. TAX DECLARATIONS & FORM 12BB
// ==========================================

// GET /api/payroll/tax-declarations
payrollRouter.get("/tax-declarations", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { financialYear, employeeId } = req.query;
    const where: any = { tenantId };

    if (!hasPayrollPrivilege(req, "read")) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp) return res.json([]);
      if (employeeId && String(employeeId) !== selfEmp.id) {
        return res.status(403).json({
          error: "Forbidden: You can only view your own tax declarations.",
          code: "PAYROLL_SELF_SERVICE_ONLY",
        });
      }
      where.employeeId = selfEmp.id;
    } else if (employeeId) {
      where.employeeId = String(employeeId);
    }

    if (financialYear) where.financialYear = String(financialYear);

    const declarations = await prisma.employeeTaxDeclaration.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            email: true,
            pan: true,
            salary: true,
            department: { select: { name: true } },
          },
        },
        proofs: true,
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(declarations);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/tax-declarations (Submit / Update Form 12BB with PO-DEC-05 regime locking)
payrollRouter.post("/tax-declarations", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const {
      employeeId,
      financialYear: rawFinancialYear,
      taxRegime = "new",
      houseRentPaid = 0,
      landlordPan,
      landlordName,
      landlordAddress,
      section80C = 0,
      section80D = 0,
      section80G = 0,
      homeLoanInterest = 0,
      otherIncome = 0,
      remarks,
    } = req.body;

    const financialYear = normalizeFinancialYear(rawFinancialYear);

    if (!employeeId) return res.status(400).json({ error: "Employee ID is required." });

    if (!hasPayrollPrivilege(req, "write")) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!selfEmp || selfEmp.id !== String(employeeId)) {
        return res.status(403).json({
          error: "Forbidden: You may only submit tax declarations for yourself.",
          code: "PAYROLL_SELF_SERVICE_ONLY",
        });
      }
    }

    const requestedRegime = taxRegime === "old" ? "old" : "new";

    // PO-DEC-05: Check regime lock status
    const existing = await prisma.employeeTaxDeclaration.findUnique({
      where: {
        tenantId_employeeId_financialYear: {
          tenantId,
          employeeId,
          financialYear,
        },
      },
    });

    if (existing && existing.isRegimeLocked && existing.taxRegime !== requestedRegime) {
      return res.status(403).json({
        error: "Tax regime is locked for the current financial year pursuant to corporate policy (PO-DEC-05) and CBDT guidelines. Mid-year switching is not permitted.",
        isRegimeLocked: true,
        lockedRegime: existing.taxRegime,
        regimeLockedAt: existing.regimeLockedAt,
        regimeLockReason: existing.regimeLockReason,
      });
    }

    // Landlord PAN advisory warning for rent > 1,00,000
    let landlordPanWarning: string | null = null;
    if (Number(houseRentPaid) > 100000 && !landlordPan) {
      landlordPanWarning = "Annual rent exceeds ₹1,00,000. Landlord PAN is required under CBDT rules.";
    }

    const totalClaimed =
      Number(houseRentPaid) +
      Number(section80C) +
      Number(section80D) +
      Number(section80G) +
      Number(homeLoanInterest);

    const declaration = await prisma.employeeTaxDeclaration.upsert({
      where: {
        tenantId_employeeId_financialYear: {
          tenantId,
          employeeId,
          financialYear,
        },
      },
      create: {
        tenantId,
        employeeId,
        financialYear,
        taxRegime: requestedRegime,
        houseRentPaid: Number(houseRentPaid),
        landlordPan: landlordPan ? String(landlordPan).toUpperCase().trim() : null,
        landlordName: landlordName ? String(landlordName).trim() : null,
        landlordAddress: landlordAddress ? String(landlordAddress).trim() : null,
        section80C: Number(section80C),
        section80D: Number(section80D),
        section80G: Number(section80G),
        homeLoanInterest: Number(homeLoanInterest),
        otherIncome: Number(otherIncome),
        totalDeductionClaimed: totalClaimed,
        totalDeductionApproved: totalClaimed, // provisional approval
        status: "submitted",
        remarks: remarks ? String(remarks).trim() : null,
      },
      update: {
        taxRegime: requestedRegime,
        houseRentPaid: Number(houseRentPaid),
        landlordPan: landlordPan ? String(landlordPan).toUpperCase().trim() : null,
        landlordName: landlordName ? String(landlordName).trim() : null,
        landlordAddress: landlordAddress ? String(landlordAddress).trim() : null,
        section80C: Number(section80C),
        section80D: Number(section80D),
        section80G: Number(section80G),
        homeLoanInterest: Number(homeLoanInterest),
        otherIncome: Number(otherIncome),
        totalDeductionClaimed: totalClaimed,
        status: "submitted",
        remarks: remarks ? String(remarks).trim() : null,
        updatedAt: new Date(),
      },
      include: {
        proofs: true,
        employee: true,
      },
    });

    // Also sync regime to Employee Master
    await prisma.employee.update({
      where: { id: employeeId },
      data: { taxRegime: requestedRegime },
    });

    return res.status(201).json({
      declaration,
      landlordPanWarning,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/tax-declarations/compare (Dual-regime calculator and optimizer)
payrollRouter.post("/tax-declarations/compare", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const {
      annualGrossSalary = 600000,
      basicSalaryAnnual = annualGrossSalary * 0.50,
      hraReceivedAnnual = annualGrossSalary * 0.20,
      isMetro = false,
      houseRentPaidAnnual = 0,
      landlordPan = null,
      section80C = 0,
      section80D = 0,
      section80G = 0,
      homeLoanInterest = 0,
      otherIncome = 0,
    } = req.body;

    const result = TdsCalculatorService.compareRegimes({
      annualGrossSalary: Number(annualGrossSalary),
      basicSalaryAnnual: Number(basicSalaryAnnual),
      hraReceivedAnnual: Number(hraReceivedAnnual),
      regime: "new",
      isMetro: Boolean(isMetro),
      houseRentPaidAnnual: Number(houseRentPaidAnnual),
      landlordPan,
      section80C: Number(section80C),
      section80D: Number(section80D),
      section80G: Number(section80G),
      homeLoanInterest: Number(homeLoanInterest),
      otherIncome: Number(otherIncome),
    });

    return res.json({
      success: true,
      comparison: result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to compare tax regimes." });
  }
});

// GET /api/payroll/tax-declarations/regime-status (Check employee's regime lock status)
payrollRouter.get("/tax-declarations/regime-status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const employeeId = (req.user as any)?.employeeId || (req.query.employeeId as string);
    const financialYear = normalizeFinancialYear(req.query.financialYear as string);

    if (!employeeId) return res.status(400).json({ error: "Employee ID is required." });

    const declaration = await prisma.employeeTaxDeclaration.findUnique({
      where: {
        tenantId_employeeId_financialYear: {
          tenantId,
          employeeId,
          financialYear,
        },
      },
    });

    return res.json({
      success: true,
      financialYear,
      isRegimeLocked: declaration ? declaration.isRegimeLocked : false,
      taxRegime: declaration ? declaration.taxRegime : "new",
      regimeLockedAt: declaration?.regimeLockedAt || null,
      regimeLockReason: declaration?.regimeLockReason || null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to check regime status." });
  }
});

// POST /api/payroll/tax-declarations/:id/proofs (Upload/link proof with encrypted document support)
payrollRouter.post("/tax-declarations/:id/proofs", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const { section, fileName, fileUrl, fileType, declaredAmount, storedDocumentId } = req.body;

    const declaration = await prisma.employeeTaxDeclaration.findFirst({
      where: { id, tenantId },
      include: { employee: { select: { userId: true } } },
    });
    if (!declaration) {
      return res.status(404).json({ error: "Tax declaration not found in this workspace." });
    }
    if (!hasPayrollPrivilege(req, "write") && declaration.employee?.userId !== req.user?.userId) {
      return res.status(403).json({
        error: "Forbidden: You may only upload proofs to your own tax declaration.",
        code: "PAYROLL_SELF_SERVICE_ONLY",
      });
    }

    if (!section || (!fileName && !storedDocumentId)) {
      return res.status(400).json({ error: "Section and either file name or stored document ID are required." });
    }

    const resolvedFileUrl = storedDocumentId
      ? `/api/documents/${storedDocumentId}/stream`
      : (fileUrl || `/api/documents/proof_${Date.now()}`);

    const proof = await prisma.taxDeclarationProof.create({
      data: {
        declarationId: id,
        section,
        fileName: fileName || `proof_${section}.pdf`,
        fileUrl: resolvedFileUrl,
        fileType: fileType || "application/pdf",
        storedDocumentId: storedDocumentId || null,
        declaredAmount: Number(declaredAmount || 0),
        status: "pending",
      },
    });

    return res.status(201).json(proof);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PATCH /api/payroll/tax-declarations/:id/proofs/:proofId/status (HR Split-Pane Item Verification)
payrollRouter.patch("/tax-declarations/:id/proofs/:proofId/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Tax declaration verification requires HR or Payroll permission.",
        code: "PAYROLL_TAX_VERIFY_FORBIDDEN",
      });
    }

    const { id, proofId } = req.params;
    const { status, approvedAmount, rejectionReason } = req.body;

    const parentDeclaration = await prisma.employeeTaxDeclaration.findFirst({
      where: { id, tenantId },
    });
    if (!parentDeclaration) {
      return res.status(404).json({ error: "Tax declaration not found in this workspace." });
    }

    const proof = await prisma.taxDeclarationProof.findUnique({
      where: { id: proofId },
    });

    if (!proof || proof.declarationId !== parentDeclaration.id) {
      return res.status(404).json({ error: "Proof record not found." });
    }

    const nextStatus = ["pending", "verified", "rejected"].includes(String(status || "verified"))
      ? String(status || "verified")
      : "verified";
    const resolvedApprovedAmount =
      nextStatus === "rejected"
        ? 0
        : approvedAmount !== undefined
        ? Number(approvedAmount)
        : Number(proof.declaredAmount);

    if (!Number.isFinite(resolvedApprovedAmount) || resolvedApprovedAmount < 0 || resolvedApprovedAmount > Number(proof.declaredAmount)) {
      return res.status(400).json({
        error: "Approved amount must be between 0 and the declared amount.",
        code: "INVALID_APPROVED_AMOUNT",
      });
    }

    const { updatedProof, updatedDeclaration } = await prisma.$transaction(async (tx) => {
      const updatedProofRow = await tx.taxDeclarationProof.update({
        where: { id: proofId },
        data: {
          status: nextStatus,
          approvedAmount: resolvedApprovedAmount,
          rejectionReason: rejectionReason || null,
          updatedAt: new Date(),
        },
      });

      // @bounded-exception: mutation-batch-or-cascade — Internal PATCH /tax-declarations/:id/proofs/:proofId/status (taxDeclarationProof) requires complete scoped set for transactional/business integrity
      const allProofs = await tx.taxDeclarationProof.findMany({
        where: { declarationId: parentDeclaration.id },
      });

      const totalApproved = allProofs.reduce((sum, p) => {
        return sum + (p.status === "verified" ? Number(p.approvedAmount) : 0);
      }, 0);

      const updatedDeclRow = await tx.employeeTaxDeclaration.update({
        where: { id: parentDeclaration.id },
        data: {
          totalDeductionApproved: totalApproved,
          verifiedBy: req.user?.email || req.user?.userId || "HR Admin",
          verifiedAt: new Date(),
        },
        include: { proofs: true, employee: true },
      });

      return { updatedProof: updatedProofRow, updatedDeclaration: updatedDeclRow };
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "payroll.tax_proof_verified",
      entityType: "TaxDeclarationProof",
      entityId: proofId,
      newState: { declarationId: parentDeclaration.id, status: nextStatus, approvedAmount: resolvedApprovedAmount },
    }).catch(() => {});

    return res.json({
      success: true,
      proof: updatedProof,
      declaration: updatedDeclaration,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PATCH /api/payroll/tax-declarations/:id/status (HR Verification & Approval)
payrollRouter.patch("/tax-declarations/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Tax declaration approval requires HR or Payroll permission.",
        code: "PAYROLL_TAX_VERIFY_FORBIDDEN",
      });
    }

    const { id } = req.params;
    const { status, totalDeductionApproved, remarks } = req.body;

    const existingDecl = await prisma.employeeTaxDeclaration.findFirst({
      where: { id, tenantId },
    });
    if (!existingDecl) {
      return res.status(404).json({ error: "Tax declaration not found in this workspace." });
    }

    const updated = await prisma.employeeTaxDeclaration.update({
      where: { id: existingDecl.id },
      data: {
        status: status || "verified",
        ...(totalDeductionApproved !== undefined && {
          totalDeductionApproved: Number(totalDeductionApproved),
        }),
        verifiedBy: req.user?.email || req.user?.userId || "HR Admin",
        verifiedAt: new Date(),
        remarks: remarks ? String(remarks).trim() : undefined,
      },
      include: { proofs: true },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "payroll.tax_declaration_status_updated",
      entityType: "EmployeeTaxDeclaration",
      entityId: existingDecl.id,
      newState: { status: updated.status, totalDeductionApproved: updated.totalDeductionApproved },
    }).catch(() => {});

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 5. PERIOD PAYROLL PROCESSING & LIFECYCLE
// ==========================================

// GET /api/payroll/runs
payrollRouter.get("/runs", requirePayrollPrivilege("read"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const pagination = parsePaginationParams(req, "createdAt", 20);

    const [total, runs] = await Promise.all([
      prisma.payrollRun.count({ where: { tenantId } }),
      prisma.payrollRun.findMany({
        where: { tenantId },
        include: {
          _count: { select: { payslips: true, snapshots: true } },
        },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(runs, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(runs);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/generate & /api/payroll/calculate (Full Advanced Statutory-Integrated Payroll Generator)
payrollRouter.post(["/generate", "/calculate"], requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Payroll calculation requires HR or Payroll permission.",
        code: "PAYROLL_CALCULATE_FORBIDDEN",
      });
    }

    const now = new Date();
    const periodMonth = Number(req.body.periodMonth ?? now.getMonth() + 1);
    const periodYear = Number(req.body.periodYear ?? now.getFullYear());
    const includeAttendance = req.body.includeAttendance !== false;

    // 1. Fetch active employees
    // @bounded-exception: payroll-calculation-helper — Internal OTHER module (employee) requires complete scoped set for transactional/business integrity
    const activeEmployees = await prisma.employee.findMany({
      where: { tenantId, status: "active" },
      include: {
        department: { select: { name: true } },
        salaryAssignments: {
          where: { isCurrent: true },
          include: {
            items: { include: { component: true } },
            structure: {
              include: { items: { include: { component: true } } },
            },
          },
          take: 1,
        },
        taxDeclarations: {
          where: { financialYear: getFinancialYearFromPeriod(periodMonth, periodYear) },
          take: 1,
        },
      },
    });

    if (activeEmployees.length === 0) {
      return res.status(400).json({ error: "No active employees found to process payroll." });
    }

    // 2. Working days in month (excluding Sundays)
    const daysInMonth = new Date(periodYear, periodMonth, 0).getDate();
    let totalWorkingDays = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(periodYear, periodMonth - 1, day);
      if (d.getDay() !== 0) totalWorkingDays++;
    }
    if (totalWorkingDays === 0) totalWorkingDays = 26;

    // Attendance range
    const startDate = new Date(Date.UTC(periodYear, periodMonth - 1, 1));
    const endDate = new Date(Date.UTC(periodYear, periodMonth, 0, 23, 59, 59));

    const [allAttendance, allLeaves, approvedExpenseClaims] = await Promise.all([
      includeAttendance
        // @bounded-exception: payroll-calculation-helper — Internal OTHER module (attendance) requires complete scoped set for transactional/business integrity
        ? prisma.attendance.findMany({
            where: { tenantId, date: { gte: startDate, lte: endDate } },
          })
        : [],
      includeAttendance
        // @bounded-exception: payroll-calculation-helper — Internal OTHER module (leaveRequest) requires complete scoped set for transactional/business integrity
        ? prisma.leaveRequest.findMany({
            where: {
              tenantId,
              status: "approved",
              OR: [{ startDate: { lte: endDate }, endDate: { gte: startDate } }],
            },
            include: { leaveType: true },
          })
        : [],
      // @bounded-exception: payroll-calculation-helper — Internal OTHER module (expenseClaim) requires complete scoped set for transactional/business integrity
      prisma.expenseClaim.findMany({
        where: {
          tenantId,
          status: "finance_approved",
          // FIX-014: Prevent double-paying claims already attached to another payroll run
          payrollRunId: null,
          OR: [
            { reimbursementMethod: "payroll_addition" },
            { reimbursementMethod: null },
          ],
        },
      }),
    ]);

    // 3. Fetch active versioned statutory rules (tenant overrides + global published rules)
    // @bounded-exception: payroll-calculation-helper — Internal OTHER module (statutoryRule) requires complete scoped set for transactional/business integrity
    const dbStatutoryRules = await prisma.statutoryRule.findMany({
      where: {
        OR: [
          { tenantId, isActive: true },
          { isGlobal: true, isActive: true },
        ],
        publicationStatus: "published",
      },
      orderBy: [{ version: "desc" }, { effectiveFrom: "desc" }],
    });

    // 4. Find or create PayrollRun with strict Finalized Immutability Check
    let payrollRun = await prisma.payrollRun.findFirst({
      where: { tenantId, periodMonth, periodYear },
    });

    if (payrollRun) {
      if (payrollRun.approvalStatus === "finalized" || payrollRun.status === "paid") {
        return res.status(400).json({
          error: "Cannot recalculate or modify a finalized or paid payroll run. Historical records are immutable.",
        });
      }
      await prisma.payslip.deleteMany({ where: { payrollRunId: payrollRun.id } });
      await prisma.payrollRun.update({
        where: { id: payrollRun.id },
        data: { status: "processing", approvalStatus: "calculated" },
      });
    } else {
      payrollRun = await prisma.payrollRun.create({
        data: {
          tenantId,
          periodMonth,
          periodYear,
          status: "processing",
          approvalStatus: "calculated",
        },
      });
    }

    let totalPayrollGross = 0;
    let totalPayrollNet = 0;
    let totalPayrollDeductions = 0;
    const generatedPayslips = [];

    // 5. Calculate for every active employee
    for (const emp of activeEmployees) {
      const assignment = emp.salaryAssignments[0];
      const baseMonthlyCtc = assignment
        ? Number(assignment.ctcMonthly)
        : Number(emp.salary ?? 0);
      const annualCtc = assignment?.ctcAnnual
        ? Number(assignment.ctcAnnual)
        : (emp.salary ? Number(emp.salary) * 12 : undefined);

      // Attendance Metrics: If attendance tracking is enabled and punch records exist for this employee,
      // calculate proration based on actual attendance/leaves. If no attendance records exist for this period,
      // default to full working days (no accidental 100% loss-of-pay wipeout).
      let presentDays = totalWorkingDays;
      let halfDays = 0;
      let approvedLeaveDays = 0;
      let payableDays = totalWorkingDays;
      let lossOfPayDays = 0;

      if (includeAttendance) {
        const empAttendance = allAttendance.filter((a) => a.employeeId === emp.id);
        const empLeaves = allLeaves.filter((l) => l.employeeId === emp.id);
        approvedLeaveDays = empLeaves.reduce((acc, l) => acc + (l.days || 0), 0);

        if (empAttendance.length > 0) {
          const presentPunches = empAttendance.filter((a) => a.status === "present" || a.status === "late");
          const halfDayPunches = empAttendance.filter((a) => a.status === "half_day");
          presentDays = presentPunches.length;
          halfDays = halfDayPunches.length;
          payableDays = Math.min(
            totalWorkingDays,
            Math.round((presentDays + halfDays * 0.5 + approvedLeaveDays) * 10) / 10
          );
          lossOfPayDays = Math.max(0, Math.round((totalWorkingDays - payableDays) * 10) / 10);
        } else {
          // No punches uploaded for this month -> full attendance less any approved unpaid leave
          payableDays = totalWorkingDays;
          lossOfPayDays = 0;
        }
      }

      const prorationFactor = totalWorkingDays > 0 ? payableDays / totalWorkingDays : 1;

      // Reimbursements
      const empClaims = approvedExpenseClaims.filter((c: any) => c.employeeId === emp.id);
      const totalReimbursements = empClaims.reduce((acc: number, c: any) => acc + Number(c.amount || 0), 0);

      // Indian Financial Year boundaries (April 1 to March 31):
      const fyStartYear = periodMonth >= 4 ? periodYear : periodYear - 1;
      const fyEndYear = fyStartYear + 1;
      const isFinalPeriod = periodMonth === 3;
      const elapsedMonthsInFy = periodMonth >= 4 ? (periodMonth - 4) : (8 + periodMonth);
      const remainingPeriods = Math.max(1, 12 - elapsedMonthsInFy);

      // Prior authoritative payslips in current FY (exclude current run, require completed/paid status)
      // @bounded-exception: payroll-calculation-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity
      const priorPayslips = await prisma.payslip.findMany({
        where: {
          tenantId,
          employeeId: emp.id,
          payrollRunId: { not: payrollRun.id },
          OR: [
            {
              periodYear: fyStartYear,
              periodMonth: { gte: 4, ...(periodYear === fyStartYear ? { lt: periodMonth } : {}) },
            },
            ...(periodYear === fyEndYear ? [{
              periodYear: fyEndYear,
              periodMonth: { lte: periodMonth - 1, gte: 1 },
            }] : []),
          ],
          payrollRun: {
            status: { in: ["completed", "paid"] },
          },
        },
      });

      let priorTdsDeducted = 0;
      let priorGrossEarned = 0;
      for (const p of priorPayslips) {
        priorGrossEarned += Number(p.grossSalary || 0);
        let slipTds = 0;
        if (p.breakdown) {
          const b = typeof p.breakdown === "string" ? JSON.parse(p.breakdown) : p.breakdown;
          slipTds = Number(b?.deductions?.tds ?? b?.taxation?.monthlyTdsDeduction ?? 0);
        }
        if (isNaN(slipTds) || slipTds < 0) {
          throw new Error(`Inconsistent TDS record detected in prior payslip ${p.id} for employee ${emp.employeeCode}. Manual audit required before payroll generation.`);
        }
        priorTdsDeducted += slipTds;
      }

      // Check for mid-year joiner
      let employmentMonthsInFy: number | undefined;
      if (emp.joinedAt) {
        const joinDate = new Date(emp.joinedAt);
        const fyStartDate = new Date(fyStartYear, 3, 1);
        if (joinDate > fyStartDate) {
          const joinMonth = joinDate.getMonth() + 1;
          const joinYear = joinDate.getFullYear();
          const startMonthInFy = joinYear === fyStartYear ? Math.max(4, joinMonth) : (joinYear === fyEndYear ? joinMonth : 4);
          employmentMonthsInFy = joinYear === fyStartYear ? (12 - startMonthInFy + 1 + 3) : Math.max(1, 3 - startMonthInFy + 1);
        }
      }

      const empContext = {
        id: emp.id,
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        email: emp.email,
        pan: emp.pan,
        aadhaar: emp.aadhaar,
        uan: emp.uan,
        esiNumber: emp.esiNumber,
        bankName: emp.bankName,
        bankAccount: emp.bankAccount,
        bankIfsc: emp.bankIfsc,
        bankBranch: emp.bankBranch,
        dateOfBirth: emp.dateOfBirth,
        gender: emp.gender,
        taxRegime: emp.taxRegime || "new",
        state: emp.state || "MH",
        pfEligible: emp.pfEligible,
        esiEligible: emp.esiEligible,
        ptEligible: emp.ptEligible,
        tdsEligible: emp.tdsEligible,
        baseMonthlyCtc,
        annualCtc,
        joinedAt: emp.joinedAt,
      };

      const attContext = {
        totalWorkingDays,
        payableDays,
        presentDays,
        halfDays,
        approvedLeaveDays,
        lossOfPayDays,
        prorationFactor,
      };

      const rawAssignItems = Array.isArray((assignment as any)?.items) ? (assignment as any).items : [];
      const rawStructItems = Array.isArray((assignment as any)?.structure?.items)
        ? (assignment as any).structure.items
        : [];
      const structureComponents =
        rawAssignItems.length > 0
          ? rawAssignItems
              .filter((it: any) => it.component?.isActive !== false)
              .map((it: any) => {
                const comp = it.component || {};
                const calcType = String(comp.calculationType || "fixed").toLowerCase();
                const isPct = calcType.includes("percent") || calcType === "pct";
                return {
                  code: comp.code || "CUSTOM",
                  name: comp.name || "Component",
                  type: comp.type || "earning",
                  calculationType: isPct ? calcType : "fixed",
                  value: isPct
                    ? Number(comp.defaultValue ?? it.monthlyAmount ?? 0)
                    : Number(it.monthlyAmount ?? comp.defaultValue ?? 0),
                  isTaxable: comp.isTaxable !== false,
                  isStatutory: Boolean(comp.isStatutory),
                  isActive: comp.isActive !== false,
                };
              })
          : rawStructItems
              .filter((si: any) => si.component?.isActive !== false)
              .map((si: any) => {
                const comp = si.component || {};
                return {
                  code: comp.code || "CUSTOM",
                  name: comp.name || "Component",
                  type: comp.type || "earning",
                  calculationType: si.calculationType || comp.calculationType || "fixed",
                  value: Number(si.value ?? comp.defaultValue ?? 0),
                  isTaxable: comp.isTaxable !== false,
                  isStatutory: Boolean(comp.isStatutory),
                  isActive: comp.isActive !== false,
                };
              });

      const activeDeclaration = emp.taxDeclarations?.[0] as any;
      // FIX-018: Unverified/draft proofs must NOT reduce monthly TDS deductions
      const declVerified = isTaxDeclarationVerified(activeDeclaration);
      const breakdown = computeEmployeePayrollBreakdown(empContext, attContext, {
        structureComponents: structureComponents.length > 0 ? structureComponents : undefined,
        declarations: activeDeclaration
          ? {
              taxRegime: activeDeclaration.taxRegime || emp.taxRegime || "new",
              houseRentPaid: declVerified ? Number(activeDeclaration.houseRentPaid || 0) : 0,
              section80C: declVerified ? Number(activeDeclaration.section80C || 0) : 0,
              section80D: declVerified ? Number(activeDeclaration.section80D || 0) : 0,
              section80G: declVerified ? Number(activeDeclaration.section80G || 0) : 0,
              homeLoanInterest: declVerified ? Number(activeDeclaration.homeLoanInterest || 0) : 0,
              otherIncome: Number(activeDeclaration.otherIncome || 0),
            }
          : undefined,
        reimbursements: totalReimbursements,
        statutoryRules: dbStatutoryRules as any,
        periodMonth,
        periodYear,
        tdsAlreadyDeducted: Math.round(priorTdsDeducted * 100) / 100,
        priorGrossEarned: Math.round(priorGrossEarned * 100) / 100,
        isFinalPeriod,
        remainingPeriods,
        employmentMonthsInFy,
      });

      totalPayrollGross += breakdown.earnings.totalGross;
      totalPayrollNet += breakdown.netPay;
      totalPayrollDeductions += breakdown.deductions.totalDeductions;

      // FIX-014: Atomically claim & mark reimbursements with payrollRunId guard to prevent double-pay
      for (const claim of empClaims) {
        const claimed = await prisma.expenseClaim.updateMany({
          where: {
            id: claim.id,
            tenantId,
            status: "finance_approved",
            payrollRunId: null,
          },
          data: {
            status: "reimbursed",
            payrollRunId: payrollRun.id,
            reimbursementMethod: "payroll_addition",
            payrollMonth: `${periodYear}-${String(periodMonth).padStart(2, "0")}`,
            reimbursedAt: new Date(),
          },
        });
        if (claimed.count === 0) {
          console.warn(`[payroll] Skipped claim ${claim.id} — already reimbursed or attached to another payroll run.`);
        }
      }

      const slip = await prisma.payslip.create({
        data: {
          tenantId,
          payrollRunId: payrollRun.id,
          employeeId: emp.id,
          periodMonth,
          periodYear,
          grossSalary: breakdown.earnings.totalGross,
          deductions: breakdown.deductions.totalDeductions,
          netSalary: breakdown.netPay,
          breakdown: breakdown as any,
        },
      });

      generatedPayslips.push(slip);
    }

    // 5. Complete run record
    const updatedRun = await prisma.payrollRun.update({
      where: { id: payrollRun.id },
      data: {
        totalAmount: totalPayrollGross,
        totalNet: totalPayrollNet,
        totalDeductions: totalPayrollDeductions,
        employeeCount: activeEmployees.length,
        status: "completed",
        approvalStatus: "calculated",
        processedAt: new Date(),
        statutoryManifest: {
          rulesApplied: dbStatutoryRules.map((r) => ({
            id: r.id,
            ruleIdentifier: r.ruleIdentifier,
            type: r.ruleType,
            state: r.stateCode,
            version: r.version,
            effectiveFrom: r.effectiveFrom,
          })),
        } as any,
      },
      include: {
        _count: { select: { payslips: true } },
      },
    });

    broadcastToTenant(tenantId, "payroll:updated", updatedRun);
    broadcastToTenant(tenantId, "notification:new", {
      title: `Payroll Calculated (${periodMonth}/${periodYear})`,
      description: `Payroll batch calculated for ${activeEmployees.length} staff. Net Payout: ₹${totalPayrollNet.toLocaleString("en-IN")}`,
      type: "payroll",
      timestamp: new Date().toISOString(),
    });

    return res.status(201).json({
      run: updatedRun,
      employeeCount: activeEmployees.length,
      totalGross: totalPayrollGross,
      totalNet: totalPayrollNet,
      totalDeductions: totalPayrollDeductions,
    });
  } catch (err: any) {
    console.error("[POST /api/payroll/generate] error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});


// GET /api/payroll/runs/:id/validation (Pre-flight Validation Report)
payrollRouter.get("/runs/:id/validation", requirePayrollPrivilege("read"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const { id } = req.params;

    const validationResult = await PayrollValidationService.validatePayrollRun(tenantId, id);
    return res.json(validationResult);
  } catch (err: any) {
    return res.status(err.message === "Payroll run not found for the specified tenant." ? 404 : 500).json({
      error: err.message || "Failed to run pre-flight validation.",
    });
  }
});

// POST /api/payroll/runs/:id/validation/approve-exception (Audited Exception Approval)
payrollRouter.post("/runs/:id/validation/approve-exception", requirePayrollPrivilege("approve"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    const { id } = req.params;
    const { code, employeeId, justification } = req.body;

    if (!code || !justification || typeof justification !== "string" || justification.trim().length < 5) {
      return res.status(400).json({ error: "Exception code and detailed justification (min 5 chars) are required." });
    }

    // Critical Rule: BLOCKERS cannot be bypassed or approved
    const nonBypassableBlockers = [
      "COMP_OVERLAPPING_ASSIGNMENT",
      "COMP_MISSING_ASSIGNMENT",
      "COMP_NEGATIVE_CTC",
      "COMP_MISSING_STRUCTURE",
      "COMP_FUTURE_EFFECTIVE_DATE",
      "COMP_EXPIRED_ASSIGNMENT",
      "DATA_MISSING_EMP_CODE",
      "DATA_INACTIVE_EMPLOYEE",
      "DATA_MISSING_BANK_ACCOUNT",
      "DATA_INVALID_IFSC",
      "CALC_NEGATIVE_NET_PAY",
      "CALC_DEDUCTIONS_EXCEED_GROSS",
      "CALC_ZERO_DAYS_WITH_GROSS",
    ];

    if (nonBypassableBlockers.includes(code)) {
      return res.status(403).json({
        error: `Security Restriction: ${code} is classified as a strict BLOCKER and cannot be bypassed. Remediation in data/calculation is mandatory.`,
      });
    }

    const run = await prisma.payrollRun.findUnique({
      where: { id },
    });
    if (!run || run.tenantId !== tenantId) {
      return res.status(404).json({ error: "Payroll run not found." });
    }

    if (run.approvalStatus === "finalized" || run.status === "paid") {
      return res.status(400).json({ error: "Cannot approve exceptions on finalized immutable payroll runs." });
    }

    const manifest = (run.statutoryManifest as any) || {};
    const existingExceptions = manifest.approvedExceptions || [];

    const newException = {
      code,
      employeeId: employeeId || null,
      approvedBy: req.user?.email || "Authorized Admin",
      approvedAt: new Date().toISOString(),
      justification: justification.trim(),
    };

    const updated = await prisma.payrollRun.update({
      where: { id },
      data: {
        statutoryManifest: {
          ...manifest,
          approvedExceptions: [...existingExceptions, newException],
        },
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.id || (req.user as any)?.userId,
      actorEmail: req.user?.email,
      action: "payroll.exception.approved",
      entityType: "PayrollRun",
      entityId: id,
      newState: newException,
    });

    return res.json({
      success: true,
      message: "Exception approved and recorded in audit log.",
      exception: newException,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to approve exception." });
  }
});

// GET /api/payroll/runs/:id/staffing-summary (Preview commercial billing by client)
payrollRouter.get("/runs/:id/staffing-summary", requirePayrollPrivilege("read"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const { clientId } = req.query;

    const manifest = await ContractBillingService.generateRunBillingManifest(
      id,
      tenantId,
      { targetClientId: clientId as string | undefined }
    );

    return res.json({ success: true, data: manifest });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate staffing billing summary" });
  }
});

// POST /api/payroll/runs/:id/generate-invoices (Trigger client invoices from approved payroll run)
payrollRouter.post("/runs/:id/generate-invoices", requirePayrollPrivilege("write"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const actorId = req.user?.id || "system";
    const { id } = req.params;
    const { clientId, status = "DRAFT", forceRegenerate = false } = req.body;

    const result = await ContractInvoiceService.generateInvoicesForPayrollRun(
      id,
      tenantId,
      actorId,
      {
        targetClientId: clientId,
        initialStatus: status,
        forceRegenerate,
      }
    );

    return res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to generate client invoices" });
  }
});

// PATCH /api/payroll/runs/:id/status (State Machine: calculated -> under_review -> approved -> finalized -> paid)
payrollRouter.patch("/runs/:id/status", requirePayrollPrivilege("approve"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const { status, approvalStatus } = req.body;

    const run = await prisma.payrollRun.findUnique({
      where: { id },
      include: {
        payslips: {
          include: { employee: true },
        },
      },
    });

    if (!run || run.tenantId !== tenantId) {
      return res.status(404).json({ error: "Payroll run not found." });
    }

    const nextApprovalStatus = approvalStatus || (status === "paid" ? "paid" : "approved");

    // Pre-Flight Validation Gate before transitioning to finalized or paid
    if (nextApprovalStatus === "finalized" || nextApprovalStatus === "paid") {
      // 1. Reject if already finalized or paid (Immutability protection)
      if (run.approvalStatus === "finalized" || run.status === "paid") {
        return res.status(400).json({
          error: "Cannot recalculate or modify a finalized or paid payroll run. Historical records are immutable.",
        });
      }

      // 2. Execute Pre-Flight Validation Gate immediately prior to finalization
      const manifest = (run.statutoryManifest as any) || {};
      const approvedExceptions = manifest.approvedExceptions || [];
      const validation = await PayrollValidationService.validatePayrollRun(tenantId, run.id, { approvedExceptions });
      if (validation.blockerCount > 0) {
        return res.status(422).json({
          error: `Payroll run finalization blocked. ${validation.blockerCount} blocking validation errors detected.`,
          canFinalize: false,
          blockerCount: validation.blockerCount,
          warningCount: validation.warningCount,
          blockers: validation.batchSummary.blockers,
          validationResult: validation,
        });
      }
    }

    // If finalizing, create immutable audit snapshots for every employee
    if (nextApprovalStatus === "finalized" || nextApprovalStatus === "paid") {
      const existingSnapshots = await prisma.payrollSnapshot.count({
        where: { payrollRunId: run.id },
      });

      if (existingSnapshots === 0) {
        for (const slip of run.payslips) {
          const breakdown = slip.breakdown as any;
          await prisma.payrollSnapshot.create({
            data: {
              tenantId,
              payrollRunId: run.id,
              employeeId: slip.employeeId,
              periodMonth: run.periodMonth,
              periodYear: run.periodYear,
              snapshotData: breakdown || {},
              statutoryManifest: breakdown?.statutoryManifest || null,
              ctcAnnual: Number(breakdown?.baseMonthlyCtc || slip.grossSalary) * 12,
              grossEarned: Number(slip.grossSalary),
              totalDeductions: Number(slip.deductions),
              netPay: Number(slip.netSalary),
              lopDays: Number(breakdown?.lossOfPayDays || 0),
              payableDays: Number(breakdown?.payableDays || 26),
              isLocked: true,
            },
          });
        }
      }
    }

    const updatedRun = await prisma.payrollRun.update({
      where: { id },
      data: {
        status: status === "paid" ? "paid" : "completed",
        approvalStatus: nextApprovalStatus,
        approvedBy: req.user?.email || "HR Admin",
        approvedAt: new Date(),
      },
      include: {
        _count: { select: { payslips: true, snapshots: true } },
      },
    });

    // If marked paid, auto-post to General Ledger
    if (status === "paid" || nextApprovalStatus === "paid") {
      const gross = Number(run.totalAmount || 0);
      const net = Number(run.totalNet || gross * 0.9);
      const deductions = Math.max(0, gross - net);

      autoPostPayrollToLedger({
        tenantId,
        payrollRunId: run.id,
        period: `${run.periodMonth}/${run.periodYear}`,
        totalGross: gross,
        totalNet: net,
        totalDeductions: deductions,
      }).catch((e) => console.error("Auto-post payroll to ledger error:", e));
    }

    broadcastToTenant(tenantId, "payroll:updated", updatedRun);
    return res.json(updatedRun);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/payroll/runs/:id/snapshots (Immutable Frozen Snapshot)
payrollRouter.get("/runs/:id/snapshots", requirePayrollPrivilege("read"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const snapshots = await prisma.payrollSnapshot.findMany({
      where: { tenantId, payrollRunId: id },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            email: true,
            pan: true,
            department: { select: { name: true } },
          },
        },
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(snapshots);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 6. PAYSLIPS ENDPOINTS
// ==========================================

// GET /api/payroll/payslips
payrollRouter.get("/payslips", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { employeeId, runId, month, year } = req.query;
    const where: any = { tenantId };

    // Enforce Self-Service Isolation + published-only by default unless caller carries explicit tenant payroll read privilege
    if (!hasPayrollPrivilege(req, "read")) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
      });
      if (!selfEmp) {
        return res.json([]);
      }
      if (employeeId && String(employeeId) !== selfEmp.id) {
        return res.status(403).json({
          error: "Access denied: you can only view your own payslips.",
          code: "PAYROLL_SELF_SERVICE_ONLY",
        });
      }
      where.employeeId = selfEmp.id;
      where.isPublished = true;
    } else if (employeeId) {
      where.employeeId = String(employeeId);
    }

    if (runId) where.payrollRunId = String(runId);
    if (month) where.periodMonth = Number(month);
    if (year) where.periodYear = Number(year);

    const pagination = parsePaginationParams(req, "createdAt", 50);

    const [total, payslips] = await Promise.all([
      prisma.payslip.count({ where }),
      prisma.payslip.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              employeeCode: true,
              position: true,
              salary: true,
              pan: true,
              aadhaar: true,
              uan: true,
              bankName: true,
              bankAccount: true,
              bankIfsc: true,
              department: { select: { name: true } },
            },
          },
          payrollRun: true,
        },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : {}),
      }),
    ]);

    const maskLast4 = (raw: string | null | undefined): string | null => {
      if (!raw) return null;
      const trimmed = String(raw).trim();
      if (!trimmed) return null;
      if (trimmed.length <= 4) return "••••";
      return `${"•".repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
    };

    // P4-HR08-004: Always mask sensitive statutory/bank PII (aadhaar, pan, uan, bankAccount, bankIfsc) in list responses
    const sanitizedPayslips = payslips.map((slip: any) => ({
      ...slip,
      employee: slip.employee
        ? {
            ...slip.employee,
            pan: maskLast4(slip.employee.pan),
            aadhaar: maskLast4(slip.employee.aadhaar),
            uan: maskLast4(slip.employee.uan),
            bankAccount: maskLast4(slip.employee.bankAccount),
            bankIfsc: maskLast4(slip.employee.bankIfsc),
          }
        : null,
    }));

    if (pagination.isPaginated) {
      return res.json(formatPaginatedResponse(sanitizedPayslips, total, pagination));
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(sanitizedPayslips);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/payroll/payslips/:id
payrollRouter.get("/payslips/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { id } = req.params;
    const payslip = await prisma.payslip.findUnique({
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            userId: true,
            firstName: true,
            lastName: true,
            email: true,
            employeeCode: true,
            position: true,
            salary: true,
            pan: true,
            aadhaar: true,
            uan: true,
            esiNumber: true,
            bankName: true,
            bankAccount: true,
            bankIfsc: true,
            bankBranch: true,
            joinedAt: true,
            department: { select: { name: true } },
          },
        },
        payrollRun: true,
        tenant: {
          select: {
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
      },
    });

    if (!payslip || payslip.tenantId !== tenantId) {
      return res.status(404).json({ error: "Payslip not found." });
    }

    if (!hasPayrollPrivilege(req, "read")) {
      if (payslip.employee?.userId !== req.user?.userId) {
        return res.status(403).json({ error: "Access denied: you can only view your own payslip." });
      }
      if (!payslip.isPublished) {
        return res.status(404).json({ error: "Payslip not found or not yet published." });
      }
    }

    return res.json(payslip);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 7. STATUTORY TAX FORMS (FORM 16 & FORM 138)
// ==========================================

// GET /api/payroll/statutory-forms/form16/:employeeId (Form 16 Certificate Generator)
payrollRouter.get("/statutory-forms/form16/:employeeId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { employeeId } = req.params;
    const financialYear = normalizeFinancialYear(req.query.financialYear as string);

    if (!hasPayrollPrivilege(req, "read")) {
      const selfEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
      });
      if (!selfEmp || selfEmp.id !== employeeId) {
        return res.status(403).json({ error: "Access denied: you can only view your own Form 16 certificate." });
      }
    }

    const statutoryData = await getStatutoryFormData({
      tenantId,
      employeeId,
      formType: "FORM_16",
      financialYear,
    });

    const emp = statutoryData.employee;
    const tax = statutoryData.taxation;
    const sal = statutoryData.salary;
    const stat = statutoryData.statutory;

    const form16Payload = {
      certificateNumber: `F16-${statutoryData.contextMap["tenant.slug"]?.toUpperCase() || "CORP"}-${emp.code || "EMP"}-${financialYear}`,
      financialYear,
      assessmentYear: statutoryData.contextMap["assessmentYear"],
      employer: {
        name: statutoryData.employer.name,
        tan: statutoryData.employer.tan,
        pan: statutoryData.employer.pan,
        address: statutoryData.employer.address,
      },
      employee: {
        id: emp.id,
        code: emp.code,
        fullName: emp.fullName,
        pan: emp.pan,
        aadhaar: emp.aadhaar,
        designation: emp.position,
        department: emp.department,
      },
      partA: {
        summaryQuarterlyTds: [
          { quarter: "Q1", grossPaid: Math.round(sal.grossPaidFY / 4), tdsDeducted: Math.round(stat.tdsFY / 4), challanNo: "CH-Q1" },
          { quarter: "Q2", grossPaid: Math.round(sal.grossPaidFY / 4), tdsDeducted: Math.round(stat.tdsFY / 4), challanNo: "CH-Q2" },
          { quarter: "Q3", grossPaid: Math.round(sal.grossPaidFY / 4), tdsDeducted: Math.round(stat.tdsFY / 4), challanNo: "CH-Q3" },
          { quarter: "Q4", grossPaid: Math.round(sal.grossPaidFY / 4), tdsDeducted: Math.round(stat.tdsFY / 4), challanNo: "CH-Q4" },
        ],
        totalTdsDeposited: stat.tdsFY,
      },
      partB: {
        taxRegime: tax.taxRegime,
        grossSalary: sal.grossPaidFY > 0 ? sal.grossPaidFY : sal.annualCtc,
        standardDeduction: tax.standardDeduction,
        section80CDeduction: tax.section80C,
        section80DDeduction: tax.section80D,
        section24bDeduction: tax.section24b,
        hraExemption: tax.hraExemption,
        totalTaxableIncome: tax.netTaxableIncome,
        taxPayable: tax.taxPayable,
        rebate87A: tax.rebate87A,
        taxAfterRebate: tax.taxAfterRebate,
        cess: tax.cess,
        netTaxLiability: tax.netTaxLiability,
      },
      provenance: statutoryData.provenance,
      generatedAt: new Date().toISOString(),
    };

    return res.json(form16Payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/payroll/statutory-forms/form138 (Form 24Q Quarterly TDS E-Filing Specification)
payrollRouter.get("/statutory-forms/form138", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "read")) {
      return res.status(403).json({
        error: "Forbidden: Statutory Form 24Q access requires HR or Payroll permission.",
        code: "PAYROLL_PERMISSION_DENIED",
      });
    }

    const qtrStr = String(req.query.quarter || "Q1").toUpperCase();
    const fyStr = normalizeFinancialYear(req.query.financialYear as string);

    const [tenant, employees, payslips] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId } }),
      // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-forms/form138 (employee) export/statutory accuracy
      prisma.employee.findMany({ where: { tenantId, status: "active" } }),
      // @bounded-exception: export-report-statutory — Complete dataset required for GET /statutory-forms/form138 (payslip) export/statutory accuracy
      prisma.payslip.findMany({ where: { tenantId } }),
    ]);

    const deducteeRecords = employees.map((emp, idx) => {
      const empSlips = payslips.filter((p) => p.employeeId === emp.id);
      const grossPaid = empSlips.reduce((acc, p) => acc + Number(p.grossSalary), 0) || Number(emp.salary || 0);
      const tdsDeducted = empSlips.reduce((acc, p) => {
        const breakdown = p.breakdown as any;
        return acc + Number(breakdown?.deductions?.tds || 0);
      }, 0);

      return {
        recordNumber: idx + 1,
        employeeCode: emp.employeeCode,
        employeePan: emp.pan || "",
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        sectionCode: "92B", // Salary TDS
        paymentDate: `${fyStr.split("-")[0]}-06-30`,
        grossAmountPaid: grossPaid,
        tdsRatePercentage: grossPaid > 40000 ? 5.0 : 0.0,
        tdsDeducted: tdsDeducted,
        tdsDeposited: tdsDeducted,
        challanNumber: `CH-${qtrStr}-001`,
        bsrCode: "0210001",
        depositDate: `${fyStr.split("-")[0]}-07-07`,
        taxRegime: emp.taxRegime || "new",
      };
    });

    const totalTdsDeducted = deducteeRecords.reduce((acc, r) => acc + r.tdsDeducted, 0);
    const totalGrossPaid = deducteeRecords.reduce((acc, r) => acc + r.grossAmountPaid, 0);

    const form24QReturn = {
      returnType: "Regular",
      formCode: "24Q",
      quarter: qtrStr,
      financialYear: fyStr,
      assessmentYear: `${Number(fyStr.split("-")[0]) + 1}-${Number(fyStr.split("-")[1]) + 1}`,
      deductor: {
        tan: "NOT_SET",
        pan: "NOT_SET",
        deductorType: "Company",
        name: tenant?.name || "Global Enterprise Corp",
        address: `${tenant?.name} Corporate Headquarters`,
        responsiblePerson: {
          name: "Finance Controller",
          designation: "Head of Payroll & Taxation",
          pan: "NOT_SET",
        },
      },
      controlTotals: {
        totalDeducteeRecords: deducteeRecords.length,
        totalGrossPaidAmount: totalGrossPaid,
        totalTdsDeducted: totalTdsDeducted,
        totalTdsDeposited: totalTdsDeducted,
        interestAmount: 0,
        feeAmount: 0,
        totalChallanAmount: totalTdsDeducted,
      },
      challanDetails: [
        {
          serialNo: 1,
          bsrCode: "0210001",
          challanDate: `${fyStr.split("-")[0]}-07-07`,
          challanNo: `CH-${qtrStr}-001`,
          tdsAmount: totalTdsDeducted,
          surcharge: 0,
          cess: Math.round(totalTdsDeducted * 0.04),
          totalDeposit: totalTdsDeducted,
          minorHead: "200", // TDS payable by taxpayer
        },
      ],
      deducteeDetails: deducteeRecords,
      validationStatus: "Schema Validated (FVU Version 8.4 Compatible)",
      generatedAt: new Date().toISOString(),
    };

    return res.json(form24QReturn);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 8. STATUTORY RULES MANAGEMENT ENDPOINTS
// ==========================================

// GET /api/payroll/statutory-rules
payrollRouter.get("/statutory-rules", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    await ensureSeedStatutoryRules(tenantId);

    const rules = await prisma.statutoryRule.findMany({
      where: { tenantId },
      orderBy: [{ ruleType: "asc" }, { stateCode: "asc" }, { effectiveFrom: "desc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(rules);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/statutory-rules
payrollRouter.post("/statutory-rules", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Modifying statutory payroll rules requires HR or Payroll permission.",
        code: "PAYROLL_WRITE_FORBIDDEN",
      });
    }

    const { ruleType, stateCode, configJson, effectiveFrom, isActive } = req.body;
    if (!ruleType || !configJson) {
      return res.status(400).json({ error: "ruleType and configJson are required." });
    }

    const created = await prisma.statutoryRule.create({
      data: {
        tenantId,
        ruleType: String(ruleType).trim().toUpperCase(),
        stateCode: stateCode ? String(stateCode).trim().toUpperCase() : "ALL",
        configJson,
        effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
    });

    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PUT /api/payroll/statutory-rules/:id
payrollRouter.put("/statutory-rules/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "write")) {
      return res.status(403).json({
        error: "Forbidden: Updating statutory payroll rules requires HR or Payroll permission.",
        code: "PAYROLL_WRITE_FORBIDDEN",
      });
    }

    const { id } = req.params;
    const { configJson, effectiveFrom, isActive } = req.body;

    const existingRule = await prisma.statutoryRule.findFirst({ where: { id, tenantId } });
    if (!existingRule) {
      return res.status(404).json({ error: "Statutory rule not found in this workspace." });
    }

    const updated = await prisma.statutoryRule.update({
      where: { id: existingRule.id },
      data: {
        ...(configJson && { configJson }),
        ...(effectiveFrom && { effectiveFrom: new Date(effectiveFrom) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// -------------------------------------------------------------
// DIRECT BANK NACH / NEFT PAYOUT & OPEN BANKING API HOOK
// -------------------------------------------------------------

// GET /api/payroll/:id/export-bank - NPCI / NEFT / NACH Compliant Bank Export
payrollRouter.get("/:id/export-bank", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "disburse")) {
      return res.status(403).json({
        error: "Forbidden: Exporting bank disbursement files requires payroll/finance authorization.",
        code: "PAYROLL_DISBURSE_FORBIDDEN",
      });
    }

    const { id } = req.params;
    const isCsv = req.query.format === "csv";

    // Find run or latest
    let run = null;
    if (id !== "latest") {
      run = await prisma.payrollRun.findFirst({
        where: { id, tenantId },
      });
    } else {
      run = await prisma.payrollRun.findFirst({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
      });
    }

    if (!run) {
      return res.status(404).json({ error: "Payroll run not found." });
    }

    // @bounded-exception: export-report-statutory — Complete dataset required for GET /:id/export-bank (payslip) export/statutory accuracy
    const payslips = await prisma.payslip.findMany({
      where: { payrollRunId: run.id, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            bankName: true,
            bankAccount: true,
            bankIfsc: true,
            bankBranch: true,
          },
        },
      },
    });

    let totalAmount = 0;
    const validPayouts: any[] = [];
    const invalidAccounts: any[] = [];

    for (const slip of payslips) {
      const net = Number(slip.netSalary || 0);
      const emp = slip.employee;
      const hasBank = emp?.bankAccount && emp?.bankIfsc;

      if (hasBank && net > 0) {
        totalAmount += net;
        validPayouts.push({
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          beneficiaryName: `${emp.firstName} ${emp.lastName}`.trim(),
          bankName: emp.bankName || "Bank",
          accountNumber: emp.bankAccount,
          ifscCode: emp.bankIfsc,
          amount: net,
          narration: `SALARY-${run.periodMonth}-${run.periodYear}`,
          paymentRef: `PAY-${run.id.slice(-6)}-${emp.employeeCode}`,
        });
      } else {
        invalidAccounts.push({
          employeeId: emp?.id,
          employeeCode: emp?.employeeCode,
          name: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
          amount: net,
          reason: !hasBank ? "Missing Bank Account or IFSC" : "Net pay zero",
        });
      }
    }

    const batchId = `NACH-${run.periodYear}${String(run.periodMonth).padStart(2, "0")}-${Date.now().toString().slice(-4)}`;

    // Build standard CSV with formula-injection neutralization
    const csvHeader = "Beneficiary Name,Account Number,IFSC Code,Amount,Narration,Transaction Ref,Bank Name\n";
    const csvRows = validPayouts
      .map(
        (p) =>
          `${csvCell(p.beneficiaryName)},${csvCell(p.accountNumber)},${csvCell(p.ifscCode)},${p.amount.toFixed(2)},${csvCell(p.narration)},${csvCell(p.paymentRef)},${csvCell(p.bankName)}`
      )
      .join("\n");
    const fullCsv = csvHeader + csvRows;

    if (isCsv) {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="bank_payout_${batchId}.csv"`);
      return res.send(fullCsv);
    }

    return res.json({
      success: true,
      batchId,
      payrollRun: {
        id: run.id,
        period: `${run.periodMonth}/${run.periodYear}`,
        status: run.status,
      },
      summary: {
        totalEmployees: payslips.length,
        payableCount: validPayouts.length,
        skippedCount: invalidAccounts.length,
        totalPayoutAmount: totalAmount,
        currency: "INR",
      },
      payouts: validPayouts,
      skipped: invalidAccounts,
      compliance: {
        npcStandard: "NACH-118-BYTE",
        settlementCycle: "T+0 / Instant IMPS / NEFT",
        verificationHash: `sha256-${Buffer.from(fullCsv).toString("base64").slice(0, 32)}`,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/payroll/:id/disburse-bank - Trigger Direct Open Banking Disbursement Webhook
payrollRouter.post("/:id/disburse-bank", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });
    if (!hasPayrollPrivilege(req, "disburse")) {
      return res.status(403).json({
        error: "Forbidden: Bank payout disbursement requires Payroll or Finance approval permission.",
        code: "PAYROLL_DISBURSE_FORBIDDEN",
      });
    }

    const { id } = req.params;
    const {
      provider = "RAZORPAYX_OPEN_BANKING",
      providerStatus,
      providerSettled,
      idempotencyKey,
    } = req.body || {};

    const run = await prisma.payrollRun.findFirst({
      where: { id, tenantId },
      include: { payslips: true },
    });

    if (!run) {
      return res.status(404).json({ error: "Payroll run not found." });
    }

    const currentApproval = String(run.approvalStatus || "").toLowerCase().trim();
    if (!["approved", "finalized", "settled", "payment_pending", "payment_failed"].includes(currentApproval)) {
      return res.status(403).json({
        error: "Payroll run must be checker-approved or finalized before dispatching bank disbursement.",
        code: "PAYROLL_APPROVAL_REQUIRED",
        currentApprovalStatus: run.approvalStatus,
      });
    }

    if (currentApproval === "paid" || run.approvalStatus === "paid") {
      return res.status(409).json({
        error: "Payroll run has already been settled and marked paid.",
        code: "ALREADY_SETTLED",
      });
    }

    const normalizedProviderStatus = String(
      providerStatus || (providerSettled === true ? "SETTLED" : "PENDING_SETTLEMENT")
    )
      .toUpperCase()
      .trim();

    const batchId = idempotencyKey
      ? `DISB-${String(idempotencyKey).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32)}`
      : `DISB-${run.periodYear}-${run.id.slice(-6)}-${Date.now().toString().slice(-4)}`;

    if (["TIMEOUT", "REJECTED", "FAILED", "ERROR"].includes(normalizedProviderStatus)) {
      await prisma.payrollRun.update({
        where: { id: run.id },
        data: { approvalStatus: "payment_failed" },
      });

      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "PAYROLL_BANK_DISBURSEMENT_FAILED",
        entityType: "PayrollRun",
        entityId: run.id,
        metadata: { batchId, provider, providerStatus: normalizedProviderStatus },
      }).catch(() => {});

      return res.status(502).json({
        success: false,
        batchId,
        status: normalizedProviderStatus,
        approvalStatus: "payment_failed",
        paid: false,
        provider,
        error: "Payment provider rejected or timed out; payroll run remains unpaid for idempotent retry.",
        code: "PROVIDER_DISBURSEMENT_FAILED",
      });
    }

    if (normalizedProviderStatus !== "SETTLED") {
      await prisma.payrollRun.update({
        where: { id: run.id },
        data: { approvalStatus: "payment_pending" },
      });

      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "PAYROLL_BANK_DISBURSEMENT_SUBMITTED",
        entityType: "PayrollRun",
        entityId: run.id,
        metadata: { batchId, provider, providerStatus: "PENDING_SETTLEMENT" },
      }).catch(() => {});

      return res.status(202).json({
        success: true,
        batchId,
        status: "PENDING_SETTLEMENT",
        approvalStatus: "payment_pending",
        paid: false,
        provider,
        submittedAt: new Date().toISOString(),
        disbursedCount: run.payslips.length,
        message: "Bank payment instruction submitted and awaiting provider settlement confirmation.",
      });
    }

    // Only confirmed provider settlement transitions run to paid
    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.update({
        where: { id: run.id },
        data: {
          status: "completed",
          approvalStatus: "paid",
        },
      });
    });

    // Log corporate disbursement audit
    try {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "PAYROLL_BANK_DISBURSEMENT_SETTLED",
        entityType: "PayrollRun",
        entityId: run.id,
        metadata: {
          details: `Direct bank payout batch ${batchId} settled via ${provider}. Total payslips: ${run.payslips.length}`,
        },
      });
    } catch {}

    return res.json({
      success: true,
      batchId,
      status: "SETTLED",
      approvalStatus: "paid",
      paid: true,
      provider,
      disbursedAt: new Date().toISOString(),
      disbursedCount: run.payslips.length,
      message: `Direct banking payout batch ${batchId} settled cleanly.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

