# Newsletter — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Newsletter |
| **Full Marketplace Title** | Newsletter – Dash SaaS Add-On |
| **SEO Positioning Headline** | Newsletter Management Software for Subscriber Mailings |
| **Slug / Product ID** | `newsletter-dash-saas-add-on` (WP ID: `3674`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #56 of 328 |
| **Price** | $19 |
| **Sales & Rating** | 98 sales · 5/5 (6 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/newsletter-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/newsletter-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Newsletter |
| **Captured Media Assets** | 6 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 31 Sections · 551 Words |

---

## 2. Core Add-On Function

The Newsletter Add-On provides an internal cross-module broadcast and email campaign engine inside WorkDo Dash SaaS, enabling teams to target audiences dynamically pulled from 20+ installed add-ons (including HRM, CRM, Accounting, Sales, Recruitment, Contracts, Retainers, and vertical modules) from a single Send Mail composer. With workspace-scoped execution and a centralized delivery History log, it streamlines customer, vendor, candidate, and employee communications without exporting CSV contact lists.

### Primary Roles & Actors
- **Marketing & Communications Coordinator**
- **HR Internal Communications Lead**
- **Sales Operations Specialist**
- **Customer Success Manager**

### Key Functional Capabilities
- Two-screen operational design centered on Send Mail (composer & audience targeting) and History (sent campaign audit and delivery tracking)
- Dynamic module and sub-module audience selector spanning 20+ WorkDo modules—General (Sales Invoice, Proposal, Purchase), Accounting (Customer, Vendor), HRM (Employee, Leave, Award, Transfer), CRM (Lead, Deal), Recruitment (Interview Schedule, Job Application), Sales (Account, Contact, Sales Order, Meeting), Contract, Retainer, Assets, Commission, Zoom, Fleet, School, Childcare, Tour, Parking, Spa, Waste, and Cleaning
- Flexible recipient selection supporting predefined module-derived audience lists as well as manual recipient targeting
- Rich text content formatting with subject lines and flexible module-contextual field data
- Delivery status History log recording sent campaigns, delivery success vs failure status, creator/workspace provenance, and recipient send counts

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Sales` · `Invoice` · `Bill` · `Retainer` · `Contract` · `Zoom` · `Assets` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Once installed and enabled, Newsletter appears in the left sidebar with two tabs: Send Mail and History. To launch a broadcast, a user opens Send Mail, selects a target Module (e.g., HRM, Accounting, CRM, Sales, Recruitment) and specific Sub-Module (e.g., Employee, Customer, Lead, Job Application) to dynamically resolve the intended audience, enters an Email Subject, and composes rich formatted content directly in the editor. Submitting the form dispatches the newsletter without leaving the workspace, binding it to the current workspace and creator. Afterward, teams monitor the History page to audit every past campaign, verify successful delivery counts, and spot failed sends requiring follow-up action.

```mermaid
flowchart TD
  A["Open Newsletter Add-On"] --> B["Navigate to Send Mail Composer"]
  B --> C["Select Target Module and Sub-Module Audience"]
  C --> D["Compose Email Subject and Rich Content"]
  D --> E["Dispatch Newsletter via System Mailer"]
  E --> F["Log Campaign Metadata and Delivery Status"]
  F --> G["Audit Sent vs Failed Statuses in History Tab"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Cascading Module Audience Resolution | User selects a Module (e.g., HRM or Accounting) and Sub-Module (e.g., Employee or Customer) on Send Mail | Queries active email addresses and contextual fields from the selected module's tenant records | Populates the dynamic recipient scope and available module field options inside the composer |
| Campaign Dispatch | User submits Subject and formatted email content on Send Mail | Binds workspace and creator metadata, renders email payload, and invokes configured SMTP/mail transport for targeted recipients | Dispatches emails to resolved recipients and persists a timestamped delivery summary record |
| Delivery Status Auditing | User opens the History tab | Retrieves sent newsletter logs with creator, module context, recipient counts, and per-campaign delivery outcomes | Displays all past campaigns indicating successful delivery or flagging failed sends for remediation |
| Failure Visibility | SMTP failure or invalid email address interrupts delivery | Logs failed delivery status against the campaign record in History | Surfaces failure indicator on the History screen so admins can investigate SMTP config or retry |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Newsletter Add-on : Newsletter Updated |
| `v7.7` | June 16th 2026 | Updated | Add-on : Newsletter Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : Newsletter Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Unsubscribe Management, Opt-In Consent Flags, and GDPR Suppression Lists**
   Add automatic one-click Unsubscribe links, tenant-level suppression lists, and marketing opt-in consent filtering so external broadcasts to CRM Leads, Customers, or Job Applicants comply with GDPR, CAN-SPAM, and CASL regulations.

2. **[Architecture & API] Asynchronous Queue Batching, Throttling, and Bounce/Open Webhook Telemetry**
   Offload bulk mail dispatches to background worker queues with provider rate-limiting (SES/SendGrid/Postmark) and ingest webhook telemetry to report real open rates, click-through rates, and hard bounces in History.

3. **[Workflow & Automation] Reusable Drag-and-Drop Email Templates, Scheduling, and Granular Audience Filters**
   Allow saving branded HTML newsletter templates, scheduling future send times, and filtering sub-module audiences by attributes (e.g., only Active Employees in Engineering, or Customers with unpaid invoices) instead of blasting entire tables.

4. **[UX & UI] Test-Send Preview, Recipient Count Verification, and One-Click Failed Retry**
   Show an exact pre-send recipient count preview with a Send Test Email to Myself button before mass dispatch, plus a Retry Failed Recipients button directly inside the History tab.

5. **[Master HRMS Integration] Targeted Workforce Announcements and Policy Acknowledgement Tracking**
   Integrate Newsletter with Master HRMS Org Units (Branch, Department, Location, Employment Type) to send targeted HR announcements, holiday notices, and mandatory handbook policy updates with read-receipt tracking.
