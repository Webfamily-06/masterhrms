# MasterHRMS Phase 1 — MODULE 5: API Security & Common Backend Foundation Report

- **Module Name:** Module 5 — API Security & Common Backend Foundation
- **Execution Waves Completed:** Wave 1 Discovery → Wave 2/3 Backend & API Implementation → Wave 4 API Verification → Wave 5 Mobile Contract Integration → Wave 6 Final QA & Sign-off
- **Findings Summary:** **18 total** (`9` P0, `4` P1, `4` P2, `1` P3) — **18 / 18 Completed (`0` remaining)**
- **Database Impact:** **Zero Prisma DDL / schema migrations** (`chat_media_blobs` formal Prisma model migration documented as optional in `PHASE1_DATABASE_IMPACT_REPORT.md`)
- **Module Sign-off Recommendation:** **APPROVED — COMPLETE**

---

## 1. Findings & Resolution Matrix

| Finding ID | Priority | Scope & Root Cause | Resolution Implemented | Verification Evidence |
|---|---|---|---|---|
| **`P1-API-001`** | **P0** | Pre-auth `enforceIdempotency` collapsed all tenants into `"default"/"anonymous"` enabling unauthenticated cross-tenant 2xx replay & 409 lock poisoning | Restricted to mutating methods (`POST`/`PUT`/`PATCH`/`DELETE`), cryptographically verified JWT + security-cache revocation + active `DeviceSession` pre-auth, failed closed (`next()`) on unauth/invalid/revoked requests, and rejected `"default"/"anonymous"` in `IdempotencyService.checkAndLock` | `TC-M5-01` PASS (`phase1-module5-api-security.test.ts`) |
| **`P1-API-002`** | **P0** | Untrusted `X-Forwarded-Host` bypassed CORS & CSRF; `path.includes("/webhook")` exempted authenticated outbound webhook CRUD from CSRF | Added `resolveTrustedRequestHost()` (only trusting verified domains/configured hosts) across CORS & CSRF; replaced `path.includes("/webhook")` with anchored `CSRF_EXEMPT_INBOUND_PATTERNS` for HMAC-verified inbound callbacks only | `TC-M5-02` PASS |
| **`P1-API-010`** | **P0** | Mobile `uploadPersonalFile` read `uploadId` instead of `sessionId` (100% failure); `apiUpload` omitted tenant headers; 401 retry regenerated `Idempotency-Key` | Read `session.sessionId \|\| session.fileId \|\| ...`, resolved relative `uploadUrl`, forwarded real file size; persisted `expo-crypto` UUID `Idempotency-Key` across 401 retry; injected `x-tenant-slug`/`x-tenant-id` in `getAuthHeaders()` | `TC-M5-03` PASS (`phase1-module5-api-contracts.test.mjs`) |
| **`GAP-M011`–`GAP-M014`** | **P0** | 4 100%-failing mobile contracts: ESS Asset Request, ESS Document Request, ESS Suggestion Box (`categoryId` + entitlement), HR Plant Ops Visitor (`phone`/`purpose` + `onError`) | Aligned canonical payloads & defensive server validation in `asset.service.ts` & `document.service.ts`; wired `getSuggestionBoxCategories()`, category chips, anonymous toggle & `suggestion-box` entitlement in `EssFeedbackPanel`; added validated `phone`/`purpose` + error banner in `HrPlantOpsPanel` | `TC-M5-04`..`TC-M5-07` PASS |
| **`GAP-M017`** & **`P1-API-003`** | **P0 / P1** | Bug report raw `fetch()` FormData crash + server `..png` self-block; public folder upload bypass, untrusted `.svg` XSS, presigned size/magic-byte gaps | Restricted bug-report upload to PNG/JPEG/WebP with single-dot `.png`; migrated mobile `bug-report.tsx` to `apiUpload` + 5 MB/MIME guard + `['my-bug-reports']` invalidation; restricted all public prefixes in `media.routes.ts` to `super_admin`; blocked untrusted `.svg`; enforced `100 MB` cap, Buffer check & `completeSession()` magic-byte validation | `TC-M5-08`, `TC-M5-10` PASS |
| **`GAP-M018`** | **P0** | `attachment-picker.ts` Expo SDK 58 `expo-file-system` crash + `*/*` MIME + unbounded base64 RAM read | Switched to `expo-file-system/legacy`, explicit safe MIME allowlist, `10 MB` cap pre-base64, and media-library permission request | `TC-M5-09` PASS |
| **`P1-API-004`** | **P1** | Pino `REDACT_PATHS` omitted OTP, MFA, reset, backup codes, 2FA secrets & password rotation keys | Expanded & exported `REDACT_PATHS` in `server/src/lib/logger.ts`; verified production OTP console log guards intact | `TC-M5-11` PASS |
| **`P1-API-005`** | **P1** | Missing rate limiters on `/exchange-handoff`, `/refresh`, `/public/tenant/*`, `/two-factor-auth/*`, `publicFilesRouter`; `?password=` accepted in query string | Attached `authCredentialRateLimiter` & `publicApiRateLimiter` across all routes; rejected `?password=` with `400 QUERY_PASSWORD_FORBIDDEN` | `TC-M5-12` PASS |
| **`P1-API-006`** | **P1** | Weak temp passwords & missing session revocation on admin reset/delete | Verified CSPRNG `generateStrongTemporaryPassword()` + `STRONG_PASSWORD_REGEX` + `revokeAllSessions` across `workspace.routes.ts` (completed in M4 & verified in M5) | `TC-M5-13` PASS |
| **`P1-API-007`–`009`, `011`** | **P2 / P3** | Prototype pollution, recursive 5xx leak keys, uncapped `?limit=` DoS, backup SQL quote escaping, non-constant `DIAG_TOKEN`, conflicting frame headers | Mounted `prototypePollutionSanitizerMiddleware`; expanded recursive 5xx scrubbing; capped `?limit=` in `returns.routes.ts` (100) & `storage-admin.service.ts` (200); escaped SQL identifier quotes in `backup.service.ts`; `app.disable("x-powered-by")`, `X-Frame-Options: DENY`, `timingSafeEqualString` on `DIAG_TOKEN` | `TC-M5-14`..`TC-M5-16`, `TC-M5-18` PASS |
| **`GAP-M057`** | **P2** | `file-download.ts` lacked 401 refresh-and-retry; `confirm-action.tsx` cleared callback before await | Exported `tryRefreshAuthToken` and wired 401 retry into `file-download.ts`; preserved `confirmAction` callback until `cb()` succeeds | `TC-M5-17` PASS |

---

## 2. Verification & Regression Summary

- **Server TypeScript:** `0` errors (`npx tsc --noEmit`).
- **Server Security & Regression Sweep:** **`8/8` files, `116/116` tests PASS** (including `17/17` new `phase1-module5-api-security.test.ts`).
- **Mobile TypeScript & Tests:** `0` errors; **`138/138` tests PASS** (including `8/8` new `phase1-module5-api-contracts.test.mjs`).
