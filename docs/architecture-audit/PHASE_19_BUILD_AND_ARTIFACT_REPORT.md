# Phase 19 — Build, Dependency & Deployment Artifact Report (`PHASE_19_BUILD_AND_ARTIFACT_REPORT.md`)

**Date:** 2026-12-14  
**Deployment Spec:** [vercel.json](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/vercel.json) (Vercel Multi-Service Architecture, region `bom1`, Node `24.x`)

---

## 1. Monorepo Architecture & Build Configuration Audit

| Component | Package / Entrypoint | Build Configuration & Runtime Notes |
|---|---|---|
| **Root Workspace** | [package.json](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/package.json) (`workspaces: ["server", "CMS"]`) | Root `package.json` contains legacy Vite scripts (`vite.config.ts`) plus `CMS`/`server` orchestration (`build:cms`, `build:server`, `validate:routes`, `typecheck:*`). Prisma pinned at `^5.19.1` (`5.22.0` resolved in `node_modules`). |
| **CMS (Frontend)** | [CMS/package.json](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/package.json) (`next: 16.1.6`, React `19.2.0`) | [CMS/next.config.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/next.config.ts) compiles with Turbopack; `rewrites()` forwards `/api/:path*`, `/uploads/:path*`, `/iclock/:path*` to `SERVER_URL \|\| INTERNAL_API_URL \|\| NEXT_PUBLIC_API_URL` in production, or expects Vercel Service routing (`/api/(.*)` -> `server`) via `vercel.json`. |
| **Server (Backend API)** | [server/index.js](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/index.js) -> `./dist/index.js` | Vercel Service (`server`) invokes `npm run build` (`prisma generate` + `tsc` + copy `src/lib/password-worker.cjs` -> `dist/lib/password-worker.cjs`) with `maxDuration: 60`. `server/index.js` preloads `dist/lib/pqc-crypto.js` (`ensurePqcReady`) for Vercel Node 24 CJS/ESM compatibility and exports callable Express handler. |
| **Mobile App (Expo)** | [mobile-app/services/env.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/mobile-app/services/env.ts) | Resolves `EXPO_PUBLIC_APP_ENV` (`development \| staging \| production`) + `EXPO_PUBLIC_API_BASE_URL` (normalizes trailing `/api` or `/api/v1`, defaults to `https://www.masterhrms.com` in native production builds). No APK/IPA builds published in Phase 19 per governance. |

---

## 2. Artifact Verification Status

- **CMS Production Build (`CMS/.next/`):** Built and verified (`npm --prefix CMS run build` exit `0`, `721/721` static pages + dynamic routes compiled cleanly; verified serving HTTP `200` on `/login`, `/super-login`, `/403`, `/tenant/roles` under `next start`).
- **Server Compiled Artifacts (`server/dist/`):** Emitted and verified (`server/dist/index.js`, `server/dist/lib/password-worker.cjs` present and runtime-booted under `NODE_ENV=production`). Note clean CI builds do not suffer from Windows `EPERM` lock on `query_engine-windows.dll.node` that occurs locally when `server:dev` runs concurrently.
- **Remote Push / Deployment:** **Not executed** — halted by missing isolated staging project/DB blockers ([PHASE_19_STAGING_DEPLOYMENT_REPORT.md](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/docs/architecture-audit/PHASE_19_STAGING_DEPLOYMENT_REPORT.md)).
