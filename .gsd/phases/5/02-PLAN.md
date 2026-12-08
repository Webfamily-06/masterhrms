---
phase: 5
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/services/cloud-drive-vault.service.ts
  - server/src/routes/tenant-storage.routes.ts
  - server/src/routes/knowledge-base.routes.ts
  - server/src/services/__tests__/cloud-drive-kb.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "All 4 Cloud Storage OAuth Vault providers (google_drive, onedrive, dropbox, box) support PKCE S256 authorization URLs, CredentialVaultService AES-256-GCM encrypted credentials/tokens (masked reads), and assertSafeOutboundUrl SSRF validation on custom endpoints"
    - "Public File Share Links store tokens only as SHA-256 hashes, verify optional scrypt-salted passwords (HTTP 401 on wrong password), enforce expiresAt and maxDownloads caps (HTTP 410 when expired or exhausted), and support instant revocation"
    - "Knowledge Base articles strip XSS payloads via HtmlSanitizerService on create/update, record versioned revision snapshots with one-click rollback, and track helpfulness voting while preserving all existing /api/knowledge-base/* and /api/tenant/storage/* routes"
  artifacts:
    - "server/src/services/cloud-drive-vault.service.ts exists and exports CloudDriveVaultService, CLOUD_STORAGE_PROVIDERS, and KbRevisionService"
    - "server/src/routes/tenant-storage.routes.ts exposes /cloud-drives/*, /shares/*, and unauthenticated /public/shares/:token* routes while preserving all existing storage quota/analytics routes"
    - "server/src/routes/knowledge-base.routes.ts exposes revision history, rollback, helpfulness voting, and XSS sanitization on articles"
    - "server/src/services/__tests__/cloud-drive-kb.test.ts passes under vitest"
  key_links:
    - "cloud-drive-vault.service.ts uses CredentialVaultService, assertSafeOutboundUrl, and HtmlSanitizerService from ./security/*"
    - "tenant-storage.routes.ts and knowledge-base.routes.ts delegate cloud drive vault, secure file shares, and KB revision/voting operations cleanly"
---

# Plan 5.2: Unified 4-Provider Cloud Storage OAuth Vault, Expiring File Shares & Versioned Knowledge Base

<objective>
Consolidate WorkDo's Cloud Storage (`Google Drive`, `OneDrive`, `Dropbox`, `Box`), `File Sharing`, `Document Template`, and `Internal Knowledge (KB)` add-ons into a single Vault-encrypted Cloud Storage OAuth Hub, expiring password-protected file share engine, and versioned XSS-safe Knowledge Base.

Purpose: Eliminate plaintext cloud OAuth tokens and unexpiring public file URLs while adding full revision history, rollback, and helpfulness telemetry to Master HRMS's Knowledge Base.
Output: `CloudDriveVaultService` + `KbRevisionService`, extended `tenant-storage.routes.ts` & `knowledge-base.routes.ts`, and passing Vitest suite (`cloud-drive-kb.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/services/security/html-sanitizer.service.ts
- server/src/routes/tenant-storage.routes.ts
- server/src/routes/knowledge-base.routes.ts
</context>

<tasks>

<task type="auto">
  <name>Build CloudDriveVaultService (4 OAuth cloud drives + PKCE + expiring password-protected shares) and KbRevisionService</name>
  <files>server/src/services/cloud-drive-vault.service.ts, server/src/services/__tests__/cloud-drive-kb.test.ts</files>
  <action>
    1. Create `server/src/services/cloud-drive-vault.service.ts`:
       - Export `CLOUD_STORAGE_PROVIDERS` for all 4 exact providers: `google_drive`, `onedrive`, `dropbox`, `box` (each with OAuth authorization URL, token endpoint, default scopes, and required config fields).
       - **Cloud Drive OAuth Vault**:
         - `listCloudDrives(tenantId)`: returns all 4 providers with live configured/connected state, linked account email, synced file count, and strictly masked secrets (`CredentialVaultService.maskSecret`).
         - `saveCloudDriveConfig(tenantId, providerKey, { clientId, clientSecret?, accessToken?, refreshToken?, customEndpointUrl?, rootFolderPath?, enabled }, actor)`: validates `customEndpointUrl` via `assertSafeOutboundUrl` if provided, encrypts `clientSecret`, `accessToken`, and `refreshToken` via `CredentialVaultService.encryptJson` bound to `${tenantId}:cloud_drive:${providerKey}` AAD, and returns masked config.
         - `generateOAuthPkceStart(tenantId, providerKey, redirectUri)`: validates `redirectUri` via `assertSafeOutboundUrl` (allowing HTTPS public callback), generates 32-byte `codeVerifier` + Base64URL SHA-256 `codeChallenge` (PKCE S256) and signed anti-CSRF `state`, returns `{ authorizeUrl, state, codeChallengeMethod: "S256" }`.
         - `indexCloudFileLink(tenantId, providerKey, { externalFileId, name, mimeType, sizeBytes, webUrl, folderPath? })` & `listIndexedFiles(tenantId, providerKey?)`: validates `webUrl` via `assertSafeOutboundUrl` and indexes files for unified cross-cloud search.
       - **Expiring Password-Protected Public File Shares**:
         - `createSecureShare(tenantId, { fileName, fileId?, storageProvider, mimeType?, sizeBytes?, password?, maxDownloads?, expiresInHours?, createdBy })`:
           - Generates random 32-byte URL-safe token returned **ONCE** on creation; stores ONLY `sha256(token)` (`tokenHash`).
           - If `password` is supplied, hashes it with `crypto.scryptSync(password, salt, 32)` (`salt:hash`, never plaintext!).
         - `inspectPublicShare(rawToken)`: constant-time SHA-256 hash lookup; returns HTTP `410` (`SHARE_EXPIRED` / `SHARE_REVOKED` / `SHARE_DOWNLOAD_LIMIT_REACHED`) when expired, revoked, or exhausted; returns non-sensitive metadata `{ fileName, mimeType, sizeBytes, requiresPassword, remainingDownloads, expiresAt }` (never leaking internal paths or password hashes).
         - `accessPublicShare(rawToken, { password?, ipAddress? })`: checks revoked/expired/limit (HTTP 410), verifies scrypt password in constant time (`crypto.timingSafeEqual`, HTTP 401 `INVALID_SHARE_PASSWORD` on mismatch), increments `downloadCount`, appends audit timestamp, and returns authorized download envelope.
         - `revokeShare(tenantId, shareId, actor)` & `listShares(tenantId)` (never exposing raw token or password hash).
       - **Knowledge Base Revisions & Voting (`KbRevisionService`)**:
         - `sanitizeArticleContent(htmlOrText)`: sanitizes KB article body via `HtmlSanitizerService.sanitizeWidgetHtml` (stripping `<script>`, `onerror=`, `javascript:` URLs while preserving safe headings/lists/links/code).
         - `recordRevision(tenantId, articleId, { title, content, summary?, editedBy })`: stores incremental version (`v1`, `v2`, ...) with SHA-256 content hash.
         - `listRevisions(tenantId, articleId)`, `getRevisionForRollback(tenantId, articleId, revisionId)` (records new revision restoring the target snapshot cleanly), and `recordArticleVote(tenantId, articleId, { voterKey, helpful: boolean })` returning `{ helpfulCount, unhelpfulCount, helpfulRatio }`.
       - Persist cleanly per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "cloud_drive_kb"`) + injectable `InMemoryCloudDriveKbStore`.
    2. Create `server/src/services/__tests__/cloud-drive-kb.test.ts` testing:
       - All 4 cloud drive providers, PKCE S256 challenge generation, Vault encryption + tenant AAD isolation + masked reads, and SSRF blocking on custom endpoints & file links.
       - Secure share token hashed-only storage, scrypt password enforcement (401 on wrong password, 200 on right password), `maxDownloads` cap (410 after limit), expiration check (410), revocation (410), and cross-tenant isolation.
       - KB XSS sanitization (`<script>`/`onerror=` stripped, safe `<h2>/<p>/<ul>` preserved), multi-version revision history + rollback, and helpfulness voting.
    AVOID: Storing raw share tokens or plaintext share passwords at rest.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/cloud-drive-kb.test.ts && npm run typecheck:server</verify>
  <done>All cloud drive vault, secure file share, and KB revision unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Wire cloud drive & public share routes into tenant-storage.routes.ts and revision/voting/XSS routes into knowledge-base.routes.ts</name>
  <files>server/src/routes/tenant-storage.routes.ts, server/src/routes/knowledge-base.routes.ts, server/src/services/__tests__/cloud-drive-kb.test.ts</files>
  <action>
    1. Update `server/src/routes/tenant-storage.routes.ts` (preserving 100% of existing `/summary`, `/breakdown`, `/analytics`, `/users`, etc. routes):
       - Add unauthenticated public share routes (no `requireAuth` on these two endpoints ONLY):
         - `GET /public/shares/:token`
         - `POST /public/shares/:token/access`
       - Add authenticated tenant-admin routes (`requireAuth` + `isAdmin` check matching existing router pattern):
         - `GET /cloud-drives`, `PUT /cloud-drives/:providerKey`, `POST /cloud-drives/:providerKey/oauth-start`
         - `GET /cloud-drives/files`, `POST /cloud-drives/:providerKey/files`
         - `GET /shares`, `POST /shares`, `POST /shares/:shareId/revoke`
    2. Update `server/src/routes/knowledge-base.routes.ts` (preserving 100% of existing `/categories`, `/articles`, `/articles/:idOrSlug` routes):
       - Sanitize `content` via `KbRevisionService.sanitizeArticleContent` on `POST /articles` and `PUT /articles/:id`, and automatically snapshot revisions via `KbRevisionService.recordRevision`.
       - Add `GET /articles/:id/revisions`, `POST /articles/:id/revisions/:revisionId/rollback`, and `POST /articles/:id/vote`.
    3. Extend `server/src/services/__tests__/cloud-drive-kb.test.ts` with Express HTTP integration tests verifying public share access (401 bad password, 200 valid, 410 exhausted), auth enforcement on `/cloud-drives` & `/shares` (401 without JWT), SSRF block (400), and KB revision/rollback + XSS stripping endpoints.
    AVOID: Breaking any existing storage quota/R2 routes or existing KB article CRUD responses.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/cloud-drive-kb.test.ts && npm run typecheck:server</verify>
  <done>All cloud drive, secure share, and KB router integration tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/cloud-drive-kb.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] All 4 cloud drives use Vault encryption + PKCE S256, expired/exhausted shares return HTTP 410, wrong share passwords return 401, and KB strips XSS
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
