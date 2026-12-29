# MASTERHRMS — Batch CB-2 Implementation Report
## Fail-Closed Integration Route & UI Wiring (`FIX-072`, `FIX-049`, `FIX-050`, `FIX-051`)

**Date:** 2026-12-29  
**Sprint Scope:** Code-Only Execution of `FIX-072`, `FIX-049`, `FIX-050`, and `FIX-051`  
**Execution Mode:** Strictly Code-Only (Zero Supabase migrations executed, zero Prisma schema/migration edits, zero deployments, zero secret changes, zero Redis/paid vendor activations, zero real bank payouts or Aadhaar eSign submissions, zero unapproved npm packages installed).

---

## Executive Summary

All **4 approved Batch CB-2 code-only scopes** have been implemented cleanly across Express backend routes/services and CMS UI components and verified with **0 Server TypeScript errors**, **0 CMS TypeScript errors**, **0 ESLint errors/warnings**, valid Prisma schema (`0` schema edits), and **31 / 31 Vitest suites passing (`242 / 242` tests passed, `0` failures, `0` skipped)**.

In strict compliance with honest fail-closed governance:
- **Batch CB-2 Code-Only Scope Status:** `4 / 4` **Implemented & Verified**
- **Overall Canonical Tracker Status:** All `4` items remain **`Partially Completed`** in `MASTERHRMS_CONSOLIDATED_GAP_REGISTER.csv` because their external vendor credentials (`FIX-072`, `FIX-049`), managed Redis / API gateway publish approval (`FIX-050`), and `@node-saml/node-saml` XMLDSig verifier approval + live Okta/Entra ID test (`FIX-051`) remain appropriately gated.

---

## Per-FIX Implementation Details

### 1. `FIX-072` — Fail-Closed Direct Bank Payout Wiring (`GAP-064`, P2)
- **Original Status:** `Partially Completed` (Hybrid: Code-Only + External Vendor Gate)
- **Actual Implementation Changes:**
  - Extended [direct-bank-payout.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/banking/direct-bank-payout.service.ts) with `getDirectBankPayoutStatus()` (reports honest unconfigured fail-closed status + missing env var names without exposing secrets) and `verifyAndParseRazorpayXWebhook()` (constant-time `crypto.timingSafeEqual` HMAC-SHA256 verification; fails closed `503` when `RAZORPAYX_WEBHOOK_SECRET` is unset and `401` on invalid signatures).
  - Updated [bank-payout.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/bank-payout.service.ts) `approveBatch()` so approver identity is recorded in `reconciledBy` rather than overwriting original maker `generatedBy`, preserving Maker-Checker audit integrity.
  - Wired into [bank-disbursement.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/bank-disbursement.routes.ts):
    - `POST /webhooks/razorpayx` (mounted before `requireAuth`, strictly HMAC-SHA256 verified, updates `bankDisbursementItem` status & UTR).
    - `GET /direct-payout/status` (RBAC-protected Payroll/Finance/Admin status inspection).
    - `POST /batches/:id/direct-payout` (authenticated tenant-proxied `prisma.bankDisbursementBatch` lookup, mandatory `Idempotency-Key` header >= 8 chars, Maker-Checker Segregation of Duties `approvedBy !== createdBy` returning `403 SOD_VIOLATION`, bounded 24h replay cache via `security-cache.ts`, fail-closed `503 DIRECT_PAYOUT_UNCONFIGURED` when RazorpayX env vars are absent, and audit logging).
  - Updated [bank-disbursement-workspace.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/payroll/bank-disbursement-workspace.tsx) with an accessible high-contrast Direct Bank API Payout status panel (`Fail-Closed — Not Configured`, `Maker-Checker SoD: Enforced`, `Idempotency-Key: Mandatory`), `Direct API Payout` row action button (`min-h-11`), and `{ batches }` payload unwrapping fix.
- **Remaining Blocker:** Provision live corporate RazorpayX / Connected Banking H2H API credentials and treasury sign-off.
- **Final Tracker Status:** `Partially Completed` *(CB-2 Code-Only Complete & Verified; External Vendor Gate Remaining)*.

---

### 2. `FIX-049` — Fail-Closed India Aadhaar eSign / CCA ESP Wiring (`GAP-039`, P1)
- **Original Status:** `Partially Completed` (Hybrid: Code-Only + External Vendor Gate)
- **Actual Implementation Changes:**
  - Extended [aadhaar-esign-adapter.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/esign/aadhaar-esign-adapter.service.ts) with `HR_LETTER_WORKFLOW_TYPES` (`offer_letter`, `appointment_letter`, `salary_revision`, `exit_relieving_letter`) and `getAadhaarEsignEspStatus()`.
  - Wired into [esignature.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/esignature.routes.ts):
    - `GET /aadhaar-esp/status` (honest fail-closed readiness & supported workflow metadata).
    - `POST /envelopes/:id/initiate-aadhaar-esign` (tenant-scoped envelope check, strictly fail-closed `503 ESIGN_ESP_NOT_CONFIGURED` when ESP credentials are absent — never fabricates a legally binding eSign transaction).
    - `POST /aadhaar-esp/initiate` (workflow-typed initiation for Offer, Employment Contract, Salary Revision, and Exit/Relieving letters with signer validation and fail-closed `503`).
  - Created zero-alias pure constants/types module [aadhaar-esign.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/constants/aadhaar-esign.ts) and UI components [aadhaar-esign-status-bar.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/components/esignature/aadhaar-esign-status-bar.tsx) (`AadhaarEsignStatusBar` + `AadhaarEsignInitiateButton`, `min-h-11`, `>= 4.5:1` contrast) mounted inside [esignature/page.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/esignature/page.tsx).
- **Remaining Blocker:** Sign paid CCA-licensed ESP contract (Leegality or Digio) and configure live ESP credentials.
- **Final Tracker Status:** `Partially Completed` *(CB-2 Code-Only Complete & Verified; External Vendor Gate Remaining)*.

---

### 3. `FIX-050` — Public REST API Write Scopes, Idempotency & OpenAPI 3.1.0 (`GAP-040a`, P1)
- **Original Status:** `Partially Completed` (Hybrid: Code-Only + Infra/Approval Gate)
- **Actual Implementation Changes:**
  - Upgraded [public-api.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/modules/public-api/public-api.service.ts):
    - Eliminated raw process-local `rateLimitStore = new Map()` in favor of `getDefaultSecurityCacheStore().increment()` (honestly reporting `X-RateLimit-Scope: process_local_bounded` today and flipping seamlessly to `distributed_redis` once Upstash Redis is provisioned under `FIX-068`).
    - Added `PUBLIC_API_SUPPORTED_SCOPES` (`employees:read`, `employees:write`, `attendance:read`, `attendance:write`, `leave:read`, `leave:write`, `payroll:read`, `org:read`), bounded `publicApiIdempotencyCache` (24h TTL, 10,000 max keys), and **OpenAPI 3.1.0** spec covering all Read + Write endpoints, schemas, and `Idempotency-Key` semantics.
  - Extended [public-api.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/modules/public-api/public-api.routes.ts) with `GET /scopes` and three strictly Zod-validated, tenant-isolated, scope-gated, idempotent write endpoints:
    - `POST /employees` (`employees:write`)
    - `POST /attendance` (`attendance:write`, verifying employee belongs to authenticated `tenantId`)
    - `POST /leave` (`leave:write`, verifying employee belongs to authenticated `tenantId` & `endDate >= startDate`)
  - Mounted `GET /api/v1/public/openapi.json` alongside `/api/v1/public-api/openapi.json` in [server/src/index.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts).
- **Remaining Blocker:** Provision managed Upstash Redis (`FIX-068`) for distributed rate limiting & approve external production API gateway publication.
- **Final Tracker Status:** `Partially Completed` *(CB-2 Code-Only Complete & Verified; External/Infra Gate Remaining)*.

---

### 4. `FIX-051` — Enterprise SAML 2.0 Tenant IdP Config API/UI & Fail-Closed ACS (`GAP-040b`, P1)
- **Original Status:** `Partially Completed` (Hybrid: Code-Only + External/Package Approval Gate)
- **Actual Implementation Changes:**
  - Extended [saml-sp.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/sso/saml-sp.service.ts) with:
    - Cryptographic PEM certificate parsing & expiry validation via Node `crypto.X509Certificate` (`validateX509CertificatePem`).
    - Awaited `assertSafeOutboundUrl(..., { allowHttpInDev: false })` blocking `http://`, IMDS (`169.254.169.254`), and private DNS rebinding (`10.0.0.0/8`, `127.0.0.0/8`, etc.) on IdP SSO & SLO URLs.
    - Role privilege-escalation prevention rejecting `super_admin`, `platform_admin`, and `root` as SAML auto-provision roles.
    - Tenant-scoped config persistence (`getTenantSamlConfig`, `saveTenantSamlConfig`) with audit logging via `ZeroTrustSsoService.appendAuditEvent()`.
  - Created [saml-sso.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/saml-sso.routes.ts) mounted at `/api/v1/saml` and `/api/saml` in [server/src/index.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts):
    - `GET /metadata/:tenantSlug` (downloadable SP Metadata XML with `WantAssertionsSigned="true"`).
    - `POST /acs` (strictly **fail-closed**: `400` missing payload, `503` unconfigured tenant cert, `401` unsigned assertion, `501 XMLDSIG_VERIFIER_REQUIRED` for signed payloads until `@node-saml/node-saml` is approved & installed; NEVER mints sessions or sets cookies).
    - Authenticated Tenant-Admin RBAC endpoints: `GET /config`, `PUT /config`, `GET /sp-metadata`, `POST /authn-preview`.
  - Built [saml-sso-tab.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/settings/_tabs/saml-sso-tab.tsx) (`min-h-11`, `text-base` inputs/textarea, SP Entity ID & ACS copy buttons, downloadable SP Metadata XML, IdP metadata & PEM cert form, honest fail-closed ACS banner) and mounted `"Enterprise SAML 2.0 SSO"` in [settings-security-tab.tsx](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/app/(workspace)/tenant/settings/_tabs/settings-security-tab.tsx).
- **Remaining Blocker:** Explicit approval to install `@node-saml/node-saml` cryptographic XMLDSig verifier + live Okta / Microsoft Entra ID round-trip test.
- **Final Tracker Status:** `Partially Completed` *(CB-2 Code-Only Complete & Verified; External/Package Approval Gate Remaining)*.
