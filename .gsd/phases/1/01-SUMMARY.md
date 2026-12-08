# Phase 1, Plan 1.1 Summary — Unified Credential Vault, SSRF Egress Guard & Widget HTML Sanitizer

- **Status:** Completed (TDD Red → Green verified)
- **Plan:** `.gsd/phases/1/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Created

1. **`server/src/services/security/credential-vault.service.ts`**
   - **Exports:** `CredentialVaultService`, `CredentialVaultError`, `CredentialVaultErrorCode`, `VaultKeyOptions`, `VaultRotateOptions`, `MaskSecretOptions`
   - **Key Methods:** `encryptJson`, `decryptJson`, `encryptString`, `decryptString`, `rotateSecretEnvelope`, `maskSecret`, `isEncryptedEnvelope`
   - **Security Controls:** AES-256-GCM with fresh 12-byte random IV and 16-byte auth tag in versioned envelope format `v1:<ivB64>:<tagB64>:<cipherB64>`; domain-separated 32-byte key derivation via HKDF-SHA256 from `getSettingsEncryptionKeys()` in `server/src/lib/crypto-config.ts` (fail-closed `CryptoConfigurationError` in production when keys are unset or < 32 chars); GCM Additional Authenticated Data (AAD) bound to `${tenantId}:${namespace}` preventing cross-tenant and cross-namespace ciphertext replay; safe secret masking (`****...<last4>` by default, `****` for secrets ≤ 8 chars, optional allowlisted non-secret prefix preservation).

2. **`server/src/services/security/ssrf-guard.service.ts`**
   - **Exports:** `assertSafeOutboundUrl`, `verifyHmacSignature`, `computeHmacSignature`, `isBlockedIpAddress`, `SsrfGuardService`, `SsrfGuardError`, `SsrfBlockReason`, `SsrfGuardOptions`, `SafeOutboundUrlResult`, `DnsLookupFn`, `DnsLookupAddress`, `HmacAlgorithm`
   - **Security Controls:** Strict WHATWG `URL` parsing; enforces `https:` in production (`http:` only permitted outside production with explicit `allowHttpInDev: true`); rejects embedded credentials, non-http(s) schemes (`file:`, `ftp:`, `gopher:`, `javascript:`, `data:`), localhost/internal/single-label hostnames, and resolves all DNS A/AAAA records via `dns.promises.lookup(hostname, { all: true })` (injectable for deterministic testing). Mathematically blocks loopback, unspecified, RFC-1918 (`10/8`, `172.16/12`, `192.168/16`), CGNAT (`100.64/10`), link-local/IMDS (`169.254/16`, `fe80::/10`), ULA (`fc00::/7`, including `fd00:ec2::254`), multicast, decimal/hex/octal/short IPv4 encodings, IPv4-mapped IPv6 (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`), 6to4 (`2002::/16`), and deprecated IPv4-compatible (`::/96`). Constant-time SHA-256/SHA-512 HMAC verification via `timingSafeEqualHex` from `server/src/lib/crypto-config.ts` with strict hex and exact-length pre-validation.

3. **`server/src/services/security/html-sanitizer.service.ts`**
   - **Exports:** `sanitizeWidgetEmbed`, `validateChatProviderConfig`, `sanitizeTemplateHtml`, `HtmlSanitizerService`, `HtmlSanitizerError`, `HtmlSanitizerErrorCode`, `ChatWidgetProvider`, `ChatWidgetProviderConfig`, `SafeWidgetEmbedDescriptor`, `SanitizeWidgetOptions`, `SanitizeTemplateHtmlOptions`
   - **Security Controls:** Validates structured chat provider configs (`tawkto`, `crisp`, `intercom`, `zendesk`, `freshchat`, `tidio`, `hubspot`) into parameterized `{ provider, safeEmbedUrl, cspFrameSrc, sandboxAttributes, params }` descriptors; fails closed on `<script>` tags, inline `on*=` event handlers, `srcdoc=`, `javascript:`/`vbscript:`/`data:`/`blob:`/`file:` URIs (including whitespace and HTML-entity obfuscations), and untrusted iframe origins; provides allowlist-based `sanitizeTemplateHtml` with fixed-point dangerous container stripping and sandboxed allowlisted HTTPS iframe preservation.

4. **`server/src/services/security/__tests__/security-foundation.test.ts`**
   - Comprehensive Vitest security suite using real Node `crypto` (zero crypto mocking), deterministic mock DNS resolvers, and real tamper/SSRF/HMAC/XSS bypass vectors.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| TDD Red | `npm --prefix server run test -- src/services/security/__tests__/security-foundation.test.ts` | Failed as expected before module creation (exit 1, missing module) |
| TDD Green (Vitest) | `npm --prefix server run test -- src/services/security/__tests__/security-foundation.test.ts` | **PASS — 1 test file, 23 / 23 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Tenant secrets encrypted at rest with AES-256-GCM + tenant/namespace AAD and safely masked on read APIs
- [x] Outbound URLs targeting localhost, RFC-1918, CGNAT, link-local, cloud metadata, or obfuscated/IPv6-mapped private IPs rejected before dial
- [x] Untrusted chat widget and template HTML strips/rejects script tags, inline event handlers, and `javascript:`/`data:` URIs while preserving allowlisted HTTPS iframe origins
- [x] HMAC webhook verification uses constant-time comparison via `timingSafeEqualHex` in `server/src/lib/crypto-config.ts`
