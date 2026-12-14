# MASTERHRMS Phase 25 — Production Environment Variable Audit

**Date:** 2026-12-14  
**Security Rule:** Zero secret values printed or committed; audit covers key inventory, required scope, local vs production gaps, and validation rules.

---

## 1. Environment Variable Matrix (`server/`, `CMS/`, `mobile-app/`)

| Variable Name | Req / Opt | Used By | Target Env | Validation / Audit Status | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Required | `server`, `CMS` | Production | Must be `production` on live deploy | Non-secret |
| `DATABASE_URL` | Required | `server`, `Prisma` | Production | Checked at server startup & `ConfigAuditService` (pooled + `?sslmode=require`) | **Secret** |
| `DIRECT_URL` | Required | `Prisma CLI` (`schema.prisma:9`) | Production | Missing in root `.env`; must target direct non-pgbouncer PostgreSQL URL (port `5432`) for schema ops | **Secret** |
| `JWT_SECRET` | Required | `server` (`auth`) | Production | Fail-closed (`>= 32` chars); startup aborts if unset/weak in `NODE_ENV=production` | **Secret** |
| `AI_ENCRYPTION_KEY`, `SETTINGS_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET` | Req (when services active) | `server` | Production | Present in `server/.env.example`, absent in local dev `server/.env`; fail closed inside service getters (`>= 32` chars / 64-hex) | **Secret** |
| `STORAGE_ENCRYPTION_KEY_RING` | Optional | `server` | Production | Comma-separated key rotation ring | **Secret** |
| `BASE_DOMAIN`, `APP_URL`, `SERVER_URL`, `PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_URL`, `CORS_ORIGIN` | Required | `server`, `CMS` | Production | Must use HTTPS `masterhrms.com` origins; CMS `next.config.ts` rewrites require `SERVER_URL` | Non-secret |
| `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_PUBLIC_URL` | Req for R2/Vercel | `server` | Production | Use `r2` in serverless production (`local` disk is ephemeral on Vercel) | Mixed (`R2_*KEY*` **Secret**) |
| `PUSHER_ENABLED`, `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`, `NEXT_PUBLIC_PUSHER_*` | Req on Vercel | `server`, `CMS`, `mobile-app` | Production | Required for realtime WebSocket fallback on Vercel serverless (`vercel.json`) | Mixed (`PUSHER_SECRET` **Secret**) |
| `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES`, `TURNSTILE_ENFORCEMENT_MODE` | Required | `server`, `CMS` | Production | Set `enforce` + real Cloudflare production widget keys (`masterhrms.com`) | Mixed (`TURNSTILE_SECRET_KEY` **Secret**) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ENCRYPTION`, `SMTP_FROM_*` | Required | `server` | Production | Server-only mail credentials (`Never` expose as `VITE_` / `NEXT_PUBLIC_`) | Mixed (`SMTP_PASS` **Secret**) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `VAPID_*` | Required for Push | `server`, `CMS` | Production | Matches mobile Firebase project `masterhrms-ab50b` | **Secret** (keys/SA JSON) |
| `WHATSAPP_VERIFY_TOKEN`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Opt / Feature | `server` | Production | Required if WhatsApp Embedded Signup & LiveKit SFU video active | **Secret** |
| `REDIS_URL` | Optional | `server` | Production | Enables multi-instance distributed rate limiting (`security-hardening.middleware.ts`) | **Secret** |
| `CLOUDFLARE_ACCESS_TEAM_NAME`, `CLOUDFLARE_ACCESS_AUD`, `CLOUDFLARE_ACCESS_ENFORCE` | Optional | `server` | Production | Super Admin Zero Trust verification | Non-secret / config |
| `DIAG_TOKEN` | Optional | `server` | Production | Guards `/api/health/diag` (`403` when unset or mismatched) | **Secret** |
| `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_WEB_BASE_URL` | Required (Mobile) | `mobile-app` | Production | `eas.json` sets `production` + `https://www.masterhrms.com`; cleartext `http://` overrides blocked in Phase 25 | Non-secret |

---

## 2. Production Configuration Warnings
- **Server `.env` vs `.env.example`:** Ensure all 6 dedicated service encryption keys (`*_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `FILE_SIGNING_SECRET`) are generated independently (`>= 32` chars / 64-char hex) in Vercel/production hosting rather than relying on local defaults.
- **CMS API Rewrite:** `CMS/next.config.ts` checks `SERVER_URL || INTERNAL_API_URL || NEXT_PUBLIC_API_URL` in production; verify `SERVER_URL` resolves cleanly via Vercel Service Bindings (`vercel.json`) or set `SERVER_URL` explicitly.
