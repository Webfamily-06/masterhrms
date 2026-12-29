import Decimal from "decimal.js";

export interface SurchargeResult {
  surchargeRate: number;
  rawSurcharge: number;
  marginalRelief: number;
  surcharge: number;
  taxPlusSurcharge: number;
}

/**
 * Compute Indian Income Tax surcharge + marginal relief per CBDT Finance Act rules:
 * - Old Regime: 10% (> ₹50L), 15% (> ₹1Cr), 25% (> ₹2Cr), 37% (> ₹5Cr)
 * - New Regime (Sec 115BAC / ITA 2025 Sec 392): 10% (> ₹50L), 15% (> ₹1Cr), 25% (> ₹2Cr, capped at 25%)
 */
export function calculateSurchargeWithMarginalRelief(
  netTaxableIncome: number,
  taxAfterRebate: number,
  regime: "new" | "old",
  computeBaseTaxAtIncome: (income: number) => number
): SurchargeResult {
  const income = Math.max(0, Number(netTaxableIncome || 0));
  const tax = Math.max(0, Number(taxAfterRebate || 0));

  const tiers: Array<{ threshold: number; rate: number; prevRate: number }> =
    regime === "old"
      ? [
          { threshold: 50000000, rate: 0.37, prevRate: 0.25 },
          { threshold: 20000000, rate: 0.25, prevRate: 0.15 },
          { threshold: 10000000, rate: 0.15, prevRate: 0.10 },
          { threshold: 5000000, rate: 0.10, prevRate: 0.0 },
        ]
      : [
          { threshold: 20000000, rate: 0.25, prevRate: 0.15 },
          { threshold: 10000000, rate: 0.15, prevRate: 0.10 },
          { threshold: 5000000, rate: 0.10, prevRate: 0.0 },
        ];

  const tier = tiers.find((t) => income > t.threshold);
  if (!tier || tax <= 0) {
    return {
      surchargeRate: 0,
      rawSurcharge: 0,
      marginalRelief: 0,
      surcharge: 0,
      taxPlusSurcharge: tax,
    };
  }

  const taxDec = new Decimal(tax);
  const rawSurchargeDec = taxDec.times(tier.rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const totalWithSurchargeDec = taxDec.plus(rawSurchargeDec);

  // Marginal relief: total (tax + surcharge) cannot exceed (tax + prev surcharge at threshold) + (income - threshold)
  const thresholdTaxDec = new Decimal(Math.max(0, computeBaseTaxAtIncome(tier.threshold)));
  const thresholdTotalDec = thresholdTaxDec.times(new Decimal(1).plus(tier.prevRate)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const excessIncomeDec = new Decimal(income).minus(tier.threshold);
  const maxPayableDec = thresholdTotalDec.plus(excessIncomeDec);

  let marginalReliefDec = new Decimal(0);
  let effectiveSurchargeDec = rawSurchargeDec;

  if (totalWithSurchargeDec.greaterThan(maxPayableDec)) {
    marginalReliefDec = totalWithSurchargeDec.minus(maxPayableDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    effectiveSurchargeDec = Decimal.max(0, rawSurchargeDec.minus(marginalReliefDec)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  const taxPlusSurchargeDec = taxDec.plus(effectiveSurchargeDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    surchargeRate: tier.rate,
    rawSurcharge: rawSurchargeDec.toNumber(),
    marginalRelief: marginalReliefDec.toNumber(),
    surcharge: effectiveSurchargeDec.toNumber(),
    taxPlusSurcharge: taxPlusSurchargeDec.toNumber(),
  };
}

/**
 * Check whether an employee tax declaration's proofs have been verified/approved by HR/Finance.
 * Unverified or draft declarations must NOT reduce monthly TDS deductions.
 */
export function isTaxDeclarationVerified(declaration: { status?: string | null } | null | undefined): boolean {
  if (!declaration) return false;
  const status = String(declaration.status || "").toLowerCase().trim();
  return status === "verified" || status === "approved";
}

/**
 * Returns the list of earlier (periodMonth, periodYear) tuples in the same ESIC 6-month
 * contribution period (Apr–Sep or Oct–Mar) per ESIC Regulation 4.
 */
export function getPriorEsiCyclePeriods(
  periodMonth: number,
  periodYear: number
): Array<{ periodMonth: number; periodYear: number }> {
  const m = Number(periodMonth);
  const y = Number(periodYear);
  const result: Array<{ periodMonth: number; periodYear: number }> = [];
  if (m >= 4 && m <= 9) {
    for (let pm = 4; pm < m; pm++) result.push({ periodMonth: pm, periodYear: y });
  } else if (m >= 10 && m <= 12) {
    for (let pm = 10; pm < m; pm++) result.push({ periodMonth: pm, periodYear: y });
  } else if (m >= 1 && m <= 3) {
    for (let pm = 10; pm <= 12; pm++) result.push({ periodMonth: pm, periodYear: y - 1 });
    for (let pm = 1; pm < m; pm++) result.push({ periodMonth: pm, periodYear: y });
  }
  return result;
}
