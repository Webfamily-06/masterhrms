import { describe, expect, it } from "vitest";
import {
  calculateSurchargeWithMarginalRelief,
  getPriorEsiCyclePeriods,
} from "../lib/india-tax-surcharge";
import {
  calculateAnnualTDS,
  calculateProfessionalTax,
  calculateStatutoryEPF,
  calculateStatutoryESI,
} from "../services/payroll-engine.service";
import { calculateEmployeeBonusAct, buildBonusActRegisters } from "../services/statutory/bonus-act-engine.service";
import { calculateRetroactiveArrears } from "../services/payroll/retro-arrears-calculator.service";

/**
 * FIX-073 (GAP-066): Comprehensive Indian Statutory & Payroll Regression Fixtures
 * Covers FY 2025-26/2026-27 New & Old Regime TDS, Surcharge + Marginal Relief,
 * Multi-State PT (MH Female <=25k, KA, TN half-yearly reconciliation),
 * EPF Age>=58 / Post-2014 EPS=0, ESIC Reg 4 6-Month Cycle Lock,
 * Payment of Bonus Act, 1965 & Retroactive Arrears.
 */
describe("FIX-073 — Indian Statutory Compliance Fixture Matrix", () => {
  it("New Regime FY 2025-26 / 2026-27: Rs. 12.75L gross (<=12L taxable after 75k std ded) has 0 TDS via Sec 87A", () => {
    const res = calculateAnnualTDS(1_275_000, "new", {});
    expect(res.totalAnnualTds).toBe(0);
    expect(res.monthlyTdsDeduction).toBe(0);
  });

  it("High-income surcharge + marginal relief: New Regime caps surcharge at 25% even above Rs. 5 Cr", () => {
    const approxBaseTax = (inc: number) => Math.max(0, (inc - 2_400_000) * 0.3 + 300_000);

    const newHigh = calculateSurchargeWithMarginalRelief(60_000_000, approxBaseTax(60_000_000), "new", approxBaseTax);
    expect(newHigh.surchargeRate).toBe(0.25);

    const oldHigh = calculateSurchargeWithMarginalRelief(60_000_000, approxBaseTax(60_000_000), "old", approxBaseTax);
    expect(oldHigh.surchargeRate).toBe(0.37);

    // Marginal relief boundary just above Rs. 50L (Rs. 50.1L): total tax+surcharge increase cannot exceed excess Rs. 10,000
    const edgeTaxAt5010 = approxBaseTax(5_010_000);
    const edge = calculateSurchargeWithMarginalRelief(5_010_000, edgeTaxAt5010, "new", approxBaseTax);
    expect(edge.marginalRelief).toBeGreaterThan(0);
    expect(edge.taxPlusSurcharge).toBeLessThanOrEqual(approxBaseTax(5_000_000) + 10_000);
  });

  it("Multi-state PT & MH Female <= Rs. 25,000 exemption verified", () => {
    expect(calculateProfessionalTax(24_000, "MH", 6, undefined, { gender: "female" })).toBe(0);
    expect(calculateProfessionalTax(24_000, "MH", 6, undefined, { gender: "male" })).toBe(200);
    expect(calculateProfessionalTax(24_000, "MH", 2, undefined, { gender: "male" })).toBe(300);
    expect(calculateProfessionalTax(30_000, "KA", 5)).toBe(200);

    // TN half-yearly exact reconciliation (₹1,250 half-year / ₹2,500 annual)
    let tnHalf1 = 0;
    for (let m = 4; m <= 9; m++) tnHalf1 += calculateProfessionalTax(100_000, "TN", m);
    expect(Math.round(tnHalf1 * 100) / 100).toBe(1250);
  });

  it("EPF/EPS: Age >= 58 or post-Sep 2014 joiner >15k routes entire employer 12% to EPF with EPS = 0", () => {
    const senior = calculateStatutoryEPF(15_000, true, undefined, { isAge58OrAbove: true });
    expect(senior.employeePf).toBe(1800);
    expect(senior.eps).toBe(0);
    expect(senior.epfEmployer).toBe(1800);

    const post2014 = calculateStatutoryEPF(15_000, true, undefined, { joinedAfterSep2014Above15k: true });
    expect(post2014.eps).toBe(0);
    expect(post2014.epfEmployer).toBe(1800);
  });

  it("ESIC Regulation 4: 6-month contribution periods (Apr-Sep & Oct-Mar) lock eligibility mid-cycle", () => {
    const augPrior = getPriorEsiCyclePeriods(8, 2026);
    expect(augPrior.map((p) => p.periodMonth)).toEqual([4, 5, 6, 7]);

    const locked = calculateStatutoryESI(24_000, false, undefined, { wasEligibleAtCycleStart: true });
    expect(locked.isEligible).toBe(true);
    expect(locked.employeeEsi).toBe(Math.ceil(24_000 * 0.0075));
    expect(locked.employerEsi).toBe(Math.ceil(24_000 * 0.0325));

    const unlocked = calculateStatutoryESI(24_000, false, undefined, { wasEligibleAtCycleStart: false });
    expect(unlocked.isEligible).toBe(false);
    expect(unlocked.employeeEsi).toBe(0);
  });

  it("Payment of Bonus Act, 1965 + Retroactive Salary Arrears edge cases", () => {
    const bonus = calculateEmployeeBonusAct(
      {
        employeeId: "emp-1",
        employeeCode: "E01",
        employeeName: "Test Worker",
        monthlyBasicPlusDaInr: 18_000,
        workingDaysInYear: 300,
      },
      { declaredBonusPct: 10, stateScheduledMinMonthlyWageInr: 12_000 }
    );
    expect(bonus.eligible).toBe(true);
    expect(bonus.netBonusPayableInr).toBe(14_400);

    const regs = buildBonusActRegisters({
      accountingYear: "FY 2025-26",
      availableSurplusInr: 500_000,
      employees: [
        {
          employeeId: "emp-1",
          employeeCode: "E01",
          employeeName: "Test Worker",
          monthlyBasicPlusDaInr: 18_000,
          workingDaysInYear: 300,
        },
      ],
    });
    expect(regs.formA.allocableSurplusInr).toBe(300_000);

    const retro = calculateRetroactiveArrears([
      {
        month: 4,
        year: 2026,
        paidDaysRatio: 0.5,
        oldBasicMonthly: 12_000,
        oldGrossMonthly: 20_000,
        newBasicMonthly: 14_000,
        newGrossMonthly: 24_000,
        epfApplicable: true,
        esiApplicable: false,
      },
    ]);
    expect(retro.totalGrossArrear).toBe(2_000);
    expect(retro.totalEmployeeEpfDelta).toBe(120);
  });
});
