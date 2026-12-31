# MasterHRMS Phase 2 (Super Admin Portal) — Architecture & Security Audit

- **Phase:** 2 of 11 — Super Admin Portal
- **Baseline Commit:** `295a5181`
- **Scope:** End-to-end architectural assessment of Super Admin authentication, session/impersonation lifecycle, storage & secret management, RBAC unification, API security, scalability, database posture, and mobile boundaries.

---

## 1. Authentication, Session, Maintenance & Impersonation Architecture

### 1.1 Current State & Verified Weaknesses
1. **Cookie-Only Auth Migration Incomplete Across Super Admin Clients & Middleware:**
   - Phase 1 (`P1-SESS-003`) moved browser auth tokens to HttpOnly cookies (`hrms_auth_token`) and stripped raw JWTs from `localStorage`.
   - However, **four critical Super Admin paths still assume `Authorization: Bearer` headers or `localStorage`:**
     - `server/src/middleware/maintenance.ts:206` inspects ONLY `req.headers.authorization` and fails to whitelist `/api[/v1]/auth/super-login` and `/api[/v1]/auth/2fa/verify-login` — causing **self-lockout** when Super Admin activates maintenance mode!
     - `server/src/routes/cms.routes.ts:138` (`cmsRouter.use`) skips `requireAuth` whenever `!req.headers.authorization`, downgrading cookie-authenticated Super Admins to public anonymous access on `GET /cms/pages` & `GET /cms/pages/system-platform-settings`.
     - Raw `fetch()` calls in `transactions/page.tsx:695`, `developer/page.tsx:182,430`, and `unified-file-manager.tsx:781,808` omit `credentials: "include"`, causing `401 Unauthorized` after page reload.
     - `SuperShell.tsx:675,702` and `Super06AuthPage.tsx:123,129` still look for `localStorage('hrms_impersonation_active') === 'true'` and `hrms_super_admin_backup_token`, whereas `tenants/page.tsx:530` writes `sessionStorage('hrms_impersonation_active', 'super')` and `api.ts:119` deletes `hrms_super_admin_backup_token`.
2. **Client-Side Privilege Confusion (`CMS/src/lib/permissions.ts:184`):**
   - `isSuperAdminUser()` checks `profile.workspaceRole?.name === "Super Administrator"`. A tenant admin creating a custom `WorkspaceRole` with that exact display name satisfies client-side Super Admin checks (`SuperShell.tsx` safely checks `profile.roles.includes('super_admin')`, creating dangerous divergence).
   - **Architectural Fix:** Enforce strictly `roles.includes('super_admin')` everywhere (`permissions.ts` + `SuperShell.tsx`).

### 1.2 Target Architecture (Phase 2)
- Single cookie-aware auth token extraction (`Authorization` header OR `req.cookies.hrms_auth_token`) across `maintenanceMiddleware`, `cmsRouter.use`, and `docs.routes.ts`.
- Strict session revocation & `mfaPending` rejection on `maintenanceMiddleware` Super Admin bypass.
- Unified impersonation banner/exit flow using HttpOnly cookie `hrms_impersonation_backup` + `POST /api/super/leave-impersonation` with zero `localStorage` JWT handling.

---

## 2. Secret Management & Dual-Storage Split (`CmsPage` vs `Setting`/`SettingSecret`)

### 2.1 Root Architectural Flaw (Causes 4 P0 Vulnerabilities!)
Platform configuration is currently dual-written into:
1. **`Setting` + `SettingSecret`** (encrypted AES-256-GCM at rest via `SettingsService` — **authoritative secure store**), AND
2. **`CmsPage("system-platform-settings")`** (`published: true` JSON column in the same table as public website pages & blog articles!).

Because `super-integrations.routes.ts:473-490` and `cms.routes.ts:1215` mirror plaintext credentials (`razorpayKeySecret`, `paypalSecret`, `stripeSecretKey`, `smtpPass`, `pusherAppSecret`, `firebaseServiceAccountJson`) into `CmsPage`, THREE separate read endpoints (`GET /api/cms/blogs/:id` [unauthenticated!], `GET /api/super/settings`, `GET /api/cms/pages`) expose plaintext production secrets!

### 2.2 Target Architecture (Phase 2)
1. **Hard Partition Public Blogs from Internal Config Slugs:** `GET/PUT/DELETE /api/cms/blogs/:id` MUST match strictly `slug: { startsWith: "blog-" }` (or `"resource-blogs"`) and reject `isInternalCmsSlug()` unconditionally (`404`).
2. **Zero Plaintext Secrets Written to `CmsPage`:** Strip all `PLATFORM_SETTINGS_SENSITIVE_KEYS` before writing to `CmsPage("system-platform-settings")`; store all encrypted secrets exclusively in `SettingSecret` via `SettingsService`.
3. **Mandatory Read Redaction Everywhere:** Apply `redactPlatformSettingsPage()` to `GET /api/super/settings`, `GET /api/cms/pages`, and `GET /api/cms/pages/:slug`.
4. **Zero Hardcoded Infrastructure IDs:** Remove production Cloudflare Account ID (`6ee2405f8bca6108f0ce4f9d57058214`), GCP Project ID (`device-streaming-0088b1c6`), and Firebase SA email (`masterhrms-ab50b`) from all frontend components and backend default constants (source strictly from env vars / persisted platform `Setting`).
5. **Audited & Confirmed Secret Reveals:** Log every `POST /api/v1/settings/PLATFORM/:group/reveal` call via `writeSuperAuditLog`, require explicit confirmation in UI, auto-hide after 30s, and NEVER persist revealed plaintext into mutable form drafts.

---

## 3. RBAC Unification & Tenant-Context Separation

- **Broken Platform RBAC Boundary (`SA-06`):** `wave4ApprovedRouter` mounts `resolveTenantContext` globally, which fails closed with `403 Missing tenant context` for Platform Super Admins (`tenantId === null`), completely breaking `/super/roles` (`/hr/wave4/role-templates`).
- **Architectural Fix:** Use `resolveTenantContextOrPlatformSuper` on `/role-templates*` (or expose dedicated `/api/super/role-templates` alias with `requireSuperAdmin` + `superAuditMiddleware`), validate permissions against canonical dot-separated codes from `hrm-permissions-catalog.ts` (preserving legacy read compatibility), and eliminate silent `DEFAULT_ROLES` fallback masking.
- **Session & Cache Consistency:** Every Super Admin privilege change (`PUT /super/users/:id/roles`, `PUT /super/users/:id`, `POST /super/users/:id/reset-2fa`, `handleTenantSuspension`, `handleTenantReactivation`, `/super/lifecycle/tenants/:id/offboard*`, `/super/tenants/:id/addons/:slug/toggle`, `POST /support/platform/tickets/:id/action`) MUST atomically invalidate `authAccountCache`, `subscriptionCache`, `workspacePolicyCache`, and revoke affected sessions where appropriate.

---

## 4. API Security, SSRF, Realtime Isolation & Honest Telemetry

1. **SSRF Protection:** Reuse existing `validateHostForSsrf()` across `POST /api/super/integrations/webhook-gateway/test` and `POST /api/v1/settings/PLATFORM/email/test` (inline SMTP host).
2. **Realtime Room Isolation:** Replace global `getIO()?.emit("super:transaction_updated", ...)` with a super-admin-only Socket.IO room (`platform:super_admin`) so tenant sockets never receive cross-tenant billing events.
3. **Developer Docs Proxy Hardening:** Require `requireAuth, requireSuperAdmin` unconditionally on `POST /api/docs/execute` (including `NODE_ENV=development`), strip sensitive headers (`cookie`, `x-diag-token`, `host`, `x-forwarded-*`), forward cookie auth safely, and audit executions.
4. **Zero Fabricated Data or Fake Verification:**
   - Remove fake auto-seeded referral commissions & bank payouts (`referral.service.ts`), fake `DEFAULT_AGENTS` (`super.routes.ts`), fake random-latency cron success (`hrm-extensions.routes.ts`), fake `"verified cleanly"` integration tests (`super-integrations.routes.ts`, `settings.routes.ts`, `tenant-productivity-oauth.routes.ts`), and fake 1-row `_recovery_probe` backup verification (`backup.service.ts`).
   - Distinguish live-probed connectivity (`verificationMode: "live_probe"`) from configuration/syntax validation (`verificationMode: "syntax_only"` / `"unverified"`) cleanly in API and UI.

---

## 5. Database Architecture & Zero-DDL Strategy

- **Verified Schema Readiness:** All `464` Prisma models are classified in `tenant-models.config.ts`. All `15` Super Admin modules operate cleanly on existing deployed tables without modifying `server/prisma/schema.prisma`.
- **PostgreSQL `NULL` Uniqueness Guard (App-Level):** Replace non-atomic `findFirst({ where: { scope: "PLATFORM", group, key } }) -> create` calls across `super-api-keys.routes.ts`, `version-policy.service.ts`, `referral.service.ts`, `super-broadcasts.routes.ts`, and `super.routes.ts` with canonical `SettingsService.setPlatformSetting` / serialized upsert helper (normalizing `scopeId` consistently) to prevent duplicate `Setting` rows under concurrent requests without needing DDL.
- **Database-Gated Items Preserved (Zero Unauthorized DDL):** `P1-AUDIT-005` (`MIG-P1-01`/`02`), `REM-05` (7 staged Target 1 migrations), and optional future composite indexes (`BillingInvoice(status, createdAt)`, `TenantSubscription(status, expiresAt)`, `LoginHistory(date)`) are documented in `PHASE2_DATABASE_IMPACT_REPORT.md` and remain strictly approval-gated pending `REM-04`.

---

## 6. Performance, Scalability & UI/UX Architecture

- **Eliminate OOM / Unbounded Full-Table Scans:**
  - `TenantUsageMetricsService` (`prisma.loginHistory.findMany()` loading entire platform login history into RAM -> replace with SQL `groupBy` / bounded lookback + pagination).
  - `GET /api/super/transactions` (fix broken pre-filter `take` + N+1 `crossVerifyTransaction` -> filter in SQL before slicing + cap `limit <= 100`).
  - `GET /api/super/insights/overview`, `GET /api/super/tenants`, `GET /api/super/domains`, `GET /api/super/plans`, `GET /api/super/coupons`, `GET /api/super/core-modules`, `GET /api/support/platform/tickets`, `GET /api/super/bug-reports`, `super-storage.routes.ts` (`limit`/`maxKeys` upper bounds).
  - `super-broadcasts.routes.ts` (chunked batched recipient dispatch instead of full-platform `findMany()` in RAM).
- **Frontend Stability & MasterHRMS UX Rules:**
  - Fix keystroke `PUT` storm in `/super/email-templates` (explicit dirty state + Save button).
  - Standardize error states (`Alert` + Retry) across all 31 pages currently swallowing errors.
  - Enforce `ConfirmationDialog` on all 12+ unguarded high-risk/global blast-radius operations.
  - Extract canonical `CMS/src/nav/super-sidebar.ts` and synchronize `navigation-registry.ts` + `breadcrumb-registry.ts`.
  - Respect MasterHRMS 10 UX rules (`min-h-11` / 44px tap targets, `text-base` inputs where touched, `4.5:1` contrast, immediate loading states `>400ms`, zero fake fallbacks).

---

## 7. Mobile Architecture Boundary

- Super Admin is **architecturally Web-only**, enforced across **9 defense-in-depth layers** (`auth.routes.ts`, `common-flows.routes.ts`, `mobile-app/utils/roles.ts`, `login.tsx`, `otp.tsx`, `app-store.ts`, `api.ts`, `bootstrap-orchestrator.ts`, `_layout.tsx`, `system-status.tsx`, `permissions.ts`, `navigation-registry.ts`, `notification-deep-link.ts`).
- Phase 2 preserves this strict Web-only security boundary (plus cleans up minor unreachable `'super_admin'` literal in `mobile-app/utils/calendar.ts:1312,1324`) and verifies **platform-control propagation** to Employee/HR mobile sessions: Maintenance Mode, App Version Policy (`/super/app-versions`), Global Broadcasts/Notifications (`/super/notifications`), Bug Reports (`/super/bug-reports`), Tenant Suspension/Offboarding, and Core Module/Add-on toggles.
