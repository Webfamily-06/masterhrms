---
phase: 3
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/payment-orchestrator.service.ts
  - server/src/routes/payments.routes.ts
  - server/src/services/__tests__/payment-orchestrator.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "PaymentOrchestratorService registers all 60 WorkDo Payment Gateways grouped across 7 regions (India, MENA/GCC, Africa, SEA & South Asia, Europe & North America, LATAM, Crypto) with complete credential field schemas (fixing missing Adyen HMAC, PayFort SHA, PayFast Passphrase, Monnify Contract Code, PhonePe v2 OAuth, etc.)"
    - "Every gateway config enforces Sandbox/Live mode isolation, stores secrets encrypted via CredentialVaultService (never exposing raw keys on GET), and validates custom gateway URLs (PowerTranz, BTCPay, UddoktaPay) via SsrfGuardService"
    - "ISO-4217 minor-unit engine accurately handles 0-decimal (JPY/KRW/XOF), 2-decimal (USD/INR/EUR), 3-decimal GCC currencies (KWD/BHD/OMR/JOD), and CinetPay XOF multiple-of-5 rounding rules using Decimal.js"
    - "Inbound webhook processing enforces cryptographic HMAC verification (timingSafeEqualHex) and idempotency keys preventing duplicate invoice/retainer/booking/gift-card/plan postings"
  artifacts:
    - "server/src/services/payment-orchestrator.service.ts exists and exports PAYMENT_GATEWAY_CATALOG (60 gateways) and PaymentOrchestratorService"
    - "server/src/routes/payments.routes.ts mounts /orchestrator/* routes while preserving all existing /razorpay/* routes"
    - "server/src/services/__tests__/payment-orchestrator.test.ts passes under vitest"
  key_links:
    - "payment-orchestrator.service.ts encrypts gateway credentials via CredentialVaultService (Plan 1.1) and checks custom URLs + webhooks via SsrfGuardService (Plan 1.1)"
    - "payments.routes.ts wires /orchestrator/gateways, /orchestrator/config/:gatewayId, /orchestrator/checkout, /orchestrator/webhook/:gatewayId, /orchestrator/refunds, and /orchestrator/transactions"
---

# Plan 3.1: Unified 60-Gateway Payment & Disbursement Orchestration Engine

<objective>
Consolidate all **60 WorkDo Dash SaaS Payment Gateway Add-Ons** into a single, PCI-conscious, multi-regional **Payment & Disbursement Orchestration Engine** inside Master HRMS — eliminating 60 duplicated adapters while closing every credential, Sandbox/Live, SSRF, minor-unit currency, and webhook HMAC vulnerability uncovered during our 328-addon audit.

Purpose: Give Master HRMS tenants global collection & payroll-disbursement coverage behind one encrypted, idempotent adapter layer.
Output: `PaymentOrchestratorService` (60 gateways), `/api/payments/orchestrator/*` routes, and comprehensive Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/routes/payments.routes.ts
- C:\Users\TSV Global Solutions\.gemini\antigravity\brain\175b6a22-87e8-4a3d-8aa6-a69da7aad1e3\scratch\payment-gateways-60.json
</context>

<tasks>

<task type="auto">
  <name>Implement PaymentOrchestratorService with all 60 regional gateways, Vault encryption, SSRF guard, ISO-4217 precision & HMAC idempotency</name>
  <files>server/src/services/payment-orchestrator.service.ts</files>
  <action>
    Read `payment-gateways-60.json` so ALL 60 exact gateways are registered in `PAYMENT_GATEWAY_CATALOG` with:
    - `id`, `name`, `region` (`india` | `mena_gcc` | `africa` | `sea_south_asia` | `europe_na` | `latam` | `crypto`), `supportedCurrencies[]`, `supportedFlows` (`subscription_plan`, `invoice`, `retainer`, `booking`, `beauty_spa_gift_card`, `lms`, `payroll_disbursement`), `requiredFields[]` (strictly including missing fields surfaced in our audit: `webhookSecret` / `hmacKey`, `passphrase` for PayFast, `contractCode` for Monnify, `accessCode` + `shaResponsePhrase` for PayFort, `merchantId` + `ipnSecret` for CoinPayments, `clientId` + `clientSecret` for PhonePe v2, `customBaseUrl` flagged `isCustomUrl: true` for PowerTranz/BTCPay/UddoktaPay), and `supportsRefunds`.
    - Implement ISO-4217 minor-unit math using `decimal.js` (`toMinorUnits(amount, currency, gatewayId)` and `fromMinorUnits(minor, currency)`): 3 decimals (`1000`) for `KWD`, `BHD`, `OMR`, `JOD`, `TND`; 0 decimals (`1`) for `JPY`, `KRW`, `VND`, `XOF`, `XAF`, `UGX`, `RWF`; 2 decimals (`100`) default; enforce CinetPay `XOF` multiple-of-5 validation.
    - Implement tenant-scoped & platform-scoped config persistence (`scope: "PLATFORM" | "TENANT"`, persisted via Prisma `Setting` group `payment_orchestrator` with injectable store for deterministic tests): encrypt secret fields via `CredentialVaultService.encryptJson(tenantId, "payment_orchestrator", ...)`, ALWAYS return masked secrets on reads, enforce `mode: "sandbox" | "live"`, and validate any `customBaseUrl` field through `assertSafeOutboundUrl(...)` (blocking SSRF!).
    - Implement `createCheckoutIntent`, `processInboundWebhook` (enforcing `verifyHmacSignature` via `SsrfGuardService` + `idempotencyKey` dedup so replayed webhooks return `{ duplicate: true, status: "already_processed" }` without double-crediting!), `createRefund`, and `listTransactions`.
    AVOID: Using floating-point `Math.round(amount * 100)` for 3-decimal GCC currencies or storing plaintext gateway secrets in `Setting.value`.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>PaymentOrchestratorService compiles cleanly with all 60 gateways, vaulted credentials, SSRF URL checks, ISO-4217 precision, and idempotent HMAC webhook processing.</done>
</task>

<task type="auto">
  <name>Mount /orchestrator/* endpoints on payments.routes.ts and add Vitest verification suite</name>
  <files>server/src/routes/payments.routes.ts, server/src/services/__tests__/payment-orchestrator.test.ts</files>
  <action>
    1. Inspect `server/src/routes/payments.routes.ts` and mount non-breaking `/orchestrator/*` routes (preserving ALL 6 existing `/razorpay/*` endpoints untouched!):
       - `GET /orchestrator/gateways` (all 60 gateways filterable by `?region=` & `?currency=`, merged with tenant's active/configured status + masked config)
       - `PUT /orchestrator/config/:gatewayId` (admin gated, validates SSRF custom URLs & encrypts secrets via CredentialVaultService)
       - `POST /orchestrator/checkout` (creates idempotent checkout intent with exact minor-unit conversion)
       - `POST /orchestrator/webhook/:gatewayId` (verifies HMAC signature, rejects invalid signatures with HTTP 401, deduplicates replayed webhooks)
       - `POST /orchestrator/refunds` & `GET /orchestrator/transactions`
    2. Write `server/src/services/__tests__/payment-orchestrator.test.ts` verifying: exact count of **60** unique gateways across all 7 regions, 3-decimal KWD/BHD/OMR & CinetPay XOF multiple-of-5 math, CredentialVault encryption + masked reads, SSRF rejection on custom `BTCPay`/`PowerTranz`/`UddoktaPay` loopback/IMDS URLs, valid vs forged HMAC webhook verification, and idempotent replay protection.
    AVOID: Breaking existing `/api/payments/razorpay/*` endpoints or exposing webhook secrets in GET responses.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/payment-orchestrator.test.ts && npm run typecheck:server</verify>
  <done>All payment orchestrator tests pass and `typecheck:server` exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/payment-orchestrator.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Exactly 60 unique gateways registered, 3-decimal GCC & XOF precision proven, SSRF & forged HMAC webhooks blocked
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
