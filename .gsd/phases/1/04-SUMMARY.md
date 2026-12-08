---
phase: 1
plan: 4
wave: 2
status: complete
completed_at: 2026-12-08
---

# Plan 1.4 Summary: Unified Enterprise Suite Catalog, Navigation Consolidation & Marketplace UI

## What Was Delivered

### 1. 18 Unified Enterprise Platform Suites in `UnifiedCatalogService`
- File: `server/src/services/unified-catalog.service.ts`
- Added `UNIFIED_ENTERPRISE_SUITES`, `UNIFIED_SUITE_DOMAINS`, `findUnifiedSuite()`, `getUnifiedSuiteByExactSlug()`, `getUnifiedSuiteConnectorSettingKey()`, `UnifiedCatalogService.getUnifiedSuitesForTenant(tenantId)`, and `UnifiedCatalogService.getUnifiedSuiteForTenant(tenantId, suiteSlugOrId)`.
- Modeled all **18 cohesive Enterprise Suites** from `.gsd/ROADMAP.md` spanning all 6 marketplace domains (`Platform & AI`, `People & HR`, `Finance & Payments`, `Operations & Projects`, `Comms & Security`, `Industry Verticals`), consolidating 328 WorkDo capabilities and defining toggleable in-suite connectors.
- Preserved 100% backward compatibility for `CANONICAL_CATALOG_REGISTRY`, `UnifiedCatalogService.getCatalog()`, `ensureCanonicalAddonsInDb()`, `getProductBySlug()`, and `findCanonicalProduct()`.
- Legacy entitlement parity: any active legacy add-on or module in a suite's `consolidatedSlugs` automatically marks the parent Unified Suite active without forcing existing tenants to re-purchase, while respecting disabled flags and expired trials.

### 2. `/api/addons/suites` & Connector Persistence in `addons.routes.ts`
- File: `server/src/routes/addons.routes.ts`
- Added `GET /api/addons/suites` returning all 18 tenant-scoped Unified Enterprise Suites, KPI summary, domain catalog, readiness badges (`live` | `planned`), and resolved connector states (with optional `domain` and `readiness` filters).
- Added `PATCH /api/addons/suites/:suiteSlug/connectors` gated by `requireTenantAdmin`, validating suite existence and live entitlement via `UnifiedCatalogService`, validating connector keys against the suite schema, persisting tenant toggles under `group: "suite_connectors"` (`key: "suite_connectors_<slug>"`) with `SettingsService.invalidateCache()`, logging immutable `AuditService.logMutation()` trails, and broadcasting `addon:suite_connectors_updated`.
- Added backward-compatible `GET /api/addons/catalog` wrapper and expanded `getRelatedSlugs()` so every unified suite slug (plus `ai-studio` and `strategy-studio`) resolves its consolidated legacy aliases while preserving all existing legacy alias groups.
- Hardened `POST /:addonSlug/install`, `/enable`, and `/disable` to support unified suite slugs (blocking disable of `platform-foundation-hub` and preserving 402 server-authoritative payment enforcement).

### 3. Grouped Suite Navigation in `CMS/src/lib/addon-navigation.ts`
- File: `CMS/src/lib/addon-navigation.ts`
- Consolidated `ai-business-advisor`, `ai-assistant`, `ai-document`, `ai-ocr`, and `ai-configuration` under a single `AI Studio` (`module-ai-studio`, `standalone_with_submenu`) node and removed the scattered flat AI entries (`module-ai-business-advisor`, `ext-ai-ocr`, `ext-ai-document`, `ext-ai-assistant`).
- Consolidated `planning` and all 9 strategy/planning frameworks (`planning`, `business-plan`, `marketing-plan`, `business-model`, `swot`, `mckinsey-7s`, `pestel`, `pest`, `porters-five-forces`) under a single `Strategy Studio` (`module-strategy-studio`, `standalone_with_submenu`) node rooted at `/strategy-studio`.
- Added `UNIFIED_SUITE_SLUG_MAP`, `resolveUnifiedSuiteSlug()`, re-exported `ADDON_ALIASES`, added prefix-aware active route matching (`matchPrefixes`) so all legacy deep links (`/ai-*`, `/addons/ai-assistant/*`, `/addons/ai-document/*`, `/strategy-studio`, `/addons/planning/*`, `/projects`) match active state cleanly, and added circular parent-chain validation to `validateNavigationRegistry()`.

### 4. Unified Enterprise Suites Marketplace UI (`/tenant/addon`)
- File: `CMS/src/app/(workspace)/tenant/addon/page.tsx`
- Upgraded `/tenant/addon` (and `/tenant/addons`, which re-exports it) to consume `GET /api/addons/suites` with safe unwrap (`res?.data || res || {}`) and strict `AGENTS.md` Root UI compliance (`max-w-7xl mx-auto`, `<PageHeader>`, `<StatCard>`, `<Card>`, `<Badge>`, `<Button>`, `<Input>`, `<Alert>`, `<Switch>`, `<Label>`, Radix `<Dialog>`, Phosphor vector icons only, **0 raw emojis**).
- Implemented the 6 domain filter pills (`All Suites`, `Platform & AI`, `People & HR`, `Finance & Payments`, `Operations & Projects`, `Comms & Security`, `Industry Verticals`), live KPI cards, Suite Cards with connector pills and status badges, and an accessible Radix `<Dialog>` ("Configure Connectors") calling `PATCH /api/addons/suites/:suiteSlug/connectors` with toast feedback.
- Preserved existing install/enable/disable and Razorpay billing checkout flows via direct `/addons/:slug/{install,enable,disable}` actions and a toggleable `Individual SKUs & Billing` view mounting `<TenantAddonStorefront />`.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Unified Suites Unit Tests | `npm --prefix server run test -- src/services/__tests__/unified-suites.test.ts` | PASS (7/7 tests) |
| Core Modules Regression | `npm --prefix server run test -- src/tests/core-modules-architecture.test.ts src/services/__tests__/unified-suites.test.ts` | PASS (12/12 tests) |
| Server Typecheck | `npm run typecheck:server` | PASS (exit 0) |
| CMS Typecheck | `npm run cms:typecheck` | PASS (exit 0) |
| Route Integrity (`addon-navigation.ts`) | `npm run validate:routes` | `CMS/src/lib/addon-navigation.ts`: PASS (80 routes verified); note pre-existing dead route `/me/vernacular` in untouched `CMS/src/components/addons/tenant-addon-storefront.tsx` (outside Plan 1.4 `files_modified` scope) |
| Zero Raw Emojis Check | Regex scan across all 4 modified files | PASS (0 raw emojis) |

## Files Modified / Created
- `server/src/services/unified-catalog.service.ts` (modified)
- `server/src/routes/addons.routes.ts` (modified)
- `server/src/services/__tests__/unified-suites.test.ts` (created)
- `CMS/src/lib/addon-navigation.ts` (modified)
- `CMS/src/app/(workspace)/tenant/addon/page.tsx` (modified)
- `.gsd/phases/1/04-SUMMARY.md` (created)
