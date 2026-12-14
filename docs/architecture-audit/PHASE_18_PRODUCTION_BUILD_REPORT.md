# Phase 18.4 — Production Build & Static Check Report

**Date:** 2026-12-14  
**Scope:** Monorepo TypeScript compilation, Navigation/Route integrity, Next.js `CMS` production build, and `server` production TypeScript + asset emission.

---

## 1. Command Execution Matrix

| Check / Build Step | Command | Exit Code | Verified Output Summary |
|---|---|---|---|
| **Prisma Schema Validation** | `cd server && npx prisma validate` | `0` | `The schema at prisma\schema.prisma is valid` (note: running from repo root fails `P1012` because root `.env` lacks `DIRECT_URL`). |
| **Server TypeScript** | `npm run typecheck:server` | `0` | Zero TypeScript diagnostics across `server/src/**`. |
| **CMS Frontend TypeScript** | `npm run cms:typecheck` | `0` | Zero TypeScript diagnostics across `CMS/`. |
| **Mobile TypeScript** | `npm --prefix mobile-app exec -- tsc --noEmit` | `0` | Zero TypeScript diagnostics across `mobile-app/`. |
| **Route & Navigation Integrity** | `npm run validate:routes` | `0` | `741` Next.js App Router pages indexed; `759` navigation targets verified; **`0` dead routes**. |
| **CMS Next.js Production Build** | `npm --prefix CMS run build` | `0` | `next build` (Turbopack): Compiled cleanly in `19.9s`; TypeScript check passed; `721/721` static pages generated in `4.3s` + dynamic SSR routes built into `CMS/.next/`. |
| **Server Production Script (`npm --prefix server run build`)** | `npm --prefix server run build` | `1` | Failed in pre-step `prisma generate` on Windows due to `EPERM: operation not permitted, rename ... query_engine-windows.dll.node` because an external running `npm run dev` process tree held the DLL file handle open. |
| **Server Compiled `dist/` Emit (`tsc` + worker copy)** | `cd server && node ..\node_modules\typescript\bin\tsc && copyFileSync('src/lib/password-worker.cjs','dist/lib/password-worker.cjs')` | `0` | Emitted `server/dist/index.js` and `server/dist/lib/password-worker.cjs` cleanly; verified runtime boot in `NODE_ENV=production`. |

---

## 2. Production Build & Environment Findings Caught

1. **Windows Prisma Engine DLL Lock During Concurrent Dev Server:** In CI or clean build environments where no dev Node process holds `node_modules/.prisma/client/query_engine-windows.dll.node`, `npm --prefix server run build` executes `prisma generate` cleanly. On Windows developer hosts with `npm run dev` running concurrently, stop `server:dev` before running `prisma generate`.
2. **Mandatory Cryptographic Secrets Under `NODE_ENV=production`:** Booting `node server/dist/index.js` under `NODE_ENV=production` enforced fail-closed checks:
   - Immediate startup crash (`CryptoConfigurationError` / `Error`) if `JWT_SECRET` or `FILE_SIGNING_SECRET` (>= 32 chars) is missing.
   - Explicit production security notices when `SETTINGS_ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEY`, `CONNECTOR_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, or `AI_ENCRYPTION_KEY` are absent.
   - Currently `server/.env` (local dev file) omits those 6 dedicated encryption secrets — **staging/production deployment environments must populate all 6 explicitly**.
3. **Production Rewrite Origin in `CMS/next.config.ts`:** Under `NODE_ENV=production`, `CMS/next.config.ts` omits `/api/*` rewrites unless `SERVER_URL`, `INTERNAL_API_URL`, or `NEXT_PUBLIC_API_URL` is configured at build/start time (`next.config.ts` lines 31–40). Staging/Vercel deployments must set one of these environment variables.
4. **Workspace Lockfile Notice:** `next start` / `next build` logs a warning about multiple lockfiles (`C:\Users\TSV Global Solutions\package-lock.json` vs workspace `package-lock.json`); already mitigated via `outputFileTracingRoot` and `turbopack.root` in `CMS/next.config.ts`.
