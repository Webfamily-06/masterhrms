---
phase: 2
plan: 5
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/services/strategy-studio.service.ts
  - server/src/routes/strategy-studio.routes.ts
  - server/src/services/__tests__/strategy-studio.test.ts
  - CMS/src/app/(workspace)/strategy-studio/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "StrategyStudioService persists tenant strategy documents durably in PostgreSQL (Prisma setting table, replacing volatile in-memory Map that lost data on server restart)"
    - "All 8 consolidated frameworks replacing WorkDo's 9 fragmented Planning SKUs are supported with complete section schemas (swot, pestel + pest alias, porter-five-forces, mckinsey-7s, business-model-canvas, business-plan, marketing-plan, planning-roadmap)"
    - "GET /api/strategy-studio/telemetry-snapshot injects live Master HRMS headcount, department counts, active OKR progress, and revenue-vs-payroll metrics into strategic canvases"
    - "POST /api/strategy-studio/documents/:id/ai-draft leverages TenantAiGatewayService (with PII redaction) to draft framework items safely"
    - "CMS/src/app/(workspace)/strategy-studio/page.tsx renders all 8 unified frameworks, live HRMS telemetry banner, and AI Draft Assist strictly conforming to AGENTS.md Root UI standard"
  artifacts:
    - "server/src/services/strategy-studio.service.ts uses durable tenant persistence and exports getAllFrameworks, getLiveHrmsTelemetrySnapshot, and generateAiDraftItems"
    - "server/src/routes/strategy-studio.routes.ts exposes /frameworks, /telemetry-snapshot, and /documents/:id/ai-draft"
    - "server/src/services/__tests__/strategy-studio.test.ts passes under vitest"
    - "CMS/src/app/(workspace)/strategy-studio/page.tsx renders all 8 consolidated frameworks with AGENTS.md compliance"
  key_links:
    - "strategy-studio.service.ts calls TenantAiGatewayService from Plan 1.5 for AI-assisted drafting"
    - "strategy-studio/page.tsx fetches /strategy-studio/frameworks, /strategy-studio/documents, and /strategy-studio/telemetry-snapshot"
---

# Plan 2.5: Unified Executive Strategy Studio (9 WorkDo Planning SKUs → 1 Durable Canvas + Live HRMS Telemetry)

<objective>
Replace WorkDo's 9 duplicated Planning/Framework SKUs (`Planning`, `Business Plan`, `Marketing Plan`, `Business Model`, `SWOT`, `McKinsey 7-S`, `PESTEL`, `PEST`, `Porter's Five Forces`) and eliminate the volatile in-memory `strategyDocStore` Map in `strategy-studio.service.ts` by upgrading **Executive Strategy Studio** with durable tenant persistence, all 8 complete framework schemas (with `pest` cleanly aliased to `pestel`), live Master HRMS workforce/financial telemetry snapshots, and PII-safe AI Draft Assist via `TenantAiGatewayService`.

Purpose: Turn Strategy Studio into a genuinely durable, data-backed executive planning hub directly integrated with Master HRMS.
Output: Durable `StrategyStudioService`, expanded `strategy-studio.routes.ts`, Vitest suite, and upgraded `/strategy-studio` workspace page.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- AGENTS.md
- server/src/services/strategy-studio.service.ts
- server/src/routes/strategy-studio.routes.ts
- server/src/services/ai-gateway.service.ts
- CMS/src/app/(workspace)/strategy-studio/page.tsx
- docs/workdo-dash-saas-research/addons/hr/planning-dash-saas-add-on/Addon_Name.md
</context>

<tasks>

<task type="auto">
  <name>Upgrade StrategyStudioService with durable DB persistence, all 8 complete frameworks, HRMS telemetry, and AI Draft Assist</name>
  <files>server/src/services/strategy-studio.service.ts, server/src/services/__tests__/strategy-studio.test.ts</files>
  <action>
    Read the full `server/src/services/strategy-studio.service.ts` first, then upgrade it cleanly:
    1. Complete ALL 8 framework templates (replacing empty fallback arrays!): `swot`, `pestel` (accepting `pest` alias), `porter-five-forces` (5 competitive force sections), `mckinsey-7s`, `business-model-canvas` (`bmc` alias), `business-plan` (Executive Summary, Market Analysis, Org & Headcount Plan, Operations, Financial Projections, Milestones), `marketing-plan` (Target Personas, Positioning, Channels, Campaign Calendar, Budget & KPIs), and `planning-roadmap` (Challenges, Strategic Initiatives, Owners, Target Quarters, Status).
    2. Replace the volatile in-memory `strategyDocStore` with durable PostgreSQL persistence using tenant-scoped Prisma `setting` rows (group `strategy_studio`, key `documents`, falling back gracefully to an injectable store in unit tests so tests are deterministic and production never loses documents on restart!). Keep all existing exported method signatures (`getTemplate`, `listDocuments`, `createDocument`, `addItem`, `exportDocument`) plus add `updateItem`, `deleteItem`, and `deleteDocument`.
    3. Add `getLiveHrmsTelemetrySnapshot(tenantId)` aggregating live counts from `employee` (active headcount, department distribution), `okrObjective` (or safe fallback if empty), and current-month revenue vs payroll totals — returning sanitized aggregate KPIs (zero personal employee PII!).
    4. Add `generateAiDraftItems(tenantId, documentId, { promptContext? })` calling `TenantAiGatewayService.redactPii(...)` and `TenantAiGatewayService.checkAndRecordUsage(...)` to generate structured draft items per framework category (with deterministic structured fallback suggestions when no tenant LLM key is configured yet, flagged `source: "template_fallback"` vs `"ai_gateway"`).
    5. Write `server/src/services/__tests__/strategy-studio.test.ts` verifying all 8 templates (including `pest` → `pestel` alias), durable persistence across service reloads, tenant isolation, telemetry aggregation, and AI draft PII redaction + fallback behavior.
    AVOID: Storing raw employee names/emails in strategy telemetry snapshots or leaving `strategyDocStore` as the sole persistence layer.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/strategy-studio.test.ts && npm run typecheck:server</verify>
  <done>All Strategy Studio unit tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Expand strategy-studio.routes.ts and upgrade /strategy-studio CMS workspace UI</name>
  <files>server/src/routes/strategy-studio.routes.ts, CMS/src/app/(workspace)/strategy-studio/page.tsx</files>
  <action>
    1. In `server/src/routes/strategy-studio.routes.ts`, add authenticated tenant-scoped routes:
       - `GET /frameworks` (returns all 8 unified framework descriptors & category definitions)
       - `GET /telemetry-snapshot` (live Master HRMS aggregate workforce/OKR/financial context)
       - `POST /documents/:id/ai-draft` (generates & optionally appends structured draft items)
       - `DELETE /documents/:id/items/:itemId` and `DELETE /documents/:id`
    2. Upgrade `CMS/src/app/(workspace)/strategy-studio/page.tsx` strictly adhering to `AGENTS.md` Root UI standard (`max-w-7xl mx-auto`, `<PageHeader>`, `<StatCard>`, `@/components/ui/*`, Phosphor/Lucide icons, zero raw emojis, safe unwraps `res?.data || res || {}`):
       - Framework switcher tabs/selector covering all 8 consolidated frameworks (`SWOT`, `PESTEL`, `Porter's 5 Forces`, `McKinsey 7-S`, `Business Model Canvas`, `Business Plan`, `Marketing Plan`, `Strategic Planning`).
       - Live Master HRMS Telemetry KPI strip (`Active Headcount`, `Departments`, `Active Initiatives`, `Monthly Margin / Payroll Context`).
       - Interactive Canvas grid with add/remove items, impact score badges (`1–5`), one-click "AI Draft Assist" button calling `POST /strategy-studio/documents/:id/ai-draft`, and Markdown/JSON export.
    AVOID: Hardcoding mock telemetry numbers or breaking existing `/strategy-studio/documents` API contracts.
  </action>
  <verify>npm run typecheck:server && npm run cms:typecheck</verify>
  <done>Server and CMS typechecks pass with 0 errors and `/strategy-studio` renders all 8 unified frameworks cleanly.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/strategy-studio.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` pass with 0 errors
- [ ] Zero raw emojis in `CMS/src/app/(workspace)/strategy-studio/page.tsx`
- [ ] Strategy documents survive simulated store reload (durable persistence verified)
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
