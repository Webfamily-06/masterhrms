# 01 — PROJECT DISCOVERY & ARCHITECTURE BASELINE

> **Audit Scope:** Complete read-only structural, architectural, and code-verified baseline discovery of the MasterHRMS repository (`CMS/`, `server/`, `server/prisma/`, `mobile-app/`, `MasterHRMS-Device-Manager*`, `tests/`, `scripts/`).

---

## 1. Executive Baseline Inventory (Deduplicated Verified Counts)

Every metric below was extracted deterministically from live source files using AST/regex parsers without double-counting route aliases, virtual ORM relations, or shared UI primitives.

| Baseline Metric | Canonical Deduplicated Count | Breakdown & Evidence Notes | Confidence |
| --- | ---: | --- | :---: |
| **Total Frontend Page Routes (Web)** | **711** | `711` unique `page.tsx` routes in `CMS/src/app/`: **477** direct routable pages, **207** hub-embedded tab modules (HTTP 307/308 redirected via `CMS/next.config.ts`), and **27** redirect-shadowed dead `page.tsx` files on disk. *(Excludes **109** Expo mobile screens in `mobile-app/app/` to avoid cross-platform double-counting.)* | 100% (Verified) |
| **Total Backend Endpoints** | **3,680** | **3,656** mounted canonical Express handlers across `191` active route modules + `server/src/index.ts`, plus **24** Next.js App Router HTTP handlers across `17` `CMS/src/app/api/**/route.ts` files. *(Excludes `/api/v1/*` duplicate mount aliases and **2** unmounted handlers in orphaned `server/src/routes/google-leads.routes.ts`.)* | 100% (Verified) |
| **Total Database Models** | **448** | `448` `model` declarations + **9** `enum` declarations in `server/prisma/schema.prisma` (11,160 lines): **383** models carry direct tenant foreign keys (`tenantId`/`organizationId`), **65** are platform-global or child-join models. | 100% (Verified) |
| **Total Database Fields (Columns)** | **6,288** | `6,288` persisted PostgreSQL scalar/enum/JSON/Decimal/DateTime columns across all 448 models. *(Excludes **1,570** virtual Prisma ORM relation/back-reference properties so foreign keys are never double-counted.)* | 100% (Verified) |
| **Total Sidebar Menus (Sections / Parents)** | **45 Sections / 113 Parent Groups** | Across 6 live portals: HR (`9` sections), Employee ESS (`6` sections), Common Shared Apps (`4` app menus), Tenant Workspace (`11` sections / `61` parent menus), Vendor (`4` sections), Customer (`5` sections), Super Admin (`6` groups / `24` top items). | 100% (Verified) |
| **Total Sidebar Submenu / Leaf Items** | **327** | `327` routed leaf navigation entries across all 6 live sidebars (`38` HR, `22` ESS, `11` Common Apps, `194` Tenant Workspace, `9` Vendor, `14` Customer, `39` Super Admin), targeting **289** unique URLs and **267** unique base Next.js routes (**0** broken 404 routes). | 100% (Verified) |
| **Total Forms** | **397** | `397` distinct interactive forms (`<form>`, `useForm()`, and multi-input modal/drawer CRUD forms) across `255` feature files in `CMS/src/`, built on **12** reusable UI form primitives in `CMS/src/components/ui/`. | 98% (Verified) |
| **Total Input Fields** | **5,451** | `5,451` rendered input controls (`<Input>`, `<SelectTrigger>`, `<Textarea>`, `<Checkbox>`, `<Switch>`, `<RadioGroup>`, `<InputOTP>`, and native `<input>`/`<select>`/`<textarea>`) across feature components (excluding `components/ui/` primitive definitions). | 98% (Verified) |
| **Total Validation Schemas** | **43 Object Schemas (103 Total `z.*` Constants)** | **4** `z.object()` schemas in `CMS/src/` (`29` total `z.*` constants) and **39** `z.object()` schemas in `server/src/` (`74` total `z.*` constants across `server/src/schemas/` and route files). | 100% (Verified) |
| **Total User Roles** | **9 System Personas (+ Custom Roles)** | **4** `AppRole` DB enum values (`super_admin`, `hr_admin`, `manager`, `employee`), **3** auto-seeded tenant `WorkspaceRole` records (`Workspace Admin`, `HR Manager`, `Employee`), **9** effective role personas resolved in `auth.routes.ts` (`super_admin`, `workspace_admin`, `hr_manager`, `payroll_manager`, `recruiter`, `manager`, `customer`, `vendor`, `employee`), governed by **626** unique seeded RBAC permission codes. | 100% (Verified) |
| **Total Integrations** | **28 Backend Integration Families (150 Catalog Add-ons)** | `28` distinct backend connector/protocol modules in `server/src/` (SMTP/IMAP/Gmail/MS Graph Mail, Razorpay, ZKTeco ADMS & TCP + Matrix COSEC Biometric, Cloudflare R2/S3, Turnstile, Cloudflare Access, Pusher, Socket.IO, FCM/Web Push, WhatsApp Cloud API, SMS Gateway, TallyPrime XML, Google/MS/Zoom/Zoho Conferencing & Calendar OAuth, QuickBooks/Xero/Sage/Salesforce OAuth, Shopify, WooCommerce, SCIM 2.0, WebDAV, Outbound Webhooks, Public REST API, AI Providers) + `150` seeded catalog entries in `canonical-133-addons.seed.ts`. | 100% (Verified) |
| **Total Automated Test Cases** | **669** | `669` `it()`/`test()` cases across **97** test files: **531** server tests (`71` Vitest/Supertest files), **50** CMS frontend tests (`10` files), **83** mobile tests (`15` Node test files), and **5** Playwright E2E smoke tests (`1` spec file). | 100% (Verified) |

---

## 2. Monorepo & Subproject Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        CMS["CMS/ — Next.js 16.5.3 + React 19.2 Web App (711 page.tsx files)"]
        MOB["mobile-app/ — Expo SDK 58 + React Native 0.88.2 (109 screens)"]
        BIO["MasterHRMS-Device-Manager* — Desktop ZKTeco/LAN Biometric Sync Agents"]
    end

    subgraph Backend["Backend API & Workers (server/)"]
        EXP["Express 4.19.2 API Server (server/src/index.ts — 191 mounted route files)"]
        MW["Security Pipeline: PQC Envelope -> CORS -> CSRF -> Rate Limit -> Idempotency -> Host -> Subscription -> RBAC"]
        SCHED["ManagedSchedulerService + Outbox + EmailOutbox + MailWorker + WebhookRetryWorker"]
        SOCK["Socket.IO 4.8 + Pusher Realtime + Web Push / FCM"]
    end

    subgraph Data["Persistence & External Infrastructure"]
        PG[("Supabase PostgreSQL — Prisma 5.19.1 (448 Models / 6,288 Columns)")]
        REDIS[("Redis 6.4 Cache / Optional State")]
        R2[("Cloudflare R2 / Local Signed Storage")]
    end

    CMS -->|"REST /api/* + HttpOnly Cookies / Bearer"| MW
    MOB -->|"REST /api/mobile & /api/v1/me + Socket.IO"| MW
    BIO -->|"/iclock ADMS & /api/public/biometric"| MW
    MW --> EXP
    EXP --> PG
    EXP --> REDIS
    EXP --> R2
    EXP --> SOCK
    SCHED --> PG
```

### Repository Directory Breakdown

| Directory | File Count (excl. `node_modules`/builds) | Purpose & Architectural Role |
| --- | ---: | --- |
| `CMS/src/` | 1,668 | Next.js 16.5.3 App Router frontend covering Public Website, Auth, Tenant Workspace ERP+HRMS, Dedicated HR Portal (`/hr/*`), Employee/Manager ESS (`/me/*`), Vendor/Customer Portals, and Super Admin Console (`/super/*`). |
| `server/src/` | 710 | Express 4.19.2 TypeScript backend API: `183` files in `routes/`, `9` route modules in `modules/`, services, cron jobs, RBAC/tenant middleware, PQC crypto, and Vitest integration suites. |
| `server/prisma/` | 32 | `schema.prisma` (11,160 lines, 448 models, 9 enums), SQL migrations, and dynamic seed scripts. |
| `mobile-app/` | 2,495 (total incl. assets) / 109 screens | Expo 58 / React Native 0.88.2 mobile companion app with offline attendance punch queue, geo-location, selfie camera, calendar, leave, payslips, chat, WebRTC calling, and push notifications. |
| `MasterHRMS-Device-Manager/` & `-CrossPlatform/` | 147 | Local LAN biometric bridge agents syncing ZKTeco / TCP attendance terminals to MasterHRMS Cloud APIs. |
| `tests/` & `scripts/` | 6 | Root Playwright E2E smoke test (`tests/e2e/production-smoke.spec.ts`) and CI schema/route integrity validators (`scripts/validate_routes_integrity.cjs`). |
| `docs/` | 30+ | Existing architecture notes (primarily Mail, Calendar, POS, Mobile Parity, and prior internal QA logs). |

---

## 3. Framework, Runtime & Dependency Stack

| Layer | Core Packages & Versions | Audit Observations |
| --- | --- | --- |
| **Web Frontend (`CMS/package.json`)** | `next@16.5.3`, `react@19.2.0`, `tailwindcss@^4`, `@tanstack/react-query@^5.104.5`, `react-hook-form@^7.90.0`, `zod@^4.6.7`, `@radix-ui/*`, `@astryxdesign/core@^0.7.17`, `lucide-react@^1.60.0`, `apexcharts`, `recharts`, `exceljs`, `jspdf`, `leaflet`, `@noble/post-quantum@^0.7.1` | Modern stack, **but** root `package.json` still retains legacy `@tanstack/react-router`, `@tanstack/react-start`, and `vite` dependencies alongside `CMS` Next.js 16, and `CMS` uses `zod@4.6.7` while `server` uses `zod@3.23.8` (preventing direct shared Zod schema imports across packages). |
| **Backend API (`server/package.json`)** | `express@^4.19.2`, `@prisma/client@^5.19.1`, `zod@^3.23.8`, `jsonwebtoken@^9.0.2`, `bcryptjs@^2.4.3`, `@noble/post-quantum@^0.7.1`, `speakeasy@^2.0.0`, `nodemailer@^10.0.10`, `mailparser`, `multer@^2.4.0`, `node-zklib@^1.3.0`, `pdfkit`, `exceljs`, `tesseract.js@^7.0.0`, `redis@^6.4.0`, `socket.io@^4.8.3`, `pusher@^5.3.4`, `@aws-sdk/client-s3`, `pino`, `prom-client` | Rich enterprise capabilities (Prometheus RED metrics, Pino correlation logging, worker-thread password hashing with progressive Argon2id/PQC support, S3/R2 storage, OCR, ZKTeco SDK). |
| **Mobile App (`mobile-app/package.json`)** | `expo@^58.1.4`, `react-native@0.88.2`, `expo-router@~58.1.1`, `zustand@^5.1.0`, `@tanstack/react-query@^5.108.4`, `expo-location`, `expo-camera`, `expo-local-authentication`, `react-native-webrtc` | Covers mobile check-in, offline punch queue, biometric app lock, push notifications, leave, payslips, calendar, helpdesk, and chat. |

---

## 4. Implementation Status Breakdown (Code-Verified Classification)

### A. Frontend Routes Classification (711 Total `page.tsx` Files)

| Classification | Count | % of Routes | Evidence Definition |
| --- | ---: | ---: | --- |
| **FULLY IMPLEMENTED (Direct + Hub-Embedded)** | **655** | 92.1% | Renders complete UI and executes live backend API queries/mutations (`api.*`, `useQuery`, `useMutation`, `fetch`). Includes `448` directly routable API-wired pages and `207` hub-embedded tab modules. |
| **PARTIALLY IMPLEMENTED** | **10** | 1.4% | Live API connection present, but contains unfinished `TODO` items, Pre-Booking/Coming-Soon feature locks (e.g., iCloud Mail, upcoming video providers), or partial settings tabs. |
| **STATIC / CLIENT-UTILITY UI** | **6** | 0.8% | Client-only utility or callback screens without direct REST data mutations: `/me/permissions` (browser Web Permissions API inspector), `/oauth/meeting-complete`, `/password-strength`, `/payment/success`, `/payment/pending`, `/payment/failed`. |
| **COMPONENT REDIRECT ALIAS** | **13** | 1.8% | Thin `page.tsx` files (<60 LOC) that immediately invoke `redirect()` or `router.replace()` to canonical Phase 2 hubs. |
| **DEAD / SHADOWED BY `next.config.ts` REDIRECT** | **27** | 3.8% | Standalone `page.tsx` files left on disk after Phase 1/2 hub consolidation whose URL is intercepted by `CMS/next.config.ts` HTTP 307/308 redirects **and** whose file is not imported by the target hub (e.g., `hr/payroll/variable-inputs/page.tsx` [1,202 LOC], `hr/payroll/command-hub/page.tsx` [794 LOC], `me/team/hub/page.tsx` [685 LOC]). |

### B. Unfinished Components, Placeholders & Orphaned Artifacts Discovered in Phase 0

1. **Disabled Self-Service SaaS Signup (`server/src/routes/auth.routes.ts:392-398`)**: `POST /api/auth/register` explicitly returns HTTP `403 SIGNUP_DISABLED` (*"Self-service signup is disabled. New organizations are created exclusively by a Platform Super Administrator"*).
2. **Orphaned Backend Router (`server/src/routes/google-leads.routes.ts`)**: Defines `POST /webhook/:tenantId` and `GET /` for the seeded `google-leads` marketplace add-on, but is **never mounted** in `server/src/index.ts` (imported only inside `server/src/tests/phase2-security-p0.test.ts:162`).
3. **Marketplace Pre-Booking / Coming Soon Placeholders (`44` source occurrences)**: `iCloud Mail` (`CMS/src/components/email/email-quick-connect.tsx:781`) and several marketplace add-ons render `Pre-Booking (Coming Soon)` badges and block installation in `server/src/routes/addons.routes.ts:832`.
4. **Dual Navigation Registry Drift**: `CMS/src/nav/registry.ts` (1,971 lines) and `CMS/src/lib/navigation-registry.ts` (2,270 lines) still exist alongside the active Phase 2 sidebars (`hr-sidebar.ts`, `employee-sidebar.ts`, `tenant-sidebar.ts`, `common-apps.ts`), maintaining outdated pre-consolidation route trees.
5. **Validation Coverage Asymmetry**: Out of **397** frontend forms (**5,451** input controls), only **4** `z.object()` Zod schemas exist in `CMS/src/` (and **39** on the backend), leaving the vast majority of forms reliant on ad-hoc state checks or HTML `required` attributes.
6. **Child Table Tenancy Denormalization Gap**: **65** of **448** Prisma models lack a direct `tenantId` column—including sensitive HR/Payroll child tables (`EmployeeSalaryItem`, `SalaryStructureItem`, `TaxDeclarationProof`, `FbpDeclarationItem`, `ExitChecklistItem`, `BankDisbursementItem`, `AssetAssignment`), requiring parent-join enforcement on every mutation.

---

## 5. Automated Test Baseline

| Test Suite | Framework | Test Files | Test Cases (`it`/`test`) | Coverage Focus & Gaps |
| --- | --- | ---: | ---: | --- |
| **Backend (`server/src/tests` & `__tests__`)** | Vitest + Supertest | 71 | 531 | Strong coverage of Calendar, Hybrid Mail, Auth/2FA/PQC, Tenant Onboarding, Phase 0–3 HR/Payroll wiring, and RBAC contracts. Low unit coverage of edge-case statutory tax math (surcharge/marginal relief, state LWF/PT variations, Form 24Q FVU format). |
| **Web Frontend (`CMS/src/tests`)** | Vitest | 10 | 50 | Primarily tests Calendar hydration/ICS sync, page-tabs store, and security flow helpers; near-zero component/form validation test coverage across the 397 UI forms. |
| **Mobile App (`mobile-app/tests`)** | Node `node:test` | 15 | 83 | Covers offline punch queue, auth host resolution, calendar contracts, leave/paydesk formatting, and UX guards. |
| **End-to-End (`tests/e2e`)** | Playwright | 1 | 5 | Single smoke file (`tests/e2e/production-smoke.spec.ts`); lacks multi-role end-to-end browser regression journeys for Candidate-to-Employee, Payroll Run-to-Lock, and Employee Exit-to-F&F. |
| **Total** | — | **97** | **669** | — |
