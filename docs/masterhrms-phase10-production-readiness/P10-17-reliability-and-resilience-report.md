# Phase 10 — Reliability & Resilience Report

**Timestamp:** `2027-01-02T10:50:00+05:30`

- **Web Offline Resilience (`P10-REL-001`):** Pre-hydration `window.__MHRMS_OFFLINE__` listener bridge added in `CMS/src/app/layout.tsx` and synced with `OfflineBanner`, handling pre-hydration and post-hydration offline/online transitions cleanly with auto-replay hook.
- **Mobile Offline Sync:** `offline-punch-queue.ts` deduplicates with `offlineClientUuid`, caps queue at `50`, and syncs idempotently to `/api/v1/mobile/sync-offline-punches`.
- **Rate Limiting & Retry-After:** Global tiered limiter + `sensitiveEndpointLimiter` return HTTP `429` with `RateLimit-*` and `Retry-After` headers and audit log events.
- **Playwright Root Cause Discovered:** Verified that `OfflineBanner` renders immediately (`statusCount: 1`, `reactEls: 191`, `errs: []`) once Next.js script chunks complete loading (`waitUntil: "load"` vs premature `domcontentloaded` offline cutoff).
- **Graceful 500 Handling:** `phase6-employee-ess.spec.ts` confirms simulated `500` on ESS shifts does not crash the UI; `qzRouter` fails closed (`503`) and sanitizes internal error stacks.
