# MasterHRMS Phase 8 — API Contract Standardization Report

- Created reusable [api-contract.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/lib/api-contract.ts) exporting `defaultErrorCodeForStatus()`, `buildApiErrorEnvelope()`, and `sendApiError()`.
- Standardized Express global 404 and global error handlers in `server/src/index.ts` to return `{ success: false, error, code, requestId, path? }` while preserving existing `error`, `path`, and `requestId` fields backward-compatibly.
- Aligned Web (`CMS/src/lib/api.ts`) and Mobile (`mobile-app/services/api.ts`) transport layers on `X-Permission-Version`, HTTP `429 Retry-After`, and `Idempotency-Key`.
