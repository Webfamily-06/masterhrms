/**
 * FIX-064 (GAP-056): Retroactive Salary Revision Arrears Integration Service
 *
 * Bridges `compensation-planning.routes.ts` salary revision application with
 * `retro-arrears-calculator.service.ts`:
 * - Detects locked/paid payroll periods between effectiveDate and appliedDate.
 * - Computes exact month-by-month gross/basic deltas + statutory EPF (12% capped at 15,000 basic)
 *   and ESI (0.75% when applicable) deltas.
 * - Prevents duplicate `PayrollArrearEntry` generation per `(tenantId, compProposalId)`.
 * - Writes an audit trail entry for every created arrear entry.
 */

import { AuditService } from "../audit.service";
import {
  calculateRetroactiveArrears as calculateStatutoryRetroArrears,
  type RetroMonthInput,
} from "./retro-arrears-calculator.service";

const LOCKED_PAYROLL_STATUSES = new Set([
  "locked",
  "completed",
  "paid",
  "disbursed",
  "approved",
  "finalized",
]);

export interface RevisionArrearsParams {
  tenantId: string;
  actorId: string;
  employeeId: string;
  compProposalId: string;
  cycleCode: string;
  proposedHikePct: number;
  oldMonthlyCtc: number;
  newMonthlyCtc: number;
  oldBasicMonthly?: number;
  newBasicMonthly?: number;
  epfApplicable?: boolean;
  esiApplicable?: boolean;
  effectiveDate: Date;
  appliedDate: Date;
}

export interface RevisionArrearsResult {
  hasArrears: boolean;
  duplicateSkipped: boolean;
  lockedMonthsCount: number;
  monthsCount: number;
  totalGrossArrear: number;
  totalEmployeeEpfDelta: number;
  totalEmployeeEsiDelta: number;
  totalNetPayableArrear: number;
  entry: any | null;
}

/**
 * Enumerates calendar (year, month) tuples strictly prior to `appliedDate` starting from `effectiveDate`.
 */
export function enumerateRetroactiveMonths(effectiveDate: Date, appliedDate: Date): Array<{ year: number; month: number }> {
  const eff = new Date(effectiveDate);
  const app = new Date(appliedDate);
  if (Number.isNaN(eff.getTime()) || Number.isNaN(app.getTime()) || eff >= app) {
    return [];
  }
  const result: Array<{ year: number; month: number }> = [];
  let y = eff.getUTCFullYear();
  let m = eff.getUTCMonth() + 1; // 1..12
  const endY = app.getUTCFullYear();
  const endM = app.getUTCMonth() + 1;

  while (y < endY || (y === endY && m < endM)) {
    result.push({ year: y, month: m });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (result.length >= 24) break; // Safety cap for 2-year retro window
  }
  return result;
}

export async function computeAndPersistRevisionArrears(
  db: any,
  params: RevisionArrearsParams
): Promise<RevisionArrearsResult> {
  const {
    tenantId,
    actorId,
    employeeId,
    compProposalId,
    cycleCode,
    proposedHikePct,
    oldMonthlyCtc,
    newMonthlyCtc,
    effectiveDate,
    appliedDate,
  } = params;

  const monthlyDiff = Math.round((newMonthlyCtc - oldMonthlyCtc) * 100) / 100;
  const candidateMonths = enumerateRetroactiveMonths(effectiveDate, appliedDate);
  if (monthlyDiff <= 0 || candidateMonths.length === 0) {
    return {
      hasArrears: false,
      duplicateSkipped: false,
      lockedMonthsCount: 0,
      monthsCount: 0,
      totalGrossArrear: 0,
      totalEmployeeEpfDelta: 0,
      totalEmployeeEsiDelta: 0,
      totalNetPayableArrear: 0,
      entry: null,
    };
  }

  // Idempotency guard: prevent duplicate arrear generation for the same proposal
  const existing = await db.payrollArrearEntry.findFirst({
    where: {
      tenantId,
      compProposalId,
      status: { not: "cancelled" },
    },
  });
  if (existing) {
    return {
      hasArrears: true,
      duplicateSkipped: true,
      lockedMonthsCount: Number(existing.monthsCount || 0),
      monthsCount: Number(existing.monthsCount || 0),
      totalGrossArrear: Number(existing.totalArrearAmount || 0),
      totalEmployeeEpfDelta: 0,
      totalEmployeeEsiDelta: 0,
      totalNetPayableArrear: Number(existing.totalArrearAmount || 0),
      entry: existing,
    };
  }

  // Inspect payroll runs for the tenant to distinguish locked/disbursed periods from open periods
  const payrollRuns =
    typeof db.payrollRun?.findMany === "function"
      ? await db.payrollRun.findMany({
          where: {
            tenantId,
            year: { in: Array.from(new Set(candidateMonths.map((c) => c.year))) },
          },
          select: { id: true, month: true, year: true, status: true },
        })
      : [];

  const lockedMonthKeys = new Set<string>();
  for (const run of payrollRuns as any[]) {
    if (LOCKED_PAYROLL_STATUSES.has(String(run.status || "").toLowerCase())) {
      lockedMonthKeys.add(`${run.year}-${run.month}`);
    }
  }

  // If tenant has payroll runs, restrict arrears to locked/paid months so open periods recalculate naturally;
  // if no historical payroll runs exist yet in DB for those months, include all elapsed retroactive months.
  const retroMonthsToProcess =
    lockedMonthKeys.size > 0
      ? candidateMonths.filter((c) => lockedMonthKeys.has(`${c.year}-${c.month}`))
      : candidateMonths;

  if (retroMonthsToProcess.length === 0) {
    return {
      hasArrears: false,
      duplicateSkipped: false,
      lockedMonthsCount: 0,
      monthsCount: 0,
      totalGrossArrear: 0,
      totalEmployeeEpfDelta: 0,
      totalEmployeeEsiDelta: 0,
      totalNetPayableArrear: 0,
      entry: null,
    };
  }

  // Default 50% Basic per Code on Wages when explicit Basic amounts aren't provided
  const oldBasicMonthly = params.oldBasicMonthly ?? Math.round(oldMonthlyCtc * 0.5 * 100) / 100;
  const newBasicMonthly = params.newBasicMonthly ?? Math.round(newMonthlyCtc * 0.5 * 100) / 100;
  const epfApplicable = params.epfApplicable ?? true;
  const esiApplicable = params.esiApplicable ?? newMonthlyCtc <= 21_000;

  const monthInputs: RetroMonthInput[] = retroMonthsToProcess.map((m) => ({
    month: m.month,
    year: m.year,
    paidDaysRatio: 1,
    oldBasicMonthly,
    oldGrossMonthly: oldMonthlyCtc,
    newBasicMonthly,
    newGrossMonthly: newMonthlyCtc,
    epfApplicable,
    esiApplicable,
  }));

  const calc = calculateStatutoryRetroArrears(monthInputs);
  const firstM = retroMonthsToProcess[0];
  const lastM = retroMonthsToProcess[retroMonthsToProcess.length - 1];
  const effectiveFrom = new Date(Date.UTC(firstM.year, firstM.month - 1, 1));
  const effectiveTo = new Date(Date.UTC(lastM.year, lastM.month, 0));

  const remarks = [
    `Retroactive salary revision arrears (${cycleCode}: +${proposedHikePct}%)`,
    `Periods: ${retroMonthsToProcess.map((m) => `${m.year}-${String(m.month).padStart(2, "0")}`).join(", ")}`,
    `Gross Arrear: INR ${calc.totalGrossArrear}`,
    `EPF Delta (EE/ER): INR ${calc.totalEmployeeEpfDelta}`,
    `ESI Delta (EE): INR ${calc.totalEmployeeEsiDelta}`,
    `Net Payable: INR ${calc.totalNetPayableArrear}`,
    lockedMonthKeys.size > 0 ? `Locked Payroll Periods: ${lockedMonthKeys.size}` : `Historical Periods: ${retroMonthsToProcess.length}`,
  ].join(" | ");

  const entry = await db.payrollArrearEntry.create({
    data: {
      tenantId,
      employeeId,
      compProposalId,
      sourceType: "salary_revision",
      effectiveFrom,
      effectiveTo,
      monthsCount: retroMonthsToProcess.length,
      monthlyDiffAmount: monthlyDiff,
      totalArrearAmount: calc.totalNetPayableArrear,
      status: "pending",
      remarks,
    },
  });

  await AuditService.logMutation(
    {
      tenantId,
      actorId,
      action: "PAYROLL_ARREAR_GENERATED",
      entityType: "PayrollArrearEntry",
      entityId: entry.id,
      newState: {
        employeeId,
        compProposalId,
        monthsCount: retroMonthsToProcess.length,
        totalGrossArrear: calc.totalGrossArrear,
        totalEmployeeEpfDelta: calc.totalEmployeeEpfDelta,
        totalEmployeeEsiDelta: calc.totalEmployeeEsiDelta,
        totalNetPayableArrear: calc.totalNetPayableArrear,
      },
    },
    db
  );

  return {
    hasArrears: true,
    duplicateSkipped: false,
    lockedMonthsCount: lockedMonthKeys.size,
    monthsCount: retroMonthsToProcess.length,
    totalGrossArrear: calc.totalGrossArrear,
    totalEmployeeEpfDelta: calc.totalEmployeeEpfDelta,
    totalEmployeeEsiDelta: calc.totalEmployeeEsiDelta,
    totalNetPayableArrear: calc.totalNetPayableArrear,
    entry,
  };
}
