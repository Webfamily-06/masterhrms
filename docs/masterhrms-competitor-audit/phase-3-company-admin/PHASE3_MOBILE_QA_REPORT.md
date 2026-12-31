# PHASE 3 — MOBILE COMPANY ADMIN QA REPORT (`CA-22`)

**Date:** 31 December 2026  
**Scope:** MasterHRMS Expo / React Native Mobile Application (`mobile-app/`) — Company Admin & HR shared backend integration (`CA-22`)  
**Architecture Rule Compliance:** Zero duplicated business logic; mobile consumes the exact verified shared backend APIs (`235 / 235` literal endpoints verified mounted in `server/src/index.ts`); Super Admin remains strictly Web-Only (fail-closed).

---

## 1. Mobile Verification Scorecard

| Verification Check | Command | Empirical Result |
|---|---|---|
| **Mobile TypeScript Compile** | `Push-Location mobile-app; npx tsc --noEmit` | **PASS (`0` errors, exit `0`)** |
| **New Phase 3 Mobile CA-22 Suite** | `node --import ./tests/helpers/ts-resolve-hook.mjs --test tests/phase3-ca22-company-admin.test.mjs` | **`11 / 11` PASS (`100%`)** |
| **Full Mobile Test Suite** | `npm --prefix mobile-app test` | **`158 / 160` PASS** (`+11` new passing tests vs Phase 2 baseline `147 / 149`; **`0` regressions**; exact same `2` pre-existing Windows CRLF static checks in untouched Phase 1 files) |
| **Backend API Mount Parity** | Static route-table verification against `server/src/index.ts` | **`235 / 235` literal API calls mounted (`0` missing paths, `0` HTTP method mismatches)** |

---

## 2. Remediated Mobile Findings (`P3-CA22-001` through `P3-CA22-004`)

1. **`P3-CA22-001` [P0] — Root + In-Screen Modal Sheet RBAC Guards & Custom-Role Non-Escalation:**
   - Extended `mobile-app/app/_layout.tsx` route guard to enforce `evaluateMobileRouteAccess` on `/sheets/company-setup`, `/sheets/add-employee`, `/sheets/bank-top-up`, `/sheets/hr-announcement`, and `/talento/attendance-status`.
   - Added fail-closed in-screen RBAC guards (preventing unauthorized queries & rendering `Access Restricted` fallback) in `company-setup.tsx`, `add-employee.tsx`, `bank-top-up.tsx`, `approval-confirm.tsx` (`kind === 'payroll'`), and `talento/attendance-status.tsx`.
   - Added `company_admin` / `companyadmin` / `administrator` to `mobile-app/utils/roles.ts` and `mobile-app/utils/permissions.ts`; hardened `isHrUser()` via `isHrPortalGrantPermission()` so custom non-HR roles with self-service `hrm.*` permissions never escalate to HR Mode.
   - Gated `hrDashQuery` in `app/(tabs)/home/index.tsx` so `recruiter`/`payroll_admin` without dashboard permission do not trigger 403s.
2. **`P3-CA22-002` [P0] — Company Setup Persistence & Company Profile / Admin Role Parity:**
   - `company-setup.tsx`: Step 1 now hydrates from `GET /api/v1/company-profile` and persists to `PUT /api/v1/company-profile`; Step 2 surfaces real `savePayCalendar` errors (removed `.catch(() => null)`); Step 6 persists dual-approval guardrails via `PUT /api/v1/payroll/suite/guardrails`; Steps 3 & 5 honestly link to MasterHRMS Web Portal bulk import / template builders without claiming fake backend writes.
   - `talento/[section].tsx`: Fixed `PUT /api/v1/company-profile` payload to canonical `CompanyProfileSchema` (`legalName`, `tradeName`, validated `email`, `phone`, `registeredAddress`); rewired `manage-admins` to live `GET /api/workspace/roles` instead of inferring admin from free-text `designation`.
3. **`P3-CA22-003` [P1] — Query/Payload Parity, Idempotency & Dynamic Currency:**
   - `paydesk-api.ts`: Aligned `payrollRunId` + `inputType` (`getVariableInputs`), `financialYear` (`getYearEndTaxTrueUp`), and `year` (`getLaborCostReport`), paired with backward-compatible backend acceptance in `paydesk-payroll.routes.ts`.
   - `hrms-api.ts`: Sends `comment` alongside `comments` & `remarks` in `actSharedApproval`, paired with backend `platform-foundation.routes.ts`.
   - `api.ts`: Added `employees` and `addons` to automatic `Idempotency-Key` injection and auto-attached stored `x-tenant-slug` / `x-tenant-id` in `apiRequest`.
   - `add-employee.tsx` & `bank-top-up.tsx`: Aligned `MARITAL_STATUSES` to `['Single', 'Married', 'Divorced', 'Widowed']`, enforced strong 8-char password complexity matching server regex, and resolved currency/country dynamically from workspace/payroll profile.
4. **`P3-CA22-004` [P1] — Eliminated Synthetic Metrics, Gated Cross-Module Payroll/Paywall & Cleaned Calendar Super Admin Ref:**
   - Removed ESS directory fallback & implemented `not_clocked_in` / `clock_out` filters in `talento/attendance-status.tsx`.
   - Removed synthetic `60%/100%` 2FA math in `hr/settings/roles.tsx` and restricted guardrail mutations to `isWorkspaceAdmin(user)`.
   - Gated payroll overlay queries on `canAccessHrModule(user, 'payroll')` and removed hardcoded synthetic splits (`62/16/22%`, `bandMid = base/0.96`, `72/28%`, `72/6/22%`) across `org-chart.tsx`, `hr/employees/[id].tsx`, and `talent-org-panels.tsx`.
   - Restricted Workspace Plan / Pro Trial entry (`profile/index.tsx`) and trial activation (`paywall.tsx`) to Workspace Admins, replacing hardcoded fallback prices with live loading/error states.
   - Removed `'super_admin'` from `ELEVATED_CALENDAR_ROLES` and `CONFLICT_OVERRIDE_ROLES` in `utils/calendar.ts`.

---

## 3. Carried-Forward Mobile External Dependency

- **`P3-DEP-004` (`P2-SA11-006`):** `mobile-app/app.json` still requires owner-supplied `extra.eas.projectId` for standalone EAS iOS/Android Expo Push token issuance (preserved honestly as `EXTERNAL_DEPENDENCY`).
