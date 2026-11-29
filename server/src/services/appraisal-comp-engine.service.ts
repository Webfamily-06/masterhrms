import { calculateCodeOnWagesBase } from "./payroll-engine.service";

/**
 * Enterprise Appraisal Cycle (A1) & Compensation Planning (A2) Calculation Engine
 * Pure, deterministic functions powering Darwinbox-level 9-Box Calibration,
 * Bell-Curve Variance, Merit Matrix Guidelines, Budget Guardrails, and Retroactive Arrears.
 */

export interface AppraisalWeightageConfig {
  selfPct: number;
  managerPct: number;
  peer360Pct: number;
  skipManagerPct: number;
}

export const DEFAULT_APPRAISAL_WEIGHTAGES: AppraisalWeightageConfig = {
  selfPct: 20,
  managerPct: 50,
  peer360Pct: 20,
  skipManagerPct: 10,
};

export const DEFAULT_BELL_CURVE_TARGETS: Record<string, number> = {
  "5": 10, // Exceptional: 10%
  "4": 25, // Exceeds Expectations: 25%
  "3": 50, // Meets Expectations: 50%
  "2": 10, // Needs Improvement: 10%
  "1": 5,  // Unsatisfactory: 5%
};

export interface NineBoxResolution {
  cellKey: string;
  label: string;
  performanceBand: "low" | "medium" | "high";
  potentialBand: "low" | "medium" | "high";
  recommendedAction: string;
}

/**
 * Computes normalized weighted appraisal score across submitted review stages.
 * Missing stages are gracefully re-normalized so partial pipelines still yield accurate 1..5 scores.
 */
export function computeWeightedAppraisalScore(input: {
  selfScore?: number | null;
  managerScore?: number | null;
  peer360Score?: number | null;
  skipManagerScore?: number | null;
  weightages?: Partial<AppraisalWeightageConfig> | null;
  maxScale?: number;
}): number {
  const maxScale = input.maxScale ?? 5;
  const w: AppraisalWeightageConfig = {
    selfPct: Number(input.weightages?.selfPct ?? DEFAULT_APPRAISAL_WEIGHTAGES.selfPct),
    managerPct: Number(input.weightages?.managerPct ?? DEFAULT_APPRAISAL_WEIGHTAGES.managerPct),
    peer360Pct: Number(input.weightages?.peer360Pct ?? DEFAULT_APPRAISAL_WEIGHTAGES.peer360Pct),
    skipManagerPct: Number(input.weightages?.skipManagerPct ?? DEFAULT_APPRAISAL_WEIGHTAGES.skipManagerPct),
  };

  const parts: Array<{ score: number; weight: number }> = [];
  if (input.selfScore !== null && input.selfScore !== undefined && Number(input.selfScore) > 0) {
    parts.push({ score: Math.min(maxScale, Number(input.selfScore)), weight: w.selfPct });
  }
  if (input.managerScore !== null && input.managerScore !== undefined && Number(input.managerScore) > 0) {
    parts.push({ score: Math.min(maxScale, Number(input.managerScore)), weight: w.managerPct });
  }
  if (input.peer360Score !== null && input.peer360Score !== undefined && Number(input.peer360Score) > 0) {
    parts.push({ score: Math.min(maxScale, Number(input.peer360Score)), weight: w.peer360Pct });
  }
  if (input.skipManagerScore !== null && input.skipManagerScore !== undefined && Number(input.skipManagerScore) > 0) {
    parts.push({ score: Math.min(maxScale, Number(input.skipManagerScore)), weight: w.skipManagerPct });
  }

  const totalWeight = parts.reduce((acc, p) => acc + p.weight, 0);
  if (totalWeight <= 0) return 0;

  const weighted = parts.reduce((acc, p) => acc + p.score * (p.weight / totalWeight), 0);
  return Math.round(weighted * 100) / 100;
}

/**
 * Resolves canonical 3x3 Talent 9-Box Grid placement from Performance rating (1-5) and Potential (low/medium/high).
 */
export function resolveNineBoxCell(
  performanceRating: number,
  potentialRating: string = "medium"
): NineBoxResolution {
  const perfBand: "low" | "medium" | "high" =
    performanceRating >= 4.0 ? "high" : performanceRating >= 2.5 ? "medium" : "low";
  const potNorm = String(potentialRating || "medium").toLowerCase();
  const potBand: "low" | "medium" | "high" =
    potNorm === "high" ? "high" : potNorm === "low" ? "low" : "medium";

  const matrix: Record<string, { cellKey: string; label: string; recommendedAction: string }> = {
    "high:high": { cellKey: "star", label: "Star / Future Leader", recommendedAction: "Fast-track promotion, retention equity, executive mentorship" },
    "medium:high": { cellKey: "high_potential", label: "High Potential", recommendedAction: "Stretch assignments, cross-functional exposure" },
    "low:high": { cellKey: "enigma", label: "Enigma / Rough Diamond", recommendedAction: "Role alignment audit and structured coaching" },
    "high:medium": { cellKey: "high_performer", label: "High Performer", recommendedAction: "Top merit increment and domain leadership track" },
    "medium:medium": { cellKey: "core_player", label: "Core Player", recommendedAction: "Standard merit hike and skill upskilling" },
    "low:medium": { cellKey: "inconsistent", label: "Inconsistent Performer", recommendedAction: "Clear 90-day goal milestones and bi-weekly 1:1s" },
    "high:low": { cellKey: "trusted_expert", label: "Trusted Subject Expert", recommendedAction: "Specialist track recognition and knowledge retention" },
    "medium:low": { cellKey: "effective_contributor", label: "Effective Contributor", recommendedAction: "Maintain steady role performance and efficiency" },
    "low:low": { cellKey: "underperformer", label: "Risk / PIP Candidate", recommendedAction: "Initiate Performance Improvement Plan (PIP)" },
  };

  const hit = matrix[`${perfBand}:${potBand}`] || matrix["medium:medium"];
  return {
    ...hit,
    performanceBand: perfBand,
    potentialBand: potBand,
  };
}

/**
 * Computes Actual vs Target Bell Curve distribution across ratings 1..5.
 */
export function computeBellCurveVariance(
  ratings: number[],
  targets?: Record<string, number> | null
): Array<{ rating: number; count: number; actualPct: number; targetPct: number; variancePct: number }> {
  const resolvedTargets = { ...DEFAULT_BELL_CURVE_TARGETS, ...(targets || {}) };
  const valid = ratings.filter((r) => Number.isFinite(r) && r > 0);
  const total = valid.length;

  return [5, 4, 3, 2, 1].map((band) => {
    const count = valid.filter((r) => Math.min(5, Math.max(1, Math.round(r))) === band).length;
    const actualPct = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
    const targetPct = Number(resolvedTargets[String(band)] ?? 0);
    const variancePct = Math.round((actualPct - targetPct) * 10) / 10;
    return { rating: band, count, actualPct, targetPct, variancePct };
  });
}

// ---------------------------------------------------------------------------
// ENTERPRISE COMPENSATION PLANNING (A2): MERIT MATRIX, GUARDRAILS & ARREARS
// ---------------------------------------------------------------------------

export interface MeritBand {
  minPct: number;
  targetPct: number;
  maxPct: number;
}

export type MeritMatrixConfig = Record<
  string,
  {
    belowMidpoint: MeritBand; // compa-ratio < 0.90
    atMidpoint: MeritBand;    // compa-ratio 0.90 .. 1.10
    aboveMidpoint: MeritBand; // compa-ratio > 1.10
  }
>;

export const DEFAULT_MERIT_MATRIX: MeritMatrixConfig = {
  "5": {
    belowMidpoint: { minPct: 14, targetPct: 18, maxPct: 22 },
    atMidpoint: { minPct: 12, targetPct: 15, maxPct: 18 },
    aboveMidpoint: { minPct: 8, targetPct: 11, maxPct: 14 },
  },
  "4": {
    belowMidpoint: { minPct: 10, targetPct: 13, maxPct: 16 },
    atMidpoint: { minPct: 8, targetPct: 10, maxPct: 12 },
    aboveMidpoint: { minPct: 5, targetPct: 7, maxPct: 9 },
  },
  "3": {
    belowMidpoint: { minPct: 6, targetPct: 8, maxPct: 10 },
    atMidpoint: { minPct: 5, targetPct: 6.5, maxPct: 8 },
    aboveMidpoint: { minPct: 2, targetPct: 4, maxPct: 6 },
  },
  "2": {
    belowMidpoint: { minPct: 0, targetPct: 2, maxPct: 4 },
    atMidpoint: { minPct: 0, targetPct: 0, maxPct: 2 },
    aboveMidpoint: { minPct: 0, targetPct: 0, maxPct: 0 },
  },
  "1": {
    belowMidpoint: { minPct: 0, targetPct: 0, maxPct: 0 },
    atMidpoint: { minPct: 0, targetPct: 0, maxPct: 0 },
    aboveMidpoint: { minPct: 0, targetPct: 0, maxPct: 0 },
  },
};

export function computeCompaRatio(currentSalary: number, peerGroupMedianSalary: number): number {
  if (!peerGroupMedianSalary || peerGroupMedianSalary <= 0 || !currentSalary || currentSalary <= 0) {
    return 1.0;
  }
  return Math.round((currentSalary / peerGroupMedianSalary) * 1000) / 1000;
}

export function resolveMeritMatrixBand(
  appraisalRating: number | null | undefined,
  compaRatio: number,
  customMatrix?: Partial<MeritMatrixConfig> | null
): MeritBand {
  const matrix = { ...DEFAULT_MERIT_MATRIX, ...(customMatrix || {}) } as MeritMatrixConfig;
  const roundedRating = Math.min(5, Math.max(1, Math.round(Number(appraisalRating || 3))));
  const row = matrix[String(roundedRating)] || DEFAULT_MERIT_MATRIX["3"];

  if (compaRatio < 0.9) return row.belowMidpoint;
  if (compaRatio > 1.1) return row.aboveMidpoint;
  return row.atMidpoint;
}

export interface GuardrailEvaluation {
  isGuardrailException: boolean;
  reasons: string[];
  proposedAnnualCtc: number;
  proposedMonthlyCtc: number;
  annualIncrementAmount: number;
  labourCode50PctCompliant: boolean;
}

export function evaluateProposalGuardrails(input: {
  currentAnnualCtc: number;
  proposedHikePct: number;
  recommendedBand: MeritBand;
  maxHikeWithoutExceptionPct?: number;
  proposedBasicRatio?: number;
  departmentRemainingBudget?: number;
}): GuardrailEvaluation {
  const hikePct = Number(input.proposedHikePct || 0);
  const currentAnnual = Math.max(0, Number(input.currentAnnualCtc || 0));
  const annualIncrementAmount = Math.round(currentAnnual * (hikePct / 100) * 100) / 100;
  const proposedAnnualCtc = Math.round((currentAnnual + annualIncrementAmount) * 100) / 100;
  const proposedMonthlyCtc = Math.round((proposedAnnualCtc / 12) * 100) / 100;

  const reasons: string[] = [];
  if (hikePct > input.recommendedBand.maxPct) {
    reasons.push(`Proposed hike (${hikePct}%) exceeds merit band max (${input.recommendedBand.maxPct}%).`);
  } else if (hikePct < input.recommendedBand.minPct && hikePct > 0) {
    reasons.push(`Proposed hike (${hikePct}%) is below merit band floor (${input.recommendedBand.minPct}%).`);
  }

  const hardCap = Number(input.maxHikeWithoutExceptionPct ?? 25);
  if (hikePct > hardCap) {
    reasons.push(`Proposed hike (${hikePct}%) exceeds corporate exception cap (${hardCap}%).`);
  }

  if (
    input.departmentRemainingBudget !== undefined &&
    annualIncrementAmount > input.departmentRemainingBudget + 0.01
  ) {
    reasons.push(`Increment exceeds remaining department budget pool.`);
  }

  // Verify Wave 0 Code on Wages s.2(y) 50% Wage Rule compliance on revised CTC
  const basicRatio = input.proposedBasicRatio ?? 0.5;
  const basicMonthly = Math.round(proposedMonthlyCtc * basicRatio * 100) / 100;
  const wageCheck = calculateCodeOnWagesBase({
    basicSalary: basicMonthly,
    excludedAllowances: Math.max(0, proposedMonthlyCtc - basicMonthly),
  });
  if (!wageCheck.isCompliant50PercentRule) {
    reasons.push(`Revised CTC has Basic+DA < 50% (Code on Wages s.2(y) add-back required).`);
  }

  return {
    isGuardrailException: reasons.length > 0,
    reasons,
    proposedAnnualCtc,
    proposedMonthlyCtc,
    annualIncrementAmount,
    labourCode50PctCompliant: wageCheck.isCompliant50PercentRule,
  };
}

export interface RetroactiveArrearsResult {
  hasArrears: boolean;
  monthsCount: number;
  monthlyDiffAmount: number;
  totalArrearAmount: number;
  effectiveFrom: Date;
  effectiveTo: Date;
}

/**
 * Calculates exact retroactive back-pay arrears when a salary revision effectiveDate
 * precedes the current payroll cycle month (e.g., effective Apr 1, applied in Jun => 2 months arrears).
 */
export function calculateRetroactiveArrears(input: {
  oldMonthlyCtc: number;
  newMonthlyCtc: number;
  effectiveDate: Date | string;
  appliedDate?: Date | string;
}): RetroactiveArrearsResult {
  const eff = new Date(input.effectiveDate);
  const applied = input.appliedDate ? new Date(input.appliedDate) : new Date();
  const monthlyDiff = Math.round((Number(input.newMonthlyCtc || 0) - Number(input.oldMonthlyCtc || 0)) * 100) / 100;

  // Compare whole calendar months elapsed strictly before applied month (UTC-safe for ISO/Prisma @db.Date)
  const appliedMonthStart = new Date(Date.UTC(applied.getUTCFullYear(), applied.getUTCMonth(), 1));
  const effNormalized = new Date(Date.UTC(eff.getUTCFullYear(), eff.getUTCMonth(), eff.getUTCDate()));
  if (monthlyDiff <= 0 || effNormalized >= appliedMonthStart) {
    return {
      hasArrears: false,
      monthsCount: 0,
      monthlyDiffAmount: Math.max(0, monthlyDiff),
      totalArrearAmount: 0,
      effectiveFrom: effNormalized,
      effectiveTo: appliedMonthStart,
    };
  }

  const wholeMonths =
    (appliedMonthStart.getUTCFullYear() - effNormalized.getUTCFullYear()) * 12 +
    (appliedMonthStart.getUTCMonth() - effNormalized.getUTCMonth());

  // Adjust first month pro-rata if effectiveDate is mid-month (day > 1)
  const daysInEffMonth = new Date(
    Date.UTC(effNormalized.getUTCFullYear(), effNormalized.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const effDay = effNormalized.getUTCDate();
  const firstMonthFraction =
    effDay > 1 ? Math.round(((daysInEffMonth - effDay + 1) / daysInEffMonth) * 100) / 100 : 1;

  const monthsCount = Math.max(
    0,
    Math.round((wholeMonths - 1 + firstMonthFraction) * 100) / 100
  );
  const totalArrearAmount = Math.round(monthlyDiff * monthsCount * 100) / 100;
  const effectiveTo = new Date(Date.UTC(applied.getUTCFullYear(), applied.getUTCMonth(), 0)); // last day of prior month

  return {
    hasArrears: totalArrearAmount > 0,
    monthsCount,
    monthlyDiffAmount: monthlyDiff,
    totalArrearAmount,
    effectiveFrom: effNormalized,
    effectiveTo,
  };
}
