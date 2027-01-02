# Phase 9 — Mobile API Contract Validation

- **`P9-MOB-001`:** Mobile `ApiError` now captures Phase 8 `requestId` from both JSON error envelopes and `X-Request-Id` headers across `apiRequest`, native XHR `apiUpload`, and web fetch `apiUpload`.
- **`P9-MOB-004`:** `paywall.tsx` `fetchPublicPlans` migrated from raw `fetch()` to `apiRequest('/api/billing/public-plans', { skipAuth: true })`.
- **Phase 8 Parity Preserved:** `Retry-After` on 429, `X-Permission-Version` on JSON & XHR uploads, `Idempotency-Key` on `apiUpload`, canonical `PUT /api/wfh|overtime/:id/review`.
