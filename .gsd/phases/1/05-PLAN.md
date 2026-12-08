---
phase: 1
plan: 5
wave: 2
depends_on: ["01", "03"]
files_modified:
  - server/src/services/ai-gateway.service.ts
  - server/src/services/ai-business-advisor.service.ts
  - server/src/services/ai-assistant.service.ts
  - server/src/services/ai-document.service.ts
  - server/src/routes/ai.routes.ts
  - CMS/src/app/(workspace)/cronjob/page.tsx
  - CMS/src/app/(workspace)/ai-configuration/page.tsx
autonomous: true
user_setup:
  - service: ai_provider
    why: "Tenant-configured LLM provider API key (OpenAI, Anthropic Claude, or Google Gemini) entered via /ai-configuration and stored encrypted in CredentialVaultService"
    env_vars: []

must_haves:
  truths:
    - "All 4 AI capabilities (Business Advisor, Contextual Assistant, Document Studio, and AI Image Generation) resolve provider credentials, PII redaction, and monthly token budgets through a single TenantAiGatewayService backed by CredentialVaultService"
    - "PII redaction strips emails, phone numbers, Aadhaar/SSN/PAN patterns, and bank account numbers before external LLM calls when enabled for the tenant"
    - "AI Business Advisor daily digest runs through ManagedSchedulerService instead of manual OS crontabs"
    - "/cronjob UI displays real ManagedSchedulerService jobs, Run Now triggers, Pause/Resume controls, and Dead-Letter Retry buttons"
    - "/ai-configuration UI manages the unified AI Gateway provider config, PII redaction switch, monthly token budget meter, and enabled AI suite features in compliance with AGENTS.md"
  artifacts:
    - "server/src/services/ai-gateway.service.ts exists and exports TenantAiGatewayService"
    - "server/src/routes/ai.routes.ts exposes /gateway/config, /gateway/usage, /gateway/test, and /image/generate"
    - "CMS/src/app/(workspace)/cronjob/page.tsx consumes /api/scheduler"
    - "CMS/src/app/(workspace)/ai-configuration/page.tsx consumes /api/ai/gateway/config and /api/ai/gateway/usage"
  key_links:
    - "ai-gateway.service.ts encrypts/decrypts tenant API keys using CredentialVaultService (Plan 1.1)"
    - "ai-business-advisor.service.ts, ai-assistant.service.ts, and ai-document.service.ts resolve active provider credentials via TenantAiGatewayService"
    - "cronjob/page.tsx wires Run Now, Pause/Resume, and DLQ Retry mutations directly to /api/scheduler endpoints (Plan 1.3)"
---

# Plan 1.5: Unified Tenant AI Gateway & Managed Scheduler / AI Configuration UIs

<objective>
Consolidate WorkDo's 4 fragmented AI add-ons (`AI Business Advisor`, `AI Assistant`, `AI Document`, `AI Image`) into Master HRMS's single **Tenant AI Gateway** (shared encrypted provider config via `CredentialVaultService`, PII redaction middleware, monthly token budget enforcement, and AI Image generation), wire daily AI Advisor generation into `ManagedSchedulerService`, and connect both `/ai-configuration` and `/cronjob` UIs to live backend endpoints.

Purpose: Eliminate duplicate tenant API-key management across AI modules, prevent raw employee PII leakage to third-party LLM APIs, and give Super Admins/Tenant Admins a single live control plane for both AI and Managed Cron Jobs.
Output: `TenantAiGatewayService`, refactored AI services, `/api/ai/gateway/*` + `/api/ai/image/generate` routes, and upgraded `/cronjob` + `/ai-configuration` pages.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- AGENTS.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/scheduler/managed-scheduler.service.ts
- server/src/services/ai-business-advisor.service.ts
- server/src/services/ai-assistant.service.ts
- server/src/services/ai-document.service.ts
- server/src/routes/ai.routes.ts
- CMS/src/app/(workspace)/cronjob/page.tsx
- CMS/src/app/(workspace)/ai-configuration/page.tsx
</context>

<tasks>

<task type="auto">
  <name>Build TenantAiGatewayService with CredentialVaultService, PII Redaction, Token Budgets & AI Image support</name>
  <files>server/src/services/ai-gateway.service.ts, server/src/routes/ai.routes.ts</files>
  <action>
    1. Create `server/src/services/ai-gateway.service.ts` exporting `TenantAiGatewayService`:
       - `getConfig(tenantId)` / `saveConfig(tenantId, payload)`: stores provider (`openai` | `anthropic` | `gemini`), default text model, default image model (`dall-e-3` / `imagen-3` / `gpt-image-1`), encrypted API key (via `CredentialVaultService.encryptJson(tenantId, "ai_gateway", ...)`), `piiRedactionEnabled` (default `true`), `monthlyTokenLimit`, `retentionDays` (1–3650), and `enabledCapabilities` (`advisor`, `assistant`, `document`, `image`). Always returns masked API key on reads!
       - `redactPii(text)`: deterministically redacts email addresses, phone numbers, PAN/Aadhaar/SSN-like patterns, and bank/card digit sequences into `[REDACTED_EMAIL]`, `[REDACTED_PHONE]`, `[REDACTED_ID]`, `[REDACTED_ACCOUNT]` before sending prompts to external LLM APIs when `piiRedactionEnabled` is true.
       - `checkAndRecordUsage(tenantId, capability, tokensIn, tokensOut)`: enforces `monthlyTokenLimit` (fail-closed HTTP 429 when exceeded) and tracks per-capability monthly totals.
       - `generateImage(tenantId, { prompt, size, style })`: validates entitlement + budget + PII redaction and dispatches to configured OpenAI/Gemini image API (or returns structured configuration-required error if no provider key is set).
    2. Extend `server/src/routes/ai.routes.ts` with authenticated, tenant-scoped routes:
       - `GET /gateway/config`, `PUT /gateway/config` (tenant admin only), `POST /gateway/test`, `GET /gateway/usage`, and `POST /image/generate`.
    AVOID: Returning decrypted API keys in any HTTP response or logging raw prompts containing unredacted employee PII.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>TenantAiGatewayService and new `/api/ai/gateway/*` + `/api/ai/image/generate` routes compile cleanly.</done>
</task>

<task type="auto">
  <name>Wire existing AI services (Advisor, Assistant, Document) to TenantAiGatewayService and ManagedSchedulerService</name>
  <files>server/src/services/ai-business-advisor.service.ts, server/src/services/ai-assistant.service.ts, server/src/services/ai-document.service.ts</files>
  <action>
    1. Update `ai-assistant.service.ts`, `ai-document.service.ts`, and `ai-business-advisor.service.ts` so they resolve active provider credentials through `TenantAiGatewayService.resolveRuntimeCredentials(tenantId)` (falling back gracefully to any legacy stored config so zero existing tenants break), apply `TenantAiGatewayService.redactPii(...)` when enabled, and record token consumption via `TenantAiGatewayService.checkAndRecordUsage(...)`.
    2. Export a `registerDailyAdvisorSchedule()` helper in `ai-business-advisor.service.ts` (and invoke/register via `ManagedSchedulerService` lazy registration) so daily cross-module Health Score generation runs as a managed job (`ai.business_advisor.daily`) with retry/DLQ tracking instead of requiring manual server crontab edits.
    AVOID: Breaking existing response shapes expected by `/ai-business-advisor`, `/ai-assistant`, or `/ai-writer` pages.
  </action>
  <verify>npm run typecheck:server && npm --prefix server run test</verify>
  <done>All three AI services delegate cleanly to TenantAiGatewayService and existing backend tests remain green.</done>
</task>

<task type="auto">
  <name>Connect /cronjob and /ai-configuration workspace pages to live Managed Scheduler & AI Gateway APIs</name>
  <files>CMS/src/app/(workspace)/cronjob/page.tsx, CMS/src/app/(workspace)/ai-configuration/page.tsx</files>
  <action>
    1. Update `CMS/src/app/(workspace)/cronjob/page.tsx`: wire React Query queries & mutations to `GET /api/scheduler/jobs`, `GET /api/scheduler/runs`, `POST /api/scheduler/jobs/:jobKey/run` ("Run Now"), `POST /api/scheduler/jobs/:jobKey/pause|resume`, and `POST /api/scheduler/runs/:runId/retry` (DLQ retry). Render KPI `<StatCard>` tiles (Registered Jobs, Running, Succeeded 24h, Dead-Letter Queue), live jobs table, and execution history table with status badges.
    2. Update `CMS/src/app/(workspace)/ai-configuration/page.tsx`: wire to `GET /api/ai/gateway/config`, `PUT /api/ai/gateway/config`, `POST /api/ai/gateway/test`, and `GET /api/ai/gateway/usage`. Provide a single unified card layout for Provider/Model/Masked API Key, PII Redaction toggle, Monthly Token Budget progress bar, Retention Days (1–3650), and Unified AI Suite capability switches (`AI Business Advisor`, `AI Assistant`, `AI Document`, `AI Image`).
    3. Both pages MUST strictly conform to `AGENTS.md` (`max-w-7xl mx-auto`, `<PageHeader>`, `@/components/ui/*`, Phosphor/Lucide icons, zero raw emojis, safe unwraps `res?.data || res || {}`).
    AVOID: Keeping hardcoded static cronjob arrays or unmasked API key text inputs.
  </action>
  <verify>npm run cms:typecheck && npm run typecheck:all</verify>
  <done>`npm run typecheck:all` passes cleanly across root, `server/`, and `CMS/`, with both UIs wired to live APIs.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:all` passes with 0 errors
- [ ] `npm --prefix server run test` passes
- [ ] `/api/ai/gateway/config` never leaks raw API keys and enforces PII redaction + monthly token budget
- [ ] `/cronjob` and `/ai-configuration` strictly satisfy `AGENTS.md` Root UI standard
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
