---
phase: 5
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/omnichannel-broker.service.ts
  - server/src/modules/sms-gateway/sms-gateway.routes.ts
  - server/src/services/__tests__/omnichannel-broker.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "All 21 unified omnichannel providers (11 SMS Gateways: twilio, vonage, plivo, msg91, fast2sms, clicksend, sinch, telesign, zita, africas_talking, custom_sms + 10 Chat/Social/Helpdesk rails: whatsapp, telegram, slack, discord, rocketchat, zulip, instagram, facebook_messenger, email_smtp, zendesk) are registered with CredentialVaultService AES-256-GCM secret encryption and strictly masked reads"
    - "Custom webhook/endpoint URLs on omnichannel providers are validated through assertSafeOutboundUrl (SSRF guard blocking loopback, RFC-1918, IMDS, and DNS rebinding)"
    - "Single and bulk omnichannel dispatches enforce E.164 normalization, template variable interpolation, idempotency deduplication, per-tenant sliding-window rate limiting (HTTP 429), and automatic primary-to-fallback failover routing"
    - "Unified Omnichannel Inbox records multi-channel threads with HtmlSanitizerService XSS stripping, agent assignment, SLA status, and one-click escalation to Helpdesk Ticket reference while preserving 100% of existing /api/sms-gateway/* routes"
  artifacts:
    - "server/src/services/omnichannel-broker.service.ts exists and exports OmnichannelBrokerService and OMNICHANNEL_PROVIDER_CATALOG"
    - "server/src/modules/sms-gateway/sms-gateway.routes.ts exposes /omnichannel/* and /inbox/* endpoints while preserving existing /config, /test, /send, and /test-send routes"
    - "server/src/services/__tests__/omnichannel-broker.test.ts passes under vitest"
  key_links:
    - "omnichannel-broker.service.ts uses CredentialVaultService, assertSafeOutboundUrl, and HtmlSanitizerService from ./security/*"
    - "sms-gateway.routes.ts delegates omnichannel catalog, Vault config, failover dispatch, bulk campaigns, and unified inbox to OmnichannelBrokerService"
---

# Plan 5.1: Omnichannel Messaging Broker (21 Adapters) & Unified Conversation Inbox

<objective>
Consolidate all 43+ WorkDo SMS, WhatsApp, Social Chat, Alert, and Helpdesk messaging add-ons into one secure **Omnichannel Messaging Broker & Unified Inbox** covering all 11 SMS gateways and 10 chat/social/helpdesk rails with Vault-encrypted credentials, SSRF guards, automatic provider failover, rate limiting, and XSS-safe multi-channel inbox threading.

Purpose: Replace 20+ fragmented messaging plugins with one observable, failover-resilient, PCI/PII-safe messaging broker and agent inbox wired seamlessly onto `/api/sms-gateway`.
Output: `OmnichannelBrokerService`, extended `sms-gateway.routes.ts`, and passing Vitest suite (`omnichannel-broker.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/services/security/html-sanitizer.service.ts
- server/src/modules/sms-gateway/sms-gateway.routes.ts
- server/src/services/messaging-gateway.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build OmnichannelBrokerService with 21 providers, Vault encryption, SSRF guard, failover dispatch, rate limiting, and Unified Inbox</name>
  <files>server/src/services/omnichannel-broker.service.ts, server/src/services/__tests__/omnichannel-broker.test.ts</files>
  <action>
    1. Create `server/src/services/omnichannel-broker.service.ts`:
       - Export `OMNICHANNEL_PROVIDER_CATALOG` (21 exact providers):
         - **11 SMS Gateways (`category: "sms"`)**: `twilio`, `vonage`, `plivo`, `msg91`, `fast2sms`, `clicksend`, `sinch`, `telesign`, `zita`, `africas_talking`, `custom_sms`
         - **10 Chat / Social / Helpdesk Rails (`category: "chat_social" | "helpdesk_email"`)**: `whatsapp`, `telegram`, `slack`, `discord`, `rocketchat`, `zulip`, `instagram`, `facebook_messenger`, `email_smtp`, `zendesk`
         Each entry specifies `providerKey`, `name`, `category`, `supportsInbound`, `supportsBulk`, `requiredFields`, `secretFields`, and `requiresCustomUrl`.
       - `saveProviderConfig(tenantId, providerKey, payload, actor)`:
         - Validates any `endpointUrl` / `webhookUrl` / `serverUrl` via `assertSafeOutboundUrl` (HTTP 400 on SSRF/loopback/RFC-1918/IMDS/DNS rebinding).
         - Encrypts all `secretFields` via `CredentialVaultService.encryptJson` bound to `${tenantId}:omnichannel:${providerKey}` AAD; preserves existing secrets when masked placeholders or empty strings are sent; returns strictly masked metadata (never plaintext secrets).
       - `listProviders(tenantId)`: returns all 21 providers with live `configured`, `enabled`, `sandboxMode`, `priority`, and masked fields.
       - `dispatchMessage(tenantId, { channel, providerKey?, fallbackProviderKey?, recipient, body, templateVars?, idempotencyKey?, simulatePrimaryFailure? })`:
         - Normalizes phone numbers (E.164) for `sms`/`whatsapp`, sanitizes body text via `HtmlSanitizerService`, interpolates `{{var}}` placeholders safely (no code eval).
         - Checks idempotency key `${tenantId}:${idempotencyKey}` so replayed dispatches return `{ duplicate: true }` without double-sending.
         - Enforces per-tenant sliding-window rate limit (default 60/min, configurable for tests) returning HTTP `429` (`OMNICHANNEL_RATE_LIMITED`).
         - Executes primary provider and, if primary fails (or `simulatePrimaryFailure` in test/sandbox), automatically fails over to `fallbackProviderKey` (or next enabled provider in same category), recording failover telemetry in delivery logs and never leaking secrets or full phone PII (masks phone numbers).
       - `dispatchBulk(tenantId, { providerKey, recipients[], body, templateVars? })`: deduplicates recipients, dispatches cleanly, returns `{ total, sent, failed, skipped, batchId, deliveries }`.
       - **Unified Omnichannel Inbox**:
         - `ingestInboundMessage(tenantId, { channel, providerKey, externalThreadId, senderName, senderHandle, body, metadata? })`: strips XSS from `body` via `HtmlSanitizerService`, creates or appends to conversation thread (`open`, `pending`, `resolved`, `escalated`) with SLA due timestamp (`slaDueAt`).
         - `replyToConversation(tenantId, conversationId, { agentId, agentName, body })`: sanitizes reply, dispatches outbound message via conversation's channel/provider, appends message to thread.
         - `assignConversation`, `updateConversationStatus`, `escalateConversationToTicket(tenantId, conversationId, { priority, summary, actor })` (generates deterministic ticket ref `TKT-OMNI-...`, marks conversation `escalated`), `listConversations(tenantId, filters?)`.
       - Persist per-tenant cleanly via Prisma `Setting` (`scope: "TENANT"`, `group: "omnichannel_broker"`) + injectable `InMemoryOmnichannelStore`.
    2. Create `server/src/services/__tests__/omnichannel-broker.test.ts` testing:
       - All 21 providers registered (11 SMS + 10 Chat/Social/Helpdesk), Vault encryption + tenant AAD isolation + masked reads.
       - SSRF blocking (`http://169.254.169.254`, `http://127.0.0.1`, DNS rebinding) on custom endpoints (`rocketchat`, `custom_sms`, `slack`).
       - Primary-to-fallback failover (`twilio` fails -> `msg91` succeeds), idempotency dedup, bulk recipient deduplication, and HTTP 429 rate limiting.
       - Unified Inbox XSS stripping (`<script>`/`onerror=` removed), agent reply, ticket escalation, and cross-tenant isolation.
    AVOID: Returning raw provider secrets or failing to mask recipient phone numbers in audit logs.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/omnichannel-broker.test.ts && npm run typecheck:server</verify>
  <done>All omnichannel broker and unified inbox unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Mount /omnichannel/* and /inbox/* endpoints in sms-gateway.routes.ts while preserving legacy /config, /test, /send, and /test-send routes</name>
  <files>server/src/modules/sms-gateway/sms-gateway.routes.ts, server/src/services/__tests__/omnichannel-broker.test.ts</files>
  <action>
    1. Inspect `server/src/modules/sms-gateway/sms-gateway.routes.ts` and preserve ALL 5 existing routes (`GET /config`, `PUT /config`, `POST /test`, `POST /send`, `POST /test-send`).
    2. Add authenticated tenant-scoped routes to `smsGatewayRouter`:
       - `GET /omnichannel/providers`
       - `PUT /omnichannel/providers/:providerKey`
       - `POST /omnichannel/dispatch`
       - `POST /omnichannel/bulk-dispatch`
       - `GET /omnichannel/logs`
       - `GET /inbox/conversations`
       - `POST /inbox/inbound` (creates/appends sanitized inbound message)
       - `POST /inbox/conversations/:id/reply`
       - `PATCH /inbox/conversations/:id` (assign agent / update status)
       - `POST /inbox/conversations/:id/escalate`
    3. Extend `server/src/services/__tests__/omnichannel-broker.test.ts` with Express HTTP integration tests covering all new endpoints (401 unauthenticated, 400 SSRF, masked reads, failover dispatch, inbox XSS strip + escalation) and verifying all 5 legacy `/api/sms-gateway/*` routes remain registered.
    AVOID: Breaking any existing `/api/sms-gateway/config`, `/test`, `/send`, or `/test-send` contract.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/omnichannel-broker.test.ts && npm run typecheck:server</verify>
  <done>All omnichannel service and router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/omnichannel-broker.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] All 21 providers are registered, SSRF custom URLs return 400, rate limits return 429, and inbox strips XSS
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
