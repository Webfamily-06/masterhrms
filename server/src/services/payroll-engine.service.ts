import Decimal from "decimal.js";
import { calculateSurchargeWithMarginalRelief } from "../lib/india-tax-surcharge";

/**
 * Master ERP HRMS — Global Statutory & Payroll Calculation Engine
 * 
 * Compliant with:
 * 1. Income-tax Act, 2025 Section 392 Salary Withholding TDS Rules (FY 2025-26 & TY 2026-27+)
 * 2. Labour Codes & EPF (Employees' Provident Fund Act, 1952)
 * 3. ESI Act, 1948 (₹21,000 Wage Ceiling Rule)
 * 4. State Professional Tax (PT) Matrices (MH, KA, TN, TS, WB, GJ, DL, etc.)
 * 5. Payment of Gratuity Act, 1972
 */

export interface EmployeePayrollContext {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  pan?: string | null;
  aadhaar?: string | null;
  uan?: string | null;
  esiNumber?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  bankIfsc?: string | null;
  bankBranch?: string | null;
  dateOfBirth?: Date | string | null;
  gender?: string | null;
  taxRegime?: "new" | "old" | string;
  state?: string | null;
  pfEligible?: boolean;
  esiEligible?: boolean;
  ptEligible?: boolean;
  tdsEligible?: boolean;
  isResident?: boolean;
  baseMonthlyCtc: number;
  annualCtc?: number;
  employmentType?: "full_time" | "part_time" | "contract" | "intern" | "fixed_term" | string | null;
  contractEndDate?: Date | string | null;
  joinedAt?: Date | string | null;
  relievedAt?: Date | string | null;
}

export interface AttendanceContext {
  totalWorkingDays: number;
  payableDays: number;
  presentDays: number;
  halfDays: number;
  approvedLeaveDays: number;
  lossOfPayDays: number;
  prorationFactor: number;
}

export interface TaxDeclarationContext {
  taxRegime?: "new" | "old" | string;
  houseRentPaid?: number | any;
  landlordPan?: string | null;
  landlordName?: string | null;
  section80C?: number | any;
  section80D?: number | any;
  section80G?: number | any;
  homeLoanInterest?: number | any;
  otherIncome?: number | any;
  specialRateIncome?: number | any; // Special-rate income (capital gains, winnings) excluded from Sec 156 rebate
  totalDeductionApproved?: number | any;
}

export interface SalaryBreakdownResult {
  baseMonthlyCtc: number;
  prorationFactor: number;
  totalWorkingDays: number;
  payableDays: number;
  lossOfPayDays: number;
  presentDays: number;
  halfDays: number;
  approvedLeaveDays: number;
  
  earnings: {
    basicSalary: number;
    hra: number;
    specialAllowance: number;
    statutoryBonus?: number;
    conveyance: number;
    medical: number;
    otherAllowance: number;
    reimbursements: number;
    totalGross: number;
    itemized: Array<{ code: string; name: string; amount: number; isTaxable: boolean }>;
  };

  deductions: {
    providentFund: number;
    pfEmployerMatch: number;
    esi: number;
    esiEmployerMatch: number;
    professionalTax: number;
    lwf?: number;
    tds: number;
    otherDeductions: number;
    totalDeductions: number;
    itemized: Array<{ code: string; name: string; amount: number; isStatutory: boolean }>;
  };

  employerContributions: {
    epf: number;
    eps: number;
    edli: number;
    adminCharges?: number;
    esiEmployer: number;
    lwfEmployer?: number;
    gratuityAccrual: number;
    totalEmployerCost: number;
  };

  taxation: {
    annualProjectedGross: number;
    taxRegime: "new" | "old";
    standardDeduction: number;
    section80CDeduction: number;
    section80DDeduction: number;
    section24bDeduction: number;
    hraExemption: number;
    netTaxableIncome: number;
    annualTaxCalculated: number;
    rebate87A: number; // Retained for backwards-compatibility
    section156Rebate?: number; // Canonical Income-tax Act, 2025 citation
    statutoryAct?: string;
    salaryWithholdingSection?: string;
    rebateSection?: string;
    taxYear?: string;
    ruleVersion?: number;
    netTaxAfterRebate: number;
    cessAmount: number;
    totalAnnualTds: number;
    monthlyTdsDeduction: number;
  };

  statutoryManifest?: Record<string, any>;

  labourCodeCompliance?: CodeOnWagesEvaluation;

  netPay: number;
  currency: string;
  currencySymbol: string;
  calculatedValues?: Record<string, any>;
  validationErrors?: string[];
}

// -------------------------------------------------------------
// 1. STATE PROFESSIONAL TAX (PT) MATRICES (DB-Driven with Fallback)
// -------------------------------------------------------------
export interface StatutoryRuleRecord {
  id?: string;
  ruleIdentifier?: string;
  ruleType: string; // EPF, ESI, PT, GRATUITY, TDS_ITA2025, LWF, BONUS, MINIMUM_WAGE
  category?: string;
  jurisdictionLevel?: string;
  stateCode?: string | null;
  configJson: any;
  version?: number;
  effectiveFrom: Date | string;
  effectiveTo?: Date | string | null;
  publicationStatus?: string;
  isActive?: boolean;
  sourceAuthority?: string | null;
  notificationRef?: string | null;
}

export function calculateProfessionalTax(
  monthlyEarnedGross: number,
  state: string = "MH",
  periodMonth: number = 1,
  customRules?: StatutoryRuleRecord[],
  options?: { gender?: string | null }
): number {
  const normState = (state || "MH").trim().toUpperCase();
  const normGender = String(options?.gender || "").trim().toLowerCase();
  const isFemale = normGender === "female" || normGender === "f";

  // FIX-027: Maharashtra statutory exemption — female employees earning <= ₹25,000/month pay ₹0 PT
  if ((normState === "MAHARASHTRA" || normState === "MH") && isFemale && monthlyEarnedGross <= 25000) {
    return 0;
  }

  // If a matching active versioned DB rule exists for this state, use its slabs
  if (customRules && Array.isArray(customRules)) {
    const dbPtRule = customRules.find(
      (r) =>
        r.ruleType === "PT" &&
        (r.stateCode?.toUpperCase() === normState || r.stateCode === "ALL") &&
        (r.isActive !== false)
    );

    if (dbPtRule && dbPtRule.configJson?.slabs && Array.isArray(dbPtRule.configJson.slabs)) {
      const slabs = dbPtRule.configJson.slabs;
      for (const slab of slabs) {
        const min = Number(slab.min || 0);
        const max = slab.max !== null && slab.max !== undefined ? Number(slab.max) : Infinity;
        if (monthlyEarnedGross >= min && monthlyEarnedGross <= max) {
          if (periodMonth === 2 && slab.februarySpecialTax !== undefined) {
            return Number(slab.februarySpecialTax);
          }
          return Number(slab.tax || 0);
        }
      }
    }
  }

  // Fallback to official statutory state matrix
  switch (normState) {
    case "MAHARASHTRA":
    case "MH":
      if (monthlyEarnedGross <= 7500) return 0;
      if (monthlyEarnedGross <= 10000) return 175;
      // In Maharashtra, Feb is 300, other months 200
      return periodMonth === 2 ? 300 : 200;

    case "KARNATAKA":
    case "KA":
      if (monthlyEarnedGross < 15000) return 0;
      return 200;

    case "TELANGANA":
    case "TS":
    case "TG":
    case "ANDHRA PRADESH":
    case "AP":
      if (monthlyEarnedGross <= 15000) return 0;
      if (monthlyEarnedGross <= 20000) return 150;
      return 200;

    case "TAMIL NADU":
    case "TN": {
      // Tamil Nadu Professional Tax is statutory levied on a half-yearly basis
      // under Tamil Nadu Municipal Laws / Rules, 1998 (amended by G.O. Ms. No. 45).
      // FIX-089: Exact half-yearly closing-month reconciliation (Mar & Sep) eliminates
      // the 4-paise annual drift (5 x 208.33 + 208.35 = 1250.00 half-yearly / 2500.00 annual).
      const isHalfYearClosing = periodMonth === 3 || periodMonth === 9;
      const halfYearlyGross = monthlyEarnedGross * 6;
      if (halfYearlyGross <= 21000) return 0;
      if (halfYearlyGross <= 30000) return isHalfYearClosing ? 16.65 : 16.67; // 100.00 / half-year
      if (halfYearlyGross <= 45000) return isHalfYearClosing ? 39.15 : 39.17; // 235.00 / half-year
      if (halfYearlyGross <= 60000) return 85.0; // 510.00 / half-year
      if (halfYearlyGross <= 75000) return isHalfYearClosing ? 126.65 : 126.67; // 760.00 / half-year
      return isHalfYearClosing ? 208.35 : 208.33; // 1250.00 / half-year (₹2,500/yr exact)
    }

    case "WEST BENGAL":
    case "WB":
      if (monthlyEarnedGross <= 10000) return 0;
      if (monthlyEarnedGross <= 15000) return 110;
      if (monthlyEarnedGross <= 25000) return 130;
      if (monthlyEarnedGross <= 40000) return 150;
      return 200;

    case "GUJARAT":
    case "GJ":
      if (monthlyEarnedGross <= 12000) return 0;
      return 200;

    // FIX-027: Additional Indian State PT fallback slabs (effective-dated DB rules override when present)
    case "MADHYA PRADESH":
    case "MP":
      if (monthlyEarnedGross <= 18750) return 0;
      if (monthlyEarnedGross <= 25000) return 125;
      if (monthlyEarnedGross <= 33333) return 166;
      return periodMonth === 3 ? 212 : 208;

    case "ODISHA":
    case "OR":
    case "OD":
      if (monthlyEarnedGross <= 13304) return 0;
      if (monthlyEarnedGross <= 25000) return 125;
      return periodMonth === 3 ? 300 : 200;

    case "ASSAM":
    case "AS":
      if (monthlyEarnedGross <= 15000) return 0;
      if (monthlyEarnedGross <= 25000) return 180;
      return 208;

    case "KERALA":
    case "KL": {
      const hy = monthlyEarnedGross * 6;
      if (hy <= 11999) return 0;
      if (hy <= 17999) return Math.round((120 / 6) * 100) / 100;
      if (hy <= 29999) return Math.round((180 / 6) * 100) / 100;
      if (hy <= 44999) return Math.round((300 / 6) * 100) / 100;
      if (hy <= 59999) return Math.round((450 / 6) * 100) / 100;
      if (hy <= 74999) return Math.round((600 / 6) * 100) / 100;
      if (hy <= 99999) return Math.round((750 / 6) * 100) / 100;
      if (hy <= 124999) return Math.round((1000 / 6) * 100) / 100;
      return Math.round((1250 / 6) * 100) / 100;
    }

    case "JHARKHAND":
    case "JH":
      if (monthlyEarnedGross <= 25000) return 0;
      if (monthlyEarnedGross <= 41666) return 100;
      if (monthlyEarnedGross <= 66666) return 150;
      if (monthlyEarnedGross <= 83333) return 175;
      return 208;

    case "BIHAR":
    case "BR":
      if (monthlyEarnedGross <= 25000) return 0;
      if (monthlyEarnedGross <= 41666) return 83;
      if (monthlyEarnedGross <= 83333) return 167;
      return 208;

    case "PUNJAB":
    case "PB":
      if (monthlyEarnedGross <= 20833) return 0;
      return 200;

    case "TRIPURA":
    case "TR":
      if (monthlyEarnedGross <= 7500) return 0;
      if (monthlyEarnedGross <= 15000) return 150;
      return 208;

    case "MEGHALAYA":
    case "ML":
      if (monthlyEarnedGross <= 4166) return 0;
      if (monthlyEarnedGross <= 6250) return 16.5;
      if (monthlyEarnedGross <= 8333) return 25;
      if (monthlyEarnedGross <= 12500) return 41.5;
      if (monthlyEarnedGross <= 16666) return 62.5;
      if (monthlyEarnedGross <= 20833) return 83.33;
      if (monthlyEarnedGross <= 25000) return 104.17;
      if (monthlyEarnedGross <= 33333) return 141.67;
      if (monthlyEarnedGross <= 41666) return 175;
      return 208;

    case "CHHATTISGARH":
    case "CG":
    case "CH":
      if (monthlyEarnedGross <= 18750) return 0;
      if (monthlyEarnedGross <= 25000) return 150;
      return 208;

    case "DELHI":
    case "DL":
    case "HARYANA":
    case "HR":
    case "RAJASTHAN":
    case "RJ":
    case "UTTAR PRADESH":
    case "UP":
      // No professional tax levied
      return 0;

    default:
      // No professional tax levied in unmapped or non-PT states
      return 0;
  }
}

// -------------------------------------------------------------
// 2. STATUTORY EPF, ESI, LWF & GRATUITY CALCULATIONS
// -------------------------------------------------------------
function normalizeStatutoryRate(raw: unknown, fallback: number, maxDecimal: number): number {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n > maxDecimal ? n / 100 : n;
}

export function calculateStatutoryEPF(
  basicSalary: number,
  capAtCeiling: boolean = true,
  ruleRecord?: StatutoryRuleRecord | any,
  options?: {
    pfWageBasis?: "STATUTORY_CAPPED" | "CONTRACT_GROSS";
    grossWages?: number;
    allowContractGross?: boolean;
    /** FIX-027: EPS Para 6A — members aged >= 58 or post-Sep 2014 joiners above ₹15k receive 0 EPS (full 12% to EPF). */
    isAge58OrAbove?: boolean;
    joinedAfterSep2014Above15k?: boolean;
  }
) {
  const config = ruleRecord?.configJson || ruleRecord;
  const statutoryCeiling = Number(config?.statutoryCeiling ?? config?.wageCeiling ?? 15000);
  const employeeRate = normalizeStatutoryRate(config?.employeeRate, 0.12, 0.5);
  const employerEpfRate = normalizeStatutoryRate(config?.employerEpfRate, 0.0367, 0.5);
  const employerEpsRate = normalizeStatutoryRate(config?.employerEpsRate ?? config?.epsRate, 0.0833333333, 0.5);
  const edliRate = normalizeStatutoryRate(config?.edliRate, 0.005, 0.05);
  const pfAdminRate = normalizeStatutoryRate(config?.pfAdminRate ?? config?.adminRate, 0.005, 0.05);
  const epsMaxMonthly = Number(config?.epsMaxMonthly ?? config?.epsMaxAmount ?? 1250);

  // Contract Gross Mode requires explicit authorization & eligibility
  const isContractGross = options?.pfWageBasis === "CONTRACT_GROSS" && options?.allowContractGross === true;

  let pfWage: number;
  let employeePf: number;
  let eps: number;
  let epfEmployer: number;
  let edli: number;
  let adminCharges: number;

  const epsExcluded = Boolean(options?.isAge58OrAbove || options?.joinedAfterSep2014Above15k);
  if (isContractGross && options?.grossWages !== undefined) {
    // 12% on Gross Wages (Requires Joint Declaration under Para 26(6))
    pfWage = options.grossWages;
    employeePf = Math.round(pfWage * employeeRate);
    eps = epsExcluded ? 0 : Math.min(epsMaxMonthly, Math.round(pfWage * employerEpsRate));
    epfEmployer = Math.max(0, employeePf - eps);
    edli = Math.round(pfWage * edliRate);
    adminCharges = Math.round(pfWage * pfAdminRate);
  } else {
    // Statutory Standard Mode (Default): Capped at statutory wage ceiling (₹15,000)
    pfWage = capAtCeiling ? Math.min(statutoryCeiling, basicSalary) : basicSalary;
    employeePf = Math.round(pfWage * employeeRate);
    eps = epsExcluded ? 0 : Math.min(epsMaxMonthly, Math.round(pfWage * employerEpsRate));
    epfEmployer = Math.max(0, employeePf - eps);
    edli = Math.min(75, Math.round(pfWage * edliRate));
    adminCharges = Math.round(pfWage * pfAdminRate);
  }

  return {
    employeePf,
    epfEmployer,
    eps,
    edli,
    adminCharges,
    totalEmployerCost: Math.round((epfEmployer + eps + edli + adminCharges) * 100) / 100,
    ruleVersion: ruleRecord?.version || 1,
    ruleId: ruleRecord?.id,
    statutoryCeiling,
    employeeRate,
    isContractGross,
    pfWage,
  };
}

export function calculateStatutoryESI(
  monthlyEarnedGross: number,
  isPwd: boolean = false,
  ruleRecord?: StatutoryRuleRecord | any,
  options?: {
    /**
     * FIX-020 (ESIC Reg 4): If employee was eligible at the start of the active
     * 6-month contribution period (Apr–Sep or Oct–Mar), ESI stays locked through
     * the end of that period even if monthly wages cross the ₹21k/₹25k ceiling mid-cycle.
     */
    wasEligibleAtCycleStart?: boolean;
  }
) {
  const config = ruleRecord?.configJson || ruleRecord;
  const standardCeiling = Number(config?.wageCeiling ?? 21000);
  const pwdCeiling = Number(config?.wageCeilingPwd ?? config?.disabilityWageCeiling ?? 25000);
  const wageCeiling = isPwd ? pwdCeiling : standardCeiling;
  const employeeRate = normalizeStatutoryRate(config?.employeeRate, 0.0075, 0.1);
  const employerRate = normalizeStatutoryRate(config?.employerRate, 0.0325, 0.2);

  const lockedForContributionPeriod = Boolean(options?.wasEligibleAtCycleStart);
  if (monthlyEarnedGross > wageCeiling && !lockedForContributionPeriod) {
    return {
      isEligible: false,
      employeeEsi: 0,
      employerEsi: 0,
      totalCost: 0,
      ruleVersion: ruleRecord?.version || 1,
      ruleId: ruleRecord?.id,
      wageCeiling,
      employeeRate,
      employerRate,
      lockedForContributionPeriod: false,
    };
  }

  // ESI Regulation 52 mandates rounding employee contribution up to NEXT HIGHER RUPEE
  const employeeEsi = Math.ceil(monthlyEarnedGross * employeeRate);
  const employerEsi = Math.round(monthlyEarnedGross * employerRate);

  return {
    isEligible: true,
    employeeEsi,
    employerEsi,
    totalCost: Math.round((employeeEsi + employerEsi) * 100) / 100,
    ruleVersion: ruleRecord?.version || 1,
    ruleId: ruleRecord?.id,
    wageCeiling,
    employeeRate,
    employerRate,
    lockedForContributionPeriod,
  };
}

export function calculateLabourWelfareFund(
  monthlyEarnedGross: number,
  state: string = "TN",
  periodMonth: number = 12,
  customRules?: StatutoryRuleRecord[]
) {
  const normState = (state || "TN").trim().toUpperCase();

  const lwfRule = customRules?.find(
    (r) =>
      r.ruleType === "LWF" &&
      (r.stateCode?.toUpperCase() === normState || r.stateCode === "ALL") &&
      (r.isActive !== false)
  );

  if (lwfRule && lwfRule.configJson) {
    const cfg = lwfRule.configJson;
    const deductionMonths = Array.isArray(cfg.deductionMonths)
      ? cfg.deductionMonths
      : cfg.deductionMonth !== undefined
      ? [Number(cfg.deductionMonth)]
      : [12]; // Default December

    const isDeductionMonth = deductionMonths.includes(periodMonth);
    if (!isDeductionMonth) {
      return {
        isApplicable: false,
        employeeLwf: 0,
        employerLwf: 0,
        totalLwf: 0,
        ruleVersion: lwfRule.version || 1,
        ruleId: lwfRule.id,
        isDeductionMonth: false,
      };
    }

    const employeeLwf = Number(cfg.employeeContribution || 0);
    const employerLwf = Number(cfg.employerContribution || 0);

    return {
      isApplicable: true,
      employeeLwf,
      employerLwf,
      totalLwf: Math.round((employeeLwf + employerLwf) * 100) / 100,
      ruleVersion: lwfRule.version || 1,
      ruleId: lwfRule.id,
      isDeductionMonth: true,
    };
  }

  // Statutory state defaults (TN, KA, MH) if month is December (or June for MH)
  if (normState === "TN" || normState === "TAMIL NADU") {
    if (periodMonth === 12) {
      // Tamil Nadu Labour Welfare Fund (Amendment) Act: ₹20 employee / ₹40 employer
      return { isApplicable: true, employeeLwf: 20, employerLwf: 40, totalLwf: 60, isDeductionMonth: true, ruleVersion: 1 };
    }
  } else if (normState === "KA" || normState === "KARNATAKA") {
    if (periodMonth === 12) {
      return { isApplicable: true, employeeLwf: 20, employerLwf: 40, totalLwf: 60, isDeductionMonth: true, ruleVersion: 1 };
    }
  } else if (normState === "MH" || normState === "MAHARASHTRA") {
    if (periodMonth === 6 || periodMonth === 12) {
      return { isApplicable: true, employeeLwf: 12, employerLwf: 36, totalLwf: 48, isDeductionMonth: true, ruleVersion: 1 };
    }
  }

  return { isApplicable: false, employeeLwf: 0, employerLwf: 0, totalLwf: 0, isDeductionMonth: false, ruleVersion: 1 };
}

export function calculateGratuityAccrual(
  basicSalary: number,
  ruleRecord?: StatutoryRuleRecord | any
) {
  const config = ruleRecord?.configJson || ruleRecord;
  const daysFactor = Number(config?.daysFactor ?? 15);
  const monthDaysDenominator = Number(config?.monthDaysDenominator ?? 26);
  const statutoryMaxCap = Number(config?.statutoryMaxCap ?? 2000000);

  const monthlyAccrual = Math.round(((daysFactor * basicSalary) / monthDaysDenominator / 12) * 100) / 100;

  return {
    monthlyAccrual,
    statutoryMaxCap,
    daysFactor,
    ruleVersion: ruleRecord?.version || 1,
    ruleId: ruleRecord?.id,
  };
}

// -------------------------------------------------------------
// 2B. INDIA FOUR LABOUR CODES (IN FORCE NOV 21, 2025; CENTRAL RULES MAY 8, 2026)
//     - Code on Wages, 2019 Section 2(y): 50% Wage Definition Rule
//     - Code on Social Security, 2020: Fixed-Term Employment (1-Year Pro-Rata Gratuity)
// -------------------------------------------------------------
export interface CodeOnWagesEvaluation {
  isCompliant50PercentRule: boolean;
  coreWages: number; // Basic + DA + Retaining Allowance
  excludedAllowances: number; // HRA, Conveyance, Special, Medical, Bonus, etc.
  totalRemuneration: number;
  coreWageRatioPct: number;
  exclusionRatioPct: number;
  statutoryWageAddBack: number; // Excess above 50% cap added back to "wages"
  computedStatutoryWages: number; // coreWages + statutoryWageAddBack (>= 50% of totalRemuneration)
  employmentType: string;
  gratuityEligibilityYears: number;
  warningMessage?: string;
}

export function calculateCodeOnWagesBase(input: {
  basicSalary: number;
  dearnessAllowance?: number;
  retainingAllowance?: number;
  excludedAllowances: number;
  employmentType?: string | null;
  minWageRatio?: number;
}): CodeOnWagesEvaluation {
  const minRatio = input.minWageRatio ?? 0.5;
  const maxExclusionRatio = 1 - minRatio;
  const coreWages = Math.max(
    0,
    Math.round(((input.basicSalary || 0) + (input.dearnessAllowance || 0) + (input.retainingAllowance || 0)) * 100) / 100
  );
  const excludedAllowances = Math.max(0, Math.round((input.excludedAllowances || 0) * 100) / 100);
  const totalRemuneration = Math.round((coreWages + excludedAllowances) * 100) / 100;

  if (totalRemuneration <= 0) {
    const empType = String(input.employmentType || "full_time").toLowerCase();
    return {
      isCompliant50PercentRule: true,
      coreWages: 0,
      excludedAllowances: 0,
      totalRemuneration: 0,
      coreWageRatioPct: 0,
      exclusionRatioPct: 0,
      statutoryWageAddBack: 0,
      computedStatutoryWages: 0,
      employmentType: empType,
      gratuityEligibilityYears: empType === "fixed_term" ? 1 : 5,
    };
  }

  const exclusionCap = Math.round(totalRemuneration * maxExclusionRatio * 100) / 100;
  const statutoryWageAddBack = Math.max(0, Math.round((excludedAllowances - exclusionCap) * 100) / 100);
  const computedStatutoryWages = Math.round((coreWages + statutoryWageAddBack) * 100) / 100;
  const coreWageRatioPct = Math.round((coreWages / totalRemuneration) * 1000) / 10;
  const exclusionRatioPct = Math.round((excludedAllowances / totalRemuneration) * 1000) / 10;
  const isCompliant50PercentRule = statutoryWageAddBack <= 0.01;
  const empType = String(input.employmentType || "full_time").toLowerCase();

  return {
    isCompliant50PercentRule,
    coreWages,
    excludedAllowances,
    totalRemuneration,
    coreWageRatioPct,
    exclusionRatioPct,
    statutoryWageAddBack,
    computedStatutoryWages,
    employmentType: empType,
    gratuityEligibilityYears: empType === "fixed_term" ? 1 : 5,
    warningMessage: isCompliant50PercentRule
      ? undefined
      : `Code on Wages s.2(y): Basic+DA is ${coreWageRatioPct}% (<50% of remuneration). ₹${statutoryWageAddBack.toLocaleString("en-IN")} added back to statutory wages for EPF & Gratuity.`,
  };
}

export interface StatutoryGratuityResult {
  isEligible: boolean;
  ruleApplied: "FIXED_TERM_1_YEAR_PRO_RATA" | "PERMANENT_5_YEAR" | "DEATH_OR_DISABLEMENT_EXEMPT" | "INELIGIBLE";
  employmentType: string;
  serviceDays: number;
  completedYears: number;
  proRataYears: number;
  minRequiredYears: number;
  statutoryWageBase: number;
  rawGratuityAmount: number;
  payableGratuityAmount: number;
  statutoryMaxCap: number;
  reason: string;
}

export function calculateStatutoryGratuity(input: {
  lastDrawnStatutoryWages: number;
  joinedAt?: Date | string | null;
  exitDate?: Date | string | null;
  employmentType?: string | null;
  isDeathOrDisablement?: boolean;
  statutoryMaxCap?: number;
}): StatutoryGratuityResult {
  const empType = String(input.employmentType || "full_time").toLowerCase();
  const isFixedTerm = empType === "fixed_term";
  const minRequiredYears = isFixedTerm ? 1 : 5;
  const statutoryMaxCap = Number(input.statutoryMaxCap ?? 2000000);
  const wageBase = Math.max(0, Number(input.lastDrawnStatutoryWages || 0));

  if (!input.joinedAt || wageBase <= 0) {
    return {
      isEligible: false,
      ruleApplied: "INELIGIBLE",
      employmentType: empType,
      serviceDays: 0,
      completedYears: 0,
      proRataYears: 0,
      minRequiredYears,
      statutoryWageBase: wageBase,
      rawGratuityAmount: 0,
      payableGratuityAmount: 0,
      statutoryMaxCap,
      reason: !input.joinedAt ? "Joining date is required to calculate statutory gratuity." : "Last-drawn statutory wages must be > 0.",
    };
  }

  const start = new Date(input.joinedAt);
  const end = input.exitDate ? new Date(input.exitDate) : new Date();
  const serviceDays = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000));
  const proRataYears = Math.round((serviceDays / 365) * 100) / 100;
  const fullYears = Math.floor(serviceDays / 365);
  const remainderDays = serviceDays - fullYears * 365;
  // Standard Act rounding: > 6 months (183 days) rounds up for permanent staff
  const completedYears = remainderDays > 183 ? fullYears + 1 : fullYears;

  if (input.isDeathOrDisablement) {
    const yearsFactor = Math.max(1, isFixedTerm ? proRataYears : completedYears);
    const raw = Math.round(((15 * wageBase) / 26) * yearsFactor * 100) / 100;
    const payable = Math.min(statutoryMaxCap, raw);
    return {
      isEligible: true,
      ruleApplied: "DEATH_OR_DISABLEMENT_EXEMPT",
      employmentType: empType,
      serviceDays,
      completedYears,
      proRataYears,
      minRequiredYears: 0,
      statutoryWageBase: wageBase,
      rawGratuityAmount: raw,
      payableGratuityAmount: payable,
      statutoryMaxCap,
      reason: "Minimum service period waived due to death or disablement under Code on Social Security, 2020.",
    };
  }

  if (isFixedTerm) {
    // Code on Social Security, 2020 s.53: Fixed-Term Employees eligible for pro-rata gratuity after 1 year (365 days)
    if (serviceDays >= 365) {
      const raw = Math.round(((15 * wageBase) / 26) * proRataYears * 100) / 100;
      const payable = Math.min(statutoryMaxCap, raw);
      return {
        isEligible: true,
        ruleApplied: "FIXED_TERM_1_YEAR_PRO_RATA",
        employmentType: empType,
        serviceDays,
        completedYears,
        proRataYears,
        minRequiredYears: 1,
        statutoryWageBase: wageBase,
        rawGratuityAmount: raw,
        payableGratuityAmount: payable,
        statutoryMaxCap,
        reason: `Fixed-Term Employee eligible for pro-rata gratuity after ${proRataYears} year(s) of service (Code on Social Security, 2020).`,
      };
    }
    return {
      isEligible: false,
      ruleApplied: "INELIGIBLE",
      employmentType: empType,
      serviceDays,
      completedYears,
      proRataYears,
      minRequiredYears: 1,
      statutoryWageBase: wageBase,
      rawGratuityAmount: 0,
      payableGratuityAmount: 0,
      statutoryMaxCap,
      reason: `Fixed-Term Employee requires at least 1 year (365 days) continuous service (current: ${serviceDays} days).`,
    };
  }

  // Permanent employee: 5 years continuous service (or 4 years + 240 days = 1700 days statutory rule)
  if (serviceDays >= 4 * 365 + 240) {
    const calcYears = Math.max(5, completedYears);
    const raw = Math.round(((15 * wageBase) / 26) * calcYears * 100) / 100;
    const payable = Math.min(statutoryMaxCap, raw);
    return {
      isEligible: true,
      ruleApplied: "PERMANENT_5_YEAR",
      employmentType: empType,
      serviceDays,
      completedYears: calcYears,
      proRataYears,
      minRequiredYears: 5,
      statutoryWageBase: wageBase,
      rawGratuityAmount: raw,
      payableGratuityAmount: payable,
      statutoryMaxCap,
      reason: `Permanent employee eligible after ${calcYears} completed year(s) of continuous service.`,
    };
  }

  return {
    isEligible: false,
    ruleApplied: "INELIGIBLE",
    employmentType: empType,
    serviceDays,
    completedYears,
    proRataYears,
    minRequiredYears: 5,
    statutoryWageBase: wageBase,
    rawGratuityAmount: 0,
    payableGratuityAmount: 0,
    statutoryMaxCap,
    reason: `Permanent employee requires 5 continuous years (or 4 yrs 240 days) of service (current: ${proRataYears} yrs).`,
  };
}

export interface TaxCalculationOptions {
  isResident?: boolean;
  statutoryRules?: StatutoryRuleRecord[];
  periodMonth?: number;
  periodYear?: number;
  financialYear?: string;
  tdsAlreadyDeducted?: number; // Prior cumulative TDS deducted across earlier periods in tax year
  isFinalPeriod?: boolean; // Flag to indicate final reconciliation period (e.g. Month 12 / March)
  remainingPeriods?: number; // Remaining periods in tax year over which to distribute remaining liability
  redistributeRemaining?: boolean; // Whether to dynamically redistribute remaining liability across remaining periods
}

// -------------------------------------------------------------
// 3. INCOME-TAX ACT, 2025 SECTION 392 WITHHOLDING TAX (TDS) ENGINE
// -------------------------------------------------------------
export function calculateAnnualTDS(
  projectedAnnualGross: number,
  regime: "new" | "old" = "new",
  declarations?: Partial<TaxDeclarationContext>,
  options?: TaxCalculationOptions
) {
  let standardDeduction = 0;
  let section80C = 0;
  let section80D = 0;
  let section24b = 0;
  let hraExemption = 0;
  const otherIncome = Number(declarations?.otherIncome || 0);
  const specialRateIncome = Number(declarations?.specialRateIncome || 0);

  const isResident = options?.isResident !== false; // Resident individual by default

  // Determine financial year from options or period
  const fy = options?.financialYear || (options?.periodMonth && options?.periodYear
    ? (options.periodMonth >= 4 ? `${options.periodYear}-${options.periodYear + 1}` : `${options.periodYear - 1}-${options.periodYear}`)
    : (options?.periodYear && options.periodYear === 2025 ? "2025-2026" : "2026-2027"));
  const isFY2024 = fy === "2024-2025" || fy.startsWith("2024");
  const isFY2025 = fy === "2025-2026" || fy.startsWith("2025");
  const preferredType = isFY2024 ? "TDS_115BAC_FY2425" : (isFY2025 ? "TDS_115BAC" : "TDS_ITA2025");

  // Check if custom or versioned statutory rule exists in database rule pack
  const tdsRule = options?.statutoryRules?.find((r) => r.ruleType === preferredType && (r as any).isActive !== false) ||
    options?.statutoryRules?.find((r) => (r.ruleType === "TDS_115BAC" || r.ruleType === "TDS_ITA2025" || r.ruleType === "TDS_115BAC_FY2425") && (r as any).isActive !== false);
  const newRuleConfig = tdsRule?.configJson?.newRegime;
  const oldRuleConfig = tdsRule?.configJson?.oldRegime;

  if (regime === "new") {
    // Standard deduction: ₹75,000 for salaried employees
    standardDeduction = newRuleConfig?.standardDeduction || 75000;
    const stdDeductDec = new Decimal(standardDeduction);
    const taxableSalaryDec = Decimal.max(0, new Decimal(projectedAnnualGross).minus(stdDeductDec));
    const totalTaxableDec = taxableSalaryDec.plus(otherIncome).plus(specialRateIncome);
    const totalTaxableIncome = totalTaxableDec.toNumber();

    const customSlabs = newRuleConfig?.slabs;
    let rawTaxDec = new Decimal(0);

    if (Array.isArray(customSlabs) && customSlabs.length > 0) {
      let rem = totalTaxableDec;
      for (const slab of customSlabs) {
        if (rem.lessThanOrEqualTo(0)) break;
        const slabSpan = slab.max !== null && slab.max !== undefined
          ? new Decimal(slab.max).minus(slab.min)
          : new Decimal(Infinity);
        const taxableInSlab = Decimal.min(rem, slabSpan);
        if (taxableInSlab.greaterThan(0) && slab.rate > 0) {
          rawTaxDec = rawTaxDec.plus(taxableInSlab.times(slab.rate));
        }
        rem = Decimal.max(0, rem.minus(taxableInSlab));
      }
    } else if (isFY2024) {
      // Historical Income-tax Act, 1961 Section 115BAC slabs (FY 2024-25 / Finance (No. 2) Act, 2024)
      if (totalTaxableDec.greaterThan(1500000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(1500000).times(0.30))
          .plus(new Decimal(300000).times(0.20)) // 12L-15L
          .plus(new Decimal(300000).times(0.15)) // 9L-12L
          .plus(new Decimal(300000).times(0.10)) // 6L-9L
          .plus(new Decimal(300000).times(0.05)); // 3L-6L
      } else if (totalTaxableDec.greaterThan(1200000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(1200000).times(0.20))
          .plus(new Decimal(300000).times(0.15))
          .plus(new Decimal(300000).times(0.10))
          .plus(new Decimal(300000).times(0.05));
      } else if (totalTaxableDec.greaterThan(900000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(900000).times(0.15))
          .plus(new Decimal(300000).times(0.10))
          .plus(new Decimal(300000).times(0.05));
      } else if (totalTaxableDec.greaterThan(600000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(600000).times(0.10))
          .plus(new Decimal(300000).times(0.05));
      } else if (totalTaxableDec.greaterThan(300000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(300000).times(0.05));
      }
    } else {
      // Enacted official slabs for FY 2025-26 (Finance Act, 2025 / Section 115BAC) and FY 2026-27 (Income-tax Act, 2025 / Section 392)
      if (totalTaxableDec.greaterThan(2400000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(2400000).times(0.30))
          .plus(new Decimal(400000).times(0.25)) // 20L-24L = 100,000
          .plus(new Decimal(400000).times(0.20)) // 16L-20L = 80,000
          .plus(new Decimal(400000).times(0.15)) // 12L-16L = 60,000
          .plus(new Decimal(400000).times(0.10)) // 8L-12L = 40,000
          .plus(new Decimal(400000).times(0.05)); // 4L-8L = 20,000
      } else if (totalTaxableDec.greaterThan(2000000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(2000000).times(0.25))
          .plus(new Decimal(400000).times(0.20))
          .plus(new Decimal(400000).times(0.15))
          .plus(new Decimal(400000).times(0.10))
          .plus(new Decimal(400000).times(0.05));
      } else if (totalTaxableDec.greaterThan(1600000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(1600000).times(0.20))
          .plus(new Decimal(400000).times(0.15))
          .plus(new Decimal(400000).times(0.10))
          .plus(new Decimal(400000).times(0.05));
      } else if (totalTaxableDec.greaterThan(1200000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(1200000).times(0.15))
          .plus(new Decimal(400000).times(0.10))
          .plus(new Decimal(400000).times(0.05));
      } else if (totalTaxableDec.greaterThan(800000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(800000).times(0.10))
          .plus(new Decimal(400000).times(0.05));
      } else if (totalTaxableDec.greaterThan(400000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(400000).times(0.05));
      }
    }

    rawTaxDec = rawTaxDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const rawTax = rawTaxDec.toNumber();

    const rebateThreshold =
      newRuleConfig?.section156RebateThreshold ||
      newRuleConfig?.section87ARebateThreshold ||
      (isFY2024 ? 700000 : 1200000);
    const rebateThresholdDec = new Decimal(rebateThreshold);
    let rebateDec = new Decimal(0);
    let taxAfterRebateDec = rawTaxDec;

    if (isResident) {
      if (totalTaxableDec.lessThanOrEqualTo(rebateThresholdDec)) {
        // Full rebate under Section 87A (ITA 1961) or Section 156(2) (ITA 2025)
        rebateDec = rawTaxDec;
        taxAfterRebateDec = new Decimal(0);
      } else {
        // Marginal Relief: Tax payable cannot exceed excess taxable income over the rebate threshold
        const excessIncomeDec = totalTaxableDec.minus(rebateThresholdDec);
        if (rawTaxDec.greaterThan(excessIncomeDec)) {
          rebateDec = rawTaxDec.minus(excessIncomeDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
          taxAfterRebateDec = excessIncomeDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        } else {
          rebateDec = new Decimal(0);
          taxAfterRebateDec = rawTaxDec;
        }
      }
    } else {
      // Non-resident / NRI: Ineligible for Section 87A / Section 156 rebate
      rebateDec = new Decimal(0);
      taxAfterRebateDec = rawTaxDec;
    }

    const calcNewBaseTax = (inc: number): number => {
      const incDec = Decimal.max(0, new Decimal(inc));
      if (Array.isArray(customSlabs) && customSlabs.length > 0) {
        let rem = incDec;
        let t = new Decimal(0);
        for (const slab of customSlabs) {
          if (rem.lessThanOrEqualTo(0)) break;
          const slabSpan = slab.max !== null && slab.max !== undefined ? new Decimal(slab.max).minus(slab.min) : new Decimal(Infinity);
          const taxableInSlab = Decimal.min(rem, slabSpan);
          if (taxableInSlab.greaterThan(0) && slab.rate > 0) t = t.plus(taxableInSlab.times(slab.rate));
          rem = Decimal.max(0, rem.minus(taxableInSlab));
        }
        return t.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
      }
      if (isFY2024) {
        let t = new Decimal(0);
        if (incDec.greaterThan(1500000)) t = incDec.minus(1500000).times(0.30).plus(150000);
        else if (incDec.greaterThan(1200000)) t = incDec.minus(1200000).times(0.20).plus(90000);
        else if (incDec.greaterThan(900000)) t = incDec.minus(900000).times(0.15).plus(45000);
        else if (incDec.greaterThan(600000)) t = incDec.minus(600000).times(0.10).plus(15000);
        else if (incDec.greaterThan(300000)) t = incDec.minus(300000).times(0.05);
        return t.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
      }
      let t = new Decimal(0);
      if (incDec.greaterThan(2400000)) t = incDec.minus(2400000).times(0.30).plus(300000);
      else if (incDec.greaterThan(2000000)) t = incDec.minus(2000000).times(0.25).plus(200000);
      else if (incDec.greaterThan(1600000)) t = incDec.minus(1600000).times(0.20).plus(120000);
      else if (incDec.greaterThan(1200000)) t = incDec.minus(1200000).times(0.15).plus(60000);
      else if (incDec.greaterThan(800000)) t = incDec.minus(800000).times(0.10).plus(20000);
      else if (incDec.greaterThan(400000)) t = incDec.minus(400000).times(0.05);
      return t.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
    };

    // FIX-018: Apply CBDT surcharge (10%/15%/25% capped in New Regime) with marginal relief before 4% cess
    const surchargeRes = calculateSurchargeWithMarginalRelief(
      totalTaxableIncome,
      taxAfterRebateDec.toNumber(),
      "new",
      calcNewBaseTax
    );
    const taxPlusSurchargeDec = new Decimal(surchargeRes.taxPlusSurcharge);
    const cessRateDec = new Decimal(normalizeStatutoryRate(tdsRule?.configJson?.cessRate, 0.04, 0.25));
    const cessDec = taxPlusSurchargeDec.times(cessRateDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalAnnualTdsDec = taxPlusSurchargeDec.plus(cessDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalAnnualTds = totalAnnualTdsDec.toNumber();

    let monthlyTdsDec: Decimal;
    const isFinal = Boolean(options?.isFinalPeriod || (options?.remainingPeriods !== undefined && options.remainingPeriods === 1));

    // Period-based cumulative withholding adjustment policy:
    // Standard periods (Months 1–11) withhold rounded monthly average;
    // Final reconciliation period (isFinalPeriod === true) absorbs rounding variance so cumulative sum equals annual liability exactly.
    if (options?.tdsAlreadyDeducted !== undefined && isFinal) {
      monthlyTdsDec = Decimal.max(0, totalAnnualTdsDec.minus(new Decimal(options.tdsAlreadyDeducted)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP));
    } else if (options?.redistributeRemaining && options?.tdsAlreadyDeducted !== undefined && options?.remainingPeriods && options.remainingPeriods > 1) {
      // In-year dynamic redistribution for salary revisions, LOPs, or mid-year adjustments
      const remainingLiability = Decimal.max(0, totalAnnualTdsDec.minus(new Decimal(options.tdsAlreadyDeducted)));
      monthlyTdsDec = remainingLiability.dividedBy(options.remainingPeriods).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    } else {
      monthlyTdsDec = totalAnnualTdsDec.dividedBy(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    }

    const statutoryAct = isFY2024 || isFY2025 ? "Income-tax Act, 1961" : "Income-tax Act, 2025";
    const salaryWithholdingSection = isFY2024 || isFY2025 ? "192" : "392";

    let rebateSection = isFY2024 || isFY2025 ? "Section 87A" : "Section 156(2)";
    if (!isResident) {
      rebateSection = "N/A (Ineligible Non-Resident)";
    } else if (rebateDec.isZero() && totalTaxableDec.greaterThan(rebateThresholdDec)) {
      rebateSection = isFY2024 || isFY2025 ? "Section 87A (Exceeded Threshold)" : "Section 156(2) (Exceeded Threshold)";
    }

    return {
      annualProjectedGross: projectedAnnualGross,
      taxRegime: "new" as const,
      isResident,
      standardDeduction,
      section80CDeduction: 0,
      section80DDeduction: 0,
      section24bDeduction: 0,
      hraExemption: 0,
      netTaxableIncome: totalTaxableIncome,
      annualTaxCalculated: rawTax,
      rebate87A: rebateDec.toNumber(), // Legacy alias / Section 87A
      section156Rebate: rebateDec.toNumber(), // Section 156(2)
      statutoryAct,
      salaryWithholdingSection,
      rebateSection,
      taxYear: tdsRule?.configJson?.taxYear || (isFY2024 ? "2024-2025" : (isFY2025 ? "2025-2026" : "2026-2027")),
      ruleVersion: (tdsRule as any)?.version || 1,
      netTaxAfterRebate: taxAfterRebateDec.toNumber(),
      cessAmount: cessDec.toNumber(),
      totalAnnualTds,
      monthlyTdsDeduction: monthlyTdsDec.toNumber(),
    };
  } else {
    // Old Tax Regime with dynamic configuration and fallback
    standardDeduction = Number(oldRuleConfig?.standardDeduction ?? 50000);
    const max80C = Number(oldRuleConfig?.section80CLimit ?? 150000);
    const max80D = Number(oldRuleConfig?.section80DLimit ?? 50000);
    const max24b = Number(oldRuleConfig?.section24bLimit ?? 200000);

    section80C = Math.min(max80C, Number(declarations?.section80C || 0));
    section80D = Math.min(max80D, Number(declarations?.section80D || 0));
    section24b = Math.min(max24b, Number(declarations?.homeLoanInterest || 0));

    // HRA calculation approximation (least of actual rent paid - 10% basic, 40% basic, HRA)
    const annualBasic = projectedAnnualGross * 0.5;
    // FIX-018: houseRentPaid on EmployeeTaxDeclaration is ANNUAL — avoid 12x over-multiplication
    const annualHra = projectedAnnualGross * 0.2;
    const rawRent = Number(declarations?.houseRentPaid || 0);
    const annualRentPaid = (declarations as any)?.houseRentIsMonthly ? rawRent * 12 : rawRent;
    if (annualRentPaid > 0) {
      const rentMinusBasic = Math.max(0, annualRentPaid - annualBasic * 0.1);
      hraExemption = Math.min(annualHra, rentMinusBasic, annualBasic * 0.4);
    }

    const totalOldDeductions = standardDeduction + section80C + section80D + section24b + hraExemption;
    const totalTaxableDec = Decimal.max(0, new Decimal(projectedAnnualGross).plus(otherIncome).plus(specialRateIncome).minus(totalOldDeductions));
    const totalTaxableIncome = totalTaxableDec.toNumber();

    let rawTaxDec = new Decimal(0);
    const oldCustomSlabs = oldRuleConfig?.slabs;

    if (Array.isArray(oldCustomSlabs) && oldCustomSlabs.length > 0) {
      let rem = totalTaxableDec;
      for (const slab of oldCustomSlabs) {
        if (rem.lessThanOrEqualTo(0)) break;
        const slabSpan = slab.max !== null && slab.max !== undefined
          ? new Decimal(slab.max).minus(slab.min)
          : new Decimal(Infinity);
        const taxableInSlab = Decimal.min(rem, slabSpan);
        if (taxableInSlab.greaterThan(0) && slab.rate > 0) {
          rawTaxDec = rawTaxDec.plus(taxableInSlab.times(slab.rate));
        }
        rem = Decimal.max(0, rem.minus(taxableInSlab));
      }
    } else {
      // Default Old Slabs: 0 - 2.5L: 0%, 2.5L - 5L: 5%, 5L - 10L: 20%, > 10L: 30%
      if (totalTaxableDec.greaterThan(1000000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(1000000).times(0.30))
          .plus(new Decimal(500000).times(0.20))
          .plus(new Decimal(250000).times(0.05));
      } else if (totalTaxableDec.greaterThan(500000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(500000).times(0.20))
          .plus(new Decimal(250000).times(0.05));
      } else if (totalTaxableDec.greaterThan(250000)) {
        rawTaxDec = rawTaxDec.plus(totalTaxableDec.minus(250000).times(0.05));
      }
    }

    rawTaxDec = rawTaxDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const rawTax = rawTaxDec.toNumber();
    let rebateDec = new Decimal(0);
    let taxAfterRebateDec = rawTaxDec;

    const oldRebateThreshold =
      oldRuleConfig?.section156RebateThreshold ||
      oldRuleConfig?.section87ARebateThreshold ||
      500000;
    const oldRebateThresholdDec = new Decimal(oldRebateThreshold);

    if (isResident) {
      if (totalTaxableDec.lessThanOrEqualTo(oldRebateThresholdDec)) {
        rebateDec = Decimal.min(12500, rawTaxDec);
        taxAfterRebateDec = Decimal.max(0, rawTaxDec.minus(rebateDec));
      }
    }

    const calcOldBaseTax = (inc: number): number => {
      const incDec = Decimal.max(0, new Decimal(inc));
      if (Array.isArray(oldCustomSlabs) && oldCustomSlabs.length > 0) {
        let rem = incDec;
        let t = new Decimal(0);
        for (const slab of oldCustomSlabs) {
          if (rem.lessThanOrEqualTo(0)) break;
          const slabSpan = slab.max !== null && slab.max !== undefined ? new Decimal(slab.max).minus(slab.min) : new Decimal(Infinity);
          const taxableInSlab = Decimal.min(rem, slabSpan);
          if (taxableInSlab.greaterThan(0) && slab.rate > 0) t = t.plus(taxableInSlab.times(slab.rate));
          rem = Decimal.max(0, rem.minus(taxableInSlab));
        }
        return t.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
      }
      let t = new Decimal(0);
      if (incDec.greaterThan(1000000)) t = incDec.minus(1000000).times(0.30).plus(112500);
      else if (incDec.greaterThan(500000)) t = incDec.minus(500000).times(0.20).plus(12500);
      else if (incDec.greaterThan(250000)) t = incDec.minus(250000).times(0.05);
      return t.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
    };

    // FIX-018: Apply CBDT surcharge (10%/15%/25%/37% in Old Regime) with marginal relief before 4% cess
    const surchargeRes = calculateSurchargeWithMarginalRelief(
      totalTaxableIncome,
      taxAfterRebateDec.toNumber(),
      "old",
      calcOldBaseTax
    );
    const taxPlusSurchargeDec = new Decimal(surchargeRes.taxPlusSurcharge);
    const cessRateDec = new Decimal(normalizeStatutoryRate(tdsRule?.configJson?.cessRate, 0.04, 0.25));
    const cessDec = taxPlusSurchargeDec.times(cessRateDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalAnnualTdsDec = taxPlusSurchargeDec.plus(cessDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const totalAnnualTds = totalAnnualTdsDec.toNumber();

    let monthlyTdsDec: Decimal;
    const isFinal = Boolean(options?.isFinalPeriod || (options?.remainingPeriods !== undefined && options.remainingPeriods === 1));

    if (options?.tdsAlreadyDeducted !== undefined && isFinal) {
      monthlyTdsDec = Decimal.max(0, totalAnnualTdsDec.minus(new Decimal(options.tdsAlreadyDeducted)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP));
    } else if (options?.redistributeRemaining && options?.tdsAlreadyDeducted !== undefined && options?.remainingPeriods && options.remainingPeriods > 1) {
      const remainingLiability = Decimal.max(0, totalAnnualTdsDec.minus(new Decimal(options.tdsAlreadyDeducted)));
      monthlyTdsDec = remainingLiability.dividedBy(options.remainingPeriods).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    } else {
      monthlyTdsDec = totalAnnualTdsDec.dividedBy(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    }

    const statutoryAct = isFY2024 || isFY2025 ? "Income-tax Act, 1961" : "Income-tax Act, 2025 (Transitional) / Income-tax Act, 1961";
    const salaryWithholdingSection = isFY2024 || isFY2025 ? "192" : "392 (192)";

    let rebateSection = isFY2024 || isFY2025 ? "Section 87A" : "Section 156(1)";
    if (!isResident) {
      rebateSection = "N/A (Ineligible Non-Resident)";
    } else if (rebateDec.isZero() && totalTaxableDec.greaterThan(oldRebateThresholdDec)) {
      rebateSection = isFY2024 || isFY2025 ? "Section 87A (Exceeded Threshold)" : "Section 156(1) (Exceeded Threshold)";
    }

    return {
      annualProjectedGross: projectedAnnualGross,
      taxRegime: "old" as const,
      isResident,
      standardDeduction,
      section80CDeduction: section80C,
      section80DDeduction: section80D,
      section24bDeduction: section24b,
      hraExemption,
      netTaxableIncome: totalTaxableIncome,
      annualTaxCalculated: rawTax,
      rebate87A: rebateDec.toNumber(),
      section156Rebate: rebateDec.toNumber(),
      statutoryAct,
      salaryWithholdingSection,
      rebateSection,
      taxYear: tdsRule?.configJson?.taxYear || (isFY2024 ? "2024-2025" : (isFY2025 ? "2025-2026" : "2026-2027")),
      ruleVersion: (tdsRule as any)?.version || 1,
      netTaxAfterRebate: taxAfterRebateDec.toNumber(),
      cessAmount: cessDec.toNumber(),
      totalAnnualTds,
      monthlyTdsDeduction: monthlyTdsDec.toNumber(),
    };
  }
}

// -------------------------------------------------------------
// 4. FULL COMPREHENSIVE PAYROLL CALCULATOR
// -------------------------------------------------------------
export function computeEmployeePayrollBreakdown(
  employee: EmployeePayrollContext,
  attendance: AttendanceContext,
  options?: {
    structureComponents?: Array<{
      code: string;
      name: string;
      type?: "earning" | "deduction" | "reimbursement" | string;
      calculationType?: string;
      value?: number;
      monthlyAmount?: number;
      formula?: string;
      isTaxable?: boolean;
      isStatutory?: boolean;
      isActive?: boolean;
    }>;
    reimbursements?: number;
    declarations?: Partial<TaxDeclarationContext>;
    statutoryRules?: StatutoryRuleRecord[];
    periodMonth?: number;
    periodYear?: number;
    currency?: string;
    currencySymbol?: string;
    tdsAlreadyDeducted?: number;
    priorGrossEarned?: number;
    isFinalPeriod?: boolean;
    remainingPeriods?: number;
    redistributeRemaining?: boolean;
    employmentMonthsInFy?: number;
    leaveEncashment?: number;
    encashmentDays?: number;
    pfWageBasis?: "STATUTORY_CAPPED" | "CONTRACT_GROSS";
    allowContractGrossPf?: boolean;
    wasEsiEligibleAtCycleStart?: boolean;
    overtimeAmount?: number;
    arrears?: number;
    customAllowances?: {
      basic?: number;
      hra?: number;
      special?: number;
      bonus?: number;
      conveyance?: number;
      medical?: number;
      other?: number;
    };
  }
): SalaryBreakdownResult {
  const proration = attendance.prorationFactor;
  // Dynamic base monthly compensation resolution - never silently fabricate ₹35,000!
  const baseMonthlyCtc = Number(employee.baseMonthlyCtc ?? (employee as any).salary ?? 0);
  const validationErrors: string[] = [];
  if (baseMonthlyCtc < 0) {
    console.warn(`[PayrollEngine] Warning: Negative baseMonthlyCtc (${baseMonthlyCtc}) for employee ${employee.id || (employee as any).employeeCode}`);
    validationErrors.push("Negative base monthly CTC");
  } else if (baseMonthlyCtc === 0 && (!options?.structureComponents || options.structureComponents.length === 0)) {
    console.warn(`[PayrollEngine] Warning: Zero baseMonthlyCtc for employee ${employee.id || (employee as any).employeeCode}`);
    validationErrors.push("Zero or missing base monthly CTC");
  }
  const reimbursements = Number(options?.reimbursements || 0);
  const leaveEncashment = Number(options?.leaveEncashment || 0);
  const overtime = Number(options?.overtimeAmount || 0);
  const arrears = Number(options?.arrears || 0);
  const periodMonth = options?.periodMonth || new Date().getMonth() + 1;
  const currency = options?.currency || "INR";
  const currencySymbol = options?.currencySymbol || "₹";

  const salaryGrossProrated = Math.round(baseMonthlyCtc * proration * 100) / 100;

  // Earnings component allocation
  let basicSalary = 0;
  let hra = 0;
  let specialAllowance = 0;
  let statutoryBonus = 0;
  let conveyance = 0;
  let medical = 0;
  let otherAllowance = 0;
  const earningsItemized: Array<{ code: string; name: string; amount: number; isTaxable: boolean }> = [];

  const activeStructureComponents = Array.isArray(options?.structureComponents)
    ? options.structureComponents.filter((c) => c.isActive !== false)
    : [];

  if (activeStructureComponents.length > 0) {
    // 1. Dynamic structure components evaluation (supports fixed, fixed_amount, percentage_of_ctc, percentage_of_basic/percentage, percentage_of_gross)
    const earningComponents = activeStructureComponents.filter(
      (c) => !c.type || c.type.toLowerCase() === "earning"
    );

    const normalizeEngineCalc = (raw?: string | null) => {
      const v = String(raw || "fixed").toLowerCase().trim();
      if (v === "fixed_amount" || v === "fixed" || v === "flat") return "fixed";
      if (v === "percentage_of_ctc" || v === "pct_ctc") return "percentage_of_ctc";
      if (v === "percentage_of_gross" || v === "pct_gross") return "percentage_of_gross";
      if (v === "percentage_of_basic" || v === "percentage" || v === "pct") return "percentage_of_basic";
      return "fixed";
    };

    const isBasicComp = (c: { code?: string; name?: string }) => {
      const code = String(c.code || "").toUpperCase();
      const name = String(c.name || "").trim().toLowerCase();
      return code === "BASIC" || code === "BASIC_SALARY" || name === "basic" || name === "basic salary";
    };

    const hasExplicitBasic = earningComponents.some(isBasicComp);
    if (!hasExplicitBasic && baseMonthlyCtc > 0) {
      basicSalary = Math.round(baseMonthlyCtc * proration * 100) / 100;
      earningsItemized.push({
        code: "BASIC",
        name: "Basic Salary",
        amount: basicSalary,
        isTaxable: true,
      });
    }

    // Pass 1: fixed amounts and percentage_of_ctc
    for (const comp of earningComponents) {
      const calcType = normalizeEngineCalc(comp.calculationType);
      if (calcType === "percentage_of_basic" || calcType === "percentage_of_gross") continue;
      const code = (comp.code || "EARNING").toUpperCase();
      const val = Number(comp.value ?? comp.monthlyAmount ?? 0);
      let nominal = 0;
      if (calcType === "percentage_of_ctc") {
        nominal = Math.round(baseMonthlyCtc * (val / 100) * 100) / 100;
      } else {
        nominal = val;
      }

      const earned = Math.round(nominal * proration * 100) / 100;
      if (isBasicComp(comp)) basicSalary = earned;
      else if (code === "HRA") hra = earned;
      else if (code === "SPECIAL" || code === "SPECIAL_ALLOWANCE") specialAllowance = earned;
      else if (code === "BONUS" || code === "STATUTORY_BONUS") statutoryBonus = earned;
      else if (code === "CONVEYANCE" || code === "CONV") conveyance = earned;
      else if (code === "MEDICAL" || code === "MED") medical = earned;
      else otherAllowance = Math.round((otherAllowance + earned) * 100) / 100;

      earningsItemized.push({
        code,
        name: comp.name || code,
        amount: earned,
        isTaxable: comp.isTaxable !== false,
      });
    }

    // Pass 2: percentage_of_basic (and legacy "percentage")
    for (const comp of earningComponents) {
      if (normalizeEngineCalc(comp.calculationType) !== "percentage_of_basic") continue;
      const code = (comp.code || "EARNING").toUpperCase();
      const val = Number(comp.value ?? comp.monthlyAmount ?? 0);
      const earned = Math.round(basicSalary * (val / 100) * 100) / 100;
      if (code === "HRA") hra = earned;
      else if (code === "SPECIAL" || code === "SPECIAL_ALLOWANCE") specialAllowance = earned;
      else if (code === "BONUS" || code === "STATUTORY_BONUS") statutoryBonus = earned;
      else if (code === "CONVEYANCE" || code === "CONV") conveyance = earned;
      else if (code === "MEDICAL" || code === "MED") medical = earned;
      else otherAllowance = Math.round((otherAllowance + earned) * 100) / 100;

      earningsItemized.push({
        code,
        name: comp.name || code,
        amount: earned,
        isTaxable: comp.isTaxable !== false,
      });
    }

    // Pass 3: percentage_of_gross
    const preGrossBase = basicSalary + hra + specialAllowance + statutoryBonus + conveyance + medical + otherAllowance;
    for (const comp of earningComponents) {
      if (normalizeEngineCalc(comp.calculationType) !== "percentage_of_gross") continue;
      const code = (comp.code || "EARNING").toUpperCase();
      const val = Number(comp.value ?? comp.monthlyAmount ?? 0);
      const earned = Math.round(preGrossBase * (val / 100) * 100) / 100;
      if (code === "BONUS" || code === "STATUTORY_BONUS") statutoryBonus = earned;
      else otherAllowance = Math.round((otherAllowance + earned) * 100) / 100;

      earningsItemized.push({
        code,
        name: comp.name || code,
        amount: earned,
        isTaxable: comp.isTaxable !== false,
      });
    }
  } else if (options?.customAllowances) {
    // Explicit custom component assignment
    if (options.customAllowances.basic !== undefined) basicSalary = Math.round(options.customAllowances.basic * proration * 100) / 100;
    if (options.customAllowances.hra !== undefined) hra = Math.round(options.customAllowances.hra * proration * 100) / 100;
    if (options.customAllowances.special !== undefined) specialAllowance = Math.round(options.customAllowances.special * proration * 100) / 100;
    if (options.customAllowances.bonus !== undefined) statutoryBonus = Math.round(options.customAllowances.bonus * proration * 100) / 100;
    if (options.customAllowances.conveyance !== undefined) conveyance = Math.round(options.customAllowances.conveyance * proration * 100) / 100;
    if (options.customAllowances.medical !== undefined) medical = Math.round(options.customAllowances.medical * proration * 100) / 100;
    if (options.customAllowances.other !== undefined) otherAllowance = Math.round(options.customAllowances.other * proration * 100) / 100;

    earningsItemized.push(
      { code: "BASIC", name: "Basic Salary", amount: basicSalary, isTaxable: true },
      { code: "HRA", name: "House Rent Allowance", amount: hra, isTaxable: true },
      { code: "SPECIAL", name: "Special Allowance", amount: specialAllowance, isTaxable: true }
    );
    if (statutoryBonus > 0) earningsItemized.push({ code: "BONUS", name: "Statutory Bonus", amount: statutoryBonus, isTaxable: true });
    if (conveyance > 0) earningsItemized.push({ code: "CONVEYANCE", name: "Conveyance Allowance", amount: conveyance, isTaxable: false });
    if (medical > 0) earningsItemized.push({ code: "MEDICAL", name: "Medical Allowance", amount: medical, isTaxable: false });
    if (otherAllowance > 0) earningsItemized.push({ code: "OTHER_ALLOW", name: "Supplementary Perks", amount: otherAllowance, isTaxable: true });
  } else {
    // Default standard allocation (50-20-15-5-5-5) when total CTC is provided without custom template
    basicSalary = Math.round(salaryGrossProrated * 0.50 * 100) / 100;
    hra = Math.round(salaryGrossProrated * 0.20 * 100) / 100;
    specialAllowance = Math.round(salaryGrossProrated * 0.15 * 100) / 100;
    conveyance = Math.round(salaryGrossProrated * 0.05 * 100) / 100;
    medical = Math.round(salaryGrossProrated * 0.05 * 100) / 100;
    otherAllowance = Math.max(0, Math.round((salaryGrossProrated - (basicSalary + hra + specialAllowance + conveyance + medical)) * 100) / 100);

    earningsItemized.push(
      { code: "BASIC", name: "Basic Salary", amount: basicSalary, isTaxable: true },
      { code: "HRA", name: "House Rent Allowance", amount: hra, isTaxable: true },
      { code: "SPECIAL", name: "Special Allowance", amount: specialAllowance, isTaxable: true },
      { code: "CONVEYANCE", name: "Conveyance Allowance", amount: conveyance, isTaxable: false },
      { code: "MEDICAL", name: "Medical Allowance", amount: medical, isTaxable: false },
      { code: "OTHER_ALLOW", name: "Supplementary Perks", amount: otherAllowance, isTaxable: true }
    );
  }

  if (overtime > 0) earningsItemized.push({ code: "OVERTIME", name: "Overtime Wages", amount: overtime, isTaxable: true });
  if (arrears > 0) earningsItemized.push({ code: "ARREARS", name: "Salary Arrears", amount: arrears, isTaxable: true });
  if (reimbursements > 0) earningsItemized.push({ code: "REIMBURSEMENT", name: "Approved Expense Reimbursements", amount: reimbursements, isTaxable: false });
  if (leaveEncashment > 0) earningsItemized.push({ code: "LEAVE_ENCASH", name: "Approved Leave Encashment", amount: leaveEncashment, isTaxable: true });

  const totalEarnedGross = Math.round(
    (basicSalary + hra + specialAllowance + statutoryBonus + conveyance + medical + otherAllowance + overtime + arrears + reimbursements + leaveEncashment) * 100
  ) / 100;

  // Non-taxable expense reimbursements are not wages under EPF/ESIC/PT/LWF/TDS
  const statutoryWages = Math.round((totalEarnedGross - reimbursements) * 100) / 100;

  // Code on Wages, 2019 s.2(y): 50% Wage Definition Rule (in force 21 Nov 2025)
  const excludedAllowancesForWageRule = Math.max(
    0,
    Math.round((hra + specialAllowance + statutoryBonus + conveyance + medical + otherAllowance + overtime) * 100) / 100
  );
  const labourCodeCompliance = calculateCodeOnWagesBase({
    basicSalary,
    excludedAllowances: excludedAllowancesForWageRule,
    employmentType: employee.employmentType,
  });
  const epfAndGratuityWageBase = labourCodeCompliance.computedStatutoryWages > 0
    ? labourCodeCompliance.computedStatutoryWages
    : basicSalary;

  // Statutory Calculations with dynamic rule resolution with dynamic rule resolution
  const epfRule = options?.statutoryRules?.find(
    (r) => r.ruleType === "EPF" && (r.isActive !== false)
  );
  const esiRule = options?.statutoryRules?.find(
    (r) => r.ruleType === "ESI" && (r.isActive !== false)
  );
  const gratuityRule = options?.statutoryRules?.find(
    (r) => r.ruleType === "GRATUITY" && (r.isActive !== false)
  );

  const pfCalc = employee.pfEligible !== false
    ? calculateStatutoryEPF(epfAndGratuityWageBase, true, epfRule, {
        pfWageBasis: options?.pfWageBasis ?? (employee as any).pfWageBasis,
        grossWages: statutoryWages,
        allowContractGross: options?.allowContractGrossPf ?? (employee as any).allowContractGrossPf,
      })
    : { employeePf: 0, epfEmployer: 0, eps: 0, edli: 0, adminCharges: 0, totalEmployerCost: 0, ruleVersion: 1, ruleId: undefined, statutoryCeiling: 15000, employeeRate: 0.12 };

  const esiCalc = employee.esiEligible !== false
    ? calculateStatutoryESI(statutoryWages, Boolean((employee as any).isDisability), esiRule, {
        wasEligibleAtCycleStart: options?.wasEsiEligibleAtCycleStart,
      })
    : { isEligible: false, employeeEsi: 0, employerEsi: 0, totalCost: 0, ruleVersion: 1, ruleId: undefined, wageCeiling: 21000, employeeRate: 0.0075, employerRate: 0.0325 };

  const ptAmount = employee.ptEligible !== false && attendance.payableDays > 0
    ? calculateProfessionalTax(statutoryWages, employee.state || "MH", periodMonth, options?.statutoryRules, { gender: employee.gender })
    : 0;

  const lwfCalc = (employee as any).lwfEligible !== false && attendance.payableDays > 0
    ? calculateLabourWelfareFund(statutoryWages, employee.state || "MH", periodMonth, options?.statutoryRules)
    : { isApplicable: false, employeeLwf: 0, employerLwf: 0, totalLwf: 0, ruleVersion: 1, isDeductionMonth: false };

  const gratuityCalc = calculateGratuityAccrual(epfAndGratuityWageBase, gratuityRule);

  // Tax Withholding (TDS) Calculation
  // Annualization logic:
  // 1. If priorGrossEarned is provided (authoritative YTD gross from prior completed payslips):
  //    annualProjectedGross = priorGrossEarned + totalEarnedGross + (baseMonthlyCtc * futurePeriods)
  // 2. If employmentMonthsInFy is provided (mid-year joiner or exit):
  //    annualProjectedGross = (annualCtc * activeMonths / 12) or (baseMonthlyCtc * activeMonths)
  // 3. If exact annualCtc is specified on the employee profile:
  //    annualProjectedGross = Number(employee.annualCtc)
  // 4. Otherwise project 12 months from earned gross
  let annualProjectedGross: number;
  if (options?.priorGrossEarned !== undefined) {
    const futurePeriods = Math.max(0, (options.remainingPeriods ?? 1) - 1);
    annualProjectedGross = new Decimal(options.priorGrossEarned)
      .plus(statutoryWages)
      .plus(new Decimal(baseMonthlyCtc).times(futurePeriods))
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toNumber();
  } else if (options?.employmentMonthsInFy !== undefined) {
    const activeMonths = Math.max(1, Math.min(12, options.employmentMonthsInFy));
    if (employee.annualCtc) {
      annualProjectedGross = new Decimal(employee.annualCtc).times(activeMonths).dividedBy(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
    } else {
      annualProjectedGross = new Decimal(baseMonthlyCtc).times(activeMonths).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
    }
  } else if (employee.annualCtc) {
    annualProjectedGross = Number(employee.annualCtc);
  } else {
    annualProjectedGross = new Decimal(statutoryWages).times(12).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  }

  const taxResult = employee.tdsEligible !== false
    ? calculateAnnualTDS(
        annualProjectedGross,
        (employee.taxRegime as any) || "new",
        options?.declarations,
        {
          isResident: employee.isResident !== false,
          statutoryRules: options?.statutoryRules,
          periodMonth,
          periodYear: options?.periodYear,
          tdsAlreadyDeducted: options?.tdsAlreadyDeducted,
          isFinalPeriod: options?.isFinalPeriod,
          remainingPeriods: options?.remainingPeriods,
          redistributeRemaining: options?.redistributeRemaining,
        }
      )
    : calculateAnnualTDS(annualProjectedGross, "new", undefined, { isResident: true });

  const monthlyTds = employee.tdsEligible !== false ? taxResult.monthlyTdsDeduction : 0;

  // Evaluate custom non-statutory deduction components from salary structure / employee assignment
  const STATUTORY_DED_CODES = new Set(["PF", "EPF", "PF_EE", "ESI", "ESIC", "ESI_EE", "PT", "PROF_TAX", "TDS", "LWF"]);
  let otherDeductions = 0;
  const customDeductionItems: Array<{ code: string; name: string; amount: number; isStatutory: boolean }> = [];

  for (const comp of activeStructureComponents) {
    if (String(comp.type || "").toLowerCase() !== "deduction") continue;
    const code = String(comp.code || "CUSTOM_DED").toUpperCase();
    // Avoid double-deducting core statutory items already computed above
    if (comp.isStatutory && STATUTORY_DED_CODES.has(code)) continue;
    if (STATUTORY_DED_CODES.has(code)) continue;

    const rawCalc = String(comp.calculationType || "fixed").toLowerCase().trim();
    const val = Number(comp.value ?? comp.monthlyAmount ?? 0);
    let dedAmt = 0;
    if (rawCalc === "percentage_of_ctc" || rawCalc === "pct_ctc") {
      dedAmt = Math.round(baseMonthlyCtc * (val / 100) * 100) / 100;
    } else if (rawCalc === "percentage_of_gross" || rawCalc === "pct_gross") {
      dedAmt = Math.round(totalEarnedGross * (val / 100) * 100) / 100;
    } else if (rawCalc === "percentage_of_basic" || rawCalc === "percentage" || rawCalc === "pct") {
      dedAmt = Math.round(basicSalary * (val / 100) * 100) / 100;
    } else {
      dedAmt = Math.round(val * 100) / 100;
    }
    if (dedAmt > 0) {
      otherDeductions = Math.round((otherDeductions + dedAmt) * 100) / 100;
      customDeductionItems.push({
        code,
        name: comp.name || code,
        amount: dedAmt,
        isStatutory: Boolean(comp.isStatutory),
      });
    }
  }

  const totalDeductions = Math.round(
    (pfCalc.employeePf + esiCalc.employeeEsi + ptAmount + lwfCalc.employeeLwf + monthlyTds + otherDeductions) * 100
  ) / 100;
  const netPay = Math.max(0, Math.round((totalEarnedGross - totalDeductions) * 100) / 100);

  const deductionsItemized = [
    { code: "PF", name: `Provident Fund (Employee ${Math.round((pfCalc.employeeRate ?? 0.12) * 100)}%)`, amount: pfCalc.employeePf, isStatutory: true },
    { code: "ESI", name: `Employee State Insurance (${((esiCalc.employeeRate ?? 0.0075) * 100).toFixed(2)}%)`, amount: esiCalc.employeeEsi, isStatutory: true },
    { code: "PT", name: "Professional Tax", amount: ptAmount, isStatutory: true },
    ...(lwfCalc.employeeLwf > 0 ? [{ code: "LWF", name: "Labour Welfare Fund (Employee)", amount: lwfCalc.employeeLwf, isStatutory: true }] : []),
    { code: "TDS", name: "Income Tax (Section 392 TDS)", amount: monthlyTds, isStatutory: true },
    ...customDeductionItems,
  ];

  const calculatedValues: Record<string, any> = {
    BASIC_EARNED: basicSalary,
    HRA_EARNED: hra,
    SPECIAL_EARNED: specialAllowance,
    BONUS_EARNED: statutoryBonus,
    CONVEYANCE_EARNED: conveyance,
    MEDICAL_EARNED: medical,
    OTHER_EARNED: otherAllowance,
    OVERTIME_EARNED: overtime,
    ARREARS_EARNED: arrears,
    GROSS_EARNED: totalEarnedGross,
    EPF_EE: pfCalc.employeePf,
    ESIC_EE: esiCalc.employeeEsi,
    PT: ptAmount,
    LWF_EE: lwfCalc.employeeLwf,
    TDS: monthlyTds,
    OTHER_DEDUCTIONS: otherDeductions,
    TOTAL_DEDUCTIONS: totalDeductions,
    NET_PAY: netPay,
    EPF_ER: pfCalc.epfEmployer,
    EPS_ER: pfCalc.eps,
    EDLI: pfCalc.edli,
    PF_ADMIN: pfCalc.adminCharges,
    ESIC_ER: esiCalc.employerEsi,
    LWF_ER: lwfCalc.employerLwf,
  };
  for (const item of earningsItemized) {
    if (item.code && calculatedValues[item.code] === undefined) {
      calculatedValues[item.code] = item.amount;
    }
  }
  for (const item of customDeductionItems) {
    if (item.code && calculatedValues[item.code] === undefined) {
      calculatedValues[item.code] = item.amount;
    }
  }

  return {
    baseMonthlyCtc,
    prorationFactor: Math.round(proration * 100) / 100,
    totalWorkingDays: attendance.totalWorkingDays,
    payableDays: attendance.payableDays,
    lossOfPayDays: attendance.lossOfPayDays,
    presentDays: attendance.presentDays,
    halfDays: attendance.halfDays,
    approvedLeaveDays: attendance.approvedLeaveDays,
    earnings: {
      basicSalary,
      hra,
      specialAllowance,
      statutoryBonus,
      conveyance,
      medical,
      otherAllowance,
      reimbursements,
      totalGross: totalEarnedGross,
      itemized: earningsItemized,
    },
    deductions: {
      providentFund: pfCalc.employeePf,
      pfEmployerMatch: pfCalc.epfEmployer,
      esi: esiCalc.employeeEsi,
      esiEmployerMatch: esiCalc.employerEsi,
      professionalTax: ptAmount,
      lwf: lwfCalc.employeeLwf,
      tds: monthlyTds,
      otherDeductions,
      totalDeductions,
      itemized: deductionsItemized,
    },
    employerContributions: {
      epf: pfCalc.epfEmployer,
      eps: pfCalc.eps,
      edli: pfCalc.edli,
      adminCharges: pfCalc.adminCharges,
      esiEmployer: esiCalc.employerEsi,
      lwfEmployer: lwfCalc.employerLwf,
      gratuityAccrual: gratuityCalc.monthlyAccrual,
      totalEmployerCost: Math.round((pfCalc.totalEmployerCost + esiCalc.employerEsi + lwfCalc.employerLwf + gratuityCalc.monthlyAccrual) * 100) / 100,
    },
    taxation: taxResult,
    statutoryManifest: {
      epf: { ruleId: pfCalc.ruleId, version: pfCalc.ruleVersion, ruleType: "EPF", statutoryCeiling: pfCalc.statutoryCeiling, employeeRate: pfCalc.employeeRate },
      esi: { ruleId: esiCalc.ruleId, version: esiCalc.ruleVersion, ruleType: "ESI", wageCeiling: esiCalc.wageCeiling, employeeRate: esiCalc.employeeRate, isEligible: esiCalc.isEligible },
      pt: { stateCode: employee.state || "MH", amount: ptAmount },
      lwf: { ruleId: lwfCalc.ruleId, version: lwfCalc.ruleVersion, ruleType: "LWF", stateCode: employee.state || "MH", employeeContribution: lwfCalc.employeeLwf, employerContribution: lwfCalc.employerLwf, isDeductionMonth: Boolean(lwfCalc.isDeductionMonth) },
      gratuity: { ruleId: gratuityCalc.ruleId, version: gratuityCalc.ruleVersion, ruleType: "GRATUITY", monthlyAccrual: gratuityCalc.monthlyAccrual, statutoryMaxCap: gratuityCalc.statutoryMaxCap },
      labourCodes: labourCodeCompliance,
      tds: { ruleId: (taxResult as any)?.ruleId, version: taxResult.ruleVersion || 1, ruleType: (taxResult as any)?.statutoryAct || "TDS_ITA2025", taxYear: taxResult.taxYear, standardDeduction: taxResult.standardDeduction, regime: taxResult.taxRegime },
    },
    calculatedValues,
    labourCodeCompliance,
    netPay,
    currency,
    currencySymbol,
    validationErrors: validationErrors.length > 0 ? validationErrors : undefined,
  };
}

// -------------------------------------------------------------
// 5. SALARY VERSIONING & LEAVE ENCASHMENT HELPERS (P2)
// -------------------------------------------------------------
import { rawPrisma } from "../prisma";

export async function resolveEffectiveSalaryAssignment(
  tenantId: string,
  employeeId: string,
  targetDate: Date | string = new Date()
): Promise<{ baseMonthlyCtc: number; annualCtc: number; isVersioned: boolean; assignmentId?: string }> {
  const target = new Date(targetDate);
  try {
    const assignment = await (rawPrisma as any).employeeSalaryAssignment.findFirst({
      where: {
        tenantId,
        employeeId,
        effectiveFrom: { lte: target },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: target } }],
      },
      orderBy: { effectiveFrom: "desc" },
    });

    if (assignment) {
      return {
        baseMonthlyCtc: Number(assignment.ctcMonthly),
        annualCtc: Number(assignment.ctcAnnual),
        isVersioned: true,
        assignmentId: assignment.id,
      };
    }
  } catch (err: any) {
    console.warn("[PayrollEngine] employeeSalaryAssignment resolution non-fatal:", err?.message);
  }

  // Fallback to static Employee.salary
  try {
    const emp = await (rawPrisma as any).employee.findFirst({
      where: { id: employeeId, tenantId },
      select: { salary: true },
    });
    const monthly = Number(emp?.salary ?? 0);
    return {
      baseMonthlyCtc: monthly,
      annualCtc: monthly * 12,
      isVersioned: false,
    };
  } catch {
    return { baseMonthlyCtc: 0, annualCtc: 0, isVersioned: false };
  }
}

export async function queryAndApplyLeaveEncashments(
  tenantId: string,
  employeeId: string,
  basicSalary: number
): Promise<{ totalEncashmentAmount: number; totalEncashmentDays: number; encashmentIds: string[] }> {
  try {
    const pendingRequests = await (rawPrisma as any).leaveEncashmentRequest.findMany({
      where: {
        tenantId,
        employeeId,
        status: "APPROVED",
        payrollRef: null,
      },
    });

    if (!pendingRequests || pendingRequests.length === 0) {
      return { totalEncashmentAmount: 0, totalEncashmentDays: 0, encashmentIds: [] };
    }

    let totalDays = 0;
    const encashmentIds: string[] = [];

    for (const req of pendingRequests) {
      totalDays += Number(req.days);
      encashmentIds.push(req.id);
    }

    // Encashment formula = Days * (Basic / 30)
    const dailyWage = basicSalary / 30;
    const totalAmount = Math.round(totalDays * dailyWage * 100) / 100;

    return {
      totalEncashmentAmount: totalAmount,
      totalEncashmentDays: totalDays,
      encashmentIds,
    };
  } catch (err: any) {
    console.warn("[PayrollEngine] leaveEncashment lookup non-fatal:", err?.message);
    return { totalEncashmentAmount: 0, totalEncashmentDays: 0, encashmentIds: [] };
  }
}

export async function markLeaveEncashmentsPaid(
  encashmentIds: string[],
  payrollRef: string
): Promise<number> {
  if (!encashmentIds || encashmentIds.length === 0) return 0;
  try {
    const res = await (rawPrisma as any).leaveEncashmentRequest.updateMany({
      where: { id: { in: encashmentIds } },
      data: { payrollRef },
    });
    return res.count;
  } catch (err: any) {
    console.warn("[PayrollEngine] markLeaveEncashmentsPaid non-fatal:", err?.message);
    return 0;
  }
}

/**
 * Wave 1 A2 Auto-Arrears Hook: Queries pending PayrollArrearEntry records for an employee
 * so Payroll Runs automatically include retroactive salary-revision arrears in monthly gross.
 */
export async function queryAndApplyPendingArrears(
  tenantId: string,
  employeeId: string
): Promise<{ totalArrearAmount: number; arrearIds: string[] }> {
  try {
    const entries = await (rawPrisma as any).payrollArrearEntry.findMany({
      where: {
        tenantId,
        employeeId,
        status: "pending",
      },
      select: { id: true, totalArrearAmount: true },
    });
    if (!entries || entries.length === 0) {
      return { totalArrearAmount: 0, arrearIds: [] };
    }
    const totalArrearAmount = Math.round(
      entries.reduce((s: number, e: any) => s + Number(e.totalArrearAmount || 0), 0) * 100
    ) / 100;
    return {
      totalArrearAmount,
      arrearIds: entries.map((e: any) => e.id),
    };
  } catch (err: any) {
    console.warn("[PayrollEngine] queryAndApplyPendingArrears non-fatal:", err?.message);
    return { totalArrearAmount: 0, arrearIds: [] };
  }
}

export async function markArrearsPaid(
  arrearIds: string[],
  payrollRunId: string
): Promise<number> {
  if (!arrearIds || arrearIds.length === 0) return 0;
  try {
    const res = await (rawPrisma as any).payrollArrearEntry.updateMany({
      where: { id: { in: arrearIds } },
      data: { status: "paid", payrollRunId, paidAt: new Date() },
    });
    return res.count;
  } catch (err: any) {
    console.warn("[PayrollEngine] markArrearsPaid non-fatal:", err?.message);
    return 0;
  }
}
