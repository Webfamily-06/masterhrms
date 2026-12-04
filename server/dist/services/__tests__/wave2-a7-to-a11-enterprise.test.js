"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const wave2_enterprise_engine_service_1 = require("../wave2-enterprise-engine.service");
(0, node_test_1.describe)("Wave 2 (A7 – A11) Enterprise HR Modules Engine", () => {
    (0, node_test_1.it)("A7: calculates benefit top-up deductions, Corporate NPS 80CCD(2) caps, and ESOP cliff/monthly vesting", () => {
        const ded = (0, wave2_enterprise_engine_service_1.calculateBenefitTopUpDeduction)({ topUpSumInsured: 300000, ratePct: 1.5, dependentsCount: 4 });
        // base 4500 * (1 + 2*0.15 = 1.3) = 5850/yr -> 487.5/mo
        strict_1.default.equal(ded.annualEmployeeDeduction, 5850);
        strict_1.default.equal(ded.monthlyPayrollDeduction, 487.5);
        const npsNew = (0, wave2_enterprise_engine_service_1.calculateCorporateNpsTaxShield)({ annualBasicSalary: 1000000, employerNpsPct: 16, taxRegime: "new" });
        strict_1.default.equal(npsNew.maxAllowedPct, 14);
        strict_1.default.equal(npsNew.appliedPct, 14);
        strict_1.default.equal(npsNew.cappedByLaw, true);
        strict_1.default.equal(npsNew.annualTaxFreeContribution, 140000);
        // Pre-cliff (6 months elapsed < 12 month cliff) => 0 vested
        const preCliff = (0, wave2_enterprise_engine_service_1.calculateEsopVesting)({
            totalOptions: 4800,
            grantDate: "2026-01-01",
            asOfDate: "2026-07-01",
            vestingMonths: 48,
            cliffMonths: 12,
            exercisePriceInr: 10,
            fairMarketValueInr: 210,
        });
        strict_1.default.equal(preCliff.isPostCliff, false);
        strict_1.default.equal(preCliff.vestedOptions, 0);
        // Post-cliff (24 months elapsed of 48 => 50% vested = 2400 options * 200 spread = INR 4,80,000)
        const postCliff = (0, wave2_enterprise_engine_service_1.calculateEsopVesting)({
            totalOptions: 4800,
            grantDate: "2024-01-01",
            asOfDate: "2026-01-15",
            vestingMonths: 48,
            cliffMonths: 12,
            exercisePriceInr: 10,
            fairMarketValueInr: 210,
        });
        strict_1.default.equal(postCliff.isPostCliff, true);
        strict_1.default.equal(postCliff.vestedOptions, 2400);
        strict_1.default.equal(postCliff.vestedGainInr, 480000);
    });
    (0, node_test_1.it)("A8: validates POSH ICC quorum, enforces 90-day inquiry SLA, and generates India statutory deadlines", () => {
        const badQuorum = (0, wave2_enterprise_engine_service_1.validateIccCommitteeQuorum)([{ iccRole: "internal_member" }]);
        strict_1.default.equal(badQuorum.isCompliant, false);
        strict_1.default.equal(badQuorum.gaps.length, 3);
        const okQuorum = (0, wave2_enterprise_engine_service_1.validateIccCommitteeQuorum)([
            { iccRole: "presiding_officer" },
            { iccRole: "internal_member" },
            { iccRole: "internal_member" },
            { iccRole: "external_ngo_member" },
        ]);
        strict_1.default.equal(okQuorum.isCompliant, true);
        const sla = (0, wave2_enterprise_engine_service_1.computePoshInquiryDeadline)("2026-01-01", "2026-03-20");
        strict_1.default.equal(sla.isOverdue, false);
        strict_1.default.equal(sla.urgency, "critical"); // 12 days left
        const cal = (0, wave2_enterprise_engine_service_1.generateIndiaStatutoryCalendarForMonth)(2026, 6); // June (quarter end => includes Q1 Form 138!)
        strict_1.default.equal(cal.length, 5);
        strict_1.default.ok(cal.some((t) => t.complianceType === "epf_ecr"));
        strict_1.default.ok(cal.some((t) => t.complianceType === "tds_24q_138"));
    });
    (0, node_test_1.it)("A9: flags headcount and CTC budget variances on manpower requisitions", () => {
        const within = (0, wave2_enterprise_engine_service_1.evaluatePositionBudgetVariance)({
            sanctionedHeadcount: 5,
            filledHeadcount: 3,
            budgetedAnnualCtcPerSeat: 1000000,
            proposedOpenings: 2,
            targetAnnualCtc: 950000,
        });
        strict_1.default.equal(within.vacantSeats, 2);
        strict_1.default.equal(within.requiresFinanceException, false);
        const over = (0, wave2_enterprise_engine_service_1.evaluatePositionBudgetVariance)({
            sanctionedHeadcount: 5,
            filledHeadcount: 4,
            budgetedAnnualCtcPerSeat: 1000000,
            proposedOpenings: 2,
            targetAnnualCtc: 1200000,
        });
        strict_1.default.equal(over.exceedsHeadcount, true);
        strict_1.default.equal(over.exceedsBudgetPerSeat, true);
        strict_1.default.equal(over.requiresFinanceException, true);
    });
    (0, node_test_1.it)("A10: computes notice-period shortfall buyouts and attrition root-cause breakdown", () => {
        const buyout = (0, wave2_enterprise_engine_service_1.calculateNoticeBuyout)({
            requiredNoticeDays: 60,
            servedNoticeDays: 30,
            monthlyBaseSalary: 90000,
        });
        strict_1.default.equal(buyout.shortfallDays, 30);
        strict_1.default.equal(buyout.buyoutAmountInr, 90000);
        strict_1.default.equal(buyout.buyoutDirection, "employee_pays");
        const waived = (0, wave2_enterprise_engine_service_1.calculateNoticeBuyout)({
            requiredNoticeDays: 60,
            servedNoticeDays: 30,
            monthlyBaseSalary: 90000,
            employerWaived: true,
        });
        strict_1.default.equal(waived.buyoutAmountInr, 0);
        strict_1.default.equal(waived.buyoutDirection, "employer_waived");
        const analytics = (0, wave2_enterprise_engine_service_1.computeAttritionRootCauseBreakdown)([
            { primaryExitReason: "compensation", overallExperienceRating: 3, managerRating: 4, rehireEligibility: "eligible", buyoutAmountInr: 45000 },
            { primaryExitReason: "compensation", overallExperienceRating: 4, managerRating: 4, rehireEligibility: "eligible", buyoutAmountInr: 0 },
            { primaryExitReason: "career_growth", overallExperienceRating: 5, managerRating: 5, rehireEligibility: "not_eligible", buyoutAmountInr: 0 },
        ]);
        strict_1.default.equal(analytics.totalExits, 3);
        strict_1.default.equal(analytics.reasons[0].reason, "compensation");
        strict_1.default.equal(analytics.boomerangEligibleCount, 2);
        strict_1.default.equal(analytics.totalBuyoutRecoveredInr, 45000);
    });
    (0, node_test_1.it)("A11: audits CLRA contract worker wages against India state minimum daily wages & gate-pass expiry", () => {
        const compliant = (0, wave2_enterprise_engine_service_1.evaluateClraWorkerCompliance)({
            dailyWageInr: 620,
            workStateCode: "TN",
            skillCategory: "semi_skilled", // TN min = 580
            gatePassValidUntil: "2027-01-01",
            asOfDate: "2026-11-29",
        });
        strict_1.default.equal(compliant.wageCompliant, true);
        strict_1.default.equal(compliant.dailyShortfallInr, 0);
        strict_1.default.equal(compliant.gatePassValid, true);
        const violation = (0, wave2_enterprise_engine_service_1.evaluateClraWorkerCompliance)({
            dailyWageInr: 500,
            workStateCode: "DL",
            skillCategory: "skilled", // DL skilled min = 840
            gatePassValidUntil: "2026-01-01",
            asOfDate: "2026-11-29",
        });
        strict_1.default.equal(violation.wageCompliant, false);
        strict_1.default.equal(violation.dailyShortfallInr, 340);
        strict_1.default.equal(violation.gatePassValid, false);
    });
});
