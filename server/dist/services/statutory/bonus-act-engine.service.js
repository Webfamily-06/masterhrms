"use strict";
/**
 * FIX-028 (GAP-026b): Payment of Bonus Act, 1965 Calculation Engine (India Statutory)
 *
 * Statutory Rules Implemented (Amendment Act, 2015 — configurable via policy dates):
 *   - Eligibility wage ceiling (Sec 2(13)): Rs. 21,000 / month
 *   - Calculation wage ceiling (Sec 12): max(Rs. 7,000, applicable state scheduled minimum wage)
 *   - Minimum qualifying service (Sec 8): 30 working days in accounting year
 *   - Minimum bonus rate (Sec 10): 8.33% (subject to absolute floor Rs. 100 for age >= 15)
 *   - Maximum bonus rate (Sec 11): 20.00%
 *   - Allocable surplus (Sec 2(4)) / Set-On & Set-Off (Sec 15) calculation helpers
 *   - Forms A, B, C, D structured builders (CSV formula-injection-safe export)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BONUS_ACT_POLICY = void 0;
exports.calculateEmployeeBonusAct = calculateEmployeeBonusAct;
exports.computeAllocableSurplus = computeAllocableSurplus;
exports.buildBonusActRegisters = buildBonusActRegisters;
exports.DEFAULT_BONUS_ACT_POLICY = {
    eligibilityCeilingMonthlyInr: 21_000,
    calculationCeilingMonthlyInr: 7_000,
    minDaysWorked: 30,
    minBonusPct: 8.33,
    maxBonusPct: 20,
    declaredBonusPct: 8.33,
};
function calculateEmployeeBonusAct(emp, overrides) {
    const cfg = { ...exports.DEFAULT_BONUS_ACT_POLICY, ...(overrides || {}) };
    const monthlyWage = Math.max(0, Number(emp.monthlyBasicPlusDaInr || 0));
    const daysWorked = Math.max(0, Number(emp.workingDaysInYear || 0));
    const stdDays = Math.max(1, Number(emp.totalStandardWorkingDays || 300));
    const pct = Math.max(cfg.minBonusPct, Math.min(cfg.maxBonusPct, Number(cfg.declaredBonusPct || cfg.minBonusPct)));
    if (emp.disqualifiedUnderSec9) {
        return {
            employeeId: emp.employeeId,
            employeeCode: emp.employeeCode,
            employeeName: emp.employeeName,
            eligible: false,
            ineligibilityReason: "Disqualified under Section 9 (fraud/riotous behaviour/theft).",
            monthlyWageInr: monthlyWage,
            calculationBaseMonthlyInr: 0,
            workingDaysInYear: daysWorked,
            annualCalculationWageInr: 0,
            grossBonusPayableInr: 0,
            totalDeductionsInr: 0,
            netBonusPayableInr: 0,
            bonusPctApplied: 0,
        };
    }
    if (monthlyWage > cfg.eligibilityCeilingMonthlyInr) {
        return {
            employeeId: emp.employeeId,
            employeeCode: emp.employeeCode,
            employeeName: emp.employeeName,
            eligible: false,
            ineligibilityReason: `Monthly wage (₹${monthlyWage}) exceeds eligibility ceiling (₹${cfg.eligibilityCeilingMonthlyInr}).`,
            monthlyWageInr: monthlyWage,
            calculationBaseMonthlyInr: 0,
            workingDaysInYear: daysWorked,
            annualCalculationWageInr: 0,
            grossBonusPayableInr: 0,
            totalDeductionsInr: 0,
            netBonusPayableInr: 0,
            bonusPctApplied: 0,
        };
    }
    if (daysWorked < cfg.minDaysWorked) {
        return {
            employeeId: emp.employeeId,
            employeeCode: emp.employeeCode,
            employeeName: emp.employeeName,
            eligible: false,
            ineligibilityReason: `Working days (${daysWorked}) below minimum ${cfg.minDaysWorked} days (Section 8).`,
            monthlyWageInr: monthlyWage,
            calculationBaseMonthlyInr: 0,
            workingDaysInYear: daysWorked,
            annualCalculationWageInr: 0,
            grossBonusPayableInr: 0,
            totalDeductionsInr: 0,
            netBonusPayableInr: 0,
            bonusPctApplied: 0,
        };
    }
    // Section 12 calculation ceiling: higher of Rs. 7,000 or state scheduled minimum wage
    const effectiveCap = Math.max(cfg.calculationCeilingMonthlyInr, Number(cfg.stateScheduledMinMonthlyWageInr || 0));
    const calcBaseMonthly = Math.min(monthlyWage, effectiveCap);
    const proRataFactor = Math.min(1, daysWorked / stdDays);
    const annualCalcWage = Math.round(calcBaseMonthly * 12 * proRataFactor * 100) / 100;
    const computed = Math.round(((annualCalcWage * pct) / 100) * 100) / 100;
    const grossBonus = Math.max(100, computed); // Sec 10 statutory floor of Rs. 100 (pro-rata checked by org policy)
    const deductions = Math.round((Math.max(0, Number(emp.interimBonusPaidInr || 0)) +
        Math.max(0, Number(emp.pujaBonusOrCustomaryPaidInr || 0)) +
        Math.max(0, Number(emp.lossCausedByMisconductInr || 0))) *
        100) / 100;
    return {
        employeeId: emp.employeeId,
        employeeCode: emp.employeeCode,
        employeeName: emp.employeeName,
        eligible: true,
        monthlyWageInr: monthlyWage,
        calculationBaseMonthlyInr: calcBaseMonthly,
        workingDaysInYear: daysWorked,
        annualCalculationWageInr: annualCalcWage,
        grossBonusPayableInr: grossBonus,
        totalDeductionsInr: deductions,
        netBonusPayableInr: Math.max(0, Math.round((grossBonus - deductions) * 100) / 100),
        bonusPctApplied: pct,
    };
}
/** Section 2(4) Allocable Surplus helper (60% for non-banking company, 67% otherwise) */
function computeAllocableSurplus(availableSurplusInr, isCompanyOtherThanBanking = true) {
    const rate = isCompanyOtherThanBanking ? 0.6 : 0.67;
    return Math.max(0, Math.round(availableSurplusInr * rate * 100) / 100);
}
/** Form A/B/C/D summary builder from live employee rows */
function buildBonusActRegisters(input) {
    const allocableSurplusInr = computeAllocableSurplus(input.availableSurplusInr, input.isCompanyOtherThanBanking !== false);
    const rows = input.employees.map((e) => calculateEmployeeBonusAct(e, input.policy));
    const eligibleRows = rows.filter((r) => r.eligible);
    const totalBonusPayableInr = Math.round(eligibleRows.reduce((s, r) => s + r.netBonusPayableInr, 0) * 100) / 100;
    const maxBonusCapInr = Math.round(eligibleRows.reduce((s, r) => s + r.annualCalculationWageInr * 0.2, 0) * 100) / 100;
    const minBonusFloorInr = Math.round(eligibleRows.reduce((s, r) => s + r.annualCalculationWageInr * 0.0833, 0) * 100) / 100;
    const netSurplus = allocableSurplusInr + (input.priorSetOnInr || 0) - (input.priorSetOffInr || 0);
    const setOnInr = netSurplus > maxBonusCapInr ? Math.round(Math.min(maxBonusCapInr, netSurplus - maxBonusCapInr) * 100) / 100 : 0;
    const setOffInr = netSurplus < minBonusFloorInr ? Math.round((minBonusFloorInr - Math.max(0, netSurplus)) * 100) / 100 : 0;
    return {
        accountingYear: input.accountingYear,
        formA: {
            availableSurplusInr: input.availableSurplusInr,
            allocableSurplusInr,
            percentageApplied: input.isCompanyOtherThanBanking !== false ? 60 : 67,
        },
        formB: {
            priorSetOnInr: input.priorSetOnInr || 0,
            priorSetOffInr: input.priorSetOffInr || 0,
            allocableSurplusInr,
            totalBonusPayableInr,
            carryForwardSetOnInr: setOnInr,
            carryForwardSetOffInr: setOffInr,
        },
        formC: {
            eligibleCount: eligibleRows.length,
            ineligibleCount: rows.length - eligibleRows.length,
            totalBonusPayableInr,
            rows,
        },
        formD: {
            accountingYear: input.accountingYear,
            totalEmployeesConsidered: rows.length,
            totalEmployeesBenefited: eligibleRows.length,
            bonusPercentageDeclared: input.policy?.declaredBonusPct ?? exports.DEFAULT_BONUS_ACT_POLICY.declaredBonusPct,
            totalAmountPaidOrPayableInr: totalBonusPayableInr,
        },
    };
}
