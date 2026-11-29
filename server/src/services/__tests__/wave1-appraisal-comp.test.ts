import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeWeightedAppraisalScore,
  resolveNineBoxCell,
  computeBellCurveVariance,
  computeCompaRatio,
  resolveMeritMatrixBand,
  evaluateProposalGuardrails,
  calculateRetroactiveArrears,
} from "../appraisal-comp-engine.service";

describe("Wave 1 Enterprise Appraisal (A1) & Compensation (A2) Engine", () => {
  it("computes full 4-stage weighted appraisal score accurately", () => {
    // Default weights: self 20%, manager 50%, peer360 20%, skipManager 10%
    const score = computeWeightedAppraisalScore({
      selfScore: 4.0,
      managerScore: 4.5,
      peer360Score: 4.0,
      skipManagerScore: 5.0,
    });
    // 0.80 + 2.25 + 0.80 + 0.50 = 4.35
    assert.equal(score, 4.35);
  });

  it("renormalizes weighted appraisal score cleanly when partial stages are submitted", () => {
    // Only self (weight 20) + manager (weight 50) => total weight 70
    // (20/70)*4.0 + (50/70)*3.0 = 230 / 70 = 3.2857 -> 3.29
    const partial = computeWeightedAppraisalScore({
      selfScore: 4.0,
      managerScore: 3.0,
      peer360Score: null,
      skipManagerScore: null,
    });
    assert.equal(partial, 3.29);

    const empty = computeWeightedAppraisalScore({});
    assert.equal(empty, 0);
  });

  it("resolves canonical 3x3 9-Box Talent Grid placements across performance & potential bands", () => {
    const star = resolveNineBoxCell(4.5, "high");
    assert.equal(star.cellKey, "star");
    assert.equal(star.performanceBand, "high");
    assert.equal(star.potentialBand, "high");

    const core = resolveNineBoxCell(3.2, "medium");
    assert.equal(core.cellKey, "core_player");
    assert.equal(core.performanceBand, "medium");
    assert.equal(core.potentialBand, "medium");

    const risk = resolveNineBoxCell(2.0, "low");
    assert.equal(risk.cellKey, "underperformer");
    assert.equal(risk.performanceBand, "low");
    assert.equal(risk.potentialBand, "low");

    const expert = resolveNineBoxCell(4.3, "low");
    assert.equal(expert.cellKey, "trusted_expert");

    const enigma = resolveNineBoxCell(2.1, "high");
    assert.equal(enigma.cellKey, "enigma");
  });

  it("computes Bell Curve actual vs target variance percentages", () => {
    // 10 employees: 1x5 (10%), 2x4 (20%), 5x3 (50%), 1x2 (10%), 1x1 (10%)
    const dist = computeBellCurveVariance([5, 4.2, 3.8, 3.1, 3.0, 2.9, 3.2, 3.0, 2.1, 1.2]);
    const r5 = dist.find((d) => d.rating === 5)!;
    const r4 = dist.find((d) => d.rating === 4)!;
    const r3 = dist.find((d) => d.rating === 3)!;
    const r1 = dist.find((d) => d.rating === 1)!;

    assert.equal(r5.count, 1);
    assert.equal(r5.actualPct, 10);
    assert.equal(r5.variancePct, 0); // target 10%

    assert.equal(r4.count, 2);
    assert.equal(r4.actualPct, 20);
    assert.equal(r4.variancePct, -5); // target 25%

    assert.equal(r3.count, 5);
    assert.equal(r3.actualPct, 50);
    assert.equal(r3.variancePct, 0); // target 50%

    assert.equal(r1.count, 1);
    assert.equal(r1.actualPct, 10);
    assert.equal(r1.variancePct, 5); // target 5%
  });

  it("computes Compa-Ratio and selects correct Rating x Compa-Ratio Merit Matrix band", () => {
    assert.equal(computeCompaRatio(820000, 1000000), 0.82);
    assert.equal(computeCompaRatio(1000000, 1000000), 1.0);
    assert.equal(computeCompaRatio(1250000, 1000000), 1.25);
    assert.equal(computeCompaRatio(900000, 0), 1.0);

    const belowMid = resolveMeritMatrixBand(5, 0.82);
    assert.deepEqual(belowMid, { minPct: 14, targetPct: 18, maxPct: 22 });

    const atMid = resolveMeritMatrixBand(4, 1.0);
    assert.deepEqual(atMid, { minPct: 8, targetPct: 10, maxPct: 12 });

    const aboveMid = resolveMeritMatrixBand(4, 1.25);
    assert.deepEqual(aboveMid, { minPct: 5, targetPct: 7, maxPct: 9 });
  });

  it("evaluates proposal guardrails cleanly for compliant vs exception scenarios (including Code on Wages 50% Rule)", () => {
    const band = resolveMeritMatrixBand(4, 1.0); // 8% - 12%

    const compliant = evaluateProposalGuardrails({
      currentAnnualCtc: 1200000,
      proposedHikePct: 10,
      recommendedBand: band,
      maxHikeWithoutExceptionPct: 25,
      proposedBasicRatio: 0.5,
      departmentRemainingBudget: 250000,
    });
    assert.equal(compliant.isGuardrailException, false);
    assert.equal(compliant.labourCode50PctCompliant, true);
    assert.equal(compliant.proposedAnnualCtc, 1320000);
    assert.equal(compliant.proposedMonthlyCtc, 110000);
    assert.equal(compliant.annualIncrementAmount, 120000);

    const violation = evaluateProposalGuardrails({
      currentAnnualCtc: 1200000,
      proposedHikePct: 30, // exceeds band max (12%) AND corporate cap (25%)
      recommendedBand: band,
      maxHikeWithoutExceptionPct: 25,
      proposedBasicRatio: 0.35, // violates India Code on Wages s.2(y) 50% rule
      departmentRemainingBudget: 100000, // 360k increment exceeds 100k pool
    });
    assert.equal(violation.isGuardrailException, true);
    assert.equal(violation.labourCode50PctCompliant, false);
    assert.equal(violation.reasons.length, 4);
  });

  it("calculates whole-month, mid-month pro-rata, and non-retroactive payroll arrears accurately", () => {
    // 1. Whole 2 months retroactive: effective Apr 1, applied Jun 10 => Apr + May (2 months)
    const whole = calculateRetroactiveArrears({
      oldMonthlyCtc: 50000,
      newMonthlyCtc: 60000,
      effectiveDate: "2026-04-01",
      appliedDate: "2026-06-10",
    });
    assert.equal(whole.hasArrears, true);
    assert.equal(whole.monthsCount, 2);
    assert.equal(whole.monthlyDiffAmount, 10000);
    assert.equal(whole.totalArrearAmount, 20000);

    // 2. Mid-month pro-rata: effective Apr 16 (15/30 = 0.5 mo) + May (1.0 mo) = 1.5 months
    const proRata = calculateRetroactiveArrears({
      oldMonthlyCtc: 50000,
      newMonthlyCtc: 60000,
      effectiveDate: "2026-04-16",
      appliedDate: "2026-06-10",
    });
    assert.equal(proRata.hasArrears, true);
    assert.equal(proRata.monthsCount, 1.5);
    assert.equal(proRata.totalArrearAmount, 15000);

    // 3. Same-month or future effectiveDate => zero arrears
    const currentMonth = calculateRetroactiveArrears({
      oldMonthlyCtc: 50000,
      newMonthlyCtc: 60000,
      effectiveDate: "2026-06-01",
      appliedDate: "2026-06-10",
    });
    assert.equal(currentMonth.hasArrears, false);
    assert.equal(currentMonth.monthsCount, 0);
    assert.equal(currentMonth.totalArrearAmount, 0);
  });
});
