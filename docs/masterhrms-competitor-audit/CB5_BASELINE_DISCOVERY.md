# CB-5 Baseline Discovery Report

**Date:** 2026-12-29
**Branch:** `main`
**Scope:** Phase 0 repository discovery for Batch CB-5 (`FIX-073`, `FIX-069`, `FIX-046`).

## 1. Baseline Static & Validation Health (Pre-CB-5)
| Check | Command | Baseline Result |
|---|---|---|
| Server Typecheck | `npm run typecheck:server` | **0 errors** |
| CMS Typecheck | `Push-Location CMS ; npm run typecheck` | **0 errors** |
| Mobile Typecheck | `Push-Location mobile-app ; npx tsc --noEmit` | **0 errors** |
| Prisma Schema Validation | `Push-Location server ; npx prisma validate --schema=prisma/schema.prisma` | **Valid** (0 edits permitted in CB-5) |
| Raw Prisma Tenant Bypass Scanner | `scanUnallowlistedRawPrismaFallback()` | **0 violations** |

## 2. Workstream Baseline Inventories
### FIX-073 (GAP-066) — QA & Test Automation Baseline
- **Playwright E2E:** 1 spec (`tests/e2e/production-smoke.spec.ts`), broken default import `@playwright/test` (installed package is `playwright@1.64.1` exporting `playwright/test`), default `baseURL` `http://127.0.0.1:3000`.
- **CMS Tests:** 10 legacy `node:test` files + 3 Vitest CB-1..4 contract files; **no** `CMS/vitest.config.ts` and **no** `test` script in `CMS/package.json`.
- **Expo Mobile Tests:** 15 pre-existing `.test.mjs` files (`82` tests: `80` pass, `2` failures — 1 formatting break in `app/(tabs)/_layout.tsx` from CB-3 and 1 pre-existing WCAG contrast conflict on `BrandColors.indigo: #059669`), **no** `test` script in `mobile-app/package.json`, and **0** tests covering 6-language localization, FIX-084 ISO-8601 regularization offsets, or auth/navigation contracts.

### FIX-069 (GAP-061) — Database `.findMany()` Baseline
- **Legacy Route Scanner (`scanBoundedFindManyCoverage()`):** `1,171` route calls (`512` bounded, `659` unbounded across `121` route files).
- **Fresh Full-Repository Scan (`server/src/`):** `2006` total `.findMany()` calls across all buckets (`routes`: `1,105`, `services`: `805`, `cron`: `29`, `modules`: `29`, `lib`: `15`, `scripts`: `10`, `middleware`: `6`, `seeds`: `4`, `socket.ts`: `3`).
- **Top 8 Route Offenders (AST Baseline):** `hr-payroll.routes.ts` (45), `chat.routes.ts` (29), `workspace.routes.ts` (27), `super.routes.ts` (25), `dashboard.routes.ts` (20), `projects-expansion.routes.ts` (18), `products.routes.ts` (17), `payroll.routes.ts` (17).

### FIX-046 (GAP-041) — Workspace Zod Dependency Baseline
- Root `package.json`: `zod: ^3.24.2` (resolved `3.25.76`)
- `server/package.json`: `zod: ^3.23.8` (resolved `3.25.76`)
- `CMS/package.json`: `zod: ^4.6.7` (installed nested `CMS/node_modules/zod@4.6.7`)
- `server/src`: `22` files using Zod v3 idioms (`.error.errors`, `ZodSchema`, `.passthrough()`, `errorMap`).
- `CMS/src`: only `4` files using basic Zod schemas (`z.object`, `z.enum().catch()`), **0** Zod v4-only APIs.
- `@hookform/resolvers` (`5.9.2` root / `6.0.2` CMS) and `eslint-plugin-react-hooks@7.1.1` both declare compatibility with `^3.25.0 || ^4.0.0`.
