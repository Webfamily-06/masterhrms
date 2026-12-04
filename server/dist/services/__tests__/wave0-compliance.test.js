"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const payroll_engine_service_1 = require("../payroll-engine.service");
const compliance_rules_service_1 = require("../compliance-rules.service");
(0, node_test_1.describe)("Wave 0 — India Four Labour Codes & Income-tax Act 2025", () => {
    (0, node_test_1.describe)("Code on Wages, 2019 Section 2(y) — 50% Wage Definition Rule", () => {
        (0, node_test_1.it)("adds back excess exclusions when Basic + DA is below 50% of remuneration", () => {
            const result = (0, payroll_engine_service_1.calculateCodeOnWagesBase)({
                basicSalary: 30000,
                excludedAllowances: 70000,
            });
            strict_1.default.equal(result.isCompliant50PercentRule, false);
            strict_1.default.equal(result.coreWageRatioPct, 30);
            strict_1.default.equal(result.statutoryWageAddBack, 20000);
            strict_1.default.equal(result.computedStatutoryWages, 50000);
            strict_1.default.ok(result.warningMessage?.includes("Code on Wages s.2(y)"));
        });
        (0, node_test_1.it)("applies zero add-back when Basic + DA is at or above 50%", () => {
            const result = (0, payroll_engine_service_1.calculateCodeOnWagesBase)({
                basicSalary: 50000,
                dearnessAllowance: 5000,
                excludedAllowances: 45000,
            });
            strict_1.default.equal(result.isCompliant50PercentRule, true);
            strict_1.default.equal(result.statutoryWageAddBack, 0);
            strict_1.default.equal(result.computedStatutoryWages, 55000);
            strict_1.default.equal(result.warningMessage, undefined);
        });
        (0, node_test_1.it)("wires the 50% wage add-back into monthly EPF and Gratuity accrual in computeEmployeePayrollBreakdown", () => {
            const breakdown = (0, payroll_engine_service_1.computeEmployeePayrollBreakdown)({
                id: "emp-1",
                employeeCode: "EMP-001",
                firstName: "Arun",
                lastName: "Kumar",
                email: "arun@example.com",
                baseMonthlyCtc: 40000,
                employmentType: "fixed_term",
                pfEligible: true,
                esiEligible: false,
                ptEligible: false,
                tdsEligible: false,
            }, {
                totalWorkingDays: 30,
                payableDays: 30,
                presentDays: 30,
                halfDays: 0,
                approvedLeaveDays: 0,
                lossOfPayDays: 0,
                prorationFactor: 1,
            }, {
                customAllowances: {
                    basic: 10000,
                    hra: 15000,
                    special: 15000,
                },
            });
            strict_1.default.equal(breakdown.labourCodeCompliance?.isCompliant50PercentRule, false);
            strict_1.default.equal(breakdown.labourCodeCompliance?.statutoryWageAddBack, 10000);
            strict_1.default.equal(breakdown.labourCodeCompliance?.computedStatutoryWages, 20000);
            strict_1.default.equal(breakdown.deductions.providentFund, 1800);
            strict_1.default.equal(breakdown.employerContributions.gratuityAccrual, 961.54);
        });
    });
    (0, node_test_1.describe)("Code on Social Security, 2020 — Fixed-Term 1-Year Pro-Rata Gratuity", () => {
        (0, node_test_1.it)("awards pro-rata gratuity to a Fixed-Term employee after 1+ year of service", () => {
            const res = (0, payroll_engine_service_1.calculateStatutoryGratuity)({
                lastDrawnStatutoryWages: 52000,
                joinedAt: "2024-06-01",
                exitDate: "2025-12-01",
                employmentType: "fixed_term",
            });
            strict_1.default.equal(res.isEligible, true);
            strict_1.default.equal(res.ruleApplied, "FIXED_TERM_1_YEAR_PRO_RATA");
            strict_1.default.equal(res.minRequiredYears, 1);
            strict_1.default.ok(Math.abs(res.proRataYears - 1.5) < 0.05);
            strict_1.default.equal(res.payableGratuityAmount, 45000);
        });
        (0, node_test_1.it)("denies gratuity to a Fixed-Term employee with less than 1 year of service", () => {
            const res = (0, payroll_engine_service_1.calculateStatutoryGratuity)({
                lastDrawnStatutoryWages: 40000,
                joinedAt: "2025-05-01",
                exitDate: "2026-01-01",
                employmentType: "fixed_term",
            });
            strict_1.default.equal(res.isEligible, false);
            strict_1.default.equal(res.ruleApplied, "INELIGIBLE");
            strict_1.default.equal(res.payableGratuityAmount, 0);
        });
        (0, node_test_1.it)("requires 5 years for permanent employees and caps payout at ₹20,00,000", () => {
            const ineligiblePerm = (0, payroll_engine_service_1.calculateStatutoryGratuity)({
                lastDrawnStatutoryWages: 60000,
                joinedAt: "2023-01-01",
                exitDate: "2026-01-01",
                employmentType: "full_time",
            });
            strict_1.default.equal(ineligiblePerm.isEligible, false);
            const cappedPerm = (0, payroll_engine_service_1.calculateStatutoryGratuity)({
                lastDrawnStatutoryWages: 400000,
                joinedAt: "2010-01-01",
                exitDate: "2026-01-01",
                employmentType: "full_time",
            });
            strict_1.default.equal(cappedPerm.isEligible, true);
            strict_1.default.equal(cappedPerm.ruleApplied, "PERMANENT_5_YEAR");
            strict_1.default.equal(cappedPerm.payableGratuityAmount, 2000000);
        });
    });
    (0, node_test_1.describe)("Income-tax Act, 2025 Triggering Event Rule (Effective April 1, 2026)", () => {
        (0, node_test_1.it)("resolves FY 2025-26 to legacy Income-tax Act 1961 (Form 16 & Form 24Q)", () => {
            const fw = (0, compliance_rules_service_1.resolveIncomeTaxActFramework)("2025-26");
            strict_1.default.equal(fw.act, "ITA_1961");
            strict_1.default.equal(fw.salaryCertificateCode, "FORM_16");
            strict_1.default.equal(fw.salaryCertificateNumber, "FORM NO. 16");
            strict_1.default.equal(fw.quarterlyReturnCode, "FORM_24Q");
            strict_1.default.equal(fw.withholdingSection, "Section 192");
        });
        (0, node_test_1.it)("resolves TY 2026-27+ to Income-tax Act 2025 (Form 130 & Form 138 under Section 392)", () => {
            const fw = (0, compliance_rules_service_1.resolveIncomeTaxActFramework)("2026-27");
            strict_1.default.equal(fw.act, "ITA_2025");
            strict_1.default.equal(fw.salaryCertificateCode, "FORM_130");
            strict_1.default.equal(fw.salaryCertificateNumber, "FORM NO. 130");
            strict_1.default.equal(fw.quarterlyReturnCode, "FORM_138");
            strict_1.default.equal(fw.quarterlyReturnNumber, "FORM NO. 138");
            strict_1.default.equal(fw.withholdingSection, "Section 392");
            strict_1.default.equal(fw.certificateSection, "Section 395(4)(b)");
        });
    });
});
