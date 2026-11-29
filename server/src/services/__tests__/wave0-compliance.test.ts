import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateCodeOnWagesBase,
  computeEmployeePayrollBreakdown,
  calculateStatutoryGratuity,
} from "../payroll-engine.service";
import { resolveIncomeTaxActFramework } from "../compliance-rules.service";

describe("Wave 0 — India Four Labour Codes & Income-tax Act 2025", () => {
  describe("Code on Wages, 2019 Section 2(y) — 50% Wage Definition Rule", () => {
    it("adds back excess exclusions when Basic + DA is below 50% of remuneration", () => {
      const result = calculateCodeOnWagesBase({
        basicSalary: 30000,
        excludedAllowances: 70000,
      });

      assert.equal(result.isCompliant50PercentRule, false);
      assert.equal(result.coreWageRatioPct, 30);
      assert.equal(result.statutoryWageAddBack, 20000);
      assert.equal(result.computedStatutoryWages, 50000);
      assert.ok(result.warningMessage?.includes("Code on Wages s.2(y)"));
    });

    it("applies zero add-back when Basic + DA is at or above 50%", () => {
      const result = calculateCodeOnWagesBase({
        basicSalary: 50000,
        dearnessAllowance: 5000,
        excludedAllowances: 45000,
      });

      assert.equal(result.isCompliant50PercentRule, true);
      assert.equal(result.statutoryWageAddBack, 0);
      assert.equal(result.computedStatutoryWages, 55000);
      assert.equal(result.warningMessage, undefined);
    });

    it("wires the 50% wage add-back into monthly EPF and Gratuity accrual in computeEmployeePayrollBreakdown", () => {
      const breakdown = computeEmployeePayrollBreakdown(
        {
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
        },
        {
          totalWorkingDays: 30,
          payableDays: 30,
          presentDays: 30,
          halfDays: 0,
          approvedLeaveDays: 0,
          lossOfPayDays: 0,
          prorationFactor: 1,
        },
        {
          customAllowances: {
            basic: 10000,
            hra: 15000,
            special: 15000,
          },
        }
      );

      assert.equal(breakdown.labourCodeCompliance?.isCompliant50PercentRule, false);
      assert.equal(breakdown.labourCodeCompliance?.statutoryWageAddBack, 10000);
      assert.equal(breakdown.labourCodeCompliance?.computedStatutoryWages, 20000);
      assert.equal(breakdown.deductions.providentFund, 1800);
      assert.equal(breakdown.employerContributions.gratuityAccrual, 961.54);
    });
  });

  describe("Code on Social Security, 2020 — Fixed-Term 1-Year Pro-Rata Gratuity", () => {
    it("awards pro-rata gratuity to a Fixed-Term employee after 1+ year of service", () => {
      const res = calculateStatutoryGratuity({
        lastDrawnStatutoryWages: 52000,
        joinedAt: "2024-06-01",
        exitDate: "2025-12-01",
        employmentType: "fixed_term",
      });

      assert.equal(res.isEligible, true);
      assert.equal(res.ruleApplied, "FIXED_TERM_1_YEAR_PRO_RATA");
      assert.equal(res.minRequiredYears, 1);
      assert.ok(Math.abs(res.proRataYears - 1.5) < 0.05);
      assert.equal(res.payableGratuityAmount, 45000);
    });

    it("denies gratuity to a Fixed-Term employee with less than 1 year of service", () => {
      const res = calculateStatutoryGratuity({
        lastDrawnStatutoryWages: 40000,
        joinedAt: "2025-05-01",
        exitDate: "2026-01-01",
        employmentType: "fixed_term",
      });

      assert.equal(res.isEligible, false);
      assert.equal(res.ruleApplied, "INELIGIBLE");
      assert.equal(res.payableGratuityAmount, 0);
    });

    it("requires 5 years for permanent employees and caps payout at ₹20,00,000", () => {
      const ineligiblePerm = calculateStatutoryGratuity({
        lastDrawnStatutoryWages: 60000,
        joinedAt: "2023-01-01",
        exitDate: "2026-01-01",
        employmentType: "full_time",
      });
      assert.equal(ineligiblePerm.isEligible, false);

      const cappedPerm = calculateStatutoryGratuity({
        lastDrawnStatutoryWages: 400000,
        joinedAt: "2010-01-01",
        exitDate: "2026-01-01",
        employmentType: "full_time",
      });
      assert.equal(cappedPerm.isEligible, true);
      assert.equal(cappedPerm.ruleApplied, "PERMANENT_5_YEAR");
      assert.equal(cappedPerm.payableGratuityAmount, 2000000);
    });
  });

  describe("Income-tax Act, 2025 Triggering Event Rule (Effective April 1, 2026)", () => {
    it("resolves FY 2025-26 to legacy Income-tax Act 1961 (Form 16 & Form 24Q)", () => {
      const fw = resolveIncomeTaxActFramework("2025-26");
      assert.equal(fw.act, "ITA_1961");
      assert.equal(fw.salaryCertificateCode, "FORM_16");
      assert.equal(fw.salaryCertificateNumber, "FORM NO. 16");
      assert.equal(fw.quarterlyReturnCode, "FORM_24Q");
      assert.equal(fw.withholdingSection, "Section 192");
    });

    it("resolves TY 2026-27+ to Income-tax Act 2025 (Form 130 & Form 138 under Section 392)", () => {
      const fw = resolveIncomeTaxActFramework("2026-27");
      assert.equal(fw.act, "ITA_2025");
      assert.equal(fw.salaryCertificateCode, "FORM_130");
      assert.equal(fw.salaryCertificateNumber, "FORM NO. 130");
      assert.equal(fw.quarterlyReturnCode, "FORM_138");
      assert.equal(fw.quarterlyReturnNumber, "FORM NO. 138");
      assert.equal(fw.withholdingSection, "Section 392");
      assert.equal(fw.certificateSection, "Section 395(4)(b)");
    });
  });
});
