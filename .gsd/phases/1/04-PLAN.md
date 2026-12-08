---
phase: 1
plan: 4
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/services/unified-catalog.service.ts
  - server/src/routes/addons.routes.ts
  - CMS/src/lib/addon-navigation.ts
  - CMS/src/app/(workspace)/tenant/addon/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Backend UnifiedCatalogService exposes the 18 grouped Enterprise Platform Suites consolidating duplicated WorkDo add-ons while preserving 100% backward compatibility for existing tenant entitlements and legacy slugs"
    - "GET /api/addons/suites returns tenant-scoped suite cards with entitlement status, consolidated sub-capabilities, and active connector toggles"
    - "CMS/src/lib/addon-navigation.ts resolves grouped suite navigation cleanly without injecting duplicate flat sidebar modules"
    - "CMS/src/app/(workspace)/tenant/addon/page.tsx renders the Unified Enterprise Suites Marketplace adhering strictly to AGENTS.md Root UI standard (max-w-7xl mx-auto, PageHeader, @/components/ui/*, Phosphor/Lucide icons, zero raw emojis)"
  artifacts:
    - "server/src/services/unified-catalog.service.ts exports UNIFIED_ENTERPRISE_SUITES and getUnifiedSuitesForTenant"
    - "server/src/routes/addons.routes.ts exposes GET /suites and PATCH /suites/:suiteSlug/connectors"
    - "CMS/src/lib/addon-navigation.ts maps unified suite slugs and preserves ADDON_ALIASES"
    - "CMS/src/app/(workspace)/tenant/addon/page.tsx renders unified suite cards and in-suite connector configuration drawer"
  key_links:
    - "tenant/addon/page.tsx fetches GET /api/addons/suites via safe unwrap res?.data || res || {}"
    - "addons.routes.ts validates suite entitlement mutations via UnifiedCatalogService and logs via AuditService"
---

# Plan 1.4: Unified Enterprise Suite Catalog, Navigation Consolidation & Marketplace UI

<objective>
Consolidate the fragmented 149-slug legacy seed / 60-product catalog / 328-WorkDo-addon map into the locked **Unified Both Backend & Marketplace UI** architecture: 18 cohesive **Enterprise Platform Suites** (e.g., Unified Tenant AI Studio, Unified Payment Orchestrator, Omnichannel Messaging Hub, Zero-Trust SSO Hub, Executive Strategy Studio) with in-suite connector toggles and clean role-scoped sidebar navigation.

Purpose: Eliminate SKU clutter in the Marketplace UI and sidebar bloat across all portals while keeping every existing installed tenant entitlement 100% functional via canonical alias resolution.
Output: Unified suite registry in backend catalog + `/api/addons/suites` API + consolidated navigation map + upgraded `/tenant/addon` Marketplace UI.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- .gsd/ROADMAP.md
- AGENTS.md
- server/src/services/unified-catalog.service.ts
- server/src/routes/addons.routes.ts
- CMS/src/lib/addon-navigation.ts
- CMS/src/app/(workspace)/tenant/addon/page.tsx
</context>

<tasks>

<task type="auto">
  <name>Define 18 Unified Enterprise Suites in UnifiedCatalogService and expose /api/addons/suites</name>
  <files>server/src/services/unified-catalog.service.ts, server/src/routes/addons.routes.ts</files>
  <action>
    1. In `server/src/services/unified-catalog.service.ts`, add an authoritative `UNIFIED_ENTERPRISE_SUITES` registry modeling the 18 grouped suites from `.gsd/ROADMAP.md` (`suiteId`, `slug`, `name`, `domain`, `phase`, `tagline`, `description`, `icon`, `consolidatedSlugs[]` mapping all legacy Master HRMS & WorkDo slugs, `connectors[]` representing toggleable sub-capabilities inside the suite, and `primaryRoute`).
    2. Add `UnifiedCatalogService.getUnifiedSuitesForTenant(tenantId)` computing each suite's live installation/entitlement state by checking whether ANY of its `consolidatedSlugs` or `suite.slug` is active for `tenantId` (ensuring existing tenants keep immediate access without re-purchasing!).
    3. In `server/src/routes/addons.routes.ts`, add:
       - `GET /suites` returning the tenant's 18 grouped Enterprise Suites with installed state, connector breakdown, and phase readiness badge (`live` | `planned`).
       - `PATCH /suites/:suiteSlug/connectors` (tenant-admin gated via `requireTenantAdmin`) persisting per-suite enabled connector keys cleanly via `SettingsService` and recording an `AuditService` entry.
       - Expand `getRelatedSlugs()` so every new unified suite slug resolves its consolidated legacy aliases cleanly.
    AVOID: Removing or renaming existing `CANONICAL_CATALOG_REGISTRY` entries or breaking existing `/api/addons/catalog` callers (keep `/catalog` backward-compatible while `/suites` serves the unified view).
  </action>
  <verify>npm run typecheck:server && npm run validate:routes</verify>
  <done>Backend compiles with zero errors, `/api/addons/suites` is registered, and legacy catalog endpoints remain intact.</done>
</task>

<task type="auto">
  <name>Consolidate addon-navigation.ts into grouped Unified Suite navigation</name>
  <files>CMS/src/lib/addon-navigation.ts</files>
  <action>
    Inspect `CMS/src/lib/addon-navigation.ts` and align `MASTER_ADDON_REGISTRY` with the Unified Enterprise Suites:
    1. Ensure overlapping AI routes (`ai-business-advisor`, `ai-assistant`, `ai-document`, `ai-configuration`) group cleanly under a single `AI Studio` suite node (`standalone_with_submenu`) instead of scattering multiple top-level AI links.
    2. Ensure overlapping Strategy/Planning frameworks (`planning`, `business-plan`, `marketing-plan`, `business-model`, `mckinsey-7s`, `pestel`, `porters-five-forces`) resolve to the single `Strategy Studio` entry (`/strategy-studio`) via `aliases` and `requiredAddonSlugs`.
    3. Ensure `validateNavigationRegistry()` (if present) reports zero duplicate IDs, zero invalid routes, and zero circular parent references.
    AVOID: Breaking existing deep-link routes (all existing `/ai-*`, `/strategy-studio`, `/projects` URLs must continue matching active state cleanly).
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>`CMS/src/lib/addon-navigation.ts` passes TypeScript checks with zero duplicate or broken nav definitions.</done>
</task>

<task type="auto">
  <name>Upgrade Tenant Add-Ons Marketplace UI (/tenant/addon) to Unified Enterprise Suites standard</name>
  <files>CMS/src/app/(workspace)/tenant/addon/page.tsx</files>
  <action>
    Inspect `CMS/src/app/(workspace)/tenant/addon/page.tsx` and upgrade its Marketplace view to consume `GET /api/addons/suites` (using safe unwrap `res?.data || res || {}`) while keeping existing install/enable/billing actions functional:
    1. Strictly follow `AGENTS.md` Root Theme: `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">`, `<PageHeader>`, `@/components/ui/card`, `@/components/ui/badge`, `@/components/ui/button`, `@/components/ui/dialog`, Phosphor/Lucide vector icons (ZERO raw emojis).
    2. Display domain filter pills (`All Suites`, `Platform & AI`, `People & HR`, `Finance & Payments`, `Operations & Projects`, `Comms & Security`, `Industry Verticals`), live KPI `<StatCard>` metrics (Active Suites, Consolidated Capabilities, Available Connectors), and clean Suite Cards showing included sub-modules and live status.
    3. Clicking "Configure Connectors" on an installed suite opens a Radix `<Dialog>` listing its in-suite toggles (calling `PATCH /api/addons/suites/:suiteSlug/connectors` with toast feedback) — eliminating the 60+ duplicate connector card sprawl.
    AVOID: Hardcoding mock suite data or bypassing server entitlement checks on the client.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>`/tenant/addon` compiles cleanly with zero TypeScript errors and adheres strictly to `AGENTS.md`.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` pass with 0 errors
- [ ] `npm run validate:routes` passes
- [ ] `/api/addons/suites` returns all 18 Unified Enterprise Suites with legacy slug entitlement parity
- [ ] `/tenant/addon` uses only `@/components/ui/*` primitives and zero raw emojis
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
