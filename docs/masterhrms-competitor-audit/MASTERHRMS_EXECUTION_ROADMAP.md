# MASTERHRMS — Consolidated Execution Roadmap (Waves 0–5)

**Prepared:** 2026-12-29 *(Updated Post Sprint CB-1 + CB-4, Batch CB-2, Batch CB-3 & Batch CB-5 — ALL Code-Only Batches Complete)*  
**Scope:** All **25 historical active / residual items** (`19` externally/DB-gated + `6` residual hardening follow-ups) across MasterHRMS (`CMS/`, `server/`, `mobile-app/`, `services/`). **65 verified closed items remain locked and untouched.**  
**Sprint Progress:** **ALL FIVE Code-Only Batches — CB-1 (`FIX-068`, `FIX-053`, `FIX-039`, `FIX-062`), CB-4 (`FIX-071`), CB-2 (`FIX-072`, `FIX-049`, `FIX-050`, `FIX-051`), CB-3 (`FIX-041`, `FIX-035`, `FIX-042`, `FIX-047`), and CB-5 (`FIX-073`, `FIX-069`, `FIX-046`) — are COMPLETED & VERIFIED (`268/268` Server Vitest, `33/33` CMS Vitest, `12/12` Playwright Journeys, `8/8` CB-5 Mobile tests, `0` TS/ESLint/scanner errors).** Zero code-only engineering work remains; only DB-migration and external/staging approval tracks remain.

---

## 1. Master Dependency & Wave Flow

```mermaid
flowchart TD
    GATE0["Prerequisite Gate: Verified pg_dump Snapshot OR Supabase Pro Upgrade (Backup/PITR Readiness)"]
    C1["Track A — Immediate Code-Only Batches (Zero DB Migration, Zero Paid Vendors: Batches CB-1 to CB-5)"]

    subgraph W0["Wave 0 — Security & Multi-Tenant Isolation"]
      F68["FIX-068: Wire security-cache.ts into auth/login/pqc + Provision Managed Redis"]
      F17["FIX-017 (P0): Prod PII Key Rotation v2 + --rotate --apply"]
      F51["FIX-051: SAML IdP Config UI + XMLDSig Package + Okta/Entra Smoke Test"]
    end

    subgraph W1["Wave 1 — Payroll, Financial Integrity & Indian Statutory"]
      F25["FIX-025: Execute Prepared Migration + Entity-Scoped PayrollRun/Employee Wiring"]
      F28["FIX-028: Execute Prepared Migration + Bonus Act Forms A-D API & UI"]
      F72["FIX-072: Wire direct-bank-payout.service.ts + RazorpayX/Bank H2H Creds"]
      F19["FIX-019 (P0): Protean FVU GUI + Genuine TRACES Part A/B Validation"]
    end

    subgraph W2["Wave 2 — Core HRMS Lifecycle & Workflow Completion"]
      F31["FIX-031: Execute Prepared Migration + Durable CronExecutionLock & ScheduledReport UI"]
      F39["FIX-039: Resume/Photo Categories + Prepared Migration + Education/Experience CRUD & 360 Tabs"]
      F53["FIX-053: Fix biometric-reconcile Working Days + Prepared Migration + ShiftRotation Engine"]
      F58["FIX-058: Execute Prepared Migration + KRA Library (100% Sum) & 360 Peer Approval Flow"]
      F62["FIX-062: ATS Rehire Warning Banner + Prepared Migration + Manager->HR Exit Approval"]
    end

    subgraph W3["Wave 3 — UI/UX, Accessibility, Localization & Integrations"]
      F41["FIX-041: Feature-Gated Public /register OTP + Turnstile UI + Prod Flag Sign-Off"]
      F49["FIX-049: Wire Aadhaar eSign Adapter to Offer/Exit + ESP Contract"]
      F50["FIX-050: Public API Write Scopes & OpenAPI 3.1 + Redis Rate Limits"]
      F35["FIX-035: DPDP Consent UI + PAD Vendor + Calibration + Private VPC"]
      F48["FIX-048 & FIX-052: Live DLT SMS & ERP/Job-Board Partner OAuth"]
      F42["FIX-042 & FIX-047 (Residual): Secondary EmployeeCombobox & Deep EN/TA/HI Copy"]
    end

    subgraph W4["Wave 4 — Enterprise Features & Architecture"]
      F71["FIX-071: Migrate 9 Legacy CMS Callers -> Telemetry Audit -> Approved Cleanup PR"]
      F66["FIX-066 (Optional): Native user_role_assignments Constraint Migration"]
    end

    subgraph W5["Wave 5 — Final QA, Performance & Product Hardening"]
      F73["FIX-073 (Residual): Playwright E2E Flows + CMS Form Tests + Mobile Unit Tests"]
      F69["FIX-069 (Residual): Bound Remaining 659 Secondary Route findMany() Calls"]
      F46["FIX-046 (Residual): Align Server Zod v3 & CMS Zod v4"]
    end

    C1 --> W0
    C1 --> W3
    C1 --> W4
    C1 --> W5
    GATE0 --> F17
    GATE0 --> W1
    GATE0 --> W2
    W0 --> W1
    W1 --> W2
    W2 --> W3
    W3 --> W4
    W4 --> W5
```

---

## 2. Detailed Wave-by-Wave Execution Plan

### Wave 0 — Security & Multi-Tenant Isolation (3 Items)
**Goal:** Eliminate the final P0 production key exposure risk (`FIX-017`) and remove process-local security state (`FIX-068`) before scaling multi-instance production traffic.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-068`** | `GAP-060` | P2 | **CB-1 DONE → Infra Only** | **Phase A (Code-Only — COMPLETED 2026-12-29):** All 5 raw `new Map()` stores in `login-protection.ts`, `pqc-crypto.ts`, and `auth.ts` replaced onto `security-cache.ts` + `device-session.service.ts` revocation wired (`process_local_bounded` fallback verified). **Phase B (Infra):** Provision managed Upstash Redis (`UPSTASH_REDIS_REST_URL`) and external cron trigger. | Phase A: Complete. Phase B: Managed Redis provisioning. |
| **`FIX-017`** | `GAP-002` | **P0** | **Prod Approval** | Generate cryptographically random `PII_ENCRYPTION_KEY` (v2) + dedicated `PII_BLIND_INDEX_KEY`, validate in staging via `--check-config`, set in prod hosting env, run `--rotate --apply` after verified backup, confirm 100% parity; defer plaintext column drop to separate verified window. | Verified DB backup/restore + explicit prod secret rotation approval. |
| **`FIX-051`** | `GAP-040b` | P1 | **CB-2 DONE → External/Pkg** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Built Tenant Admin SAML 2.0 IdP config API (`GET/PUT /api/v1/saml/config`, `GET /sp-metadata`, `POST /authn-preview`, SSRF guard, X.509 PEM parser, `super_admin` block) & Tenant Settings `"Enterprise SAML 2.0 SSO"` UI while keeping `POST /api/v1/saml/acs` strictly fail-closed. **Phase B (External):** Approve installing `@node-saml/node-saml` for XMLDSig assertion verification & run live Okta/Microsoft Entra ID round-trip test. | Phase A: Complete. Phase B: Package approval + IdP test tenant. |

---

### Wave 1 — Payroll, Financial Integrity & Indian Statutory Compliance (4 Items)
**Goal:** Close P0 statutory tax validation, unlock multi-entity payroll & statutory bonus persistence (Batch 1 prepared DB migrations), and wire fail-closed direct bank disbursement routes.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-072`** | `GAP-064` | P2 | **CB-2 DONE → Vendor** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Wired `direct-bank-payout.service.ts` (Maker-Checker SoD `approvedBy !== createdBy`, mandatory `Idempotency-Key`, bounded replay cache, constant-time HMAC-SHA256 `/webhooks/razorpayx`, fail-closed `503`) into `bank-disbursement.routes.ts` & Payroll Disbursement UI (`bank-disbursement-workspace.tsx`). **Phase B (Vendor):** Provision live RazorpayX / Bank H2H creds & treasury sign-off. | Phase A: Complete. Phase B: Live banking credentials. |
| **`FIX-025`** | `GAP-022` | P1 | **DB Migration → App** | Execute prepared Batch 1 migration `20261229010000_fix025_org_entities_payroll_position_links`; wire `PayrollRun.establishmentId` selector in Payroll Run Wizard and `Employee.workforcePositionId` / `costCenterId` pickers in Employee Create/Edit Wizards. | Phase 4 Backup Gate + Phase 5 Prod DDL Approval. |
| **`FIX-028`** | `GAP-026b` | P1 | **DB Migration → App** | Execute prepared Batch 1 migration `20261229020000_fix028_statutory_bonus_act_persistence`; build `/api/v1/hr/statutory/bonus/*` CRUD & run routes backed by `bonus-act-engine.service.ts` + HR Bonus Act Forms A–D UI & Excel/PDF exports. | Phase 4 Backup Gate + Phase 5 Prod DDL Approval. |
| **`FIX-019`** | `GAP-013` | **P0** | **External Compliance** | Run official GUI-only Protean `TDS_FVU_STANDALONE.jar` on authorized compliance workstation using real signed `.csi` + Form 24Q export; execute final end-to-end validation of `traces_part_a_merge.py` (`pypdf 7.4.2`) with genuine TRACES Part A ZIP & Part B PDFs. | Authorized compliance workstation + genuine TRACES/Protean files. |

---

### Wave 2 — Core HRMS Lifecycle & Workflow Completion (5 Items)
**Goal:** Complete durable cron locking, Employee Section G dossiers, automated shift rotation & working-days parity, KRA 100% weightage + 360° peer approval, and multi-stage Manager → HR exit governance.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-039`** | `GAP-035` | P1 | **CB-1 DONE → DB + App** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Added `Resume` & `Photograph` categories in CMS + magic-byte/MIME/ownership/cross-tenant server validation (`document-upload-validation.ts`, `documents.routes.ts`, `employee.service.ts`). **Phase B (DB + App):** Execute prepared Batch 1 migration `20261229040000_fix039_employee_education_experience`; build Education & Experience CRUD APIs + interactive Employee 360 tabs. | Phase A: Complete. Phase B: Backup Gate + Prod DDL Approval. |
| **`FIX-053`** | `GAP-045` | P2 | **CB-1 DONE → DB + App** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Replaced both Sunday-only loops in `biometric-reconcile.cron.ts` with tenant-aware `working-days.ts` (`isWorkingDay`, alternating Saturday, timezone & holiday parity). **Phase B (DB + App):** Execute prepared Batch 2 migration `20261229050000_fix053_shift_rotation_canonical_working_days`; build `ShiftRotationPattern` CRUD, auto-roster cron & canonical working-days UI. | Phase A: Complete. Phase B: Backup Gate + Prod DDL Approval. |
| **`FIX-062`** | `GAP-054` | P2 | **CB-1 DONE → DB + App** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Wired read-only privacy-safe `rehire-check.ts` screening into ATS candidate list/detail/360 APIs & CMS `RehireWarningBadge`/`RehireWarningBanner`. **Phase B (DB + App):** Execute prepared Batch 2 migration `20261229070000_fix062_resignation_multistage_notice_rehire`; wire Manager → HR resignation approval & `Designation`/`Employee.noticePeriodDays` auto-calculation. | Phase A: Complete. Phase B: Backup Gate + Prod DDL Approval. |
| **`FIX-031`** | `GAP-024` | P1 | **DB Migration → App** | Execute prepared Batch 1 migration `20261229030000_fix031_cron_locks_history_scheduled_reports`; migrate `ManagedScheduler` locking from process-local Map + opaque advisory lock onto durable `CronExecutionLock` with TTL heartbeats; wire `ScheduledReport` / `ScheduledReportRun` CRUD & history UI. | Phase 4 Backup Gate + Phase 5 Prod DDL Approval. |
| **`FIX-058`** | `GAP-050` | P2 | **DB Migration → App** | Execute prepared Batch 2 migration `20261229060000_fix058_kra_definitions_assignments_peer_approval`; build KRA library & employee assignment CRUD + UI (enforcing 100% sum) and Manager approval/rejection endpoints + UI for 360° peer nominations (`pending_manager_approval`). | Phase 4 Backup Gate + Phase 5 Prod DDL Approval. |

---

### Wave 3 — UI/UX, Accessibility, Localization & Integrations (8 Items)
**Goal:** Finish all code-only integration wiring, DPDP consent UX, public trial registration UI, and deep UX/i18n rollout so partner credentials can drop in cleanly as flip-on configuration.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-041`** | `GAP-017` | P1 | **CB-3 DONE → Activation** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Replaced `/register` stub with feature-gated 5-step `PublicRegistrationWizard` & hardened `public-registration.service.ts` (OTP cooldown/expiry/5-attempt cap/anti-enumeration, fail-closed Turnstile, duplicate guard, audited `202` queue — strictly OFF by default). **Phase B (Activation):** Configure Turnstile/SMTP prod keys & approve flipping `SELF_SERVICE_SIGNUP_ENABLED=true`. | Phase A: Complete. Phase B: Turnstile/SMTP keys + approval. |
| **`FIX-049`** | `GAP-039` | P1 | **CB-2 DONE → Vendor** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Wired `aadhaar-esign-adapter.service.ts` into `esignature.routes.ts` (`GET /aadhaar-esp/status`, `POST /envelopes/:id/initiate-aadhaar-esign`, `POST /aadhaar-esp/initiate` — fail-closed `503`) & Offer/Contract/Revision/Exit UI (`aadhaar-esign-status-bar.tsx` + `esignature/page.tsx`). **Phase B (Vendor):** Sign Leegality/Digio CCA ESP contract & configure API keys. | Phase A: Complete. Phase B: Paid ESP contract. |
| **`FIX-050`** | `GAP-040a` | P1 | **CB-2 DONE → Infra** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Added Zod-validated idempotent write-scope Public API endpoints (`POST /employees`, `POST /attendance`, `POST /leave`), moved rate limiting onto `security-cache.ts`, and published OpenAPI 3.1.0 JSON at `/api/v1/public/openapi.json` & `/api/v1/public-api/openapi.json`. **Phase B (Infra):** Provision managed Redis (`FIX-068`) & approve external gateway publish. | Phase A: Complete. Phase B: Redis + gateway approval. |
| **`FIX-035`** | `GAP-031` | P1 | **CB-3 DONE → Vendor/Legal** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Built DPDP biometric consent modal (never preselected), consent persistence/withdrawal API (`/api/v1/me/privacy/biometric-consent`), `403 BIOMETRIC_CONSENT_REQUIRED` enrollment gate, and non-biometric fallback card (`/me/attendance`, `/me/attendance/regularizations`, `/hr/attendance/kiosk`). **Phase B (External/Legal/Infra):** Commercial ISO/IEC 30107-3 PAD provider, 100–200 volunteer FAR/FRR calibration, legal DPDP sign-off & private VPC/mTLS deploy. | Phase A: Complete. Phase B: PAD + DPDP + VPC approvals. |
| **`FIX-042`** | `GAP-042` | P1 | **CB-3 DONE (Optional Tail)** | **COMPLETED 2026-12-29:** Hardened paginated `EmployeeCombobox` (`status=active`, keyboard nav, error/retry, hydration, 6-lang i18n) rolled out across 15 CMS screens (`19` selectors across HR, Leave, Shift/Attendance, Asset, Expense, Org & Lifecycle); 10 long-tail Performance/Lifecycle forms optional. | Complete. |
| **`FIX-047`** | `GAP-037` | P1 | **CB-3 DONE (Optional Tail)** | **COMPLETED 2026-12-29:** Built scalable 6-language registry (`en`, `ta`, `hi`, `ml`, `te`, `kn`) with separated locale files (`152` CMS + `37` Mobile keys at `100%` key parity), dynamic `IndianLocaleSwitcher`, 25 sidebar routes & secondary screens wired; long-tail body copy optional. | Complete. |
| **`FIX-048`** | `GAP-038` | P1 | **External Vendor Only** | Provision customer TRAI DLT sender ID/template IDs and live MSG91/Fast2SMS/Twilio credentials (carrier adapter already wired in `messaging-gateway.service.ts`). | Paid SMS creds & TRAI DLT registration. |
| **`FIX-052`** | `GAP-040c` | P1 | **External Vendor Only** | Authorize live QuickBooks/Xero/Zoho Books OAuth apps, TallyPrime endpoint, and Naukri/LinkedIn partner sandbox credentials (XML feed & adapters already built). | Partner OAuth apps & ERP URLs. |

---

### Wave 4 — Enterprise Features & Architecture (2 Items + Optional Backlog)
**Goal:** Eliminate legacy client calls safely via zero-downtime migration before any router/page deletion, and optionally normalize multi-role storage.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-071`** | `GAP-063` | P2 | **CB-4 DONE → Telemetry Gate** | **Phase A (Code-Only — COMPLETED 2026-12-29):** Added canonical backend parity routes & migrated all **9 active CMS callers** off legacy `/api/payroll` (`5`), `/api/payroll/suite` (`1`), `/api/assets` (`1`), and `/api/training` (`2`) while preserving all legacy routers, pages & `PaydeskPayrollService.runAutopilotTickForAllTenants()`. **Phase B (Separate Approval PR):** After confirming 0 legacy deprecation header hits in prod logs, remove duplicate routers, unmounted `google-leads.routes.ts`, and verified dead pages. | Phase A: Complete. Phase B: Telemetry proof + separate deletion approval. |
| **`FIX-066`** | `GAP-058` | P2 | **Optional DB Migration** | Optionally execute `server/prisma/migrations/staged_fix066_multi_role_proposal.sql` to widen `user_role_assignments` unique index natively (app-level multi-role bridge already works today). | Separate future production DB approval (non-blocking). |
| *Optional* | `07_AUDIT` | P3 | **Optional Enterprise Pack** | Future additive Employee schema pack for 9 secondary fields from `07_EMPLOYEE_FIELD_LEVEL_AUDIT.md` (`middleName`, `displayName`, `nationality`, `personalEmail`, `alternatePhone`, `epsEligible`, `gratuityEligible`, `paymentMode`, `bankAccountType`) + `StatutoryNominee`. | Product prioritization & separate migration approval. |

---

### Wave 5 — Final QA, Performance & Product Hardening (3 Items — CB-5 COMPLETED 2026-12-29)
**Goal:** Achieve enterprise-grade E2E/UI/Mobile test coverage, eliminate all remaining unbounded route queries, and unify workspace Zod versions.

| FIX ID | GAP ID | Priority | Track | Concrete Scope | Gate / Prerequisite |
|---|---|---|---|---|---|
| **`FIX-073`** | `GAP-066` | P2 | **CB-5 DONE → Staging E2E Env-Dependent** | **COMPLETED (Code-Only 2026-12-29):** Added 5 Playwright core journey specs (`12/12` passed live in Chromium `local-mock` mode), `CMS/vitest.config.ts` + 4 CMS React/RHF form suites (`7/7` CMS Vitest files, `33/33` passed), and `mobile-app` `npm test` + 4 Mobile unit suites (`8/8` CB-5 passed; `89/90` total). | Live staging DB E2E (`E2E_STAGING_URL`) optional when staging infra is provisioned. |
| **`FIX-069`** | `GAP-061` | P2 | **CB-5 COMPLETE & VERIFIED** | **COMPLETED (2026-12-29):** All `1,105` route `.findMany()` calls across `125` route files governed (`758` explicitly bounded via `server/src/lib/pagination.ts` + `347` documented `@bounded-exception:` complete-dataset queries = **`0` unguarded route queries**) and `security-ci-scanners.ts` hardened. | Complete. |
| **`FIX-046`** | `GAP-041` | P1 | **CB-5 COMPLETE & VERIFIED** | **COMPLETED (2026-12-29):** Aligned root `package.json`, `server/package.json`, `CMS/package.json`, and all 3 npm lockfiles to single deduplicated `zod@^3.25.76` (`npm ls zod` exit `0`, live `zodResolver` verified, `6/6` schema regression tests passed). | Complete. |
