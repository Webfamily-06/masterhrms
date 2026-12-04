"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const appraisal_comp_engine_service_1 = require("../appraisal-comp-engine.service");
(0, node_test_1.describe)("Wave 1 Enterprise Appraisal (A1) & Compensation (A2) Engine", () => {
    (0, node_test_1.it)("computes full 4-stage weighted appraisal score accurately", () => {
        // Default weights: self 20%, manager 50%, peer360 20%, skipManager 10%
        const score = (0, appraisal_comp_engine_service_1.computeWeightedAppraisalScore)({
            selfScore: 4.0,
            managerScore: 4.5,
            peer360Score: 4.0,
            skipManagerScore: 5.0,
        });
        // 0.80 + 2.25 + 0.80 + 0.50 = 4.35
        strict_1.default.equal(score, 4.35);
    });
    (0, node_test_1.it)("renormalizes weighted appraisal score cleanly when partial stages are submitted", () => {
        // Only self (weight 20) + manager (weight 50) => total weight 70
        // (20/70)*4.0 + (50/70)*3.0 = 230 / 70 = 3.2857 -> 3.29
        const partial = (0, appraisal_comp_engine_service_1.computeWeightedAppraisalScore)({
            selfScore: 4.0,
            managerScore: 3.0,
            peer360Score: null,
            skipManagerScore: null,
        });
        strict_1.default.equal(partial, 3.29);
        const empty = (0, appraisal_comp_engine_service_1.computeWeightedAppraisalScore)({});
        strict_1.default.equal(empty, 0);
    });
    (0, node_test_1.it)("resolves canonical 3x3 9-Box Talent Grid placements across performance & potential bands", () => {
        const star = (0, appraisal_comp_engine_service_1.resolveNineBoxCell)(4.5, "high");
        strict_1.default.equal(star.cellKey, "star");
        strict_1.default.equal(star.performanceBand, "high");
        strict_1.default.equal(star.potentialBand, "high");
        const core = (0, appraisal_comp_engine_service_1.resolveNineBoxCell)(3.2, "medium");
        strict_1.default.equal(core.cellKey, "core_player");
        strict_1.default.equal(core.performanceBand, "medium");
        strict_1.default.equal(core.potentialBand, "medium");
        const risk = (0, appraisal_comp_engine_service_1.resolveNineBoxCell)(2.0, "low");
        strict_1.default.equal(risk.cellKey, "underperformer");
        strict_1.default.equal(risk.performanceBand, "low");
        strict_1.default.equal(risk.potentialBand, "low");
        const expert = (0, appraisal_comp_engine_service_1.resolveNineBoxCell)(4.3, "low");
        strict_1.default.equal(expert.cellKey, "trusted_expert");
        const enigma = (0, appraisal_comp_engine_service_1.resolveNineBoxCell)(2.1, "high");
        strict_1.default.equal(enigma.cellKey, "enigma");
    });
    (0, node_test_1.it)("computes Bell Curve actual vs target variance percentages", () => {
        // 10 employees: 1x5 (10%), 2x4 (20%), 5x3 (50%), 1x2 (10%), 1x1 (10%)
        const dist = (0, appraisal_comp_engine_service_1.computeBellCurveVariance)([5, 4.2, 3.8, 3.1, 3.0, 2.9, 3.2, 3.0, 2.1, 1.2]);
        const r5 = dist.find((d) => d.rating === 5);
        const r4 = dist.find((d) => d.rating === 4);
        const r3 = dist.find((d) => d.rating === 3);
        const r1 = dist.find((d) => d.rating === 1);
        strict_1.default.equal(r5.count, 1);
        strict_1.default.equal(r5.actualPct, 10);
        strict_1.default.equal(r5.variancePct, 0); // target 10%
        strict_1.default.equal(r4.count, 2);
        strict_1.default.equal(r4.actualPct, 20);
        strict_1.default.equal(r4.variancePct, -5); // target 25%
        strict_1.default.equal(r3.count, 5);
        strict_1.default.equal(r3.actualPct, 50);
        strict_1.default.equal(r3.variancePct, 0); // target 50%
        strict_1.default.equal(r1.count, 1);
        strict_1.default.equal(r1.actualPct, 10);
        strict_1.default.equal(r1.variancePct, 5); // target 5%
    });
    (0, node_test_1.it)("computes Compa-Ratio and selects correct Rating x Compa-Ratio Merit Matrix band", () => {
        strict_1.default.equal((0, appraisal_comp_engine_service_1.computeCompaRatio)(820000, 1000000), 0.82);
        strict_1.default.equal((0, appraisal_comp_engine_service_1.computeCompaRatio)(1000000, 1000000), 1.0);
        strict_1.default.equal((0, appraisal_comp_engine_service_1.computeCompaRatio)(1250000, 1000000), 1.25);
        strict_1.default.equal((0, appraisal_comp_engine_service_1.computeCompaRatio)(900000, 0), 1.0);
        const belowMid = (0, appraisal_comp_engine_service_1.resolveMeritMatrixBand)(5, 0.82);
        strict_1.default.deepEqual(belowMid, { minPct: 14, targetPct: 18, maxPct: 22 });
        const atMid = (0, appraisal_comp_engine_service_1.resolveMeritMatrixBand)(4, 1.0);
        strict_1.default.deepEqual(atMid, { minPct: 8, targetPct: 10, maxPct: 12 });
        const aboveMid = (0, appraisal_comp_engine_service_1.resolveMeritMatrixBand)(4, 1.25);
        strict_1.default.deepEqual(aboveMid, { minPct: 5, targetPct: 7, maxPct: 9 });
    });
    (0, node_test_1.it)("evaluates proposal guardrails cleanly for compliant vs exception scenarios (including Code on Wages 50% Rule)", () => {
        const band = (0, appraisal_comp_engine_service_1.resolveMeritMatrixBand)(4, 1.0); // 8% - 12%
        const compliant = (0, appraisal_comp_engine_service_1.evaluateProposalGuardrails)({
            currentAnnualCtc: 1200000,
            proposedHikePct: 10,
            recommendedBand: band,
            maxHikeWithoutExceptionPct: 25,
            proposedBasicRatio: 0.5,
            departmentRemainingBudget: 250000,
        });
        strict_1.default.equal(compliant.isGuardrailException, false);
        strict_1.default.equal(compliant.labourCode50PctCompliant, true);
        strict_1.default.equal(compliant.proposedAnnualCtc, 1320000);
        strict_1.default.equal(compliant.proposedMonthlyCtc, 110000);
        strict_1.default.equal(compliant.annualIncrementAmount, 120000);
        const violation = (0, appraisal_comp_engine_service_1.evaluateProposalGuardrails)({
            currentAnnualCtc: 1200000,
            proposedHikePct: 30, // exceeds band max (12%) AND corporate cap (25%)
            recommendedBand: band,
            maxHikeWithoutExceptionPct: 25,
            proposedBasicRatio: 0.35, // violates India Code on Wages s.2(y) 50% rule
            departmentRemainingBudget: 100000, // 360k increment exceeds 100k pool
        });
        strict_1.default.equal(violation.isGuardrailException, true);
        strict_1.default.equal(violation.labourCode50PctCompliant, false);
        strict_1.default.equal(violation.reasons.length, 4);
    });
    (0, node_test_1.it)("calculates whole-month, mid-month pro-rata, and non-retroactive payroll arrears accurately", () => {
        // 1. Whole 2 months retroactive: effective Apr 1, applied Jun 10 => Apr + May (2 months)
        const whole = (0, appraisal_comp_engine_service_1.calculateRetroactiveArrears)({
            oldMonthlyCtc: 50000,
            newMonthlyCtc: 60000,
            effectiveDate: "2026-04-01",
            appliedDate: "2026-06-10",
        });
        strict_1.default.equal(whole.hasArrears, true);
        strict_1.default.equal(whole.monthsCount, 2);
        strict_1.default.equal(whole.monthlyDiffAmount, 10000);
        strict_1.default.equal(whole.totalArrearAmount, 20000);
        // 2. Mid-month pro-rata: effective Apr 16 (15/30 = 0.5 mo) + May (1.0 mo) = 1.5 months
        const proRata = (0, appraisal_comp_engine_service_1.calculateRetroactiveArrears)({
            oldMonthlyCtc: 50000,
            newMonthlyCtc: 60000,
            effectiveDate: "2026-04-16",
            appliedDate: "2026-06-10",
        });
        strict_1.default.equal(proRata.hasArrears, true);
        strict_1.default.equal(proRata.monthsCount, 1.5);
        strict_1.default.equal(proRata.totalArrearAmount, 15000);
        // 3. Same-month or future effectiveDate => zero arrears
        const currentMonth = (0, appraisal_comp_engine_service_1.calculateRetroactiveArrears)({
            oldMonthlyCtc: 50000,
            newMonthlyCtc: 60000,
            effectiveDate: "2026-06-01",
            appliedDate: "2026-06-10",
        });
        strict_1.default.equal(currentMonth.hasArrears, false);
        strict_1.default.equal(currentMonth.monthsCount, 0);
        strict_1.default.equal(currentMonth.totalArrearAmount, 0);
    });
});
