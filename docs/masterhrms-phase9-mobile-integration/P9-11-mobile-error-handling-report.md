# Phase 9 — Mobile Error Handling Report

- Global `ErrorBoundary` in `app/_layout.tsx` renders `CompassOtterErrorView`.
- Standardized `ApiError` carries `status`, `code`, `data`, `retryAfterSeconds`, and `requestId`.
- Offline, timeout (`408 TIMEOUT`), network (`0 NETWORK_ERROR`), 401 refresh, 402 subscription, 403 device revocation, 429 rate-limit, and 503 maintenance intercepts verified.
