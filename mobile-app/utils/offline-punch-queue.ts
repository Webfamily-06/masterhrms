import type { OfflinePunchItem } from '@/store/app-store';
import type { OfflinePunchSyncItemResult, OfflinePunchSyncV2Result } from '@/services/hrms-api';

export const DEFAULT_MAX_OFFLINE_PUNCH_QUEUE = 50;

const RETRYABLE_REJECT_CODES = new Set([
  'RATE_LIMITED',
  'TEMPORARY_FAILURE',
  'DB_TIMEOUT',
  'SERVICE_UNAVAILABLE',
  'NETWORK_ERROR',
  'LOCK_TIMEOUT',
  'TRY_AGAIN',
]);

function sanitizeCoordinate(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (Math.abs(val) > 180) return null;
  return val;
}

function isValidPunchType(val: unknown): val is OfflinePunchItem['punchType'] {
  return val === 'check_in' || val === 'check_out';
}

function isValidCaptureMode(val: unknown): val is OfflinePunchItem['captureMode'] {
  return (
    val === 'offline_sync' ||
    val === 'selfie_mobile' ||
    val === 'field_gps' ||
    val === 'office_gps' ||
    val === 'wfh'
  );
}

export function normalizeOfflinePunchItem(item: OfflinePunchItem): OfflinePunchItem | null {
  if (!item || typeof item !== 'object') return null;
  const uuid = typeof item.offlineClientUuid === 'string' ? item.offlineClientUuid.trim() : '';
  const punchTime = typeof item.punchTime === 'string' ? item.punchTime.trim() : '';
  if (!uuid || !punchTime || !isValidPunchType(item.punchType)) return null;

  const lat = sanitizeCoordinate(item.latitude);
  const lng = sanitizeCoordinate(item.longitude);
  const cleanLat = lat !== null && Math.abs(lat) <= 90 ? lat : null;
  const cleanLng = cleanLat !== null ? lng : null;

  const trimmedNote = typeof item.note === 'string' ? item.note.trim() : '';

  return {
    offlineClientUuid: uuid,
    punchType: item.punchType,
    captureMode: isValidCaptureMode(item.captureMode) ? item.captureMode : 'offline_sync',
    punchTime,
    latitude: cleanLat,
    longitude: cleanLng,
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
}

/**
 * Deduplicates an offline punch queue by `offlineClientUuid` (preserving first occurrence)
 * and drops malformed entries.
 */
export function dedupeOfflinePunchQueue(queue: readonly OfflinePunchItem[]): OfflinePunchItem[] {
  if (!Array.isArray(queue) || queue.length === 0) return [];
  const seen = new Set<string>();
  const out: OfflinePunchItem[] = [];
  for (const raw of queue) {
    const normalized = normalizeOfflinePunchItem(raw);
    if (!normalized) continue;
    if (seen.has(normalized.offlineClientUuid)) continue;
    seen.add(normalized.offlineClientUuid);
    out.push(normalized);
  }
  return out;
}

/**
 * Appends a punch to the offline queue idempotently (deduplicated by `offlineClientUuid`),
 * sorted chronologically by `punchTime`, and capped to `maxQueueSize` (retaining the latest items).
 */
export function enqueueOfflinePunch(
  queue: readonly OfflinePunchItem[],
  item: OfflinePunchItem,
  maxQueueSize: number = DEFAULT_MAX_OFFLINE_PUNCH_QUEUE
): OfflinePunchItem[] {
  const existing = dedupeOfflinePunchQueue(queue);
  const normalized = normalizeOfflinePunchItem(item);
  if (!normalized) return existing;

  if (existing.some((entry) => entry.offlineClientUuid === normalized.offlineClientUuid)) {
    return existing;
  }

  const combined = [...existing, normalized].sort((a, b) =>
    a.punchTime.localeCompare(b.punchTime)
  );
  const cap = Number.isFinite(maxQueueSize) && maxQueueSize > 0 ? Math.floor(maxQueueSize) : DEFAULT_MAX_OFFLINE_PUNCH_QUEUE;
  return combined.length > cap ? combined.slice(combined.length - cap) : combined;
}

/**
 * Builds the canonical V2 payload for `POST /api/v1/mobile/sync-offline-punches`.
 */
export function buildOfflinePunchSyncV2Payload(
  queue: readonly OfflinePunchItem[]
): { punches: OfflinePunchItem[] } {
  const deduped = dedupeOfflinePunchQueue(queue).sort((a, b) =>
    a.punchTime.localeCompare(b.punchTime)
  );
  return { punches: deduped };
}

/**
 * Normalizes a V2 offline punch sync response from the backend.
 */
export function normalizeOfflinePunchSyncV2Result(
  rawData: Record<string, unknown>,
  fallbackTotal: number
): OfflinePunchSyncV2Result {
  const results = Array.isArray(rawData.results)
    ? (rawData.results as OfflinePunchSyncItemResult[])
    : [];
  const syncedFromResults = results.filter((r) => r?.status === 'synced').length;
  const dupFromResults = results.filter((r) => r?.status === 'duplicate').length;
  const rejFromResults = results.filter((r) => r?.status === 'rejected').length;

  return {
    total: typeof rawData.total === 'number' ? rawData.total : fallbackTotal,
    syncedCount: typeof rawData.syncedCount === 'number' ? rawData.syncedCount : syncedFromResults,
    duplicateCount:
      typeof rawData.duplicateCount === 'number' ? rawData.duplicateCount : dupFromResults,
    rejectedCount:
      typeof rawData.rejectedCount === 'number' ? rawData.rejectedCount : rejFromResults,
    results,
  };
}

export interface OfflinePunchReconciliation {
  remainingQueue: OfflinePunchItem[];
  syncedUuids: string[];
  duplicateUuids: string[];
  retryableUuids: string[];
  droppedUuids: string[];
}

export function isRetryablePunchRejection(item: OfflinePunchSyncItemResult): boolean {
  if (typeof item.retryable === 'boolean') return item.retryable;
  const code = String(item.code || '').trim().toUpperCase();
  if (code && RETRYABLE_REJECT_CODES.has(code)) return true;
  const reason = `${item.reason || ''} ${item.error || ''}`.toLowerCase();
  return reason.includes('timeout') || reason.includes('rate limit') || reason.includes('temporar');
}

/**
 * Reconciles the local offline queue against a V2 sync response:
 * - `synced` and `duplicate` punches are cleared from local storage.
 * - `rejected` punches with transient/retryable error codes remain queued for retry.
 * - `rejected` punches with terminal validation errors are dropped so they do not poison retries.
 * - Any queued punch omitted from a partial server response remains queued for retry.
 */
export function reconcileOfflinePunchSyncV2(
  queue: readonly OfflinePunchItem[],
  result: OfflinePunchSyncV2Result
): OfflinePunchReconciliation {
  const deduped = dedupeOfflinePunchQueue(queue);
  const byUuid = new Map<string, OfflinePunchSyncItemResult>();
  for (const r of result.results || []) {
    if (r && typeof r.offlineClientUuid === 'string' && r.offlineClientUuid.trim()) {
      byUuid.set(r.offlineClientUuid.trim(), r);
    }
  }

  // Legacy/summary-only response with no per-item results array: clear only when 0 rejected and all accounted for
  if (byUuid.size === 0) {
    if (result.rejectedCount === 0 && result.syncedCount + result.duplicateCount >= deduped.length) {
      return {
        remainingQueue: [],
        syncedUuids: deduped.map((p) => p.offlineClientUuid),
        duplicateUuids: [],
        retryableUuids: [],
        droppedUuids: [],
      };
    }
    return {
      remainingQueue: deduped,
      syncedUuids: [],
      duplicateUuids: [],
      retryableUuids: deduped.map((p) => p.offlineClientUuid),
      droppedUuids: [],
    };
  }

  const remainingQueue: OfflinePunchItem[] = [];
  const syncedUuids: string[] = [];
  const duplicateUuids: string[] = [];
  const retryableUuids: string[] = [];
  const droppedUuids: string[] = [];

  for (const item of deduped) {
    const res = byUuid.get(item.offlineClientUuid);
    if (!res) {
      // Omitted from partial response -> preserve for next retry
      remainingQueue.push(item);
      retryableUuids.push(item.offlineClientUuid);
      continue;
    }
    if (res.status === 'synced') {
      syncedUuids.push(item.offlineClientUuid);
    } else if (res.status === 'duplicate') {
      duplicateUuids.push(item.offlineClientUuid);
    } else if (isRetryablePunchRejection(res)) {
      remainingQueue.push(item);
      retryableUuids.push(item.offlineClientUuid);
    } else {
      droppedUuids.push(item.offlineClientUuid);
    }
  }

  return {
    remainingQueue,
    syncedUuids,
    duplicateUuids,
    retryableUuids,
    droppedUuids,
  };
}

/**
 * Reconciles a completed sync batch against the *latest* in-memory offline queue so
 * any punches buffered concurrently while the network sync was in-flight are preserved.
 */
export function reconcileOfflinePunchSyncWithCurrentQueue(
  currentQueue: readonly OfflinePunchItem[],
  syncedBatch: readonly OfflinePunchItem[],
  result: OfflinePunchSyncV2Result
): OfflinePunchReconciliation {
  const batchReconciled = reconcileOfflinePunchSyncV2(syncedBatch, result);
  const syncedBatchUuids = new Set(
    dedupeOfflinePunchQueue(syncedBatch).map((item) => item.offlineClientUuid)
  );
  const concurrentAdditions = dedupeOfflinePunchQueue(currentQueue).filter(
    (item) => !syncedBatchUuids.has(item.offlineClientUuid)
  );
  const mergedRemaining = dedupeOfflinePunchQueue([
    ...batchReconciled.remainingQueue,
    ...concurrentAdditions,
  ]).sort((a, b) => a.punchTime.localeCompare(b.punchTime));

  return {
    ...batchReconciled,
    remainingQueue: mergedRemaining,
  };
}
