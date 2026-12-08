---
phase: 5
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/src/services/zero-trust-sso.service.ts
  - server/src/modules/public-api/public-api.routes.ts
  - server/src/services/__tests__/zero-trust-sso.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "All 9 exact WorkDo OAuth/OIDC sign-in providers (google, microsoft, outlook, linkedin, facebook, twitter, github, slack, bitbucket) plus custom_oidc support PKCE S256 authorization URLs, signed anti-CSRF state verification, CredentialVaultService AES-256-GCM secret encryption (masked reads), and assertSafeOutboundUrl SSRF validation on custom OIDC discovery/issuer URLs"
    - "Zero-Trust Policy Engine evaluates per-tenant 2FA enforcement (admins/all users), allowed auth methods, and IPv4 CIDR allowlists returning deterministic ALLOW / CHALLENGE_2FA / DENY_IP_RESTRICTED / DENY_AUTH_METHOD decisions"
    - "Tamper-evident hash-chained Security Audit Stream links every event via prevHash -> sha256(prevHash + canonicalEvent) so verifyAuditChain detects any altered or deleted audit record"
    - "public-api.routes.ts fixes the /specs/openapi.json alias, adds /keys/:id/rotate, /sso/*, /security-policy, and /audit-stream while preserving 100% of existing /docs, /openapi.json, /verify, and /keys* endpoints"
  artifacts:
    - "server/src/services/zero-trust-sso.service.ts exists and exports ZeroTrustSsoService and WORKDO_SSO_PROVIDERS"
    - "server/src/modules/public-api/public-api.routes.ts exposes /specs/openapi.json, /keys/:id/rotate, /sso/*, /security-policy, and /audit-stream"
    - "server/src/services/__tests__/zero-trust-sso.test.ts passes under vitest"
  key_links:
    - "zero-trust-sso.service.ts uses CredentialVaultService and assertSafeOutboundUrl from ./security/* and timingSafeEqualString from ../lib/crypto-config"
    - "public-api.routes.ts delegates SSO hub, Zero-Trust policy evaluation, hash-chained audit verification, and key rotation cleanly"
---

# Plan 5.3: Zero-Trust SSO Hub (9 OAuth/OIDC Providers), 2FA/CIDR Policy Engine & Scoped Public API Hardening

<objective>
Consolidate WorkDo's Security, 9 Social/Enterprise OAuth Sign-In Providers (`Google`, `Microsoft`, `Outlook`, `LinkedIn`, `Facebook`, `Twitter`, `GitHub`, `Slack`, `Bitbucket`), `Google Authentication` (2FA enforcement), `Activity Log` (tamper-evident hash chain), and `Public API` portal into one Zero-Trust Security & SSO Hub wired onto `/api/public-api`.

Purpose: Provide enterprise tenants with Vault-encrypted OAuth/OIDC SSO with PKCE S256, deterministic 2FA + CIDR Zero-Trust enforcement, cryptographic tamper-evident security logs, and rotated/rate-limited scoped API keys.
Output: `ZeroTrustSsoService`, extended `public-api.routes.ts`, and passing Vitest suite (`zero-trust-sso.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/lib/crypto-config.ts
- server/src/modules/public-api/public-api.routes.ts
- server/src/modules/public-api/public-api.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build ZeroTrustSsoService (9 OAuth/OIDC providers + PKCE + 2FA/CIDR policy + tamper-evident hash-chained audit stream)</name>
  <files>server/src/services/zero-trust-sso.service.ts, server/src/services/__tests__/zero-trust-sso.test.ts</files>
  <action>
    1. Create `server/src/services/zero-trust-sso.service.ts`:
       - Export `WORKDO_SSO_PROVIDERS` covering all 9 exact WorkDo OAuth providers + `custom_oidc`:
         `google`, `microsoft`, `outlook`, `linkedin`, `facebook`, `twitter`, `github`, `slack`, `bitbucket`, `custom_oidc`
         Each entry specifies `providerKey`, `name`, `protocol` (`oidc` | `oauth2`), `authorizeEndpoint`, `tokenEndpoint`, `defaultScopes`, `supportsPkce`, and `requiredFields`.
       - **Tenant SSO Hub**:
         - `listSsoProviders(tenantId)`: returns all 10 providers with live `configured`, `enabled`, `autoProvisionRole`, `allowedDomains`, and strictly masked secrets (`CredentialVaultService.maskSecret`).
         - `saveSsoProviderConfig(tenantId, providerKey, { clientId, clientSecret?, issuerUrl?, authorizeUrl?, tokenUrl?, allowedDomains?, autoProvisionRole?, enabled }, actor)`:
           - Validates any custom `issuerUrl` / `authorizeUrl` / `tokenUrl` via `assertSafeOutboundUrl` (HTTP 400 on SSRF/IMDS/loopback/private IP/DNS rebinding).
           - Encrypts `clientSecret` via `CredentialVaultService.encryptJson` bound to `${tenantId}:sso_provider:${providerKey}` AAD; preserves existing secret when masked placeholder/blank is submitted.
           - Appends an immutable audit event `"SSO_PROVIDER_UPDATED"` to the tenant's hash-chained audit stream.
         - `createPkceAuthorizationRequest(tenantId, providerKey, { redirectUri, returnPath? })`: validates `redirectUri` via `assertSafeOutboundUrl`, generates 32-byte `codeVerifier` + SHA-256 Base64URL `codeChallenge` (`S256`) + HMAC-SHA256 signed `state` token (with expiry & nonce) and `verifySignedState(stateToken)` using `timingSafeEqualString` (rejects forged/expired state with HTTP 401).
       - **Zero-Trust Security Policy Engine**:
         - `getSecurityPolicy(tenantId)` / `saveSecurityPolicy(tenantId, policy, actor)`: manages `enforce2faForAdmins`, `enforce2faForAllUsers`, `allowedAuthMethods` (`password`, `sso`, `api_key`, `passkey`), `sessionTimeoutMinutes` (clamped 15..1440), `ipAllowlistCidr` (validated IPv4 CIDR/IP strings like `203.0.113.0/24` or `198.51.100.42`), and `requireTurnstileOnPublicForms`.
         - `isIpAllowed(clientIp, cidrs)`: accurate IPv4 CIDR bitmask matcher (returns `true` if `cidrs` is empty, `false` if malformed or outside all CIDRs).
         - `evaluateAccessPolicy(tenantId, { clientIp, roles, hasTotpEnabled, authMethod })`: returns deterministic decision `{ decision: "ALLOW" | "CHALLENGE_2FA" | "DENY_IP_RESTRICTED" | "DENY_AUTH_METHOD", reasons: string[] }`.
       - **Tamper-Evident Hash-Chained Security Audit Stream**:
         - `appendAuditEvent(tenantId, { action, actorId, actorEmail?, resourceType, resourceId?, ipAddress?, metadata? })`: computes `eventHash = sha256(prevHash + "|" + seq + "|" + tenantId + "|" + action + "|" + timestamp + "|" + canonicalMetadata)` starting from genesis `"0".repeat(64)`.
         - `listAuditEvents(tenantId, limit?)` & `verifyAuditChain(tenantId)`: walks the full tenant audit chain recomputing every `eventHash` and checking `entry.prevHash === expectedPrevHash`, returning `{ valid, totalEvents, brokenAtSeq, brokenReason }`.
       - **Scoped API Key Rate-Limit Evaluator**:
         - `checkApiKeyRateLimit(keyId, limitPerMinute)`: sliding-window counter returning `{ allowed, remaining, retryAfterSeconds }` (throws HTTP `429` when exceeded).
       - Persist per-tenant cleanly via Prisma `Setting` (`scope: "TENANT"`, `group: "zero_trust_sso"`) + injectable `InMemoryZeroTrustStore`.
    2. Create `server/src/services/__tests__/zero-trust-sso.test.ts` testing:
       - All 9 exact WorkDo OAuth providers + `custom_oidc`, PKCE S256 + signed anti-CSRF state verification (rejecting forged/tampered state with 401), Vault encryption + tenant AAD isolation + masked reads, and SSRF blocking on custom OIDC `issuerUrl` (`http://169.254.169.254`, `http://127.0.0.1`, DNS rebinding).
       - Zero-Trust policy decisions (`DENY_IP_RESTRICTED` outside CIDR, `CHALLENGE_2FA` when admin lacks TOTP, `DENY_AUTH_METHOD`, `ALLOW` when compliant).
       - Tamper-evident hash-chained audit stream passing when intact and detecting a 1-character modified metadata field or deleted middle record (`valid: false, brokenAtSeq`).
       - Sliding-window API key rate limiter (`HTTP 429` when over quota) + cross-tenant isolation.
    AVOID: Returning raw OAuth secrets or allowing unsigned state parameters.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/zero-trust-sso.test.ts && npm run typecheck:server</verify>
  <done>All Zero-Trust SSO, policy, audit chain, and rate-limit unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Extend public-api.routes.ts with /specs/openapi.json alias, key rotation, /sso/*, /security-policy, and /audit-stream</name>
  <files>server/src/modules/public-api/public-api.routes.ts, server/src/services/__tests__/zero-trust-sso.test.ts</files>
  <action>
    1. Inspect `server/src/modules/public-api/public-api.routes.ts` and preserve ALL 6 existing endpoints (`GET /docs`, `GET /openapi.json`, `POST /verify`, `GET /keys`, `POST /keys`, `POST /keys/:id/revoke`, `DELETE /keys/:id`).
    2. Add `GET /specs/openapi.json` BEFORE `requireAuth` (fixing the 404 from `CMS/src/app/(workspace)/public-api/page.tsx` line 87!).
    3. Add authenticated tenant-scoped endpoints AFTER `requireAuth`:
       - `POST /keys/:id/rotate` (revokes old key and creates a replacement key with the same name/scopes/rateLimit returning `rawKey` ONCE, appending `"API_KEY_ROTATED"` to the hash-chained security audit stream)
       - `GET /sso/providers`, `PUT /sso/providers/:providerKey`, `POST /sso/providers/:providerKey/pkce-preview`
       - `GET /security-policy`, `PUT /security-policy`, `POST /security-policy/evaluate`
       - `GET /audit-stream`, `POST /audit-stream/verify`
    4. Extend `server/src/services/__tests__/zero-trust-sso.test.ts` with Express HTTP integration tests covering `/specs/openapi.json` (200 public), `/sso/providers` (401 unauthenticated, 200 masked with JWT, 400 SSRF on custom_oidc), `/security-policy/evaluate`, `/audit-stream/verify`, and preservation of all legacy `/api/public-api/*` routes.
    AVOID: Exposing any management endpoint before `requireAuth` or breaking existing `/keys` responses.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/zero-trust-sso.test.ts && npm run typecheck:server</verify>
  <done>All Zero-Trust SSO and Public API router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/zero-trust-sso.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] All 9 WorkDo SSO providers + custom_oidc work with PKCE S256 & Vault, hash-chained audit detects tampering, and `/specs/openapi.json` returns 200
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
