---
phase: 8
plan: 2
wave: 2
depends_on: ["01"]
files_modified:
  - server/src/index.ts
  - server/src/services/unified-catalog.service.ts
  - CMS/src/lib/addon-navigation.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "server/src/index.ts mounts verticalsPacksRouter at /api/verticals/packs and /api/v1/verticals/packs"
    - "UNIFIED_ENTERPRISE_SUITES in unified-catalog.service.ts maintains exact length 18 with Suite #18 wired cleanly to /verticals/pack-builder and connectors covering Healthcare, Education, Hospitality, Fleet-Ops, and Composable Pack Builder (100% of unified-suites.test.ts passing)"
    - "CMS/src/lib/addon-navigation.ts registers navigation links for /verticals/pack-builder, /verticals/healthcare, /verticals/education, /verticals/hospitality, and /verticals/fleet-ops under the Industrial Verticals suite"
  artifacts:
    - "server/src/index.ts mounts verticalsPacksRouter"
    - "server/src/services/unified-catalog.service.ts routes Suite #18 to /verticals/pack-builder with all 5 vertical routes represented"
    - "CMS/src/lib/addon-navigation.ts exposes all 5 Phase 7 & 8 vertical routes cleanly"
  key_links:
    - "server/src/index.ts imports verticalsPacksRouter from ./routes/verticals-packs.routes"
    - "unified-catalog.service.ts and addon-navigation.ts align on /verticals/pack-builder, /verticals/healthcare, /verticals/education, /verticals/hospitality, and /verticals/fleet-ops"
---

# Plan 8.2: Mount Vertical Packs Router & Wire All Phase 7/8 Vertical Suites into Unified Catalog & Navigation

<objective>
Mount `verticalsPacksRouter` in `server/src/index.ts` and connect Suite #18 (`Enterprise Industrial Verticals + Vertical Pack Engine`) across `unified-catalog.service.ts` and `CMS/src/lib/addon-navigation.ts` so every tenant can discover and launch `/verticals/pack-builder` and all four Tier-1 Vertical Suites directly from the Marketplace and sidebar navigation.

Purpose: Complete end-to-end backend + catalog + navigation integration for all 18 Unified Enterprise Suites across Phases 1–8.
Output: Updated `server/src/index.ts`, `unified-catalog.service.ts`, and `CMS/src/lib/addon-navigation.ts`, verified via `unified-suites.test.ts`, `typecheck:server`, and `cms:typecheck`.
</objective>

<context>
Load for context:
- server/src/index.ts
- server/src/services/unified-catalog.service.ts
- server/src/services/__tests__/unified-suites.test.ts
- CMS/src/lib/addon-navigation.ts
</context>

<tasks>

<task type="auto">
  <name>Mount verticalsPacksRouter in server/src/index.ts and wire Suite #18 vertical routes in unified-catalog.service.ts & addon-navigation.ts</name>
  <files>server/src/index.ts, server/src/services/unified-catalog.service.ts, CMS/src/lib/addon-navigation.ts</files>
  <action>
    1. Read the relevant sections of `server/src/index.ts`, `server/src/services/unified-catalog.service.ts` (around Suite #18 `industrial-verticals`), `server/src/services/__tests__/unified-suites.test.ts`, and `CMS/src/lib/addon-navigation.ts` FIRST!
    2. In `server/src/index.ts`: import `verticalsPacksRouter` from `./routes/verticals-packs.routes` and mount right beside the Phase 7 vertical routers:
       `app.use(["/api/verticals/packs", "/api/v1/verticals/packs"], verticalsPacksRouter);`
    3. In `server/src/services/unified-catalog.service.ts`:
       - Keep `UNIFIED_ENTERPRISE_SUITES` at EXACTLY 18 suites (preserving all existing suiteIds, slugs, domains, Phosphor `ph-*` icons, and `unified-suites.test.ts` invariants!).
       - Update Suite #18 (`Enterprise Industrial Verticals + Vertical Pack Engine`) so `primaryRoute` points to `"/verticals/pack-builder"` (and connectors reference `/verticals/healthcare`, `/verticals/education`, `/verticals/hospitality`, `/verticals/fleet-ops`, and `/verticals/pack-builder` cleanly, keeping all existing legacy consolidatedSlugs intact!).
    4. In `CMS/src/lib/addon-navigation.ts`:
       - Register clean navigation entries/children for the Industrial Verticals Suite pointing to `/verticals/pack-builder`, `/verticals/healthcare`, `/verticals/education`, `/verticals/hospitality`, and `/verticals/fleet-ops` without breaking any existing navigation aliases or routes.
    AVOID: Changing `UNIFIED_ENTERPRISE_SUITES.length` (must stay 18) or touching `CMS/src/app/(workspace)/verticals/pack-builder/page.tsx` (owned by Plan 8.3).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/unified-suites.test.ts && npm run typecheck:server && npm run cms:typecheck</verify>
  <done>unified-suites.test.ts passes 100%, server/CMS typechecks exit 0, and all 5 vertical routes are cleanly wired.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/unified-suites.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` both exit 0
- [ ] `server/src/index.ts` mounts `/api/verticals/packs` and `/api/v1/verticals/packs`
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
