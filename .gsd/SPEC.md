# SPEC.md — Master HRMS Unified Enterprise Suite & WorkDo Dash SaaS Parity Blueprint

> **Status:** `FINALIZED`
> **Last Updated:** 2026-12-08
> **Research Corpus:** `docs/workdo-dash-saas-research/` (328 WorkDo Dash SaaS Add-Ons · 984 Per-Addon Docs · 5,962 Screenshots · 71 Changelog Versions)

---

## 1. Vision & Strategic Goal

Transform **Master HRMS** (`CMS/` Next.js + `server/` Express/Prisma/PostgreSQL + `mobile-app/` Expo + `MasterHRMS-Device-Manager*`) into a unified, security-hardened, multi-tenant **Enterprise HRMS + ERP + Vertical Solutions Platform** that surpasses all **328 WorkDo Dash SaaS Add-Ons** in functional depth, workflow automation, AI intelligence, and UX ergonomics — **without** WorkDo's architectural fragmentation, manual server crontabs, or security defects.

---

## 2. Locked Product Decisions (Confirmed by Product Owner)

| Decision | Locked Direction |
| --- | --- |
| **Catalog Scope** | **Full Enterprise Suite + Top Industrial Verticals** — All ~235 horizontal add-on capabilities (HR, AI, Finance, Sales, e-Commerce, Payments, Operations, Calendar, Customization, Communication, Content, Social, Integration, Security, Mobility, Mobile Apps) **PLUS** Tier-1 Industrial Vertical Suites (**Healthcare/Hospital**, **Education/School**, **Hospitality/Hotel**, **Real Estate/Property**, **Beauty Spa/Wellness**, **Fleet & Garage**, **Logistics/Courier**, **Construction**, **Legal Practice**) + a declarative **Composable Vertical Pack Builder** for long-tail verticals. |
| **Consolidation Model** | **Unified Both Backend & Marketplace UI** — Consolidate duplicated WorkDo SKUs (60 Payment Gateways, 9 SMS carriers, 9 OAuth Sign-Ins, 5 Webhook/iPaaS connectors, 7 Planning frameworks, 4 AI add-ons, 5 Flutter mobile apps) into cohesive, grouped **Enterprise Platform Suites** in both backend engines and the Tenant Marketplace UI (`/tenant/addon`), with in-suite connector/feature toggles. |
| **Starting Phase (Wave 1)** | **Phase 1: Platform Foundation, Unified Suite Registry & Security Hardening** — Establish the unified catalog/navigation/RBAC taxonomy, encrypted tenant credential vault, SSRF/HMAC/Backup/XSS hardening, managed async job scheduler, and unified Tenant AI Gateway before building vertical feature phases. |

---

## 3. Existing Codebase Baseline (Empirical Audit)

- **Backend (`server/`):** Express + TypeScript + PostgreSQL/Prisma (`363` Prisma models, `170` route files, `140+` services, `8` modular packages under `server/src/modules/`, `8` cron files under `server/src/cron/`, `@aws-sdk/client-s3`, `speakeasy`, `node-zklib`, `pdfkit`, `exceljs`, `zod`).
- **Frontend (`CMS/`):** Next.js App Router + React 19 + Tailwind CSS + Radix UI + ApexCharts (`246` workspace routes under `CMS/src/app/(workspace)/`, `63` add-on nav entries in `CMS/src/lib/addon-navigation.ts`, mandatory Root UI standard in `AGENTS.md`).
- **Mobile (`mobile-app/`):** Expo React Native super-app.
- **Biometric Hardware Bridge:** `MasterHRMS-Device-Manager` & `MasterHRMS-Device-Manager-CrossPlatform`.
- **Empirical Diff vs. WorkDo 328:** `125` WorkDo add-ons have partial/existing counterparts in Master HRMS needing parity/hardening/consolidation; `203` are net-new (`90` Industrial Verticals, `57` Payment Gateways, `56` horizontal HR/Finance/Ops/Integration/Security/Social capabilities).

---

## 4. Non-Functional & Architectural Invariants

1. **Multi-Tenant Fail-Closed Isolation:** Every query, background job, webhook delivery, credential lookup, AI call, and backup artifact MUST be strictly scoped to `tenantId` with zero cross-tenant leakage.
2. **Zero Security Regressions (Fixing Every Defect Found in WorkDo Audit):**
   - **Credential Vault:** All third-party secrets (AI keys, payment keys, OAuth client secrets, SMTP/IMAP/SMS tokens) encrypted at rest with AES-256-GCM via `server/src/lib/crypto-config.ts`; secrets masked on all read APIs; zero plaintext JSON downloads.
   - **SSRF Protection:** Every tenant-supplied outbound URL (webhooks, custom payment gateway endpoints like PowerTranz/BTCPay/UddoktaPay, biometric URLs, OAuth metadata) validated against DNS resolution blocking RFC-1918, loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and cloud metadata IPs.
   - **Private Encrypted Backups:** Tenant backups encrypted with AES-256-GCM, stored outside public web roots (private disk or S3/R2 via `@aws-sdk/client-s3`), downloaded strictly via short-lived authenticated/presigned URLs.
   - **Webhook & Payment Integrity:** Cryptographic HMAC signature verification (`timingSafeEqualHex`) + idempotency keys on all inbound payment/commerce webhooks and outbound event dispatches.
   - **XSS Elimination:** Strict CSP/allowlist sanitization on any live-chat widget embeds or rich HTML templates (zero raw `<script>` injection on ERP pages).
3. **Zero Manual OS Crontabs:** All recurring tasks (AI Advisor daily digest, Recurring Invoices, Document/Permit Expiry alerts, Backup schedules, Biometric reconciliation) run through the DB-backed **Managed Scheduler** with retry/DLQ and UI observability in `/cronjob`.
4. **Master HRMS Root UI Standard (`AGENTS.md`):** Every new or refactored page uses `max-w-7xl mx-auto`, `<PageHeader>`, `@/components/ui/*` primitives, Phosphor/Tabler/Lucide/FA vector icons (zero raw emojis), dynamically imported `react-apexcharts`, and safe unwraps (`res?.data || res || {}`).
5. **Single Employee Source of Truth:** All HR, Project, Mobile, and Industrial Vertical suites MUST bind staff (Doctors, Teachers, Drivers, Technicians, Therapists, Lawyers) directly to Master HRMS `Employee` / RBAC / Shift / Payroll records — never duplicated shadow staff tables.
6. **Backward Compatibility:** Consolidating the Marketplace UI and catalog MUST preserve existing route aliases (`getRelatedSlugs`, `ADDON_ALIASES`) and existing Prisma tables additively so zero currently working pages break.

---

## 5. Success Criteria (Program-Wide)

- [ ] All 8 roadmap phases completed with empirical verification (`tsc --noEmit`, Vitest unit/integration tests, Playwright/HTTP endpoint proof, visual UI verification).
- [ ] Marketplace (`/tenant/addon`) displays clean, unified **Enterprise Platform Suites** (target ~16–20 cohesive suites replacing 328 fragmented SKUs) with in-suite connector toggles and server-enforced entitlement gating.
- [ ] All 6 cross-cutting security vulnerabilities identified in the WorkDo reverse-engineering audit are provably closed with automated security tests.
- [ ] Zero broken workspace routes, zero hydration warnings, and full compliance with `AGENTS.md`.
