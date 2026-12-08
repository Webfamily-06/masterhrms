# Webhook — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Webhook |
| **Full Marketplace Title** | Webhook – Dash SaaS Add-On |
| **SEO Positioning Headline** | Webhook Integration for Custom Event-Driven Integrations |
| **Slug / Product ID** | `webhook-dash-saas-add-on` (WP ID: `3185`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #28 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 154 sales · 4.8/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 26 June 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/webhook-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/webhook-workdo-dash-saas-add-on/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Webhook |
| **Captured Media Assets** | 5 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 44 Sections · 1133 Words |

---

## 2. Core Add-On Function

Provides a generic outbound HTTP callback dispatcher inside WorkDo Dash SaaS so administrators can push real-time JSON/form event payloads to any external API endpoint or custom middleware whenever operational records change across 20+ modules (General, Account, HRM, Recruitment, Taskly, CRM, Sales, LMS, CMMS, WooCommerce, and vertical add-ons). As the flagship integration add-on (154 sales, $69), it decouples internal ERP/HRMS state mutations from downstream consumer systems without requiring platform-specific connectors.

### Primary Roles & Actors
- **System Administrator**
- **Company Workspace Admin**
- **Integration Engineer / DevOps**
- **External API Consumer Service**

### Key Functional Capabilities
- Centralized Webhook registry under Settings > System Settings > Webhook Settings with Add, Edit, and Delete lifecycle management
- Selectable HTTP request verbs supporting GET, PUT, and POST callbacks to arbitrary destination URLs
- Event subscription coverage spanning 22+ module namespaces including General, Account, HRM, Recruitment, Retainer, Training, ZoomMeeting, Taskly, CRM, Contract, Sales, LMS, Appointment, CMMS, Spreadsheet, WooCommerce, Fix Equipment, Portfolio, Agriculture, School-Institute, Cleaning, and Machine Repair
- Real-time synchronous/event-hook payload dispatch on entity creation and key state changes such as Sales Invoice Status Updated, Task Stage Update, Lead/Deal Moved, and Convert To Employee
- Responsive and RTL-ready administrative UI (upgraded in v8.4)

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Taskly` · `Sales` · `Invoice` · `Bill` · `Retainer` · `Contract` · `Webhook` · `Zoom` · `LMS` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins by installing the Webhook Add-On and navigating to Settings > System Settings > Webhook Settings. The administrator clicks Add Webhook, selects a target module event from the categorized dropdown (e.g., HRM > New Award, Recruitment > Convert To Employee, or General > New Sales Invoice), picks an HTTP verb (GET, PUT, or POST), and pastes the destination callback URL. During core operations, whenever any user triggers a subscribed module event—such as converting a recruitment candidate into an employee or moving a CRM deal—the platform's event listener resolves all matching active webhook subscriptions and dispatches the entity payload via HTTP to the external endpoint. External systems ingest the payload in real time to drive downstream provisioning, billing sync, or data warehousing.

```mermaid
flowchart TD
  A["Admin Opens Settings / Webhook Settings"] --> B["Click Add Webhook and Pick Module Event"]
  B --> C["Select HTTP Method GET PUT POST and Destination URL"]
  C --> D["Persist Webhook Subscription in Workspace Config"]
  D --> E["Domain Event Fires in Subscribed Module"]
  E --> F["Webhook Dispatcher Serializes Entity Payload"]
  F --> G["Execute Outbound HTTP Callback to External Endpoint"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Subscription Configuration | Admin submits the Add Webhook modal with selected Add-On event, HTTP method, and target URL | Validates required module selection, HTTP verb (GET/PUT/POST), and URL format before saving the subscription row scoped to the current workspace | Persists the webhook rule, closes the modal, displays a confirmation toast, and renders the new subscription in the Webhook Settings table |
| HR & Recruitment Lifecycle Trigger | HR manager converts a candidate to an employee or publishes a new HRM announcement/holiday/award | Module controller fires the corresponding Laravel event hook, which queries registered webhooks matching the workspace and event key | Sends an outbound HTTP request containing the newly created employee/award metadata to every registered endpoint URL |
| Financial & CRM Status Mutation | User updates a Sales Invoice status, records a Retainer Payment, or moves a Lead/Deal stage | Event observer packages updated entity attributes and invokes the HTTP client using the configured method | External ERP, accounting ledger, or notification service receives the live status transition payload without polling |
| Vertical Module Dispatch | Operational user creates a CMMS work order, School admission, Cleaning booking, or Machine Repair request | Cross-module listener matches vertical add-on event identifier and executes outbound callback | Downstream field-service or institutional systems stay synchronized with newly logged operational records |
| Subscription Maintenance | Admin edits the callback URL/method or deletes an obsolete webhook entry | Updates or removes the subscription record in system settings storage | Subsequent domain events immediately route to the updated endpoint or stop dispatching altogether |


---

## 5. Changelog & Version History

- **Published:** 26 June 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Webhook Add-on : Webhook Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Webhook Updated |
| `v1.4` | Jul 11th 2023 | Added | Add-on : Webhook Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Add HMAC-SHA256 Payload Signing and Secret Rotation**
   Current configuration only accepts a bare callback URL with no cryptographic verification. Add per-webhook signing secrets that emit X-MasterHRMS-Signature and X-MasterHRMS-Timestamp headers, plus SSRF egress filtering blocking RFC1918/metadata IPs.

2. **[Architecture & API] Move Dispatch to Async Queue with Exponential Backoff & Dead-Letter Replay**
   Synchronous HTTP calls inside request controllers risk slowing UI saves or losing events on downstream 5xx timeouts. Route all webhook deliveries through a background queue worker with idempotency keys, configurable exponential retry, and a Delivery Logs screen with one-click replay.

3. **[UX & UI] Provide Interactive Test-Ping and Custom Header/Payload Mapping**
   Enhance the Add Webhook modal with a Send Test Event button showing live HTTP status/latency/response body, custom Authorization header inputs, and a JSON field filter so admins can redact sensitive PII before transmission.

4. **[Master HRMS Integration] Expose Fine-Grained Employee Lifecycle Events Beyond Awards and Announcements**
   WorkDo's HRM webhook catalog omits payroll run completion, leave approval, attendance anomalies, offboarding/termination, and compensation changes. Master HRMS should publish a versioned canonical HR event schema (v1/employee.hired, v1/payroll.finalized, v1/leave.approved) for automated IT/SSO and benefits provisioning.
