# MasterHRMS — Cross-Platform Common App Flows Forensic Audit (All 99 Flows)

**Audit Date:** 2026-12-11  
**Platforms Audited:** Android (`mobile-app/`), iOS (`mobile-app/`), Web (`CMS/`), Backend (`server/`)  
**Status Legend:** `IMPLEMENTED` | `PARTIALLY_IMPLEMENTED` | `UI_ONLY` | `API_MISSING` | `PLATFORM_MISSING` | `NOT_IMPLEMENTED` | `BLOCKED_BY_CONFIGURATION`

---

## 1. Repository & Shared Architecture Inventory

| Layer | Directory / Key Files | Existing Capabilities | Gaps Identified |
| --- | --- | --- | --- |
| **Backend API** | `server/src/routes/app-config.routes.ts`, `auth.routes.ts`, `billing.routes.ts`, `feedback.routes.ts`, `platform-support.routes.ts`, `global-notifications.routes.ts`, `middleware/maintenance.ts` | Branding/config bootstrap, JWT+PQC+DeviceSession auth & refresh, RBAC roles/permissions, `TenantModule` feature entitlements, subscription lifecycle, maintenance lockout + partial maintenance announcements, offline punch sync | Missing real semantic `version-policy` API (`GET /api/v1/public/version-policy`, `PUT /api/v1/super/version-policy`) and structured `bug-reports` API (`POST/GET /api/v1/common/bug-reports`) with zero-PII diagnostic capture. |
| **Mobile App (Android + iOS)** | `mobile-app/app/index.tsx`, `onboarding.tsx`, `permissions.tsx`, `loading.tsx`, `offline.tsx`, `system-status.tsx`, `_layout.tsx`, `services/api.ts`, `services/permissions.ts`, `components/ui/state-view.tsx`, `components/empty-states/` | Splash, 3-step onboarding, permission wizard, offline punch queue + reconnect sync, 401 token refresh, biometric lock, animated SVG empty states (`99` domain illustrations) | Missing centralized `mobile-app/common-flows/` (semver comparator, Force Update / Min Version Block / Version Deprecated / Store Unavailable, Play Store & App Store adapters, HTTP 400–504 mapper, Bug Report screen/sheet, Bootstrap config-failure/tenant-invalid/role-missing recovery). |
| **Web CMS** | `CMS/src/components/system-states/*`, `error-pages/*`, `subscription/*`, `empty-states/*` (`179` animated SVG illustrations), `lib/api.ts`, `app/(workspace)/layout.tsx`, `app/403`, `404`, `500`, `maintenance`, `offline`, `session-expired` | Rich error views, subscription bars/popups, maintenance banners, animated SVG empty states, offline banner | Missing centralized `CMS/src/common-flows/` (Web version mismatch & stale-asset refresh banner with loop guard, HTTP 400–504 error mapper, Browser Permission Adapter with honest unsupported-state handling, Bug Report modal/page, unified CommonFlowHost). |

---

## 2. Complete 99-Flow Audit Matrix (Baseline 80 + Pending 19)

### Section A — Version & Store (11 Flows: 6 Baseline + 5 Pending)

| # | Flow | Baseline | Pre-Fix Audit Status | Android | iOS | Web | Key Evidence / Gap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Latest Version | Complete | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Partial | `app.json` version `2.0.6`, `app-config` lacked semver policy |
| 2 | Optional Update | Complete | `API_MISSING` | Missing | Missing | Missing | Needs `GET /api/v1/public/version-policy` + dismissible update banner |
| 3 | Release Notes | Complete | `PARTIALLY_IMPLEMENTED` | Missing | Missing | Exists (`/changelog`) | Needs version-policy `releaseNotes` surfaced in update sheet/banner |
| 4 | Rate App | Complete | `PARTIALLY_IMPLEMENTED` | Partial | Partial | N/A | Needs store URL redirect via Version Policy |
| 5 | Native Review Prompt | Complete | `PARTIALLY_IMPLEMENTED` | Partial | Partial | N/A | Native `StoreReview` / store fallback adapter needed |
| 6 | Feedback Form | Complete | `IMPLEMENTED` | Exists | Exists | Exists (`/api/feedback`) | `server/src/routes/feedback.routes.ts` verified |
| 7 | **Force Update** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Missing | `system-status.tsx` hardcoded `masterhrms.com`; needs semver policy + store redirect |
| 8 | **Minimum Version Block** | **PENDING** | `NOT_IMPLEMENTED` | Missing | Missing | Missing | Must implement semver `< minimumSupportedVersion` hard gate |
| 9 | **Version Deprecated** | **PENDING** | `NOT_IMPLEMENTED` | Missing | Missing | Missing | Must implement `deprecatedVersions` / `updateDeadline` warning banner |
| 10 | **Store Unavailable** | **PENDING** | `NOT_IMPLEMENTED` | Missing | Missing | N/A | Must handle `Linking.canOpenURL` failure + HTTPS fallback + unavailable screen |
| 11 | **Bug Report** | **PENDING** | `NOT_IMPLEMENTED` | Missing | Missing | Missing | Must implement zero-PII diagnostic Bug Report UI + `/api/v1/common/bug-reports` |

### Section B — Subscription & Billing (16 Flows: All Baseline)

| # | Flow | Pre-Fix Audit Status | Android | iOS | Web | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 12 | Subscription Active | `IMPLEMENTED` | Yes | Yes | Yes | `billing.routes.ts`, `auth/me` entitlements |
| 13–16 | Renewal / 7-Day / 3-Day / 1-Day Reminder | `IMPLEMENTED` | Partial | Partial | Yes | `subscription-reminder.cron.ts`, `subscription-footer-bar.tsx`, `subscription-warning-popup.tsx`; centralize status resolver on mobile |
| 17 | Plan Expired | `IMPLEMENTED` | Yes | Yes | Yes | `expired-subscription-view.tsx`, `system-status?mode=subscription` |
| 18–19 | Trial Expiring / Trial Expired | `IMPLEMENTED` | Partial | Partial | Yes | `saas-billing.cron.ts` + `subscription-warning-popup.tsx` |
| 20–22 | Payment Pending / Failed / Success | `IMPLEMENTED` | Partial | Partial | Yes | `CMS/src/app/payment/*`, `billing.routes.ts` |
| 23 | Grace Period | `IMPLEMENTED` | Partial | Partial | Yes | `saas-billing.cron.ts`, `subscription-footer-bar.tsx` |
| 24 | Plan Suspended | `IMPLEMENTED` | Yes | Yes | Yes | `suspended-account-view.tsx`, `402` interceptor |
| 25 | Tenant Deactivated | `IMPLEMENTED` | Partial | Partial | Yes | `workspace-policy.service.ts` + add explicit `tenant_inactive` mode |
| 26–27 | Upgrade Plan / Downgrade Plan | `IMPLEMENTED` | Read/Web-link | Read/Web-link | Yes | `billing.routes.ts`, `/super/plans`, tenant billing settings |

### Section C — Network & Sync (12 Flows: All Baseline)

| # | Flow | Pre-Fix Audit Status | Android | iOS | Web | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 28–32 | No Internet / Weak Network / Timeout / Server Unreachable / Connection Restored | `PARTIALLY_IMPLEMENTED` | Yes | Yes | Yes | `NetInfo` (`_layout.tsx`), `offline-banner.tsx`, `offline-view.tsx`; centralize timeout/unreachable/restored toast & banner |
| 33–37 | Offline Mode / Sync Pending / Syncing / Sync Failed / Sync Completed | `IMPLEMENTED` | Yes | Yes | Partial | `mobile-app/app/offline.tsx` + `_layout.tsx` auto-sync on reconnect; add sync state indicator |
| 38–39 | Upload Failed / Download Failed | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Partial | Centralize recoverable retry mapping in `common-flows/errors` |

### Section D — Errors & Maintenance (17 Flows: All Baseline)

| # | Flow | Pre-Fix Audit Status | Android | iOS | Web | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 40–52 | HTTP `400, 401, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504` | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Partial | `401/403/404/500/503` exist; missing unified mapper for `400/408/409/413/422/429/502/504` with safe retry rules |
| 53–56 | Scheduled / Emergency / Partial / Completed Maintenance | `IMPLEMENTED` | Yes | Yes | Yes | `maintenance.ts` (503 lockout) + `global-notifications` (6-stage announcement lifecycle decoupled from lockout) |

### Section E — Authentication & Security (14 Flows: All Baseline)

| # | Flow | Pre-Fix Audit Status | Android | iOS | Web | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 57–70 | Login Failed, Account Locked, Account Disabled, Token Expired, Refresh Failed, Forced Logout, Password Reset, OTP Invalid/Expired, Biometric Failed, Device Revoked, Tenant Context Invalid, Unauthorized Deep Link, Super Admin Mobile Block | `IMPLEMENTED` | Yes | Yes | Yes | `auth.routes.ts`, `login-protection.ts`, `device-session.service.ts`, `api.ts` anti-refresh-loop (`inFlightRefresh` + `_retried`), `auth/biometric-unlock.tsx`, `auth/otp.tsx`, `system-status?mode=super_admin_blocked`, Phase A RBAC deep-link tests (55/55 PASS) |

### Section F — Permissions & Initialization (14 Flows: ALL PENDING)

| # | Flow | Baseline | Pre-Fix Audit Status | Android | iOS | Web | Action Required |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 71 | **Splash** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Exists | Wire initial config + version policy check + failure recovery |
| 72 | **Onboarding** | **PENDING** | `IMPLEMENTED` | Exists | Exists | N/A | Preserve existing 3-step `mobile-app/app/onboarding.tsx`; verify persistence & skip |
| 73 | **Bootstrap** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Partial | Upgrade `loading.tsx` + Web `CommonFlowProvider` to 13-step race-safe orchestrator |
| 74 | **Tenant Resolution** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Exists | Add explicit invalid/inactive/unavailable tenant recovery screen |
| 75 | **Role Loading** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Exists | Guard restricted modules until server roles resolve; handle missing role |
| 76 | **Feature Flag Loading** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Partial | Partial | Partial | Centralize `coreModules` + `activeAddons` + `featureFlags` with safe fallback |
| 77 | **Notification Permission** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Partial | Unify via `common-flows/permissions` + Web `Notification.requestPermission` |
| 78 | **Camera Permission** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Missing | Unify Android/iOS + Web `navigator.mediaDevices` check |
| 79 | **Gallery Permission** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | N/A | Android/iOS `expo-media-library`; Web shows honest file-picker capability message |
| 80 | **Location Permission** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Missing | Android/iOS `expo-location`; Web `navigator.geolocation` permission check |
| 81 | **Microphone Permission** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Missing | Android/iOS `expo-audio`; Web `navigator.mediaDevices` audio check |
| 82 | **Permission Denied** | **PENDING** | `PARTIALLY_IMPLEMENTED` | Exists | Exists | Missing | Dedicated denied / permanently-denied state component across all platforms |
| 83 | **Open Device Settings** | **PENDING** | `IMPLEMENTED` (Mobile) / `PLATFORM_MISSING` (Web) | Exists | Exists | Unsupported notice | Mobile calls `Linking.openSettings()`; Web displays browser site-settings guidance |
| 84 | **Configuration Failure** | **PENDING** | `NOT_IMPLEMENTED` | Missing | Missing | Missing | Dedicated recoverable `config_failure` state when bootstrap/app-config fails |

### Section G — UI & Data States (11 Flows: All Baseline)

| # | Flow | Pre-Fix Audit Status | Evidence |
| --- | --- | --- | --- |
| 85–95 | Loading, Empty State, No Search Results, Pull to Refresh, Save Failed, Save Success, Unsaved Changes, Duplicate Submission, Data Conflict, Cache Recovery, App Resume Refresh | `IMPLEMENTED` / `PARTIALLY_IMPLEMENTED` | Animated SVG Empty States (`179` Web + `99` Mobile), domain skeletons, `AppState` resume refresh; add shared `useUnsavedChangesGuard` & `useIdempotentSubmit` hooks in `common-flows/` |

### Section H — Files & HRMS Operational States (13 Flows: All Baseline; counted within 99 inventory)

| # | Flow | Pre-Fix Audit Status | Evidence |
| --- | --- | --- | --- |
| 96–99+ | Upload Progress, Unsupported File, File Preview, File Expired, GPS Unavailable, Outside Geofence, Punch Sync Conflict, Payroll Not Published, Payslip Unavailable, Document Generation Failed, Video Call Failed, Chat Message Failed | `IMPLEMENTED` / `PARTIALLY_IMPLEMENTED` | Media validation (`MediaService`), Smart Attendance geofence/GPS (`ess/[module].tsx`), Payroll/Payslip empty states, Chat & WebRTC fallback banners; register canonical HRMS error codes in centralized `common-flows/errors` mapper! |

---

## 3. Immediate Implementation Plan (Phases B → G)

1. **Phase B (Backend):** Add `server/src/services/common-flows/version-policy.service.ts`, `bug-report.service.ts`, and `server/src/routes/common-flows.routes.ts` mounted at `/api/v1/common/*` + `/api/v1/public/version-policy` + `/api/v1/super/version-policy` (zero DB migrations — uses `Setting` + `SupportTicket` + `TenantModule` + `TenantSubscription`). Enhance `/api/v1/public/app-config` with `versionPolicy` and `featureFlags`.
2. **Phase C & D (Mobile `mobile-app/common-flows/`):** Create centralized semver Version Controller + Play Store/App Store adapters, HTTP 400–504 Error Mapper, Network/Sync Monitor, Subscription & Maintenance Controllers, Bootstrap 13-step Orchestrator, Permission Manager, Bug Report Sheet (`app/sheets/bug-report.tsx`), and upgrade `app/system-status.tsx`, `app/loading.tsx`, `app/index.tsx`, and `app/_layout.tsx`.
3. **Phase C, D & E (Web `CMS/src/common-flows/`):** Create matching Web Common Flows architecture (semver Version & Stale Asset Update Banner with anti-refresh-loop guard, HTTP 400–504 Error Mapper, Browser Permission Adapter with honest unsupported states, Bug Report Dialog & Route, CommonFlowProvider wired into `(workspace)/layout.tsx`, reusable `<CommonFlowScreen />` with animated `<EmptyState />`).
4. **Phase F & G (Verification & Docs):** Automated E2E + security + semver + bug-report test suite (`server/tests/common-flows-e2e.test.ts`), `tsc --noEmit` across all 3 packages, Playwright MCP verification, and all 8 `docs/CROSS_PLATFORM_COMMON_FLOWS_*.md` files.
