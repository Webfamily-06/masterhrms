export type CanonicalLeaveStatus =
  | 'pending'
  | 'approved'
  | 'partially_approved'
  | 'rejected'
  | 'cancelled'
  | 'withdrawn'
  | 'unknown';

export interface LeaveBalanceSummary {
  totalAvailable: number;
  totalUsed: number;
  totalAllocated: number;
  activeTypesCount: number;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Extracts leave balance records from array or wrapped `{ balances }` / `{ data }` responses.
 */
export function extractLeaveBalances(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidate = obj.balances ?? obj.leaveBalances ?? obj.data;
    if (Array.isArray(candidate)) {
      return candidate.filter(
        (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object')
      );
    }
  }
  return [];
}

/**
 * Aggregates employee leave balances safely across heterogeneous backend field names
 * (`available`/`remaining`/`balance`, `used`/`taken`, `allocated`/`entitled`/`total`).
 */
export function summarizeLeaveBalances(
  balances: readonly Record<string, unknown>[]
): LeaveBalanceSummary {
  let totalAvailable = 0;
  let totalUsed = 0;
  let totalAllocated = 0;

  for (const item of balances) {
    if (!item || typeof item !== 'object') continue;
    const available = Math.max(0, toFiniteNumber(item.available ?? item.remaining ?? item.balance, 0));
    const used = Math.max(0, toFiniteNumber(item.used ?? item.taken, 0));
    const allocatedRaw = item.allocated ?? item.entitled ?? item.total;
    const allocated =
      allocatedRaw !== undefined && allocatedRaw !== null
        ? Math.max(0, toFiniteNumber(allocatedRaw, available + used))
        : available + used;

    totalAvailable += available;
    totalUsed += used;
    totalAllocated += allocated;
  }

  return {
    totalAvailable: Number(totalAvailable.toFixed(2)),
    totalUsed: Number(totalUsed.toFixed(2)),
    totalAllocated: Number(totalAllocated.toFixed(2)),
    activeTypesCount: balances.length,
  };
}

/**
 * Canonicalizes leave application status strings from mobile & server workflows.
 */
export function normalizeLeaveStatus(status: unknown): CanonicalLeaveStatus {
  const s = String(status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (!s) return 'unknown';
  if (s === 'pending' || s === 'pending_approval' || s === 'submitted' || s === 'in_review' || s.includes('pend')) {
    return 'pending';
  }
  if (s === 'partially_approved' || s === 'partial_approved') {
    return 'partially_approved';
  }
  if (s === 'approved' || s === 'auto_approved') {
    return 'approved';
  }
  if (s === 'rejected' || s === 'declined') {
    return 'rejected';
  }
  if (s === 'cancelled' || s === 'canceled') {
    return 'cancelled';
  }
  if (s === 'withdrawn') {
    return 'withdrawn';
  }
  return 'unknown';
}

export function isLeavePending(status: unknown): boolean {
  return normalizeLeaveStatus(status) === 'pending';
}

export function canCancelLeaveApplication(status: unknown): boolean {
  const normalized = normalizeLeaveStatus(status);
  return normalized === 'pending' || normalized === 'partially_approved';
}

/**
 * Computes compensatory-off credit days from actual worked hours on a holiday/week-off:
 * `>= 8h` -> `1` full day, `>= 4h` -> `0.5` half day, `< 4h` -> `0`.
 */
export function calculateCompOffDays(hoursWorked: number | string | null | undefined): number {
  const hrs = toFiniteNumber(hoursWorked, 0);
  if (hrs >= 8) return 1;
  if (hrs >= 4) return 0.5;
  return 0;
}
