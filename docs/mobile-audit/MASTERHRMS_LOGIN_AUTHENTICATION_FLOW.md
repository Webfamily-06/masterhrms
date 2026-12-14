# MASTERHRMS — HR & Employee Login, Auth & Session Security Flow

**Audit Date:** 2026-12-14  
**Inspected Sources:** `server/src/routes/auth.routes.ts`, `server/src/routes/mobile-superapp.routes.ts`, `server/src/routes/common-flows.routes.ts`, `CMS/src/components/auth/UnifiedAuthPage.tsx`, `CMS/src/lib/auth-navigation.ts`, `CMS/src/lib/session.ts`, `mobile-app/app/index.tsx`, `mobile-app/app/auth/login.tsx`, `mobile-app/app/loading.tsx`, `mobile-app/common-flows/bootstrap/bootstrap-orchestrator.ts`, `mobile-app/services/api.ts`, `mobile-app/services/biometric.ts`, `mobile-app/store/app-store.ts`.

## 1. Shared Backend Authority & Single Login Contract
- MasterHRMS uses **ONE authoritative backend login endpoint** (`POST /api/v1/auth/login`) for both HR and Employee identities (never separate client login endpoints or client-trusted roles).
- Post-login, **`GET /api/v1/auth/me`** + **`GET /api/v1/common/bootstrap`** + **`GET /api/v1/mobile/bootstrap`** resolve authoritative tenant ID, effective roles, granted permissions, explicit DENY overrides (`deniedPermissions`), record data scopes (`permissionScopes`), Core Modules (`coreModules`), and active Super-Admin/Tenant Add-ons (`activeAddons`).
- **Platform Security Boundaries Verified:**
  1. `SUPER_ADMIN_MOBILE_ACCESS_DENIED` (`403`): `server/src/routes/auth.routes.ts:897-904` strictly rejects `super_admin` logins from mobile headers (`x-client-platform: mobile`, `x-mobile-app: true`), reinforced client-side in `utils/roles.ts`, `app/auth/login.tsx`, and `bootstrap-orchestrator.ts`.
  2. `MOBILE_ROLE_NOT_AUTHORIZED` (`403`): Rejects users lacking `employee`, `staff`, `hr_admin`, `hr`, `hr_manager`, `manager`, `team_lead`, `tenant_admin`, `workspace_admin`, `admin`, or employee record.
  3. **Passkeys / WebAuthn:** Confirmed via codebase search (`passkey|webauthn`) that interactive FIDO2 WebAuthn passkeys are not implemented; biometric mobile unlock uses OS hardware Face ID / Touch ID / Biometrics backed by `expo-local-authentication` + `expo-secure-store`.
  4. **Cloudflare Turnstile:** Required on Web `/auth/login` and `/auth/register`; mobile native requests authenticate via TLS + credentials/device session + PQC/JWT transport without browser CAPTCHA widgets.

## 2. HR Login & Workspace Initialization Path
```
App Launch (app/index.tsx)
  -> Hydrate Zustand + SecureStore (token, refreshToken, sessionId, tenant, user)
  -> Splash -> Onboarding (/onboarding -> /permissions if first run)
  -> Login (/auth/login) or Biometric Lock (/auth/biometric-unlock if backgrounded >=30s)
  -> POST /api/v1/auth/login (with x-client-platform: mobile, optional workspaceSlug)
       - Account lockout (423 ACCOUNT_LOCKED), queued Argon2id/bcrypt verification
       - MFA check if enabled (2FA -> /auth/otp via EMAIL_OTP or TOTP -> POST /api/v1/auth/2fa/verify-login)
       - Device session created -> JWT + refreshToken + sessionId + PQC proof
  -> SecureStore persistence (NEVER plain AsyncStorage for tokens/credentials)
  -> App Bootstrap (/loading -> runCommonBootstrap)
       - Step 1: Version policy check (force_update / minimum_version_block)
       - Step 2: Maintenance mode check (503)
       - Step 3-5: Parallel GET /common/bootstrap, /auth/me, /mobile/bootstrap
       - Subscription check (402 expired/suspended) & Tenant check
  -> Role Resolution (isHrUser(user) -> default activeWorkspaceMode: 'hr')
  -> HR Portal Access -> Preload getHrDashboard() -> /(tabs)/home (HR Mode) + /hr Command Hub + Dynamic Tab Bar
```

## 3. Employee Login & ESS Initialization Path
```
App Launch -> Hydrate SecureStore -> Onboarding (if incomplete)
  -> Login (/auth/login) or Biometric Unlock
  -> POST /api/v1/auth/login -> Optional MFA (/auth/otp)
  -> runCommonBootstrap -> Parallel /common/bootstrap + /auth/me + /mobile/bootstrap
  -> Role Resolution (!isHrUser(user) -> activeWorkspaceMode locked to 'employee')
       - Standard 'Employee' / 'Client' workspaceRole carries self-service hrm.* perms and is NEVER elevated to HR access
       - Manager scope (manager/team_lead/direct reports) unlocks Manager Self-Service view inside ESS/Explore
  -> Employee Dashboard -> Preload getDashboard() -> /(tabs)/home (ESS Mode) + ESS Navigation
```

## 4. Session Expiry, Revocation, Refresh & Error States
- **401 Token Expiry:** `mobile-app/services/api.ts:68` runs deduplicated single-flight `tryRefreshAuthToken` against `POST /api/v1/auth/refresh` with `{ refreshToken, sessionId }`. If refresh fails, `systemInterceptHandler` triggers `session_expired` -> `signOut()` + clears all TanStack Query caches + clears Zustand/SecureStore.
- **Device Session Revocation / Logout:** `POST /api/v1/auth/logout` + `DELETE /api/v1/auth/sessions/:sessionId` + `POST /api/v1/auth/sessions/revoke-all`.
- **Network / Offline:** `NetInfo` monitors connectivity -> `runCommonBootstrap` routes to `/offline` with buffered offline punch sync via `POST /api/v1/mobile/sync-offline-punches`.
