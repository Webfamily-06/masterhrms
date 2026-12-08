# Vonage SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Vonage SMS |
| **Full Marketplace Title** | Vonage SMS- Dash SaaS Add-On |
| **SEO Positioning Headline** | Vonage SMS API Integration for International Messaging |
| **Slug / Product ID** | `vonage-sms-dash-saas-add-on` (WP ID: `20425`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #285 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 February 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/vonage-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/vonage-sms-module-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VonageSMS |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 336 Words |

---

## 2. Core Add-On Function

Integrates Vonage (formerly Nexmo) global SMS APIs into WorkDo Dash SaaS as an event-driven transactional alerting engine delivering real-time mobile notifications across HRM, Accounting, CRM, Projects, Sales, Contracts, Zoom, and Appointments. Priced at $39 (5 sales), it targets globally distributed teams needing reliable international carrier reach for offline staff and clients.

### Primary Roles & Actors
- **Company Workspace Admin**
- **HR / Project / Operations Manager**
- **Employees & Global Clients (SMS Recipients)**

### Key Functional Capabilities
- System Settings > Vonage SMS configuration panel for entering Vonage API credentials
- Mandatory user-profile phone number binding required at user creation time to unlock Vonage SMS delivery
- Selective per-Add-On event notification toggles spanning General, Accounting, HRM, CRM, Appointment, Project, Sales, Contract, CMMS, Fleet, and Zoom modules
- Real-time international mobile delivery for invoices, revenue updates, task assignments, deadlines, and service changes without requiring recipient internet/app access
- Actively maintained compatibility (updated April 2026 in v7.4)

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Before using Vonage SMS, administrators must ensure users have valid phone numbers populated when created (an explicit prerequisite in the guide). Setup takes place under Settings > System Settings > Vonage SMS, where the administrator pastes API credentials generated from their Vonage developer dashboard and selects which Add-On events should emit SMS alerts. During daily operations, whenever a toggled event fires—such as assigning a project task, logging a revenue change, approving an HR request, or scheduling a Zoom meeting—Dash SaaS reads the recipient user's phone number and invokes the Vonage SMS API to push an instant text alert directly to their mobile handset.

```mermaid
flowchart TD
  A["Ensure Phone Number Added During User Creation"] --> B["Generate API Credentials in Vonage Dashboard"]
  B --> C["Enter Credentials in System Settings / Vonage SMS"]
  C --> D["Toggle Enabled Event Notifications by Add-On"]
  D --> E["Subscribed Module Event Occurs in HRM CRM or Projects"]
  E --> F["Lookup Recipient Phone Number and Format SMS"]
  F --> G["Dispatch International SMS via Vonage API"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| User Phone Prerequisite Gate | Admin creates a user with or without a mobile phone number | Stores user contact phone attribute referenced later by the Vonage SMS notification listener | Users with valid numbers receive automated Vonage SMS alerts; users missing phone numbers are silently skipped |
| Vonage Credential Registration | Admin enters Vonage API Key/Secret/From credentials in System Settings > Vonage SMS and saves | Persists Vonage configuration settings for the workspace | Activates Vonage SMS transport and displays per-Add-On notification toggles |
| Notification Scope Selection | Admin enables or disables specific Add-On notification switches | Saves boolean notification flags across HRM, Accounting, CRM, Project, Sales, Contract, Zoom, and Appointment | Restricts outbound Vonage API calls strictly to selected high-signal business events |
| Real-Time International SMS Dispatch | Enabled operational event occurs (e.g., new task assignment, invoice status update, appointment reminder) | Constructs SMS payload and submits HTTP POST to Vonage SMS API using configured credentials | Delivers SMS to the target mobile handset internationally even when the user is offline |


---

## 5. Changelog & Version History

- **Published:** 19 February 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Vonage SMS Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : VonageSMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Upgrade to Vonage Messages API v1 with WhatsApp/Viber Failover & Delivery Webhooks**
   Legacy Vonage SMS API lacks omni-channel failover and structured delivery analytics. In Master HRMS, integrate Vonage Messages API v1 with signed JWT auth, webhook DLR callbacks (submitted/delivered/rejected), and automatic SMS-to-WhatsApp fallback.

2. **[UX & UI] Add Test SMS Diagnostic, Country-Code Validator, and Outbound Delivery Log**
   Admins currently fly blind if Vonage rejects an international number or sender ID (e.g., US 10DLC or EU alphanumeric rules). Provide a Send Test SMS widget displaying raw Vonage error codes (e.g., status 4 Invalid Credentials, status 29 Non-Whitelisted Destination) plus a searchable SMS audit table.

3. **[Security & Compliance] Validate E.164 Country Prefixes on User Creation and Enforce Vonage Number Insight**
   Since missing phone numbers silently break alerts, enforce E.164 international formatting with country picker on Employee/User forms and optionally verify mobile reachability before incurring international SMS charges.

4. **[Master HRMS Integration] Support Multi-Country Global Payroll & Remote Workforce Alerts via Vonage Number Pooling**
   Global enterprises on Master HRMS have staff across US, UK, EU, and APAC with conflicting local Sender ID regulations. Automatically select country-compliant Vonage sender numbers/alphanumeric IDs based on the employee's Work Location country.
