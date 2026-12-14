# MASTERHRMS Phase 24 — Authentication & Session Test Report

**Date:** 2026-12-14  
**Authoritative Endpoints:** `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/common/bootstrap`, `GET /api/v1/mobile/bootstrap`, `GET /api/v1/auth/pqc/handshake`

---

## 1. End-to-End Authentication & Security Verification Matrix

| Scenario | Mechanism / Contract Verified | Observed Result & Evidence | Classification |
| :--- | :--- | :--- | :--- |
| Public PQC Handshake | `GET /api/v1/auth/pqc/handshake` | HTTP `200` observed on local API server (`localhost:4000`) | Live API verified |
| Unauthenticated Login Rejection | `POST /api/v1/auth/login` with invalid credentials | HTTP `401` observed on `localhost:4000` | Live API verified |
| Unauthenticated Protected Endpoints | `GET /api/v1/auth/me`, `/api/v1/mobile/bootstrap` | HTTP `401` observed on `localhost:4000`; `requireAuth` unit/middleware test asserts `401` | Live API & Automated test verified |
| Secure Token Storage (`DEF-24-01`) | `mobile-app/services/storage.ts` `STRICT_SECRET_KEYS` | JWTs `>1800B` shard via `__mhrms_chunks__:N`; native KeyStore throw fails closed without `AsyncStorage` downgrade; delete removes all chunks | Automated test verified (`Vitest`) |
| Super Admin Mobile Block | `isSuperAdminUser` + `resolveTenantContext` + `navigation-registry.ts` | Super Admin (`tenantId: null` / role `super_admin`) rejected with HTTP `403` at backend tenant resolver and denied on all HR/ESS/Common App routes in mobile | Automated test verified (`Vitest`) |
| Explicit `DENY` Override & Expiry | `resolveEffectivePermissions` + `isEffectivePermissionGranted` | Active `DENY` blocks wildcard/role grants (`hrNoPayroll` blocked from `/hr/payroll/*`); expired `ALLOW` overrides ignored | Automated test verified (`Vitest`) |
| Cross-Tenant Host Mismatch | `resolveTenantContext` (`HOST_TENANT_MISMATCH`) | Mismatched `user.tenantId` vs `resolvedTenant.id` returns HTTP `403` `HOST_TENANT_MISMATCH` | Automated test verified (`Vitest`) |
| Logout Privacy Cleanup (`DEF-24-03`) | `registerSignOutCleanup()` in `app/_layout.tsx` | Wipes `@masterhrms:paydesk_recent_searches_v1` and `@masterhrms:paydesk_recently_visited_v1` alongside session keys | Source-code & Automated test verified |
| Unauthenticated Deep-Link Block (`DEF-24-02`) | `MobileRouteGuard` in `app/_layout.tsx` | Direct browser navigation to `/hr/payroll/runs`, `/apps/mail`, `/ess/manager-hub`, `/hr/settings/roles` with `!token` redirects cleanly to `/auth/login` | Playwright verified |
| Android Biometric / Login UI Shell | `masterhrms://auth/login` on `Pixel_10a` emulator | `p24_login.png` renders email, password, Forgot Password link, Sign In CTA, and "Unlock with Fingerprint" CTA with zero layout clipping | Emulator verified |
| Live Multi-Role Account Login (9 Identities / MFA / OTP) | Interactive credentialed session walkthrough | Pending isolated tenant QA credentials in live local DB + rebuilt post-Phase 24 native APK | Not tested end-to-end with DB credentials |

---

## 2. Login Architecture Verification

Both **HR Portal** and **Employee / Manager Portal** mobile logins share the authoritative `POST /api/v1/auth/login` contract followed by hydration from `GET /api/v1/auth/me` and `GET /api/v1/mobile/bootstrap` in `mobile-app/app/_layout.tsx`. Role-based routing never trusts client-claimed roles; server-resolved `roles`, `workspaceRole`, `permissions`, `deniedPermissions`, `coreModules`, and `activeAddons` drive `evaluateMobileRouteAccess()` and portal switching.
