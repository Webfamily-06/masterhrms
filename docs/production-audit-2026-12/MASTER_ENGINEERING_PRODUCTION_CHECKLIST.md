# MasterHRMS — Master Engineering, Architecture & Production Readiness Checklist

**Project:** MasterHRMS Enterprise Multi-Tenant SaaS (`CMS/` Next.js 16 + `server/` Express/Prisma/PostgreSQL + `mobile-app/` Expo React Native)  
**Baseline Commit:** `4dce324e` (`main`)  
**Stage 2 Verified:** 2026-12-22 (Read-Only Codebase Audit + Live `:3000`/`:4000` Runtime Probes)  
**Synthesized From:** All 14 Uploaded Engineering, QA, Architecture, Resilience & Operations Reference Guides  
**Full Forensic Evidence & Stage 3 Roadmap:** [STAGE_2_VERIFICATION_AND_SCORECARD_REPORT.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/production-audit-2026-12/STAGE_2_VERIFICATION_AND_SCORECARD_REPORT.md)

---

## Execution Workflow (3-Stage Governance)

| Stage | Status | Objective | Outcome |
| :--- | :--- | :--- | :--- |
| **Stage 1 — Checklist Definition** | **COMPLETED** | Map all 14 PDF engineering standards onto MasterHRMS files, APIs, DB models, Web CMS & Mobile App. | 127 MasterHRMS-tailored checkpoints authored. |
| **Stage 2 — Deep Verification Audit** | **COMPLETED (2026-12-22)** | Read-only forensic audit of all 127 checkpoints + live `:3000`/`:4000` probes. Zero source edits. | **40.0 / 127 (31.5% 🔴)** — `12 PASS`, `56 PARTIAL`, `59 FAIL`. |
| **Stage 3 — Gap Remediation Execution** | **COMPLETED (2026-12-22)** | Executed all 4 prioritized waves (Security/Auth/XSS → Concurrency/Idempotency/Resilience → DB Pool/Multi-Instance/Observability/CI-CD → Frontend UX/A11y/SEO). | **105.5 / 127 (`83.1% 🟡`, `+51.6%` ▲)** — `89 PASS`, `33 PARTIAL`, `5 FAIL`. See [STAGE_3_COMPLETION_AND_FINAL_SCORECARD_REPORT.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/production-audit-2026-12/STAGE_3_COMPLETION_AND_FINAL_SCORECARD_REPORT.md). |

### Checkbox Status Legend

- `[x]` **PASS** (`1.0 pt`) — Verified implemented & compliant in MasterHRMS
- `[~]` **PARTIAL** (`0.5 pt`) — Implemented partially or only on a subset of routes/modules; needs hardening
- `[!]` **FAIL / MISSING** (`0.0 pt`) — Missing or fails verification; requires Stage 3 remediation

---

## Section 1 — Reusable React/RN UI Primitives & Feature-Based Architecture
*Score: **5.0 / 13 (38.5%)** — `3 PASS`, `4 PARTIAL`, `6 FAIL`*

### 1.1 Centralized Core UI Primitives (`CMS/src/components/ui/` & `mobile-app/components/ui/`)
- [!] **CHK-01.01** `Button` (`CMS/src/components/ui/button.tsx:41-50`) lacks explicit `type="button"` default when `!asChild`.
- [!] **CHK-01.02** `Button` (`CMS/src/components/ui/button.tsx:37-51`) lacks built-in `loading?: boolean` prop (`disabled || loading`, `aria-disabled`, `aria-busy`, spinner).
- [x] **CHK-01.03** `Button` uses strict `cva` TypeScript variants/sizes, `React.forwardRef`, and `...props` pass-through.
- [~] **CHK-01.04** `Input`, `Textarea`, `Select` (`CMS/src/components/ui/`) use `forwardRef` and `16px` mobile text, but lack standardized `label`/`error`/`helperText`/`aria-describedby` wiring; `SelectTrigger` lacks `aria-invalid:` styling.
- [x] **CHK-01.05** `Dialog`, `AlertDialog`, `Sheet`, `ConfirmationDialog` use Radix primitives (focus trap, `Escape`, backdrop, consistent slots, zero API calls).
- [~] **CHK-01.06** `Card` is pure layout, but **7 CMS files** nest `<Card>` inside `<Card>` (`super/settings`, `smart-dashboard/overview-section`, `brands`, `contacts`, `forms`, `units`, `verticals/hospitality`).
- [x] **CHK-01.07** All **48 files** in `CMS/src/components/ui/` contain **0** API/data-fetching calls or tenant business logic.
- [~] **CHK-01.08** `mobile-app/components/ui/` has strong `AppButton`/`AppCard`/`BottomSheetFrame`, but lacks a pure `AppInput` primitive and couples `offline-banner.tsx` / `bottom-sheet-frame.tsx` to Zustand app stores.

### 1.2 Feature-Based Architecture & Module Boundaries (`CMS/src/` & `mobile-app/`)
- [!] **CHK-01.09** `CMS/src/features/` does not exist; modules remain split across horizontal technical folders (`components/`, `hooks/`, `lib/`, `types/`).
- [!] **CHK-01.10** Only 15 barrel `index.ts(x)` files exist; core domains (`hr`, `payroll`, `email`, `calendar`, `pos`, `chat`, `ai`, `meetings`) have `0` barrel boundaries.
- [!] **CHK-01.11** `CMS/src/lib/` (82 files) & `CMS/src/components/shared/` mix domain-agnostic utilities with feature-specific helpers ("Everything in Shared").
- [~] **CHK-01.12** `CMS/src/` has **0** circular dependencies (PASS), but `server/src/` has **13 runtime circular dependency cycles** (incl. `prisma.ts -> prisma-proxy.facade.ts -> tenant-context.ts -> prisma.ts`).
- [!] **CHK-01.13** Competing `CMS/src/components/shared/ui/*` suite imported in **55 files**, plus **36 files** hand-rolling raw `fixed inset-0` overlay modals outside `Dialog`/`AlertDialog`.

---

## Section 2 — Frontend Production Polish & User Experience
*Score: **6.5 / 15 (43.3%)** — `2 PASS`, `9 PARTIAL`, `4 FAIL`*

### 2.1 Loading, Error & Empty States
- [~] **CHK-02.01** Structured skeletons used in 70 files, but **10 files** still render raw `"Loading..."` and `(workspace)/layout.tsx` & `super/layout.tsx` use blank `<Suspense>` fallbacks.
- [!] **CHK-02.02** **`0` `loading.tsx` files** exist across `CMS/src/app/`, and **no** top navigation progress bar (`nextjs-toploader`/`bprogress`) is mounted.
- [~] **CHK-02.03** Primary critical forms disable submit buttons via ad-hoc `isPending`, but missing `Button` `loading` prop leaves secondary actions inconsistent.
- [~] **CHK-02.04** Compass Otter `404`/`500` & `ErrorState` work, **but `<SessionExpiredModal />` and `<OfflineBanner />` are NOT mounted anywhere in the app tree**, so `401` `auth:session-expired` & `network:offline` events fire into the void!
- [x] **CHK-02.05** `EmptyState` (illustration + title + description + primary CTA) adopted in **233 CMS files** and **90 mobile-app files**.

### 2.2 Forms, Search, Pagination & Media
- [!] **CHK-02.06** `react-hook-form` is installed in `CMS/package.json` yet imported in **`0` files** (`zod` in only `4` files); critical forms rely on imperative `toast.error()` without field-level schema errors.
- [~] **CHK-02.07** Mail Search (350ms) and Command Palette (220ms) debounce, but **no shared `useDebounce` hook exists**; `useMasterList` (Employee Directory), Payroll Runs, Attendance Matrix, POS Orders, and Notifications fire API calls per keystroke.
- [~] **CHK-02.08** Employees, Mail, Audit Logs, and Notifications paginate server-side; **Payroll Runs, POS Orders, POS Products, and Attendance Matrix** fetch unbounded lists client-side.
- [~] **CHK-02.09** 92 files use `next/dynamic` (Three.js, PDF/Excel, SCORM, most ApexCharts), but `recharts` widgets, 2 project ApexCharts dashboards, and rich text editors are statically imported (`leaflet` unused in `package.json`).
- [!] **CHK-02.10** `CMS/next.config.ts:8` sets **`images: { unoptimized: true }`** disabling WebP/AVIF transcoding; 344 raw `<img>` tags exist (336 missing `width`/`height`, 9 missing `alt`).

### 2.3 Responsiveness, Interactions & Feedback
- [~] **CHK-02.11** Global `overflow-x: clip` & `<Table>` wrappers exist, but **19 raw `<table>` elements** lack `overflow-x-auto` and no automated 5-viewport overflow test runs.
- [!] **CHK-02.12** **85 native browser dialog calls across 57 files** remain live (`15` `window.confirm`, `68` `confirm`, `2` `window.prompt`).
- [~] **CHK-02.13** `ConfirmationDialog`/`AlertDialog` protect Employee/Tenant delete & Copilot has 7-day Undo, but **Permanent Delete Mail fires with zero confirmation**, Void Invoice uses native `confirm()`, and Mail Archive has no Undo toast.
- [~] **CHK-02.14** Anti-FOUC theme script & View Transitions work, but `CMS/src/lib/theme.ts` ignores `color-scheme` key (diverges from `layout.tsx`), leaks a `storage` listener, and 5 contrast pairs fail WCAG AA.
- [x] **CHK-02.15** **58 / 58 (100%)** `navigator.clipboard.writeText()` usages give immediate toast/checkmark confirmation.

---

## Section 3 — Accessibility (WCAG 2.1 AA) & Technical SEO
*Score: **4.5 / 10 (45.0%)** — `1 PASS`, `7 PARTIAL`, `2 FAIL`*

### 3.1 Accessibility (`CMS/` & `mobile-app/`)
- [~] **CHK-03.01** Public shell has full landmarks & single `<h1>`, but authenticated sidebars (`dreams-sidebar.tsx`, `SuperShell.tsx`) have **`0` `<nav>` landmarks**.
- [~] **CHK-03.02** Radix primitives & `Ctrl+K`/`Ctrl+J` work cleanly, but **36 raw `fixed inset-0` custom modals** lack focus trap, `role="dialog"`, and `Escape` close.
- [!] **CHK-03.03** **225 `outline-none` occurrences** strip focus outlines without `focus-visible:ring` replacement, and **0** global `:focus-visible` CSS rules exist.
- [!] **CHK-03.04** Only **28.2%** of `<Label>`s set `htmlFor`, **488 / 528 (92.4%)** icon-only buttons lack `aria-label`, and only **35.2%** of mobile `Pressable` controls set `accessibilityLabel`.
- [~] **CHK-03.05** Core foreground/background pairs pass, but **5 theme token pairs fail WCAG AA 4.5:1**: Light `--sidebar-menu-title` (`2.60:1`), Light `--success` (`3.11:1`), Dark `--destructive` (`3.47:1`), Dark `--sidebar-menu-title` (`3.72:1`), Light `--destructive` (`3.94:1`).
- [~] **CHK-03.06** Core web & mobile primitives meet 44px/44pt, but **61 raw `<button>` elements** hardcode `< 44px` sizes, `ConfirmationDialog` uses `34px`, and `mobile-app/` has 144 compact style rules (`20–43pt`) needing interactive audit.

### 3.2 Technical SEO (Public Routes)
- [~] **CHK-03.07** `/`, `/pricing`, `/book-demo`, `/careers` have OG/Twitter metadata, but **`/careers/[id]/page.tsx`** is client-only with no server `generateMetadata`, and `/book/*` & `/login` inherit generic root OG tags.
- [~] **CHK-03.08** `CMS/src/app/robots.ts` serves `200 OK` (`1,324` bytes) cleanly, but omits top-level private routes (`/pos`, `/email`, `/calendar`, `/invoices`, `/crm`, `/projects`, `/chat`, `/settings`, `/admin`) from `disallow`.
- [x] **CHK-03.09** `CMS/src/app/sitemap.ts` serves valid `200 OK` XML (`14,017` bytes) covering 32 static public routes + 7 dynamic public slug families while excluding private routes.
- [~] **CHK-03.10** Canonical URLs, favicons, `Organization`/`SoftwareApplication` JSON-LD exist, **but**: `0` `JobPosting` JSON-LD on `/careers/[id]`, duplicate manifests (`public/manifest.webmanifest` + `src/app/site.webmanifest` — live `/site.webmanifest` returns `404` & `/manifest.webmanifest` failed probe), and `/careers/[id]` lacks per-job canonical.

---

## Section 4 — Cookies vs Browser Storage & Auth/App Security
*Score: **5.0 / 12 (41.7%)** — `2 PASS`, `6 PARTIAL`, `4 FAIL`*

### 4.1 Token & Browser Storage Discipline
- [!] **CHK-04.01** `CMS/src/lib/api.ts:97-116` stores access JWT in JS-readable `localStorage` & `document.cookie` and omits `credentials: "include"`; **`cookie-parser` is NOT installed/mounted** in `server/src/index.ts`, so `req.cookies` is always `undefined`; `hrms_refresh_token` uses `path: "/api/auth"` (breaking `/api/v1/auth/*`).
- [~] **CHK-04.02** `DeviceSessionService` implements SHA-256 hashed refresh rotation + reuse detection + `/logout`, **but** default `JWT_EXPIRES_IN` is `"7d"` (not `15m–1h`), CMS has `0` calls to `/auth/refresh`, and cookie-only refresh fails (`cookie-parser` missing + requires `req.body.sessionId`).
- [!] **CHK-04.03** Active JWTs, privileged backup JWTs (`hrms_super_admin_backup_token`, `hrms_tenant_admin_backup_token`), `hrms_pqc_proof`, `mfa_dev_otp`, and unredacted PII form drafts (PAN/Aadhaar/bank/salary in `FormDraftAutosaveProvider.tsx`) are written to `localStorage`/`sessionStorage`.
- [!] **CHK-04.04** `FormDraftAutosaveProvider.tsx` & `use-form-draft.ts` write temporary multi-step drafts into `localStorage` instead of `sessionStorage` (`297` `localStorage` vs `33` `sessionStorage` calls).
- [x] **CHK-04.05** `mobile-app/services/storage.ts` stores all auth/refresh/biometric secrets strictly in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), fails closed, and purges legacy `AsyncStorage`.

### 4.2 Web & API Security Defenses (OWASP Top 10)
- [x] **CHK-04.06** Verified live on `:4000` & `:3000`: HSTS, CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Permissions-Policy` are enforced on both Express and Next.js.
- [~] **CHK-04.07** Disallowed `Origin` returns `403 CORS_DISALLOWED` and OAuth uses signed `state`, but **no CSRF middleware** protects cookie-authenticated mutations when `Origin` is omitted (no `Referer`/double-submit check).
- [!] **CHK-04.08** **Confirmed unsanitized XSS sinks:** `me/alumni/page.tsx:734` (`previewLetter.contentHtml` without `sanitizeHtml`), `CMS/src/lib/barcode.ts:74` (unescaped `${text}` SVG injected in 4 pages), and **2 unsandboxed `<iframe srcDoc>` email previews** (`super/email-templates/page.tsx:1558`, `universal-email-preview-suite.tsx:468`).
- [~] **CHK-04.09** 25 tagged `$queryRaw`/`$executeRaw` calls exist, **but 56 non-test `$queryRawUnsafe`/`$executeRawUnsafe` calls** remain across 16 files (47 parameterized positional `$1..$N`, 9 template-interpolated regex-guarded identifiers in `backup.service.ts` / `storage-reconciliation.service.ts`).
- [~] **CHK-04.10** `uploads-security.middleware.ts` & `file-validator.ts` are strong, **but `projects-workspace.routes.ts:2012-2040` writes raw uploads straight to local disk with ZERO MIME/extension/magic-byte validation**, and `files.routes.ts:403-432` + `mail.routes.ts:72-86` lack magic-byte/MIME allowlist checks.
- [~] **CHK-04.11** Zero `.env` secrets in Git and `JWT_SECRET` fails closed, **but** `validateStartupCryptoConfig()` runs without `{ checkAllServices: true }`, legacy hardcoded fallback phrases remain in `crypto-config.ts`, `DEFAULT_R2_CONFIG` hardcodes a prod R2 account ID, and `server/dist/` is tracked in Git.
- [~] **CHK-04.12** `prismaProxy` & RBAC explicit `DENY` overrides work well, **but 22 of 446 Prisma models are UNCLASSIFIED** in `tenant-models.config.ts`, **69 / 183 routes import `rawPrisma` directly**, and only **20 / 183 routes** call `requirePermission()`.

---

## Section 5 — Production Backend Architecture, API Standards & Config Validation
*Score: **2.0 / 8 (25.0%)** — `1 PASS`, `2 PARTIAL`, `5 FAIL`*

- [!] **CHK-05.01** No `server/src/config/env.ts` Zod startup validator; `server/src/index.ts:44-50` checks only 2 strings (`DATABASE_URL`, `JWT_SECRET`) and logs instead of failing fast.
- [!] **CHK-05.02** Core route files remain monolithic controllers with heavy inline Prisma queries (`auth.routes.ts` 4,344L, `crm.routes.ts` 3,215L/80 DB calls, `payroll.routes.ts` 2,970L/76 DB calls, `sales.routes.ts` 2,234L/53 DB calls, `billing.routes.ts` 1,891L/54 DB calls).
- [!] **CHK-05.03** Only **13 / 191 route files (6.8%)** use Zod validation; ~173 mutating route files have **zero** Zod schemas; `validate.middleware.ts` lacks `validateParams` & `validateQuery`.
- [!] **CHK-05.04** Inconsistent JSON envelopes across routes (`CMS/src/lib/api.ts` needs `unwrapData`/`unwrapArray` hacks), `0` `requestId` on route errors, and core routers (`attendance`, `leave`, `payroll`, `sales`, `billing`, `calendar`, `chat`) lack `/api/v1/*` mount parity.
- [!] **CHK-05.05** 16+ files perform local-disk `fs.writeFileSync` (uploads, payouts, statutory exports, backups, runtime `.env` edits in `env-sync.service.ts:99`), and critical state (`IdempotencyService`, `handoffCodeStore`, `login-protection`, `Socket.IO` presence/calls) lives in single-node in-memory `Map`s.
- [x] **CHK-05.06** Verified live & in code (`server/src/lib/cors-origin.ts` + `index.ts:365-388`): strict origin allowlist returning `403 CORS_DISALLOWED` for unknown origins.
- [~] **CHK-05.07** `password-worker-pool.ts` offloads Argon2id/bcrypt cleanly (`0` `*Sync` bcrypt calls), **but `sales.routes.ts:1388-1457` calls `bcryptjs` on the main event loop** (and breaks Argon2id manager passwords), and bulk `pdfkit`/`exceljs` exports run inline on the main loop.
- [~] **CHK-05.08** `apiErrorSanitizerMiddleware` scrubs Prisma/path leaks, **but Express `4.19.2` lacks `express-async-errors`** (unhandled async rejections hang requests), nested `details` objects aren't scrubbed, and `uncaughtException` does not initiate graceful shutdown.

---

## Section 6 — Concurrency Control & Race-Condition Safety
*Score: **2.0 / 10 (20.0%)** — `0 PASS`, `4 PARTIAL`, `6 FAIL`*

- [~] **CHK-06.01** `leave.service.ts:2390` runs `FOR UPDATE` **only when `isCompOff === true`**; regular paid leave approvals across 2 distinct pending requests and `submitApplication` dry-run checks can race & overdraw balance.
- [~] **CHK-06.02** `finalizePayroll` uses atomic `FINALIZING` state claim + loan advisory locks, **but `PayrollRun` has no DB unique constraint** (`createPeriod`/`/generate`/`/runs` race), and `createPayoutBatch`/`approveBatch`/`disburseBatch`/`disburse-bank` lack row locks & unique employee-per-run constraints.
- [!] **CHK-06.03** `wave3-talent-ewa-ai.routes.ts:536-604` (`POST /drawdown`) has **NO `$transaction` and NO `FOR UPDATE` lock** — concurrent requests double-disburse past accrued EWA salary cap.
- [~] **CHK-06.04** `inventory-movement.service.ts:218` uses atomic conditional `updateMany` on warehouse stock, **but FEFO batch deduction (`batches.routes.ts:29-67`), gift-card redemption (`sales.routes.ts:403-427`), `products /stock/set`, and `transfers /receive-partial` have unlocked check-then-act races**.
- [!] **CHK-06.05** All **3** asset assignment paths (`assets.routes.ts:537`, `hr-assets.routes.ts:1249`, `asset.service.ts:183`) check availability outside a row lock → concurrent double-assignment race.
- [~] **CHK-06.06** Public bookings & `calendar.routes.ts` rooms use `pg_advisory_xact_lock` + unique slot index, **but `hr-meetings.routes.ts:902-1105` inserts/updates `roomId` with ZERO lock and ZERO room-conflict check**.
- [!] **CHK-06.07** All invoice generators (`billing.routes.ts`, `addons.routes.ts`, `invoices.routes.ts`, `sales.routes.ts`) use non-atomic `count + 1` (no `BillingInvoice` unique index → silent duplicate invoice numbers), and `/billing/verify` & `handleRazorpayWebhook` lack transactional `status: "open"` claims.
- [!] **CHK-06.08** **`0` occurrences** of deterministic ascending lock ordering (`ORDER BY id ASC` / sorted `(warehouseId, productId)`) across multi-item POS carts (`sales.routes.ts:336`), transfers, and adjustments → deadlock hazard (`40P01`).
- [!] **CHK-06.09** **CRITICAL P0:** `booking-conferencing.service.ts:3262-3456` executes unbounded external OAuth + Zoom/Meet/Teams/Zoho `fetch()` (`L3387`) and Pusher HTTP broadcasts (`L3448`) **INSIDE an open `$transaction` holding a tenant-wide `pg_advisory_xact_lock`**!
- [!] **CHK-06.10** **`0`** 20-concurrent-POST PostgreSQL concurrency test harnesses exist in the repo.

---

## Section 7 — Idempotency & Duplicate-Action Prevention
*Score: **2.0 / 8 (25.0%)** — `1 PASS`, `2 PARTIAL`, `5 FAIL`*

- [!] **CHK-07.01** `IdempotencyService` (`idempotency.service.ts:24-140`) uses an in-memory `Map` lock (`inProgressLocks`) + non-atomic `db.setting.findFirst` + `Setting` table; **0 `IdempotencyKey` models exist in `schema.prisma`**; key omits `userId` & `route`.
- [~] **CHK-07.02** Replay returns `X-Idempotent-Replay: true` & checks payload hash, **but** misses `Retry-After` on `409`, uses top-level-only key sorting for SHA-256, has no DB `PROCESSING`/`COMPLETED`/`FAILED` column, and commits asynchronously (un-awaited) inside `res.json`/`res.send`.
- [x] **CHK-07.03** `idempotency.middleware.ts:63-89` strictly commits `2xx` responses only and unlocks on `400`/`4xx`/`5xx` (never poisons keys with validation errors).
- [!] **CHK-07.04** **0** DB stuck-`PROCESSING` (>5m) crash recovery and **0** TTL expiry checks or purge cron for `idemp:*` rows in `settings` table (unbounded growth).
- [!] **CHK-07.05** Only **3 non-financial route files** (`me-attendance`, `notes`, `projects`) wire `enforceIdempotency`; **MISSING on ALL financial/critical routes** (Payroll, Bank Payouts, Billing/Razorpay, EWA, POS Sales, Expense Payouts, Leave Approval, Bulk Import).
- [!] **CHK-07.06** **`0`** automatic `Idempotency-Key` header generation in `CMS/src/lib/api.ts` and `mobile-app/services/api.ts`.
- [~] **CHK-07.07** Outbound webhooks send `X-Webhook-Delivery-Id` & EmailOutbox dedupes `eventId`, **but** Resend (`mailer.factory.ts:351`), Stripe, PayPal, RazorpayX, and SCIM forward **0** downstream idempotency headers.
- [!] **CHK-07.08** **`0`** tests execute `IdempotencyService`/`enforceIdempotency` (2 tests mock it as a no-op); no 10-concurrent-POST verification test exists.

---

## Section 8 — Third-Party API Resilience & Failure Isolation
*Score: **1.0 / 6 (16.7%)** — `0 PASS`, `2 PARTIAL`, `4 FAIL`*

- [!] **CHK-08.01** No shared `resilient-http.ts`; **123 / 164 (75%)** external `fetch()` calls across 36 server files have **NO `AbortController` / timeout** (incl. `external-gateways` 27/27, `mail-oauth` 25/27, `tenant-productivity-oauth` 21/21, `auth.routes` 14/14, `gateway-verification` 6/6, `microsoft-graph-mail` 3/3, `ai-gateway` 2/2, `mailer.factory` Resend 1/1, `meeting-oauth-bridge` 1/1).
- [~] **CHK-08.02** `WebhookRetryWorker`, `MicrosoftGraphMailAdapter`, and `adapter-utils` retry transient errors selectively, **but `EmailOutboxService` & `GlobalNotificationQueueService` indiscriminately retry permanent `4xx` errors**, and Payment/WhatsApp/AI/Meeting clients have `0` retries.
- [!] **CHK-08.03** **`0`** retry loops use **Full Jitter** (`random(0, min(maxDelay, base * 2^attempt))`); `EmailOutboxService` has **no backoff/no `nextRetryAt`** (hammers every 5s); `MailBackgroundWorker` has `0` retries; other schedulers use deterministic backoff without jitter.
- [!] **CHK-08.04** **`0` Circuit Breakers** (`CLOSED`/`OPEN`/`HALF_OPEN`) exist anywhere in `server/src/`.
- [~] **CHK-08.05** Leave, Helpdesk, Assets, Products, and Commerce decouple via Outbox, **but** Quick-Hire (`employees.routes.ts:410-457`) uses non-durable fire-and-forget async IIFEs, and Billing/SuperAdmin/Booking/Invoices/Calendar `await` external email/WhatsApp/Video/Pusher inline on HTTP writes.
- [!] **CHK-08.06** **158 inline empty `catch {}`** + **644 `.catch(() => {})`** handlers in `server/src/`, including **256 silent catches directly on external provider calls**, and **0** provider failure metric counters.

---

## Section 9 — Database Connection Pooling, Indexing & Scaling Limits
*Score: **2.5 / 8 (31.3%)** — `0 PASS`, `5 PARTIAL`, `3 FAIL`*

- [~] **CHK-09.01** `server/src/prisma.ts` defines a global singleton, but **`8` `new PrismaClient()` calls** exist in `server/src/` (including duplicate fallback singleton in `tenant-connection-manager.service.ts:46` with conflicting `connectionLimit: "20"`).
- [!] **CHK-09.02** `server/src/prisma.ts:9-13` & `db-url.ts:99-112` hardcode `connectionLimit: "35"`, `poolTimeout: "45"`, `connectTimeout: "15"` ignoring `isServerless` — risks immediate pool exhaustion on Vercel/horizontal scale.
- [~] **CHK-09.03** `schema.prisma` declares `url` + `directUrl`, but `db-url.ts` never auto-enforces `pgbouncer=true` on port `6543` or warns when serverless prod connects directly to `:5432`.
- [~] **CHK-09.04** 682 `@@index` & 150 `@@unique` cover primary hot tables, **but `26 / 381` tenant-scoped models have `0` indexes containing `tenantId`** (`Department`, `AssetActivityLog`, `JobCandidateInterview`, `ProductCategory`, `Brand`, `Warehouse`, `StockAdjustment`, `CashRegister`, `RegisterShift`, `ChatMediaBlob`, etc.).
- [~] **CHK-09.05** `parsePagination` caps at 100, **but `parsePaginationParams` (`pagination.ts:24-31`) returns unbounded full-table queries when `?page`/`?limit` are omitted** (affecting `employees`, `attendance`, `leave`, `products`), `hr-payroll.routes.ts` has 44 unbounded `findMany`s, and N+1 `for`-loop DB calls exist in `call`, `sales`, `products`, `accounting`, `invoices`.
- [~] **CHK-09.06** Strong FK/enum/unique usage overall, **but `PayrollRun` & `Payslip` lack composite `@@unique` constraints**, and `deletedAt` soft-delete exists on only `2 / 446` models.
- [!] **CHK-09.07** **10+ long-lived module-level `new Map()` caches lack max-entry caps & periodic sweep** (`workspace-host.ts`, `auth.ts`, `subscription.ts`, `tenant-context.middleware.ts`, `workspace-policy.service.ts`, `settings.service.ts`, `socket.ts` [6 Maps], `db-url.ts`).
- [!] **CHK-09.08** Zero health endpoints expose DB pool telemetry, memory RSS/heap, or event-loop lag (`monitorEventLoopDelay` = `0` matches).

---

## Section 10 — Rate Limiting, Caching & Background Job Queues
*Score: **4.5 / 10 (45.0%)** — `2 PASS`, `5 PARTIAL`, `3 FAIL`*

- [x] **CHK-10.01** Strict 2-tier `authCredentialRateLimiter` + progressive 5-failure lockout (`423`) mounted on all credential/OTP/2FA endpoints (`/register` hard-disabled `403`).
- [!] **CHK-10.02** **No global API rate limiter** in `server/src/index.ts`; **0** rate limiting on `publicJobsRouter`, `publicPreboardingRouter`, `commonFlowsPublicRouter`, AI Copilot, or SCIM 2.0.
- [~] **CHK-10.03** Backend emits `RateLimit-*` + `Retry-After` on `429`, **but `CMS/src/lib/api.ts` has `0` handling for HTTP `429`** and React Query blindly retries `429`.
- [~] **CHK-10.04** `security-hardening.middleware.ts` has Redis sliding-window code, **but `redis` package is NOT installed** in `server/package.json` (always falls back to memory) and `login-protection.ts` is memory-only.
- [x] **CHK-10.05** Express `compression()`, Next.js `compress: true`, immutable `1y` static headers, and `ETag` static asset serving verified active.
- [~] **CHK-10.06** Tenant caches + write invalidation exist on bootstrap/auth/settings/policy, **but `0` stampede protection** (no in-flight coalescing / TTL jitter) and `subscriptionCache` (`middleware/subscription.ts`) has **no invalidation hook**.
- [~] **CHK-10.07** `AppProviders.tsx` sets `staleTime: 60s` & `refetchOnWindowFocus: false`, **but omits `gcTime` and retries `4xx`/`429` errors**.
- [~] **CHK-10.08** `ManagedScheduler` (18 jobs), `GlobalNotificationQueue`, and `WebhookRetryWorker` have backoff + DLQ admin views, **but `OutboxService`, `EmailOutboxService`, and `MailBackgroundWorker` lack `nextRetryAt` backoff and admin DLQ replay endpoints**.
- [!] **CHK-10.09** **`ManagedSchedulerService` (all 18 cron jobs) uses ONLY an in-memory `Map` lock** (zero `pg_try_advisory_lock`/DB lease); `WebhookRetryWorker` claim update doesn't verify `version`/`claimedAt`; mailbox & notification fanout use in-memory `Set`s.
- [!] **CHK-10.10** `handleGracefulShutdown` (`server/src/index.ts:1379-1391`) is **missing `WebhookRetryWorker.stop()`, Socket.IO `io.close()`, and `TenantConnectionManager.shutdownAll()`**.

---

## Section 11 — Observability: Structured Logging, Metrics, Tracing & Alerts
*Score: **0.0 / 9 (0.0%)** — `0 PASS`, `0 PARTIAL`, `9 FAIL`*

- [!] **CHK-11.01** No `pino`/`pino-http` (`server/src/lib/logger.ts` missing); **`1,462` raw `console.*` calls** in `server/src/`.
- [!] **CHK-11.02** No `X-Request-Id` correlation middleware (verified live: `X-Request-Id` response header is empty on `/api/health`).
- [!] **CHK-11.03** No structured logger with PII/secret `redact` paths (`authorization`, `cookie`, `password`, `token`, `pan`, `aadhaar`, `bankAccountNumber`).
- [!] **CHK-11.04** `prom-client` not installed; **0** RED metrics (`http_requests_total`, `http_request_duration_seconds`, `http_requests_in_flight`).
- [!] **CHK-11.05** **0** USE metrics (`nodejs_eventloop_lag_seconds`, V8 heap/RSS gauges, DB pool/query histograms, queue/DLQ gauges).
- [!] **CHK-11.06** No secured `/metrics` endpoint (verified live: `GET /metrics` → `HTTP 404`).
- [!] **CHK-11.07** **0** `@opentelemetry/*` packages or W3C `traceparent` propagation.
- [!] **CHK-11.08** **0** `@sentry/node` / `@sentry/nextjs` packages or `SENTRY_DSN` wiring.
- [!] **CHK-11.09** `docs/production-audit-2026-12/RUNBOOK.md` does not exist (`0` incident/alerting runbooks in `docs/`).

---

## Section 12 — CI/CD Pipelines, Containerization & Zero-Downtime Deployment
*Score: **2.5 / 8 (31.3%)** — `0 PASS`, `5 PARTIAL`, `3 FAIL`*

- [~] **CHK-12.01** `GET /health/live` returns live `200 OK` without touching DB, **but returns `503` on `isShuttingDown`** (conflating liveness with readiness) and reads `isShuttingDown` before its `let` declaration at L795.
- [~] **CHK-12.02** `GET /health/ready` returns live `200 OK` (`SELECT 1`, `latencyMs: 100`) and `503` on shutdown, **but** timeout is `3000ms` (vs `1000ms`) and uses `$queryRawUnsafe("SELECT 1")`.
- [~] **CHK-12.03** `SIGTERM`/`SIGINT` drains HTTP & stops 6 workers, **but misses `WebhookRetryWorker.stop()`, Socket.IO `io.close()`, `TenantConnectionManager.shutdownAll()`**, and hardcodes `10s` instead of configurable `30s`.
- [!] **CHK-12.04** No `.github/workflows/ci.yml` covering `server/`, `CMS/`, `mobile-app/`, or secret/dependency audits (only 2 legacy archiver workflows exist).
- [!] **CHK-12.05** No `.github/workflows/deploy.yml` post-deploy smoke gate; `server/index.js:24-52` leaks raw `err.stack` in production 500 JSON responses.
- [!] **CHK-12.06** **`0` Docker files** (`server/Dockerfile`, `.dockerignore`) exist anywhere in the repository.
- [~] **CHK-12.07** 27 migrations contain `0` destructive `DROP TABLE`/`DROP COLUMN`/`RENAME`, **but** no Expand-and-Contract policy doc, no `"prisma:migrate:deploy"` npm script, and destructive rollback scripts sit in `server/scripts/`.
- [~] **CHK-12.08** Local builds & 11-route smoke verified clean, **but** no automated live HTTPS staging/prod custom-domain smoke CLI exists and `server/index.js` leaks boot stacks.

---

## Section 13 — Complete 12-Step Testing Workflow, Integration, Load & Stress Testing
*Score: **2.5 / 10 (25.0%)** — `0 PASS`, `5 PARTIAL`, `5 FAIL`*

- [~] **CHK-13.01** 67 server Vitest + 10 CMS Vitest + 15 mobile tests exist, **but browser Playwright scripts mock all APIs via `page.route()`** and omit full-stack E2E for SuperAdmin, 2FA, POS, Video Meetings, Alumni, and Copilot.
- [~] **CHK-13.02** Selected unit tests cover XSS/CSV injection, **but no chaotic-user suite** tests 10k strings, Tamil/Unicode/RTL forms, 10× rapid double-clicks, mid-wizard refresh, or mid-form JWT expiry.
- [!] **CHK-13.03** **`0` Slow 3G throttling tests**, **`0` offline+recovery tests**, and missing `375px` & `1280px` Playwright viewport checks.
- [~] **CHK-13.04** Strong mocked RBAC/IDOR/Alumni tests exist, **but run on mocked Prisma mini-apps** with no full-stack `{ role: "SUPER_ADMIN" }` mass-assignment test against the mounted app.
- [~] **CHK-13.05** Playwright runs **Chromium only** (no `playwright.config.ts` Firefox/WebKit matrix); mobile tests are Node unit/guard scripts rather than device E2E.
- [!] **CHK-13.06** **`supertest` not installed**, `server/src/index.ts` (1,415L) not decoupled into pure `app.ts`, and **`0 / 67` tests import the real Express app** against an isolated PostgreSQL test DB.
- [!] **CHK-13.07** No `tests/load/k6-load-test.js` (`0` k6 scripts; `k6` CLI not installed locally — Docker `grafana/k6` available).
- [!] **CHK-13.08** No `tests/load/k6-stress-test.js` (`50 → 150 → 300 → 500 → 20 VUs` recovery test).
- [!] **CHK-13.09** No non-production `EXTERNAL_PROVIDERS_MOCK=true` stub mode for SMTP/WhatsApp/Razorpay/AI during load tests.
- [~] **CHK-13.10** 2 standalone Playwright scripts exist, **but no `playwright.config.ts`**, no `tests/e2e/` real-stack smoke suite, no `test:e2e` npm script, and no `0 console.error` CI gate.

---

## Section 14 — Official Stage 2 Production Readiness Scorecard

*Formula: `PASS [x] = 1.0 pt`, `PARTIAL [~] = 0.5 pt`, `FAIL [!] = 0.0 pt` (Verified 2026-12-22)*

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
| | **TOTAL** | **127** | **12** | **56** | **59** | **40.0 / 127** | **31.5% 🔴** | **≥ 90% 🟢** |

### Certification Status: 🔴 **31.5% (RED — Enterprise Hardening Required Before Scale)**
- 🟢 `90% – 100%` (GREEN): Enterprise production-ready
- 🟡 `75% – 89%` (YELLOW): Functional; high-impact resilience/security gaps remain
- 🟠 `50% – 74%` (ORANGE): Significant scaling/reliability risks
- 🔴 **`< 50%` (RED — Current: `31.5%`):** Functional HRMS features work locally (`56` PARTIAL), but enterprise security, concurrency locks, multi-instance safety, idempotency, external API resilience, observability, CI/CD, and UX/A11y polish must be remediated in Stage 3.
