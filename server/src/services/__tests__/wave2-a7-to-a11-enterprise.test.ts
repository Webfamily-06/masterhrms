import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateBenefitTopUpDeduction,
  calculateCorporateNpsTaxShield,
  calculateEsopVesting,
  validateIccCommitteeQuorum,
  computePoshInquiryDeadline,
  generateIndiaStatutoryCalendarForMonth,
  evaluatePositionBudgetVariance,
  calculateNoticeBuyout,
  computeAttritionRootCauseBreakdown,
  evaluateClraWorkerCompliance,
} from "../wave2-enterprise-engine.service";

describe("Wave 2 (A7 – A11) Enterprise HR Modules Engine", () => {
  it("A7: calculates benefit top-up deductions, Corporate NPS 80CCD(2) caps, and ESOP cliff/monthly vesting", () => {
    const ded = calculateBenefitTopUpDeduction({ topUpSumInsured: 300000, ratePct: 1.5, dependentsCount: 4 });
    // base 4500 * (1 + 2*0.15 = 1.3) = 5850/yr -> 487.5/mo
    assert.equal(ded.annualEmployeeDeduction, 5850);
    assert.equal(ded.monthlyPayrollDeduction, 487.5);

    const npsNew = calculateCorporateNpsTaxShield({ annualBasicSalary: 1000000, employerNpsPct: 16, taxRegime: "new" });
    assert.equal(npsNew.maxAllowedPct, 14);
    assert.equal(npsNew.appliedPct, 14);
    assert.equal(npsNew.cappedByLaw, true);
    assert.equal(npsNew.annualTaxFreeContribution, 140000);

    // Pre-cliff (6 months elapsed < 12 month cliff) => 0 vested
    const preCliff = calculateEsopVesting({
      totalOptions: 4800,
      grantDate: "2026-01-01",
      asOfDate: "2026-07-01",
      vestingMonths: 48,
      cliffMonths: 12,
      exercisePriceInr: 10,
      fairMarketValueInr: 210,
    });
    assert.equal(preCliff.isPostCliff, false);
    assert.equal(preCliff.vestedOptions, 0);

    // Post-cliff (24 months elapsed of 48 => 50% vested = 2400 options * 200 spread = INR 4,80,000)
    const postCliff = calculateEsopVesting({
      totalOptions: 4800,
      grantDate: "2024-01-01",
      asOfDate: "2026-01-15",
      vestingMonths: 48,
      cliffMonths: 12,
      exercisePriceInr: 10,
      fairMarketValueInr: 210,
    });
    assert.equal(postCliff.isPostCliff, true);
    assert.equal(postCliff.vestedOptions, 2400);
    assert.equal(postCliff.vestedGainInr, 480000);
  });

  it("A8: validates POSH ICC quorum, enforces 90-day inquiry SLA, and generates India statutory deadlines", () => {
    const badQuorum = validateIccCommitteeQuorum([{ iccRole: "internal_member" }]);
    assert.equal(badQuorum.isCompliant, false);
    assert.equal(badQuorum.gaps.length, 3);

    const okQuorum = validateIccCommitteeQuorum([
      { iccRole: "presiding_officer" },
      { iccRole: "internal_member" },
      { iccRole: "internal_member" },
      { iccRole: "external_ngo_member" },
    ]);
    assert.equal(okQuorum.isCompliant, true);

    const sla = computePoshInquiryDeadline("2026-01-01", "2026-03-20");
    assert.equal(sla.isOverdue, false);
    assert.equal(sla.urgency, "critical"); // 12 days left

    const cal = generateIndiaStatutoryCalendarForMonth(2026, 6); // June (quarter end => includes Q1 Form 138!)
    assert.equal(cal.length, 5);
    assert.ok(cal.some((t) => t.complianceType === "epf_ecr"));
    assert.ok(cal.some((t) => t.complianceType === "tds_24q_138"));
  });

  it("A9: flags headcount and CTC budget variances on manpower requisitions", () => {
    const within = evaluatePositionBudgetVariance({
      sanctionedHeadcount: 5,
      filledHeadcount: 3,
      budgetedAnnualCtcPerSeat: 1000000,
      proposedOpenings: 2,
      targetAnnualCtc: 950000,
    });
    assert.equal(within.vacantSeats, 2);
    assert.equal(within.requiresFinanceException, false);

    const over = evaluatePositionBudgetVariance({
      sanctionedHeadcount: 5,
      filledHeadcount: 4,
      budgetedAnnualCtcPerSeat: 1000000,
      proposedOpenings: 2,
      targetAnnualCtc: 1200000,
    });
    assert.equal(over.exceedsHeadcount, true);
    assert.equal(over.exceedsBudgetPerSeat, true);
    assert.equal(over.requiresFinanceException, true);
  });

  it("A10: computes notice-period shortfall buyouts and attrition root-cause breakdown", () => {
    const buyout = calculateNoticeBuyout({
      requiredNoticeDays: 60,
      servedNoticeDays: 30,
      monthlyBaseSalary: 90000,
    });
    assert.equal(buyout.shortfallDays, 30);
    assert.equal(buyout.buyoutAmountInr, 90000);
    assert.equal(buyout.buyoutDirection, "employee_pays");

    const waived = calculateNoticeBuyout({
      requiredNoticeDays: 60,
      servedNoticeDays: 30,
      monthlyBaseSalary: 90000,
      employerWaived: true,
    });
    assert.equal(waived.buyoutAmountInr, 0);
    assert.equal(waived.buyoutDirection, "employer_waived");

    const analytics = computeAttritionRootCauseBreakdown([
      { primaryExitReason: "compensation", overallExperienceRating: 3, managerRating: 4, rehireEligibility: "eligible", buyoutAmountInr: 45000 },
      { primaryExitReason: "compensation", overallExperienceRating: 4, managerRating: 4, rehireEligibility: "eligible", buyoutAmountInr: 0 },
      { primaryExitReason: "career_growth", overallExperienceRating: 5, managerRating: 5, rehireEligibility: "not_eligible", buyoutAmountInr: 0 },
    ]);
    assert.equal(analytics.totalExits, 3);
    assert.equal(analytics.reasons[0].reason, "compensation");
    assert.equal(analytics.boomerangEligibleCount, 2);
    assert.equal(analytics.totalBuyoutRecoveredInr, 45000);
  });

  it("A11: audits CLRA contract worker wages against India state minimum daily wages & gate-pass expiry", () => {
    const compliant = evaluateClraWorkerCompliance({
      dailyWageInr: 620,
      workStateCode: "TN",
      skillCategory: "semi_skilled", // TN min = 580
      gatePassValidUntil: "2027-01-01",
      asOfDate: "2026-11-29",
    });
    assert.equal(compliant.wageCompliant, true);
    assert.equal(compliant.dailyShortfallInr, 0);
    assert.equal(compliant.gatePassValid, true);

    const violation = evaluateClraWorkerCompliance({
      dailyWageInr: 500,
      workStateCode: "DL",
      skillCategory: "skilled", // DL skilled min = 840
      gatePassValidUntil: "2026-01-01",
      asOfDate: "2026-11-29",
    });
    assert.equal(violation.wageCompliant, false);
    assert.equal(violation.dailyShortfallInr, 340);
    assert.equal(violation.gatePassValid, false);
  });
});
