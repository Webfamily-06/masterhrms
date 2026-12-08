---
phase: 4
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/services/esignature-envelope.service.ts
  - server/src/routes/esignature.routes.ts
  - server/src/routes/forms.routes.ts
  - server/src/index.ts
  - server/src/services/__tests__/esignature-forms.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Multi-signer cryptographic e-signature envelopes hash documents with SHA-256, store signer tokens only as SHA-256 hashes, enforce sequential signing order (HTTP 409 on out-of-order signing), and seal completed envelopes with tamper-evident verification"
    - "verifyEnvelopeIntegrity detects any post-signing document tampering and returns valid: false"
    - "Public form share links (/api/forms/public/:shareToken and /api/forms/public/:shareToken/submit) accept unauthenticated external submissions while sanitizing HTML/XSS via HtmlSanitizerService and validating required/typed custom fields"
    - "All existing authenticated /api/forms/* endpoints remain 100% preserved and protected"
  artifacts:
    - "server/src/services/esignature-envelope.service.ts exists and exports EsignatureEnvelopeService"
    - "server/src/routes/esignature.routes.ts exists and exports esignatureRouter"
    - "server/src/routes/forms.routes.ts exposes unauthenticated public form routes before requireAuth and validates/sanitizes submissions"
    - "server/src/index.ts mounts esignatureRouter at /api/esignature and /api/v1/esignature"
    - "server/src/services/__tests__/esignature-forms.test.ts passes under vitest"
  key_links:
    - "esignature-envelope.service.ts uses DigitalSignatureService from ./digital-signature.service and HtmlSanitizerService from ./security/html-sanitizer.service"
    - "forms.routes.ts uses sanitizeWidgetHtml / stripHtml from ../services/security/html-sanitizer.service for public form submissions"
---

# Plan 4.2: Cryptographic E-Signature Envelopes & Hardened Public Form Submission

<objective>
Close WorkDo's `Signature`, `Form Builder`, `Requests`, and `Custom Field` gaps by delivering a multi-signer cryptographic E-Signature Envelope engine with tamper-evident SHA-256 + RSA-SHA256 sealing and audit trails, plus XSS-sanitized public token form submissions on `forms.routes.ts`.

Purpose: Enable legally auditable HR/Commercial document signing (offer letters, NDAs, contracts, policy acknowledgements) and secure external form intake without XSS or auth bypass regressions.
Output: `EsignatureEnvelopeService`, `esignature.routes.ts`, hardened public routes in `forms.routes.ts`, mounting in `server/src/index.ts`, and passing Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/digital-signature.service.ts
- server/src/services/security/html-sanitizer.service.ts
- server/src/routes/forms.routes.ts
- server/src/index.ts
</context>

<tasks>

<task type="auto">
  <name>Build EsignatureEnvelopeService with multi-signer sequencing, hashed signing tokens, RSA/SHA-256 tamper-evident sealing, and audit trail</name>
  <files>server/src/services/esignature-envelope.service.ts, server/src/services/__tests__/esignature-forms.test.ts</files>
  <action>
    1. Create `server/src/services/esignature-envelope.service.ts`:
       - Lifecycle statuses: `draft` -> `sent` -> `partially_signed` -> `completed` | `declined` | `voided`.
       - `createEnvelope({ tenantId, title, documentTitle, documentContent, entityType?, entityId?, signingOrder: "sequential" | "parallel", signers: [{ name, email, role?, order }], expiresAt?, createdBy })`:
         - Computes immutable SHA-256 `documentHash` over `documentContent` (normalized UTF-8).
         - Sanitizes HTML/text metadata via `HtmlSanitizerService`.
         - Validates >= 1 unique signer emails and positive sequential orders.
       - `sendEnvelope(tenantId, envelopeId, actor)`: transitions `draft` -> `sent`, generates cryptographically random 32-byte URL-safe tokens per signer, stores ONLY `sha256(token)` on each signer record (`tokenHash`), appends `"ENVELOPE_SENT"` audit event, and returns issued signer links ONCE in the send response (never persisted in plaintext and never returned by `getEnvelope`/`listEnvelopes`).
       - `getPublicSigningSession(rawToken)`: looks up signer by `sha256(rawToken)` across store, rejects expired/voided/already-signed envelopes cleanly, returns sanitized document preview + signer status + whether it is currently their turn (`canSignNow`).
       - `signByToken(rawToken, { signatureData, consentAccepted, ipAddress?, userAgent? })`:
         - Requires `consentAccepted === true` (HTTP 400 otherwise).
         - Enforces `signingOrder === "sequential"`: if any lower-order signer has not yet signed, rejects with HTTP `409` (`SIGNING_ORDER_VIOLATION`).
         - Records signer signature hash, timestamp, IP, UA, and appends `"SIGNER_SIGNED"` audit entry.
         - When all required signers have signed, seals envelope via `DigitalSignatureService.signPayoutFile` (RSA-SHA256 over canonical envelope seal payload containing `envelopeId`, `tenantId`, `documentHash`, and ordered signer digest chain), stores `completionSeal` (`signatureDigest`, `certificateFingerprint`, `sealHash`, `completedAt`), and transitions status to `completed`.
       - `declineByToken(rawToken, { reason, ipAddress?, userAgent? })` and `voidEnvelope(tenantId, envelopeId, actor, reason)`.
       - `verifyEnvelopeIntegrity(tenantId, envelopeId, documentContent)`: recalculates SHA-256 of `documentContent`, compares against `envelope.documentHash` and verifies RSA-SHA256 `completionSeal` via `DigitalSignatureService.verifySignature`, returning `{ valid, documentMatches, sealValid, tamperDetected, auditEventCount }`.
       - Persist cleanly per-tenant via Prisma `Setting` (`scope: "TENANT"`, `group: "esignature_envelopes"`) + injectable `InMemoryEsignatureStore` for deterministic DB-free Vitest tests.
    2. Create `server/src/services/__tests__/esignature-forms.test.ts` testing:
       - Sequential signing order enforcement (signer #2 blocked with HTTP 409 before signer #1 signs, succeeds after signer #1 signs).
       - Hashed-only token storage (raw token never appears in stored/listed envelope payloads).
       - Completion RSA-SHA256 seal + `verifyEnvelopeIntegrity` passing on original document and returning `valid: false, tamperDetected: true` if even 1 byte of the document is altered.
       - Decline & void lifecycle guards + cross-tenant isolation.
    AVOID: Storing raw signing tokens at rest or allowing signing without explicit consent.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/esignature-forms.test.ts && npm run typecheck:server</verify>
  <done>All e-signature unit tests pass and TypeScript server check exits 0.</done>
</task>

<task type="auto">
  <name>Create esignature.routes.ts, add hardened public share-token routes to forms.routes.ts, and mount in server/src/index.ts</name>
  <files>server/src/routes/esignature.routes.ts, server/src/routes/forms.routes.ts, server/src/index.ts, server/src/services/__tests__/esignature-forms.test.ts</files>
  <action>
    1. Create `server/src/routes/esignature.routes.ts`:
       - Mount unauthenticated public signer endpoints BEFORE `requireAuth`:
         - `GET /public/:token`
         - `POST /public/:token/sign`
         - `POST /public/:token/decline`
       - Mount authenticated tenant-scoped management endpoints (`requireAuth`, `resolveTenantContext`):
         - `GET /envelopes`, `POST /envelopes`, `GET /envelopes/:id`
         - `POST /envelopes/:id/send`, `POST /envelopes/:id/void`, `POST /envelopes/:id/verify`
    2. Mount `esignatureRouter` in `server/src/index.ts` at `/api/esignature` and `/api/v1/esignature`.
    3. Update `server/src/routes/forms.routes.ts`:
       - Place `GET /public/:shareToken` and `POST /public/:shareToken/submit` BEFORE `formsRouter.use(requireAuth, resolveTenantContext)` so external respondents can submit published forms using their `shareToken` (while ALL existing authenticated routes keep `requireAuth, resolveTenantContext`!).
       - Validate submitted values against the form's defined `fields` (required check, email format, number range, select option allowlist) and sanitize all text/textarea values via `HtmlSanitizerService` so `<script>` / `onerror=` payloads are stripped before persistence.
       - Add authenticated `POST /:id/share-token` to generate/rotate a published form's public `shareToken` cleanly.
    4. Extend `server/src/services/__tests__/esignature-forms.test.ts` with Express HTTP integration tests covering `/api/esignature/public/:token/sign` (409 order guard + 200 completion + tamper verify) and `/api/forms/public/:shareToken/submit` (XSS stripping, missing required field 400, valid submission 201, auth still required on `GET /api/forms`).
    AVOID: Moving `formsRouter.use(requireAuth, resolveTenantContext)` below any previously protected route!
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/esignature-forms.test.ts && npm run typecheck:server</verify>
  <done>All e-signature and public form router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/esignature-forms.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Tampered documents fail `verifyEnvelopeIntegrity`, sequential signing enforces order (409), and public form submissions strip XSS while keeping private form routes auth-protected
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
