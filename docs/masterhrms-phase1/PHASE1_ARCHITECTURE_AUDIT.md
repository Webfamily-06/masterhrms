# MasterHRMS Phase 1 — Core Architecture Audit

- **Audit Baseline:** Commit `c91248dac2ccaceeb16fa08b13bdb7e9d27a7993` (`main`)
- **Portals Covered:** Super Admin (`/super/*`), Company Admin (`/tenant/*`), HR (`/hr/*`), Manager (`/me/*` + `/hr/timesheets`), Employee Self-Service (`/me/*`), Shared Express API (`server/`), PostgreSQL/Prisma (`schema.prisma`), Mobile App (`mobile-app/` Android & iOS).

---

## 1. End-to-End Platform Architecture Map

```
[Web CMS (Next.js 16.5.3)]            [Mobile App (Expo SDK 58)]
  HttpOnly Cookies + CSRF               SecureStore (JWT + RefreshToken + DeviceUid)
  TanStack Query + Socket/Pusher        Zustand + TanStack Query + Socket/Pusher
           |                                      |
           +------------------+-------------------+
                              v
             [Express API Gateway (server/src/index.ts)]
  1. Correlation ID -> RED Metrics -> cookieParser -> PQC Ready -> Background Tasks
  2. securityHeaders -> CORS -> csrfCookieProtection
  3. Raw Webhook -> strictAuthJsonParser (256kb) -> express.json (50mb -> tighten!)
  4. apiErrorSanitizer -> /uploads static + uploadsSecurityMiddleware -> compression
  5. Public/Health routes -> globalApiRateLimiter -> [DEFECT: enforceIdempotency pre-auth!]
  6. workspaceHostMiddleware -> maintenanceMiddleware -> requireActiveSubscription
  7. Domain Routers (188 files): requireAuth -> resolveTenantContext -> RBAC -> Services
                              |
           +------------------+-------------------+
           v                                      v
  [Prisma ORM + prismaProxy]             [Shared Services & Storage]
  - AsyncLocalStorage tenant ctx         - Cloudflare R2 / Local Uploads / Media blobs
  - tenant-isolation.extension.ts        - Upstash Redis / SecurityCacheStore
  - 464 models (16 unclassified!)        - Pusher + Socket.IO + Expo/FCM/VAPID Push
  - PostgreSQL (Supabase)                - EmailOutbox + AuditLog + LoginHistory
```

---

## 2. Strengths Observed in Existing Architecture
1. **Authentication Cryptographic Core:** Argon2id worker-thread password hashing with timing-oracle dummy verification, pinned HS256 JWT verification + fail-closed `JWT_SECRET` length guard, Hybrid PQC envelope (`ML-KEM-768` + `ML-DSA-65`), HttpOnly/SameSite cookies on Web, and `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) on Mobile.
2. **Host & Subdomain Isolation:** `workspaceHostMiddleware` cleanly isolates tenant subdomains and custom domains, blocks `/super` & `/api/super/*` (`404`) on tenant hosts, and `requireAuth` validates `user.tenantId === resolvedTenant.id`.
3. **Zero-Delay Session Revocation Architecture:** `requireAuth` checks `DeviceSession` in DB/cache on every request, enabling instant logout/revocation when `revokeAllSessions` is properly invoked.
4. **Canonical RBAC Model:** Explicit `ALLOW` / `DENY` `UserPermissionOverride` entries, canonical `permission-matcher.ts`, multi-role aggregation, and P22-SEC-001 sandboxed Super Admin impersonation stripping `super_admin`.
5. **Fail-Closed SAML & Public Signup:** SAML ACS fails closed until `@node-saml/node-saml` is approved; public self-registration is strictly feature-flagged OFF by default (`SELF_SERVICE_SIGNUP_ENABLED`).

---

## 3. Structural Architectural Flaws Requiring Phase 1 Remediation

| Layer | Critical Architectural Defect | Owning Module |
|---|---|---|
| **Middleware Ordering** | `enforceIdempotency` is mounted at `index.ts:820-842` **before** `workspaceHostMiddleware` (`843`) and `requireAuth` (inside routers), collapsing all tenants into `"default"/"anonymous"` and replaying cached 2xx responses pre-auth (`P1-API-001`). `authCredentialRateLimiter` runs **before** `unwrapPqcAuthEnvelope`, collapsing all PQC logins behind a NAT IP into `${ip}:no_email` (`P1-AUTH-011`). | Module 5 & Module 1 |
| **Origin / Host Trust Boundary** | CORS & CSRF accept arbitrary `X-Forwarded-Host` (`P1-API-002`); password reset & email verification trust raw `Origin`/`Referer` headers (`P0-AUTH-001`); `path.includes("/webhook")` exempts authenticated outbound webhook CRUD from CSRF (`P1-API-002`). | Module 1 & Module 5 |
| **Multi-Tenant Defense-in-Depth Gaps** | `FileAclService` grants `OWNER` to ANY tenant user when `file.tenantId === null` (`P1-TENANT-001`); 16 Prisma models are unclassified in `tenant-models.config.ts` (`P1-TENANT-002`); `tenant-isolation.extension.ts` omits `*OrThrow`/`*AndReturn` (`P1-TENANT-003`); `chat_media_blobs` omits `tenant_id` (`P1-TENANT-006`); 43 routes omit `resolveTenantContext`; 10/11 cron jobs bypass `runWithTenantContext` (`P1-TENANT-009`). | Module 2 |
| **RBAC & Cache Desync** | `requireAuth` unions stale JWT `decoded.permissions` on cache miss (`P1-RBAC-001`); `PaydeskPayrollService.globalSearch` exposes tenant-wide payroll/payslips/loans/expenses/todos to ESS (`GAP-M058`/`P1-RBAC-000`); `alerts.routes.ts` & `figma-suite.routes.ts` lack ownership/RBAC checks (`P1-RBAC-004`/`005`); `timesheets.routes.ts` locks out Managers who also hold `employee` (`GAP-M032`); CMS invalidates non-existent `["current-profile"]` (`P1-RBAC-007`); Mobile lacks `/hr/_layout.tsx` guard (`GAP-M033`) and has inverted prefix matching (`P1-RBAC-010`). | Module 3 |
| **Session & Impersonation Leaks** | Web cookie refresh omits `sessionId`, disabling refresh-token reuse detection (`P1-SESS-001`); 5 admin password resets & `PUT /employees/:id` termination omit `revokeAllSessions` (`P1-SESS-002`); CMS writes raw Admin/Super Admin JWTs to `localStorage` during impersonation (`P1-SESS-003`); mobile `deviceUid` is random `Date.now()` and revoked devices self-reactivate (`GAP-M026`/`P1-SESS-004`). | Module 4 |
| **Observability & Audit Blind Spots** | `AuditService.logMutation` stores payloads **unredacted** and `GET /workspace/audit-logs` returns them raw (`P1-AUDIT-002`); 5 of 10 security categories (login/logout, failed auth, password reset/change, session revoke, 403/429 failures) emit **0** `AuditLog` rows (`P1-AUDIT-001`); plaintext OTPs & reset tokens print to production stdout (`P1-AUTH-010`/`P1-API-004`); CSV exports lack formula neutralization (`P1-AUDIT-006`). | Module 6 & Module 5 |
| **Notification Foundation Reliability** | False `"delivered"` status stamped before actual delivery (`P0-NOTIF-001`); notification preferences & quiet hours are 100% un-enforced placebos across two split stores (`P0-NOTIF-005`); shared devices hijack push tokens across users/tenants (`P0-NOTIF-007`); 7 verified unclosable Live Alert root causes (`GAP-M001..M004`, `M022..M024`); deep links lack RBAC/tenant/scheme validation (`P1-NOTIF-006`, `GAP-M042`); mobile realtime misses 6+ server events and polls Socket.IO in a 404 loop on serverless (`GAP-M030`). | Module 7 |
