# MASTERHRMS — Batch S-0 Production Safety Checklist

**Date:** 2026-12-29

| # | Safety Control | Status | Verification Basis |
|---|---|---|---|
| 1 | Production Supabase project (`ofzbhbcnizyegroggkxl`) identified centrally across pooler, direct, and DB host URLs | `VERIFIED` | Unit tested in `db-safety-guard.test.ts` (Section 1) & CLI checks. |
| 2 | Ordinary localhost development (`normal_app_connection`) remains operational against configured Supabase DB | `VERIFIED` | Verified in `db-safety-guard.test.ts` (Section 2) & live `NODE_ENV=development` `tsx` check. |
| 3 | Automated tests (`NODE_ENV=test` / Vitest) cannot auto-load `.env` / `server/.env` or inherit prod DB credentials via `@prisma/client` | `VERIFIED` | Verified via `db-url.ts`, `index.ts` cleanup, `server/vitest.config.ts`, `vitest-safety.setup.ts`, and empirical block of unmocked `reportDefinition.findMany` / `bannedIp.findMany`. |
| 4 | `prisma db push`, `prisma migrate dev`, and `prisma migrate reset` unconditionally fail closed against production via npm scripts | `VERIFIED` | Verified via `scripts/guard-db-command.cjs` & `db-safety-guard.test.ts` (Section 4). |
| 5 | `prisma migrate deploy` against production requires explicit approved maintenance variables (`MASTERHRMS_PROD_MAINTENANCE_APPROVED`, `MASTERHRMS_PROD_CONFIRM_REF`, `MASTERHRMS_PROD_MIGRATION_TICKET`) | `VERIFIED` | Verified via `scripts/guard-db-command.cjs` & `db-safety-guard.test.ts` (Section 5). |
| 6 | `prisma studio` against production requires explicit opt-in (`MASTERHRMS_ALLOW_PROD_STUDIO=true` + project ref confirmation) | `VERIFIED` | Verified via CLI smoke test & `db-safety-guard.test.ts` (Section 5). |
| 7 | `prisma:generate`, `postinstall`, and TypeScript builds remain fast and unaffected | `VERIFIED` | `npm run typecheck:server` exit `0`, offline `prisma validate` exit `0`, `server/package.json` `postinstall`/`prisma:generate` untouched. |
| 8 | Destructive rollback scripts (`wave2_1_rollback.js`, `wave2_2_rollback.js`, `revert_a3_6_governance_migration.cjs`) default to dry-run and list exact affected tables/columns | `VERIFIED` | Verified via CLI execution & unit tests (Section 6); zero destructive SQL executed. |
| 9 | Custom raw DDL scripts (`apply_a3_6`, `apply_commerce_order`, `wave2_1_migration`, `wave2_2_migration`) default to dry-run and block unapproved prod execution | `VERIFIED` | Verified via code edits & `node --check` syntax validation. |
| 10 | `server/scripts/seed.js` cannot overwrite existing administrator/user password hashes and blocks unapproved prod execution | `VERIFIED` | Verified via mocked Prisma unit tests (`passwordPreserved: true`, zero `update`/`upsert` calls) & CLI check. |
| 11 | Demo/tutorial and reference seed scripts block unapproved production execution (`seed-tutorial-tenant.mjs` also requires `--confirm-demo-delete` for `--recreate`) | `VERIFIED` | Verified via CLI checks & unit tests (Section 7). |
| 12 | Background workers & 22 scheduled crons pause by default in local dev (`ENABLE_BACKGROUND_WORKERS`), preserve production defaults, and protect against accidental customer emails/webhooks | `VERIFIED` | Verified via `db-safety-guard.test.ts` (Section 8) & `NODE_ENV=development` `tsx` check. |
| 13 | `backup.service.ts` rejects `public`, `auth`, `storage`, `extensions`, `pg_catalog`, `information_schema`, and any non-`disposable_audit_*` name BEFORE executing SQL | `VERIFIED` | Verified via 14 test cases in `db-safety-guard.test.ts` (Section 9) confirming 0 `$executeRawUnsafe` calls. |
| 14 | Safety logs and errors redact all credentials, passwords, JWTs, Bearer tokens, and GitHub tokens | `VERIFIED` | Verified via `db-safety-guard.test.ts` (Section 10) & CLI audit log inspection. |
| 15 | Zero production SQL executed, zero `.env` modified, zero schema/migrations applied, zero Vercel deploys triggered during S-0 | `VERIFIED` | Code-only execution; zero DB commands or deploys invoked. |
| 16 | Independent database-side verification of live Supabase row counts & accounts | `NOT VERIFIED` | Deliberately skipped during S-0 to strictly uphold zero-touch code-only execution; verify read-only in Supabase Dashboard if desired. |
| 17 | Direct invocation of raw `npx prisma db push` bypassing npm scripts | `REQUIRES APPROVAL` | Code guard protects all npm/repo wrappers; bypassing via direct `npx prisma` can only be eliminated by environment separation (future S-1/S-2) or DB-role privilege splitting. |
