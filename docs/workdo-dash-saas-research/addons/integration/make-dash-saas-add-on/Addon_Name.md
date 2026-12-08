# Make — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Make |
| **Full Marketplace Title** | Make – Dash SaaS Add-On |
| **SEO Positioning Headline** | Make Integration for Advanced Workflow Scenario Building |
| **Slug / Product ID** | `make-dash-saas-add-on` (WP ID: `20088`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #245 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 9 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 23 January 2025 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/make-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/make-integration-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Make |
| **Captured Media Assets** | 7 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 50 Sections · 1195 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS with Make.com (formerly Integromat) to trigger visual multi-step automation scenarios in real time across 79+ supported company Add-Ons as well as platform-level Super Admin events (Create User, New Subscriber). Priced at $39 (9 sales), it distinguishes itself from WorkDo's older webhook add-ons through explicit Super Admin vs Company role-scoped event catalogs and per-webhook Active/Inactive toggle switches.

### Primary Roles & Actors
- **SaaS Platform Super Admin**
- **Company Workspace Admin**
- **Business Process Automation Specialist**
- **External Make.com Scenario Owner**

### Key Functional Capabilities
- Dual-tier role architecture: Super Admin login configures SaaS platform triggers (e.g., Create User, New Subscriber), while Company login accesses 79+ business Add-Ons
- System Settings > Make Integration registry supporting Create (Add Make), Update, Delete, and instant Active/Inactive status toggle per webhook without deleting configuration
- Configurable HTTP request methods (GET, POST, PUT) targeting Make.com Custom Webhook trigger URLs
- Comprehensive event trigger coverage across General, Account, Appointment, CMMS, Contract, HRM, Lead, Recruitment, Retainer, Sales, Taskly, Training, Zoom Meeting, Portfolio, Spreadsheet, Fix Equipment, Visitor Management, WooCommerce, and vertical modules
- Real-time payload transmission pushing full entity attributes (e.g., name, email, role on Create User) straight into live Make.com scenarios

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Taskly` · `Sales` · `Invoice` · `Bill` · `Retainer` · `Contract` · `Super Admin` · `Webhook` · `Workflow` · `Zoom` · `LMS` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup starts in Make.com by creating a Scenario with a Custom Webhook module and copying the generated Make webhook URL. Inside WorkDo Dash SaaS, either a Super Admin (for platform-level events like Create User or New Subscriber) or a Company Admin (for 79+ operational modules) navigates to Settings > Make Integration, clicks Create / Add Make, chooses the target module action, selects GET, POST, or PUT, and pastes the Make webhook URL. The saved record appears in the Make Integration table displaying Action, Module Name, Method, and an Active/Inactive Status toggle. Whenever an enabled event occurs—such as creating a new user via the Create User pop-up—WorkDo immediately transmits the created entity details to Make.com, where the scenario parses the payload and orchestrates downstream external APIs, routers, and data stores.

```mermaid
flowchart TD
  A["Create Custom Webhook Module in Make.com Scenario"] --> B{"Login Scope in WorkDo Dash SaaS"}
  B -->|"Super Admin"| C["Select Platform Event e.g. Create User or New Subscriber"]
  B -->|"Company Admin"| D["Select From 79+ Business Module Events"]
  C --> E["Set Method GET POST PUT Paste Make URL and Activate Toggle"]
  D --> E
  E --> F["Business Action Executes in WorkDo Module"]
  F --> G["Transmit Entity Payload to Make.com Scenario"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Role-Scoped Event Catalog Load | Super Admin or Company Admin clicks Add Make / Create on Make Integration settings | Checks authenticated user role and populates the module/action dropdown with either Super Admin SaaS events or the 79+ Company Add-On triggers | Displays the context-appropriate trigger list with HTTP Method (GET/POST/PUT) and Webhook URL inputs |
| Webhook Activation Toggle | Admin flips the Status toggle switch (Active/Inactive) on an existing Make integration row | Updates the boolean `is_active` flag in database without altering stored URL or method settings | Immediately pauses or resumes event forwarding to Make.com while updating the status badge in the table |
| Real-Time Event Execution (e.g., Create User) | Admin submits the Create User modal with name, email, role, and password while a Create User Make webhook is Active | User creation listener detects active Make hook and dispatches a POST payload containing the created user fields to the Make URL | Make.com Custom Webhook receives the live JSON response instantly, kicking off downstream Make scenario modules |
| Operational & Vertical Module Trigger | Staff creates a Visitor record, converts a Recruitment candidate to employee, logs a Fix Equipment audit, or updates a Sales Invoice | Resolves active workspace Make webhooks for that action and executes the configured HTTP call | Synchronizes live ERP records into Make scenarios for multi-step transformations and third-party app updates |


---

## 5. Changelog & Version History

- **Published:** 23 January 2025 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Make Updated |
| `v5.8` | January 28th 2025 | Added | Add-on : Make Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Strip Credentials from User Events and Add Make Webhook API-Key Header Support**
   The doc example explicitly creates a user with password and forwards user details to Make—ensure sensitive attributes (password hashes, tokens, payroll bank fields) are strictly allowlist-filtered out of payloads, and allow configuring Make's `x-make-apikey` header for authenticated webhook verification.

2. **[Architecture & API] Deliver a Native Make.com Custom App with Instant Triggers and Bidirectional RPC Actions**
   Using raw Custom Webhooks requires manual JSON schema redetermination in Make whenever fields change. Publish an official Master HRMS Make App using Make's IML specification with Instant Triggers (auto-registered webhooks) and Action modules (Create Employee, Update Leave Status, Upload Document).

3. **[Workflow & Automation] Add Conditional Payload Filters Before Dispatching to Conserve Make Operations**
   Make.com bills per scenario operation; firing webhooks on every trivial update wastes customer quota. Let admins attach lightweight conditions directly in Master HRMS (e.g., only fire when `department == Engineering` or `invoice_total > 1000`).

4. **[Master HRMS Integration] Leverage Super Admin Scope for Automated Multi-Tenant SaaS Onboarding Orchestration**
   Extend the Super Admin Make hook (`New Subscriber`, `Create User`) in Master HRMS SaaS deployments to automate tenant billing CRM syncing, customer success welcome sequences, and automated onboarding workspace provisioning.
