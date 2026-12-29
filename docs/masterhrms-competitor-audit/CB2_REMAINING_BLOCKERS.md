# MASTERHRMS — Batch CB-2 Remaining Blockers & Production Gates

**Updated:** 2026-12-29  
**Scope:** Remaining external vendor, infrastructure, and package-approval gates for the four FIX items whose code-only route & UI wiring completed in Batch CB-2.

| FIX ID | GAP ID | Code-Only CB-2 Scope | Remaining Blocker / Gate | Required Next Action (Needs Separate Explicit Approval) |
|---|---|---|---|---|
| **`FIX-072`** | `GAP-064` | **COMPLETE & VERIFIED** (`direct-bank-payout.service.ts` wired into `bank-disbursement.routes.ts` with Maker-Checker SoD, mandatory `Idempotency-Key`, bounded replay cache, constant-time HMAC-SHA256 `/webhooks/razorpayx`, fail-closed `503` + CMS Disbursement UI panel) | **External Vendor & Treasury Approval:** Live corporate RazorpayX or Corporate Bank H2H credentials (`RAZORPAYX_KEY_ID`, `RAZORPAYX_KEY_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`, `RAZORPAYX_WEBHOOK_SECRET`) | Provision sandbox/live corporate banking credentials in production hosting env after treasury sign-off and run controlled 1-rupee test disbursement + signed UTR webhook check. |
| **`FIX-049`** | `GAP-039` | **COMPLETE & VERIFIED** (`aadhaar-esign-adapter.service.ts` wired into `esignature.routes.ts` `/aadhaar-esp/status`, `/envelopes/:id/initiate-aadhaar-esign`, `/aadhaar-esp/initiate` — fail-closed `503` + CMS status bar & per-envelope action covering Offer, Contract, Revision & Exit letters) | **External Vendor Contract:** Paid CCA-licensed Aadhaar eSign ESP agreement (Leegality or Digio) + `ESIGN_ESP_PROVIDER`, `ESIGN_ESP_API_KEY`, `ESIGN_ESP_BASE_URL` | Execute vendor agreement with Leegality or Digio, configure ESP env vars, and validate real IT Act Section 3A eSign callback with a test document. |
| **`FIX-050`** | `GAP-040a` | **COMPLETE & VERIFIED** (Zod-validated idempotent tenant-isolated `POST /employees`, `POST /attendance`, `POST /leave`, `GET /scopes`, `security-cache.ts` rate limiter & OpenAPI 3.1.0 JSON at `/api/v1/public/openapi.json` and `/api/v1/public-api/openapi.json`) | **Infrastructure & Publish Gate:** Managed Upstash Redis (`FIX-068`) for distributed rate limits + external production API gateway publication approval | Provision `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` so `X-RateLimit-Scope` transitions from `process_local_bounded` to `distributed_redis`, then approve external developer portal publication. |
| **`FIX-051`** | `GAP-040b` | **COMPLETE & VERIFIED** (Tenant Admin SAML 2.0 IdP config API & UI, X.509 PEM parser/expiry validator, async SSRF/DNS-rebind guard, `super_admin` auto-provision block, downloadable SP Metadata XML `WantAssertionsSigned="true"`, strictly fail-closed `POST /api/v1/saml/acs`) | **Package Approval & Live IdP Test:** Explicit approval to install `@node-saml/node-saml` cryptographic XMLDSig verifier + live Okta / Microsoft Entra ID tenant smoke test | Approve installing `@node-saml/node-saml`, wire cryptographic XMLDSig assertion verification in `POST /api/v1/saml/acs` replacing the `501 XMLDSIG_VERIFIER_REQUIRED` gate, and verify end-to-end login with Okta or Entra ID. |

---

## Safety & Compliance Confirmation

- **Database Schema / Production Data:** Untouched (`0` DDL executed, `0` schema edits, `0` migration files added or modified in CB-2).
- **Production Secrets / Env Vars / Paid Vendors / Redis:** Untouched (`0` changes).
- **No Unapproved Dependencies Installed:** `@node-saml/node-saml` was NOT installed; `POST /api/v1/saml/acs` stays strictly fail-closed (`400`/`401`/`501`/`503`) and NEVER mints sessions or sets cookies.
- **No Simulated Payouts or eSign Transactions:** Both `POST /batches/:id/direct-payout` and `POST /envelopes/:id/initiate-aadhaar-esign` fail closed with HTTP `503` when credentials are absent.
