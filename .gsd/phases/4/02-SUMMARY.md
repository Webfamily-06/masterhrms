# Phase 4, Plan 4.2 Summary — Cryptographic E-Signature Envelopes & Hardened Public Form Submission

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/4/02-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/esignature-envelope.service.ts`** *(created)*
   - **Multi-Signer Cryptographic Envelope Lifecycle (`EsignatureEnvelopeService`):** Supports full lifecycle transitions (`draft` -> `sent` -> `partially_signed` -> `completed` | `declined` | `voided`) with immutable SHA-256 `documentHash` over exact UTF-8 document bytes, metadata XSS sanitization via `HtmlSanitizerService`, unique case-insensitive signer email validation, positive integer signing order validation, and strict sequential vs. parallel signing modes.
   - **Hashed-Only Signing Tokens (`sendEnvelope`):** Issues cryptographically random 32-byte URL-safe (`base64url`) signing tokens returned **once** in `sendEnvelope` (`signerLinks`), persists **only** SHA-256 hex digests (`tokenHash`) per signer, resolves public sessions using constant-time `crypto.timingSafeEqual`, and never leaks raw tokens in `getEnvelope`, `listEnvelopes`, audit events, or backing storage.
   - **Sequential Order Enforcement, Consent Guard & RSA-SHA256 Sealing (`getPublicSigningSession`, `signByToken`, `declineByToken`, `voidEnvelope`):**
     - Sanitizes public document previews via `HtmlSanitizerService.sanitizeTemplateHtml(..., { allowIframes: false })` and reports `canSignNow` + `pendingPriorSigners`.
     - Requires explicit `consentAccepted === true` (HTTP `400` `CONSENT_REQUIRED`).
     - Enforces sequential signing order: rejects out-of-order signers with HTTP `409` `SIGNING_ORDER_VIOLATION`.
     - Captures per-signer `signatureHash`, timestamp, IP, User-Agent, and append-only audit trail events (`ENVELOPE_CREATED`, `ENVELOPE_SENT`, `SIGNER_SIGNED`, `SIGNER_DECLINED`, `ENVELOPE_COMPLETED`, `ENVELOPE_VOIDED`).
     - Seals completed envelopes using `DigitalSignatureService.signPayoutFile` (RSA-2048 / `SHA256withRSA`) over the canonical payload binding `(envelopeId, tenantId, documentHash, orderedSignerDigestChain)` and stores `completionSeal`.
     - Enforces lifecycle guards blocking declined (`409`), voided (`410`), expired (`410`), and already-completed (`409` / `CANNOT_VOID_COMPLETED`) mutations.
   - **Tamper-Evident Verification (`verifyEnvelopeIntegrity`):** Recomputes exact UTF-8 SHA-256 document hash + ordered signer digest chain and verifies the RSA-SHA256 `completionSeal` via `DigitalSignatureService.verifySignature` — detecting even 1-byte post-signing document tampering or persisted metadata tampering (`valid: false, tamperDetected: true`).
   - **Per-Tenant Persistence (`PrismaEsignatureStore`, `InMemoryEsignatureStore`):** Persists strictly tenant-scoped envelopes via Prisma `Setting` (`scope: "TENANT"`, `group: "esignature_envelopes"`, `key: "envelopes"`) plus an injectable serialized in-memory store for deterministic DB-free Vitest testing.

2. **`server/src/routes/esignature.routes.ts`** *(created)*
   - Mounted unauthenticated public signer endpoints **before** `requireAuth` (with `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`):
     - `GET /public/:token`
     - `POST /public/:token/sign`
     - `POST /public/:token/decline`
   - Mounted authenticated tenant-scoped management endpoints after `esignatureRouter.use(requireAuth, resolveTenantContext)`:
     - `GET /envelopes`, `POST /envelopes`, `GET /envelopes/:id`
     - `POST /envelopes/:id/send`, `POST /envelopes/:id/void`, `POST /envelopes/:id/verify`

3. **`server/src/routes/forms.routes.ts`** *(modified)*
   - Mounted unauthenticated public share-token endpoints **before** `formsRouter.use(requireAuth, resolveTenantContext)`:
     - `GET /public/:shareToken` — resolves published forms by constant-time SHA-256 `tokenHash` lookup in tenant `Setting` (`group: "form_share_tokens"`), enforces status/deadline guards, and returns sanitized public-safe form schemas.
     - `POST /public/:shareToken/submit` — validates every defined `FormField` (`validateAndSanitizePublicAnswers`: required check post-sanitization, email format, numeric/rating min-max range, select/multi-select option allowlists, boolean, date, URL) and strips XSS (`<script>`, `<svg>`, `onerror=`, `onload=`, `javascript:`) via `HtmlSanitizerService` (`sanitizeFormPlainText`) before atomic Prisma persistence.
   - Added authenticated `POST /:id/share-token` after `requireAuth, resolveTenantContext` to generate/rotate published form share tokens (persisting only SHA-256 `tokenHash`, invalidating prior tokens on rotation).
   - Preserved all existing authenticated `/api/forms/*` endpoints and statutory form engine routes 100% protected behind `requireAuth, resolveTenantContext`.

4. **`server/src/index.ts`** *(modified)*
   - Imported `esignatureRouter` from `./routes/esignature.routes` and mounted it cleanly at `/api/esignature` and `/api/v1/esignature`.

5. **`server/src/services/__tests__/esignature-forms.test.ts`** *(created)*
   - Added **12** Vitest unit & Express HTTP integration tests covering:
     - Envelope creation, SHA-256 hashing, metadata XSS sanitization, and input validation.
     - Hashed-only signer token storage (raw tokens returned once on `send` and absent from storage, `getEnvelope`, and `listEnvelopes`).
     - Sequential signing order enforcement (`409 SIGNING_ORDER_VIOLATION`), explicit consent guard (`400 CONSENT_REQUIRED`), parallel signing mode, RSA-SHA256 completion sealing, 1-byte document tamper detection, and stored seal metadata tamper detection.
     - Decline, void, completed-void block, expiration (`410 ENVELOPE_EXPIRED`), cross-tenant isolation, and `PrismaEsignatureStore` persistence.
     - Full Express HTTP integration flows for `/api/esignature/*` (auth checks, public signing/decline, order guard, void, tamper verify) and `/api/forms/*` (auth protection preserved across all private endpoints, share-token issuance/rotation with hashed storage, missing required field `400`, typed validation `400`, XSS stripping on public submit `201`).

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/esignature-forms.test.ts` | **PASS — 1 test file, 12 / 12 tests passed** (214ms, exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Multi-signer cryptographic e-signature envelopes hash documents with SHA-256, store signer tokens only as SHA-256 hashes, enforce sequential signing order (`HTTP 409 SIGNING_ORDER_VIOLATION`), and seal completed envelopes with RSA-SHA256 tamper-evident verification
- [x] `verifyEnvelopeIntegrity` detects even 1-byte post-signing document tampering and stored seal tampering (`valid: false, tamperDetected: true`)
- [x] Public form share links (`GET /api/forms/public/:shareToken` and `POST /api/forms/public/:shareToken/submit`) accept unauthenticated external submissions while sanitizing HTML/XSS via `HtmlSanitizerService` and validating required/typed custom fields
- [x] All existing authenticated `/api/forms/*` endpoints remain 100% preserved and auth-protected
