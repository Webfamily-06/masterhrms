# Africa’s Talking — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Africa’s Talking |
| **Full Marketplace Title** | Africa’s Talking – Dash SaaS Add-On |
| **SEO Positioning Headline** | Africa's Talking SMS and USSD Integration for Africa |
| **Slug / Product ID** | `africas-talking-dash-saas-add-on` (WP ID: `21956`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #327 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 2 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 22 April 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/africas-talking-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/africas-talking-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AfricaTalking |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 687 Words |

---

## 2. Core Add-On Function

Integrates Africa's Talking—the premier pan-African telecom API platform—into WorkDo Dash SaaS to deliver reliable automated SMS alerts across African mobile networks for HRM, Accounting, CRM, Projects, Sales, Invoices, Contracts, Zoom, and Appointments, complete with language-wise message template customization and a detailed Sandbox-to-Production onboarding workflow (Teams, Apps, Short Codes, and Alphanumeric Sender IDs). Priced at $39 (2 sales, updated April 2026 in v7.4), note that while its SEO headline promotes 'SMS and USSD Integration for Africa' and its docs mention USSD/Payments/Voice in the Africa's Talking portal, the add-on itself implements outbound SMS event notifications only.

### Primary Roles & Actors
- **Company Workspace Admin (Africa Operations)**
- **Telecom / Integration Setup Admin**
- **HR, Sales & Field-Team Manager**
- **Employees & Customers Across African Networks (Recipients)**

### Key Functional Capabilities
- System Settings > Africa's Talking configuration accepting Africa's Talking API Key and account/sender credentials with Sandbox vs Production Teams onboarding documentation
- Support for approved Africa's Talking Short Codes and Alphanumeric Sender IDs (following carrier review and approval workflow inside the Africa's Talking dashboard)
- Granular per-Add-On event notification switches spanning General, Accounting, HRM, CRM, Project, Sales, Invoice, Contract, Zoom, and Appointment modules
- Language-wise customizable notification message templates enabling teams to localize SMS copy per event (e.g., English, Swahili, French, Amharic)
- Wide African carrier network reach keeping field teams, remote staff, and customers informed even without smartphone data coverage

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Sales` · `Invoice` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins on `account.africastalking.com` where the admin registers, verifies their email, and optionally validates flows using the free-credit Sandbox test app before switching to Teams for live production. Under Teams, they create a Team, create an App (assigning team members), navigate to Profile > Settings > API Key to generate an API Key (confirmed via account password), and submit approval requests for a Short Code or Alphanumeric Sender ID under SMS settings. Inside WorkDo Dash SaaS, they open Settings > System Settings > Africa's Talking, paste the generated credentials, enable desired per-Add-On notification switches, and customize notification copy language-wise. During runtime, whenever a toggled business event occurs—such as task assignment, invoice payment confirmation, appointment reminder, or HR update—Dash SaaS calls Africa's Talking's SMS API to deliver localized text alerts reliably across African telecom operators.

```mermaid
flowchart TD
  A["Register on Africa Talking and Test in Sandbox"] --> B["Create Production Team App and Generate API Key"]
  B --> C["Request Approval for Short Code or Alphanumeric Sender ID"]
  C --> D["Paste Credentials in System Settings / Africa Talking"]
  D --> E["Enable Add-On Toggles and Customize Language Templates"]
  E --> F["Business Event Triggers in HRM CRM Invoice or Projects"]
  F --> G["Dispatch Localized SMS Across African Carrier Networks"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sandbox vs Production Credential Binding | Admin pastes Africa's Talking Username/App credentials, API Key, and approved Sender ID/Short Code in System Settings and saves | Stores workspace credentials targeting either the Sandbox endpoint (`api.sandbox.africastalking.com`) or Production endpoint (`api.africastalking.com`) | Activates Africa's Talking SMS dispatch and unlocks module toggle switches and multilingual template editors |
| Language-Wise Notification Template Update | Admin customizes event message text (e.g., New User) for a chosen language and saves | Saves localized notification template mapped to `(event_key, locale)` in System Settings | Ensures outbound SMS notifications match regional workforce and customer languages |
| Cross-Module Pan-African SMS Alert | Enabled event executes (status change, task assignment, payment confirmation, appointment reminder, or HR alert) | Formats localized message and sends POST to Africa's Talking `/version1/messaging` API with configured `from` Sender ID/Short Code | Delivers immediate SMS across African telcos (Safaricom, MTN, Airtel, etc.) to recipients with basic or offline phones |
| Unapproved Sender ID / Country Regulation Failure | Admin attempts production SMS dispatch before Africa's Talking approves the requested Short Code or Alphanumeric Sender ID | Africa's Talking API returns `InvalidSenderId` or country-specific carrier rejection status | Primary ERP transaction commits, while missing in-app delivery status logs obscure the sender-ID approval blocker |


---

## 5. Changelog & Version History

- **Published:** 22 April 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : AfricaTalking Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Explicit Sandbox/Production Environment Switch and Delivery Report Webhook Logging**
   Africa's Talking uses distinct API endpoints and usernames (`sandbox` vs production app username) for testing versus live traffic. Add an explicit Environment toggle (Sandbox vs Live) with a built-in Sandbox Simulator tester, plus a webhook endpoint ingesting Africa's Talking Delivery Reports (`Success`, `Rejected`, `UserInBlacklist`, `InsufficientBalance`) and live credit balance.

2. **[Workflow & Automation] Deliver Real USSD & Two-Way Shortcode Workflows Mentioned in Positioning**
   In regions with low smartphone/data penetration, USSD (`*384*...#`) and two-way Short Codes are transformative. Implement an Africa's Talking USSD Callback controller so field employees can dial a USSD code on feature phones to check leave balances, clock in/out of shifts, or confirm payslip status.

3. **[Security & Compliance] Enforce Country-Specific Sender ID & Telco Registration Validation**
   African markets (Kenya, Nigeria, Uganda, Tanzania, Ghana, South Africa) enforce different sender-ID whitelisting and DND rules per country code. Map recipient country prefixes (`+254`, `+234`, `+256`, `+27`) to country-approved Sender IDs automatically so cross-border African enterprises do not suffer carrier drops.

4. **[Master HRMS Integration] Combine Africa's Talking SMS/USSD with Mobile-Money (M-Pesa/Airtel Money) Payroll Alerts**
   For African enterprises running Master HRMS, connect Africa's Talking localized SMS alerts (Swahili, French, English) directly to mobile-money salary disbursements, field-crew attendance check-ins via USSD, and instant shift-roster broadcasts for non-desk workers.
