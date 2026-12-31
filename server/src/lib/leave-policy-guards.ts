/**
 * FIX-055 (GAP-047): Leave Clubbing Rules, Optional Holiday Quota & State Holiday Filtering.
 */

export interface ClubbingRule {
  leaveTypeA: string;
  leaveTypeB: string;
  allowed: boolean;
}

export function validateLeaveClubbing(
  requestedType: string,
  adjacentTypes: string[],
  rules: ClubbingRule[]
): { ok: boolean; blockedWith?: string; reason?: string } {
  const reqNorm = String(requestedType || "").trim().toUpperCase();
  for (const adj of adjacentTypes) {
    const adjNorm = String(adj || "").trim().toUpperCase();
    if (!adjNorm || adjNorm === reqNorm) continue;
    const rule = rules.find(
      (r) =>
        (r.leaveTypeA.toUpperCase() === reqNorm && r.leaveTypeB.toUpperCase() === adjNorm) ||
        (r.leaveTypeB.toUpperCase() === reqNorm && r.leaveTypeA.toUpperCase() === adjNorm)
    );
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

export function validateOptionalHolidayQuota(
  usedThisYear: number,
  annualQuota: number,
  requestedDays: number = 1
): { ok: boolean; remaining: number; reason?: string } {
  const used = Math.max(0, Number(usedThisYear || 0));
  const quota = Math.max(0, Number(annualQuota || 0));
  const requested = Math.max(0, Number(requestedDays ?? 1));
  const remaining = Math.max(0, Number((quota - used).toFixed(2)));
  if (used >= quota) {
    return {
      ok: false,
      remaining: 0,
      reason: `Annual optional/restricted holiday quota (${quota}) exhausted.`,
    };
  }
  if (Number((used + requested).toFixed(2)) > quota) {
    return {
      ok: false,
      remaining,
      reason: `Annual optional/restricted holiday quota (${quota} day(s)) exceeded: ${used} day(s) used + ${requested} day(s) requested exceeds annual limit.`,
    };
  }
  return {
    ok: true,
    remaining: Math.max(0, Number((remaining - requested).toFixed(2))),
  };
}

export function isOptionalOrRestrictedHolidayType(type?: string | null): boolean {
  const norm = String(type || "").trim().toLowerCase();
  if (!norm) return false;
  return /\b(optional|restricted)\b/i.test(norm);
}

export function filterHolidaysForEmployeeState<T extends { stateCodes?: string[] | null }>(
  holidays: T[],
  employeeStateCode?: string | string[] | null
): T[] {
  const candidateStates = (Array.isArray(employeeStateCode) ? employeeStateCode : [employeeStateCode])
    .map((s) => String(s || "").trim().toUpperCase())
    .filter(Boolean);

  return holidays.filter((h) => {
    const codes = Array.isArray(h.stateCodes)
      ? h.stateCodes.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
      : [];
    if (codes.length === 0 || codes.includes("ALL")) return true;
    return candidateStates.some((st) => codes.includes(st));
  });
}

export function isHolidayApplicableToEmployee(
  holiday: {
    type?: string | null;
    status?: string | null;
    branchIds?: string[] | null;
    stateCodes?: string[] | null;
  },
  employee?: {
    branchId?: string | null;
    state?: string | null;
    workStateCode?: string | null;
  } | null,
  options?: { excludeOptionalRestricted?: boolean }
): boolean {
  if (holiday.status && String(holiday.status).toLowerCase() !== "active") {
    return false;
  }
  if (options?.excludeOptionalRestricted !== false && isOptionalOrRestrictedHolidayType(holiday.type)) {
    return false;
  }
  const branchIds = Array.isArray(holiday.branchIds) ? holiday.branchIds.filter(Boolean) : [];
  if (branchIds.length > 0) {
    if (!employee?.branchId || !branchIds.includes(employee.branchId)) {
      return false;
    }
  }
  const stateMatches = filterHolidaysForEmployeeState(
    [holiday],
    [employee?.workStateCode || "", employee?.state || ""]
  );
  return stateMatches.length > 0;
}
