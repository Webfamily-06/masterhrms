# MASTERHRMS — External Dependency, Vendor & Production Approval Register

**Audit Date:** 2026-12-29  
**Purpose:** Isolate every requirement that **cannot** be closed purely by internal engineering code changes — grouped cleanly into **Infrastructure / Backup Gates**, **Production Security & Migration Approvals**, **Compliance Workstations & Legal Sign-Offs**, and **Paid External Vendor / Partner Accounts**.

---

## 1. Cross-Cutting Production Infrastructure Gates (Blocks Multiple Items)

| Gate ID | Category | Affected FIX IDs | Current Verified State | Exact Action Required to Unblock | Cost / Vendor Impact |
|---|---|---|---|---|---|
| **DEP-INFRA-01** | **Database Backup / PITR Gate** | `FIX-017`, `FIX-025`, `FIX-028`, `FIX-031`, `FIX-039`, `FIX-053`, `FIX-058`, `FIX-062` | Supabase org `masterhrms` (`lihlcatliqewxkeqwgti`) is on **`tier_free`** (no self-service daily backups or PITR UI). | Either run & verify a logical `pg_dump` snapshot (via Docker `postgres:17-alpine`) **OR** upgrade project `ofzbhbcnizyegroggkxl` to **Supabase Pro** (daily backups / optional PITR). | Free (`pg_dump`) OR Supabase Pro subscription (~$25/mo) |
| **DEP-INFRA-02** | **Managed Redis & External Cron Worker** | `FIX-068`, `FIX-050` | `security-cache.ts` (`UpstashRedisRestSecurityStore`) ready; production hosting lacks `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` and external cron scheduler trigger (`CRON_SECRET`). | Provision managed Upstash Redis (or Redis Cloud) and configure external cron invocation (Vercel Cron / dedicated worker container). | Free tier (dev/low traffic) or paid Redis plan (~$10+/mo) |
| **DEP-INFRA-03** | **Private VPC / mTLS Hosting for Face Service** | `FIX-035` | Docker image `masterhrms-face-recognition:1.0.0` (YuNet + SFace ONNX, read-only models, non-root) verified locally; must never be exposed publicly. | Deploy container in a private internal network / VPC with TLS/mTLS & internal service auth token. | Cloud container / VM hosting cost |

---

## 2. Production Security, Migration & Release Approvals (Zero Paid Vendor Cost)

| Gate ID | FIX ID | GAP ID | Priority | What Is Ready Today | Exact Explicit Approval Required |
|---|---|---|---|---|---|
| **DEP-APPR-01** | **`FIX-017`** | `GAP-002` | **P0** | Dual-write across all 7 employee write paths, `PII_KEY_RING`, `reencryptPii()`, `--check-config`, and `FIX-017_PII_KEY_ROTATION_RUNBOOK.md` complete & tested. | Approve setting new `PII_ENCRYPTION_KEY` (v2) + dedicated `PII_BLIND_INDEX_KEY` in production hosting env and executing `--rotate --apply` after backup verification (plaintext drop deferred). |
| **DEP-APPR-02** | **`FIX-025`, `028`, `031`, `039`** | `GAP-022`, `026b`, `024`, `035` | **P1** | All 4 Batch 1 additive Prisma migration SQL files authored, checksummed & validated (`TARGET_1_PRODUCTION_MIGRATION_PRE_EXECUTION_REPORT.md`). | Confirm `DEP-INFRA-01` backup + explicitly approve Batch 1 execution via `supabase/apply_migration`. |
| **DEP-APPR-03** | **`FIX-053`, `058`, `062`** | `GAP-045`, `050`, `054` | **P2** | All 3 Batch 2 additive Prisma migration SQL files authored, checksummed & validated. | Confirm Batch 1 post-verification + explicitly approve Batch 2 execution via `supabase/apply_migration`. |
| **DEP-APPR-04** | **`FIX-041`** | `GAP-017` | P1 | Feature flag `SELF_SERVICE_SIGNUP_ENABLED=false` & Terms/Privacy enforcement live; public `/register` UI can be built code-only. | Configure production Cloudflare Turnstile keys + verified transactional SMTP & grant product approval to flip `SELF_SERVICE_SIGNUP_ENABLED=true`. |
| **DEP-APPR-05** | **`FIX-071`** | `GAP-063` | P2 | RFC-8594 `Deprecation: true` / `X-Canonical-Endpoint` headers live; consumer audit documented (`9` active CMS callers). | After migrating the 9 CMS callers and confirming `0` production hits in access logs, grant separate approval for destructive cleanup PR removing duplicate routers, `google-leads.routes.ts`, and verified dead pages. |
| **DEP-APPR-06** | **`FIX-066`** *(Optional)* | `GAP-058` | P2 | App-level multi-role assignment works today; `staged_fix066_multi_role_proposal.sql` prepared. | Optional future approval to widen `user_role_assignments` unique index natively (non-blocking). |
| **DEP-APPR-07** | **`FIX-050`** | `GAP-040a` | P1 | 5 versioned read endpoints live with scope auth; write endpoints & OpenAPI spec are code-only. | Approve production API gateway domain/publishing policy & rate-limit tiers (`DEP-INFRA-02`). |

---

## 3. Compliance Workstations & Legal / Privacy Sign-Offs

| Gate ID | FIX ID | GAP ID | Priority | External / Legal Requirement | Verification Evidence Needed to Close |
|---|---|---|---|---|---|
| **DEP-COMP-01** | **`FIX-019`** | `GAP-013` | **P0** | Official Protean `TDS_FVU_STANDALONE.jar` is **GUI-only** and cannot be validly simulated headlessly; final TRACES merge requires genuine authorized TRACES Part A ZIP & Part B PDFs. | Execution log/receipt from authorized compliance workstation running genuine Protean FVU + successful `traces_part_a_merge.py` run on authorized TRACES files. |
| **DEP-COMP-02** | **`FIX-035`** | `GAP-031` | P1 | (1) Legal review & sign-off of Indian **DPDP Act 2023 / Rules 2025** biometric processing notice, retention policy, and opt-out workflow; (2) Consented 100–200 volunteer dataset calibration measuring FAR/FRR/TAR before enabling production threshold. | Signed legal privacy approval + empirical FAR/FRR calibration report. |

---

## 4. Paid External Vendors, Telecom DLT & Enterprise Partner Accounts

| Gate ID | FIX ID | GAP ID | Priority | Vendor / Partner Ecosystem | Code Readiness Today | External Action Required |
|---|---|---|---|---|---|---|
| **DEP-VEND-01** | **`FIX-035`** | `GAP-031` | P1 | **ISO/IEC 30107-3 PAD Liveness Provider** (AWS Rekognition Face Liveness / Azure Face Liveness / FaceTec / iProov / licensed self-hosted PAD) | `/v1/liveness` intentionally **fail-closed**; YuNet + SFace inference verified locally | Select & license commercial PAD model/API; never enable face matching in prod without verified PAD. |
| **DEP-VEND-02** | **`FIX-048`** | `GAP-038` | P1 | **Indian Telecom DLT + SMS Carrier** (MSG91 / Fast2SMS / Twilio) | `sms-carrier-adapters.ts` wired into `messaging-gateway.service.ts` (fail-closed in prod) | Complete India TRAI DLT entity/header/template registration & configure live carrier API keys. |
| **DEP-VEND-03** | **`FIX-049`** | `GAP-039` | P1 | **CCA-Licensed Aadhaar eSign ESP** (Leegality / Digio / eMudhra / NSDL eSign) | `aadhaar-esign-adapter.service.ts` implemented (route/UI wiring in Code-Only Batch CB-2) | Execute commercial ESP contract & configure sandbox/production ESP credentials + webhook secret. |
| **DEP-VEND-04** | **`FIX-051`** | `GAP-040b` | P1 | **Enterprise SAML 2.0 IdP** (Microsoft Entra ID / Okta) + `@node-saml/node-saml` | `saml-sp.service.ts` mounted (`GET /saml/metadata.xml`, fail-closed `POST /saml/acs`) | Approve installing `@node-saml/node-saml` XMLDSig verifier & run round-trip SSO test against authorized Entra ID / Okta tenant. |
| **DEP-VEND-05** | **`FIX-052`** | `GAP-040c` | P1 | **Accounting ERPs & Job Boards** (TallyPrime Server / Zoho Books / QuickBooks / Xero / LinkedIn / Naukri) | `job-board-feed.service.ts` XML feed & fail-closed ERP journal push adapters built | Provision partner OAuth apps (Zoho Books/QBO/Xero), customer TallyPrime URL, and Naukri/LinkedIn partner API keys. |
| **DEP-VEND-06** | **`FIX-072`** | `GAP-064` | P2 | **Corporate Payout / Banking Rails** (RazorpayX / Cashfree Payouts / Corporate Bank H2H) | `direct-bank-payout.service.ts` (SoD + idempotency + HMAC) ready (route wiring in Code-Only Batch CB-2) | Provision corporate RazorpayX/bank API keys, webhook secret & treasury sign-off. |
