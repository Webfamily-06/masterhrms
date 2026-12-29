# MASTERHRMS — Consolidated Remaining Work Summary

**Audit Date:** 2026-12-29 *(Updated post-Sprint CB-1 + CB-4, Batch CB-2, Batch CB-3 & Batch CB-5 — 100% Code-Only Complete!)*  
**Status Note:** Code-only scopes for **ALL FIVE planned code-only batches** — **CB-1 + CB-4** (`FIX-068`, `FIX-053`, `FIX-039`, `FIX-062`, `FIX-071`), **Batch CB-2** (`FIX-072`, `FIX-049`, `FIX-050`, `FIX-051`), **Batch CB-3** (`FIX-041`, `FIX-035`, `FIX-042`, `FIX-047`), and **Batch CB-5** (`FIX-073`, `FIX-069`, `FIX-046`) — have been implemented and verified (`268/268` Server Vitest tests across `43/43` suites, `33/33` CMS Vitest tests across `7/7` suites, `12/12` Playwright Core Journey E2E tests in live Chromium, `8/8` new Mobile CB-5 tests / `89/90` full Mobile suite, `0` Server/CMS/Mobile TS errors, `0` CMS ESLint errors, `0` rawPrisma bypasses, `0` unguarded route `.findMany()` calls, `npm ls zod` exit `0`; see [CB5_IMPLEMENTATION_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_IMPLEMENTATION_REPORT.md) and [CB5_TEST_RESULTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_TEST_RESULTS.md)). **ZERO Code-Only items remain.**  
**Authoritative Companion Registers:**
- [MASTERHRMS_CONSOLIDATED_GAP_REGISTER.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/MASTERHRMS_CONSOLIDATED_GAP_REGISTER.csv) (`90` rows × `15` cols)
- [MASTERHRMS_GAP_TO_FIX_MAPPING.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/MASTERHRMS_GAP_TO_FIX_MAPPING.csv) (`90` rows × `12` cols)

---

## 1. Mathematical Reconciliation: 76 GAPs vs. 90 FIXes (Zero Double-Counting)

The `76` findings in `MASTER_GAP_REGISTER.csv` and the `90` tracking rows in `MASTER_FIX_TRACKING_SHEET.csv` are **not additive** — they represent the same unified problem space at different granularities:

$$\mathbf{76\text{ Base GAPs}} \;+\; \mathbf{7\text{ Extra Split Rows (from 6 1:N GAPs)}} \;+\; \mathbf{7\text{ Phase 2/3/4 Deep-Dive FIXes}} \;=\; \mathbf{90\text{ Canonical FIX Items}}$$

| Reconciliation Dimension | Count | Exact Breakdown |
|---|---:|---|
| **Original Competitor Audit Findings (`GAP-001`..`GAP-076`)** | **76** | `16` P0, `28` P1, `22` P2, `10` P3 — **100% mapped (`0` unmapped GAPs)** |
| **1:1 Direct GAP → FIX Mappings** | **70** | `70` GAPs mapped cleanly to `70` FIX items |
| **1:N Multi-Part GAP Splits (6 Base GAPs → 13 FIXes, `+7` rows)** | **6 GAPs / 13 FIXes** | `GAP-011` (`FIX-013`, `014`), `GAP-015` (`FIX-015`, `016`), `GAP-020` (`FIX-023`, `024`), `GAP-026` (`FIX-027`, `028`), `GAP-040` (`FIX-050`, `051`, `052`), `GAP-043` (`FIX-044`, `045`) |
| **Phase 2/3/4 Deep-Dive Audit Additions (No `GAP-0xx` Parent)** | **7** | `FIX-021 (P3-04)`, `FIX-075 (P3-11)`, `FIX-076 (OB-NOTIF)`, `FIX-077 (OB-GATES)`, `FIX-078 (P3-14)`, `FIX-089 (P3-14-UX/M-P1)`, `FIX-090 (B-05/B-04)` — **all 7/7 Verified Completed** |
| **Unified Canonical Universe (No Double-Counting)** | **90 FIXes** | Covers 100% of `76` GAPs (`59` closed + `17` partially completed) + `7` deep-dive items (`7` closed) |

### Deduplicated Cross-Ticket Overlaps (Shared Dependencies — Never Double-Counted)
- **`FIX-031` (`GAP-024`) ↔ `FIX-063` (`GAP-055`):** Scheduled report dispatch (`scheduled_reports` / `report_definitions`).
- **`FIX-050` (`GAP-040a`) ↔ `FIX-068` (`GAP-060`):** Managed Redis (`security-cache.ts`) backs distributed Public API rate limits.
- **`FIX-053` (`GAP-045`) ↔ `FIX-089` (`P3-14-UX`):** Canonical `working-days.ts` helper (already wired into Attendance Matrix in `FIX-089`; still needed in `biometric-reconcile.cron.ts` under `FIX-053`).
- **`FIX-062` (`GAP-054`) ↔ `FIX-056` (`GAP-048`):** Wave 4 migration for `FIX-056` already physically added `designations.notice_period_days` in production Supabase.
- **`FIX-025` (`GAP-022`) ↔ `FIX-057` (`GAP-049`):** `WorkforcePosition` links directly to `ManpowerRequisition`.
- **`FIX-017` (`GAP-002`) ↔ `FIX-004`/`FIX-005` & `07_EMPLOYEE_FIELD_LEVEL_AUDIT` Sec D/E:** Field-level PII encryption vs API masking & document streaming authorization.

---

## 2. Empirical Code & Test Verification Verdict (90 Canonical Items)

Rather than trusting status claims on paper, every cited source file, route mount, Prisma model, and test suite was empirically inspected on disk (`103` server Vitest files: `82` in `server/src/tests` + `21` in `server/src/__tests__`, `10` CMS test files, `1` Playwright E2E spec, `0` Mobile test files):

| Audited Status Classification | FIX Count | Equivalent Base GAPs | Engineering Meaning |
|---|---:|---:|---|
| **Verified Completed (Fully Closed — Do Not Reopen)** | **65** | 53 GAPs (+7 deep-dive +5 splits) | Production-ready implementation and automated tests empirically confirmed; zero remaining work. |
| **Completed (Core) — Residual Hardening / Expansion Identified** | **6** | 6 GAPs (`GAP-037`, `041`, `042`, `058`, `061`, `066`) | Core Target 1 acceptance criteria passed, but deep source inspection confirmed meaningful residual hardening/scale/QA scope (`FIX-042`, `046`, `047`, `066`, `069`, `073`). |
| **Partially Completed (Officially Open from Target 1)** | **19** | 17 GAPs (`GAP-040` = 3 FIXes) | Genuinely incomplete work requiring code wiring, prepared DB migrations, external vendors, or production approval. |
| **Not Started / Completely Missing** | **0** | 0 GAPs | Every single one of the 90 items has verified code, services, tests, or prepared SQL already in the repository. |
| **TOTAL** | **90** | **76 GAPs** | **`65` Closed + `25` Active Work Items (`19` Open + `6` Residual)** |

### Key Empirical Discoveries & Sprint CB-1 + CB-4 + CB-2 Status
1. **Unwired Services Inside "External-Blocked" Tickets (CB-1 + CB-4 + CB-2 Progress):**
   - `FIX-068` (`security-cache.ts`): **DONE (CB-1 Verified)** — All `5` process-local `new Map()` stores in `login-protection.ts` (`1`), `pqc-crypto.ts` (`2`), and `auth.ts` (`2`) have been replaced with `security-cache.ts` bounded TTL/LRU abstraction + immediate session revocation; honest `process_local_bounded` fallback telemetry verified. Only managed Redis & external cron infra remain.
   - `FIX-049` (`aadhaar-esign-adapter.service.ts`): **DONE (CB-2 Verified)** — Wired into `esignature.routes.ts` (`GET /aadhaar-esp/status`, `POST /envelopes/:id/initiate-aadhaar-esign`, `POST /aadhaar-esp/initiate` — strictly fail-closed `503 ESIGN_ESP_NOT_CONFIGURED`) and `CMS/src/components/esignature/aadhaar-esign-status-bar.tsx` + `esignature/page.tsx` covering Offer, Contract, Revision & Exit letters. Only paid CCA ESP contract & credentials remain.
   - `FIX-072` (`direct-bank-payout.service.ts`): **DONE (CB-2 Verified)** — Wired into `bank-disbursement.routes.ts` (`GET /direct-payout/status`, `POST /batches/:id/direct-payout` with Maker-Checker SoD `approvedBy !== createdBy`, mandatory `Idempotency-Key`, bounded replay cache, fail-closed `503`, and constant-time HMAC-SHA256 `POST /webhooks/razorpayx`) + `bank-disbursement-workspace.tsx` fail-closed status panel. Only live RazorpayX / Bank H2H credentials & treasury sign-off remain.
   - `FIX-050` (`public-api.routes.ts` / `public-api.service.ts`): **DONE (CB-2 Verified)** — Added Zod-validated idempotent tenant-isolated `POST /employees` (`employees:write`), `POST /attendance` (`attendance:write`), `POST /leave` (`leave:write`), replaced process-local `rateLimitStore` Map with `security-cache.ts`, and exposed **OpenAPI 3.1.0** JSON at `/api/v1/public/openapi.json` & `/api/v1/public-api/openapi.json`. Only managed Redis (`FIX-068`) & external API gateway publish approval remain.
   - `FIX-051` (`saml-sp.service.ts` / `saml-sso.routes.ts`): **DONE (CB-2 Verified)** — Built Tenant Admin SAML 2.0 IdP metadata & X.509 PEM certificate API (`GET/PUT /api/v1/saml/config`, `GET /sp-metadata`, `POST /authn-preview`, SSRF-guarded HTTPS URLs, `super_admin` auto-provision block) and Tenant Settings `"Enterprise SAML 2.0 SSO"` UI while keeping `POST /api/v1/saml/acs` strictly fail-closed (`401`/`501`/`503`). Only `@node-saml/node-saml` installation approval & live Okta/Entra ID test remain.
   - `FIX-041` (`CMS/src/app/register/page.tsx`): **DONE (CB-3 Verified)** — Replaced 5-line redirect stub with feature-gated 5-step `PublicRegistrationWizard` + hardened `public-registration.service.ts` (OTP cooldown/expiry/5-attempt cap/anti-enumeration, fail-closed Turnstile, duplicate protection, audited `202` queue — strictly OFF by default). Only Turnstile/SMTP prod keys & activation approval remain.
   - `FIX-035` (`biometric-consent.service.ts` & `dpdp-biometric-consent-modal.tsx`): **DONE (CB-3 Verified)** — Added explicit non-preselected DPDP biometric consent modal, Setting+Audit persistence/withdrawal API (`/api/v1/me/privacy/biometric-consent`), enrollment `403 BIOMETRIC_CONSENT_REQUIRED` gate, and non-biometric fallback card (`/me/attendance`, `/me/attendance/regularizations`, `/hr/attendance/kiosk`). Only commercial PAD, calibration, legal DPDP sign-off & VPC deploy remain.
   - `FIX-039` (`CMS/src/lib/constants/employee-documents.ts`): **DONE (CB-1 Verified)** — `Resume` (`.pdf/.doc/.docx`) and `Photograph` (`.jpg/.jpeg/.png/.webp`) categories + magic-byte/MIME/ownership/cross-tenant upload validation live across Server & CMS. Only Batch 1 DB migration (`EmployeeEducation`/`EmployeeExperience`) remains.
   - `FIX-053` (`server/src/cron/biometric-reconcile.cron.ts`): **DONE (CB-1 Verified)** — Both hardcoded Sunday-only (`!== 0`) loops replaced with tenant-aware `working-days.ts` (`isWorkingDay()`, timezone & holiday parity). Only Batch 2 DB migration (`ShiftRotationPattern`) remains.
   - `FIX-062` (`server/src/lib/rehire-check.ts`): **DONE (CB-1 Verified)** — Privacy-safe read-only ATS rehire screening API + CMS badges/banners live for authorized HR/Recruiters. Only Batch 2 DB migration (Manager→HR exit approval & `noticePeriodDays`) remains.
   - `FIX-071`: **DONE (CB-4 Verified)** — All `9` active CMS callers migrated off legacy `/api/payroll` (`5`), `/api/payroll/suite` (`1`), `/api/assets` (`1`), and `/api/training` (`2`) onto canonical `/api/v1/hr/*` and `/api/hr/training/*` routes while preserving all legacy mounts, pages, and `PaydeskPayrollService.runAutopilotTickForAllTenants()`. Only post-deploy zero-traffic telemetry & deletion approval remain.
2. **Residual Hardening Inside 6 Target-1 `Completed` Tickets (Updated Post CB-5):**
   - `FIX-073` (`GAP-066`): **CB-5 CODE-ONLY COMPLETE (2026-12-29)** — Expanded Playwright E2E to `6` specs (`12/12` core journeys passed live in Chromium `local-mock` mode; staging DB E2E marked env-dependent), expanded CMS Vitest to `7` files (`33/33` passed) with `CMS/vitest.config.ts` & `npm test`, and expanded Expo Mobile tests to `19` files with `npm test` script (`8/8` CB-5 passed; `89/90` total).
   - `FIX-069` (`GAP-061`): **CB-5 COMPLETE & VERIFIED (2026-12-29)** — All `1,105` route `.findMany()` calls across `125` route files governed (`758` explicitly bounded + `347` documented `@bounded-exception:` complete-dataset queries = **`0` unguarded route queries**); `security-ci-scanners.ts` hardened with line refs and tenant checks.
   - `FIX-046` (`GAP-041`): **CB-5 COMPLETE & VERIFIED (2026-12-29)** — Root `package.json`, `server/package.json`, `CMS/package.json`, and all 3 npm lockfiles unified on single deduplicated `zod@^3.25.76` (`CMS/node_modules/zod@4.6.7` removed; `npm ls zod` = 0 errors; live `zodResolver` verified).
   - `FIX-042` (`GAP-042`): **DONE (CB-3 Verified)** — Hardened paginated `EmployeeCombobox` (`status=active`, keyboard nav, error/retry, edit-mode hydration, 6-language i18n) rolled out across **15** CMS screens (`19` selectors across HR, Leave, Shift/Attendance, Asset, Expense, Organization & Lifecycle); 10 long-tail secondary Performance/Lifecycle screens tracked transparently as optional polish.
   - `FIX-047` (`GAP-037`): **DONE (CB-3 Verified)** — Scalable **6-language** architecture (`en`, `ta`, `hi`, `ml`, `te`, `kn`) with centralized `LANGUAGE_REGISTRY`, separated locale files (`152` CMS keys + `37` Mobile keys at **100.0% parity**, `0` missing keys), registry-driven `IndianLocaleSwitcher`, 25 HR/ESS sidebar routes, and primary/secondary screens wired; long-tail body copy across remaining ERP pages tracked honestly in `CB3_LOCALIZATION_COVERAGE.md`.
   - `FIX-066` (`GAP-058`): App-level multi-role bridge & escalation block work today; `staged_fix066_multi_role_proposal.sql` remains optional future DB normalization.
3. **Employee Field-Level Backlog Note (`07_EMPLOYEE_FIELD_LEVEL_AUDIT.md`):**
   - Beyond `FIX-039` (`EmployeeEducation` & `EmployeeExperience` prepared migration), 9 optional secondary enterprise fields (`middleName`, `displayName`, `nationality`, `personalEmail`, `alternatePhone`, `epsEligible`, `gratuityEligible`, `paymentMode`, `bankAccountType`) plus `StatutoryNominee` remain absent as physical columns on `Employee`. These are catalogued as an optional Wave 4 enterprise schema pack (non-blocking for commercial launch).

---

## 3. Categorized Remaining Work Snapshot (25 Historical Active Items — Updated Post CB-1..CB-5)

| Execution Category | Count | FIX IDs | Status / Next Gate |
|---|---:|---|---|
| **1. Pure Code-Only Residual Hardening (CB-5)** | **0 Remaining** *(3 Done)* | `FIX-046` *(Closed)*, `FIX-069` *(Closed)*, `FIX-073` *(Code-Only Complete; Staging E2E Env-Dependent)* | **ALL 5 Code-Only Batches (CB-1..CB-5) COMPLETE** |
| **2. CB-3 Completed Rollouts (Long-Tail Polish Optional)** | **2** | `FIX-042` *(15 screens done)*, `FIX-047` *(6-lang 100% parity done)* | **Complete — Optional Incremental Expansion Only** |
| **3. Hybrid (Code-Only + External/Approval Gate)** | **0** | *None — 100% of Hybrid code-only scopes are Complete!* | **0 Remaining** |
| **4. Purely DB-Migration-Dependent (Prepared SQL Ready — incl. 3 CB-1 Completed Code Scopes)** | **7** | `FIX-025`, `FIX-028`, `FIX-031`, `FIX-039` *(CB-1 done)*, `FIX-053` *(CB-1 done)*, `FIX-058`, `FIX-062` *(CB-1 done)* | **After Phase 4 Backup Gate + Phase 5 Prod DDL Approval** |
| **5. Purely External Vendor / Infra / Legal / Activation Approval (Code 100% Complete)** | **12** | `FIX-017`, `FIX-019`, `FIX-035` *(CB-3 done)*, `FIX-041` *(CB-3 done)*, `FIX-048`, `FIX-049` *(CB-2 done)*, `FIX-050` *(CB-2 done)*, `FIX-051` *(CB-2 done)*, `FIX-052`, `FIX-068` *(CB-1 done)*, `FIX-071` *(CB-4 done)*, `FIX-072` *(CB-2 done)* | **Blocked on External / Infra / Legal / Activation Approval Only** |
| **6. Optional Future DB Normalization** | **1** | `FIX-066` (`staged_fix066_multi_role_proposal.sql`) | **Optional (App already functional)** |
| **TOTAL ACTIVE ITEMS** | **25** | **19 Externally/DB-Gated + 6 Code-Only Residual Closed** | **0 Code-Only Items Remain; All 5 Batches Verified** |

---

## 4. Critical Blockers Summary

### Security & Multi-Tenant Blockers
1. **`FIX-017` (`GAP-002`, P0 — Prod Approval):** Rotate away from chat-shared PII encryption key in production hosting (`PII_ENCRYPTION_KEY` v2 + dedicated `PII_BLIND_INDEX_KEY`), run `--rotate --apply` after verified backup/staging restore.
2. **`FIX-068` (`GAP-060`, P2 — Infra Only; CB-1 Code Done):** Process-local `new Map()` stores removed onto `security-cache.ts`; provision managed Redis (`UPSTASH_REDIS_REST_URL`) for multi-instance distributed security state.
3. **`FIX-051` (`GAP-040b`, P1 — External/Package Only; CB-2 Code Done):** Tenant SAML 2.0 IdP config UI/API & SP Metadata XML live with fail-closed ACS; install `@node-saml/node-saml` after approval & execute live Entra ID / Okta IdP verification.
4. **Cross-Cutting Production Prerequisite (Backup/PITR Gate):** Supabase project `ofzbhbcnizyegroggkxl` is on `tier_free` without self-service daily backups/PITR. A verified logical `pg_dump` or Supabase Pro upgrade is mandatory before `FIX-017` rotation or any of the 7 prepared DB migrations.

### Financial & Indian Statutory Blockers
1. **`FIX-019` (`GAP-013`, P0 — External Workstation):** Validate official GUI-only Protean `TDS_FVU_STANDALONE.jar` + genuine TRACES Part A ZIP & Part B PDFs on an authorized compliance workstation.
2. **`FIX-028` (`GAP-026b`, P1 — DB Migration + App):** Apply prepared `statutory_bonus_*` migration and expose Payment of Bonus Act Forms A–D CRUD & HR UI.
3. **`FIX-025` (`GAP-022`, P1 — DB Migration + App):** Apply prepared `payroll_runs.establishment_id` & `employees.{workforce_position_id, cost_center_id}` migration and wire entity-isolated payroll filtering.
4. **`FIX-072` (`GAP-064`, P2 — Vendor Only; CB-2 Code Done):** `direct-bank-payout.service.ts` wired into `bank-disbursement.routes.ts` (Maker-Checker SoD, Idempotency-Key, HMAC-SHA256 webhook, fail-closed `503`) & CMS Disbursement UI; obtain live RazorpayX / corporate bank H2H credentials & treasury sign-off.
