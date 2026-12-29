# MASTERHRMS — Batch CB-3 Phase 0 Baseline Discovery Report

**Discovery Date:** 2026-12-29  
**Batch Scope:** `FIX-041`, `FIX-035`, `FIX-042`, `FIX-047` (Strictly Code-Only — Zero DB Migrations, Zero Paid Vendor Activation)

---

## 1. FIX-041 (`GAP-017` / `GAP-032`) — Feature-Gated Public Registration Wizard

### Existing Implementation Found
- **CMS:** `CMS/src/app/register/page.tsx` is currently a 5-line `redirect('/login')` stub.
- **CMS Reusable Security Component:** `CMS/src/components/security/turnstile-widget.tsx` (`TurnstileWidget`) already implements explicit Cloudflare Turnstile rendering, `action` binding, expiry auto-refresh, and stable callback refs.
- **Server Auth Routes:** `server/src/routes/auth.routes.ts` lines 435–466 already define:
  - `isSelfServiceSignupEnabled()` reading `process.env.SELF_SERVICE_SIGNUP_ENABLED === "true"` (**OFF by default**).
  - `GET /api/auth/signup-status` returning `{ enabled, mode }`.
  - Stub `POST /api/auth/register` checking `SELF_SERVICE_SIGNUP_ENABLED` and `acceptedTerms`/`acceptedPrivacy`, returning `501 SIGNUP_PROVISIONING_STAGED`.
- **Server Security Services:**
  - `server/src/services/turnstile.service.ts` (`TurnstileService.verify`, `getTurnstileConfig`) and `server/src/middleware/turnstile.middleware.ts` (`requireTurnstile`) already enforce Siteverify, action matching, hostname matching, replay protection, and mandatory fail-closed behavior in production.
  - `server/src/lib/otp.ts`, `server/src/lib/email.ts` (`sendEmailVerificationEmail`), `server/src/lib/password-policy.ts` (`STRONG_PASSWORD_REGEX`), and `server/src/lib/security-cache.ts` (`createBoundedSecurityCache`) are production-ready and tested.

### Current Gaps
1. No public 5-step SaaS registration wizard UI on `/register`.
2. No pre-registration public Email OTP request/verify endpoints enforcing cooldown, expiry, 5-attempt lockout, anti-enumeration, and signed single-use verification token before `POST /api/auth/register`.
3. `POST /api/auth/register` does not enforce `requireTurnstile("public_register")`, strong password validation, verified OTP proof, or duplicate company/admin email checking.
4. `GET /api/auth/signup-status` does not surface non-secret Turnstile/SMTP configuration readiness so the UI can show an honest fail-closed notice when credentials are absent.

### External Blockers (Remain Gated After CB-3)
- Production `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`, production SMTP credentials, and explicit product sign-off to flip `SELF_SERVICE_SIGNUP_ENABLED=true`.

---

## 2. FIX-035 (`GAP-031` / `GAP-028`) — DPDP Biometric Consent UI & Non-Biometric Fallback

### Existing Implementation Found
- **Server Smart Attendance:** `server/src/routes/smart-attendance.routes.ts` mounts `/api/me/smart-attendance/*` (`GET /my-status`, `POST /enroll-face`, `POST /punch`, `POST /offline-sync`, field visits) and `/api/hr/smart-attendance/*` (`GET /overview`, kiosks, `POST /employees/:employeeId/enroll-face`).
- **Server DPDP Persistence Pattern:** `server/src/services/privacy/employee-dsar.service.ts` (mounted in `server/src/routes/employee-self-service.routes.ts` under `/privacy/*`) already stores employee privacy requests cleanly in existing `Setting` (`scope: "TENANT"`, `scopeId: tenantId`) + `AuditService.logMutation` without new DB tables.
- **Supported Non-Biometric Attendance Flows Already Live:**
  1. Standard Web Check-In / Check-Out (`/me/attendance` → `POST /api/v1/me/attendance/check-in` & `/check-out`).
  2. Supervisor-Approved Attendance Regularization (`/me/attendance/regularizations`).
  3. Shop-Floor Kiosk Employee Code + PIN Mode (`/hr/attendance/kiosk`, when kiosk `requireSelfie: false`).
- **CMS Biometric UI:** `CMS/src/app/(workspace)/me/attendance/smart/page.tsx` and `CMS/src/app/(workspace)/hr/attendance/smart/page.tsx`.

### Current Gaps
1. No DPDP biometric consent persistence API (`/api/v1/me/privacy/biometric-consent` + withdrawal + HR read-only consent status without biometric payloads).
2. `POST /me/smart-attendance/enroll-face` does not enforce prior explicit DPDP consent (`403 BIOMETRIC_CONSENT_REQUIRED`).
3. `/me/attendance/smart` has no explicit, non-preselected DPDP biometric consent modal and no clear non-biometric fallback card for employees who decline or withdraw consent.
4. Existing `Setting` table persistence supports full structured consent metadata (`employeeId`, `tenantId`, `purpose`, `status`, `policyVersion`, `consentedAt`, `declinedAt`, `withdrawnAt`, `actorUserId`, `preferredFallbackMethod`, `history[]`) with zero DB migrations; dedicated SQL table indexing for multi-million-row analytics remains an optional future schema task if ever needed.

### External Blockers (Remain Gated After CB-3)
- Commercial ISO/IEC 30107-3 PAD provider, 100–200 volunteer FAR/FRR calibration, formal legal DPDP sign-off, and private VPC/mTLS deployment of `services/face-recognition/`.

---

## 3. FIX-042 (`GAP-042`) — `EmployeeCombobox` Secondary Form Rollout

### Existing Implementation Found
- **Component:** `CMS/src/components/ui/employee-combobox.tsx` (currently queries `GET /hr/employees?limit=30&search=...`).
- **Current Adoption:** Only **1** workspace page (`CMS/src/app/(workspace)/hr/organization/departments/page.tsx`).
- **Backend Search API:** `GET /api/v1/hr/employees` (`server/src/routes/hr-employees.routes.ts` → `EmployeeService.listEmployees`) enforces `requireAuth`, `resolveTenantContext`, `resolveUserSecurityContext` (`SELF`/`TEAM`/`DEPT`/`BRANCH`/`ALL`), server-side `search`, `status`, `page`, and bounded `limit`.

### Gaps in `EmployeeCombobox` & Discovered Secondary Selectors (`24` Files Scanned)
- `EmployeeCombobox` lacks server-side `"Load more"` pagination, explicit API error state + retry, keyboard ArrowUp/ArrowDown/Escape support, active-only default filtering (`status=active`), and selected-label hydration for edit mode when the selected employee isn't on page 1.
- **24 secondary CMS screens** contain flat `employees.map(...)` dropdowns:
  - **Leave (3):** `hr/leave/applications/page.tsx`, `hr/leave/balances/page.tsx`, `hr/leave/encashment-compoff/page.tsx`
  - **Shift & Attendance (6):** `hr/attendance/overtime/page.tsx`, `hr/attendance/regularizations/page.tsx`, `hr/attendance/shift-swaps/page.tsx`, `hr/attendance/wfh/page.tsx`, `hr/attendance/smart/page.tsx`, `hr/attendance/timesheets/page.tsx`
  - **Asset (1):** `hr/assets/_tabs/inventory-tab.tsx`
  - **Expense (1):** `expenses/page.tsx` (2 selectors)
  - **HR Organization & Lifecycle (8):** `hr/organization/manager-changes/page.tsx`, `hr/lifecycle/promotions/page.tsx`, `hr/lifecycle/transfers/page.tsx`, `hr/lifecycle/resignations/page.tsx`, `hr/lifecycle/terminations/page.tsx`, `hr/lifecycle/complaints/page.tsx`, `hr/lifecycle/trips/page.tsx`, `hr/lifecycle/warnings/page.tsx`
  - **Performance (5):** `hr/performance/feedback/page.tsx`, `hr/performance/goals/page.tsx`, `hr/performance/pip/page.tsx`, `hr/performance/reviews/page.tsx`, `hr/performance/reviews/schedule/page.tsx`

---

## 4. FIX-047 (`GAP-037`) — Scalable 6-Language Localization System

### Existing Implementation Found
- **CMS:** `CMS/src/lib/i18n/indian-locales.ts` (monolithic file with **3** languages: `en`, `ta`, `hi`; **40** keys each) and `CMS/src/components/layout/IndianLocaleSwitcher.tsx` (3-button pill group).
- **Current CMS Adoption (4 screens/shells):** `WorkspaceShell.tsx`, `dreams-sidebar.tsx`, `hr/attendance/kiosk/page.tsx`, `me/payroll/payslips/page.tsx`.
- **Mobile:** `mobile-app/utils/i18n.ts` (**3** languages: `en`, `ta`, `hi`; **16** keys each) used in `mobile-app/app/(tabs)/_layout.tsx`.

### Current Gaps
1. Missing Malayalam (`ml`), Telugu (`te`), and Kannada (`kn`) across both CMS and Mobile.
2. Monolithic `INDIAN_LOCALES` object lacks separated per-language resource files and a centralized extensible language registry (`registry.ts`) for frictionless future language additions.
3. `IndianLocaleSwitcher` uses inline buttons that do not scale cleanly to 6+ languages; needs a scalable accessible dropdown/selector driven dynamically from the centralized registry.
4. Only 40 CMS keys & 16 Mobile keys exist; secondary HR, Attendance, Leave, Shift, Asset, Expense, Payroll, Performance, Settings, Consent, and Registration screens contain hardcoded English UI copy.

---

## 5. Proposed Files for Batch CB-3 Modification / Creation

- **FIX-041:** `server/src/services/public-registration.service.ts` *(new)*, `server/src/routes/auth.routes.ts`, `CMS/src/components/auth/PublicRegistrationWizard.tsx` *(new)*, `CMS/src/app/register/page.tsx`.
- **FIX-035:** `server/src/services/privacy/biometric-consent.service.ts` *(new)*, `server/src/routes/employee-self-service.routes.ts`, `server/src/routes/smart-attendance.routes.ts`, `CMS/src/components/privacy/dpdp-biometric-consent-modal.tsx` *(new)*, `CMS/src/app/(workspace)/me/attendance/smart/page.tsx`.
- **FIX-042:** `CMS/src/components/ui/employee-combobox.tsx` + targeted secondary HR/Leave/Shift/Attendance/Asset/Expense forms across 14+ files.
- **FIX-047:** `CMS/src/lib/i18n/registry.ts` *(new)*, `CMS/src/lib/i18n/locales/{en,ta,hi,ml,te,kn,index}.ts` *(new)*, `CMS/src/lib/i18n/indian-locales.ts`, `CMS/src/components/layout/IndianLocaleSwitcher.tsx`, `mobile-app/utils/locales/{en,ta,hi,ml,te,kn,index}.ts` *(new)*, `mobile-app/utils/i18n.ts`, plus wiring into primary & secondary CMS screens.
- **Tests:** `server/src/tests/cb3-batch.test.ts` *(new)*, `CMS/src/tests/cb3-cms-contracts.test.ts` *(new)*.
