# MASTERHRMS — Code-Only Execution Batches (Zero DB Migrations, Zero Paid Vendors)

**Prepared:** 2026-12-29 *(Updated Post Sprint CB-1 + CB-4, Batch CB-2, Batch CB-3 & Batch CB-5 — ALL 5 Code-Only Batches Completed!)*  
**Purpose:** Track all **5 zero-migration, zero-paid-vendor code-only batches** across the `16` items with code-only engineering work. **ALL FIVE Code-Only Batches — CB-1 (`FIX-068`, `FIX-039`, `FIX-053`, `FIX-062`), CB-4 (`FIX-071`), CB-2 (`FIX-072`, `FIX-049`, `FIX-050`, `FIX-051`), CB-3 (`FIX-041`, `FIX-035`, `FIX-042`, `FIX-047`), and CB-5 (`FIX-073`, `FIX-069`, `FIX-046`) — are now COMPLETED & VERIFIED (`2026-12-29`).** Remaining code-only batches: **0**.

> **STATUS:** 100% of planned zero-migration, zero-paid-vendor code-only engineering work is complete. All remaining tracks require either the separate Phase 4 Backup Gate + Phase 5 Production DDL approval (7 prepared migrations) or external vendor credentials / managed Redis / legal sign-off / staging E2E infrastructure.

---

## Summary of All 5 Code-Only Batches

| Batch ID | Status | Wave Alignment | Included FIX IDs | Focus Area | Migration Required? | Paid Vendor Required? | Est. Effort |
|---|---|---|---|---|---|---|---|
| **Batch CB-1** | **COMPLETED & VERIFIED (2026-12-29)** | Wave 0 + Wave 2 | `FIX-068`, `FIX-039`, `FIX-053`, `FIX-062` | **Security Cache Wiring & Core HR Operational Quick-Wins** | **NO** | **NO** | Done |
| **Batch CB-4** | **COMPLETED & VERIFIED (2026-12-29)** | Wave 4 | `FIX-071` | **Legacy CMS Caller Migration (9 Active Callers → Canonical Routes; Zero Deletion)** | **NO** | **NO** | Done |
| **Batch CB-2** | **COMPLETED & VERIFIED (2026-12-29)** | Wave 1 + Wave 3 | `FIX-072`, `FIX-049`, `FIX-050`, `FIX-051` | **Fail-Closed Integration Route & UI Wiring (Bank Payout, eSign, Public API Write, SAML UI)** | **NO** | **NO** | Done |
| **Batch CB-3** | **COMPLETED & VERIFIED (2026-12-29)** | Wave 3 | `FIX-041`, `FIX-035`, `FIX-042`, `FIX-047` | **Public Registration Wizard, DPDP Biometric Consent UI, EmployeeCombobox Rollout & 6-Language Localization** | **NO** | **NO** | Done |
| **Batch CB-5** *(Final Code-Only Batch)* | **COMPLETED & VERIFIED (2026-12-29)** | Wave 5 | `FIX-073`, `FIX-069`, `FIX-046` | **Playwright E2E + CMS/Mobile Test Expansion, Secondary Route Pagination & Zod Alignment** | **NO** | **NO** | Done |

---

## Completed Sprint: **Batch CB-1 + CB-4 (Verified 2026-12-29)**
See [CB1_CB4_IMPLEMENTATION_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB1_CB4_IMPLEMENTATION_REPORT.md), [CB1_CB4_TEST_RESULTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB1_CB4_TEST_RESULTS.md), [CB1_CB4_REMAINING_BLOCKERS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB1_CB4_REMAINING_BLOCKERS.md), and [CB1_CB4_CHANGED_FILES.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB1_CB4_CHANGED_FILES.csv).

### **Batch CB-1 — Security Cache Wiring & Core HR Operational Quick-Wins** *(COMPLETED & VERIFIED)*
**Why Start Here:** Zero risk, zero schema changes, highest immediate security & correctness ROI across authentication, biometric payroll accuracy, document compliance, and recruitment safety.

1. **`FIX-068` (`GAP-060`) — Eliminate Process-Local Security Maps:**
   - **Targets:** `server/src/lib/login-protection.ts`, `server/src/lib/pqc-crypto.ts`, `server/src/middleware/auth.ts`.
   - **Change:** Refactor all `5` process-local `new Map()` instances onto the already-tested `security-cache.ts` interface (`getDefaultSecurityCacheStore()`), which uses bounded LRU memory (`BoundedMemorySecurityStore`) automatically today and switches seamlessly to Upstash Redis the moment `UPSTASH_REDIS_REST_URL` is configured.
   - **Verification:** Unit + concurrency tests verifying lockout, revocation & PQC replay protection through `security-cache.ts`.

2. **`FIX-053` (`GAP-045`) — Biometric Reconciliation Working-Days Parity:**
   - **Targets:** `server/src/cron/biometric-reconcile.cron.ts` (line 212).
   - **Change:** Replace hardcoded `ld.getUTCDay() !== 0` (Sunday-only Mon–Sat assumption) with tenant-aware `isWorkingDay()` from `server/src/lib/working-days.ts` (reading existing `attendance_policies.working_days` & `tenant_system_settings.working_days`), fixing miscounted leave/LOP days for 5-day and alternating-Saturday workplaces.
   - **Verification:** Vitest covering 5-day week, 6-day week, and 2nd/4th Saturday-off leave reconciliation.

3. **`FIX-039` (`GAP-035`) — Employee Document Categories (`Resume` & `Photograph`):**
   - **Targets:** `CMS/src/lib/constants/employee-documents.ts` + server document type validation allowlist.
   - **Change:** Add missing `Resume` and `Photograph` document categories with strict MIME/extension constraints matching `POST /api/documents` security hardening.
   - **Verification:** CMS typecheck + Vitest upload validation checks for Resume (`.pdf`/`.docx`) and Photograph (`.jpg`/`.png`/`.webp`).

4. **`FIX-062` (`GAP-054`) — Read-Only ATS Rehire Warning Banner:**
   - **Targets:** `server/src/routes/hr-recruitment.routes.ts` (candidate list/detail screening), `CMS/src/app/(workspace)/hr/recruitment/` candidate cards/modal.
   - **Change:** Wire existing `checkCandidateRehireWarning()` (`server/src/lib/rehire-check.ts`) against existing `ExitIntelligenceRecord` (`rehireEligibility`) + terminated `Employee` records (tenant-scoped, masked PAN/email match) and surface a clear non-blocking HR warning badge/banner when a former non-rehireable employee reapplies.
   - **Verification:** Vitest tenant-isolated rehire-match integration tests (eligible vs not-eligible vs cross-tenant isolation) + CMS typecheck.

---

### **Batch CB-2 — Fail-Closed Integration Route & UI Wiring** *(COMPLETED & VERIFIED 2026-12-29)*
See [CB2_IMPLEMENTATION_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB2_IMPLEMENTATION_REPORT.md), [CB2_TEST_RESULTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB2_TEST_RESULTS.md), [CB2_REMAINING_BLOCKERS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB2_REMAINING_BLOCKERS.md), and [CB2_CHANGED_FILES.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB2_CHANGED_FILES.csv).

**Goal:** Eliminate the gap where tested adapter services (`direct-bank-payout`, `aadhaar-esign-adapter`) sit unconnected from Express routes and CMS UI, while staying 100% fail-closed until live credentials are provisioned.

1. **`FIX-072` (`GAP-064`):** Wired `direct-bank-payout.service.ts` into `server/src/routes/bank-disbursement.routes.ts` (maker-checker SoD, mandatory `Idempotency-Key`, bounded replay cache, fail-closed `503`) + constant-time HMAC-SHA256 `/webhooks/razorpayx` + Payroll Disbursement UI status panel (`bank-disbursement-workspace.tsx`).
2. **`FIX-049` (`GAP-039`):** Wired `aadhaar-esign-adapter.service.ts` into `server/src/routes/esignature.routes.ts` (`GET /aadhaar-esp/status`, `POST /envelopes/:id/initiate-aadhaar-esign`, `POST /aadhaar-esp/initiate` — fail-closed `503`) + `aadhaar-esign-status-bar.tsx` & `esignature/page.tsx` covering Offer, Contract, Revision & Exit letters.
3. **`FIX-050` (`GAP-040a`):** Added Zod-validated idempotent write-scope Public API endpoints (`POST /employees`, `POST /attendance`, `POST /leave`), moved rate limits onto `security-cache.ts`, and exposed OpenAPI 3.1.0 JSON at `/api/v1/public/openapi.json` & `/api/v1/public-api/openapi.json`.
4. **`FIX-051` (`GAP-040b`):** Built Tenant Settings Enterprise SAML 2.0 SSO IdP metadata & X.509 PEM certificate API (`saml-sso.routes.ts` + `saml-sp.service.ts`) & UI (`saml-sso-tab.tsx` in `settings-security-tab.tsx`) + downloadable SP Metadata XML while keeping `POST /api/v1/saml/acs` strictly fail-closed until `@node-saml/node-saml` XMLDSig verifier is installed & approved.

---

### **Batch CB-3 — Public Registration Wizard, DPDP Consent UX, EmployeeCombobox Rollout & 6-Language Localization** *(COMPLETED & VERIFIED 2026-12-29)*
See [CB3_BASELINE_DISCOVERY.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_BASELINE_DISCOVERY.md), [CB3_IMPLEMENTATION_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_IMPLEMENTATION_REPORT.md), [CB3_TEST_RESULTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_TEST_RESULTS.md), [CB3_REMAINING_BLOCKERS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_REMAINING_BLOCKERS.md), [CB3_CHANGED_FILES.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_CHANGED_FILES.csv), [CB3_LOCALIZATION_COVERAGE.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_LOCALIZATION_COVERAGE.md), [CB3_TRANSLATION_KEY_PARITY_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_TRANSLATION_KEY_PARITY_REPORT.md), [CB3_LANGUAGE_SWITCHING_TESTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_LANGUAGE_SWITCHING_TESTS.md), and [CB3_MISSING_TRANSLATIONS.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB3_MISSING_TRANSLATIONS.csv).

1. **`FIX-041` (`GAP-017`):** Replaced 5-line redirect stub on `CMS/src/app/register/page.tsx` with feature-gated 5-step `PublicRegistrationWizard` + hardened `public-registration.service.ts` (OTP cooldown/expiry/5-attempt lockout/anti-enumeration, fail-closed Turnstile, duplicate guard, audited `202` queue — strictly OFF by default).
2. **`FIX-035` (`GAP-031`):** Built DPDP biometric consent modal (`DpdpBiometricConsentModal`, never preselected), consent persistence/withdrawal API (`/api/v1/me/privacy/biometric-consent`), `403 BIOMETRIC_CONSENT_REQUIRED` enrollment gate, and `NonBiometricFallbackCard` (`/me/attendance`, `/me/attendance/regularizations`, `/hr/attendance/kiosk`).
3. **`FIX-042` (`GAP-042`):** Hardened paginated `EmployeeCombobox` (`status=active`, keyboard nav, error/retry, hydration, 6-lang i18n) and rolled out across 15 CMS screens (`19` selectors across HR, Leave, Shift/Attendance, Asset, Expense, Organization & Lifecycle).
4. **`FIX-047` (`GAP-037`):** Built scalable 6-language localization architecture (`en`, `ta`, `hi`, `ml`, `te`, `kn`) with centralized `LANGUAGE_REGISTRY`, separated locale resource files (`152` CMS keys + `37` Mobile keys at `100.0%` key parity), dynamic `IndianLocaleSwitcher`, 25 sidebar routes & secondary screens wired.

---

### **Batch CB-4 — Legacy CMS Caller Migration (Safe Pre-Cleanup for `FIX-071`)** *(COMPLETED & VERIFIED)*
- **Targets (Exact 9 Live CMS Callers Identified in `FIX-071_DEPENDENCY_AND_DEAD_PAGE_AUDIT.md`):**
  - **5 Payroll callers** (`/api/payroll` → `/api/v1/hr/payroll`): `analytics/page.tsx`, `hr/payroll/command-hub`, `employee-salaries`, `structures`, `step1-verify-inputs`.
  - **1 Payroll Suite caller** (`/api/payroll/suite` → `/api/v1/hr/payroll`): `step1-verify-inputs.tsx` (preserving `PaydeskPayrollService.runAutopilotTickForAllTenants()` cron until separately transitioned).
  - **1 Asset caller** (`/api/assets` → `/api/v1/hr/assets`): `disposal/page.tsx`.
  - **2 Training callers** (`/api/training` → `/api/hr/training`): `hr/training/certifications/page.tsx`, `learning-analytics/page.tsx`.
- **Safety Guarantee:** Zero legacy backend routes or workspace `page.tsx` files are deleted in this batch. Once deployed, RFC-8594 `Deprecation: true` telemetry confirms `0` production traffic before any separate deletion PR.

---

### **Batch CB-5 — QA, Scalability & Validation Hardening (Wave 5)** *(COMPLETED & VERIFIED 2026-12-29)*
See [CB5_IMPLEMENTATION_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_IMPLEMENTATION_REPORT.md), [CB5_TEST_RESULTS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_TEST_RESULTS.md), [CB5_REMAINING_BLOCKERS.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_REMAINING_BLOCKERS.md), [CB5_CHANGED_FILES.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_CHANGED_FILES.csv), [CB5_E2E_TEST_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_E2E_TEST_REPORT.md), [CB5_CMS_TEST_COVERAGE.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_CMS_TEST_COVERAGE.md), [CB5_MOBILE_TEST_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_MOBILE_TEST_REPORT.md), [CB5_FINDMANY_BASELINE_INVENTORY.csv](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_FINDMANY_BASELINE_INVENTORY.csv), [CB5_QUERY_EXCEPTIONS_REGISTER.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_QUERY_EXCEPTIONS_REGISTER.md), and [CB5_ZOD_ALIGNMENT_REPORT.md](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/masterhrms-competitor-audit/CB5_ZOD_ALIGNMENT_REPORT.md).

1. **`FIX-073` (`GAP-066`):** Expanded Playwright E2E from `1` to `6` specs (`12/12` core business journey tests passed live in headless Chromium local-mock mode; staging DB E2E flagged honestly as env-dependent), added `CMS/vitest.config.ts` + `4` CMS React/RHF component & form suites (`7/7` CMS Vitest files, `33/33` passed), added `mobile-app` `npm test` script + TS resolve hook + `4` Mobile unit test suites (`8/8` CB-5 passed; `89/90` full suite).
2. **`FIX-069` (`GAP-061`):** Bounded/governed all `125` route files in `server/src/routes/` (`1,105` total calls = `758` explicitly bounded via `server/src/lib/pagination.ts` + `347` explicitly documented `@bounded-exception:` complete-dataset queries = **`0` unguarded route `.findMany()` calls**) and hardened `server/src/lib/security-ci-scanners.ts` (`5/5` pagination/scanner tests passed).
3. **`FIX-046` (`GAP-041`):** Unified `package.json`, `server/package.json`, `CMS/package.json`, and all 3 npm lockfiles onto single deduplicated `zod@^3.25.76` (removed `CMS/node_modules/zod@4.6.7`, `npm ls zod` exit `0`, live `@hookform/resolvers/zod` verified, `6/6` schema regression tests passed).

---

## Parallel Database Track (Strictly Separate Approval Gate)
Whenever the user satisfies the **Phase 4 Backup/PITR Gate** (`pg_dump` or Supabase Pro) and approves the **7 already-prepared additive migrations** (`TARGET_1_PRODUCTION_MIGRATION_PRE_EXECUTION_REPORT.md`), a separate **Post-Migration App Wiring Sprint** (`Batch DB-APP-1` for Batch 1: `FIX-025`, `028`, `031`, `039` and `Batch DB-APP-2` for Batch 2: `FIX-053`, `058`, `062`) will close all 7 Category B items end-to-end!
