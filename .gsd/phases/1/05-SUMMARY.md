# Phase 1, Plan 5 Summary — Unified Tenant AI Gateway & Managed Scheduler / AI Configuration UIs

**Status:** Completed & Verified  
**Plan:** `.gsd/phases/1/05-PLAN.md`  
**Date:** 2026-12-08

## Delivered Scope

### 1. Unified Tenant AI Gateway (`server/src/services/ai-gateway.service.ts` & `server/src/routes/ai.routes.ts`)
- Implemented `TenantAiGatewayService` and `AiGatewayError` consolidating provider credentials, PII redaction, monthly token budgets, retention policy (`1..3650` days), and unified AI suite toggles (`advisor`, `assistant`, `document`, `image`).
- **Encrypted Credential Vault:** API keys are encrypted at rest via `CredentialVaultService.encryptJson(tenantId, "ai_gateway", ...)` (AES-256-GCM + tenant-bound AAD) and masked on all reads via `CredentialVaultService.maskSecret(..., { preserveKnownPrefix: true })`. Zero raw secrets or ciphertext envelopes are returned on any GET/PUT/POST response.
- **Deterministic PII Redaction:** Implemented `redactPii` / `redactPiiWithReport` scrubbing emails (`[REDACTED_EMAIL]`), phone numbers (`[REDACTED_PHONE]`), PAN/Aadhaar/SSN identifiers (`[REDACTED_ID]`), and card/IBAN/bank account digit sequences (`[REDACTED_ACCOUNT]`) while preserving operational dates and UUIDs.
- **Monthly Token Budget Enforcement:** Implemented `assertWithinBudget` and `checkAndRecordUsage` tracking per-capability monthly totals (`advisor`, `assistant`, `document`, `image`) and failing closed with HTTP `429` (`AI_TOKEN_BUDGET_EXCEEDED`) when exceeded (or HTTP `403` `AI_CAPABILITY_DISABLED` when disabled).
- **AI Image Generation:** Implemented `generateImage(tenantId, ...)` enforcing workspace entitlement, capability toggle, PII redaction, and monthly token budget before dispatching to OpenAI (`dall-e-3` / `gpt-image-1`) or Google Gemini (`imagen-3`), returning structured `422 AI_PROVIDER_NOT_CONFIGURED` / `400 IMAGE_PROVIDER_UNSUPPORTED` errors when unconfigured or unsupported.
- **Tenant-Scoped Routes (`server/src/routes/ai.routes.ts`):** Added `GET /api/ai/gateway/config`, `PUT /api/ai/gateway/config` (tenant admin only), `POST /api/ai/gateway/test` (tenant admin only), `GET /api/ai/gateway/usage`, and `POST /api/ai/image/generate`.

### 2. Existing AI Services & Managed Scheduler Integration
- **`server/src/services/ai-assistant.service.ts`:** Delegated provider config, runtime credential resolution, connection tests, PII redaction, and monthly token budget tracking to `TenantAiGatewayService` with graceful legacy fallback and preserved response shapes.
- **`server/src/services/ai-document.service.ts`:** Wired `generateDocument` to `TenantAiGatewayService` for runtime credentials, PII redaction of titles/keywords/instructions/prompts, and `document` capability token accounting while preserving `{ content, wordCount, characterCount }`.
- **`server/src/services/ai-business-advisor.service.ts`:** Delegated config/credentials, PII redaction, and `advisor` token tracking to `TenantAiGatewayService`. Exported `AI_ADVISOR_DAILY_JOB_KEY` (`ai.business_advisor.daily`) and `registerDailyAdvisorSchedule()` (lazily registered in non-test environments via `ManagedSchedulerService` at `06:00 UTC` with retry/DLQ tracking).

### 3. Live Managed Scheduler & AI Configuration Workspace UIs
- **`CMS/src/app/(workspace)/cronjob/page.tsx`:** Rebuilt on the `AGENTS.md` Root UI standard (`max-w-7xl mx-auto`, `<PageHeader>`, `<StatCard>`, `<StatsOverviewGrid>`, `@/components/ui/*`, Lucide icons, zero raw emojis) wired live to `/api/scheduler/jobs`, `/api/scheduler/runs`, `POST /api/scheduler/jobs/:jobKey/run`, `POST /api/scheduler/jobs/:jobKey/pause|resume` (Super Admin), and `POST /api/scheduler/runs/:runId/retry` (DLQ replay), with run inspection modal and live KPI tiles.
- **`CMS/src/app/(workspace)/ai-configuration/page.tsx`:** Rebuilt on the `AGENTS.md` Root UI standard wired live to `GET/PUT /api/ai/gateway/config`, `POST /api/ai/gateway/test`, and `GET /api/ai/gateway/usage` with vaulted masked API key status + rotation input, PII redaction switch, monthly token budget progress meter + per-capability table, retention days (`1–3650`), and unified 4-capability AI suite toggles.

## Verification Evidence
- `npm --prefix server run test -- src/services/__tests__/ai-gateway.test.ts`: **PASS** (`9/9` tests passed — CredentialVault encryption & cross-tenant AAD isolation, masked config reads, deterministic PII redaction, HTTP 429 budget enforcement, AI image generation PII scrubbing, `ai.business_advisor.daily` scheduler registration, and route RBAC/masking).
- Regression suite (`ai-gateway.test.ts`, `support-chatbot.test.ts`, `managed-scheduler.test.ts`, `security-foundation.test.ts`): **PASS** (`48/48` tests passed across 4 files).
- `npm run typecheck:server`: **PASS** (exit code 0).
- `npm run cms:typecheck`: **PASS** (exit code 0).
- Emoji compliance check on modified CMS pages: **0 raw emojis**.

## Files Created / Modified
- `server/src/services/ai-gateway.service.ts` (created)
- `server/src/services/__tests__/ai-gateway.test.ts` (created)
- `server/src/services/ai-business-advisor.service.ts` (modified)
- `server/src/services/ai-assistant.service.ts` (modified)
- `server/src/services/ai-document.service.ts` (modified)
- `server/src/routes/ai.routes.ts` (modified)
- `CMS/src/app/(workspace)/cronjob/page.tsx` (modified)
- `CMS/src/app/(workspace)/ai-configuration/page.tsx` (modified)
- `.gsd/phases/1/05-SUMMARY.md` (created)
