export type ApprovalStepStatus = 'completed' | 'current' | 'pending' | 'rejected' | 'skipped';

export interface ApprovalStepItem {
  id: string;
  title: string;
  subtitle?: string;
  actorName?: string;
  actorRole?: string;
  timestamp?: string;
  remarks?: string;
  status: ApprovalStepStatus;
}

export interface StepperSummary {
  total: number;
  completedCount: number;
  currentStepNumber: number;
  progressRatio: number;
  hasRejection: boolean;
  progressLabel: string;
}

/**
 * Pure summary calculator powering Rule #10 Step Progress Visibility ("Step X of N").
 */
export function computeStepperSummary(steps: readonly ApprovalStepItem[]): StepperSummary {
  const total = steps.length;
  if (total === 0) {
    return {
      total: 0,
      completedCount: 0,
      currentStepNumber: 0,
      progressRatio: 0,
      hasRejection: false,
      progressLabel: 'Step 0 of 0',
    };
  }

  let completedCount = 0;
  let currentIdx = -1;
  let rejectedIdx = -1;

  for (let i = 0; i < total; i += 1) {
    const s = steps[i].status;
    if (s === 'completed') completedCount += 1;
    if (s === 'current' && currentIdx === -1) currentIdx = i;
    if (s === 'rejected' && rejectedIdx === -1) rejectedIdx = i;
  }

  const hasRejection = rejectedIdx !== -1;
  const currentStepNumber =
    rejectedIdx !== -1
      ? rejectedIdx + 1
      : currentIdx !== -1
        ? currentIdx + 1
        : Math.min(total, Math.max(1, completedCount));

  return {
    total,
    completedCount,
    currentStepNumber,
    progressRatio: Math.max(0, Math.min(1, completedCount / total)),
    hasRejection,
    progressLabel: `Step ${currentStepNumber} of ${total}`,
  };
}
