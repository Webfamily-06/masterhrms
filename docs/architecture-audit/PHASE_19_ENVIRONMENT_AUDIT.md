# Phase 19 — Staging Environment & Configuration Audit (`PHASE_19_ENVIRONMENT_AUDIT.md`)

**Date:** 2026-12-14  
**Inspected Sources:** `server/.env` (key presence only), `CMS/.env.local` (key presence only), `.env` (key presence only), `server/src/lib/crypto-config.ts`, `server/src/lib/workspace-host.ts`, `server/src/index.ts`, `CMS/next.config.ts`, `mobile-app/services/env.ts`

*Governance Note: Zero secret values are printed, logged, or stored in this document.*

---

## 1. Required Server Cryptographic Secrets Audit

| Variable | Local `server/.env` Presence | Production Requirement (`server/src/lib/crypto-config.ts` & boot check) | Staging Action Required |
|---|---|---|---|
| `JWT_SECRET` | Present | Mandatory in `NODE_ENV=production` (`>= 32 chars`, fails closed on boot if missing/short) | Set fresh **staging-only** >= 32-char secret (independent from production). |
| `SETTINGS_ENCRYPTION_KEY` | **Absent** | Required by `CredentialVaultService` (64-char hex or `>= 32 chars`; notice logged if absent) | Generate dedicated 64-char hex staging key. |
| `STORAGE_ENCRYPTION_KEY` | **Absent** | Required for local encrypted storage mode (`>= 32 chars`) | Generate dedicated 64-char hex staging key. |
| `FILE_SIGNING_SECRET` | **Absent** | **Fail-closed startup error** in `NODE_ENV=production` (`files.service.ts` -> `getFileSigningSecret()`, `>= 32 chars`) | Generate dedicated 64-char hex staging secret. |
| `CONNECTOR_ENCRYPTION_KEY` | **Absent** | Required for OAuth connector credentials (`>= 32 chars`) | Generate dedicated 64-char hex staging key. |
| `EMAIL_CRYPTO_SECRET` | **Absent** | Required for personal mailbox credentials (`>= 32 chars`) | Generate dedicated >= 32-char staging secret. |
| `AI_ENCRYPTION_KEY` | **Absent** | Required for tenant AI provider keys (`>= 32 chars`) | Generate dedicated >= 32-char staging key. |

---

## 2. Domain, Proxy, Cookie & Routing Variables Audit

| Variable | Inspected State / Code Behavior | Staging Prerequisite Requirement |
|---|---|---|
| `BASE_DOMAIN` | `server/.env` currently sets `"localhost"`. In `workspace-host.ts:28`, `NODE_ENV=production` overrides `"localhost"` with `"masterhrms.com"`. | Set dedicated staging root domain (e.g., `staging.masterhrms.com`) so tenant subdomains resolve as `{slug}.staging.masterhrms.com`. |
| `SUPER_ADMIN_HOST` | Defaults to `super.${BASE_DOMAIN}` (`workspace-host.ts:46-52`). | Set explicitly (e.g., `super.staging.masterhrms.com`) with wildcard/host DNS pointing to Staging Vercel target. |
| `CORS_ORIGIN` | `server/.env` sets localhost URLs; `server/src/index.ts:335-384` uses strict allowlist (`https:` required in production) + `ALLOWED_PREVIEW_ORIGINS`. | Populate staging frontend HTTPS origin(s), e.g. `https://staging.masterhrms.com,https://super.staging.masterhrms.com`. |
| `SERVER_URL` / `INTERNAL_API_URL` | Used by `CMS/next.config.ts:31-40` for `/api/*`, `/uploads/*`, `/iclock/*` rewrites (otherwise `vercel.json` binds `server` service URL into `SERVER_URL`). | Configure in Staging Vercel `cms` service or retain `vercel.json` service binding. |
| `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_APP_URL` | Present in `CMS/.env.local` (`NEXT_PUBLIC_APP_URL` only). | Point `NEXT_PUBLIC_APP_URL` (and `NEXT_PUBLIC_API_URL` if direct) to `https://staging.masterhrms.com`. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` / `TURNSTILE_HOSTNAMES` | `server/.env` sets `TURNSTILE_ENFORCEMENT_MODE="off"`, which is bypassed by `NODE_ENV=production` fail-closed enforcement (`403 TURNSTILE_TOKEN_MISSING`). | Provision real Cloudflare Turnstile widget keys allowlisting `staging.masterhrms.com` + `*.staging.masterhrms.com` + `super.staging.masterhrms.com`. |
| Cookie & Proxy Security | `server/src/index.ts:317` sets `app.set("trust proxy", 1)`. `auth.routes.ts` sets `httpOnly: true`, `secure: NODE_ENV === "production"`, `sameSite: "lax"`. | Requires valid HTTPS custom staging domain (Vercel SSO protection is active on non-custom `*.vercel.app` domains). |
| Mobile API Env (`mobile-app/services/env.ts`) | Supports `EXPO_PUBLIC_APP_ENV=staging` + `EXPO_PUBLIC_API_BASE_URL`; falls back to `https://www.masterhrms.com` if unset. | Point mobile QA builds to Staging API URL via `EXPO_PUBLIC_APP_ENV=staging` + `EXPO_PUBLIC_API_BASE_URL` when testing mobile against staging. |

---

## 3. Startup Configuration Audit Result
- On compiled boot (`node server/dist/index.js` with `NODE_ENV=production` and injected ephemeral test keys), `[CONFIG AUDIT]` reported `Score: 86/100 | Pass: 6 | Warn: 0 | Fail: 1` due to localhost domain/CORS entries in local env files. Replacing `BASE_DOMAIN`, `CORS_ORIGIN`, and populating the 6 dedicated encryption keys resolves the configuration audit cleanly (`Fail: 0`).
