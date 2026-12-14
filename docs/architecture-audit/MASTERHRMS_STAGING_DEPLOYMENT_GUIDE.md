# MasterHRMS — Staging Provisioning & Deployment Guide (`MASTERHRMS_STAGING_DEPLOYMENT_GUIDE.md`)

**Status:** Prerequisites Checklist to Unblock Phase 19/20 Remote Staging  
**Base Code Revision:** `main` (`b71ed7ca` + local Phase 0–18 verified workspace changes)

---

## 1. Provision Isolated Infrastructure (Pre-Deployment)

1. **Isolated Staging Database (Supabase):**
   - Create a dedicated Supabase project (e.g., `masterhrms-staging`) or enable Supabase Branching to create an isolated `staging` database branch (never reuse production `ofzbhbcnizyegroggkxl` directly).
   - If seeded from a snapshot, apply `server/prisma/migrations/20261214000000_addon_master_control_and_rbac_overrides/migration.sql` (non-destructive additive DDL) and run `node scripts/cleanup_qa_fixtures.cjs --confirm` if clean tenant state without dev `qa-*` accounts is needed.
2. **Isolated Staging Hosting Target (Vercel):**
   - Option A (Recommended on Hobby plan): Create a dedicated Vercel project `masterhrms-staging` (root `.` matching [vercel.json](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/vercel.json)) connected to a dedicated Git branch (e.g., `staging`).
   - Option B (Pro/Team plan): Configure a `staging` Custom Environment in Vercel.
   - Attach staging DNS domains (`staging.masterhrms.com`, `*.staging.masterhrms.com`, `super.staging.masterhrms.com`) so wildcard tenant subdomains and `ssoProtection` work over HTTPS without Vercel SSO blocking browser/API traffic.

---

## 2. Required Staging Secrets & Environment Variables

Provision **independent staging values** (never reuse production secrets):

- **Database:** `DATABASE_URL`, `DIRECT_URL`
- **Mandatory Cryptographic Secrets (each `>= 32 chars` / `64-char hex`):**
  - `JWT_SECRET`
  - `SETTINGS_ENCRYPTION_KEY`
  - `STORAGE_ENCRYPTION_KEY`
  - `FILE_SIGNING_SECRET`
  - `CONNECTOR_ENCRYPTION_KEY`
  - `EMAIL_CRYPTO_SECRET`
  - `AI_ENCRYPTION_KEY`
- **Routing, Domains & Proxy:**
  - `BASE_DOMAIN=staging.masterhrms.com`
  - `SUPER_ADMIN_HOST=super.staging.masterhrms.com`
  - `CORS_ORIGIN=https://staging.masterhrms.com,https://super.staging.masterhrms.com`
  - `ALLOWED_PREVIEW_ORIGINS=` (explicit staging preview URLs if applicable)
  - `APP_URL=https://staging.masterhrms.com`
  - `PUBLIC_APP_URL=https://staging.masterhrms.com`
  - `NEXT_PUBLIC_APP_URL=https://staging.masterhrms.com`
  - `NEXT_PUBLIC_API_URL=https://staging.masterhrms.com`
  - `SERVER_URL` / `INTERNAL_API_URL` (auto-bound by `vercel.json` `services.cms.bindings` when deploying via Vercel Services)
- **Cloudflare Turnstile (Staging Widget):**
  - `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<staging-site-key>`
  - `TURNSTILE_SECRET_KEY=<staging-secret-key>`
  - `TURNSTILE_HOSTNAMES=staging.masterhrms.com,super.staging.masterhrms.com`

---

## 3. Controlled Staging Build & Deploy Sequence (Once Authorized)

1. Push verified changes to the authorized `staging` branch (`git push` only after user approval).
2. Confirm clean builds (`prisma validate`, `npm --prefix server run build`, `npm --prefix CMS run build`).
3. Verify Staging startup logs show `[CONFIG AUDIT] ... Fail: 0` and zero `CryptoConfigurationError` events.
4. Probe staging health endpoints:
   - `GET https://staging.masterhrms.com/api/health` -> `200`
   - `GET https://staging.masterhrms.com/api/health/db` -> `200 {"ok":true}`
   - `GET https://staging.masterhrms.com/login` & `/super-login` -> `200`

---

## 4. Rollback Procedure
- **Vercel Deployment Rollback:** Instant alias promote of prior ready deployment in `masterhrms-staging`.
- **Database Rollback Safety:** All schema additions in `20261214000000_addon_master_control_and_rbac_overrides` are strictly additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS user_permission_overrides`); rolling back application code requires zero destructive schema drops.

---

## 5. Next Steps for Phase 20 (Post-Deploy Staging Certification)
1. Seed isolated staging QA fixtures (`qa-org-a`, `qa-org-b`) or staging verification identities on the staging DB.
2. Execute authenticated E2E Scenarios 1–11 live in Chromium through real Cloudflare Turnstile verification on `https://staging.masterhrms.com`.
3. Capture Playwright HTML report + API audit logs and update final certification status to `STAGING VERIFIED`.
