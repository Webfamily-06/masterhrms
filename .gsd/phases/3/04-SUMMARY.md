---
phase: 3
plan: 4
completed_at: 2026-12-08T10:02:00Z
duration_minutes: 11
status: complete
---

# Summary: Plan 3.4 — Webhook-Driven Commerce Sync (Shopify & WooCommerce HMAC, Idempotency & SSRF Store Validation)

## Results

- **Tasks:** 2/2 completed
- **Commits:** 0 (deferred to orchestrator wave commit)
- **Verification:** Passed (`vitest` 9/9 passed, `typecheck:server` exit 0)

---

## Tasks Completed

| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Build `CommerceWebhookService` with constant-time Base64 HMAC-SHA256 verification, `${provider}:${tenantId}:${deliveryId}` idempotent deduplication, SSRF store URL validation, sanitized tenant delivery logs, and Vitest verification suite | — (wave commit) | Complete |
| 2 | Wire `CommerceWebhookService.validateStoreUrl`, HMAC-verified unauthenticated `POST /webhooks/orders`, and authenticated `GET /webhooks/logs` into `shopify.routes.ts` and `woocommerce.routes.ts` while preserving all 12 Shopify and 14 WooCommerce routes | — (wave commit) | Complete |

---

## Files Changed

| File | Change Type | Description |
|------|-------------|-------------|
| `server/src/services/commerce-webhook.service.ts` | Created | Implemented `CommerceWebhookService`, `CommerceWebhookError`, `InMemoryCommerceWebhookStore`, and `PrismaCommerceWebhookStore`. Added constant-time `verifyBase64HmacSha256` using `timingSafeEqualString` from `../lib/crypto-config` (fail-closed on empty/missing secrets or signatures), `validateStoreUrl` normalizing Shopify `*.myshopify.com` domains/handles and validating through `assertSafeOutboundUrl` from `./security/ssrf-guard.service` (blocking loopback, RFC-1918, link-local/IMDS, invalid schemes, credentials, and DNS rebinding), idempotent `ingestWebhookEvent` verifying HMAC before checking/recording `${provider}:${tenantId}:${deliveryId}` (HTTP 401 on invalid signature without poisoning idempotency, `{ accepted: true, duplicate: true }` on replay), and strictly sanitized tenant-scoped `listDeliveryLogs(tenantId, provider?, limit?)`. |
| `server/src/routes/shopify.routes.ts` | Modified | Mounted unauthenticated Base64 HMAC-verified `POST /webhooks/orders` (reading `X-Shopify-Hmac-Sha256`, `X-Shopify-Webhook-Id` / `X-Shopify-Triggered-At`, `X-Shopify-Topic`, `X-Shopify-Shop-Domain`) before `requireAuth`, wired `CommerceWebhookService.validateStoreUrl` into `POST /stores` and `POST /test-connection` (HTTP 400 on `SsrfGuardError`), and added authenticated tenant-scoped `GET /webhooks/logs` while preserving all 12 existing Shopify routes. |
| `server/src/routes/woocommerce.routes.ts` | Modified | Mounted unauthenticated Base64 HMAC-verified `POST /webhooks/orders` (reading `X-WC-Webhook-Signature`, `X-WC-Webhook-Delivery-ID`, `X-WC-Webhook-Topic`, `X-WC-Webhook-Source`) before `requireAuth`, wired `CommerceWebhookService.validateStoreUrl` into `POST /settings` (accepting `store_url` or `storeUrl`) and `POST /test-connection` (HTTP 400 on `SsrfGuardError`), and added authenticated tenant-scoped `GET /webhooks/logs` while preserving all 14 existing WooCommerce routes. |
| `server/src/services/__tests__/commerce-webhooks.test.ts` | Created | Added 9 comprehensive Vitest tests covering valid/forged/empty-secret Base64 HMAC-SHA256 signatures, SSRF blocking (IMDS, loopback, RFC-1918, invalid schemes, credentials, DNS rebinding), Shopify/WooCommerce URL normalization, idempotent replay deduplication and anti-poisoning, secret/card-data sanitization, cross-tenant log & ledger isolation, preservation of all 12 Shopify and 14 WooCommerce routes, and end-to-end Express HTTP router flows. |

---

## Deviations Applied

None — executed strictly within declared `files_modified`.

---

## Verification

| Check | Status | Evidence |
|-------|--------|----------|
| `npm --prefix server run test -- src/services/__tests__/commerce-webhooks.test.ts` | Pass | `1 passed (1)`, `9 passed (9)` in 99ms (exit 0) |
| `npm run typecheck:server` | Pass | `tsc -p tsconfig.json --noEmit` completed with 0 errors (exit 0) |

---

## Must-Haves Confirmed

- Inbound Shopify webhooks verify Base64 HMAC-SHA256 (`X-Shopify-Hmac-Sha256`) and WooCommerce webhooks verify Base64 HMAC-SHA256 (`X-WC-Webhook-Signature`) in constant time via `timingSafeEqualString`.
- Replayed commerce webhook delivery IDs (`${provider}:${tenantId}:${deliveryId}`) are deduplicated idempotently (`{ accepted: true, duplicate: true }`) and forged deliveries fail with HTTP 401 without poisoning the idempotency ledger.
- Tenant-configured Shopify and WooCommerce store URLs are validated through `assertSafeOutboundUrl` before saving or testing connections, blocking loopback, RFC-1918, link-local/IMDS, invalid schemes, and DNS rebinding.
- All 12 existing Shopify routes and all 14 existing WooCommerce routes are preserved alongside unauthenticated HMAC-verified `POST /webhooks/orders` and authenticated `GET /webhooks/logs`.
