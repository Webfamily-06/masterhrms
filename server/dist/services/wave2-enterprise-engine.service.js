"use strict";
/**
 * Wave 2 (P1) Complete Enterprise Calculation Engine (A7 – A11)
 * Pure deterministic functions for Benefits/NPS/ESOP, POSH Act 2013 & India Statutory Calendar,
 * Workforce Headcount Budgets, Exit 2.0 Notice Buyout, and CLRA State Minimum Wage Audits.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.INDIA_STATE_MIN_DAILY_WAGES = void 0;
exports.calculateBenefitTopUpDeduction = calculateBenefitTopUpDeduction;
exports.calculateCorporateNpsTaxShield = calculateCorporateNpsTaxShield;
exports.calculateEsopVesting = calculateEsopVesting;
exports.validateIccCommitteeQuorum = validateIccCommitteeQuorum;
exports.computePoshInquiryDeadline = computePoshInquiryDeadline;
exports.generateIndiaStatutoryCalendarForMonth = generateIndiaStatutoryCalendarForMonth;
exports.evaluatePositionBudgetVariance = evaluatePositionBudgetVariance;
exports.calculateNoticeBuyout = calculateNoticeBuyout;
exports.computeAttritionRootCauseBreakdown = computeAttritionRootCauseBreakdown;
exports.getStateMinimumDailyWage = getStateMinimumDailyWage;
exports.evaluateClraWorkerCompliance = evaluateClraWorkerCompliance;
// ---------------------------------------------------------------------------
// A7: BENEFITS ADMINISTRATION (GMC/GPA/GTL TOP-UP, CORPORATE NPS & ESOP)
// ---------------------------------------------------------------------------
function calculateBenefitTopUpDeduction(input) {
    const topUp = Math.max(0, Number(input.topUpSumInsured || 0));
    const rate = Math.max(0, Number(input.ratePct || 0)) / 100;
    const extraDeps = Math.max(0, Number(input.dependentsCount || 0) - 2); // first 2 dependents covered in base rate
    const depFactor = 1 + extraDeps * 0.15;
    const annualEmployeeDeduction = Math.round(topUp * rate * depFactor * 100) / 100;
    const monthlyPayrollDeduction = Math.round((annualEmployeeDeduction / 12) * 100) / 100;
    return { annualEmployeeDeduction, monthlyPayrollDeduction };
}
function calculateCorporateNpsTaxShield(input) {
    const maxAllowedPct = input.taxRegime === "old" ? 10 : 14; // Indian Income-tax 80CCD(2) New Regime 14% cap
    const appliedPct = Math.min(maxAllowedPct, Math.max(0, Number(input.employerNpsPct || 0)));
    const annualTaxFreeContribution = Math.round(Number(input.annualBasicSalary || 0) * (appliedPct / 100));
    return {
        maxAllowedPct,
        appliedPct,
        annualTaxFreeContribution,
        monthlyContribution: Math.round((annualTaxFreeContribution / 12) * 100) / 100,
        cappedByLaw: Number(input.employerNpsPct || 0) > maxAllowedPct,
    };
}
function calculateEsopVesting(input) {
    const grant = new Date(input.grantDate);
    const asOf = input.asOfDate ? new Date(input.asOfDate) : new Date();
    const total = Math.max(0, Number(input.totalOptions || 0));
    const vestingMonths = Math.max(1, Number(input.vestingMonths ?? 48));
    const cliffMonths = Math.max(0, Number(input.cliffMonths ?? 12));
    const exercised = Math.max(0, Number(input.exercisedOptions || 0));
    let monthsElapsed = (asOf.getUTCFullYear() - grant.getUTCFullYear()) * 12 +
        (asOf.getUTCMonth() - grant.getUTCMonth());
    if (asOf.getUTCDate() < grant.getUTCDate()) {
        monthsElapsed -= 1;
    }
    monthsElapsed = Math.max(0, monthsElapsed);
    const isPostCliff = monthsElapsed >= cliffMonths;
    const vestedOptions = !isPostCliff
        ? 0
        : monthsElapsed >= vestingMonths
            ? total
            : Math.floor((total * monthsElapsed) / vestingMonths);
    const unvestedOptions = Math.max(0, total - vestedOptions);
    const exercisableOptions = Math.max(0, vestedOptions - exercised);
    const spreadPerOption = Math.max(0, Number(input.fairMarketValueInr || 0) - Number(input.exercisePriceInr || 0));
    const vestedGainInr = Math.round(vestedOptions * spreadPerOption);
    return {
        monthsElapsed,
        isPostCliff,
        vestedOptions,
        unvestedOptions,
        exercisableOptions,
        vestedPct: total > 0 ? Math.round((vestedOptions / total) * 1000) / 10 : 0,
        vestedGainInr,
    };
}
// ---------------------------------------------------------------------------
// A8: POSH ACT 2013 (ICC QUORUM, 90-DAY SLA) & INDIA STATUTORY CALENDAR
// ---------------------------------------------------------------------------
function validateIccCommitteeQuorum(members) {
    const active = members.filter((m) => m.isActive !== false);
    const presidingCount = active.filter((m) => m.iccRole === "presiding_officer").length;
    const externalCount = active.filter((m) => m.iccRole === "external_ngo_member").length;
    const internalCount = active.filter((m) => m.iccRole === "internal_member").length;
    const gaps = [];
    if (presidingCount < 1)
        gaps.push("POSH Act s.4(2)(a): At least 1 Senior Woman Presiding Officer required.");
    if (internalCount < 2)
        gaps.push("POSH Act s.4(2)(b): At least 2 Internal Committee Members required.");
    if (externalCount < 1)
        gaps.push("POSH Act s.4(2)(c): At least 1 External NGO / Legal Member required.");
    return {
        isCompliant: gaps.length === 0,
        presidingCount,
        externalCount,
        internalCount,
        gaps,
    };
}
function computePoshInquiryDeadline(reportedAt, asOfDate = new Date()) {
    const start = new Date(reportedAt);
    const deadline = new Date(start.getTime() + 90 * 86400000); // Statutory 90-day ceiling u/s 11(4)
    const ref = new Date(asOfDate);
    const daysRemaining = Math.ceil((deadline.getTime() - ref.getTime()) / 86400000);
    return {
        inquiryDeadlineAt: deadline,
        daysRemaining,
        isOverdue: daysRemaining < 0,
        urgency: daysRemaining < 0 ? "overdue" : daysRemaining <= 15 ? "critical" : "on_track",
    };
}
function generateIndiaStatutoryCalendarForMonth(year, month1To12) {
    // Statutory payments for `month` fall due in the following calendar month
    const nextMonthDate = new Date(Date.UTC(year, month1To12, 1)); // month1To12 is 0-indexed next month!
    const dueYear = nextMonthDate.getUTCFullYear();
    const dueMonth = nextMonthDate.getUTCMonth(); // 0..11
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const periodLabel = `${monthNames[(month1To12 - 1 + 12) % 12]} ${year}`;
    const tasks = [
        {
            complianceType: "tds_monthly_deposit",
            title: `Salary TDS Deposit u/s 392 (${periodLabel})`,
            periodLabel,
            dueDate: new Date(Date.UTC(dueYear, dueMonth, 7)),
        },
        {
            complianceType: "epf_ecr",
            title: `EPF Electronic Challan-cum-Return (ECR) — ${periodLabel}`,
            periodLabel,
            dueDate: new Date(Date.UTC(dueYear, dueMonth, 15)),
        },
        {
            complianceType: "esic_challan",
            title: `ESIC Monthly Contribution Filing — ${periodLabel}`,
            periodLabel,
            dueDate: new Date(Date.UTC(dueYear, dueMonth, 15)),
        },
        {
            complianceType: "pt_return",
            title: `State Professional Tax (PT) Monthly Return — ${periodLabel}`,
            periodLabel,
            dueDate: new Date(Date.UTC(dueYear, dueMonth, 20)),
        },
    ];
    // Add quarterly Form 138 / 24Q on quarter-end months (Jun, Sep, Dec, Mar)
    if ([3, 6, 9, 12].includes(month1To12)) {
        const qLabel = month1To12 === 6 ? "Q1" : month1To12 === 9 ? "Q2" : month1To12 === 12 ? "Q3" : "Q4";
        const qDueMonth = month1To12 === 3 ? 4 : dueMonth; // Q4 due May 31; Q1-Q3 due end of following month (Jul 31, Oct 31, Jan 31)
        const lastDayOfDueMonth = new Date(Date.UTC(dueYear, qDueMonth + 1, 0)).getUTCDate();
        tasks.push({
            complianceType: "tds_24q_138",
            title: `Quarterly Salary TDS Statement Form 138 / 24Q (${qLabel} ${year})`,
            periodLabel: `${qLabel} ${year}`,
            dueDate: new Date(Date.UTC(dueYear, qDueMonth, lastDayOfDueMonth)),
        });
    }
    return tasks;
}
// ---------------------------------------------------------------------------
// A9: WORKFORCE PLANNING & HEADCOUNT BUDGET VARIANCE
// ---------------------------------------------------------------------------
function evaluatePositionBudgetVariance(input) {
    const vacantSeats = Math.max(0, input.sanctionedHeadcount - input.filledHeadcount);
    const exceedsHeadcount = input.proposedOpenings > vacantSeats;
    const seatVarianceInr = Math.round((input.targetAnnualCtc - input.budgetedAnnualCtcPerSeat) * 100) / 100;
    const exceedsBudgetPerSeat = seatVarianceInr > 0;
    return {
        vacantSeats,
        exceedsHeadcount,
        seatVarianceInr,
        exceedsBudgetPerSeat,
        requiresFinanceException: exceedsHeadcount || exceedsBudgetPerSeat,
    };
}
// ---------------------------------------------------------------------------
// A10: EXIT 2.0 (NOTICE BUYOUT & ATTRITION ROOT-CAUSE ANALYTICS)
// ---------------------------------------------------------------------------
function calculateNoticeBuyout(input) {
    const reqDays = Math.max(0, Number(input.requiredNoticeDays || 0));
    const served = Math.max(0, Number(input.servedNoticeDays || 0));
    const shortfallDays = Math.max(0, reqDays - served);
    const dailyRate = Math.max(0, Number(input.monthlyBaseSalary || 0)) / 30;
    if (shortfallDays === 0) {
        return { shortfallDays: 0, buyoutAmountInr: 0, buyoutDirection: "none" };
    }
    if (input.employerWaived) {
        return { shortfallDays, buyoutAmountInr: 0, buyoutDirection: "employer_waived" };
    }
    return {
        shortfallDays,
        buyoutAmountInr: Math.round(dailyRate * shortfallDays * 100) / 100,
        buyoutDirection: "employee_pays",
    };
}
function computeAttritionRootCauseBreakdown(records) {
    const total = records.length;
    const reasonMap = new Map();
    let expSum = 0, expCount = 0, mgrSum = 0, mgrCount = 0;
    let eligibleCount = 0, totalBuyout = 0;
    for (const r of records) {
        reasonMap.set(r.primaryExitReason, (reasonMap.get(r.primaryExitReason) || 0) + 1);
        if (typeof r.overallExperienceRating === "number") {
            expSum += r.overallExperienceRating;
            expCount++;
        }
        if (typeof r.managerRating === "number") {
            mgrSum += r.managerRating;
            mgrCount++;
        }
        if (r.rehireEligibility === "eligible")
            eligibleCount++;
        totalBuyout += Number(r.buyoutAmountInr || 0);
    }
    const reasons = Array.from(reasonMap.entries())
        .map(([reason, count]) => ({
        reason,
        count,
        pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }))
        .sort((a, b) => b.count - a.count);
    return {
        totalExits: total,
        reasons,
        avgExperienceRating: expCount > 0 ? Math.round((expSum / expCount) * 100) / 100 : null,
        avgManagerRating: mgrCount > 0 ? Math.round((mgrSum / mgrCount) * 100) / 100 : null,
        boomerangEligibleCount: eligibleCount,
        totalBuyoutRecoveredInr: Math.round(totalBuyout * 100) / 100,
    };
}
// ---------------------------------------------------------------------------
// A11: CONTRACT LABOUR (CLRA) STATE MINIMUM WAGE COMPLIANCE AUDITOR
// ---------------------------------------------------------------------------
exports.INDIA_STATE_MIN_DAILY_WAGES = {
    TN: { unskilled: 520, semi_skilled: 580, skilled: 660, highly_skilled: 750 },
    MH: { unskilled: 540, semi_skilled: 610, skilled: 700, highly_skilled: 790 },
    KA: { unskilled: 560, semi_skilled: 630, skilled: 720, highly_skilled: 810 },
    DL: { unskilled: 690, semi_skilled: 760, skilled: 840, highly_skilled: 920 },
    GJ: { unskilled: 480, semi_skilled: 530, skilled: 600, highly_skilled: 680 },
    TS: { unskilled: 510, semi_skilled: 575, skilled: 655, highly_skilled: 740 },
    DEFAULT: { unskilled: 500, semi_skilled: 570, skilled: 650, highly_skilled: 740 },
};
function getStateMinimumDailyWage(stateCode, skillCategory) {
    const st = exports.INDIA_STATE_MIN_DAILY_WAGES[String(stateCode || "").toUpperCase()] || exports.INDIA_STATE_MIN_DAILY_WAGES.DEFAULT;
    return st[String(skillCategory || "semi_skilled").toLowerCase()] ?? st.semi_skilled;
}
function evaluateClraWorkerCompliance(input) {
    const statutoryMinDailyWageInr = getStateMinimumDailyWage(input.workStateCode, input.skillCategory);
    const dailyWage = Number(input.dailyWageInr || 0);
    const wageCompliant = dailyWage >= statutoryMinDailyWageInr;
    const dailyShortfallInr = wageCompliant ? 0 : Math.round((statutoryMinDailyWageInr - dailyWage) * 100) / 100;
    const asOf = input.asOfDate ? new Date(input.asOfDate) : new Date();
    const gatePassValid = new Date(input.gatePassValidUntil) >= asOf;
    return {
        statutoryMinDailyWageInr,
        wageCompliant,
        dailyShortfallInr,
        gatePassValid,
    };
}
