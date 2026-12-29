# MasterHRMS — Exact Report on All 52 `Partially Completed` Items

**Generated:** 2026-12-29  
**Source of Truth:** [MASTER_FIX_TRACKING_SHEET.csv](./MASTER_FIX_TRACKING_SHEET.csv) (`90` total rows: **38 Completed**, **52 Partially Completed**, **0 Not Started**)

---

## Executive Summary — Why 52 Items Are `Partially Completed`

None of these 52 items are untouched. Every single item has verified code, schemas, tests, or runbooks already implemented (`21/21` Vitest suites = `94/94` passing; `typecheck:server = 0 errors`; `cms:typecheck = 0 errors`). They are kept honestly as **`Partially Completed`** for four exact, non-overlapping reasons:

| Category | Count | Share of 52 | Core Reason Not Marked `Completed` |
|---|---:|---:|---|
| **A. External Vendor Creds, Prod Secrets, Infra or Compliance Workstation Gates** | **11** | 21.2% | Code & fail-closed adapters are ready, but live verification requires external API keys, paid vendor selection, compliance workstation, managed Redis, or explicit production approval. |
| **B. Additive Database Migrations Pending Approval** | **7** | 13.5% | Core engines/validators/UIs are built, but remaining tables/columns require separate additive Prisma/Supabase migration approval. |
| **C. Pure Internal Code / UI Wiring Remaining (No External Blockers)** | **24** | 46.2% | Primary bug/API/DB table is fixed, while secondary UI screens, remaining workflow hooks, or secondary sub-items in the same ticket remain to be wired. |
| **D. Large Codebase-Wide Incremental Rollouts & Refactors** | **10** | 19.2% | Reusable primitives/helpers/scanners/plans are live, while sweeping 30–300+ legacy files/forms across CMS/Server/Mobile is intentionally phased. |
| **TOTAL** | **52** | **100.0%** | **0 `Not Started` remaining across all 90 audit items** |

---

## Category A — External Vendor Creds, Prod Approvals, Infra & Workstation Gates (11 Items)

| # | Fix ID | Pri | Wave | What Is Already Done | Exact Reason It Is Still `Partially Completed` (Remaining Work / Blocker) |
|---:|---|---|---|---|---|
| 1 | **FIX-017** | P0 | Wave 1 | Phase 1–3 LIVE on prod (5/5 backfilled, 100% parity); Phase 4 key-ring rotation, `--check-config`, `PII_BLIND_INDEX_KEY`, and dual-write across all 6 secondary employee write paths verified. | **Production Approval Blocker:** Needs explicit approval to rotate away from chat-shared key, configure hosting env vars, verify DB backup/staging restore, and run `--rotate --apply`. Plaintext columns intentionally NOT dropped yet. |
| 2 | **FIX-019** | P0 | Wave 1 | Dummy data removed; `TdsCalculatorService` wired for FY 2025-26/2026-27; real `pypdf 7.4.2` Part A ZIP + Part B PAN-matched PDF merge + Zip-Slip protection verified. | **External Assets & Compliance Workstation Blocker:** Needs genuine authorized TRACES Part A ZIP & Part B PDFs for final compliance test, plus running GUI-only official Protean `TDS_FVU_STANDALONE.jar` on an authorized compliance workstation. |
| 3 | **FIX-035** | P1 | Wave 2 | Dockerized YuNet (MIT) + SFace (Apache-2.0) ONNX inference verified locally (`Python 6/6`, `Vitest 49/49`, read-only hardened Compose), fail-closed `/v1/liveness`, PAD/DPDP/calibration runbooks complete. | **4 Production Blockers:** (1) Commercial ISO/IEC 30107-3 PAD liveness provider selection; (2) 100–200 consented volunteer FAR/FRR threshold calibration study; (3) DPDP Rules 2025 consent UI & non-biometric fallback; (4) Private VPC/mTLS deploy & executive approval. |
| 4 | **FIX-041** | P1 | Wave 2 | Added `GET /api/auth/signup-status`, `SELF_SERVICE_SIGNUP_ENABLED` feature gate (strictly OFF by default), and mandatory Terms/Privacy consent check on `POST /register`. | **Product Activation & UI Blocker:** Public self-serve signup requires product sign-off to enable + building full public `/register` business-email OTP + Cloudflare Turnstile trial provisioning UI. |
| 5 | **FIX-048** | P1 | Wave 3 | Built real `fetch` HTTP SMS adapters with timeout/retry for MSG91 (enforcing mandatory India TRAI DLT `template_id`), Fast2SMS & Twilio; blocked `mock-sandbox` in production. | **External Credentials Blocker:** Requires customer India TRAI DLT registration + live MSG91/Fast2SMS/Twilio API credentials for end-to-end carrier delivery verification. |
| 6 | **FIX-049** | P1 | Wave 3 | Built `EsignEspAdapter`, `LeegalityEsignAdapter`, `DigioEsignAdapter`, and fail-closed `UnconfiguredFailClosedEsignAdapter`. | **External Vendor Blocker + UI Hook:** Requires paid CCA-licensed Aadhaar eSign ESP account credentials (Leegality/Digio) + wiring envelope creation into Offer/Exit UI workflows. |
| 7 | **FIX-050** | P1 | Wave 3 | Mounted scope-enforced `authenticateApiKey(requiredScope)` with `X-RateLimit` headers on 5 versioned read endpoints (`/employees`, `/attendance`, `/leave`, `/org`, `/payroll/runs`). | **Infra & Scope Gap:** Needs Redis-backed distributed API rate limits (see `FIX-068`) plus write-scope endpoints (`employees:write`, etc.). |
| 8 | **FIX-051** | P1 | Wave 3 | Built SAML 2.0 SP Metadata XML (`GET /saml/metadata.xml`), AuthnRequest redirect builder, and fail-closed ACS endpoint (`POST /saml/acs`). | **Package & IdP Verification Blocker:** Requires installing cryptographic XMLDSig verifier (`@node-saml/node-saml`) and verifying live round-trip SSO against an Okta or Azure AD developer tenant. |
| 9 | **FIX-052** | P1 | Wave 3 | Mounted `GET /job-board-feed.xml` (Indeed/LinkedIn/Naukri XML) and built fail-closed TallyPrime HTTP XML + Zoho Books/QuickBooks/Xero journal push adapters. | **Partner OAuth / ERP Credentials Blocker:** Requires customer Tally server URL / cloud ERP OAuth credentials (Zoho Books/QBO/Xero) and job-board sandbox validation. |
| 10 | **FIX-068** | P2 | Wave 4 | Built `UpstashRedisRestSecurityStore`, `BoundedMemorySecurityStore`, and constant-time `verifyExternalCronSecret()`. | **Production Infrastructure Blocker:** Requires provisioning a managed Redis instance in production hosting (`UPSTASH_REDIS_REST_URL`) and migrating all existing in-memory rate limiters onto it. |
| 11 | **FIX-072** | P2 | Wave 4 | Built `dispatchRazorpayXPayout()` enforcing Maker-Checker SoD, mandatory idempotency key, fail-closed creds, and constant-time HMAC-SHA256 webhook verification. | **Banking Partner Credentials Blocker:** Requires live corporate RazorpayX / Connected Banking H2H API credentials and webhook secret for live payout testing. |

---

## Category B — Additive Database Migrations Pending Approval (7 Items)

| # | Fix ID | Pri | Wave | What Is Already Done | Exact Reason It Is Still `Partially Completed` (Remaining Schema / Code) |
|---:|---|---|---|---|---|
| 12 | **FIX-025** | P1 | Wave 2 | Full tenant-scoped CRUD API + UI sub-tabs under `/hr/organization` for Legal Entities (`Establishment`), Positions (`WorkforcePosition`), and Cost Centers (`CostCenter`). | Needs additive migration approval for `PayrollRun.establishmentId` & `Employee.workforcePositionId` foreign keys. |
| 13 | **FIX-028** | P1 | Wave 2 | Full Payment of Bonus Act, 1965 statutory engine (Sec 2(13), Sec 12, Sec 8, 8.33%–20%, allocable surplus, set-on/set-off, Forms A–D) built & unit-tested. | Needs additive `BonusActPolicy` & `AnnualBonusRun` Prisma tables + CRUD routes and HR UI screen. |
| 14 | **FIX-031** | P1 | Wave 2 | 5 of 6 core cron jobs live (`leave.periodic_accrual`, `leave.year_end_rollover`, `attendance.missing_punch_alert`, `lms.cert_expiry`, `helpdesk.sla_escalation`) + 6th scheduler slot registered. | 6th job (`reports.scheduled_dispatch`) needs an additive `ScheduledReport` persistence/schedule table (or wiring schedule columns on `report_definitions` + email dispatch). |
| 15 | **FIX-039** | P1 | Wave 2 | Document upload security fully hardened (`POST /api/documents` blocks dangerous extensions, enforces MIME allowlist, 10MB cap & magic-byte validation). | Needs additive `EmployeeEducation` & `EmployeeExperience` Prisma models (12 fields), CRUD endpoints, and Employee Profile UI tabs. |
| 16 | **FIX-053** | P2 | Wave 4 | Canonical `server/src/lib/working-days.ts` helper supporting CSV/array parsing and 2nd/4th Saturday-off rules built & wired into Attendance Matrix. | Needs additive `ShiftRotationPattern` Prisma model + generator cron, plus wiring `working-days.ts` into `biometric-reconcile.cron.ts` & tenant settings UI. |
| 17 | **FIX-058** | P2 | Wave 4 | KRA weightage 100% validation engine (`server/src/lib/kra-weightage.ts`) built & tested. | Needs additive `KraTemplate` Prisma model linked to Designation/Department + `pending_manager_approval` workflow state for 360° peer nominations. |
| 18 | **FIX-062** | P2 | Wave 4 | ATS rehire-eligibility warning helper built & tested. | Needs additive `Employee.noticePeriodDays` column, sequential Manager → HR resignation approval state machine, and ATS rehire warning UI banner. |

---

## Category C — Internal Code / UI Wiring Remaining — Zero External Blockers (24 Items)

*(These can be closed straight to `Completed` in pure engineering sprints without waiting on external vendors or DB approvals.)*

| # | Fix ID | Pri | Wave | What Is Already Done | Exact Remaining Work |
|---:|---|---|---|---|---|
| 19 | **FIX-030** | P1 | Wave 2 | `approvals-tab.tsx` directly manages real `WorkflowDefinition` + `WorkflowStep` via `/hr/workflows` (removed fake defaults). | Wire transactional outbox consumer to sync final approval/rejection back to `LeaveRequest`, `ExpenseClaim`, and `Resignation`. |
| 20 | **FIX-044** | P1 | Wave 3 | Added required Category `code` field to `/expense-category` modal; verified mobile passes `category`. | Wire backend OCR receipt upload endpoint to CMS `/expenses` claim modal & R2 file URL upload in mobile `submit-claim.tsx`. |
| 21 | **FIX-045** | P1 | Wave 3 | Removed fake `96.4%` fallbacks in Attendance Report & Helpdesk Dashboard; fixed case-insensitive statuses & Activity Log details modal. | Verify/fix HR Dashboard `dateRange` chart data shape & `realtime-notification-drawer.tsx` `.alerts`/`.data` field contract. |
| 22 | **FIX-054** | P2 | Wave 4 | Approved DB columns live on `attendance_policies` (`enforcement_mode`, `geofence_required`, `ip_restriction_required`, `qr_required`) & duplicate PUT/DELETE handlers removed. | Wire strict `WARN` vs `BLOCK` runtime geofence/IP/QR enforcement inside `attendance.service.ts` clock-in flow. |
| 23 | **FIX-055** | P2 | Wave 4 | Implemented `validateLeaveClubbing`, `validateOptionalHolidayQuota`, and `filterHolidaysForEmployeeState` in `leave-policy-guards.ts`. | Wire all 3 guard functions into `LeaveService.applyLeave` & persist restricted holiday annual quotas. |
| 24 | **FIX-056** | P2 | Wave 4 | Approved DB migration live (`departments.parent_id`/`head_employee_id`, `designations.job_grade_id`/`notice_period_days`, `job_grades` table) + `/api/hr/wave4/job-grades` CRUD API. | Wire Job Grades UI tab, parent/head pickers in Department form, and nested hierarchy rendering in Org Tree. |
| 25 | **FIX-057** | P2 | Wave 4 | Built `ats-helpers.service.ts` (`normalizeAtsStage`, `parseResumePlainText`, `buildIndianOfferCtcBreakup`). | Wire `pdf-parse`/DOCX resume extraction route, Manpower Requisition approval UI, and Offer CTC PDF merge wizard. |
| 26 | **FIX-059** | P2 | Wave 4 | Replaced hardcoded mock charts in `learning-analytics/page.tsx` with live `enrollments` DB aggregation. | Implement sandboxed SCORM `.zip` SCO extraction to isolated R2 bucket & real PDFKit/jsPDF analytics export. |
| 27 | **FIX-060** | P2 | Wave 4 | Replaced literal `[ QR CODE ]` on `/a/[tag]` with real scannable `QRCode.toDataURL()`. | Build Asset Transfer history, F&F recovery deduction linkage, and WDV depreciation calculation. |
| 28 | **FIX-061** | P2 | Wave 4 | Approved DB migration live (SLA/CSAT columns on `helpdesk_tickets`, `helpdesk_escalation_rules` table) + escalation & CSAT APIs. | Build employee CSAT rating modal in UI and execute `helpdesk_escalation_rules` inside `helpdesk.sla_escalation` cron. |
| 29 | **FIX-063** | P2 | Wave 4 | Approved `report_definitions` table live, CRUD API built, cron hooked, and duplicate `GET /:reportId` route removed. | Build visual column/filter picker UI in Custom Report Builder & email PDF/CSV attachment delivery. |
| 30 | **FIX-064** | P2 | Wave 4 | Implemented `retro-arrears-calculator.service.ts` (month-by-month earning delta + EPF/ESI across locked months). | Hook calculator into backdated salary revision route & persist rows into `PayrollArrearEntry`. |
| 31 | **FIX-065** | P2 | Wave 4 | Approved canonical `role_templates` table live + `GET /api/hr/wave4/role-templates` API. | Seed default canonical role templates and re-point `/super/roles` UI from `CmsPage` JSON to `role_templates`. |
| 32 | **FIX-066** | P2 | Wave 4 | Hardened `POST /workspace/users` against privilege escalation + weak passwords; preserved `templateKey` & scope on role clone. | Add multi-role user assignment junction table + Payroll Admin / Recruiter / Department Head default templates. |
| 33 | **FIX-067** | P2 | Wave 4 | Fixed JSON-LD `<script>` breakout XSS across all 10 marketing pages with `safeJsonLd()`. | Build employee self-service DSAR endpoints (`/api/v1/me/privacy/export` & erasure request workflow). |
| 34 | **FIX-075** | P2 | Wave 4 | Wired immediate `DeviceSession` revocation upon employee termination inside `EmployeeService.updateEmployee()`. | Sync remaining dropped fields (`state`, `contractEndDate`, `employmentCategory`, `User.email`, `position`) & enforce seat limit on reactivation. |
| 35 | **FIX-076** | P2 | Wave 4 | Fixed `offerCreate` premature draft email & wrong `fullName`/`annualCtc` properties in `hr-email-auto-trigger.middleware.ts`. | Wire the remaining 19 Candidate-to-Employee lifecycle email/in-app notification triggers via `EmailOutboxService`. |
| 36 | **FIX-077** | P2 | Wave 4 | Enforced preboarding BGV/document completion gates (`409 PREBOARDING_GATES_INCOMPLETE`) & restricted `forceConversion` + reason + audit log. | Enforce `isApproved` check on job posting publish & `status === 'sent' && !expired` on `POST /offers/:id/accept`. |
| 37 | **FIX-078** | P2 | Wave 4 | Fixed Employee Create Wizard to include global departments (`branchId === null`). | Remove false `*` on Step 5 optional upload, add Branch → Dept → Desig cascade to Edit Wizard, and separate `personalEmail` from login email on Employee 360. |
| 38 | **FIX-081** | P3 | Wave 5 | Rendered missing `Half-Day Allowed` (`halfDayAllowed`) & `Sandwich Rule` (`sandwichRule`) `<Switch>` toggles on Leave Types page. | Wire `useFormDraft` autosave on onboarding pages & add `incorporationDate` + FY start-month inputs to Company Profile. |
| 39 | **FIX-082** | P3 | Wave 5 | Removed hardcoded `tenentadmin@masterhrms.com` typo hack & aligned OTP resend countdown (`60s` → `30s`) in `UnifiedAuthPage.tsx`. | Add country dial-code picker on `personal-profile/page.tsx` & wire `rememberMe` checkbox to session cookie TTL. |
| 40 | **FIX-084** | P3 | Wave 5 | Fixed unrelated shift-swap fallback privacy leak on `/me/attendance/shift-swaps` & aligned mobile ticket categories with server `defaultAgentMap`. | Format attendance regularization timestamp with explicit ISO-8601 timezone offset in `mobile-app/services/hrms-api.ts`. |
| 41 | **FIX-089** | P3 | Wave 5 | Wired tenant `isWorkingDay()` into Attendance Matrix & fixed TN PT half-yearly closing-month reconciliation (exact ₹1,250 / ₹2,500). | Expose `latitude`, `longitude`, and `geofenceRadius` inputs on Branch edit UI form. |
| 42 | **FIX-090** | P3 | Wave 5 | Seeded default Headquarters (`HQ`) `Branch` on tenant onboarding & mounted `CompanyProfileSettings` as real `company-profile` tab in `/hr/settings`. | Wire editable workspace slug input in `TenantOnboardingExperience.tsx` to `POST /api/workspace/rename`. |

---

## Category D — Large Codebase-Wide Incremental Rollouts & Refactors (10 Items)

| # | Fix ID | Pri | Wave | What Is Already Done | Exact Reason It Is Still `Partially Completed` (Scale of Remaining Rollout) |
|---:|---|---|---|---|---|
| 43 | **FIX-022** | P1 | Wave 2 | Removed `rawPrisma \|\| proxiedPrisma` bypasses from 4 high-risk tenant routes + added CI audit scanner script & phased refactor plan. | Remaining ~36 route/service files still bypass `proxiedPrisma` and need staged per-module refactoring + regression verification. |
| 44 | **FIX-042** | P1 | Wave 3 | Enforced `min-h-11` (44px) & `text-base` (16px) across `input.tsx`, `select.tsx`, `button.tsx` + created async searchable `EmployeeCombobox`. | Needs incremental swap across legacy forms (replacing plain `<Select>` employee pickers with `EmployeeCombobox` & adopting `<FormField>`). |
| 45 | **FIX-043** | P1 | Wave 3 | Promoted Legal Entities, Exit & Offboarding, and Expenses into `hr-sidebar.ts` and `employee-sidebar.ts`. | Needs Tenant Top-Bar Suite Switcher separating the 194-link monolithic ERP/POS/CRM/HRMS Tenant sidebar. |
| 46 | **FIX-046** | P1 | Wave 3 | Enforced UIDAI `[2-9]` + Verhoeff Aadhaar checksum, numeric 9–18 bank account regex, salary cap (`<10^10`), and DOB 18+ in Create Wizard. | Needs workspace Zod version alignment (`v3` vs `v4`), `.strict()` rollout across bulk CSV import & remaining routes, and `confirmBankAccount` UI field. |
| 47 | **FIX-047** | P1 | Wave 3 | Added Tamil (`ta`) to `DEFAULT_LANGUAGES` + built-in Tamil & Hindi HR/ESS/Kiosk/Payslip dictionaries (`language.service.ts` & `indian-locales.ts`). | Needs page-by-page string translation wrapping across all CMS ESS/Kiosk views, payslip templates, and Expo Mobile screens. |
| 48 | **FIX-069** | P2 | Wave 4 | Added `take` caps (default 200 / max 500) to unbounded `/regularizations`, `/shifts/swaps`, and `/timesheets` endpoints. | Needs `parsePaginationParams` rollout across the remaining ~1,000+ `findMany()` calls and `/me/leave` UI pagination. |
| 49 | **FIX-070** | P2 | Wave 4 | Added backward-compatible `variant?: "drawer" | "modal"` prop to `DialogContent` in `dialog.tsx`. | Needs incremental migration of confirmation modals across pages to `variant="modal"` and CTA color cleanup. |
| 50 | **FIX-071** | P2 | Wave 4 | Verified `google-leads.routes.ts` has 0 mounts in `server/src/index.ts` and authored zero-downtime consolidation roadmap (`FIX-071_ARCHITECTURE_CONSOLIDATION_PLAN.md`). | Physical deletion/consolidation of duplicate legacy engines (Payroll, LMS, FBP, Assets) & 27 dead pages deferred to a dedicated cleanup sprint. |
| 51 | **FIX-079** | P3 | Wave 5 | Fixed `button.tsx` `duration-700` → `duration-150` lag and built tenant-format-aware `DatePickerInput` component. | Needs incremental replacement of 309 raw `<input type="date">` across forms plus removing unused idle CSS animations & dead `react-day-picker` package. |
| 52 | **FIX-088** | P3 | Wave 5 | Exported backward-compatible `DEPRECATED_PERMISSION_ALIASES` & `normalizeCanonicalPermissionCode()` in `permission-matcher.ts`. | Needs gradual route-by-route migration off legacy colon/2-part permission literals without breaking existing tenant `RolePermission` rows. |
