# Telesign SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Telesign SMS |
| **Full Marketplace Title** | Telesign SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Telesign SMS Verification and OTP Integration for Signups |
| **Slug / Product ID** | `telesign-sms-dash-saas-add-on` (WP ID: `20840`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #325 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 2 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 March 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/telesign-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/telesign-sms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TelesignSMS |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 341 Words |

---

## 2. Core Add-On Function

Integrates Telesign's global SMS API into WorkDo Dash SaaS via Telesign Customer ID and API Key to transmit real-time event notifications across HRM, Accounting, CRM, Projects, Sales, Contracts, Zoom, and Appointments, standing out from peer SMS gateways by offering built-in language-wise customizable notification message templates. Priced at $39 (2 sales, updated April 2026 in v7.4), note a notable positioning gap: its SEO headline advertises 'SMS Verification and OTP Integration for Signups', whereas the implemented runtime handles exclusively event-driven notification alerts.

### Primary Roles & Actors
- **Company Workspace Admin**
- **Multilingual HR / Operations Manager**
- **IT / Security Admin**
- **Employees & Global Customers (SMS Recipients)**

### Key Functional Capabilities
- System Settings > Telesign SMS setup authenticating via Telesign Customer ID and Telesign API Key
- Mandatory user phone number capture during user creation to enable Telesign SMS alert receipt
- Granular per-Add-On event notification toggles spanning General, Accounting, HRM, CRM, Project, Sales, Contract, CMMS, Fleet, Zoom, and Appointment modules
- Language-wise notification message customization allowing administrators to tailor outbound SMS text per event and locale (e.g., customizing the New User message in multiple languages)
- Reliable international SMS delivery keeping offline teams and clients updated on tasks, projects, and reminders

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins by registering a Telesign account and retrieving the Telesign Customer ID and API Key from the Telesign portal, while verifying that users have phone numbers saved during creation. Inside WorkDo Dash SaaS, the admin opens Settings > System Settings > Telesign SMS, saves the Telesign Customer ID and API Key, enables or disables specific Add-On notification switches under Notification Settings, and optionally edits notification copy language-by-language (for example customizing the New User alert per workspace locale). Whenever an enabled business event triggers across HRM, CRM, Projects, or Accounting, Dash SaaS resolves the recipient's phone number and preferred language template and dispatches an authenticated REST call to Telesign's Messaging API for immediate mobile delivery.

```mermaid
flowchart TD
  A["Retrieve Telesign Customer ID and API Key"] --> B["Ensure Phone Number Added During User Creation"]
  B --> C["Enter Credentials in System Settings / Telesign SMS"]
  C --> D["Toggle Module Notifications and Edit Language Templates"]
  D --> E["Enabled Event Fires in HRM CRM Accounting or Projects"]
  E --> F["Select Locale Template and Call Telesign Messaging API"]
  F --> G["Deliver Real-Time SMS Alert to Recipient Mobile"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Telesign Credential Configuration | Admin enters Telesign Customer ID and Telesign API Key in System Settings > Telesign SMS and saves | Stores HTTP Basic / HMAC Telesign credentials (`Customer ID` + base64 `API Key`) for outbound API authorization | Activates Telesign SMS transport and unlocks module toggle switches and language template editors |
| Language-Wise Template Customization | Admin edits a notification message template (e.g., New User) for a specific language and saves | Persists localized notification copy keyed by `(event_key, language_code)` in workspace settings | Subsequent SMS alerts for that event render using the admin's customized localized copy |
| Cross-Module Notification Dispatch | Subscribed event executes (e.g., task assignment, project update, appointment alert) for a user with a stored phone number | Resolves language template, interpolates event variables, and submits POST to Telesign Messaging API (`message_type: ARN`) | Delivers localized real-time SMS directly to the recipient's mobile phone |
| Invalid Number / Trial Restriction Response | Event triggers toward a non-verified number on a Telesign trial account or malformed phone number | Telesign API rejects delivery with a status code (`status.code` e.g. 230/290) | Core workflow completes uninterrupted, though admins lack an in-app Telesign error log to diagnose rejected messages |


---

## 5. Changelog & Version History

- **Published:** 04 March 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Telesign SMS Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Telesign SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Actually Implement Telesign SMS Verify OTP & PhoneID Fraud Scoring for Auth & Onboarding**
   Close the gap between the SEO positioning and real capability: leverage Telesign's signature Verify API (2FA/MFA login OTP, password reset, ESS payroll bank-change step-up auth) and Telesign Score / PhoneID API to detect disposable VoIP numbers and SIM-swap risk during candidate/employee registration.

2. **[Architecture & API] Specify Telesign `message_type` (OTP vs ARN vs MKT) and Ingest Transaction Callback Status**
   Telesign routes and prices messages differently based on `message_type` (`OTP`, `ARN` Alerts/Reminders/Notifications, `MKT`). Tag every message accurately, implement Telesign Callback Service webhooks for final delivery receipts, and add a searchable delivery status console.

3. **[UX & UI] Add Dynamic Placeholder Variable Chips & Locale Fallback Preview in Template Editor**
   When customizing language-wise templates, admins risk breaking variable interpolation if syntax is undocumented. Show clickable variable tokens (`{user_name}`, `{task_title}`), a live preview per language, and safe fallback to workspace default language when a translation is empty.

4. **[Master HRMS Integration] Use Telesign Step-Up SMS OTP to Protect High-Risk Employee Self-Service Changes**
   In Master HRMS, require Telesign SMS OTP verification whenever an employee updates direct-deposit bank details, downloads tax/W-2/Form-16 documents, or authorizes proxy leave approvals, while using localized templates to serve multilingual global workforces.
