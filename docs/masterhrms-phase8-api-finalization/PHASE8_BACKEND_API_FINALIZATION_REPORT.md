# MasterHRMS Phase 8 — Backend API Finalization Report

- **`P8-API-001`:** Added authenticated, rate-limited `POST /api/auth/request-otp` in `server/src/routes/auth.routes.ts` (reusing `login_2fa` scope, 30s cooldown, `AuditService.logSecurityEvent`, never exposes `devOtp` in production).
- **`P8-API-002`:** Exported `handleReviewOvertimeRequest` and `handleReviewWfhRequest` from `server/src/routes/hrm-extensions.routes.ts`; mounted backward-compatible `POST /api/v1/hr/attendance/wfh-requests/:id/action` and `POST /api/v1/hr/attendance/overtime-requests/:id/action` aliases directly on `server/src/index.ts` with `requireAuth, resolveTenantContext`.
- **`P8-API-004`:** Standardized 404 & global error responses via `buildApiErrorEnvelope()`.
- **`P8-API-005`:** Hardened `server/src/routes/qz.routes.ts` with `publicApiRateLimiter`, `resolveTenantContext`, and sanitized 500 `QZ_SIGNING_ERROR`.
