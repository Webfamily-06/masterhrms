# MasterHRMS — Global Notification QA Plan & Verified Execution Ledger

## 1. Automated Verification Summary

| Suite / Check | Command | Result |
| --- | --- | --- |
| Backend TypeScript (`server`) | `cd server && npx tsc --noEmit` | **PASS (0 errors)** |
| Web CMS TypeScript (`CMS`) | `cd CMS && npx tsc --noEmit` | **PASS (0 errors)** |
| Mobile App TypeScript (`mobile-app`) | `cd mobile-app && npm run typecheck` | **PASS (0 errors)** |
| Backend E2E + Security + Tenant Isolation (`8/8`) | `cd server && npx tsx tests/global-notifications-e2e.test.ts` | **PASS (8/8 PASSED, 0 FAILED)** |
| Mobile Notification Center Light & Dark Visual QA | Playwright MCP (`http://localhost:8081/ess/notifications`) | **PASS (0 console errors)** |

## 2. Functional Test Matrix

| # | Test Scenario | Verification Method | Status |
| --- | --- | --- | --- |
| 1 | Create global notification (draft / scheduled / immediate) | `FUNC-02` + API `POST /api/v1/super/notifications` | **PASS** |
| 2 | Send to all active tenants | `FUNC-01` (`global=45 users / 5 tenants`) | **PASS** |
| 3 | Send to selected tenants | `FUNC-01` (`tenantScoped=14`, zero cross-tenant leakage) | **PASS** |
| 4 | Send only to HR | `FUNC-01` (`hr=11`) | **PASS** |
| 5 | Send only to Employees | `AudienceResolverService` (`global_all_employees` / `tenant_employees`) | **PASS** |
| 6 | Send to selected RBAC roles | `AudienceResolverService` (`role_based` using `UserRole` + `WorkspaceRole`) | **PASS** |
| 7 | Send to selected departments / branches | `AudienceResolverService` (`department_based`) | **PASS** |
| 8 | Send to selected individuals | `FUNC-02` (`individual` mode, `recipient=1`) | **PASS** |
| 9 | Attach image (JPG/PNG/WebP magic-byte checked) | `/upload-image` + preview + `imageUrl` propagation | **PASS** |
| 10 | Queue push notification asynchronously | `FUNC-02` (creates `mobile_push` delivery row; non-blocking HTTP 202) | **PASS** |
| 11 | Open notification from push tap | `subscribePushNotificationTaps` fetches authenticated `/platform/notifications/:id` | **PASS (Code/Unit); Physical Device BLOCKED** |
| 12 | Display in-app popup & prevent infinite loop | `SEC-03` (active before ack, suppressed immediately after ack) | **PASS** |
| 13 | Dismiss & Acknowledge popup server-side | `SEC-03` (mandatory ack blocks dismiss; ack increments campaign counter) | **PASS** |
| 14 | Schedule notification & cancel scheduled | `GlobalNotificationQueueService.processScheduledAndExpired()` + `POST /:id/cancel` | **PASS** |
| 15 | Expire notification & hide expired popup | `FUNC-03` (`isExpired=true`, excluded from `/popups/active`) | **PASS** |
| 16 | Maintenance announcement lifecycle (no lockout!) | `FUNC-04` (`draft → maintenance_active → maintenance_completed`, lockout unchanged) | **PASS** |
| 17 | Birthday / Anniversary / Festival wishes isolation | `FUNC-05` (opt-in default `false`, strict `tenantId` query scoping) | **PASS** |
| 18 | Templates CRUD & safe `{{placeholder}}` rendering | `SEC-01` + `FUNC-05` | **PASS** |
| 19 | Delivery report accuracy, retry failed & CSV export | `FUNC-05` + `GET /reports/deliveries/export` + `POST /reports/retry` | **PASS** |
| 20 | Idempotent fan-out (zero duplicates on re-run) | `FUNC-02` (re-run created `0` duplicate recipients/deliveries) | **PASS** |

## 3. Security Test Matrix

| # | Security Case | Result |
| --- | --- | --- |
| 1 | Unauthenticated access to Super Admin endpoints | **PASS** (`401 Unauthorized` on live port 4000 & test server) |
| 2 | Employee access to Super Admin endpoints | **PASS** (`403 Forbidden`) |
| 3 | HR access to Super Admin endpoints | **PASS** (`403 Forbidden`) |
| 4 | Cross-tenant notification detail IDOR probe | **PASS** (`null` / `404` for cross-tenant user) |
| 5 | Enforced tenant boundary override attempt | **PASS** (recipients restricted strictly to enforced tenant) |
| 6 | Super Admin excluded from tenant broadcast fan-out | **PASS** |
| 7 | XSS `<script>` / `<img onerror>` / `javascript:` URL sanitization | **PASS** |
| 8 | Mandatory acknowledgement cannot be bypassed by dismiss | **PASS** |
| 9 | Push payload contains zero confidential employee/payroll PII | **PASS** (`payloadVersion: "2.0"` compact schema) |

## 4. Physical Mobile Device Verification Status (Honest Reporting)

| Check | Status | Reason / Next Action |
| --- | --- | --- |
| Android physical push delivery (foreground / background / terminated + image) | **BLOCKED (Environment)** | No USB Android device attached (`adb devices` empty) AND local `FIREBASE_SERVICE_ACCOUNT_JSON` did not parse as valid service account JSON (`fcmConfigured: false` honestly reported by `/settings/channel-health`). Configure a valid Firebase Admin Service Account JSON in `server/.env` and test on physical Android build (`v2.0.6+`). |
| iOS physical APNs push + NSE lock-screen image | **BLOCKED (Environment)** | Windows workstation (no macOS/Xcode/physical iPhone). Add Xcode Notification Service Extension target in EAS/macOS build for iOS lock-screen image thumbnails; in-app image display works out of the box. |
