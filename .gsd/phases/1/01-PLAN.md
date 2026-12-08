---
phase: 1
plan: 1
wave: 1
type: tdd
depends_on: []
files_modified:
  - server/src/services/security/credential-vault.service.ts
  - server/src/services/security/ssrf-guard.service.ts
  - server/src/services/security/html-sanitizer.service.ts
  - server/src/services/security/__tests__/security-foundation.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Tenant secrets are encrypted at rest with AES-256-GCM authenticated encryption and returned masked on read APIs"
    - "Tenant-supplied outbound URLs pointing to localhost, RFC-1918 private networks, link-local, or cloud metadata IPs are rejected before socket dial"
    - "Untrusted chat widget or template HTML strips script tags, event handlers, and javascript: URIs while preserving safe allowlisted iframe origins"
    - "HMAC webhook signature verification uses constant-time comparison via crypto-config.ts"
  artifacts:
    - "server/src/services/security/credential-vault.service.ts exists and exports CredentialVaultService"
    - "server/src/services/security/ssrf-guard.service.ts exists and exports assertSafeOutboundUrl and verifyHmacSignature"
    - "server/src/services/security/html-sanitizer.service.ts exists and exports sanitizeWidgetEmbed"
    - "server/src/services/security/__tests__/security-foundation.test.ts passes under vitest"
  key_links:
    - "credential-vault.service.ts derives encryption keys via server/src/lib/crypto-config.ts"
    - "ssrf-guard.service.ts reuses timingSafeEqualHex from server/src/lib/crypto-config.ts"
---

# Plan 1.1: Unified Credential Vault, SSRF Egress Guard & Widget HTML Sanitizer

<objective>
Establish the foundational, zero-trust security primitives required by all Master HRMS unified platform suites (AI Gateway, Payment Orchestrator, Omnichannel Messaging, OAuth SSO, and Live Chat Widgets), directly remediating the security defects surfaced across the 328 WorkDo Dash SaaS Add-Ons audit.

Purpose: Eliminate plaintext credential exposure, SSRF on custom tenant gateway/webhook URLs (e.g., PowerTranz/BTCPay/UddoktaPay/ZKTeco), missing webhook HMAC verification, and Stored XSS on third-party chat widget embeds.
Output: Three reusable, unit-tested backend security services under `server/src/services/security/`.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/lib/crypto-config.ts
- server/src/services/settings/settings.service.ts
- docs/workdo-dash-saas-research/REA_EVIDENCE_LEDGER.md
</context>

<tasks>

<task type="auto">
  <name>Write failing Vitest specification for Credential Vault, SSRF Guard, and Widget HTML Sanitizer (TDD Red)</name>
  <files>server/src/services/security/__tests__/security-foundation.test.ts</files>
  <action>
    Create a comprehensive Vitest test suite covering:
    1. `CredentialVaultService`: round-trip AES-256-GCM encrypt/decrypt with random 12-byte IV + auth tag; tamper detection (mutated ciphertext/tag throws); tenant AAD binding (decrypting tenant A's ciphertext with tenant B's `tenantId` MUST fail); safe masking (`sk-proj-****...1234`) returning no raw secret characters beyond last 4.
    2. `assertSafeOutboundUrl` & `verifyHmacSignature`: allow valid public HTTPS URLs; reject `http://127.0.0.1`, `http://localhost`, `http://169.254.169.254/latest/meta-data`, `http://10.0.0.5`, `http://192.168.1.1`, `http://[::1]`, `file:///etc/passwd`, and non-http(s) schemes; verify valid SHA-256/SHA-512 HMAC hex signatures and reject tampered/wrong-length signatures using constant-time comparison.
    3. `sanitizeWidgetEmbed`: reject `<script>alert(1)</script>`, `onerror=`, `javascript:` hrefs, and arbitrary untrusted iframes; allow strictly validated widget provider configs (e.g., Tawk.to propertyId/widgetId, Crisp websiteId) rendered into safe parameterized descriptors rather than raw HTML.
    AVOID: Mocking Node `crypto` or testing only happy paths, because real tamper/SSRF/XSS bypass vectors must fail closed.
  </action>
  <verify>npm --prefix server run test -- src/services/security/__tests__/security-foundation.test.ts</verify>
  <done>Test file exists and runs in Vitest (initially failing because target modules are not yet created).</done>
</task>

<task type="auto">
  <name>Implement CredentialVaultService, SsrfGuardService, and HtmlSanitizerService (TDD Green)</name>
  <files>server/src/services/security/credential-vault.service.ts, server/src/services/security/ssrf-guard.service.ts, server/src/services/security/html-sanitizer.service.ts</files>
  <action>
    1. `credential-vault.service.ts`: Implement `CredentialVaultService` using Node `crypto` `aes-256-gcm`, deriving a 32-byte key via `server/src/lib/crypto-config.ts` (never hardcoded production secrets) and binding `tenantId + ":" + namespace` as GCM Additional Authenticated Data (AAD) so ciphertext cannot be replayed across tenants. Provide `encryptJson`, `decryptJson`, `maskSecret`, and `rotateSecretEnvelope` with versioned envelope format `v1:<ivB64>:<tagB64>:<cipherB64>`.
    2. `ssrf-guard.service.ts`: Implement `assertSafeOutboundUrl(rawUrl, options)` parsing with `new URL()`, enforcing `https:` in production (optional `allowHttpInDev`), resolving DNS via `dns.promises.lookup(hostname, { all: true })` (with injectable resolver for deterministic unit tests), and rejecting any resolved IPv4/IPv6 address in loopback, RFC-1918 (`10/8`, `172.16/12`, `192.168/16`), CGNAT (`100.64/10`), link-local (`169.254/16`, `fe80::/10`), ULA (`fc00::/7`), or IPv4-mapped IPv6 (`::ffff:127.0.0.1`). Export `verifyHmacSignature(payload, signatureHex, secret, algorithm)` using `timingSafeEqualHex` from `../../lib/crypto-config`.
    3. `html-sanitizer.service.ts`: Implement `sanitizeWidgetEmbed` and `validateChatProviderConfig` that strictly reject raw `<script>`, inline `on*=` attributes, `javascript:`/`data:` URIs, and unknown iframe hosts, outputting an allowlisted structured descriptor `{ provider, safeEmbedUrl, cspFrameSrc }`.
    AVOID: Regex-only URL checks without IP-range parsing (vulnerable to decimal/hex/IPv6-mapped bypasses like `http://2130706433` or `http://[::ffff:169.254.169.254]`), and avoid `==`/`===` for HMAC comparison (vulnerable to timing attacks).
  </action>
  <verify>npm --prefix server run test -- src/services/security/__tests__/security-foundation.test.ts && npm run typecheck:server</verify>
  <done>All security unit tests pass (GREEN) and `typecheck:server` exits 0 with zero TypeScript errors.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/security/__tests__/security-foundation.test.ts` passes 100%
- [ ] `npm run typecheck:server` exits 0
- [ ] Cross-tenant AAD decryption failure, IPv4/IPv6 SSRF blocking, HMAC verification, and XSS stripping are empirically proven by passing tests
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] All 4 must-haves confirmed with zero regressions
</success_criteria>
