# MASTERHRMS — Target 1 Remaining Blockers (19 Partially Completed Items)

**Date:** 2026-12-29  
**Remaining Open Items:** **19 of 90** (`21.1%`) — **0 `Not Started`**, **71 `Completed` (`78.9%`)**.  
Every remaining item has verified application code already in place and is blocked strictly by **external vendor credentials / paid services**, **production DB migration approval**, **production secret rotation / infra approval**, or **safe deprecation telemetry gating**.

---

## Category A — External Vendor Accounts, Compliance Binaries & Production Approvals (11 Items)

| FIX ID | Priority | Current Blocker & Why It Remains Partially Completed | Required Action / Approval to Close |
|---|---|---|---|
| `FIX-017` | P0 | Code, dual-write/dual-read, `PII_KEY_RING`, `reencryptPii()`, and runbook are complete & tested. Blocked on explicit production approval to set `PII_ENCRYPTION_KEY` v2 / `PII_BLIND_INDEX_KEY` in hosting env, run `--rotate --apply`, verify, and later drop plaintext columns. | Explicit production secret rotation & backfill approval |
| `FIX-019` | P0 | Dummy data removed, FY 25-26/26-27 `TdsCalculatorService`, CSI parser, `pypdf==7.4.2` Part A ZIP merger & Zip-Slip guard are complete. Official Protean `TDS_FVU_STANDALONE.jar` is GUI-only and requires running on an authorized compliance workstation with real signed `.csi` + TRACES files. | Run official Protean FVU GUI on authorized compliance workstation |
| `FIX-035` | P1 | Dockerized YuNet + SFace inference microservice (`MIT` / `Apache-2.0`) verified locally with SHA-256 pinned ONNX weights and fail-closed `/v1/liveness`. Blocked on commercially licensed ISO 30107-3 Presentation Attack Detection (PAD) model/provider decision, consented calibration dataset, DPDP legal sign-off, and private VPC deployment. | Approve PAD provider, DPDP consent policy, and private VPC deployment |
| `FIX-041` | P1 | Self-service signup route & feature flag implemented, gated behind `ENABLE_SELF_SERVICE_SIGNUP=true` + Turnstile CAPTCHA keys + SMTP production verification to prevent unapproved public tenant abuse. | Configure Turnstile/SMTP prod keys & approve flipping public signup flag |
| `FIX-048` | P1 | `sms-carrier-adapters.ts` implemented for Fast2SMS / MSG91 / Twilio with fail-closed behavior; requires live DLT-registered Indian sender ID, template IDs, and paid SMS carrier API credentials. | Provision DLT-approved Fast2SMS/MSG91/Twilio credentials |
| `FIX-049` | P1 | `aadhaar-esign-adapter.service.ts` implemented; legally qualified Aadhaar eSign requires a licensed ESP contract (Leegality / Digio / eMudhra / NSDL eSign) and sandbox/prod API keys. | Execute ESP vendor contract & configure Aadhaar eSign credentials |
| `FIX-050` | P1 | Public API key auth & core endpoints implemented; external third-party developer portal publishing & production webhook signing validation require production domain/gateway enablement. | Production API gateway enablement & external partner smoke test |
| `FIX-051` | P1 | `saml-sp.service.ts` SP endpoints implemented; end-to-end IdP handshake validation requires a live enterprise Microsoft Entra ID / Okta SAML test tenant certificate & ACS verification. | Test against authorized Azure AD / Okta SAML IdP tenant |
| `FIX-052` | P1 | Job board XML/JSON feed (`job-board-feed.service.ts`) & accounting adapters implemented; live two-way sync requires paid/authorized Naukri/LinkedIn partner API credentials and live QuickBooks/Xero/Tally connector OAuth apps. | Authorize external partner OAuth apps (QuickBooks/Xero/LinkedIn/Naukri) |
| `FIX-068` | P2 | `security-cache.ts` abstraction implemented; migrating in-memory Maps & serverless cron scheduling off single-instance memory requires provisioned managed Redis (`REDIS_URL`) + external cron trigger (Vercel Cron / Upstash / worker container). | Provision managed Redis & production worker/cron infra |
| `FIX-072` | P2 | `direct-bank-payout.service.ts` adapter implemented; automated bank disbursal & UTR reconciliation require corporate bank H2H / RazorpayX / Cashfree Payouts live credentials and treasury sign-off. | Provision RazorpayX / Cashfree / Bank H2H credentials & treasury sign-off |

---

## Category B — Staged Additive Database Migrations Pending Production Approval (7 Items)

Per strict database safety rules, zero unapproved production DDL migrations were executed. Each item has completed engine/service code awaiting schema approval:

| FIX ID | Priority | Pending Additive Schema / Migration Scope |
|---|---|---|
| `FIX-025` | P1 | Additive tables/columns for multi-entity Legal Entities, Cost Centers, and entity-isolated payroll runs |
| `FIX-028` | P1 | Additive `StatutoryBonusRun` / Payment of Bonus Act Forms A–D persistence tables (engine `bonus-act-engine.service.ts` already verified) |
| `FIX-031` | P1 | Durable cron execution lock / run-history tracking tables & production worker enablement for all 6 Wave 2 scheduled automations |
| `FIX-039` | P1 | Additive normalized `EmployeeEducation` & `EmployeeExperience` tables (document upload hardening already complete) |
| `FIX-053` | P2 | Additive shift rotation pattern persistence tables & canonical working-days migration across legacy tenant JSON keys (`working-days.ts` helper ready) |
| `FIX-058` | P2 | Additive `KraDefinition` / `EmployeeKraAssignment` weightage (100% sum) & manager peer-nomination approval tables (`kra-weightage.ts` ready) |
| `FIX-062` | P2 | Additive mandatory multi-stage Resignation manager approval & `Designation.noticePeriodDays` / rehire-flag schema rollout (`rehire-check.ts` ready) |

---

## Category D — Safe Deprecation Telemetry Gate (1 Item)

| FIX ID | Priority | Current State & Remaining Gate |
|---|---|---|
| `FIX-071` | P2 | **Governance & Deprecation Complete:** Empirical consumer scan (`docs/runbooks/FIX-071_DEPENDENCY_AND_DEAD_PAGE_AUDIT.md`) confirmed active CMS callers on `/api/payroll` (5 pages), `/api/payroll/suite` (1 page + cron), `/api/assets` (1 page), and `/api/training` (2 pages). Added RFC-8594 `Deprecation: true` / `X-Canonical-Endpoint` headers (`deprecation-headers.middleware.ts`) to legacy duplicate routers. **Remaining Gate:** Migrate those 9 active CMS references to canonical endpoints, confirm zero legacy traffic in production access logs, and approve a dedicated cleanup PR to remove legacy routers, unmounted `google-leads.routes.ts`, and verified dead pages. |

---

## Optional Future DB Normalization Proposal (Does Not Block `FIX-066`)
- `server/prisma/migrations/staged_fix066_multi_role_proposal.sql`: Widens `user_role_assignments` unique constraint from `(user_id, tenant_id)` to `(user_id, role_id, tenant_id)` for native multi-row relational storage. `FIX-066` is already fully functional today via primary `UserRoleAssignment` + tenant `Setting(multi_role_assignments)` with aggregated permissions in `auth.ts` and full escalation protection.
