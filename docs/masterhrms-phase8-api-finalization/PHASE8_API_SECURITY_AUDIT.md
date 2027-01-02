# MasterHRMS Phase 8 — API Security Audit

- `POST /api/auth/request-otp`: `authCredentialRateLimiter` + `requireAuth` + 30s purpose-scoped resend cooldown + zero `devOtp` leakage in production.
- `GET /api/qz/certificate`: `publicApiRateLimiter` enforced; `POST /api/qz/sign`: `requireAuth` + `resolveTenantContext` + sanitized 500 error envelope.
- WFH & Overtime approval aliases delegate directly to canonical handlers preserving `SELF_APPROVAL_FORBIDDEN` (403), direct-manager RBAC, period-lock checks (423), leave-conflict checks (409), and `ALREADY_DECIDED` (409).
- Global 404/error handler emits correlation `requestId` and never exposes stack traces.
