---
phase: 8
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/verticals/vertical-pack-blueprints.ts
  - server/src/services/verticals/vertical-pack-engine.service.ts
  - server/src/routes/verticals-packs.routes.ts
  - server/src/services/__tests__/vertical-pack-engine.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "ALL 93 exact WorkDo Industrial Solutions slugs from scratch/workdo-industrial-93.json are accounted for in ALL_93_WORKDO_INDUSTRIAL_PACKS (Tier-1 dedicated routes from Phase 7 + declarative Composable Blueprints for all remaining long-tail verticals)"
    - "Declarative VerticalPackEngineService validates custom entity schemas dynamically (required, string, number, decimal via Decimal.js, boolean, date, email, enum, employee_ref), strips XSS via HtmlSanitizerService, encrypts sensitive fields via CredentialVaultService (tenant AAD), and enforces declarative state-machine transitions (HTTP 422 INVALID_STATE_TRANSITION)"
    - "Public Storefront / QR Booking template endpoints (/public/storefront/:tenantId/:packSlug and /public/storefront/:tenantId/:packSlug/book) run unauthenticated with zero PII/secret leakage while keeping all management routes protected by requireAuth and resolveTenantContext"
  artifacts:
    - "server/src/services/verticals/vertical-pack-blueprints.ts exists and exports ALL_93_WORKDO_INDUSTRIAL_PACKS with exact length 93"
    - "server/src/services/verticals/vertical-pack-engine.service.ts exists and exports VerticalPackEngineService"
    - "server/src/routes/verticals-packs.routes.ts exists and exports verticalsPacksRouter"
    - "server/src/services/__tests__/vertical-pack-engine.test.ts passes under vitest"
  key_links:
    - "vertical-pack-engine.service.ts uses CredentialVaultService, HtmlSanitizerService, and Decimal from decimal.js"
    - "verticals-packs.routes.ts mounts unauthenticated /public/storefront/* BEFORE requireAuth and protects all pack/record management endpoints"
---

# Plan 8.1: Declarative Composable Vertical Pack Engine, Full 93-Vertical Blueprint Catalog & REST API

<objective>
Build Master HRMS's declarative **Composable Vertical Pack Engine** capable of installing and running any of the **93 WorkDo Industrial Solutions** (routing the Tier-1 verticals directly to Phase 7 dedicated suites and executing all remaining ~75 long-tail specialized verticals through a unified custom entity schema, state-machine, storefront/QR booking template, and HRMS/Accounting binding engine).

Purpose: Deliver 100% coverage of WorkDo's 93 Industrial Solutions without duplicating codebase modules, allowing tenants to activate pre-built industry packs or author brand-new vertical packs declaratively.
Output: `vertical-pack-blueprints.ts` (93 packs), `vertical-pack-engine.service.ts`, `verticals-packs.routes.ts`, and passing Vitest suite (`vertical-pack-engine.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- C:\Users\TSV Global Solutions\.gemini\antigravity\brain\175b6a22-87e8-4a3d-8aa6-a69da7aad1e3\scratch\workdo-industrial-93.json
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/html-sanitizer.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build ALL_93_WORKDO_INDUSTRIAL_PACKS blueprint catalog and declarative VerticalPackEngineService</name>
  <files>server/src/services/verticals/vertical-pack-blueprints.ts, server/src/services/verticals/vertical-pack-engine.service.ts, server/src/services/__tests__/vertical-pack-engine.test.ts</files>
  <action>
    1. Read `C:\Users\TSV Global Solutions\.gemini\antigravity\brain\175b6a22-87e8-4a3d-8aa6-a69da7aad1e3\scratch\workdo-industrial-93.json` to get EVERY SINGLE ONE of the 93 exact WorkDo industrial slugs and names!
    2. Create `server/src/services/verticals/vertical-pack-blueprints.ts`:
       - Define clean typed interfaces: `VerticalPackFieldType = "string" | "number" | "decimal" | "boolean" | "date" | "email" | "enum" | "employee_ref"`, `VerticalPackFieldDef`, `VerticalPackStateMachine`, `VerticalPackEntitySchema`, `VerticalPackStorefrontTemplate`, `VerticalPackBindings` (`hrmsEmployeeField`, `accountingRevenueAccount`, `accountingExpenseAccount`, `autoInvoiceOnStates`), and `VerticalPackBlueprint`.
       - Define rich archetype templates (`tier1_dedicated`, `manufacturing_agri`, `retail_rental`, `booking_events_rec`, `automotive_maintenance`, `community_civic`, `media_creative`, `specialized_b2b`) with real domain entities, typed fields, strict allowed state transitions, storefront/QR templates, and HRMS/Accounting bindings.
       - Map ALL **93 exact slugs** from `workdo-industrial-93.json` into `ALL_93_WORKDO_INDUSTRIAL_PACKS` (verify `ALL_93_WORKDO_INDUSTRIAL_PACKS.length === 93` and zero duplicate slugs!):
         - The Phase 7 dedicated Tier-1 verticals (`hospital-management-dash-saas-add-on`, `pharmacy-management-dash-saas-add-on`, `medical-lab-management-dash-saas-add-on`, `blood-bank-dash-saas-add-on`, `school-institute-management-dash-saas-add-on`, `scholarship-dash-saas-add-on`, `library-management-dash-saas-add-on`, `hotel-room-management-dash-saas-add-on`, `property-management-dash-saas-add-on`, `beauty-spa-management-dash-saas-add-on`, `coworking-space-management-dash-saas-add-on`, `fleet-dash-saas-add-on`, `garage-workshop-management-dash-saas-add-on`, `vehicle-booking-management-dash-saas-add-on`, `courier-management-dash-saas-add-on`, `freight-management-system-dash-saas-add-on`, `construction-management-dash-saas-add-on`, `legal-case-management-dash-saas-add-on`) have `deliveryMode: "tier1_dedicated"` and `dedicatedRoute` pointing directly to `/verticals/healthcare`, `/verticals/education`, `/verticals/hospitality`, or `/verticals/fleet-ops`!
         - All remaining **75 long-tail verticals** have `deliveryMode: "composable_pack"` with complete declarative entity schemas, state machines, storefront/QR templates, and HRMS/Accounting bindings ready for 1-click installation!
    3. Create `server/src/services/verticals/vertical-pack-engine.service.ts`:
       - `listCatalogBlueprints({ search?, archetype?, deliveryMode? })` returning summary + total counts (`total: 93`, `tier1Count: 18`, `composableCount: 75`).
       - `validatePackDefinition(pack)`: checks non-empty slug/name, unique entity keys (rejecting `__proto__`, `constructor`, `prototype`), valid field types, non-empty `enumOptions` for enum fields, valid state machine (`initialState` exists in `states`, every transition target exists in `states`). Throws `VerticalPackError` HTTP `400` on schema violations.
       - `installBlueprintPack(tenantId, packSlug, actor)` / `createCustomPack(tenantId, packDefinition, actor)` / `listInstalledPacks(tenantId)` / `getInstalledPack(tenantId, packSlug)` / `uninstallPack(tenantId, packSlug)`.
       - **Declarative Record Runtime**:
         - `createPackRecord(tenantId, packSlug, entityKey, inputData, actor)`: validates every declared field (required, type checks, `email` regex, `enum` membership, `Decimal.js` normalization for `decimal`), strips XSS via `HtmlSanitizerService` on strings, encrypts any field with `sensitive: true` via `CredentialVaultService.encryptJson` bound to `${tenantId}:vpack:${packSlug}:${entityKey}:${recordId}` AAD (never stored or returned in plaintext on list views!), computes `Decimal.js` `computedTotal` if `priceField`/`quantityField` configured, sets `currentState = entity.stateMachine.initialState`, generates sequential prefixed code (`VP-YYYY-XXXX`), and attaches HRMS & Accounting binding summary (`hrmsBinding`, `accountingBinding`).
         - `listPackRecords(tenantId, packSlug, entityKey, { state?, search? })` & `getPackRecordSensitiveFields(tenantId, packSlug, entityKey, recordId, actor)` (explicit decrypted view for authorized tenant admins).
         - `transitionPackRecordState(tenantId, packSlug, entityKey, recordId, { targetState, note?, actor })`: strictly checks `entity.stateMachine.transitions[record.currentState]` — rejects illegal transitions with HTTP `422 INVALID_STATE_TRANSITION`, appends state history audit entry, and emits an `accountingPostingPreview` whenever `targetState` is in `pack.bindings.autoInvoiceOnStates`!
       - **Public Storefront & QR Booking Engine**:
         - `getPublicStorefront(tenantId, packSlug)`: verifies pack is installed and `storefront.enabled === true` (HTTP `404` otherwise), returns zero internal PII/secrets: pack title, tagline, primary entity booking fields (excluding `sensitive` internal fields), bookable items/catalog options, and deterministic `qrBookingUrl`.
         - `submitPublicBooking(tenantId, packSlug, payload)`: unauthenticated intake validated against the pack's storefront entity schema, XSS-sanitized via `HtmlSanitizerService`, creating a live record in `initialState` and returning a public confirmation reference (`VP-YYYY-XXXX`).
       - Persist per-tenant cleanly via Prisma `Setting` (`scope: "TENANT"`, `group: "vertical_pack_engine"`) + injectable `InMemoryVerticalPackStore`.
    4. Create `server/src/services/__tests__/vertical-pack-engine.test.ts` testing:
       - Exact 93 WorkDo industrial pack coverage (`total === 93`, `tier1 === 18`, `composable === 75`, zero duplicate slugs, all valid schemas).
       - 1-click blueprint install (e.g., `agriculture-management-dash-saas-add-on`, `bakery-store-dash-saas-add-on`, `gym-management-dash-saas-add-on` or `car-dealership-dash-saas-add-on`) + Custom Pack authoring + invalid schema HTTP `400` rejection.
       - Dynamic field validation, XSS stripping, Vault encryption on `sensitive: true` fields (masked on list, tenant AAD isolated), `Decimal.js` `computedTotal` & accounting binding preview, and state-machine enforcement (`HTTP 422 INVALID_STATE_TRANSITION` on illegal jump, `200` on valid step).
       - Public storefront & QR booking intake + cross-tenant isolation.
    AVOID: Using `eval`, storing sensitive fields in plaintext, or missing any of the 93 WorkDo industrial slugs.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-pack-engine.test.ts && npm run typecheck:server</verify>
  <done>All 93 vertical blueprints and declarative engine unit tests pass and typecheck:server exits 0.</done>
</task>

<task type="auto">
  <name>Create verticals-packs.routes.ts (public storefront + authenticated pack builder/runtime routes) and add HTTP integration tests</name>
  <files>server/src/routes/verticals-packs.routes.ts, server/src/services/__tests__/vertical-pack-engine.test.ts</files>
  <action>
    1. Create `server/src/routes/verticals-packs.routes.ts`:
       - Mount unauthenticated public storefront routes BEFORE `requireAuth`:
         - `GET /public/storefront/:tenantId/:packSlug`
         - `POST /public/storefront/:tenantId/:packSlug/book`
       - Mount `verticalsPacksRouter.use(requireAuth, resolveTenantContext)` for ALL management & runtime endpoints:
         - `GET /catalog` (filterable 93-vertical blueprint gallery)
         - `GET /installed`, `POST /install/:packSlug`, `POST /custom`, `DELETE /installed/:packSlug`
         - `GET /installed/:packSlug/entities/:entityKey/records`
         - `POST /installed/:packSlug/entities/:entityKey/records`
         - `POST /installed/:packSlug/entities/:entityKey/records/:recordId/transition`
         - `GET /installed/:packSlug/entities/:entityKey/records/:recordId/sensitive`
    2. Add Express HTTP integration tests in `server/src/services/__tests__/vertical-pack-engine.test.ts` verifying unauthenticated public storefront/booking (`200`/`201`), `401` auth enforcement on `/catalog` and `/installed`, `422` illegal state transition over HTTP, and `400` invalid custom pack schema.
    AVOID: Touching `server/src/index.ts` in Wave 1 (mounting is owned by Wave 2 Plan 8.2).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/vertical-pack-engine.test.ts && npm run typecheck:server</verify>
  <done>All vertical pack engine & Express router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/vertical-pack-engine.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Exact 93 WorkDo industrial packs verified (`18` Tier-1 + `75` Composable), state-machine illegal transitions return HTTP 422, and public storefront leaks zero internal secrets
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
