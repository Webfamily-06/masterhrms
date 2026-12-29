/**
 * FIX-064 (GAP-056): Retroactive Salary Revision Arrears Calculator.
 * Computes exact month-by-month earning deltas + statutory EPF/ESI adjustments across locked months.
 */

export interface RetroMonthInput {
  month: number; // 1..12
  year: number;
  paidDaysRatio: number; // 0..1 (e.g. paidDays / totalDaysInMonth)
  oldBasicMonthly: number;
  oldGrossMonthly: number;
  newBasicMonthly: number;
  newGrossMonthly: number;
  epfApplicable: boolean;
  esiApplicable: boolean;
}

export interface RetroMonthArrear {
  month: number;
  year: number;
  grossDelta: number;
  basicDelta: number;
  employeeEpfDelta: number;
  employerEpfDelta: number;
  employeeEsiDelta: number;
  netPayableArrear: number;
}

export function calculateRetroactiveArrears(months: RetroMonthInput[]) {
  const items: RetroMonthArrear[] = [];
  for (const m of months) {
    const ratio = Math.max(0, Math.min(1, Number(m.paidDaysRatio ?? 1)));
    const basicDelta = Math.round((m.newBasicMonthly - m.oldBasicMonthly) * ratio * 100) / 100;
    const grossDelta = Math.round((m.newGrossMonthly - m.oldGrossMonthly) * ratio * 100) / 100;
    const oldEpfBase = m.epfApplicable ? Math.min(15_000, m.oldBasicMonthly) * ratio : 0;
    const newEpfBase = m.epfApplicable ? Math.min(15_000, m.newBasicMonthly) * ratio : 0;
    const epfDelta = Math.max(0, Math.round((newEpfBase - oldEpfBase) * 0.12));
    const esiDelta = m.esiApplicable && grossDelta > 0 ? Math.ceil(grossDelta * 0.0075) : 0;
    items.push({
      month: m.month,
      year: m.year,
      grossDelta,
      basicDelta,
      employeeEpfDelta: epfDelta,
      employerEpfDelta: epfDelta,
      employeeEsiDelta: esiDelta,
      netPayableArrear: Math.round((grossDelta - epfDelta - esiDelta) * 100) / 100,
    });
  }
  return {
    months: items,
    totalGrossArrear: Math.round(items.reduce((s, x) => s + x.grossDelta, 0) * 100) / 100,
    totalEmployeeEpfDelta: items.reduce((s, x) => s + x.employeeEpfDelta, 0),
    totalEmployeeEsiDelta: items.reduce((s, x) => s + x.employeeEsiDelta, 0),
    totalNetPayableArrear: Math.round(items.reduce((s, x) => s + x.netPayableArrear, 0) * 100) / 100,
  };
}
