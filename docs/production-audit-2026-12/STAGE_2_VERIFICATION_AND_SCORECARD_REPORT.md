# MasterHRMS — Stage 2 Verification Audit & Official Scorecard Report

**Audit Date:** 2026-12-22  
**Baseline Commit:** `4dce324e` (`main` — Verified Clean Read-Only Tree, Zero Source Code Modified)  
**Scope:** All **127 checkpoints** across 13 technical domains derived from the 14 uploaded engineering, architecture, security, resilience, and QA reference PDFs  
**Linked Master Checklist:** [MASTER_ENGINEERING_PRODUCTION_CHECKLIST.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/production-audit-2026-12/MASTER_ENGINEERING_PRODUCTION_CHECKLIST.md)

---

## 1. Executive Summary & Official Scorecard

MasterHRMS has rich functional breadth (HR, Payroll, Leave, Attendance, Mail, Calendar, Video Conferencing, POS, CRM, Projects, LMS, Copilot, Mobile App), reflected in **56 `PARTIAL`** checkpoints where foundational infrastructure exists. However, when audited strictly against the **14 enterprise production-engineering standards**, MasterHRMS scores **40.0 / 127 (`31.5%` 🔴)**.

| # | Domain | Total | PASS `[x]` | PARTIAL `[~]` | FAIL `[!]` | Points | Score | Target |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | Reusable UI Primitives & Feature Architecture | 13 | 3 | 4 | 6 | 5.0 | **38.5%** | ≥ 90% |
| 2 | Frontend Production Polish & UX | 15 | 2 | 9 | 4 | 6.5 | **43.3%** | ≥ 90% |
| 3 | Accessibility (WCAG 2.1 AA) & Technical SEO | 10 | 1 | 7 | 2 | 4.5 | **45.0%** | ≥ 90% |
| 4 | Cookies vs Browser Storage & App Security | 12 | 2 | 6 | 4 | 5.0 | **41.7%** | 100% |
| 5 | Backend Architecture, API Standards & Config | 8 | 1 | 2 | 5 | 2.0 | **25.0%** | ≥ 90% |
| 6 | Concurrency Control & Race-Condition Safety | 10 | 0 | 4 | 6 | 2.0 | **20.0%** | 100% |
| 7 | Idempotency & Duplicate-Action Prevention | 8 | 1 | 2 | 5 | 2.0 | **25.0%** | 100% |
| 8 | Third-Party API Resilience (5 Rings) | 6 | 0 | 2 | 4 | 1.0 | **16.7%** | ≥ 90% |
| 9 | DB Connection Pooling, Indexing & Scaling | 8 | 0 | 5 | 3 | 2.5 | **31.3%** | ≥ 90% |
| 10 | Rate Limiting, Caching & Background Queues | 10 | 2 | 5 | 3 | 4.5 | **45.0%** | ≥ 90% |
| 11 | Observability (Pino, RED/USE, OTel, Sentry) | 9 | 0 | 0 | 9 | 0.0 | **0.0%** | ≥ 90% |
| 12 | CI/CD, Docker & Zero-Downtime Deployment | 8 | 0 | 5 | 3 | 2.5 | **31.3%** | ≥ 90% |
| 13 | 12-Step QA, Integration, Load & Stress Testing | 10 | 0 | 5 | 5 | 2.5 | **25.0%** | ≥ 90% |
| | **GRAND TOTAL** | **127** | **12 (9.4%)** | **56 (44.1%)** | **59 (46.5%)** | **40.0 / 127** | **31.5% 🔴** | **≥ 90% 🟢** |

---

## 2. Live Non-Destructive Runtime Probes (Verified 2026-12-22)

| Endpoint / Probe | Result | Key Observation |
| :--- | :---: | :--- |
| `GET http://127.0.0.1:4000/api/health` | `200 OK` | Security headers (`CSP`, `nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`) present; **`X-Request-Id` missing**; **`RateLimit-*` missing** on non-auth routes. |
| `GET http://127.0.0.1:4000/health/live` & `/api/health/live` | `200 OK` | Fast liveness response (`uptimeSeconds`), but code conflates `isShuttingDown` with liveness (`CHK-12.01`). |
| `GET http://127.0.0.1:4000/health/ready` & `/api/health/ready` | `200 OK` | Live DB ping (`connected`, `latencyMs: 100`), `3s` timeout + `$queryRawUnsafe("SELECT 1")` (`CHK-12.02`). |
| `GET http://127.0.0.1:4000/api/health/queues` | `401` | Properly protected behind authentication. |
| `GET http://127.0.0.1:4000/metrics` | `404` | **No Prometheus RED/USE `/metrics` endpoint** (`CHK-11.06`). |
| `GET http://127.0.0.1:4000/api/health` (`Origin: https://evil-attacker.example.com`) | `403` | Disallowed CORS origin cleanly rejected (`CHK-05.06` PASS). |
| `GET http://127.0.0.1:3000/login` | `200 OK` | Full CMS security headers (`HSTS`, `CSP`, `nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`). |
| `GET http://127.0.0.1:3000/robots.txt` & `/sitemap.xml` | `200 OK` | Valid `robots.txt` (1,324 B) & `sitemap.xml` (14,017 B) served cleanly. |
| `GET http://127.0.0.1:3000/site.webmanifest` & `/manifest.webmanifest` | `404` / `ERR` | Duplicate manifest files (`CMS/public/manifest.webmanifest` + `CMS/src/app/site.webmanifest`) broken on dev probe (`CHK-03.10`). |
| `GET http://127.0.0.1:3000/definitely-nonexistent-route-verify` | `404` | Compass Otter 404 route responds cleanly (`CHK-02.04`). |
| Local Tooling (`docker`, `npx`, `k6`) | Ready / Partial | `docker` & `npx` installed; `k6` CLI not installed locally (can run via Docker `grafana/k6`). |

---

## 3. Top 15 P0 Production Risks (Ranked by Blast Radius)

| Rank | ID(s) | Critical Finding | Exact Location | Production Impact |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `CHK-04.08` | **Confirmed Stored XSS & Unsandboxed Iframes** | [me/alumni/page.tsx:734](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/me/alumni/page.tsx#L734), [barcode.ts:74](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/barcode.ts#L74), [super/email-templates/page.tsx:1558](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/super/email-templates/page.tsx#L1558), [universal-email-preview-suite.tsx:468](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/email/universal-email-preview-suite.tsx#L468) | Paired with `localStorage` JWTs (`CHK-04.01`), a single malicious alumni letter, product barcode SKU, or email template can execute JS and steal admin/SuperAdmin session tokens. |
| **2** | `CHK-04.01`, `CHK-04.02`, `CHK-04.03` | **`localStorage` JWTs + Missing `cookie-parser` + 7-Day Access Tokens** | [api.ts:97-116](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/api.ts#L97-L116), [server/src/index.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts), [auth.routes.ts:858-866,2988](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/auth.routes.ts#L858-L866) | `req.cookies` is ALWAYS `undefined` at runtime; CMS never uses `HttpOnly` cookies or `/auth/refresh`; privileged `hrms_super_admin_backup_token` sits in `localStorage`. |
| **3** | `CHK-06.09` | **External Video OAuth/HTTP & Pusher Calls Inside Tenant-Wide DB Advisory Lock** | [booking-conferencing.service.ts:3262-3456](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/booking-conferencing.service.ts#L3262-L3456) | Slow Zoom/Google/Teams/Zoho API stalls ALL bookings for a tenant and exhausts PostgreSQL connections. |
| **4** | `CHK-06.01`, `06.02`, `06.03`, `06.05`, `06.07` | **Financial, Leave, EWA, Asset & Invoice Race Conditions** | [leave.service.ts:2390](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/leave.service.ts#L2390), [wave3-talent-ewa-ai.routes.ts:536](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/wave3-talent-ewa-ai.routes.ts#L536), [assets.routes.ts:537](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/assets.routes.ts#L537), [billing.routes.ts:581](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/billing.routes.ts#L581), [bank-payout.service.ts:404](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/bank-payout.service.ts#L404) | Simultaneous requests can overdraw EWA salary caps, double-assign physical assets, overdraw regular paid leave, create duplicate payroll runs/payout batches, and emit duplicate invoice numbers. |
| **5** | `CHK-07.01`, `07.04`, `07.05`, `07.06` | **In-Memory Idempotency Lock + Financial Routes Unprotected** | [idempotency.service.ts:24-140](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/idempotency.service.ts#L24-L140), [api.ts:207-285](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/api.ts#L207-L285) | Only 3 non-financial route files wire `enforceIdempotency`; Payroll, Bank Payouts, Billing, EWA, POS Sales, and Leave Approval have zero idempotency protection; multi-instance requests bypass in-memory Map. |
| **6** | `CHK-08.01`, `08.03`, `08.04`, `08.06` | **75% External `fetch()` Unbounded (`123/164`) + `0` Circuit Breakers + `256` Silent External Catches** | `external-gateways.service.ts`, `mail-oauth.service.ts`, `gateway-verification.service.ts`, `ai-gateway.service.ts`, `mailer.factory.ts` | Any hung upstream API hangs Node.js sockets until serverless timeout, causes retry storms (`EmailOutboxService` retries every 5s with no backoff), and silently drops failures. |
| **7** | `CHK-04.10` | **Unvalidated Raw File Uploads Written Directly to Local Disk** | [projects-workspace.routes.ts:2012-2040](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/projects-workspace.routes.ts#L2012-L2040), [files.routes.ts:403-432](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/files.routes.ts#L403-L432), [mail.routes.ts:72-86](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/mail.routes.ts#L72-L86) | Arbitrary file upload risk (zero MIME/extension/magic-byte check on project files) + lost files on serverless/multi-instance local disk. |
| **8** | `CHK-04.12` | **22 Unclassified Prisma Models + 69 Routes Importing `rawPrisma`** | [tenant-models.config.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/config/tenant-models.config.ts) | Unclassified models risk runtime `403 TENANT_CONTEXT_REQUIRED` crashes on `prismaProxy` or missing tenant isolation where `rawPrisma` is used directly. |
| **9** | `CHK-09.02`, `CHK-09.07`, `CHK-10.09` | **Multi-Instance Scaling Hazards (`connectionLimit: 35`, In-Memory Cron Locks, Unbounded Maps)** | [prisma.ts:9-13](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/prisma.ts#L9-L13), [managed-scheduler.service.ts:662](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/scheduler/managed-scheduler.service.ts#L662), [index.ts:1379](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts#L1379) | 3+ instances exhaust Supabase pooler connections (`3 × 35 = 105`), run all 18 cron jobs (incl. AutoPilot Payroll & Billing) multiple times simultaneously, leak memory in 10+ unbounded `Map`s, and orphan `WebhookRetryWorker` on `SIGTERM`. |
| **10** | `CHK-11.01` – `11.09` | **Zero Production Observability Stack (`0 / 9`)** | `server/package.json`, `server/src/` (`1,462` raw `console.*`) | Zero structured JSON logging (`pino`), zero `X-Request-Id` tracing, zero PII log redaction, zero RED/USE `/metrics`, zero OpenTelemetry, zero Sentry, zero `RUNBOOK.md`. |
| **11** | `CHK-10.02`, `CHK-10.03` | **No Global API / Public / AI / SCIM Rate Limiter + No Frontend `429` Handling** | [server/src/index.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts), [CMS/src/lib/api.ts:276-315](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/api.ts#L276-L315) | Public job boards, preboarding, AI Copilot, and SCIM endpoints are unprotected against scraping/DoS; `429` responses aren't handled gracefully in UI. |
| **12** | `CHK-05.01`, `CHK-05.03`, `CHK-05.08` | **No Zod Startup Env Schema + 93% Unvalidated Routes + Express 4 Missing `express-async-errors`** | [server/src/index.ts:44](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts#L44), `server/src/routes/*.ts` (`13/191` Zod) | Misconfigured deployments boot broken; unhandled async route rejections hang HTTP connections indefinitely; malformed payloads hit Prisma directly. |
| **13** | `CHK-02.04`, `CHK-02.12`, `CHK-02.13` | **Unmounted `SessionExpiredModal` & `OfflineBanner` + 85 Native `confirm()`/`prompt()` + Unconfirmed Permanent Mail Delete** | [AppProviders.tsx](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/providers/AppProviders.tsx), [mailbox-client.tsx:1525](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/email/mailbox-client.tsx#L1525) | Expired sessions and offline transitions silently fail with no UI feedback; permanent mail deletion fires on a single click without confirmation. |
| **14** | `CHK-12.04`, `12.06`, `13.06`–`13.08` | **Zero CI/CD Pipeline, Zero Dockerfile, Zero Real-DB Integration / `k6` Load & Stress Suites** | `.github/workflows/`, `server/src/index.ts` | Regressions can merge unchecked; no reproducible container image; no automated proof of p95 latency or crash recovery under load. |
| **15** | `CHK-03.03`, `03.04`, `03.05`, `02.10` | **Accessibility & Performance Gaps (`92.4%` Icon Buttons Missing `aria-label`, `images.unoptimized: true`, `0` `loading.tsx`)** | [CMS/next.config.ts:8](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/next.config.ts#L8), [master-hrms.css:501-626](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/styles/master-hrms.css#L501-L626) | Fails WCAG 2.1 AA (contrast down to `2.60:1`, 225 stripped focus outlines), ships unoptimized images, and stalls perceived navigation without route loading states. |

---

## 4. Stage 3 Prioritized Execution Plan (4 Shippable Waves → Target ≥ 90% 🟢)

Each wave is scoped to ship cleanly with full TypeScript, Vitest, Next.js build, and Playwright verification before starting the next wave.

### Wave 1 — Security, Auth Cookies, XSS, Uploads, RBAC & Backend Hardening
*Closes Sections 4 & 5 (`+23` pts → Projected Total: **~50% 🟠**)*
1. **Immediate XSS & Iframe Fixes (`CHK-04.08`):** Wrap `me/alumni/page.tsx:734` in `sanitizeHtml()`, XML-escape `CMS/src/lib/barcode.ts:74`, add `sandbox=""` to email preview iframes, escape `<` in JSON-LD scripts.
2. **`HttpOnly` Cookie Auth + Refresh Rotation + CSRF (`CHK-04.01`–`04.04`, `04.07`):** Install & mount `cookie-parser`, issue server-set `HttpOnly; Secure; SameSite=Lax` access & refresh cookies (`path: "/api"`), shorten default access JWT TTL (`15m–1h`), wire silent `401` refresh + `credentials: "include"` in `CMS/src/lib/api.ts`, add CSRF Origin/Referer + double-submit middleware, remove JWTs/backup tokens from `localStorage`, move `FormDraftAutosaveProvider` & `use-form-draft` to `sessionStorage` with expanded PII redaction.
3. **Upload, Crypto & Tenant Isolation Hardening (`CHK-04.09`–`04.12`):** Enforce magic-byte + MIME/extension allowlist & R2 storage on `projects-workspace`, `files`, and `mail` uploads; classify all 22 missing Prisma models in `tenant-models.config.ts`; tighten `validateStartupCryptoConfig({ checkAllServices: true })`; replace direct `bcryptjs` in `sales.routes.ts` with `password-worker-pool`.
4. **Backend Startup, Error & Validation Foundation (`CHK-05.01`, `05.03`, `05.04`, `05.08`):** Create typed Zod `server/src/config/env.ts`; install `express-async-errors`; extend `validate.middleware.ts` (`validateBody`/`validateParams`/`validateQuery`) and apply to critical financial/HR mutations; trigger graceful shutdown on `uncaughtException`; strip stack trace from `server/index.js`.

### Wave 2 — Concurrency Locks, DB Idempotency & 5-Ring External API Resilience
*Closes Sections 6, 7 & 8 (`+20` pts → Projected Total: **~66% 🟠**)*
1. **Eliminate External I/O Inside DB Lock (`CHK-06.09`):** Refactor `booking-conferencing.service.ts` `bookAppointment` so external Zoom/Meet/Teams/Zoho room provisioning & Pusher broadcasts run **after** transaction commit & lock release.
2. **Close All Financial, Leave, Inventory, Asset & Room Races (`CHK-06.01`–`06.08`):**
   - `leave.service.ts`: unconditional `FOR UPDATE` on employee row in `submitApplication` & `decideApplication` (all paid & comp-off leaves).
   - `wave3-talent-ewa-ai.routes.ts`: `$transaction` + employee `FOR UPDATE` on `POST /drawdown` + conditional `updateMany` on `/action`.
   - `assets.routes.ts`, `hr-assets.routes.ts`, `asset.service.ts`: transactional conditional `availableQuantity >= allocQty` update.
   - `payroll-orchestrator.service.ts`, `bank-payout.service.ts`, `schema.prisma`: composite unique constraints on `PayrollRun`/`Payslip` + `FOR UPDATE` on `createPayoutBatch`.
   - `batches.routes.ts` (FEFO), `sales.routes.ts` (gift cards + deterministic `(warehouseId, productId)` cart sorting for deadlock prevention), `products /stock/set`, `transfers /receive-partial`, `hr-meetings.routes.ts` (`roomId` advisory lock).
   - Atomic `tenant_sequences` invoice numbering (`SUB-INV`, `ADDON-INV`, `Sale`) + transactional `/billing/verify` & Razorpay webhook claims.
3. **PostgreSQL Multi-Instance Idempotency (`CHK-07.01`–`07.08`):**
   - Add `IdempotencyKey` model (`@@unique([tenantId, userId, route, key])`, `status`, `payloadHash`, `lockedAt`, `expiresAt`) with atomic `INSERT ... ON CONFLICT DO NOTHING`, `Retry-After` on `409`, stuck-`PROCESSING` (>5m) recovery + 72h TTL purge cron.
   - Wire `enforceIdempotency` onto Payroll, Bank Payouts, Billing/Razorpay, EWA, POS Sales, Expense Payouts, Leave Approval & Bulk Import; add automatic UUID `Idempotency-Key` header in `CMS/src/lib/api.ts` & `mobile-app/services/api.ts`; forward downstream keys to Resend/Stripe/PayPal/RazorpayX.
4. **5-Ring External HTTP Resilience (`CHK-08.01`–`08.06`):**
   - Author `server/src/lib/resilient-http.ts` (`AbortController` timeouts, transient-only retries, Full Jitter exponential backoff, 3-state per-provider `CircuitBreaker`, structured telemetry).
   - Migrate unbounded `fetch()` calls, add `nextRetryAt` + Full Jitter + 4xx-skip to `EmailOutboxService` & `GlobalNotificationQueueService`, route Quick-Hire/Billing/Invoice notifications through durable outbox, and replace silent external catches with structured logging + counters.
5. **Automated Concurrency & Idempotency Harnesses (`CHK-06.10`, `CHK-07.08`):** Add 20-concurrent-POST concurrency test and 10-concurrent-POST idempotency test.

### Wave 3 — DB Pooling, Distributed Safety, Full Observability, CI/CD, Docker & Load/Stress Suites
*Closes Sections 9, 10, 11, 12 & 13 (`+29` pts → Projected Total: **~88% 🟡**)*
1. **DB Pooling, Indexes & Bounded Caches (`CHK-09.01`–`09.08`):** Env-aware `connection_limit` (`isServerless ? 5 : 15`), auto `pgbouncer=true` on `:6543`, unify `TenantConnectionManager` on `rawPrisma`, add missing `@@index([tenantId])` on 26 models, enforce default `take <= 100` on unbounded list routes, fix N+1 loops, replace 10+ unbounded `Map` caches with shared bounded LRU+TTL utility.
2. **Global Rate Limiting, Caching & Multi-Instance Workers (`CHK-10.02`–`10.10`):** Mount global read/write + public/AI/SCIM rate limiters, install `redis` adapter, handle HTTP `429` + `Retry-After` in `CMS/src/lib/api.ts` & React Query, add cache stampede coalescing + `invalidateSubscriptionCache`, acquire `pg_try_advisory_lock` in `ManagedSchedulerService` (18 jobs) & optimistic claim in `WebhookRetryWorker`, add `WebhookRetryWorker.stop()` + Socket.IO close + `TenantConnectionManager.shutdownAll()` + `30s` configurable timeout in `handleGracefulShutdown`, decouple `/health/live` from `isShuttingDown`, tighten `/health/ready` to `1s` tagged `$queryRaw`.
3. **Observability Stack (`CHK-11.01`–`11.09`):** Install `pino` + `pino-http` (`server/src/lib/logger.ts` with PII/secret `redact`), global `X-Request-Id` correlation middleware, `prom-client` RED + USE metrics (including `monitorEventLoopDelay` + DB pool + queue/DLQ depth) on secured `GET /metrics`, opt-in OpenTelemetry `traceparent` + Sentry hooks, and `docs/production-audit-2026-12/RUNBOOK.md`.
4. **CI/CD, Docker & Testing Infrastructure (`CHK-12.04`–`12.08`, `CHK-13.01`–`13.10`):** Author `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, multi-stage `server/Dockerfile` + `.dockerignore`, extract pure `server/src/app.ts` + install `supertest` for real-DB integration tests, add `tests/load/k6-load-test.js` & `k6-stress-test.js` + `EXTERNAL_PROVIDERS_MOCK` non-prod stub, and create `playwright.config.ts` + `tests/e2e/` multi-browser/5-viewport/Slow-3G/offline regression suite.

### Wave 4 — Frontend Primitives, UX Polish, Accessibility (WCAG AA) & SEO
*Closes Sections 1, 2 & 3 (`+22` pts → Projected Total: **≥ 93% 🟢 GREEN**)*
1. **Core Primitives & Hygiene (`CHK-01.01`–`01.13`):** Add `type="button"` default + `loading?: boolean` (`aria-busy`, spinner) to `Button`; add `FormField` / `SelectTrigger` `aria-invalid`; add `AppInput` in `mobile-app/components/ui/`; flatten 7 nested `<Card>` pages; migrate 36 custom `fixed inset-0` modals to Radix `Dialog`; break 13 `server/src/` circular dependency cycles; begin feature-barrel consolidation.
2. **Frontend UX & Performance (`CHK-02.01`–`02.14`):** Mount `<SessionExpiredModal />` & `<OfflineBanner />` in `AppProviders.tsx`; add route `loading.tsx` files + top nav progress bar; replace all 85 native `confirm()`/`prompt()` calls with Radix dialogs; gate Permanent Delete Mail with confirmation + add Undo toast on Mail Archive; create `useDebounce` hook and wire into `useMasterList` + un-debounced tables; add server pagination to Payroll Runs / POS Orders / Attendance Matrix; migrate critical forms to `react-hook-form` + `zodResolver`; enable Next.js image optimization (remove `unoptimized: true`) & fix missing `alt`/`width`/`height`; wrap 19 raw `<table>`s in `overflow-x-auto`; lazy-load static Recharts/rich-text editors.
3. **WCAG 2.1 AA & Technical SEO (`CHK-03.01`–`03.10`):** Fix all 5 failing WCAG contrast tokens in `master-hrms.css`; add global `:focus-visible` rule & fix 225 bare `outline-none` usages; add `<nav>` sidebar landmarks, `aria-label` on icon buttons, `htmlFor` on form labels, and ≥44px touch targets; convert `/careers/[id]` to server `generateMetadata` + `JobPosting` JSON-LD + per-job canonical; remove duplicate `site.webmanifest`; expand `robots.ts` private disallows.

---

> **Governance Reminder:** Zero source files, schemas, `.env` files, or DB rows were modified during Stage 2. Ready to start **Stage 3 — Wave 1** (or your preferred wave order) upon your approval!
