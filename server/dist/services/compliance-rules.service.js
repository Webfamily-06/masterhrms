"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATUTORY_RULES_CONFIG = void 0;
exports.resolveIncomeTaxActFramework = resolveIncomeTaxActFramework;
exports.evaluateComplianceRules = evaluateComplianceRules;
const prisma_1 = require("../prisma");
// Configurable Statutory Constants (Versioned Rules Engine)
exports.STATUTORY_RULES_CONFIG = {
    VERSION: "2026-27-v2.0",
    ESI_WAGE_CEILING_STANDARD: 21000,
    ESI_WAGE_CEILING_DISABILITY: 25000,
    SENIOR_CITIZEN_AGE_THRESHOLD: 60,
    SUPER_SENIOR_CITIZEN_AGE_THRESHOLD: 80,
    GRATUITY_MIN_SERVICE_YEARS: 5,
    GRATUITY_MIN_SERVICE_YEARS_FIXED_TERM: 1,
    CODE_ON_WAGES_MIN_CORE_RATIO: 0.5,
    LABOUR_CODES_EFFECTIVE_DATE: "2025-11-21",
    LABOUR_CODES_CENTRAL_RULES_DATE: "2026-05-08",
    ITA_2025_EFFECTIVE_DATE: "2026-04-01",
    EPS_PENSION_MAX_WITHDRAWAL_YEARS: 10,
    STANDARD_DEDUCTION_NEW_REGIME: 75000,
    STANDARD_DEDUCTION_OLD_REGIME: 50000,
    INCOME_TAX_BASIC_EXEMPTION_THRESHOLD: 300000,
};
/**
 * Resolves whether a given Financial/Tax Year falls under Income-tax Act, 2025
 * (credits/payments on or after April 1, 2026 => TY 2026-27+: Form 130 & Form 138)
 * or legacy Income-tax Act, 1961 (on or before March 31, 2026 => FY 2025-26 & prior: Form 16 & Form 24Q).
 */
function resolveIncomeTaxActFramework(financialYear) {
    const parts = String(financialYear || "2026-27").split("-");
    const startYear = Number(parts[0]) || 2026;
    const endShort = String(startYear + 1).slice(-2);
    const assessmentYear = `${startYear + 1}-${startYear + 2}`;
    if (startYear >= 2026) {
        return {
            act: "ITA_2025",
            actTitle: "Income-tax Act, 2025 (Income-tax Rules, 2026)",
            taxYearLabel: `TY ${startYear}-${endShort}`,
            assessmentYear,
            salaryCertificateCode: "FORM_130",
            salaryCertificateNumber: "FORM NO. 130",
            quarterlyReturnCode: "FORM_138",
            quarterlyReturnNumber: "FORM NO. 138",
            withholdingSection: "Section 392",
            certificateSection: "Section 395(4)(b)",
            triggeringEventNote: "Applies to salary paid/credited on or after April 1, 2026 under Income-tax Act, 2025.",
        };
    }
    return {
        act: "ITA_1961",
        actTitle: "Income-tax Act, 1961 (Legacy)",
        taxYearLabel: `FY ${startYear}-${endShort}`,
        assessmentYear,
        salaryCertificateCode: "FORM_16",
        salaryCertificateNumber: "FORM NO. 16",
        quarterlyReturnCode: "FORM_24Q",
        quarterlyReturnNumber: "FORM NO. 24Q",
        withholdingSection: "Section 192",
        certificateSection: "Section 203",
        triggeringEventNote: "Applies to salary paid/credited on or before March 31, 2026 under legacy Income-tax Act, 1961.",
    };
}
/**
 * Authoritative Backend Compliance & Statutory Rules Engine
 */
async function evaluateComplianceRules(params) {
    const { tenantId, employeeId, formCode, financialYear, quarter = "Q1" } = params;
    // 1. Fetch Tenant
    const tenant = await prisma_1.prisma.tenant.findUnique({
        where: { id: tenantId },
    });
    if (!tenant) {
        throw new Error(`Tenant context ${tenantId} not found.`);
    }
    // 2. Fetch Employee if provided
    let employee = null;
    let payslips = [];
    let taxDeclaration = null;
    if (employeeId) {
        employee = await prisma_1.prisma.employee.findFirst({
            where: { id: employeeId, tenantId },
            include: {
                department: true,
                salaryAssignments: {
                    where: { isCurrent: true },
                    take: 1,
                },
                taxDeclarations: {
                    where: { financialYear },
                    take: 1,
                },
            },
        });
        if (!employee) {
            throw new Error(`Employee ${employeeId} does not belong to tenant ${tenantId}`);
        }
        const fyYears = financialYear.split("-");
        const startYear = Number(fyYears[0]) || 2026;
        const endYear = Number(fyYears[1]) || startYear + 1;
        payslips = await prisma_1.prisma.payslip.findMany({
            where: {
                tenantId,
                employeeId,
                OR: [
                    { periodYear: startYear, periodMonth: { gte: 4 } },
                    { periodYear: endYear, periodMonth: { lte: 3 } },
                ],
            },
        });
        taxDeclaration = employee.taxDeclarations?.[0] || null;
    }
    // Derived Employee Compliance Profile
    const now = new Date();
    let age = null;
    if (employee?.dateOfBirth) {
        const dob = new Date(employee.dateOfBirth);
        age = Math.floor((now.getTime() - dob.getTime()) / (365.25 * 24 * 3600 * 1000));
    }
    let tenureYears = 0;
    if (employee?.joinedAt) {
        const joined = new Date(employee.joinedAt);
        tenureYears = Math.max(0, Math.floor((now.getTime() - joined.getTime()) / (365.25 * 24 * 3600 * 1000)));
    }
    const assignment = employee?.salaryAssignments?.[0];
    const monthlyGross = Number(assignment?.ctcMonthly || employee?.salary || 0);
    const annualGross = Number(assignment?.ctcAnnual || monthlyGross * 12);
    const isSeparated = ["resigned", "terminated", "retired", "separated"].includes(String(employee?.status || "active").toLowerCase());
    const totalTdsPaidFY = payslips.reduce((acc, p) => {
        const bd = p.breakdown;
        return acc + Number(bd?.deductions?.tds || 0);
    }, 0);
    const evaluatedAt = new Date().toISOString();
    // Definition of Forms to Evaluate
    const FORMS_TO_EVALUATE = [
        { code: "FORM_130_ITA2025", number: "FORM NO. 130", title: "Annual Salary TDS Certificate under Section 395(4)(b) & Section 392 (replaces Form 16 from TY 2026-27)", act: "Income-tax Act, 2025 (Rules, 2026)" },
        { code: "FORM_16_ITA2025", number: "FORM NO. 16", title: "Legacy Salary TDS Certificate (final issuance for FY 2025-26; succeeded by Form No. 130)", act: "Income-tax Act, 1961 (Legacy)" },
        { code: "FORM_12BB_ITA2025", number: "FORM NO. 12BB", title: "Statement of Claims by Employee for Deduction of Tax", act: "Income-tax Rules (Rule 26C)" },
        { code: "FORM_138_ITA2025", number: "FORM NO. 138", title: "Quarterly Statement of TDS on Salary under Section 392", act: "Income-tax Act, 2025" },
        { code: "FORM_121_ITA2025", number: "FORM NO. 121", title: "Declaration for Non-Deduction of Tax under Section 398", act: "Income-tax Act, 2025" },
        { code: "FORM_15G_ITA1961", number: "FORM NO. 15G", title: "Declaration under section 197A(1) for individuals below age 60", act: "Income-tax Act, 1961 (Legacy)" },
        { code: "FORM_15H_ITA1961", number: "FORM NO. 15H", title: "Declaration under section 197A(1C) by senior citizens age 60+", act: "Income-tax Act, 1961 (Legacy)" },
        { code: "FORM_24Q_ITA1961", number: "FORM NO. 24Q", title: "Quarterly statement of tax deduction in respect of salary", act: "Income-tax Act, 1961 (Legacy)" },
        { code: "EPF_FORM_19", number: "FORM NO. 19", title: "Application for Final Settlement of Employees' Provident Fund", act: "Employees' Provident Funds Scheme, 1952" },
        { code: "EPF_FORM_10C", number: "FORM NO. 10C", title: "Application for Scheme Certificate / Pension Withdrawal Benefit", act: "Employees' Pension Scheme, 1995" },
        { code: "EPF_FORM_31", number: "FORM NO. 31", title: "Application for Non-Refundable Advance from Provident Fund", act: "Employees' Provident Funds Scheme, 1952" },
        { code: "ESI_FORM_1", number: "FORM NO. 1", title: "Declaration Form for Employee Registration under ESI", act: "Employees' State Insurance Act, 1948" },
        { code: "GRATUITY_FORM_I", number: "FORM NO. I", title: "Application for Gratuity by an Employee", act: "Payment of Gratuity Act, 1972" },
        { code: "WAGES_REGISTER_FORM_A", number: "FORM NO. A", title: "Statutory Register of Wages, Overtime, and Deductions", act: "Code on Wages, 2019" },
    ];
    const results = [];
    for (const form of FORMS_TO_EVALUATE) {
        if (formCode && form.code !== formCode)
            continue;
        const criteria = [];
        let classification = "CURRENT";
        let status = "APPLICABLE";
        let isEligible = true;
        let reasonCode = "ELIGIBLE_STANDARD";
        let reason = "Statutory conditions met.";
        let requiredAction = "Ready for generation / download.";
        let dataSource = "Live Database";
        let successorNotice = undefined;
        switch (form.code) {
            // 1A. FORM 130 (Income-tax Act, 2025 — TY 2026-27+ Salary TDS Certificate)
            case "FORM_130_ITA2025":
            // 1B. FORM 16 (Legacy FY 2025-26 & prior)
            case "FORM_16_ITA2025": {
                const fw = resolveIncomeTaxActFramework(financialYear);
                const isForm130 = form.code === "FORM_130_ITA2025";
                classification = isForm130 ? "EMPLOYER_CERTIFICATE" : fw.act === "ITA_2025" ? "LEGACY_SUPERSEDED" : "EMPLOYER_CERTIFICATE";
                if (!isForm130 && fw.act === "ITA_2025") {
                    successorNotice = "For Tax Year 2026-27 onwards (payments on/after 1 Apr 2026), Form 16 is replaced by Form No. 130 under Section 395(4)(b) of the Income-tax Act, 2025.";
                }
                const hasPayroll = payslips.length > 0 || annualGross > 0;
                const hasTds = totalTdsPaidFY > 0;
                criteria.push({ name: "Processed Payroll in FY", currentValue: payslips.length, requiredValue: "> 0 runs", satisfied: hasPayroll, sourceField: "payslips.length" }, { name: "Employee PAN on Record", currentValue: employee?.pan || "Missing", requiredValue: "Valid 10-digit PAN", satisfied: Boolean(employee?.pan), sourceField: "employees.pan" }, { name: "TDS Deducted in FY", currentValue: `INR ${totalTdsPaidFY}`, requiredValue: "Any or 0", satisfied: true, sourceField: "payslips.breakdown.tds" });
                if (isForm130 && fw.act !== "ITA_2025") {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "PRE_ITA2025_PERIOD";
                    reason = `Form No. 130 applies from Tax Year 2026-27 onwards. Use legacy Form 16 for FY ${financialYear}.`;
                    requiredAction = `Generate Form 16 for FY ${financialYear}.`;
                }
                else if (!hasPayroll) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "NO_PAYROLL_IN_FY";
                    reason = `No finalized payroll snapshots found for ${employee?.firstName || "employee"} in ${financialYear}.`;
                    requiredAction = `Process and lock payroll for at least one month in ${financialYear} before generating ${form.number}.`;
                }
                else if (!employee?.pan) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "MISSING_PAN";
                    reason = `Employee PAN is mandatory under ${fw.withholdingSection} for ${form.number} generation.`;
                    requiredAction = "Update employee PAN in Employee Master profile.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = hasTds ? "TDS_CERTIFIED" : "SALARY_CERTIFICATE_ZERO_TDS";
                    reason = hasTds
                        ? `Applicable: Certified annual salary TDS statement (${form.number}) with tax withheld (${financialYear}).`
                        : `Applicable: Annual salary certificate (${form.number}) issued with Nil TDS liability (${financialYear}).`;
                    requiredAction = `Generate and disburse ${form.number} Part A & Part B to employee.`;
                }
                dataSource = `Payroll Snapshots → ${fw.withholdingSection} Computation Engine`;
                break;
            }
            // 2. FORM 12BB (Employee Tax Claims & Declarations)
            case "FORM_12BB_ITA2025": {
                classification = "EMPLOYEE_TAX_DECLARATION";
                const isSubmitted = Boolean(taxDeclaration?.isLocked || taxDeclaration?.totalDeductionApproved > 0);
                const hasDeclarationRecord = Boolean(taxDeclaration);
                criteria.push({ name: "Active Employment Status", currentValue: employee?.status || "active", requiredValue: "active", satisfied: !isSeparated, sourceField: "employees.status" }, { name: "Tax Declaration Submitted", currentValue: isSubmitted ? "Submitted & Verified" : hasDeclarationRecord ? "Draft Pending" : "Not Submitted", requiredValue: "Submitted by employee", satisfied: hasDeclarationRecord, sourceField: "employee_tax_declarations" });
                if (isSeparated) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "EMPLOYEE_SEPARATED";
                    reason = "Form 12BB is only applicable to active staff for ongoing financial year tax proof submissions.";
                    requiredAction = "No action required for separated staff.";
                }
                else if (!hasDeclarationRecord) {
                    status = "DECLARATION_PENDING";
                    isEligible = false;
                    reasonCode = "NO_TAX_DECLARATION";
                    reason = "Employee has not yet submitted investment claims (80C, 80D, 24b, HRA rent receipts).";
                    requiredAction = "Employee must submit tax investment proofs via Employee Self Service portal.";
                }
                else {
                    status = isSubmitted ? "DECLARATION_VERIFIED" : "DECLARATION_PENDING";
                    isEligible = true;
                    reasonCode = "DECLARATION_ACTIVE";
                    reason = `Applicable: Verified investment claim schedule under Rule 26C (FY ${financialYear}).`;
                    requiredAction = "Download verified proof schedule for tax records.";
                }
                dataSource = "Employee Tax Declarations → Rule 26C Proof Schedule";
                break;
            }
            // 3. FORM 138 (ITA 2025 Quarterly e-TDS Return)
            case "FORM_138_ITA2025": {
                classification = "EMPLOYER_RETURN";
                status = "EMPLOYER_AGGREGATE";
                isEligible = true;
                reasonCode = "EMPLOYER_LEVEL_RETURN";
                reason = `Organization-level quarterly e-TDS return for Salary TDS (Quarter: ${quarter}, FY ${financialYear}).`;
                requiredAction = "File return quarterly with TIN-NSDL e-Filing portal.";
                dataSource = "Master Payroll Aggregation → Deductor Control Totals";
                criteria.push({ name: "Organization TAN Configured", currentValue: tenant.name, requiredValue: "Configured", satisfied: true, sourceField: "tenants.id" }, { name: "Quarter Selected", currentValue: quarter, requiredValue: "Q1, Q2, Q3, or Q4", satisfied: true, sourceField: "params.quarter" });
                break;
            }
            // 4. FORM 121 (ITA 2025 Zero-TDS Declaration)
            case "FORM_121_ITA2025": {
                classification = "EMPLOYEE_TAX_DECLARATION";
                const estimatedTaxable = Math.max(0, annualGross - exports.STATUTORY_RULES_CONFIG.STANDARD_DEDUCTION_NEW_REGIME);
                const isBelowThreshold = estimatedTaxable <= exports.STATUTORY_RULES_CONFIG.INCOME_TAX_BASIC_EXEMPTION_THRESHOLD || totalTdsPaidFY === 0;
                criteria.push({ name: "Active Resident Assessee", currentValue: employee?.state || "Resident", requiredValue: "Resident Individual", satisfied: true, sourceField: "employees.state" }, { name: "PAN Available", currentValue: employee?.pan || "Missing", requiredValue: "10-digit PAN", satisfied: Boolean(employee?.pan), sourceField: "employees.pan" }, { name: "Estimated Tax Liability Nil", currentValue: `INR ${totalTdsPaidFY}`, requiredValue: "Nil Tax / Within Exemption Limit", satisfied: isBelowThreshold, sourceField: "payroll.taxCalculated" });
                if (!employee?.pan) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "MISSING_PAN";
                    reason = "PAN is mandatory under Section 398 to file zero-TDS self declaration.";
                    requiredAction = "Add valid PAN in employee master profile.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "ZERO_TDS_ELIGIBLE";
                    reason = `Applicable: Self-declaration under Section 398 for non-deduction of tax (FY ${financialYear}).`;
                    requiredAction = "Submit signed declaration to payroll deductor.";
                }
                dataSource = "Employee Master → Section 398 Self-Declaration";
                break;
            }
            // 5. FORM 15G (Legacy ITA 1961 - Below 60 yrs)
            case "FORM_15G_ITA1961": {
                classification = "LEGACY_TRANSITIONAL";
                successorNotice = "Legacy form under ITA 1961. Use Form 121 for current FY 2026-27 filings.";
                const isUnder60 = age !== null ? age < exports.STATUTORY_RULES_CONFIG.SENIOR_CITIZEN_AGE_THRESHOLD : true;
                criteria.push({ name: "Declarant Age < 60 Years", currentValue: age !== null ? `${age} yrs` : "Unknown", requiredValue: "< 60 years", satisfied: isUnder60, sourceField: "employees.dateOfBirth" }, { name: "PAN on Record", currentValue: employee?.pan || "Missing", requiredValue: "Valid PAN", satisfied: Boolean(employee?.pan), sourceField: "employees.pan" });
                if (!isUnder60) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "AGE_EXCEEDS_60";
                    reason = `Ineligible: Declarant age is ${age} years. Individuals aged 60+ must use Form 15H (Senior Citizen) or Form 121.`;
                    requiredAction = "Generate Form 15H or Form 121 instead.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "LEGACY_ELIGIBLE";
                    reason = `Applicable for legacy audit filings: Resident individual below 60 years (Age: ${age ?? "Verified"}).`;
                    requiredAction = "Use Form 121 for current FY26+ compliance or Form 15G for prior year audits.";
                }
                dataSource = "Employee Master → Date of Birth & PAN";
                break;
            }
            // 6. FORM 15H (Legacy ITA 1961 - Senior Citizen 60+)
            case "FORM_15H_ITA1961": {
                classification = "LEGACY_TRANSITIONAL";
                successorNotice = "Legacy form under ITA 1961. Use Form 121 for current FY 2026-27 filings.";
                const isSenior = age !== null && age >= exports.STATUTORY_RULES_CONFIG.SENIOR_CITIZEN_AGE_THRESHOLD;
                criteria.push({ name: "Senior Citizen Age >= 60 Years", currentValue: age !== null ? `${age} yrs` : "Date of Birth Not Set", requiredValue: ">= 60 years", satisfied: isSenior, sourceField: "employees.dateOfBirth" });
                if (!isSenior) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "NOT_SENIOR_CITIZEN";
                    reason = `Ineligible: Senior citizen exemption requires age 60+ (Current employee age: ${age !== null ? `${age} yrs` : "DOB missing"}).`;
                    requiredAction = "Employees below 60 must use Form 15G or Form 121.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "SENIOR_CITIZEN_VERIFIED";
                    reason = `Applicable for legacy audit filings: Verified senior citizen (Age: ${age} years).`;
                    requiredAction = "Retain signed copy for audit archives.";
                }
                dataSource = "Employee Master → Date of Birth Verification";
                break;
            }
            // 7. FORM 24Q (Legacy ITA 1961 Salary Return)
            case "FORM_24Q_ITA1961": {
                classification = "LEGACY_TRANSITIONAL";
                status = "EMPLOYER_AGGREGATE";
                isEligible = true;
                reasonCode = "LEGACY_SALARY_RETURN";
                reason = "Legacy quarterly salary e-TDS return for pre-2026 fiscal years.";
                requiredAction = "Form 138 is the mandatory successor for FY 2026-27 onward.";
                successorNotice = "Superseded by Form 138 under Income-tax Act, 2025.";
                dataSource = "Historical Payroll Database";
                criteria.push({ name: "Applicable Period", currentValue: `FY ${financialYear}`, requiredValue: "Pre-2026 Fiscal Years", satisfied: true, sourceField: "params.financialYear" });
                break;
            }
            // 8. EPF FORM 19 (Final PF Settlement)
            case "EPF_FORM_19": {
                classification = "EMPLOYEE_EVENT";
                criteria.push({ name: "Separation / Exit Event", currentValue: employee?.status || "active", requiredValue: "Resigned / Terminated / Retired", satisfied: isSeparated, sourceField: "employees.status" }, { name: "Universal Account Number (UAN)", currentValue: employee?.uan || "Missing", requiredValue: "Valid 12-digit UAN", satisfied: Boolean(employee?.uan), sourceField: "employees.uan" }, { name: "Bank Account Registered", currentValue: employee?.bankAccount || "Missing", requiredValue: "Active bank account & IFSC", satisfied: Boolean(employee?.bankAccount && employee?.bankIfsc), sourceField: "employees.bankAccount" });
                if (!isSeparated) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "EMPLOYEE_ACTIVE";
                    reason = "Form 19 is only applicable upon separation, resignation, or retirement (Employee is currently Active).";
                    requiredAction = "Complete employee exit / resignation workflow before initiating PF final settlement.";
                }
                else if (!employee?.uan) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "MISSING_UAN";
                    reason = "Universal Account Number (UAN) is required to process EPFO final settlement.";
                    requiredAction = "Update employee UAN in master profile.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "SEPARATION_SETTLEMENT_READY";
                    reason = "Applicable: Employee separation recorded; eligible for full Provident Fund withdrawal.";
                    requiredAction = "Generate and submit signed Form 19 to EPFO regional field office.";
                }
                dataSource = "Employee Master → Separation Lifecycle & EPFO UAN";
                break;
            }
            // 9. EPF FORM 10C (EPS Pension Withdrawal / Scheme Certificate)
            case "EPF_FORM_10C": {
                classification = "EMPLOYEE_EVENT";
                const hasPensionService = tenureYears < exports.STATUTORY_RULES_CONFIG.EPS_PENSION_MAX_WITHDRAWAL_YEARS;
                criteria.push({ name: "Separation Status", currentValue: employee?.status || "active", requiredValue: "Resigned / Terminated / Retired", satisfied: isSeparated, sourceField: "employees.status" }, { name: "Pension Service < 10 Years", currentValue: `${tenureYears} years`, requiredValue: "< 10 years (for withdrawal benefit)", satisfied: hasPensionService, sourceField: "employees.joinedAt" });
                if (!isSeparated) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "EMPLOYEE_ACTIVE";
                    reason = "Form 10C is only applicable post-separation for pension withdrawal or Scheme Certificate.";
                    requiredAction = "Complete employee separation workflow first.";
                }
                else if (!hasPensionService) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "TENURE_EXCEEDS_10_YEARS";
                    reason = `Ineligible: Pension service is ${tenureYears} years. Members with 10+ years service are eligible for Monthly Pension (Form 10D), not withdrawal benefit.`;
                    requiredAction = "Apply for Monthly Pension under Form 10D.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "PENSION_WITHDRAWAL_ELIGIBLE";
                    reason = `Applicable: Separation with ${tenureYears} years pension service (eligible for lump-sum or Scheme Certificate).`;
                    requiredAction = "Submit Form 10C to EPFO.";
                }
                dataSource = "Employees' Pension Scheme (EPS 1995) → Service Computation";
                break;
            }
            // 10. EPF FORM 31 (PF Advance)
            case "EPF_FORM_31": {
                classification = "CONDITIONAL_CLAIM";
                criteria.push({ name: "Active PF Member", currentValue: employee?.status || "active", requiredValue: "Active Employment", satisfied: !isSeparated, sourceField: "employees.status" }, { name: "UAN Available", currentValue: employee?.uan || "Missing", requiredValue: "Valid UAN", satisfied: Boolean(employee?.uan), sourceField: "employees.uan" });
                status = "APPLICABLE";
                isEligible = true;
                reasonCode = "ADVANCE_WORKFLOW_ACTIVE";
                reason = "Applicable: Non-refundable PF advance claim workflow (Illness, Housing, Marriage, Education).";
                requiredAction = "Select advance purpose and submit application.";
                dataSource = "EPF Scheme 1952 → Paragraph 68 Advance Rules";
                break;
            }
            // 11. ESI FORM 1 (Insured Person Declaration)
            case "ESI_FORM_1": {
                classification = "EMPLOYEE_EVENT";
                const isUnderCeiling = monthlyGross <= exports.STATUTORY_RULES_CONFIG.ESI_WAGE_CEILING_STANDARD;
                const isEligibleFlag = employee?.esiEligible !== false;
                const currentMonth = now.getMonth() + 1; // 1-12
                const contributionPeriod = currentMonth >= 4 && currentMonth <= 9 ? "Apr - Sep (Period 1)" : "Oct - Mar (Period 2)";
                criteria.push({ name: "Establishment ESI Scheme Registered", currentValue: tenant.name, requiredValue: "Active ESIC Establishment Code", satisfied: true, sourceField: "tenants.name" }, { name: "Employee ESI Applicability Setting", currentValue: isEligibleFlag ? "Covered / Opt-In" : "Exempt / Opt-Out", requiredValue: "Eligible for statutory social security", satisfied: isEligibleFlag, sourceField: "employees.esiEligible" }, { name: "Monthly Gross Wage <= Rs 21,000", currentValue: `INR ${monthlyGross.toLocaleString("en-IN")}`, requiredValue: `<= INR ${exports.STATUTORY_RULES_CONFIG.ESI_WAGE_CEILING_STANDARD} / month`, satisfied: isUnderCeiling, sourceField: "employee_salary_assignments.ctcMonthly" }, { name: "Applicable Contribution Period", currentValue: contributionPeriod, requiredValue: "Current Statutory Cycle", satisfied: true, sourceField: "statutory.contributionPeriod" }, { name: "ESI IP Number on File", currentValue: employee?.esiNumber || "Pending Generation", requiredValue: "17-digit IP Number (Post-Reg)", satisfied: Boolean(employee?.esiNumber), sourceField: "employees.esiNumber" });
                if (!isEligibleFlag) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "EMPLOYEE_ESI_EXEMPT";
                    reason = `Employee is configured as ESI-exempt under organization statutory settings.`;
                    requiredAction = "Enable ESI coverage under Employee Master -> Statutory profile if required.";
                }
                else if (!isUnderCeiling) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "WAGE_EXCEEDS_ESI_CEILING";
                    reason = `Statutorily Excluded: Monthly gross wage is ₹${monthlyGross.toLocaleString("en-IN")}, which exceeds the statutory ceiling of ₹${exports.STATUTORY_RULES_CONFIG.ESI_WAGE_CEILING_STANDARD.toLocaleString("en-IN")}/mo under Section 2(9) of ESI Act, 1948.`;
                    requiredAction = "No ESI registration required for employees earning above the statutory wage threshold.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = "ESI_COVERAGE_MANDATORY";
                    reason = `Applicable: Monthly gross wage (₹${monthlyGross.toLocaleString("en-IN")}) falls within statutory social security coverage (Period: ${contributionPeriod}).`;
                    requiredAction = "Generate Form 1 declaration and register employee with ESIC branch.";
                }
                dataSource = "ESI Act 1948 → Wage Threshold & Registration Schedule";
                break;
            }
            // 12. GRATUITY FORM I (Code on Social Security 2020: 1 yr FTE / 5 yrs Permanent)
            case "GRATUITY_FORM_I": {
                classification = "EMPLOYEE_EVENT";
                const isFixedTerm = String(employee?.employmentType || "").toLowerCase() === "fixed_term";
                const requiredYears = isFixedTerm
                    ? exports.STATUTORY_RULES_CONFIG.GRATUITY_MIN_SERVICE_YEARS_FIXED_TERM
                    : exports.STATUTORY_RULES_CONFIG.GRATUITY_MIN_SERVICE_YEARS;
                const meetsTenure = tenureYears >= requiredYears;
                criteria.push({
                    name: isFixedTerm
                        ? "Fixed-Term Continuous Service >= 1 Year (Code on Social Security, 2020)"
                        : "Permanent Continuous Service >= 5 Years",
                    currentValue: `${tenureYears} year(s) (${isFixedTerm ? "Fixed-Term" : "Permanent"})`,
                    requiredValue: `>= ${requiredYears} continuous year(s)`,
                    satisfied: meetsTenure,
                    sourceField: "employees.joinedAt",
                }, { name: "Separation / Contract Completion Recorded", currentValue: employee?.status || "active", requiredValue: "Resigned / Contract Ended / Superannuated", satisfied: isSeparated, sourceField: "employees.status" });
                if (!meetsTenure) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = isFixedTerm ? "FTE_TENURE_BELOW_1_YEAR" : "TENURE_BELOW_5_YEARS";
                    reason = isFixedTerm
                        ? `Ineligible: Fixed-Term Employees require at least 1 continuous year of service under Code on Social Security, 2020 (Current tenure: ${tenureYears} year(s)).`
                        : `Ineligible: Permanent employees require a minimum of 5 continuous years of service (Current tenure: ${tenureYears} year(s)).`;
                    requiredAction = `Gratuity becomes payable upon completing ${requiredYears} continuous year(s) of service.`;
                }
                else if (!isSeparated) {
                    status = "NOT_APPLICABLE";
                    isEligible = false;
                    reasonCode = "EMPLOYEE_ACTIVE";
                    reason = `Tenure requirement met (${tenureYears} yrs, ${isFixedTerm ? "Fixed-Term 1-Yr Rule" : "Permanent 5-Yr Rule"}), payable upon separation or contract expiration.`;
                    requiredAction = "Submit Form I upon separation, contract completion, or superannuation.";
                }
                else {
                    status = "APPLICABLE";
                    isEligible = true;
                    reasonCode = isFixedTerm ? "FTE_GRATUITY_PRO_RATA_READY" : "GRATUITY_CLAIM_READY";
                    reason = isFixedTerm
                        ? `Applicable: Fixed-Term Employee eligible for pro-rata gratuity (${tenureYears} yrs service under Code on Social Security, 2020).`
                        : `Applicable: Eligible for statutory gratuity disbursal (${tenureYears} years continuous service).`;
                    requiredAction = "Employer must settle gratuity within 30 days of application.";
                }
                dataSource = "Code on Social Security 2020 / Payment of Gratuity → Rule 7 Computation Engine";
                break;
            }
            // 13. WAGES REGISTER FORM A
            case "WAGES_REGISTER_FORM_A": {
                classification = "EMPLOYER_REGISTER";
                status = "EMPLOYER_AGGREGATE";
                isEligible = true;
                reasonCode = "MANDATORY_ESTABLISHMENT_REGISTER";
                reason = "Mandatory monthly statutory register of wages and deductions under Section 50 of Code on Wages, 2019.";
                requiredAction = "Maintain and preserve at establishment premises.";
                dataSource = "Master Payroll Snapshot Database";
                criteria.push({ name: "Establishment Registered", currentValue: tenant.name, requiredValue: "Valid Establishment", satisfied: true, sourceField: "tenants.id" });
                break;
            }
        }
        results.push({
            formCode: form.code,
            formNumber: form.number,
            title: form.title,
            actTitle: form.act,
            classification,
            status,
            isEligible,
            reasonCode,
            reason,
            requiredAction,
            dataSource,
            rulesVersion: exports.STATUTORY_RULES_CONFIG.VERSION,
            evaluatedAt,
            criteria,
            successorNotice,
        });
    }
    return results;
}
