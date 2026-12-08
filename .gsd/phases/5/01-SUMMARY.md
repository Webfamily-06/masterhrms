# Phase 5, Plan 5.1 Summary — Omnichannel Messaging Broker (21 Adapters) & Unified Conversation Inbox

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/5/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/omnichannel-broker.service.ts`**
   - **21-Provider Omnichannel Catalog (`OMNICHANNEL_PROVIDER_CATALOG`):** Registered all 21 exact providers across 3 categories:
     - **11 SMS Gateways (`category: "sms"`):** `twilio`, `vonage`, `plivo`, `msg91`, `fast2sms`, `clicksend`, `sinch`, `telesign`, `zita`, `africas_talking`, `custom_sms`
     - **8 Chat / Social Rails (`category: "chat_social"`):** `whatsapp`, `telegram`, `slack`, `discord`, `rocketchat`, `zulip`, `instagram`, `facebook_messenger`
     - **2 Helpdesk / Email Rails (`category: "helpdesk_email"`):** `email_smtp`, `zendesk`
     Each definition declares `providerKey`, `name`, `category`, `supportsInbound`, `supportsBulk`, `requiredFields`, `secretFields`, and `requiresCustomUrl`.
   - **Vault AES-256-GCM Secret Encryption & Masked Reads:** `saveProviderConfig` encrypts all secret fields via `CredentialVaultService.encryptJson` bound to `${tenantId}:omnichannel:${providerKey}` AAD, preserves existing secrets when masked placeholders or empty strings are submitted, enforces strict cross-tenant/cross-provider AAD isolation, and returns strictly masked metadata via `CredentialVaultService.maskSecret` (zero plaintext secrets or encrypted envelopes exposed).
   - **SSRF Egress Protection (`assertSafeOutboundUrl`):** Validates every `endpointUrl`, `webhookUrl`, `serverUrl`, and `baseUrl` against loopback (`127.0.0.1`), RFC-1918 private IPs, cloud IMDS (`169.254.169.254`), insecure schemes, and DNS rebinding (HTTP `400`), and requires a valid custom HTTPS URL when `custom_sms`, `rocketchat`, or `zulip` is enabled.
   - **Dispatch Engine (`dispatchMessage`, `dispatchBulk`, `listDeliveryLogs`):** Enforces strict E.164 phone normalization (`normalizeE164Phone`) for `sms`/`whatsapp`, zero-eval `{{var}}` template interpolation (`interpolateTemplate`), XSS stripping via `HtmlSanitizerService`, idempotency deduplication keyed to `${tenantId}:${idempotencyKey}` (`{ duplicate: true }`), per-tenant sliding-window rate limiting (default 60/min, HTTP `429` `OMNICHANNEL_RATE_LIMITED`), automatic primary-to-fallback failover routing (explicit `fallbackProviderKey` or priority-ordered enabled peer in category), bulk recipient deduplication (`{ total, sent, failed, skipped, batchId, deliveries }`), and PII-masked delivery telemetry (`maskRecipient`).
   - **Unified Omnichannel Inbox:** Implemented `ingestInboundMessage`, `replyToConversation`, `assignConversation`, `updateConversationStatus`, `escalateConversationToTicket` (deterministic `TKT-OMNI-<HASH>` ticket ref + `escalated` status), `getConversation`, and `listConversations` with `HtmlSanitizerService` XSS sanitization, SLA deadlines (`slaDueAt`), thread appending/reopening, and strict tenant isolation.
   - **Dual Store Persistence (`PrismaOmnichannelStore` + `InMemoryOmnichannelStore`):** Persists per-tenant provider configs, delivery logs, idempotency records, and inbox conversations in Prisma `Setting` (`scope: "TENANT"`, `group: "omnichannel_broker"`), with injectable `InMemoryOmnichannelStore` for isolated testing.

2. **`server/src/modules/sms-gateway/sms-gateway.routes.ts`**
   - Preserved all **5** legacy `/api/sms-gateway/*` routes (`GET /config`, `PUT /config`, `POST /test`, `POST /send`, `POST /test-send`) 100% intact with identical contracts.
   - Mounted **10** authenticated tenant-scoped omnichannel & unified inbox endpoints:
     - `GET /omnichannel/providers`
     - `PUT /omnichannel/providers/:providerKey`
     - `POST /omnichannel/dispatch`
     - `POST /omnichannel/bulk-dispatch`
     - `GET /omnichannel/logs`
     - `GET /inbox/conversations`
     - `POST /inbox/inbound`
     - `POST /inbox/conversations/:id/reply`
     - `PATCH /inbox/conversations/:id`
     - `POST /inbox/conversations/:id/escalate`

3. **`server/src/services/__tests__/omnichannel-broker.test.ts`**
   - Added **14** Vitest unit & Express HTTP integration tests covering all 21 providers, Vault AES-256-GCM encryption + cross-tenant/cross-provider AAD failure + masked placeholder/empty-string secret preservation, `PrismaOmnichannelStore` persistence, SSRF rejection (IMDS, loopback, RFC-1918, DNS rebinding on `rocketchat`, `custom_sms`, `slack`), E.164 normalization, template interpolation, `twilio` -> `msg91` primary-to-fallback failover, phone PII masking, idempotency deduplication, bulk recipient deduplication, per-tenant HTTP `429` rate limiting, Unified Inbox XSS stripping (`<script>`, `onerror=`, `onload=`, `javascript:`, `<svg>`), agent reply/assign/status/escalation, cross-tenant inbox isolation, HTTP `401` unauthenticated checks, and preservation of all 5 legacy `/api/sms-gateway/*` routes.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/omnichannel-broker.test.ts` | **PASS — 1 test file, 14 / 14 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] All 21 unified omnichannel providers (11 SMS + 10 Chat/Social/Helpdesk) registered with `CredentialVaultService` AES-256-GCM encryption and strictly masked reads
- [x] Custom webhook/endpoint/server URLs validated through `assertSafeOutboundUrl` blocking IMDS, loopback, RFC-1918, and DNS rebinding (HTTP 400)
- [x] Single & bulk dispatches enforce E.164 normalization, safe template interpolation, idempotency dedup, per-tenant sliding-window rate limiting (HTTP 429), automatic primary-to-fallback failover, and PII phone masking
- [x] Unified Omnichannel Inbox strips XSS via `HtmlSanitizerService`, supports reply/assign/status/ticket escalation (`TKT-OMNI-...`), isolates tenants, and preserves 100% of all 5 legacy `/api/sms-gateway/*` routes
