# n8n — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | n8n |
| **Full Marketplace Title** | n8n – Dash SaaS Add-On |
| **SEO Positioning Headline** | n8n Integration for Open-Source Automation Workflows |
| **Slug / Product ID** | `n8n-dash-saas-add-on` (WP ID: `24749`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #128 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 35 sales · 5/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 July 2025 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/n8n-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/n8n-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=n8n |
| **Captured Media Assets** | 6 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 49 Sections · 1802 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to self-hosted or cloud n8n open-source workflow automation instances via flexible HTTP webhooks across 19+ module categories including General, Account, HRM, Recruitment, Lead/CRM, Taskly, Sales, CMMS, Visitor Management, FixEquipment, WooCommerce, and Feedback. Priced at $39 (35 sales), it appeals to engineering-forward organizations seeking data-sovereign, self-hosted automation with broader HTTP verb flexibility (GET, HEAD, POST, PUT, PATCH) than WorkDo's older connectors.

### Primary Roles & Actors
- **Automation / Integration Engineer**
- **Company Workspace Admin**
- **IT Operations / DevOps Manager**
- **HR & Recruitment Ops Lead**

### Key Functional Capabilities
- Centralized System Settings > n8n Integration screen with Add n8n, Edit, and Delete management
- Expanded HTTP method support offering GET, HEAD, POST, PUT, and PATCH requests to match any n8n Webhook node configuration
- Real-time event push transmitting structured entity fields (e.g., user name, email, mobile number on user creation) immediately on trigger execution
- Broad categorized trigger coverage across General, Account, Appointment, CMMS, Contract, HRM, Lead, Recruitment, Retainer, Sales, Taskly, Training, ZoomMeeting, Portfolio, Spreadsheet, FixEquipment, Visitor Management, WooCommerce, and Feedback
- Zero manual export/import workflow connecting internal ERP events into custom n8n branching, transformation, and AI-agent pipelines

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Taskly` · `Sales` · `Invoice` · `Bill` · `Retainer` · `Contract` · `Workspace` · `Super Admin` · `Webhook` · `Workflow` · `Zoom` · `LMS` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins inside the customer's n8n workspace by adding a Webhook trigger node, selecting the expected HTTP method, and copying the generated production or test webhook URL. In WorkDo Dash SaaS, the admin opens System Settings > n8n Integration, clicks Add n8n, picks a categorized module event (for example General > New User, Visitor Management > New Visitor, or Recruitment > Convert To Employee), selects one of five HTTP methods (GET, HEAD, POST, PUT, or PATCH), and pastes the n8n URL. During runtime, whenever a matching event occurs (such as registering a new user), WorkDo immediately fires the webhook carrying captured attributes (name, email, phone, etc.) directly into the n8n workflow for downstream routing, database writes, or third-party API orchestration.

```mermaid
flowchart TD
  A["Create Webhook Node in n8n Workflow"] --> B["Copy n8n Webhook URL and Method"]
  B --> C["Open WorkDo System Settings / n8n Integration"]
  C --> D["Click Add n8n Pick Event and Verb GET HEAD POST PUT PATCH"]
  D --> E["Module Activity Triggers Configured Event"]
  E --> F["Push Relevant Entity Fields to n8n Webhook"]
  F --> G["n8n Executes Branching Logic and External API Nodes"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| n8n Webhook Binding | Admin clicks Add n8n, selects module event, chooses HTTP verb (GET/HEAD/POST/PUT/PATCH), pastes n8n URL, and saves | Validates required fields and stores the webhook target in the n8n integration configuration table | Renders the active n8n trigger in the settings table ready to intercept live module events |
| User Registration & HR Event Push | New user is created or candidate is converted to employee in Recruitment | Event listener extracts relevant fields (name, email, mobile number, role) and sends the configured HTTP request to n8n | n8n Webhook node wakes immediately with structured JSON payload ready for onboarding automation |
| Facility, Visitor & Asset Event Push | Reception logs a New Visitor or ops team records a FixEquipment Audit or CMMS Work Order Request | Matches vertical event key and dispatches real-time HTTP call to the registered n8n endpoint | n8n executes downstream notifications (e.g., host Slack ping, badge print API, or asset maintenance ticket) |
| Feedback & CRM Pipeline Push | Lead converts to Deal or customer submits a New Feedback Rating | Serializes lead/deal/rating attributes and pushes payload via configured HTTP method | n8n triggers lead-enrichment sequences, CRM scoring models, or low-rating escalation alerts |
| Webhook Lifecycle Editing | Admin swaps an n8n test URL (`/webhook-test/...`) to a production URL (`/webhook/...`) or deletes a hook | Updates or removes the endpoint record in System Settings | Live events route seamlessly to the production n8n execution endpoint without workflow downtime |


---

## 5. Changelog & Version History

- **Published:** 17 July 2025 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : n8n Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : n8n Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Support n8n Header Auth, Basic Auth, and JWT Bearer Credentials**
   Self-hosted n8n Webhook nodes natively support Header Auth, Basic Auth, and JWT validation, yet WorkDo only sends unauthenticated requests. Add encrypted credential headers per n8n trigger so public n8n webhook URLs cannot be spoofed.

2. **[UX & UI] Add Dual Test/Production URL Support and One-Click Schema Capture**
   n8n separates `/webhook-test/` (listen-once development URLs) from `/webhook/` (active production URLs). Support storing both URLs with a Send Test Event trigger so developers can map node expressions cleanly without editing production URLs.

3. **[Architecture & API] Publish an Official Master HRMS n8n Community Node Package**
   Instead of forcing teams to wire manual HTTP Request nodes back into the HRMS, ship an npm package (`n8n-nodes-masterhrms`) with native Trigger nodes (automatic webhook registration) and Action nodes (Get Employee, Approve Leave, Fetch Payroll Summary, Upsert Candidate) using scoped API keys.

4. **[Master HRMS Integration] Enable Bidirectional AI-Agent HR Automations via n8n Tool Workflows**
   Because n8n excels at self-hosted LLM/AI agent orchestration, expose secure callback endpoints in Master HRMS so an n8n workflow triggered by a new job application can run resume scoring, write structured fit scores back to the ATS, and schedule interviews automatically.
