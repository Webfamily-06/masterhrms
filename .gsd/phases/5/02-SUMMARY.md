# Phase 5, Plan 5.2 Summary — Unified 4-Provider Cloud Storage OAuth Vault, Expiring File Shares & Versioned Knowledge Base

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/5/02-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/cloud-drive-vault.service.ts`**
   - **4-Provider Cloud Storage Catalog (`CLOUD_STORAGE_PROVIDERS`, `CLOUD_STORAGE_PROVIDER_KEYS`):** Registered all 4 exact cloud storage OAuth providers (`google_drive`, `onedrive`, `dropbox`, `box`) with canonical OAuth authorization URLs, token endpoints, default scopes, required config fields, and provider-specific offline consent parameters.
   - **Cloud Drive OAuth Vault (`CloudDriveVaultService`):**
     - `listCloudDrives(tenantId)`: Returns all 4 providers with live `configured`/`connected` state, linked `accountEmail`, live `syncedFileCount`, and strictly masked secrets via `CredentialVaultService.maskSecret` (zero plaintext secrets or Vault envelopes exposed).
     - `saveCloudDriveConfig(tenantId, providerKey, input, actor, options)`: Validates `customEndpointUrl` against SSRF via `assertSafeOutboundUrl`, merges partial updates cleanly, encrypts `clientSecret`, `accessToken`, and `refreshToken` via `CredentialVaultService.encryptJson` bound to `${tenantId}:cloud_drive:${providerKey}` AAD, and returns masked config.
     - `generateOAuthPkceStart(tenantId, providerKey, redirectUri, options)` & `verifyOAuthState(...)`: Validates `redirectUri` via `assertSafeOutboundUrl`, generates RFC 7636 32-byte `codeVerifier` + Base64URL SHA-256 `codeChallenge` (`codeChallengeMethod: "S256"`), encrypts `codeVerifier` at rest via Vault (`${tenantId}:cloud_drive_pkce:${providerKey}`), signs anti-CSRF `state` with HKDF-derived HMAC-SHA256, and returns `{ providerKey, authorizeUrl, state, codeChallenge, codeChallengeMethod: "S256", expiresAt }`.
     - `indexCloudFileLink(...)` & `listIndexedFiles(...)`: Validates `webUrl` via `assertSafeOutboundUrl`, idempotently upserts by `(providerKey, externalFileId)`, and supports unified cross-cloud filtering & search.
   - **Expiring Password-Protected Public File Shares:**
     - `createSecureShare(tenantId, input)`: Generates a 32-byte URL-safe share token returned **ONCE** on creation; stores ONLY `sha256(token)` (`tokenHash`) and optional salted `crypto.scryptSync(password, salt, 32)` (`salt:hash`) password hash.
     - `inspectPublicShare(rawToken, options)`: Constant-time SHA-256 hash lookup (`timingSafeEqualHex`), returns HTTP `410` (`SHARE_REVOKED` / `SHARE_EXPIRED` / `SHARE_DOWNLOAD_LIMIT_REACHED`) when revoked, expired, or exhausted, and returns strictly non-sensitive metadata `{ fileName, mimeType, sizeBytes, requiresPassword, remainingDownloads, expiresAt }` (never leaking tenant IDs, internal paths, or hashes).
     - `accessPublicShare(rawToken, input)`: Enforces revoked/expired/download-cap (HTTP `410`), verifies scrypt password in constant time via `crypto.timingSafeEqual` (HTTP `401` `INVALID_SHARE_PASSWORD` on mismatch without consuming download quota), increments `downloadCount`, appends audit log entry, and returns an authorized download grant envelope.
     - `listShares(tenantId)` & `revokeShare(tenantId, shareId, actor)`: Strictly tenant-scoped management never exposing raw tokens, token hashes, or password hashes.
   - **Versioned XSS-Safe Knowledge Base Engine (`KbRevisionService`):**
     - `sanitizeArticleContent(htmlOrText)`: Strips `<script>`, `onerror=`/`onclick=`/`onload=`, `javascript:`/`data:` URIs, `<svg>`, `<style>`, and `<iframe>` via `HtmlSanitizerService.sanitizeTemplateHtml(..., { allowIframes: false })` while preserving safe headings, paragraphs, lists, links, tables, and code blocks.
     - `recordRevision(...)`, `listRevisions(...)`, and `getRevisionForRollback(...)`: Persists incremental revisions (`v1`, `v2`, ...) with SHA-256 `contentHash` and append-only one-click rollback creating a new restoration revision (`restoredFromRevisionId`).
     - `recordArticleVote(...)` & `getArticleVoteStats(...)`: Tracks per-voter deduplicated helpfulness votes (with vote switching) returning `{ helpfulCount, unhelpfulCount, totalVotes, helpfulRatio }`.
   - **Persistence (`PrismaCloudDriveKbStore` + `InMemoryCloudDriveKbStore`):** Persists per-tenant state in Prisma `Setting` (`scope: "TENANT"`, `group: "cloud_drive_kb"`), with injectable `InMemoryCloudDriveKbStore` for deterministic DB-free tests.

2. **`server/src/routes/tenant-storage.routes.ts`**
   - Preserved 100% of existing tenant storage summary, breakdown, analytics, users, teams, departments, maintenance/reconcile, quotas, activity, dashboard, retention/holds, and dedicated R2 routes intact.
   - Mounted **2** unauthenticated public share routes (no `requireAuth` on these two endpoints ONLY):
     - `GET /public/shares/:token`
     - `POST /public/shares/:token/access`
   - Mounted **8** authenticated tenant-admin routes (`requireAuth` + `isAdmin` check):
     - `GET /cloud-drives`
     - `GET /cloud-drives/files`
     - `PUT /cloud-drives/:providerKey`
     - `POST /cloud-drives/:providerKey/oauth-start`
     - `POST /cloud-drives/:providerKey/files`
     - `GET /shares`
     - `POST /shares`
     - `POST /shares/:shareId/revoke`

3. **`server/src/routes/knowledge-base.routes.ts`**
   - Preserved 100% of existing `/categories`, `/articles`, and `/articles/:idOrSlug` routes intact.
   - Updated `POST /articles` and added `PUT /articles/:id` to sanitize `content` (and `summary`) via `KbRevisionService.sanitizeArticleContent` and automatically snapshot revisions via `KbRevisionService.recordRevision`.
   - Added `GET /articles/:id/revisions` and `POST /articles/:id/revisions/:revisionId/rollback` (applying restored snapshot back onto live article).
   - Upgraded `POST /articles/:id/vote` to record voter-deduplicated helpfulness telemetry via `KbRevisionService.recordArticleVote` and sync `helpfulCount`/`notHelpfulCount` onto the persisted article.

4. **`server/src/services/__tests__/cloud-drive-kb.test.ts`**
   - Added **11** Vitest unit & Express HTTP integration tests covering all 4 cloud drive providers, Vault AES-256-GCM encryption + cross-tenant/cross-provider AAD isolation + masked reads, RFC 7636 PKCE S256 generation + encrypted verifier verification + anti-CSRF signed state validation, SSRF blocking (IMDS, loopback, RFC-1918, localhost, DNS rebinding on custom endpoints, redirect URIs, and indexed file links), cross-cloud file indexing/search, expiring password-protected public shares (SHA-256 token hash only, salted scrypt verification, HTTP 401 bad password, HTTP 200 valid access, HTTP 410 download limit / expiry / instant revocation, cross-tenant isolation), KB XSS sanitization, multi-version revisions + one-click rollback, helpfulness voting, and full Express HTTP router integration tests (including 401/403 auth checks and unauthenticated `/public/shares/:token*` access).

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/cloud-drive-kb.test.ts` | **PASS — 1 test file, 11 / 11 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] All 4 Cloud Storage OAuth Vault providers (`google_drive`, `onedrive`, `dropbox`, `box`) support PKCE S256 authorization URLs, `CredentialVaultService` AES-256-GCM encrypted credentials/tokens (masked reads, tenant+provider AAD), and `assertSafeOutboundUrl` SSRF validation on custom endpoints, redirect URIs, and indexed file links
- [x] Public File Share Links store tokens ONLY as SHA-256 hashes, verify optional scrypt-salted passwords with `crypto.timingSafeEqual` (HTTP 401 on wrong password), enforce `expiresAt` and `maxDownloads` caps + instant revocation (HTTP 410), and expose `/public/shares/:token` & `/public/shares/:token/access` without `requireAuth` while keeping all existing storage routes protected
- [x] Knowledge Base articles strip XSS payloads via `HtmlSanitizerService` on create/update, record versioned revision snapshots with append-only one-click rollback, and track deduplicated helpfulness voting while preserving all existing `/api/knowledge-base/*` routes
