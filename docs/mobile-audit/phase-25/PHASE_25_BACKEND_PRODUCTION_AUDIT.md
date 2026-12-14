# MASTERHRMS Phase 25 — Backend Production Readiness Audit

**Date:** 2026-12-14  
**Scope:** Forensic audit of `server/src/index.ts`, security middleware, crypto configuration, rate limiting, file uploads, background workers, schedulers, health endpoints, and WebSocket/serverless architecture.

---

## 1. Security & Runtime Architecture Controls Verified

| Area | Audited Implementation | Verification Status & Risk Classification |
| :--- | :--- | :--- |
| **Mandatory Crypto Fail-Closed Guard** | `validateStartupCryptoConfig()` (`server/src/lib/crypto-config.ts`) halts boot in `NODE_ENV=production` if `JWT_SECRET` is missing or `< 32` chars, and evaluates `STORAGE_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `AI_ENCRYPTION_KEY`. | **Verified (`PASS`)** — Notice strict `checkAllServices` warns when service keys are unset unless services are invoked (where service getters fail closed). |
| **Model Isolation Check** | `validateTenantModelClassifications()` halts boot in `NODE_ENV=production` on tenant model conflicts (`SEC-006`). | **Verified (`PASS`)** |
| **HTTP Security Headers** | `securityHeadersMiddleware` (`server/src/middleware/security-hardening.middleware.ts`) sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, API CSP `default-src 'none'`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`, HSTS (`max-age=31536000`), and strips `X-Powered-By`. | **Verified (`PASS` — covered in `negative-security-and-queue.test.ts`)** |
| **Auth Endpoint DoS Guard & Rate Limiting** | Strict `256kb` JSON parser (`strictAuthJsonParser`) placed ahead of `50mb` global parser across login/register/reset/2FA endpoints; `authRateLimiter` (Redis-backed when `REDIS_URL` set, bounded in-memory Map fallback); worker-thread Argon2id/bcrypt queue. | **Verified (`PASS`)** |
| **CORS Origin Enforcement** | `isOriginAllowed(origin)` + explicit `403 CORS_DISALLOWED` for unpermitted origins (`server/src/index.ts`). | **Verified (`PASS`)** |
| **File Upload & Path Security** | `uploadsSecurityMiddleware` blocks `%2e%2e`, null bytes, and confidential prefix traversal with `400 PATH_TRAVERSAL_BLOCKED`; restricts public prefixes to anchored paths (`/branding/`, `/avatars/`). | **Verified (`PASS` — tested in `negative-security-and-queue.test.ts`)** |
| **Prod vs Non-Prod Dev Shims** | `super.routes.ts:5728` disables mock DNS (`x-test-mock-dns` / `MOCK_DNS_VERIFY`) when `NODE_ENV === "production"`; `index.ts` skips loading local `.env` files in production/serverless; `/api/health/diag` requires matching `x-diag-token === process.env.DIAG_TOKEN` (`403` otherwise). | **Verified (`PASS`)** |
| **Health Probes** | `/api/health`, `/api/health/live`, `/api/health/db` (3s DB timeout), `/api/health/ready`, `/api/health/queues` (non-PII telemetry). Live port `4000` `/api/health` returned `200` and `/api/v1/*` protected routes returned `401`. | **Verified (`PASS`)** |
| **Background Workers & Serverless Topology** | In persistent Node (`!isServerless`), starts `OutboxService`, `WebhookRetryWorker`, `CalendarReminderScheduler`, `startChatScheduledMessagesCron`, and `ManagedSchedulerService` (`payroll.autopilot_tick`, `projects.overdue_and_digest`) with `SIGTERM`/`SIGINT` 10s graceful drain. On Vercel serverless (`vercel.json`), WebSockets require `PUSHER_ENABLED=true` & `STORAGE_PROVIDER=r2` for persistent media. | **Verified (`WARN` on Vercel stateful limits — architectural constraint documented)** |
| **Dependency Vulnerabilities** | `npm --prefix server audit --omit=dev --audit-level=high`: **18 advisories** (`9` moderate, `8` high, `1` critical — `cross-spawn` Windows command injection, `ws`, `multer`, `body-parser`, `zod`, `nodemailer`, `unzipper`). | **Medium/High Backlog** (schedule `npm audit fix` regression cycle) |
