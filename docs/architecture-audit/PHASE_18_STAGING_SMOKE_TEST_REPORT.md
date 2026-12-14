# Phase 18.5 — Staging Release Candidate Verification & Smoke Test Report

**Date:** 2026-12-14  
**Compiled Runtime Tested:** `server/dist/index.js` (`NODE_ENV=production`, port `4100`, `ENABLE_CRON=false`) & `CMS/.next` (`next start -p 3100`)

---

## 1. Production-Mode Runtime & Infrastructure Checks

| Verification Check | Observed Result | Notes |
|---|---|---|
| **CMS Production Server (`next start -p 3100`)** | **PASS** | Ready in `968ms`; `/login`, `/super-login`, `/403`, `/tenant/roles` all returned **HTTP 200**. |
| **Compiled API Server Boot (Missing Secrets Test)** | **PASS (Fail-Closed)** | Refused to start when `JWT_SECRET` was missing (`CRITICAL SECURITY`) and threw `CryptoConfigurationError` in `files.service.ts` when `FILE_SIGNING_SECRET` was missing. |
| **Compiled API Server Boot (With Ephemeral Crypto Keys)** | **PASS** | Connected cleanly to Supabase PostgreSQL + Socket.IO WS server on `0.0.0.0:4100`; logged `[CONFIG AUDIT] Score: 86/100 | Pass: 6 | Warn: 0 | Fail: 1` (due to `BASE_DOMAIN="localhost"` & `CORS_ORIGIN` localhost entries under `NODE_ENV=production`). |
| **Health & Fail-Closed Auth Gates (`127.0.0.1:4100`)** | **PASS** | `GET /api/health` → `200`; `GET /api/payroll/suite/home` (unauth) → `401`; `GET /api/addons/ai-document/templates` (unauth) → `401`. |
| **Production Turnstile Gate on Auth** | **GATED (`403`)** | `POST /api/auth/super-login` under `NODE_ENV=production` returned `403 {"error":"Turnstile bot challenge token is required.","code":"TURNSTILE_TOKEN_MISSING"}`, confirming fail-closed anti-bot enforcement even when `TURNSTILE_ENFORCEMENT_MODE="off"` is in `.env`. |

---

## 2. Status of the 11 Required Staging Smoke Scenarios

Per automation governance rules, Cloudflare Turnstile challenges are **never bypassed or spoofed** against `NODE_ENV=production`. Consequently:

- **Compiled Production Daemon (`NODE_ENV=production`, `:4100` / `:3100`):** Verified SSR page availability (`200`), startup cryptographic enforcement, health endpoint (`200`), unauthenticated API rejections (`401`), and fail-closed Turnstile protection (`403 TURNSTILE_TOKEN_MISSING`). Authenticated Scenarios 1–11 were **blocked at login by Turnstile** under headless CLI execution (`NODE_ENV=production`) without a human/staging Turnstile token.
- **Full Functional Verification Against Live PostgreSQL (`localhost:3000` + `localhost:4000`, Chromium Playwright):** All 11 scenarios executed and **passed 6 / 6 test blocks** in `tests/e2e/enterprise-nav-rbac-addons.spec.ts`:

| # | Required Scenario | Live QA E2E (`3000`/`4000`) | Compiled `NODE_ENV=production` (`4100`/`3100`) |
|---|---|---|---|
| 1 | Super Admin login | **PASS** (`qa-superadmin@masterhrms.local`) | Blocked by Turnstile gate (`403`) |
| 2 | Tenant Admin login | **PASS** (`qa-owner@qaorga.local`) | Blocked by Turnstile gate (`403`) |
| 3 | HR Admin login | **PASS** (`qa-hradmin@qaorga.local`) | Blocked by Turnstile gate (`403`) |
| 4 | Employee login + Mobile `/auth/me` contract | **PASS** (`qa-employee@qaorga.local`) | Blocked by Turnstile gate (`403`) |
| 5 | Payroll access restrictions | **PASS** (`403` Paydesk + Phase 1 on Employee) | Unauth `401` verified; role check passed on QA stack |
| 6 | Role assignment and revocation | **PASS** (Immediate grant + revoke via `/api/auth/me`) | Requires Turnstile-authenticated session |
| 7 | Individual DENY override | **PASS** (`DENY > ALLOW` + expiry) | Requires Turnstile-authenticated session |
| 8 | Organization add-on disable | **PASS** (Org A `403`, Org B `200`) | Unauth `401` verified; org isolation passed on QA stack |
| 9 | Organization add-on restore | **PASS** (`inherit` restored `200`) | Requires Turnstile-authenticated session |
| 10 | Cross-tenant access rejection | **PASS** (Org B -> Org A `404`; tenant -> `/super` `403`) | Requires Turnstile-authenticated session |
| 11 | Logout and session invalidation | **PASS** (`POST /api/auth/logout` -> `401` reuse) | Requires Turnstile-authenticated session |

Both temporary staging processes on `:3100` and `:4100` were terminated cleanly after verification (`STAGING_PORTS_3100_4100=CLOSED`).
