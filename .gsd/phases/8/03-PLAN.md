---
phase: 8
plan: 3
wave: 2
depends_on: ["01"]
files_modified:
  - CMS/src/app/(workspace)/verticals/pack-builder/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "/verticals/pack-builder delivers an AGENTS.md Root Theme Composable Vertical Pack Builder & 93-Industry Studio"
    - "Users can browse/filter all 93 WorkDo industrial verticals (deep-linking to Phase 7 Tier-1 Suites or installing any of the 75 Composable Blueprints in 1 click), execute installed pack entity records with dynamic schema validation & state-machine transitions, author brand-new custom vertical packs, and preview/copy public Storefront & QR booking links"
    - "Strictly passes AGENTS.md (max-w-7xl mx-auto, PageHeader, StatCard, @/components/ui/*, Lucide icons, ZERO raw emojis, safe API unwraps) and Modern Web Guidance (tabIndex={0} tables, overscroll-contain dialogs, single-row accessible tabs, autoFocus on Cancel for Uninstall confirmation)"
  artifacts:
    - "CMS/src/app/(workspace)/verticals/pack-builder/page.tsx exists and passes tsc --noEmit"
  key_links:
    - "pack-builder/page.tsx consumes /verticals/packs/catalog, /installed, /install/:packSlug, /custom, /installed/:packSlug/entities/:entityKey/records*, and /public/storefront/:tenantId/:packSlug"
---

# Plan 8.3: Composable Vertical Pack Builder & 93-Industry Studio CMS Workspace (`/verticals/pack-builder`)

<objective>
Build Master HRMS's flagship **Composable Vertical Pack Builder & 93-Industry Studio** at `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx` allowing tenants to browse all 93 WorkDo industrial solutions, launch Tier-1 dedicated suites, install long-tail declarative vertical packs in one click, run dynamic schema-driven entity records & state machines, author custom vertical packs, and publish QR storefront booking links.

Purpose: Deliver the unified UI capstone for Phase 8 and the 328-WorkDo-Addon Enterprise Suite program strictly conforming to `AGENTS.md` Root Theme and Modern Web Guidance.
Output: `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx` passing `npm run cms:typecheck` and `AGENTS.md` / 0-emoji audit.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- server/src/routes/verticals-packs.routes.ts
- server/src/services/verticals/vertical-pack-engine.service.ts
- server/src/services/verticals/vertical-pack-blueprints.ts
</context>

<tasks>

<task type="auto">
  <name>Build /verticals/pack-builder Composable Vertical Pack Builder & 93-Industry Studio CMS Page</name>
  <files>CMS/src/app/(workspace)/verticals/pack-builder/page.tsx</files>
  <action>
    Read `server/src/routes/verticals-packs.routes.ts` and `server/src/services/verticals/vertical-pack-engine.service.ts` FIRST so every API route, field name, and response shape matches 100%!
    Create `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx`:
    1. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader title="Composable Vertical Pack Studio" description="Activate any of 93 industrial vertical blueprints or compose custom entity schemas, state machines, and QR booking storefronts." ... />` and 4 `<StatCard>` KPIs (Total 93 Industry Catalog, Tier-1 Dedicated Suites, Installed Composable Packs, Active Entity Records).
    2. Single-row horizontally scrollable 4-tab `TabsList` (`flex-nowrap overflow-x-auto`, non-color-only active bottom border `data-[state=active]:border-b-2 data-[state=active]:border-primary`):
       - **`93-Industry Gallery`** (default): consumes `GET /verticals/packs/catalog` with `<search>` filter, archetype filter pills (`All`, `Tier-1 Dedicated (18)`, `Manufacturing & Agri`, `Retail & Rental`, `Booking & Events`, `Automotive & Services`, `Community & Civic`, `Media & Creative`, `Specialized B2B`), showing cards with entity/state/storefront badges; Tier-1 cards link directly via Next `<Link href={pack.dedicatedRoute}>Open Dedicated Suite</Link>`, and Composable Blueprint cards offer 1-click **`Install Pack`** (`POST /verticals/packs/install/:packSlug`) or **`Open Runtime`** if already installed!
       - **`Installed Pack Runtime`**: selector for installed packs (`GET /verticals/packs/installed`) and their declared entities; displays entity schema pills, state-machine flow strip, HRMS Employee & Accounting Ledger binding summary badges, keyboard-scrollable `tabIndex={0}` `role="region"` Records Table (`GET /verticals/packs/installed/:packSlug/entities/:entityKey/records`), dynamic **`New Record`** dialog (`POST .../records` rendering exact typed inputs for `string`, `number`, `decimal`, `boolean`, `date`, `email`, `enum`, `employee_ref` + Vault badge for `sensitive` fields), **`Advance State`** transition modal (`POST .../transition` highlighting valid next states and surfacing HTTP `422 INVALID_STATE_TRANSITION` cleanly), Vault **`View Sensitive Fields`** modal (`GET .../sensitive`), and destructive **`Uninstall Pack`** confirmation (`autoFocus` on Cancel button, calling `DELETE /verticals/packs/installed/:packSlug`).
       - **`Custom Pack Builder`**: interactive declarative pack authoring form (`POST /verticals/packs/custom`) letting admins compose a custom vertical pack slug, name, archetype, entity schema (add/remove typed fields with required/sensitive toggles), state machine (`states` + `initialState` + `transitions`), storefront/QR enable toggle, and HRMS/Accounting bindings — with live schema validation feedback!
       - **`Public Storefront & QR`**: select any storefront-enabled installed pack to inspect its live public storefront payload (`GET /verticals/packs/public/storefront/:tenantId/:packSlug`), copy the public booking URL & QR payload string, and test submitting a live public booking (`POST /verticals/packs/public/storefront/:tenantId/:packSlug/book`) right from the preview card!
    3. Strictly obey `AGENTS.md` & Modern Web Guidance: ZERO raw emojis, Lucide icons only, `overscroll-contain` on EVERY Radix `<DialogContent>`, `tabIndex={0}` `role="region"` on every table, `autoFocus` on Cancel in destructive modals, ZERO `dangerouslySetInnerHTML`, safe API unwraps `res?.data || res || {}`.
    AVOID: Hardcoding the 93 blueprints in the client (consume `GET /verticals/packs/catalog` dynamically!) or touching any files outside `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx`.
  </action>
  <verify>npm run cms:typecheck</verify>
  <done>/verticals/pack-builder compiles cleanly with 0 TypeScript errors and 0 raw emojis.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run cms:typecheck` exits 0
- [ ] `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx` passes `AGENTS.md` Root Theme, Modern Web Guidance, and 0-emoji audit
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
