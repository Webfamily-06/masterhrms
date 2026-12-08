# Plivo SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Plivo SMS |
| **Full Marketplace Title** | Plivo SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Plivo SMS Gateway Integration for Voice and Messaging |
| **Slug / Product ID** | `plivo-sms-dash-saas-add-on` (WP ID: `21113`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #303 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 4 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 10 March 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/plivo-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/plivo-sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PlivoSMS |
| **Captured Media Assets** | 5 Product Images · 1 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 499 Words |

---

## 2. Core Add-On Function

Integrates Plivo's enterprise cloud communications SMS gateway into WorkDo Dash SaaS via Plivo Auth ID, Auth Token, and a provisioned Plivo Sender Number (or country-supported Alphanumeric Sender ID), delivering real-time automated SMS notifications across HRM, Accounting, CRM, Projects, Sales, Contracts, Zoom, and Appointments. Priced at $39 (4 sales, updated April 2026 in v7.4), it equips cost-conscious global teams with direct carrier-grade SMS alerts.

### Primary Roles & Actors
- **Company Workspace Admin**
- **IT / Telecom Configuration Owner**
- **Department Manager (HR, CRM, Projects)**
- **Employees & Customers (SMS Recipients)**

### Key Functional Capabilities
- System Settings > Plivo SMS setup capturing three explicit credentials: Plivo Auth ID, Plivo Auth Token, and Plivo Sender Number
- Flexible sender identity supporting either a purchased Plivo phone number (`Phone Numbers > Buy Numbers`) or a country-dependent Alphanumeric Sender ID
- User phone-number prerequisite enforced at user creation to receive automated SMS alerts
- Granular per-Add-On notification enablement covering General, Accounting, HRM, CRM, Appointment, Project, Sales, Contract, Fleet, CMMS, and Zoom modules
- Real-time offline-friendly alerts for task assignments, reminders, confirmations, and project updates

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins in the Plivo Console (`console.plivo.com`), where the administrator creates and verifies a Plivo account, copies their Auth ID and Auth Token from the dashboard, and either buys a Plivo phone number or registers a country-compliant Alphanumeric Sender ID. Inside WorkDo Dash SaaS, they verify that target users have phone numbers entered during user creation, then navigate to Settings > System Settings > Plivo SMS, paste the Plivo Auth ID, Auth Token, and Sender Number, and select which Add-On events should emit SMS notifications. Whenever an enabled event fires across HRM, Projects, CRM, Accounting, or Appointments, Dash SaaS submits an outbound SMS request to Plivo's Messaging API using the configured sender identity, delivering instant alerts to the recipient's mobile handset.

```mermaid
flowchart TD
  A["Provision Plivo Account Auth ID Token and Sender Number"] --> B["Confirm User Phone Numbers Recorded on Profiles"]
  B --> C["Save Plivo Credentials in System Settings / Plivo SMS"]
  C --> D["Enable Target Module Notification Toggles"]
  D --> E["Domain Event Triggers in HRM CRM Accounting or Projects"]
  E --> F["Call Plivo Messaging API with Configured Sender ID"]
  F --> G["Deliver Real-Time SMS Alert to Recipient Mobile"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Plivo Console Credential Binding | Admin enters Plivo Auth ID, Plivo Auth Token, and Plivo Sender Number (or Alphanumeric ID) in System Settings > Plivo SMS and saves | Stores HTTP Basic credentials (`Auth ID:Auth Token`) and sender `src` identifier for workspace SMS transport | Activates Plivo SMS routing and persists configuration in workspace settings |
| Per-Module Event Toggle Configuration | Admin selects specific Add-On notification switches (e.g., new task alerts, deadline reminders, appointment confirmations) | Saves boolean notification flags determining which domain listeners invoke the Plivo client | Enforces selective SMS delivery so only high-priority updates consume Plivo messaging credits |
| Automated Event-Driven SMS Dispatch | Toggled operational event fires (e.g., project update, contract creation, HR alert) | Resolves recipient user's phone number (`dst`), pairs it with configured `src` Sender Number, and calls Plivo `/v1/Account/{auth_id}/Message/` | Delivers SMS via Plivo's carrier network directly to the user's phone even when logged out |
| Sender ID / Carrier Compliance Rejection | Admin configures an Alphanumeric Sender ID for a destination country that prohibits alphanumeric senders (such as US/Canada without 10DLC) | Plivo API returns an HTTP 400/403 carrier compliance error during message dispatch | Message fails silently unless logged; primary ERP transaction still commits |


---

## 5. Changelog & Version History

- **Published:** 10 March 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Plivo SMS Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Plivo SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Plivo Powerpacks and Signed Callback Webhooks for Delivery & Cost Auditing**
   Hardcoding a single `Plivo Sender Number` fails for multi-country workforces (e.g., US requires 10DLC/Toll-Free while UK/India use Alphanumeric/DLT). Support Plivo Powerpack UUIDs for automatic geo-matched local sender selection and ingest Plivo `url` status callbacks (`queued`, `sent`, `delivered`, `undelivered`, `total_amount`) into a workspace SMS billing ledger.

2. **[UX & UI] Add Credential Health Check (Account Balance & Number Fetch) Inside Settings**
   Immediately upon pasting Auth ID and Auth Token, call Plivo's Account and Numbers APIs to verify credentials, display current Plivo cash credits, and auto-populate a dropdown of owned Plivo phone numbers—preventing typos in the Sender Number field.

3. **[Security & Compliance] Implement Plivo Signature v3 Verification on Callbacks and Mask Auth Tokens in UI**
   Mask the stored Plivo Auth Token after save (showing only last 4 chars), encrypt it at rest in the database, and verify `X-Plivo-Signature-V3` headers on any incoming delivery receipt or two-way reply webhooks.

4. **[Master HRMS Integration] Enable Two-Way Plivo SMS Replies for Employee Shift Acceptance and Leave Confirmation**
   Because Plivo purchased phone numbers natively support inbound SMS webhooks, let Master HRMS employees reply `YES`/`NO` via SMS to accept open shift swaps or acknowledge emergency safety check-ins without needing smartphone data connectivity.
