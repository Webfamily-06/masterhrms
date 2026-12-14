# MASTERHRMS Phase 25 — Security & Privacy Final Certification

**Date:** 2026-12-14  
**Method:** Forensic inspection across `mobile-app/`, `server/`, and `CMS/`, automated `Vitest` security tests, Chromium Playwright checks, and `npm audit --omit=dev`.

---

## 1. Mandatory 18-Point Security Review

| # | Security Control | Finding / Verification | Severity | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Authentication token protection | Worker-thread Argon2id/bcrypt queue + JWT + PQC hybrid handshake (`/api/v1/auth/pqc/handshake`, `/api/health` + `401` across unauth routes verified). | Informational | **Verified** |
| 2 | SecureStore fail-closed behavior | `STRICT_SECRET_KEYS` (`AUTH_TOKEN`, `REFRESH_TOKEN`, `SESSION_ID`, `BIOMETRIC_CREDENTIALS`) chunked (`1800B`) with zero `AsyncStorage` fallback on KeyStore failure (`DEF-24-01`). | Resolved (was P0) | **Verified (Vitest)** |
| 3 | Session revocation | `requireAuth` checks `DeviceSession.revoked`, `expiresAt`, and `userId` (`401 SESSION_REVOKED` / `SESSION_EXPIRED`); client clears tokens + offline queue + search history on logout. | Informational | **Verified (Source + HTTP)** |
| 4 | Tenant isolation | `resolveTenantContext` enforces `HOST_TENANT_MISMATCH` `403` and rejects missing tenant context (`403`); Super Admin blocked from mobile portal. | Informational | **Verified (Vitest)** |
| 5 | Employee record ownership | `evaluateMobileRouteAccess` + `requireHrOrAdmin({ allowSelfService })` restrict Employee access to ESS routes & `/self/payslips`. | Informational | **Verified (Vitest)** |
| 6 | Manager scope restrictions | `Manager` granted `/ess/manager-hub` & `/hr/timesheets`, blocked from `/hr/payroll/runs` & `/hr/settings/roles`. | Informational | **Verified (Vitest)** |
| 7 | HR permission boundaries | `requireHrOrAdmin` returns `403 HR_ROLE_REQUIRED` for unauthorized employees. | Informational | **Verified (Vitest)** |
| 8 | Payroll authorization | Unauthenticated deep links redirect to `/auth/login`; explicit DENY overrides wildcard grants on `/hr/payroll/*`. | Resolved (was P1) | **Verified (Vitest + Playwright)** |
| 9 | Explicit DENY precedence | `isEffectivePermissionGranted` & `requirePermission` evaluate `deniedPermissions` strictly before grants; expired overrides ignored. | Informational | **Verified (Vitest)** |
| 10 | Deep-link protection | Global `MobileRouteGuard` in `app/_layout.tsx` enforces `!token -> /auth/login` and authenticated RBAC/add-on checks across `/hr`, `/ess`, `/apps`, `/chat`, `/talento`, `/(tabs)`. | Resolved (was P1) | **Verified (Playwright + Vitest)** |
| 11 | API authorization | Port `4000` protected endpoints (`/auth/me`, `/mobile/bootstrap`, `/hr/dashboard`, `/me/dashboard`, `/me/team/approvals`, `/user/email-accounts`) return `401` unauthenticated. | Informational | **Verified (Live HTTP)** |
| 12 | File upload security | `uploadsSecurityMiddleware` blocks encoded path traversal (`400 PATH_TRAVERSAL_BLOCKED`) and isolates private directories (`negative-security-and-queue.test.ts`). | Informational | **Verified (Vitest)** |
| 13 | Sensitive data exposure | Phase 25 HTTPS enforcement added to `isAllowedRuntimeApiOrigin` (`services/env.ts`, `workspace-config.tsx`, `login.tsx`) blocking `http://` & private LAN overrides in `production` builds. Note: ensure `.env` secrets are never echoed in logs (`ConfigAuditService` masks values). | Resolved (Medium/High) | **Verified (Vitest)** |
| 14 | Logging & analytics privacy | Search history cleared on sign-out (`DEF-24-03`); `/api/health/queues` exposes non-PII counters only; `/api/health/diag` gated behind `DIAG_TOKEN`. | Informational | **Verified** |
| 15 | Production secret management | 7 fail-closed encryption keys defined in `.env.example`; local dev `.env` omits 6 service keys (must be provisioned independently in prod). | High (Operational) | **Action Required Pre-Deploy** |
| 16 | Dependency vulnerability review | `npm audit --omit=dev --audit-level=high`: **18** advisories in `server` (`cross-spawn` critical, `ws`, `multer`, `body-parser`, `zod`, `nodemailer`, `unzipper`), **14** in `CMS` (`next <=16.4.4` critical, `sharp`, `postcss`, `dompurify`), **9** in `mobile-app` (`ws` high, `minimatch`, `css-what`). | High (Backlog) | **Tracked — Schedule Upgrades** |
| 17 | Android signing security | Fixed `build.gradle` hardcoded `signingConfigs.debug` release fallback by supporting external `MYAPP_UPLOAD_*` keystore credentials + `MHRMS_REQUIRE_RELEASE_SIGNING=true`; upload keystore itself must be provisioned cleanly before release builds. (`EX_DEV_CLIENT_NETWORK_INSPECTOR=true` in `gradle.properties` & `SYSTEM_ALERT_WINDOW` permission should also be reviewed for store builds.) | High (Operational) | **Fixed in Gradle / Keystore Pending** |
| 18 | Backup & recovery security | `@xml/secure_store_backup_rules` & `@xml/secure_store_data_extraction_rules` referenced in `AndroidManifest.xml` (`android:allowBackup="true"`); physical DB snapshot required pre-deploy. | Low / Operational | **Verified in Manifest** |
