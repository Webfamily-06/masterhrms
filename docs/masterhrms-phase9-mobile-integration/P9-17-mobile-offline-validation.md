# Phase 9 — Mobile Offline Validation

- `utils/offline-punch-queue.ts` enforces UUID deduplication (`dedupeOfflinePunchQueue`), chronological sort, max queue cap (50), V2 idempotent sync payload (`POST /api/v1/mobile/sync-offline-punches`), and retryable vs permanent rejection reconciliation.
- Sign-out purges TanStack Query cache and offline queue cleanly with 3s timeout guard on push token revocation.
