# Phase 19A — Staging Infrastructure Readiness & Provisioning Checklist

**Date:** 2026-12-14  
**Status:** **`STAGING FLOW SKIPPED BY USER (DELETION LINK GENERATED FOR UNUSED VERCEL STAGING PROJECT)`**  
**Phase Scope:** Read-only cloud discovery (zero pushes, zero deployments, zero production changes).

---

## 1. Current Cloud Infrastructure Inventory (Directly Observed)

### 1.1 Vercel Account Audit (`vercel-plugin_vercel`)
- **Authenticated Account:** `gowthamtooquik-7315` (`team_O4KjJq77rVTyA1myyoveWW6w`)
- **Plan Tier:** `hobby` (`concurrentBuilds: 1`)
- **Connected GitHub Namespace:** `Webfamily-06` (`id: 149510065`, `isAccessRestricted: true`), repo `Webfamily-06/masterhrms.git`
- **Existing Projects (`1`):**
  - **`masterhrms`** (`id: prj_03qwbUkl5urfoTX8Dvut6ecCrxA2`, `framework: "services"`, `nodeVersion: 24.x`, `latestDeployment.target: "production"`)
  - **Attached Domains:** `www.masterhrms.com`, `masterhrms.com`, `masterhrms.vercel.app`
  - **SSO Protection:** Enabled on `all_except_custom_domains` (`deploymentType: "all_except_custom_domains"`)
- **Custom Environments (`list_project_custom_environments`):** `environments: []`, `accountLimit.total: 0` (Hobby plan does **not** include Custom Staging Environments).
- **Local `.vercel` Links:** None present in workspace root, `CMS/`, or `server/`.
- **Dedicated Staging Project (`masterhrms-staging`):** Created during Phase 19A (`id: prj_Ue9y5S4gGMTksI5U4253MomP2g2S`, `framework: "services"`, `nodeVersion: 24.x`, `serverlessFunctionRegion: "bom1"`, `0` deployments). When the user elected to skip the staging flow and clean up, `get_project_deletion_link` was generated (`https://vercel.com/d?to=%2Fmasterhrms%2Fmasterhrms-staging%2Fsettings%2Fgeneral%23delete-project&title=Review+in+Vercel`) because MCP requires user UI confirmation for project deletion (`DELETE /v9/projects/{idOrName}`).
- **Production Project Env Baseline (`masterhrms`):** `68` variable keys inventoried (names/metadata only, zero secret values decrypted): `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SETTINGS_ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `AI_ENCRYPTION_KEY`, `PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_SECRET`, `TURNSTILE_HOSTNAMES`, `TURNSTILE_ENABLED`, `TURNSTILE_ENFORCEMENT_MODE`, `PUSHER_*` / `NEXT_PUBLIC_PUSHER_*`, `SMTP_*`, `FIREBASE_*` / `VAPID_*`, `LIVEKIT_*`, `ENABLE_2FA`, `MANDATORY_2FA`, `WHATSAPP_VERIFY_TOKEN`.

### 1.2 Supabase Account Audit (`supabase`)
- **Organization:** `masterhrms` (`id: lihlcatliqewxkeqwgti`)
- **Plan Tier:** `free` (`tier_free`)
- **Existing Projects (`1`):**
  - **`masterhrms`** (`ref: ofzbhbcnizyegroggkxl`, host `db.ofzbhbcnizyegroggkxl.supabase.co`, region `ap-south-1`, PostgreSQL `17.11.0.002`, `status: ACTIVE_HEALTHY`)
- **Existing Branches (`list_branches`):** `main` (`is_default: true`) — single branch only; Supabase Free Tier does **not** support managed Database Branching.
- **Database Overlap Risk:** Local `server/.env` already connects directly to `ofzbhbcnizyegroggkxl` (`aws-0-ap-south-1.pooler.supabase.com:6543`).
- **Dedicated Staging Database (`masterhrms-staging`):** **MISSING**

### 1.3 DNS & Domain Audit (`list_domains`)
- **Domain Managed on Vercel DNS:** `masterhrms.com` (`id: QmaEcNr7opdPZTFmZZGVzyCipUzwXUjA83LT8J95M93mFF`, `serviceType: zeit.world`, `zone: true`, nameservers `ns1.vercel-dns.com`, `ns2.vercel-dns.com`, `cdnEnabled: true`, `verified: true`).
- **Staging Subdomains Attached to `masterhrms-staging` (`add_project_domain` + `get_domain_config`):**
  - `staging.masterhrms.com` (`verified: true`, `misconfigured: false`, `conflicts: []`)
  - `super.staging.masterhrms.com` (`verified: true`, `misconfigured: false`, `conflicts: []`)
  - `*.staging.masterhrms.com` (`verified: true`, wildcard ALIAS already routed via Vercel DNS `masterhrms.com`; existing 5 production DNS records untouched)
- **Cloudflare Turnstile:** Staging site/secret keys bound to `staging.masterhrms.com`, `super.staging.masterhrms.com`, and wildcard tenant subdomains are **MISSING** (`server/.env` has `TURNSTILE_ENFORCEMENT_MODE="off"` locally, which fails closed under `NODE_ENV=production`).

---

## 2. Deployment Topology & Realtime Architecture Audit

### 2.1 Multi-Service Vercel Topology (`vercel.json`)
- [vercel.json](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/vercel.json) defines two Vercel Services in region `bom1`:
  - `cms` (`root: "CMS"`, `framework: "nextjs"`, binding `server` URL -> `SERVER_URL`)
  - `server` (`root: "server"`, `entrypoint: "index.js"`, `buildCommand: "npm run build"`, `maxDuration: 60`)
- Routing rewrites forward `/api/(.*)`, `/uploads/(.*)`, and `/socket.io/(.*)` to `server`, and `/(.*)` to `cms`.

### 2.2 Realtime & Background Job Behavior on Serverless (`Phase 19D/19E` Readiness Note)
- **Inspected Source:** [CMS/src/lib/socket.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/CMS/src/lib/socket.ts#L21-L64) and [server/src/index.ts](file:///C:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/index.ts#L330-L331).
- **Findings:**
  1. Vercel Serverless Functions do **not** keep persistent Socket.IO WebSocket connections open.
  2. When `NEXT_PUBLIC_SOCKET_URL` is unset (Vercel deployment mode), `CMS/src/lib/socket.ts` disables Socket.IO cleanly and switches live chat, notifications, presence, and WebRTC signaling (including gzip-compressed envelopes via `decodePusherPayload`) to **Pusher Channels** (`/api/pusher/auth`) backed on the server by `backgroundTaskMiddleware` + `PusherService`.
  3. Persistent `ChatScheduledMessagesCron` is guarded out when `VERCEL === "1"` (`server/src/index.ts:1297`); scheduled jobs in Vercel staging require external triggers / Vercel Cron if tested remotely, or an optional persistent Node worker/container if persistent Socket.IO WebSockets + cron loops are required.
  4. Ephemeral serverless filesystem (`/tmp/uploads`) falls back to DB-backed `MediaService` blobs or S3 (`STORAGE_PROVIDER`), so staging should validate durable media storage configuration cleanly.

---

## 3. Exact User Provisioning Checklist (Required Before Phase 19B)

Because creating new cloud projects, DNS records, third-party Turnstile widgets, and cryptographic credentials requires explicit user action/authorization:

### Step A — Provision Isolated Staging Database (`masterhrms-staging`)
1. Open the **Supabase Dashboard** (`masterhrms` organization, `lihlcatliqewxkeqwgti`) at `https://supabase.com/dashboard`.
2. Create a **new project** named **`masterhrms-staging`** in region **`ap-south-1`** (separate from production `ofzbhbcnizyegroggkxl` — or upgrade the org if you prefer Supabase Branching).
3. Record (via secure secret manager / Vercel project env UI — **never commit or paste secrets into chat**):
   - Staging pooled `DATABASE_URL` (Port `6543`, `?pgbouncer=true`)
   - Staging direct `DIRECT_URL` (Port `5432`)

### Step B — Vercel Staging Project (`masterhrms-staging`) — **COMPLETED VIA `vercel-plugin_vercel`**
- Provisioned `masterhrms-staging` (`prj_Ue9y5S4gGMTksI5U4253MomP2g2S`, `framework: "services"`, `nodeVersion: 24.x`, `serverlessFunctionRegion: "bom1"`) without modifying `masterhrms` (`prj_03qwbUkl5urfoTX8Dvut6ecCrxA2`) or triggering any deployment.
- Attached and verified `staging.masterhrms.com`, `super.staging.masterhrms.com`, and `*.staging.masterhrms.com` (`verified: true`, `misconfigured: false`).

### Step C — Generate Staging Turnstile Keys & Pusher Staging Channel Keys
1. In **Cloudflare Dashboard -> Turnstile**, create a staging widget with allowed hostnames:
   - `staging.masterhrms.com`
   - `super.staging.masterhrms.com`
   - `*.staging.masterhrms.com` (check Cloudflare hostname syntax / wildcard support on your zone)
   - Capture `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
2. In **Pusher Channels Dashboard**, provision/verify a staging Pusher app (`PUSHER_ENABLED`, `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`) separate from production traffic.

### Step D — Security Hygiene Note (Local Git)
- Local `git remote -v` currently embeds a GitHub personal access token in the `origin` URL. Recommend switching `origin` to clean HTTPS (`https://github.com/Webfamily-06/masterhrms.git` with OS credential manager) or SSH and rotating the exposed local token cleanly before running remote pushes.

---

## 4. Phase 19A Acceptance Gate

| Gate Item | Status | Notes |
|---|---|---|
| Dedicated Vercel project `masterhrms-staging` exists | **VERIFIED (`PASS`)** | `prj_Ue9y5S4gGMTksI5U4253MomP2g2S` created (`services`, Node `24.x`, `bom1`, zero deploys). |
| Isolated Supabase DB `masterhrms-staging` (or branch) exists | **PENDING USER CONFIRMATION** | Only `masterhrms` (`ofzbhbcnizyegroggkxl`, `main` branch) exists (`free` tier); org confirmation + staging DB URLs needed. |
| Staging domains (`staging.masterhrms.com`, `super.staging.masterhrms.com`, wildcard) | **VERIFIED (`PASS`)** | All 3 attached to `masterhrms-staging` (`verified: true`, `misconfigured: false`). |
| Real Cloudflare Turnstile staging keys | **PENDING USER INPUT** | Required via Cloudflare Dashboard (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`) for Phase 20 non-bypassed auth. |
| Production resources untouched | **VERIFIED (`PASS`)** | Production `masterhrms` project, `masterhrms.com`/`www` DNS, `ofzbhbcnizyegroggkxl` DB, and GitHub `main` untouched. |

**Update (Post-Staging Decision):** User skipped remote staging setup (`PHASE 19B–20` bypassed locally) and requested keeping the workspace local with QA cleanup. QA fixtures (`qa-org-a`, `qa-org-b`, `10` synthetic `qa-*` accounts) have been cleanly removed via `node scripts/cleanup_qa_fixtures.cjs --confirm`, the local background QA API task was stopped, and the `masterhrms-staging` deletion confirmation URL was returned cleanly.
