"use strict";
/**
 * FIX-055 (GAP-047): Leave Clubbing Rules, Optional Holiday Quota & State Holiday Filtering.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateLeaveClubbing = validateLeaveClubbing;
exports.validateOptionalHolidayQuota = validateOptionalHolidayQuota;
exports.filterHolidaysForEmployeeState = filterHolidaysForEmployeeState;
function validateLeaveClubbing(requestedType, adjacentTypes, rules) {
    const reqNorm = String(requestedType || "").trim().toUpperCase();
    for (const adj of adjacentTypes) {
        const adjNorm = String(adj || "").trim().toUpperCase();
        if (!adjNorm || adjNorm === reqNorm)
            continue;
        const rule = rules.find((r) => (r.leaveTypeA.toUpperCase() === reqNorm && r.leaveTypeB.toUpperCase() === adjNorm) ||
            (r.leaveTypeB.toUpperCase() === reqNorm && r.leaveTypeA.toUpperCase() === adjNorm));
        if (rule && !rule.allowed) {
            return {
                ok: false,
                blockedWith: adjNorm,
                reason: `Leave type '${reqNorm}' cannot be clubbed consecutively with '${adjNorm}'.`,
            };
        }
    }
    return { ok: true };
}
function validateOptionalHolidayQuota(usedThisYear, annualQuota) {
    const remaining = Math.max(0, annualQuota - usedThisYear);
    if (usedThisYear >= annualQuota) {
        return { ok: false, remaining: 0, reason: `Annual optional/restricted holiday quota (${annualQuota}) exhausted.` };
    }
    return { ok: true, remaining: remaining - 1 };
}
function filterHolidaysForEmployeeState(holidays, employeeStateCode) {
    const st = String(employeeStateCode || "").trim().toUpperCase();
    return holidays.filter((h) => {
        const codes = Array.isArray(h.stateCodes) ? h.stateCodes.map((c) => String(c).trim().toUpperCase()).filter(Boolean) : [];
        if (codes.length === 0 || codes.includes("ALL"))
            return true;
        return st ? codes.includes(st) : false;
    });
}
