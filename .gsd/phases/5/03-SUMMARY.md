---
phase: 5
plan: 3
completed_at: 2026-12-08T11:20:00Z
duration_minutes: 10
status: complete
---

# Summary: Plan 5.3 — Zero-Trust SSO Hub (9 OAuth/OIDC Providers), 2FA/CIDR Policy Engine & Scoped Public API Hardening

## Results

- **Tasks:** 2/2 completed
- **Commits:** 0 (deferred to orchestrator wave commit)
- **Verification:** Passed (`vitest` 13/13 passed, `typecheck:server` exit 0)

---

## Tasks Completed

| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Build `ZeroTrustSsoService` covering all 9 WorkDo OAuth/OIDC providers + `custom_oidc`, RFC-7636 PKCE S256 + timing-safe signed anti-CSRF state verification, `CredentialVaultService` AES-256-GCM encryption + masked reads, `assertSafeOutboundUrl` SSRF guard, Zero-Trust 2FA/CIDR/auth-method policy engine, SHA-256 hash-chained tamper-evident audit stream, sliding-window API key rate limiter, Prisma `Setting` + `InMemoryZeroTrustStore`, and Vitest unit suite | — (wave commit) | Complete |
| 2 | Extend `server/src/modules/public-api/public-api.routes.ts` with public `GET /specs/openapi.json` alias before `requireAuth` (fixing CMS 404) and authenticated `/keys/:id/rotate`, `/sso/*`, `/security-policy*`, and `/audit-stream*` endpoints while preserving 100% of existing `/docs`, `/openapi.json`, `/verify`, and `/keys*` endpoints, plus full Express HTTP integration tests | — (wave commit) | Complete |

---

## Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `server/src/services/zero-trust-sso.service.ts` | Created | Implemented `ZeroTrustSsoService`, `ZeroTrustSsoError`, `WORKDO_SSO_PROVIDERS` & `WORKDO_SSO_PROVIDER_KEYS` (exact 9 WorkDo OAuth providers `google`, `microsoft`, `outlook`, `linkedin`, `facebook`, `twitter`, `github`, `slack`, `bitbucket` + `custom_oidc`), `PrismaZeroTrustStore` (`scope: "TENANT"`, `group: "zero_trust_sso"`), and `InMemoryZeroTrustStore`. Encrypted `clientSecret` via `CredentialVaultService.encryptJson` bound to `${tenantId}:sso_provider:${providerKey}` AAD with strictly masked reads (`CredentialVaultService.maskSecret`) and masked/blank preservation on updates; validated all custom OIDC endpoints and `redirectUri` via `assertSafeOutboundUrl` (HTTP 400 on SSRF/IMDS/loopback/RFC-1918/DNS rebinding); implemented PKCE S256 + HMAC-SHA256 signed anti-CSRF `state` with `timingSafeEqualString` verification (HTTP 401 on forged/expired state); implemented Zero-Trust Policy Engine (`isIpAllowed` IPv4 CIDR bitmask matcher, `sessionTimeoutMinutes` clamping `15..1440`, deterministic `ALLOW` / `CHALLENGE_2FA` / `DENY_IP_RESTRICTED` / `DENY_AUTH_METHOD`); implemented SHA-256 hash-chained tamper-evident Security Audit Stream (`AUDIT_CHAIN_GENESIS_HASH`, `computeAuditEventHash`, `appendAuditEvent`, `listAuditEvents`, `verifyAuditChain` catching metadata mutation, sequence gaps, and renumbered deletions); and added sliding-window `checkApiKeyRateLimit` (HTTP 429 `RATE_LIMIT_EXCEEDED`). |
| `server/src/modules/public-api/public-api.routes.ts` | Modified | Added public `GET /specs/openapi.json` BEFORE `requireAuth` (fixing CMS `public-api/page.tsx` line 87 404) while preserving `GET /docs`, `GET /openapi.json`, `POST /verify`, `GET /keys`, `POST /keys`, `POST /keys/:id/revoke`, and `DELETE /keys/:id`. Added authenticated tenant-scoped endpoints AFTER `requireAuth`: `POST /keys/:id/rotate` (revokes old key, mints replacement with identical name/scopes/rateLimit returning `rawKey` once, appends `"API_KEY_ROTATED"` to the hash-chained audit stream), `GET /sso/providers`, `PUT /sso/providers/:providerKey`, `POST /sso/providers/:providerKey/pkce-preview`, `GET /security-policy`, `PUT /security-policy`, `POST /security-policy/evaluate`, `GET /audit-stream`, and `POST /audit-stream/verify`. |
| `server/src/services/__tests__/zero-trust-sso.test.ts` | Created | Added 13 comprehensive Vitest unit and Express HTTP integration tests covering all 9 exact WorkDo OAuth providers + `custom_oidc`, AES-256-GCM Vault encryption + cross-tenant/cross-provider AAD isolation + masked reads + masked/blank secret preservation, SSRF blocking (`169.254.169.254`, `127.0.0.1`, `localhost`, `10.0.0.5`, DNS rebinding), PKCE S256 + timing-safe signed state verification (rejecting forged/tampered/expired state with HTTP 401 + open redirect blocking), IPv4 CIDR bitmask matching & deterministic Zero-Trust policy decisions (`DENY_IP_RESTRICTED`, `DENY_AUTH_METHOD`, `CHALLENGE_2FA`, `ALLOW`), tamper-evident SHA-256 audit chain integrity & tampering detection (1-character metadata edit, deleted middle record, renumbered deletion), sliding-window API key rate limiter (HTTP 429 + window recovery), cross-tenant isolation, Prisma `Setting` persistence, public `/specs/openapi.json` (200), 401 enforcement on all management routes, `/keys/:id/rotate`, and preservation of all legacy `/api/public-api/*` routes. |

---

## Deviations Applied

None — executed strictly within declared `files_modified`.

---

## Verification

| Check | Status | Evidence |
|-------|--------|----------|
| `npm --prefix server run test -- src/services/__tests__/zero-trust-sso.test.ts` | Pass | `Test Files 1 passed (1)`, `Tests 13 passed (13)` (exit 0) |
| `npm run typecheck:server` | Pass | `tsc -p tsconfig.json --noEmit` completed with 0 errors (exit 0) |

---

## Must-Haves Confirmed

- All 9 exact WorkDo OAuth/OIDC sign-in providers (`google`, `microsoft`, `outlook`, `linkedin`, `facebook`, `twitter`, `github`, `slack`, `bitbucket`) plus `custom_oidc` support PKCE S256 authorization URLs, timing-safe signed anti-CSRF state verification (`timingSafeEqualString`), `CredentialVaultService` AES-256-GCM encryption bound to `${tenantId}:sso_provider:${providerKey}` AAD with masked reads, and `assertSafeOutboundUrl` SSRF protection on custom OIDC and redirect URLs.
- Zero-Trust Policy Engine evaluates per-tenant 2FA enforcement (`enforce2faForAdmins`, `enforce2faForAllUsers`), `allowedAuthMethods`, `sessionTimeoutMinutes` (`15..1440`), and IPv4 CIDR allowlists returning deterministic `ALLOW`, `CHALLENGE_2FA`, `DENY_IP_RESTRICTED`, and `DENY_AUTH_METHOD` decisions.
- Tamper-evident hash-chained Security Audit Stream chains every event via `prevHash -> sha256(prevHash|seq|tenantId|action|timestamp|canonicalMetadata)` from genesis `"0".repeat(64)`, and `verifyAuditChain` detects any edited or deleted audit record.
- `public-api.routes.ts` exposes public `GET /specs/openapi.json` before `requireAuth` and authenticated `/keys/:id/rotate`, `/sso/*`, `/security-policy*`, and `/audit-stream*` after `requireAuth` while preserving 100% of existing `/docs`, `/openapi.json`, `/verify`, and `/keys*` endpoints.
