# Sinch SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sinch SMS |
| **Full Marketplace Title** | Sinch SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sinch SMS Gateway Integration for High-Volume Sending |
| **Slug / Product ID** | `sinch-sms-dash-saas-add-on` (WP ID: `20602`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #324 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 2 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 February 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sinch-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sinchsms-integration-in-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SinchSMS |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 296 Words |

---

## 2. Core Add-On Function

The Sinch SMS Add-On integrates Sinch's high-volume global SMS API into WorkDo Dash SaaS to deliver reliable, offline-capable text notifications directly to employees' and customers' mobile handsets. Configured via Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number inside System Settings, it pairs cross-module event alerting (General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, and Appointment) with native language-wise customizable notification templates—requiring user phone numbers to be captured at user creation. Introduced in v6.0 and updated in v7.4 (2 sales), it offers an enterprise-grade global SMS alternative to Twilio with built-in multilingual template editing.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Sinch Cloud Portal Administrator**
- **HR, Project & Operations Managers**
- **Offline / Deskless Employees & External Customers**

### Key Functional Capabilities
- Sinch SMS REST API authentication configured in System Settings -> Sinch SMS using Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number
- Native language-wise notification message customization allowing administrators to edit SMS copy per language (e.g., customizing New User alerts by locale)
- Cross-module automated SMS alerts spanning General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, and Appointment workflows
- Explicit recipient phone-number prerequisite enforced during user creation to guarantee SMS routing eligibility
- App-less, internet-independent mobile text delivery ideal for urgent deadlines, task assignments, booking confirmations, and field staff updates

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins on the Sinch Customer Dashboard where the admin creates an SMS Service API to obtain a Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number. Inside Dash SaaS, admins first ensure target users have mobile phone numbers recorded upon user creation, then navigate to Settings -> System Settings -> Sinch SMS, input the Service Plan ID, API Token, and Sender Number, enable desired event notification toggles across supported modules (General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, Appointment), and tailor message copy language-wise as needed. Whenever an enabled event fires—such as assigning a project task, confirming an appointment, issuing a contract, or creating a user—Dash SaaS renders the localized SMS template and dispatches an authenticated request to Sinch's XMS Batches API so the recipient receives an immediate text message even while completely offline.

```mermaid
flowchart TD
  A["Provision Sinch Plan ID Token and Sender Number"] --> B["Save Sinch Credentials and User Phone Numbers"]
  B --> C["Customize Language-Wise SMS Templates and Toggles"]
  C --> D["ERP HRM or Project Event Triggers in Dash"]
  D --> E{"User Phone Present and Toggle On"}
  E -->|"No"| F["Skip SMS Dispatch"]
  E -->|"Yes"| G["POST Localized SMS Batch to Sinch API"]
  G --> H["Carrier Delivers Offline SMS to Mobile Handset"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sinch API Credential Setup | Admin enters Sinch Service Plan ID, Sinch API Token, and Sinch Sender Number under Settings -> System Settings -> Sinch SMS and saves | Stores tenant Sinch credentials and binds the Sinch SMS REST transport adapter for outbound notifications | Confirms saved settings and exposes module toggles plus language-wise message template editors |
| Multilingual Template Customization | Admin edits an event notification message (such as New User or task reminder) for a chosen language and saves | Persists locale-indexed SMS template text mapped to the corresponding ERP event key | Ensures subsequent Sinch SMS alerts transmit localized copy matching the tenant or recipient language |
| Offline Task, Booking & HRM SMS Dispatch | Manager creates a user, assigns a project task, schedules a Zoom/Appointment, or triggers an HRM/Contract update | Resolves recipient phone number, interpolates dynamic variables into the localized template, and calls Sinch's /xms/v1/{service_plan_id}/batches endpoint | Delivers an instant SMS text alert to the user's phone regardless of data connectivity |
| Missing Phone Number or Regional Endpoint Mismatch | Event triggers for a user created without a phone number or when the Service Plan belongs to Sinch's EU vs US regional cluster | Listener either skips empty phone numbers or receives HTTP 401/404 from the wrong Sinch regional base URL without breaking the ERP transaction | Parent Dash SaaS action completes normally, while the SMS fails to send without in-app delivery diagnostics |


---

## 5. Changelog & Version History

- **Published:** 25 February 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Sinch SMS Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : Sinch SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Sinch Regional Cluster Selector (US/EU/AU/BR) & Delivery Report Webhooks**
   Sinch mandates region-specific base URLs (us.sms.api.sinch.com vs eu.sms.api.sinch.com); add an explicit Region dropdown alongside Service Plan ID, and ingest Sinch Delivery Report (DLR) callbacks to surface per-batch delivery/failure telemetry in an admin SMS audit table.

2. **[UX & UI] Multilingual GSM-7/UCS-2 Segment Meter & Placeholder Token Picker**
   Because Sinch SMS supports language-wise customization (where Arabic, Hindi, or CJK scripts switch SMS encoding from 160-char GSM-7 to 70-char UCS-2), embed a live character/segment cost estimator and clickable merge-variable chips inside the template editor.

3. **[Workflow & Automation] True Sinch Batch Grouping for High-Volume Broadcasts**
   Sinch's Batches API natively supports sending to up to 1,000 recipients in a single parameterized HTTP call; batch bulk events (like company announcements, holiday notices, or monthly payslip-ready runs) into single Sinch batch calls instead of N sequential single-SMS API loops.

4. **[Security & Compliance] Alphanumeric Sender ID Rules, Opt-Out Registry & Token Encryption**
   Validate country-specific sender constraints (short codes vs 10DLC vs Alphanumeric Sender IDs), enforce an automated opt-out suppression table for regulatory compliance, and encrypt stored Sinch API Tokens with a Test SMS verification button.

5. **[Master HRMS Integration] Multilingual Frontline Workforce Alerts & Emergency Mass-Notification Engine**
   Capitalize on Sinch's high-volume batch architecture and built-in language-wise templates inside Master HRMS to reach blue-collar, multilingual, offline workforces—powering shift roster changes in each employee's native language, payroll disbursement alerts, and urgent workplace safety/weather mass broadcasts.
