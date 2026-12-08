# ROADMAP.md — Master HRMS 8-Phase Implementation Roadmap (From 328 WorkDo Add-Ons Research)

> **Spec Reference:** `.gsd/SPEC.md` (`Status: FINALIZED`)
> **Research Reference:** `docs/workdo-dash-saas-research/README.md` & `ADDONS_MASTER_LIST.md`
> **Architecture Strategy:** Unified Both Backend & Marketplace UI (consolidating 328 fragmented WorkDo SKUs into **18 Cohesive Enterprise Suites** across 8 executable phases).

---

## Program Architecture Overview

```mermaid
flowchart TD
  P1["Phase 1: Platform Foundation, Unified Suite Registry & Security Hardening"]
  P2["Phase 2: Core HR, Talent, Performance, Biometric & Strategy Suites"]
  P3["Phase 3: Finance, Double Entry, Commercial & Unified Payment Orchestrator"]
  P4["Phase 4: Operations, Workflow DAG Studio, Forms, Calendar & Projects Suite"]
  P5["Phase 5: Omnichannel Messaging, Knowledge/Cloud Drive & Zero-Trust SSO"]
  P6["Phase 6: Unified Expo Mobile Super-App"]
  P7["Phase 7: Tier-1 Industrial Vertical Suites (Hospital, School, Hotel, Property, Fleet, Construction, Legal, Spa)"]
  P8["Phase 8: Composable Vertical Pack Builder (Long-Tail Verticals)"]

  P1 --> P2
  P1 --> P3
  P1 --> P4
  P1 --> P5
  P2 --> P6
  P4 --> P6
  P2 --> P7
  P3 --> P7
  P4 --> P7
  P7 --> P8
```

---

## Consolidated Unified Enterprise Suites Map (328 WorkDo Add-Ons → 18 Master HRMS Suites)

| # | Master HRMS Unified Suite | Target Phase | Consolidated WorkDo Add-Ons Covered |
| --- | --- | :---: | --- |
| 1 | **Platform Foundation & Marketplace Hub** | Phase 1 | Unified Catalog, Entitlements, Dynamic Role-Based Shell, Managed Cron/Queue, Encrypted Vault |
| 2 | **Unified Tenant AI Studio** | Phase 1 | `AI Business Advisor`, `AI Assistant`, `AI Document`, `AI Image` (4 → 1) |
| 3 | **Talent Acquisition & Onboarding Suite** | Phase 2 | `Recruitment`, `Job Search`, `Resume Builder` (3 → 1) |
| 4 | **Performance, OKR & Gamification Suite** | Phase 2 | `Performance`, `Performance Indicator` (XP/Points), `OKR` (2+ → 1) |
| 5 | **Workforce Time, Biometric & Rotas Suite** | Phase 2 | `Biometric Attendance`, `Rotas`, `Time Tracker`, `Timesheet`, `Team Workload` (5 → 1) |
| 6 | **Corporate Learning & LMS Suite** | Phase 2 | `Training`, `LMS`, `Exam`, `Digital Certificate` (4 → 1) |
| 7 | **Executive Strategy Studio** | Phase 2 | `Planning`, `Business Plan`, `Marketing Plan`, `Business Model`, `SWOT`, `McKinsey 7-S`, `PESTEL`, `PEST`, `Porter's Five Forces` (9 → 1) |
| 8 | **Double Entry Accounting & Tax Suite** | Phase 3 | `Double Entry`, `Budget Planner`, `Financial Goal`, `Petty Cash`, `Assets`, `Asset Borrow & Rent`, `ZATCA`, `E-Invoice (EU)`, `Plaid`, `QuickBooks`, `Xero`, `Sage`, `Smart Reports`, `Smart Dashboard` (14 → 1) |
| 9 | **Commercial Sales, Contracts & Commerce Suite** | Phase 3 | `Sales`, `Sales Agent`, `Commission`, `Quotation`, `Contract`, `Contract Template`, `Retainer`, `Recurring Invoice/Bill`, `Inventory`, `Procurement`, `WooCommerce`, `Shopify Sync`, `vCard`, `Facilities`, `Restaurant Menu`, `Newsletter`, `Feedback`, `Mailchimp`, `Find Google Leads`, `SalesForce` (20 → 1) |
| 10 | **Unified Payment & Disbursement Orchestrator** | Phase 3 | **All 60 WorkDo Payment Gateways** (India, MENA/GCC, Africa, SEA, Europe/NA, LATAM, Crypto) + Payroll Disbursement Rails (60 → 1) |
| 11 | **Workflow Automation & Event DAG Studio** | Phase 4 | `Workflow Automation`, `Webhook`, `Zapier`, `n8n`, `Pabbly Connect`, `Make`, `Custom Field`, `Form Builder`, `Requests`, `Side Menu Builder`, `Signature`, `Reminder`, `Custom Alert`, `Notice Board`, `Suggestion Box`, `Notes`, `RoadMap Central`, `Warranty`, `API` (19 → 1) |
| 12 | **Projects Workspace Suite** | Phase 4 | `.gsd/phases/projects-addon/RESEARCH.md` 7-Tab Workspace + `Project Template` + `Jira` / `Asana` / `Trello` / `Microsoft To Do` connectors (6 → 1) |
| 13 | **Calendar, Bookings & Conferencing Suite** | Phase 4 | `Calendar`, `Google Calendar`, `Outlook Calendar`, `Appointment`, `Bookings`, `Meeting Hub`, `Zoom`, `Google Meet`, `Jitsi`, `Zoho Meeting`, `Livestorm`, `Whereby` (12 → 1) |
| 14 | **Omnichannel Messaging, Inbox & Helpdesk Suite** | Phase 5 | **9 SMS Gateways** (`SMS`, `Bulk SMS`, `Twilio`, `Vonage`, `Plivo`, `MSG91`, `Fast2SMS`, `ClickSend`, `Sinch`, `Telesign`, `Zita`, `Africa's Talking`) + **9 Alert/Chat Connectors** (`WhatsApp API/Twilio/Chat/Messenger/Whatsender`, `Telegram`, `Slack`, `Discord`, `Rocket.Chat`, `Zulip`, `Instagram/Facebook Chat & Post`, `YouTube`, `Social Media Analytics`, `HubSpot`, `Pipedrive`, `WHMCS`, `IndiaMART`, `Sendinblue`) + `EMail Box`, `Outlook Mail`, `Call Hub`, `Tawk.to`, `WizzChat`, `Support Ticket`, `Zendesk` (43+ → 1) |
| 15 | **Content, Knowledge & Cloud Storage Suite** | Phase 5 | `Documents`, `Document Template`, `File Sharing`, `Internal Knowledge (KB)`, `Spreadsheet`, `Video Hub`, `Innovation Center`, `Portfolio`, `Diagram`, `Business Process Mapping`, `Google Forms`, `Google Wallet`, `Google Analytics`, `Movie & TV Studio` + **Cloud Storage OAuth Connectors** (`Google Drive`, `OneDrive`, `Dropbox`, `Box`, `Google Docs`, `Google Sheets`, `Google Slides`, `OneNote`) (22 → 1) |
| 16 | **Zero-Trust Security, SSO & Backup Suite** | Phase 1 & 5 | `Backup & Restore`, `Activity Log`, `Google Authentication` (2FA), `Google Captcha`/Turnstile + **All 9 OAuth Sign-In Providers** (`Google`, `Microsoft`, `Outlook`, `LinkedIn`, `Facebook`, `Twitter`, `GitHub`, `Slack`, `Bitbucket`) (13 → 1) |
| 17 | **Unified Mobile Super-App** | Phase 6 | `Attendance App`, `Project Management App`, `Sales App`, `Lead Management App`, `Support Ticket App` + ESS/Approvals (5 → 1 Expo App) |
| 18 | **Enterprise Industrial Verticals + Vertical Pack Engine** | Phase 7 & 8 | Tier-1 Dedicated Suites (**Healthcare/Hospital**, **Education/School**, **Hotel**, **Property**, **Beauty Spa**, **Fleet/Garage**, **Logistics/Courier**, **Construction**, **Legal**) + Composable Pack Engine for remaining ~70 verticals (93 → 9 Tier-1 + 1 Engine) |

---

## Detailed Phase Breakdown

### Phase 1: Platform Foundation, Unified Suite Registry & Security Hardening *(ACTIVE — Planned in `.gsd/phases/1/`)*
- **Goal:** Establish the secure, unified backend and Marketplace foundation so every subsequent phase plugs cleanly into encrypted secrets, SSRF-safe egress, encrypted backups, managed scheduling, grouped suite navigation, and a shared AI Gateway.
- **Wave Structure:**
  - **Wave 1 (Parallel Foundation):**
    - `01-PLAN.md` — Unified Encrypted Credential Vault, SSRF Egress Guard & Widget HTML Sanitizer (TDD)
    - `02-PLAN.md` — Encrypted Private Tenant Backup & Presigned S3/R2 Restore Hardening
    - `03-PLAN.md` — DB-Backed Managed Async Job Scheduler (`ScheduledJobRun`) & Cron API
  - **Wave 2 (Depends on Wave 1):**
    - `04-PLAN.md` — Unified Enterprise Suite Catalog, Navigation Consolidation & Marketplace UI Refresh
    - `05-PLAN.md` — Unified Tenant AI Gateway (Advisor + Assistant + Document + Image + PII Redaction) & Managed Scheduler UI (`/cronjob`)
- **Verification Gate:** `npm run typecheck:all`, `npm run test:server`, `npm run validate:routes`, `npm run validate:schema-encoding`, plus automated Vitest proof for Vault/SSRF/Backup/Scheduler/AI Gateway.

### Phase 2: Core HR, Talent, Performance, Biometric & Strategy Suites
- **Goal:** Upgrade Master HRMS's flagship People & Strategy modules to exceed all 20 WorkDo HR Add-Ons (Recruitment Career Portal + Tracking ID + Buddy Onboarding + Headcount gate; Performance + Gamified XP Indicator; Biometric ADMS + ZKTeco + Rotas + Time Tracker + Workload; Training-to-LMS bridge; consolidated Strategy Studio replacing 9 redundant Planning SKUs).
- **Depends On:** Phase 1.

### Phase 3: Finance, Double Entry, Commercial & Unified Payment Orchestrator
- **Goal:** Deliver complete Double Entry Accounting (COA, Journal Entries, Trial Balance, Balance Sheet, P&L with running balances), Petty Cash, Asset Borrow & Rent, Quotation -> Contract/Template -> Retainer -> Recurring Invoice pipeline, ZATCA Phase-2 UBL XML & EU E-Invoice validation, webhook-driven WooCommerce/Shopify/Plaid/QuickBooks/Xero/Sage sync, and the **Unified Payment & Disbursement Orchestrator** consolidating all 60 regional payment gateways behind one PCI-safe adapter registry.
- **Depends On:** Phase 1 (Credential Vault, SSRF Guard, Managed Scheduler).

### Phase 4: Operations, Workflow DAG Studio, Forms, Calendar & Projects Suite
- **Goal:** Launch the Visual DAG Workflow & iPaaS Automation Studio, unified Form Builder + Requests + Custom Fields + Cryptographic E-Signature engine, Calendar 2-way sync + Bookings + abstract Video Conferencing Hub, and the full 7-Tab Projects Workspace Add-on (`.gsd/phases/projects-addon/RESEARCH.md`).
- **Depends On:** Phase 1.

### Phase 5: Omnichannel Messaging, Knowledge/Cloud Drive & Zero-Trust SSO
- **Goal:** Consolidate all SMS/WhatsApp/Telegram/Slack/Discord/Meta/Email/Helpdesk/Zendesk channels into a single **Omnichannel Messaging Broker & Unified Inbox**, build the **Unified Cloud Storage OAuth Vault** (Google Drive, OneDrive, Dropbox, Box) + Knowledge Base/Video Hub/BPM suite, and ship the **Zero-Trust SSO Hub** (9 OIDC/OAuth providers + TOTP 2FA + Scoped Public API Portal + append-only Activity Log).
- **Depends On:** Phase 1 (Credential Vault, SSRF Guard, HTML Sanitizer).

### Phase 6: Unified Expo Mobile Super-App
- **Goal:** Consolidate all 5 WorkDo mobile app flows (Attendance with geo/biometric check-in, Projects, Sales, Leads, Support Tickets) plus Employee Self-Service, Payslips, Leave/Workflow Approvals, and Push Notifications into `mobile-app/` with dynamic tenant RBAC module loading (eliminating manual white-label source compilation).
- **Depends On:** Phase 2, Phase 4.

### Phase 7: Tier-1 Industrial Vertical Suites
- **Goal:** Deliver 4 vertical packs anchored directly on Master HRMS Employee, Shift, Payroll, Booking, Inventory, and Accounting engines:
  - **7A Healthcare:** Hospital Management + Pharmacy + Lab + Radiology + Blood Bank
  - **7B Education:** School/Institute + Exam + Scholarship + Library
  - **7C Hospitality, Property & Wellness:** Hotel Rooms + Property/Lease + Beauty Spa (with Gift Cards) + Coworking
  - **7D Fleet, Logistics, Construction & Legal:** Fleet/Garage/Vehicle Booking + Courier/Freight + Construction Projects + Legal Case Management
- **Depends On:** Phase 2, Phase 3, Phase 4.

### Phase 8: Composable Vertical Pack Builder (Long-Tail Industry Engine)
- **Goal:** Build a declarative Vertical Pack Engine (custom entities + state machine + storefront/QR booking template + accounting/HRM bindings) enabling rapid activation of the remaining ~70 specialized WorkDo verticals without duplicating codebase modules.
- **Depends On:** Phase 4, Phase 7.
