# Phase 8, Plan 8.1 Summary — Declarative Composable Vertical Pack Engine, 93-Vertical Blueprint Catalog & REST API

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/8/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed; `server/src/index.ts`, `unified-catalog.service.ts`, and CMS files untouched — owned by Wave 2 Plans 8.2 & 8.3)

## Files Created

1. **`server/src/services/verticals/vertical-pack-blueprints.ts`** *(created)*
   - Defines strongly typed declarative vertical pack contracts: `VerticalPackFieldType` (`string`, `number`, `decimal`, `boolean`, `date`, `email`, `enum`, `employee_ref`), `VerticalPackArchetype`, `VerticalPackDeliveryMode`, `VerticalPackFieldDef`, `VerticalPackStateMachine`, `VerticalPackEntitySchema`, `VerticalPackStorefrontTemplate`, `VerticalPackBindings`, `VerticalPackBlueprint`, and `ARCHETYPE_METADATA`.
   - Exports `ALL_93_WORKDO_INDUSTRIAL_PACKS` (exact length **93**, zero duplicate slugs, 100% verbatim slug/name/headline match against `scratch/workdo-industrial-93.json`) and `BLUEPRINT_BY_SLUG`:
     - **18 Tier-1 Dedicated Suites (`deliveryMode: "tier1_dedicated"`):** routed directly to Phase 7 dedicated suites (`/verticals/healthcare` ×4, `/verticals/education` ×3, `/verticals/hospitality` ×4, `/verticals/fleet-ops` ×7).
     - **75 Long-Tail Composable Blueprints (`deliveryMode: "composable_pack"`):** organized across all 7 archetypes (`manufacturing_agri` ×10, `retail_rental` ×10, `booking_events_rec` ×18, `automotive_maintenance` ×14, `community_civic` ×7, `media_creative` ×7, `specialized_b2b` ×9) with 2 declarative entities per pack, typed schemas, Vault-flagged `sensitive` fields, strict state machines, `Decimal.js` billing bindings, HRMS employee bindings, and Public Storefront / QR Booking templates.

2. **`server/src/services/verticals/vertical-pack-engine.service.ts`** *(created)*
   - **Catalog & Schema Validator (`listCatalogBlueprints`, `getBlueprintBySlug`, `validatePackDefinition`):**
     - Supports `search`, `archetype`, and `deliveryMode` filtering while reporting canonical totals (`total: 93`, `tier1Count: 18`, `composableCount: 75`, and `archetypeCounts`).
     - Validates pack slugs, unique non-prototype-polluting entity/field keys (blocking `__proto__`, `constructor`, `prototype`), field types, non-empty `enumOptions`, valid `priceField`/`quantityField` references, complete state-machine integrity (`initialState` and all transition targets exist in `states`), storefront entity binding, and accounting GL accounts — throwing `VerticalPackError` HTTP **`400 INVALID_PACK_SCHEMA`** on violations.
   - **Pack Lifecycle (`installBlueprintPack`, `createCustomPack`, `listInstalledPacks`, `getInstalledPack`, `uninstallPack`):**
     - Supports 1-click blueprint installation (rejecting duplicate installs with HTTP `409 PACK_ALREADY_INSTALLED` and directing Tier-1 slugs to their dedicated route with HTTP `409 TIER1_USE_DEDICATED_SUITE`), custom pack authoring, per-entity record statistics, and clean pack/record uninstall.
   - **Declarative Record Runtime (`createPackRecord`, `listPackRecords`, `getPackRecordSensitiveFields`, `transitionPackRecordState`):**
     - Dynamically validates every declared field type, normalizes decimals via `Decimal.js`, strips XSS payloads via `HtmlSanitizerService`, encrypts all `sensitive: true` fields via `CredentialVaultService.encryptJson` bound to `${tenantId}:vpack:${packSlug}:${entityKey}:${recordId}` AAD (never stored in plaintext or exposed on list views; masked with `CredentialVaultService.maskSecret`), generates sequential `VP-YYYY-XXXX` codes, computes exact `Decimal.js` `computedTotal`, and attaches `hrmsBinding` and `accountingBinding`.
     - Enforces declarative state-machine transitions strictly: rejects illegal jumps or transitions out of terminal states with **HTTP `422 INVALID_STATE_TRANSITION`**, records full state-history audit entries, and emits `accountingPostingPreview` whenever entering `bindings.autoInvoiceOnStates`.
   - **Public Storefront & QR Booking Engine (`getPublicStorefront`, `submitPublicBooking`):**
     - Verifies pack installation and `storefront.enabled === true` (HTTP `404 STOREFRONT_NOT_AVAILABLE` otherwise), strips `sensitive` and `employee_ref` fields from public booking schemas, leaks zero internal secrets/actor IDs/GL codes, sanitizes public intake with `HtmlSanitizerService`, supports `catalogItemId` price hydration, creates live records in `initialState`, and returns `VP-YYYY-XXXX` booking confirmation.
   - **Dual Store Persistence (`PrismaVerticalPackStore` + `InMemoryVerticalPackStore`):**
     - Persists per-tenant state via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_pack_engine"`) with an injectable in-memory store for deterministic DB-free tests.

3. **`server/src/routes/verticals-packs.routes.ts`** *(created)*
   - Exports `verticalsPacksRouter`:
     - **Unauthenticated Public Storefront routes (mounted BEFORE `requireAuth`):**
       - `GET /public/storefront/:tenantId/:packSlug`
       - `POST /public/storefront/:tenantId/:packSlug/book`
     - **Protected Tenant Management & Runtime routes (guarded by `requireAuth` + `resolveTenantContext`):**
       - `GET /catalog`
       - `GET /installed`, `GET /installed/:packSlug`, `POST /install/:packSlug`, `POST /custom`, `DELETE /installed/:packSlug`
       - `GET /installed/:packSlug/entities/:entityKey/records`, `POST /installed/:packSlug/entities/:entityKey/records`
       - `POST /installed/:packSlug/entities/:entityKey/records/:recordId/transition`
       - `GET /installed/:packSlug/entities/:entityKey/records/:recordId/sensitive` (`Cache-Control: no-store, no-cache, must-revalidate`)

4. **`server/src/services/__tests__/vertical-pack-engine.test.ts`** *(created)*
   - **11** Vitest unit & Express HTTP integration tests covering:
     - Exact 93 WorkDo industrial pack coverage (`total: 93`, `tier1Count: 18`, `composableCount: 75`, exact 93-slug parity, all 18 Tier-1 dedicated route mappings, zero duplicates, all 93 blueprints passing `validatePackDefinition`, and catalog search/archetype/deliveryMode filters).
     - 1-click blueprint installs (`agriculture`, `bakery`, `gym`, `car-dealership`), duplicate `409`, Tier-1 redirect `409`, custom pack authoring, and HTTP `400 INVALID_PACK_SCHEMA` rejection for prototype keys (`__proto__`), empty enums, invalid initial states, and dangling transition targets.
     - Dynamic field validation, XSS stripping (`<script>`, `onerror`), AES-256-GCM Vault encryption (zero plaintext at rest, masked list views, tenant AAD tamper rejection), exact `Decimal.js` math (`19.99 * 3 = 59.97`, `0.10 * 3 = 0.30`), HRMS/Accounting binding summaries, `HTTP 422 INVALID_STATE_TRANSITION` enforcement, and `accountingPostingPreview` emission.
     - Public storefront & QR booking intake with zero secret/PII leakage, cross-tenant isolation, pack uninstall cleanup, and `PrismaVerticalPackStore` persistence under `group: "vertical_pack_engine"`.
     - Express HTTP integration verifying unauthenticated `200`/`201` on `/public/storefront/*`, `401` on `/catalog` and `/installed`, `200` `no-store` sensitive field decryption, `422` illegal transition over HTTP, and `400` invalid custom pack schema over HTTP.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/vertical-pack-engine.test.ts` | **PASS — 1 test file, 11 / 11 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |
| 93-Inventory Audit | Cross-check `vertical-pack-blueprints.ts` against `scratch/workdo-industrial-93.json` | **PASS — 93/93 exact slugs, names & headlines (0 missing)** |

## Must-Haves Verified

- [x] ALL 93 exact WorkDo Industrial Solutions slugs from `scratch/workdo-industrial-93.json` are accounted for in `ALL_93_WORKDO_INDUSTRIAL_PACKS` (`18` Tier-1 dedicated + `75` Composable blueprints across 7 archetypes)
- [x] `VerticalPackEngineService` enforces dynamic schema validation, XSS stripping via `HtmlSanitizerService`, AES-256-GCM encryption via `CredentialVaultService` (tenant AAD) for `sensitive: true` fields (masked on list views), `Decimal.js` billing & accounting posting previews, and strict state-machine enforcement (`HTTP 422 INVALID_STATE_TRANSITION`)
- [x] Public Storefront / QR Booking routes (`/public/storefront/:tenantId/:packSlug` and `/public/storefront/:tenantId/:packSlug/book`) run unauthenticated BEFORE `requireAuth` with zero PII/secret/GL leakage while all management & runtime routes enforce `requireAuth` + `resolveTenantContext`
