# MasterHRMS Phase 1 — Consolidated Module Discovery & Wave Implementation Plans (Modules 1–7)

- **Baseline Commit:** `c91248dac2ccaceeb16fa08b13bdb7e9d27a7993`
- **Execution Model:** Module-by-Module (`Module 1 → Module 7`), each following **Wave 1 Discovery → Wave 2 Website → Wave 3 Backend/API → Wave 4 Website Verification → Wave 5 Mobile Integration → Wave 6 Final QA & Sign-off**.
- **Schema Governance:** All Phase 1 P0 & P1 fixes are engineered for **zero destructive or unapproved Prisma DDL changes**. Required/optional schema proposals are staged separately in `PHASE1_DATABASE_IMPACT_REPORT.md`.

---

## MODULE 1 — Authentication & Identity Management
- **Assigned Findings (`16` total: `4` P0, `7` P1, `4` P2, `1` P3):**
  - **P0:** `P0-AUTH-001` (Password reset/verify link Origin poisoning), `P0-AUTH-002` (TOTP→Email OTP downgrade bypass), `P0-AUTH-003` / `GAP-M020` (Mobile OAuth `apiBase` redirect trap + missing handoff exchange + missing Super Admin guard + missing 2FA/status checks), `P0-AUTH-004` (Prod mobile login blocked by Turnstile + spoofable reset bypass).
  - **P1:** `P1-AUTH-005` (Web TOTP confirm/disable 400 contract mismatch + hidden backup codes), `P1-AUTH-006` (Super06 2FA fails off `super.*` host), `P1-AUTH-007` (`/change-password` OTP brute-force, weak `<6` policy, missing cookie clear & relogin), `P1-AUTH-008` (`mfaToken` replayable + missing disabled/suspended/IP/mobile guards), `P1-AUTH-009` (`initiateTotpSetup` overwrites live secret + raw Map replay/lockout + non-atomic backup code consume), `P1-AUTH-010` (Plaintext OTPs/reset URLs printed in prod logs), `P1-AUTH-011` (Sync lockout bypasses Redis + PQC envelope breaks per-account NAT limiter).
  - **P2/P3:** `P2-AUTH-012` (Atomic reset token & OTP consumption + uniform `verify-reset-otp` error + forgot-password cooldown), `P2-AUTH-013` (Enforce ZeroTrust/RoleGuardrail policies + new-device alert), `P2-AUTH-014` (Unified strong password policy + credential limiters on secondary auth routes), `P2-AUTH-015` (Server-side `CMS/src/middleware.ts` auth redirect), `P3-AUTH-016` / `UF-001` (Email trim, preserve password spaces on Web, JWT `clockTolerance: 30`, secondary OTP autofill).
- **Implementation Plan:**
  - *Wave 2 (Web):* Fix `CMS/src/app/(workspace)/me/profile/_tabs/security-tab.tsx` & `profile/page.tsx` TOTP confirm/disable contracts, backup code display, strong password validation, relogin on password change, and `autoComplete="one-time-code"`; fix `Super06AuthPage.tsx` `portal: "super"`; remove `.trim()` on password in `UnifiedAuthPage.tsx`; add lightweight `CMS/src/middleware.ts`.
  - *Wave 3 (Backend):* Harden `auth.routes.ts`, `oauth.factory.ts`, `jwt.ts`, `otp.ts`, `two-factor.service.ts`, `email.ts`, `turnstile.middleware.ts`, `security-hardening.middleware.ts` for all P0/P1/P2 fixes above.
  - *Wave 5 (Mobile):* Fix `mobile-app/app/auth/login.tsx` (`masterhrms://auth/login`, `/exchange-handoff`, Super Admin check, refreshToken/sessionId, phone biometric email), `mobile-app/app/sheets/two-factor-auth.tsx` (`oneTimeCode`), `mobile-app/app/auth/forgot-password.tsx` & `sheets/change-password.tsx` (strong password validation + whitespace trim).

---

## MODULE 2 — Multi-Tenant Isolation
- **Assigned Findings (`11` total: `2` P0, `6` P1, `3` P2):**
  - **P0:** `P1-TENANT-001` (`FileAclService` `OWNER` escalation on `tenantId === null`), `P1-TENANT-002` (16 unclassified Prisma models in `tenant-models.config.ts` + missing `resolveTenantContext` on `files.routes.ts`, `settings.routes.ts`, `tenant-storage.routes.ts`, `alerts.routes.ts:526`).
  - **P1:** `GAP-M006` (Field ops 5 intra-tenant IDORs + cross-tenant `employeeId` injection), `P1-TENANT-003` (Prisma extension missing `findUniqueOrThrow`, `findFirstOrThrow`, `createManyAndReturn`, `updateManyAndReturn`), `P1-TENANT-004` (`files.routes.ts` `/links`, `/purge`, `/annotations` ACL/tenant leaks), `P1-TENANT-005` (`commerce.routes.ts` unauth cross-tenant catalog/cart enumeration), `P1-TENANT-006` (`chat_media_blobs` ignores `tenant_id`), `P1-TENANT-007` (`uploadsSecurityMiddleware` accepts revoked sessions & skips tenant scope).
  - **P2:** `P1-TENANT-008` (`dashboard.routes.ts` `x-tenant-id` fallback + tenant `login-as` impersonator claims), `P1-TENANT-009` (Wrap 10 cron workers in `runWithTenantContext`), `P1-TENANT-010` (`requireSuperAdmin` on `/api/super/addons*`).
- **Implementation Plan:**
  - *Wave 2/3 (Backend + Web verification):* Patch `file-acl.service.ts`, `tenant-models.config.ts`, `tenant-isolation.extension.ts`, `field-operations.routes.ts`, `files.routes.ts`, `file-link.service.ts`, `commerce.routes.ts`, `media.service.ts`, `uploads-security.middleware.ts`, `settings.routes.ts`, `tenant-storage.routes.ts`, `alerts.routes.ts`, `dashboard.routes.ts`, `super.routes.ts`, `subscription.ts`, and cron runners.
  - *Wave 5 (Mobile):* Verify mobile `apiUpload` and `hrms-api` never spoof cross-tenant IDs and honor 403/404 tenant blocks.

---

## MODULE 3 — RBAC & Permission Management
- **Assigned Findings (`15` total: `2` P0, `6` P1, `5` P2, `2` P3):**
  - **P0:** `GAP-M058` / `P1-RBAC-000` (`PaydeskPayrollService.globalSearch` tenant-wide payroll/payslip/loan/expense/todo leak + mobile search unfiltered actions), `P1-RBAC-001` (`requireAuth` unions stale JWT `decoded.permissions` on cache miss + `login-as` embeds `permissions` in JWT).
  - **P1:** `P1-RBAC-002` (Distributed permission version invalidation + `X-Permission-Version` + `requirePermission` multi-role lookup), `GAP-M032` (Manager Team Timesheets lockout on Mobile & Backend + inverse custom-role leak), `GAP-M033` (22 Mobile HR payroll + 2 HR screens unguarded -> add `mobile-app/app/hr/_layout.tsx` fail-closed guard), `P1-RBAC-004` (`alerts.routes.ts` payslip leak & unprivileged WhatsApp/SMS), `P1-RBAC-005` (`figma-suite.routes.ts` 4 missing RBAC/ownership guards), `P1-RBAC-007` (CMS RBAC screens invalidate wrong key `["current-profile"]`).
  - **P2/P3:** `GAP-M041` (Wire `mobile-app/app/hr/settings/roles.tsx` to live `/api/workspace/roles`), `P1-RBAC-008` (CMS `WorkspaceShell` route-level RBAC for non-ESS custom roles), `P1-RBAC-009` (CMS `DENY` enforcement in `hasAnyPermission`/`hasAllPermissions`/`filterHRSidebar`), `P1-RBAC-010` (Fix inverted prefix match & `DENY` in `mobile-app/utils/permissions.ts`), `P1-RBAC-011` (`media.routes.ts` delete tenant check first), `P1-RBAC-012` (`data-scope.ts` aliases), `P1-RBAC-013` (Mobile hydrated route guard).
- **Implementation Plan:**
  - *Wave 2 (Web):* Fix `CMS/src/lib/permissions.ts`, `hr-sidebar.ts`, `WorkspaceShell.tsx`, `CMS/src/lib/api.ts` (`X-Permission-Version` sync), and 3 RBAC console components (`SESSION_USER_QUERY_KEY`).
  - *Wave 3 (Backend):* Patch `auth.ts`, `paydesk-payroll.routes.ts`, `paydesk-payroll.service.ts`, `timesheets.routes.ts`, `alerts.routes.ts`, `figma-suite.routes.ts`, `workspace.routes.ts`, `role-templates.service.ts`, `media.routes.ts`, `data-scope.ts`.
  - *Wave 5 (Mobile):* Fix `mobile-app/utils/permissions.ts`, create `mobile-app/app/hr/_layout.tsx`, fix `mobile-app/app/hr/timesheets.tsx`, `mobile-app/app/(tabs)/search/index.tsx`, wire `mobile-app/app/hr/settings/roles.tsx` to live APIs, and add `X-Permission-Version` refetch in `mobile-app/services/api.ts`.

---

## MODULE 4 — Session & Device Security
- **Assigned Findings (`6` total: `0` P0, `4` P1, `2` P2):**
  - **P1:** `P1-SESS-001` (Cookie refresh omits `sessionId` disabling reuse detection + `/refresh` skips disabled/suspended/IP/device checks), `P1-SESS-002` (5 admin password resets & `PUT /employees/:id` termination omit `revokeAllSessions`), `P1-SESS-003` (Raw Admin/Super Admin JWTs in `localStorage` during impersonation -> HttpOnly backup cookie + `/leave-impersonation`), `P1-SESS-004` / `GAP-M026` (Mobile stable `SecureStore` `deviceUid` + `X-Device-Uid` header + prevent revoked device self-reactivation + enforce revocation).
  - **P2:** `P2-SESS-005` (`GET /sessions` `isCurrent`, `POST /sessions/revoke-all` `{ exceptCurrent }`, Active Sessions UI on Web & Mobile, `biometric-unlock.tsx` server logout), `P2-SESS-006` (Distributed disabled-user cache key + tenant suspension session revocation).
- **Implementation Plan:**
  - *Wave 2 (Web):* Remove `localStorage` impersonation JWT storage in `users-directory-tab.tsx`, `super/tenants/page.tsx`, `WorkspaceShell.tsx`; add Active Devices & Sessions management UI in `me/profile/_tabs/security-tab.tsx`.
  - *Wave 3 (Backend):* Embed `${sessionId}.${rawSecret}` in refresh token for universal reuse detection, harden `POST /refresh`, add `POST /api/workspace/users/leave-impersonation`, add `revokeAllSessions` across all 5 admin resets + `PUT /employees/:id`, enforce `EmployeeDeviceBinding` revocation, add `isCurrent` & `exceptCurrent` to session endpoints, distribute `user_disabled` cache.
  - *Wave 5 (Mobile):* Persist stable `DEVICE_UID` in `expo-secure-store`, attach `X-Device-Uid` in `api.ts`, fix `field-ops-panel.tsx`, add Active Sessions modal/sheet, fix `biometric-unlock.tsx` logout.

---

## MODULE 5 — API Security & Common Backend Foundation
- **Assigned Findings (`17` total: `8` P0, `4` P1, `4` P2, `1` P3):**
  - **P0:** `P1-API-001` (Pre-auth global-scope `enforceIdempotency` cross-tenant replay!), `P1-API-002` (CORS/CSRF `X-Forwarded-Host` & `/webhook` bypass), `P1-API-010` (Mobile `uploadPersonalFile` `sessionId` vs `uploadId` + `apiUpload` tenant headers + `Idempotency-Key` retry persistence), `GAP-M011`..`GAP-M014` (4 100%-failing mobile contracts), `GAP-M017` (Bug report `apiUpload` + server `..png` bug), `GAP-M018` (Attachment picker SDK 58 legacy import + MIME/size guard).
  - **P1:** `P1-API-003` (Public upload folder bypass, SVG block, presigned upload size/magic-byte check, bug-report `..png` & MIME lock), `P1-API-004` (Pino `REDACT_PATHS` OTP/secret expansion + scrub prod `console.log`), `P1-API-005` (Credential/public rate limiters on unthrottled auth/2FA/public-files routes + remove `?password=`), `P1-API-006` (Crypto PRNG temp passwords + strong policy + session revocation on workspace reset/delete).
  - **P2/P3:** `P1-API-007` (Tighten default JSON body limit + prototype-pollution sanitizer middleware + recursive 5xx sanitizer), `P1-API-008` (Cap `?limit=` in `returns.routes.ts` & `storage-admin.service.ts`), `P1-API-009` (Safe identifier quoting in `backup.service.ts`), `GAP-M057` (`file-download.ts` 401 refresh + `confirm-action.tsx` retry fix), `P1-API-011` (`timingSafeEqualString` on `/health/diag` + `X-Frame-Options: DENY` + `disable("x-powered-by")`).

---

## MODULE 6 — Audit Logs & Security Monitoring
- **Assigned Findings (`8` total: `2` P0, `4` P1, `2` P2):**
  - **P0:** `P1-AUDIT-001` (Instrument `SecurityAuditService` across all 5 missing categories: Login/Logout, Failed Auth/Lockout, Password Recovery/Change, Session Revocation/Reuse, Security 403/429/CSRF/Traversal Failures), `P1-AUDIT-002` (Write-time deep `redactAuditPayload()` inside `AuditService.logMutation` + read redaction on `GET /api/workspace/audit-logs`).
  - **P1:** `P1-AUDIT-003` (Audit all MFA disables/setups incl. Super Admin, `DELETE /roles/:id`, user disable/delete/reset, `PUT /system-settings/:section`, `PUT /settings/brand`, `super-whatsapp-templates.routes.ts`), `P1-AUDIT-004` (Safe column slicing in `AuditService.logMutation` preventing silent `P2000`, auto-enrich `requestId`/`ipAddress`/`userAgent`/`outcome` in metadata + `AsyncLocalStorage`, log write-failure telemetry), `P1-AUDIT-005` (Stage DB immutability trigger + `onDelete: SetNull` SQL proposal in `PHASE1_DATABASE_IMPACT_REPORT.md` — no unapproved prod DDL), `P1-AUDIT-006` (Neutralize CSV formula injection in `activity-logs.service.ts` & `CMS/src/app/super/audit-logs/page.tsx`).
  - **P2:** `P1-AUDIT-007` (Fix `/super/audit-logs` `?action=` filter overwrite), `P1-AUDIT-008` (Server-side pagination/date filters on `/workspace/audit-logs`, fix `activity-logs/page.tsx` search/export param & blob download, add `GET /api/v1/auth/security-activity` for personal security trail).

---

## MODULE 7 — Shared Notification Foundation
- **Assigned Findings (`20` total: `7` P0, `11` P1, `2` P2):**
  - **P0:** `GAP-M001` (iOS detail `<Modal>` close trap), `GAP-M002` (`BroadcastPopupSheet` ghost overlay + iOS swipe + cold-start fallback), `GAP-M003` (Acknowledged mandatory banner unclosable across Backend/Web/Mobile), `GAP-M004` (Global `updatedAt` re-pop loop -> raw SQL counter update without touching `updated_at` + mobile stable key), `P0-NOTIF-001` (Honest delivery statuses: separate `queued`/`provider_accepted`/`delivered`, fix KPI conflation, fix non-`in_app` stuck status), `P0-NOTIF-005` (Unified Zod-validated `NotificationPreferenceService` enforced across ALL senders + fix Mobile `profile/index.tsx` push overwrite), `P0-NOTIF-007` (Cross-user/cross-tenant push token eviction on shared devices + DB-authoritative cache sync + fix `deviceId` web-push revoke + mobile tenant-switch re-register).
  - **P1:** `GAP-M022` (Server-side legacy broadcast dismissal persistence), `GAP-M023` (`DynamicIslandHost` close X + swipe-up + watchdog), `GAP-M024` (SOS Pusher + Notification + Push + Acknowledge/Reopen + `employeeName` + Web retail alert `href` & employee guard), `GAP-M030` (Bind all 6+ missing server events + `socketIoEnabled` flag stopping serverless 404 loop), `GAP-M042` (Cold-start push auth gate + preserve all `pendingDeepLink` routes + `clearAllMutation` error check + remove duplicate query + Home bell count), `P1-NOTIF-002` (Honor top-level `idempotencyKey`, reject missing `userId` instead of `"system"`), `P1-NOTIF-003` (Fix multi-role overwrite `Map<string, Set<string>>`, filter terminated employees, guard `/retail-alerts`), `P1-NOTIF-004` (Prevent `clearAll` from dismissing unacknowledged mandatory broadcasts + preserve `requireAcknowledgement` in Web drawer popup), `P1-NOTIF-006` (Centralized RBAC/tenant/scheme deep-link validator on Mobile, Web & `CMS/public/sw.js` + sanitize `push.routes.ts`), `P1-NOTIF-008` (Chunk Expo pushes into 100s + retry on 429/5xx + await `markExpired` + async `getChannelHealth`), `P1-NOTIF-009` (Emit cross-device `notification:read`/`dismissed`/`deleted`/`cleared`, remove leaky `tenant:notification`, add Pusher to `emitMaintenanceUpdate` & `PlatformBroadcastBanner`).
  - **P2:** `P2-NOTIF-010` (44px tap targets on Web & Mobile notification actions), `P2-NOTIF-011` (Campaign status transition whitelist & fail-closed Pusher auth in prod).
