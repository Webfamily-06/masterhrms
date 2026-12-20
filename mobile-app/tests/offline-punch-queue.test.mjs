import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfflinePunchSyncV2Payload,
  dedupeOfflinePunchQueue,
  enqueueOfflinePunch,
  isRetryablePunchRejection,
  normalizeOfflinePunchItem,
  normalizeOfflinePunchSyncV2Result,
  reconcileOfflinePunchSyncV2,
} from '../utils/offline-punch-queue.ts';

function makePunch(overrides = {}) {
  return {
    offlineClientUuid: 'uuid-1',
    punchType: 'check_in',
    captureMode: 'offline_sync',
    punchTime: '2026-04-10T09:00:00.000Z',
    latitude: 12.9716,
    longitude: 77.5946,
    note: '  Office gate  ',
    ...overrides,
  };
}

test('normalizeOfflinePunchItem sanitizes GPS coordinates, trims notes, and rejects malformed records', () => {
  const valid = normalizeOfflinePunchItem(makePunch());
  assert.deepEqual(valid, {
    offlineClientUuid: 'uuid-1',
    punchType: 'check_in',
    captureMode: 'offline_sync',
    punchTime: '2026-04-10T09:00:00.000Z',
    latitude: 12.9716,
    longitude: 77.5946,
    note: 'Office gate',
  });

  // Invalid coordinates (NaN, Infinity, or out-of-range latitude > 90) collapse cleanly to null
  const badGps = normalizeOfflinePunchItem(
    makePunch({ latitude: 95.5, longitude: 77.5, note: '   ' })
  );
  assert.equal(badGps?.latitude, null);
  assert.equal(badGps?.longitude, null);
  assert.equal('note' in badGps, false);

  const nanGps = normalizeOfflinePunchItem(makePunch({ latitude: Number.NaN, longitude: Number.POSITIVE_INFINITY }));
  assert.equal(nanGps?.latitude, null);
  assert.equal(nanGps?.longitude, null);

  // Missing UUID or invalid punchType is rejected
  assert.equal(normalizeOfflinePunchItem(makePunch({ offlineClientUuid: '   ' })), null);
  assert.equal(normalizeOfflinePunchItem(makePunch({ punchTime: '' })), null);
  assert.equal(normalizeOfflinePunchItem(makePunch({ punchType: 'break_start' })), null);
});

test('enqueueOfflinePunch deduplicates idempotently, sorts chronologically, and enforces maxQueueSize', () => {
  const p2 = makePunch({ offlineClientUuid: 'u-2', punchTime: '2026-04-10T18:00:00.000Z', punchType: 'check_out' });
  const p1 = makePunch({ offlineClientUuid: 'u-1', punchTime: '2026-04-10T09:00:00.000Z', punchType: 'check_in' });

  let queue = enqueueOfflinePunch([], p2, 50);
  queue = enqueueOfflinePunch(queue, p1, 50);
  // Chronological order: check_in before check_out
  assert.deepEqual(
    queue.map((p) => p.offlineClientUuid),
    ['u-1', 'u-2']
  );

  // Re-enqueuing same UUID is a no-op
  const deduped = enqueueOfflinePunch(queue, { ...p1, note: 'Duplicate tap' }, 50);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].note, 'Office gate');

  // Enforcing maxQueueSize keeps the most recent punches
  const p3 = makePunch({ offlineClientUuid: 'u-3', punchTime: '2026-04-11T09:00:00.000Z' });
  const capped = enqueueOfflinePunch(queue, p3, 2);
  assert.deepEqual(
    capped.map((p) => p.offlineClientUuid),
    ['u-2', 'u-3']
  );
});

test('dedupeOfflinePunchQueue and buildOfflinePunchSyncV2Payload emit clean V2 batch payloads', () => {
  const rawQueue = [
    makePunch({ offlineClientUuid: 'u-b', punchTime: '2026-04-10T18:10:00.000Z', punchType: 'check_out' }),
    makePunch({ offlineClientUuid: 'u-a', punchTime: '2026-04-10T09:05:00.000Z', punchType: 'check_in' }),
    makePunch({ offlineClientUuid: 'u-a', punchTime: '2026-04-10T09:05:00.000Z', punchType: 'check_in', note: 'Dup' }),
    makePunch({ offlineClientUuid: '', punchTime: '2026-04-10T10:00:00.000Z' }),
  ];

  const deduped = dedupeOfflinePunchQueue(rawQueue);
  assert.equal(deduped.length, 2);

  const payload = buildOfflinePunchSyncV2Payload(rawQueue);
  assert.equal(Array.isArray(payload.punches), true);
  assert.deepEqual(
    payload.punches.map((p) => p.offlineClientUuid),
    ['u-a', 'u-b']
  );
  assert.equal(payload.punches[0].note, 'Office gate');
});

test('normalizeOfflinePunchSyncV2Result computes counts reliably from per-item results', () => {
  const normalized = normalizeOfflinePunchSyncV2Result(
    {
      results: [
        { offlineClientUuid: 'u-1', status: 'synced', punchId: 'p-1' },
        { offlineClientUuid: 'u-2', status: 'duplicate', punchId: 'p-2' },
        { offlineClientUuid: 'u-3', status: 'rejected', code: 'RATE_LIMITED' },
      ],
    },
    3
  );
  assert.equal(normalized.total, 3);
  assert.equal(normalized.syncedCount, 1);
  assert.equal(normalized.duplicateCount, 1);
  assert.equal(normalized.rejectedCount, 1);
  assert.equal(normalized.results.length, 3);
});

test('reconcileOfflinePunchSyncV2 clears synced/duplicate, retains retryable/missing, and drops terminal rejections', () => {
  const queue = [
    makePunch({ offlineClientUuid: 'u-synced', punchTime: '2026-04-10T09:00:00.000Z' }),
    makePunch({ offlineClientUuid: 'u-dup', punchTime: '2026-04-10T09:05:00.000Z' }),
    makePunch({ offlineClientUuid: 'u-retry', punchTime: '2026-04-10T13:00:00.000Z', punchType: 'check_out' }),
    makePunch({ offlineClientUuid: 'u-invalid', punchTime: '2026-04-10T14:00:00.000Z' }),
    makePunch({ offlineClientUuid: 'u-missing', punchTime: '2026-04-10T18:00:00.000Z', punchType: 'check_out' }),
  ];

  const syncResult = {
    total: 5,
    syncedCount: 1,
    duplicateCount: 1,
    rejectedCount: 2,
    results: [
      { offlineClientUuid: 'u-synced', status: 'synced', punchId: 'srv-1' },
      { offlineClientUuid: 'u-dup', status: 'duplicate', punchId: 'srv-2' },
      { offlineClientUuid: 'u-retry', status: 'rejected', code: 'DB_TIMEOUT', reason: 'Transient lock' },
      { offlineClientUuid: 'u-invalid', status: 'rejected', code: 'OUTSIDE_GEOFENCE', reason: 'Too far from site' },
    ],
  };

  assert.equal(isRetryablePunchRejection(syncResult.results[2]), true);
  assert.equal(isRetryablePunchRejection(syncResult.results[3]), false);

  const reconciled = reconcileOfflinePunchSyncV2(queue, syncResult);
  assert.deepEqual(reconciled.syncedUuids, ['u-synced']);
  assert.deepEqual(reconciled.duplicateUuids, ['u-dup']);
  assert.deepEqual(reconciled.droppedUuids, ['u-invalid']);
  assert.deepEqual(reconciled.retryableUuids, ['u-retry', 'u-missing']);
  assert.deepEqual(
    reconciled.remainingQueue.map((p) => p.offlineClientUuid),
    ['u-retry', 'u-missing']
  );

  // Summary-only full success clears queue; summary-only partial rejection preserves queue
  const fullCleared = reconcileOfflinePunchSyncV2(queue.slice(0, 2), {
    total: 2,
    syncedCount: 2,
    duplicateCount: 0,
    rejectedCount: 0,
    results: [],
  });
  assert.equal(fullCleared.remainingQueue.length, 0);

  const summaryReject = reconcileOfflinePunchSyncV2(queue.slice(0, 2), {
    total: 2,
    syncedCount: 1,
    duplicateCount: 0,
    rejectedCount: 1,
    results: [],
  });
  assert.equal(summaryReject.remainingQueue.length, 2);
});
