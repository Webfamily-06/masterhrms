# FIX-022 — Staged `rawPrisma` Tenant-Isolation Refactor Plan

> **Rule:** Never blindly mass-replace `rawPrisma` inside auth bootstrap, cron workers, or Super Admin cross-tenant endpoints. Migrate tenant-scoped routes incrementally behind passing tests.

## Completed in Wave 2 (Batch H — 2026-12-29)
Switched from `const db = rawPrisma || prisma` to tenant-scoped `prisma` proxy (all 4 already enforce `requireAuth, resolveTenantContext`):
- `server/src/routes/compliance.routes.ts` (4 occurrences)
- `server/src/routes/statutory-registers.routes.ts` (1 occurrence)
- `server/src/routes/attendance-verification.routes.ts` (1 occurrence)
- `server/src/routes/contract-billing.routes.ts` (1 occurrence)

## Audit Scanner
Run anytime to measure remaining route-level bypasses:
```powershell
node node_modules/tsx/dist/cli.mjs server/scripts/audit-raw-prisma-bypasses.ts
```

## Remaining Phased Route Refactor Order
1. **Batch 1 (High-Sensitivity HR/Payroll):** `company-profile.routes.ts`, `preboarding-bgv.routes.ts`, `field-operations.routes.ts`, `employee-self-service.routes.ts`
2. **Batch 2 (Billing & Commerce):** `addons.routes.ts`, `billing.routes.ts`, `invoices.routes.ts`, `payments.routes.ts`, `commerce.routes.ts`
3. **Batch 3 (Comms & Misc):** `call.routes.ts`, `chat.routes.ts`, `knowledge-base.routes.ts`, `cms.routes.ts`, `whatsapp-ess.routes.ts`
4. **Keep Explicitly Allowed (`eslint-disable` / allowlist):** `auth.routes.ts` (login bootstrap), `cron/*` (cross-tenant schedulers), `super.routes.ts` (platform admin), `middleware/auth.ts`.

## Verification Required Per Batch
- `npm run typecheck:server` = 0 errors
- Full Vitest security/tenant isolation suites pass
- Cross-tenant negative test (`Tenant A` token requesting `Tenant B` record ID → `404`/`403`)
