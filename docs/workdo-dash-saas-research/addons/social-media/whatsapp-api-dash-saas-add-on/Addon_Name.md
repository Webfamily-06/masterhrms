# WhatsApp API — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | WhatsApp API |
| **Full Marketplace Title** | WhatsApp API – Dash SaaS Add-On |
| **SEO Positioning Headline** | WhatsApp API Integration for Workflow Message Automation |
| **Slug / Product ID** | `whatsapp-api-dash-saas-add-on` (WP ID: `3852`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #27 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 156 sales · 4.9/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 September 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/whatsapp-api-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/whatsapp-api-integration-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WhatsAppAPI |
| **Captured Media Assets** | 6 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 24 Sections · 381 Words |

---

## 2. Core Add-On Function

The WhatsApp API Add-On connects WorkDo Dash SaaS directly to Meta's official WhatsApp Business Cloud API so workspace events dispatch automated, real-time WhatsApp notifications without third-party SMS aggregators. By decoupling outbound alerting from email and centralizing per-module event toggles inside System Settings, it accelerates awareness across 21+ operational domains including CRM pipelines, invoicing, CMMS work orders, hospital and school admissions, visitor check-ins, and HRM awards. Its high commercial adoption (156 sales, actively updated through v7.6) makes it the flagship event-notification connector in the Dash SaaS ecosystem.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Meta Business App Owner**
- **HR & Operations Manager**
- **Sales & CRM Representative**
- **External Recipient (Customer, Patient, Parent, Visitor, Vendor)**

### Key Functional Capabilities
- Direct Meta WhatsApp Business Cloud API credential binding using WhatsApp Phone Number ID and Permanent Access Token
- Granular module-scoped notification matrix covering 21 functional domains (General, Account, CRM, HRM, Appointment, CMMS, Contract, Sales, Project, Fix Equipment, Feedback, School-Institute, Cleaning, Machine Repair, Hospital, Notes, Internal Knowledge, Innovation Center, ToDo, Documents, Visitor Management)
- Per-event boolean toggle control for lifecycle triggers such as Lead to Deal Conversion, Sales Invoice Status Updated, Work Order Assigned, New Hospital Appointment, and Update Status Document
- Automated event-listener dispatch triggered synchronously or via queue when underlying ERP records are created or status-transitioned
- Guided external credential onboarding linked to Meta's Permanent Access Token Generation workflow

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `WhatsApp` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins in Meta for Developers where the administrator provisions a WhatsApp Business App, generates a Permanent Access Token, and retrieves the Phone Number ID. Inside WorkDo Dash SaaS under Settings -> System Settings -> WhatsApp API, the admin enters the Phone Number ID and Access Token, then switches individual event toggles on or off across the 21 supported module groups (from General New User and Sales Invoice Status Updated to Hospital Management New Patient and Visitor Management New Visitor). During core operations, whenever an enabled domain event fires (for example, a CRM lead moves stages, a CMMS work order is assigned, or an HRM award is issued), the add-on's event listener resolves the target contact's mobile number, formats the event payload, and dispatches an authenticated HTTPS POST request to Meta's Graph API messages endpoint, delivering an instant WhatsApp alert to the stakeholder's device.

```mermaid
flowchart TD
  A["Admin Configures Meta Business App"] --> B["Enter Phone Number ID and Permanent Token"]
  B --> C["Toggle Event Alerts Across 21 ERP Modules"]
  C --> D["ERP Lifecycle Event Fires in Dash SaaS"]
  D --> E{"Event Toggle Enabled"}
  E -->|"No"| F["Skip Outbound Dispatch"]
  E -->|"Yes"| G["Resolve Recipient Phone and POST Meta Graph API"]
  G --> H["WhatsApp Message Delivered to Stakeholder"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Credential Configuration | Admin enters WhatsApp Phone Number ID and Permanent Access Token in System Settings -> WhatsApp API and saves | Validates non-empty credential fields and persists encrypted or tenant-scoped settings for the active workspace | Displays confirmation toast and unlocks the module-grouped notification toggle panel |
| Event Subscription Management | Admin toggles specific module events (e.g., CRM Lead Moved, Documents Update Status Document, HRM New Award) on or off | Updates per-workspace notification preference flags mapped to internal Laravel/Dash event listeners | Persists toggle state immediately so subsequent ERP transactions honor the updated alert routing rules |
| Cross-Module Record Creation | User creates a record in an integrated module such as New Hospital Appointment, New Visitor, or Work Order Assigned | Event hook inspects workspace WhatsApp API configuration, confirms the specific event toggle is active, and looks up the target user or customer phone number | Constructs the event message payload and calls Meta's Cloud API messages endpoint to notify the recipient on WhatsApp |
| Invoice & Document Status Transition | Staff changes status on a Sales Invoice or Document record | Triggers the Sales Invoice Status Updated or Update Status Document listener and interpolates updated status metadata into the notification body | Sends a real-time status alert to the associated client or document owner without requiring manual follow-up |
| Invalid Token or Missing Phone Handling | An enabled event fires when the Meta Access Token is expired or the target contact lacks a valid E.164 WhatsApp number | Meta Graph API rejects the request with a 401/400 error payload; listener catches the failure to avoid rolling back the parent ERP transaction | Parent record save still succeeds, though delivery silently fails unless logged for administrator review |


---

## 5. Changelog & Version History

- **Published:** 21 September 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : WhatsApp API Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : WhatsAppAPI Updated |
| `v6.3` | May 14th 2025 | Updated | Add-on : WhatsApp API Updated |
| `v2.7` | September 22nd 2023 | Added | Add-on : WhatsApp API Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Approved Meta Template Variable Mapper & Delivery Webhooks**
   Meta Cloud API requires pre-approved HSM templates for business-initiated conversations outside the 24-hour customer service window; build a native Meta Template Sync screen that fetches approved templates, maps ERP merge fields (e.g., employee name, leave dates, invoice total) to positional {{1}}/{{2}} variables, and ingests Meta delivery/read status webhooks into an auditable dispatch log.

2. **[Workflow & Automation] Asynchronous Queue Dispatch with Dead-Letter Retry**
   Decouple Graph API HTTP calls from synchronous ERP create/update transactions using an exponential-backoff job queue with rate-limit throttling (respecting Meta's per-number messaging tier) and a retryable dead-letter queue for failed alerts.

3. **[Security & Compliance] Token Vault Encryption, Expiry Health Check & Opt-In Ledger**
   Encrypt stored Meta Permanent Access Tokens with envelope KMS encryption, add a one-click Test Connection validator that verifies token permissions and phone quality rating, and enforce explicit recipient WhatsApp opt-in consent before firing outbound messages.

4. **[UX & UI] Searchable Event Matrix with Live Message Preview**
   Replace the static 21-section toggle list with a searchable, filterable event-configuration table featuring bulk enable/disable per module, a rendered WhatsApp mobile bubble preview per event, and inline test-send to an admin phone number.

5. **[Master HRMS Integration] Expand HRM Coverage Beyond Awards to Full Employee Lifecycle**
   The documented WhatsApp API HRM group only covers New Award, omitting payroll, attendance, leave, and onboarding; in Master HRMS, connect Meta Cloud API directly to payslip release, leave approval/rejection, shift swap alerts, biometric punch anomalies, and candidate interview reminders with interactive quick-reply buttons.
