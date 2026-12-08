---
phase: 3
plan: 4
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/services/commerce-webhook.service.ts
  - server/src/routes/shopify.routes.ts
  - server/src/routes/woocommerce.routes.ts
  - server/src/services/__tests__/commerce-webhooks.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Inbound Shopify webhooks verify Base64 HMAC-SHA256 (X-Shopify-Hmac-Sha256) and WooCommerce webhooks verify Base64 HMAC-SHA256 (X-WC-Webhook-Signature) in constant time"
    - "Replayed commerce webhook delivery IDs are deduplicated idempotently so duplicate orders are never created"
    - "Tenant-configured Shopify and WooCommerce store URLs are validated through SsrfGuardService (assertSafeOutboundUrl) before saving or syncing"
  artifacts:
    - "server/src/services/commerce-webhook.service.ts exists and exports CommerceWebhookService"
    - "server/src/routes/shopify.routes.ts validates store URLs via SSRF guard and exposes POST /webhooks/orders and GET /webhooks/logs"
    - "server/src/routes/woocommerce.routes.ts validates store URLs via SSRF guard and exposes POST /webhooks/orders and GET /webhooks/logs"
    - "server/src/services/__tests__/commerce-webhooks.test.ts passes under vitest"
  key_links:
    - "commerce-webhook.service.ts uses assertSafeOutboundUrl from server/src/services/security/ssrf-guard.service.ts and timingSafeEqualString from server/src/lib/crypto-config.ts"
    - "shopify.routes.ts and woocommerce.routes.ts delegate inbound webhook verification and delivery logging to CommerceWebhookService"
---

# Plan 3.4: Webhook-Driven Commerce Sync (Shopify & WooCommerce HMAC, Idempotency & SSRF Store Validation)

<objective>
Eliminate WorkDo's manual-button-only sync gap on `Shopify Sync` and `WordPress (WooCommerce)` by introducing cryptographic Base64 HMAC-SHA256 inbound webhook verification, idempotent delivery deduplication, delivery audit logs, and SSRF validation on tenant-supplied store URLs.

Purpose: Enable real-time, tamper-proof e-commerce order/product synchronization into Master HRMS Inventory & Accounting without SSRF or replay risks.
Output: `CommerceWebhookService`, hardened `shopify.routes.ts` and `woocommerce.routes.ts`, and passing Vitest verification suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/ssrf-guard.service.ts
- server/src/lib/crypto-config.ts
- server/src/routes/shopify.routes.ts
- server/src/routes/woocommerce.routes.ts
- docs/workdo-dash-saas-research/addons/e-commerces/shopify-sync-dash-saas-add-on/Addon_Name.md
- docs/workdo-dash-saas-research/addons/e-commerces/wordpress-woocommerce-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Build CommerceWebhookService with constant-time Base64 HMAC verification, idempotency, and SSRF store URL validation</name>
  <files>server/src/services/commerce-webhook.service.ts, server/src/services/__tests__/commerce-webhooks.test.ts</files>
  <action>
    1. Create `server/src/services/commerce-webhook.service.ts`:
       - `verifyBase64HmacSha256(rawBody: Buffer | string, signatureHeader: string, secret: string)`: computes `crypto.createHmac("sha256", secret).update(rawBody).digest("base64")` and compares with `timingSafeEqualString` from `../lib/crypto-config` (never `===`).
       - `validateStoreUrl(rawUrl)`: normalizes `https://` prefix if needed for Shopify `*.myshopify.com` domains and validates through `assertSafeOutboundUrl(...)` from `./security/ssrf-guard.service` rejecting loopback, RFC-1918, and cloud metadata IPs.
       - `ingestWebhookEvent({ provider: "shopify" | "woocommerce", tenantId, deliveryId, topic, rawBody, signatureHeader, webhookSecret, payload })`: verifies signature (returning HTTP 401 on mismatch), checks idempotency cache/ledger by `${provider}:${tenantId}:${deliveryId}` (returning `{ accepted: true, duplicate: true }` on replay), records delivery metadata in tenant-scoped audit log, and returns normalized order/product event envelope.
       - `listDeliveryLogs(tenantId, provider?, limit?)` returning sanitized delivery telemetry (never logging secrets or raw customer card data).
    2. Write `server/src/services/__tests__/commerce-webhooks.test.ts` testing: valid & forged Shopify/WooCommerce Base64 HMAC signatures, idempotent replay deduplication, SSRF store URL blocking (`http://169.254.169.254`, `http://127.0.0.1`), and cross-tenant log isolation.
    AVOID: Comparing Base64 HMAC digests with `===` or allowing missing/empty webhook secrets to pass verification.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/commerce-webhooks.test.ts && npm run typecheck:server</verify>
  <done>All commerce webhook tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Wire SSRF store validation and HMAC webhook endpoints into shopify.routes.ts and woocommerce.routes.ts</name>
  <files>server/src/routes/shopify.routes.ts, server/src/routes/woocommerce.routes.ts</files>
  <action>
    Read both `shopify.routes.ts` and `woocommerce.routes.ts` carefully:
    1. In `shopify.routes.ts`: validate store domain/URL in `POST /stores` via `CommerceWebhookService.validateStoreUrl`, add `POST /webhooks/orders` reading `X-Shopify-Hmac-Sha256` & `X-Shopify-Webhook-Id` (or `X-Shopify-Triggered-At`) verifying tenant webhook secret cleanly, and add `GET /webhooks/logs`.
    2. In `woocommerce.routes.ts`: validate `storeUrl` in `POST /settings` via `CommerceWebhookService.validateStoreUrl`, add `POST /webhooks/orders` reading `X-WC-Webhook-Signature` & `X-WC-Webhook-Delivery-ID` verifying tenant webhook secret cleanly, and add `GET /webhooks/logs`.
    AVOID: Breaking any of the existing 12 Shopify routes or 14 WooCommerce routes or blocking auth on existing authenticated endpoints (keep `/webhooks/orders` verifying cryptographic HMAC + tenant identifier cleanly!).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/commerce-webhooks.test.ts && npm run typecheck:server</verify>
  <done>Both commerce routers compile cleanly with SSRF protection and HMAC-verified inbound webhooks.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/commerce-webhooks.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Forged HMAC headers return 401 and loopback/IMDS store URLs are rejected
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
