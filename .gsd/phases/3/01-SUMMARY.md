# Phase 3, Plan 3.1 Summary — Unified 60-Gateway Payment & Disbursement Orchestration Engine

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/3/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/payment-orchestrator.service.ts`**
   - **60-Gateway Multi-Regional Registry (`PAYMENT_GATEWAY_CATALOG`):** Registered all **60** exact WorkDo payment gateways from `payment-gateways-60.json` cleanly across **7 regions**:
     - `india` (7): `razorpay`, `paytm`, `cashfree`, `phonepe`, `payu`, `easebuzz`, `instamojo`
     - `mena_gcc` (9): `paytabs`, `tap`, `paytr`, `iyzipay`, `benefit`, `myfatoorah`, `moyasar`, `fatora`, `payfort`
     - `africa` (13): `paystack`, `flutterwave`, `payfast`, `cinetpay`, `dpo-pay`, `ozow`, `fedapay`, `paiement-pro`, `pesapal`, `yoco`, `paynow`, `monnify`, `peach-payment`
     - `sea_south_asia` (12): `xendit`, `toyyib-pay`, `midtrans`, `aamarpay`, `senangpay`, `khalti`, `payhere`, `esewa`, `uddoktapay`, `linepay`, `paypay`, `sslcommerz`
     - `europe_na` (13): `skrill`, `square`, `mollie`, `yookassa`, `authorizenet`, `cybersource`, `2checkout`, `braintree`, `nmi`, `moneris`, `checkout-payment`, `bluesnap`, `adyen`
     - `latam` (2): `mercado-pago`, `powertranz`
     - `crypto` (4): `coingate`, `coinpayments`, `btcpay`, `bitpay`
   - **Audit-Closed Credential Schemas:** Every gateway includes `isWebhookSecret: true` signing fields, plus explicit audit fixes: Adyen `hmacKey`, PayFast `passphrase`, Monnify `contractCode`, PayFort `accessCode` + `shaResponsePhrase`, CoinPayments `merchantId` + `ipnSecret` (HMAC-SHA512), PhonePe v2 `clientId` + `clientSecret`, and `customBaseUrl` (`isCustomUrl: true`) for PowerTranz, BTCPay, and UddoktaPay.
   - **Vaulted Encryption & Sandbox/Live Isolation:** Persists `PLATFORM` and `TENANT` configs under Prisma `Setting` group `payment_orchestrator` (with injectable `PaymentOrchestratorStore` / `InMemoryPaymentOrchestratorStore`). Encrypts all secret fields via `CredentialVaultService.encryptJson(subject, "payment_orchestrator", ...)` (AES-256-GCM + tenant/scope AAD), returns strictly masked reads (`CredentialVaultService.maskSecret`), isolates `sandbox` vs `live` encrypted environments, and blocks mismatched live/sandbox key prefixes.
   - **SSRF Egress Guard:** Validates every `isCustomUrl: true` gateway URL (`btcpay`, `powertranz`, `uddoktapay`) and checkout callback/return URL via `assertSafeOutboundUrl(...)` from `SsrfGuardService`, blocking loopback, RFC-1918, cloud IMDS, insecure `http:`, and DNS rebinding.
   - **ISO-4217 Exact Minor-Unit Engine (`Decimal.js`):** Implemented `toMinorUnits`, `fromMinorUnits`, `fromMinorUnitsDecimal`, `getCurrencyDecimals`, and `roundCinetPayAmount` covering 3-decimal GCC currencies (`KWD`, `BHD`, `OMR`, `JOD`, `TND`), 0-decimal currencies (`JPY`, `KRW`, `VND`, `XOF`, `XAF`, `UGX`, `RWF`), 2-decimal default currencies, and CinetPay `XOF`/`XAF` exact multiple-of-5 validation (with opt-in `ROUND_HALF_UP` rounding).
   - **HMAC Webhooks, Idempotency & Refunds:** Implemented `createCheckoutIntent`, `processInboundWebhook` (constant-time `verifyHmacSignature` SHA-256/SHA-512 failing closed with HTTP 401 on missing/forged signatures + `deliveryKey` dedup returning `{ duplicate: true, status: "already_processed" }`), `createRefund` (exact partial/full minor-unit tracking + idempotency), and `listTransactions` (exact per-currency `Decimal.js` summaries).

2. **`server/src/routes/payments.routes.ts`**
   - Preserved all **6** legacy `/razorpay/*` endpoints and `razorpayWebhookHandler` untouched.
   - Mounted unauthenticated, HMAC-verified inbound ingress `POST /api/payments/orchestrator/webhook/:gatewayId` before router-level JWT middleware (returning HTTP 401 on invalid/forged signatures and HTTP 200 `{ duplicate: true, status: "already_processed" }` on replays).
   - Mounted authenticated orchestrator routes: `GET /orchestrator/gateways`, `GET /orchestrator/config/:gatewayId`, `PUT /orchestrator/config/:gatewayId` (admin-gated), `POST /orchestrator/checkout`, `POST /orchestrator/refunds` (admin-gated), and `GET /orchestrator/transactions`.

3. **`server/src/services/__tests__/payment-orchestrator.test.ts`**
   - Added 15 Vitest unit and Express HTTP route integration tests covering exact 60-gateway catalog & audit fields across all 7 regions, 3-decimal GCC / 0-decimal / 2-decimal / CinetPay XOF multiple-of-5 `Decimal.js` math, `CredentialVaultService` AES-256-GCM encryption + cross-tenant AAD isolation + masked reads, Sandbox/Live isolation, SSRF rejection on BTCPay/PowerTranz/UddoktaPay (loopback, IMDS, RFC-1918, DNS rebinding), valid vs forged HMAC-SHA256/SHA-512 webhooks, idempotent replay dedup, partial/full 3-decimal KWD refunds, and full preservation of all 6 `/razorpay/*` routes.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/payment-orchestrator.test.ts` | **PASS — 1 test file, 15 / 15 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Exactly 60 unique WorkDo Payment Gateways registered across all 7 regions with complete audit-closed credential fields
- [x] Sandbox/Live credential isolation, AES-256-GCM encryption via `CredentialVaultService` (masked reads only), and SSRF validation via `SsrfGuardService` on custom URLs (`btcpay`, `powertranz`, `uddoktapay`)
- [x] Exact `Decimal.js` ISO-4217 minor-unit math for 0-decimal (`JPY`/`KRW`/`XOF`), 2-decimal (`USD`/`INR`/`EUR`), 3-decimal GCC (`KWD`/`BHD`/`OMR`/`JOD`/`TND`), and CinetPay `XOF` multiple-of-5 rules
- [x] Cryptographic HMAC webhook verification (HTTP 401 on invalid/forged signatures) + idempotent replay protection (`already_processed`), refunds, transactions listing, and all 6 `/razorpay/*` routes preserved
