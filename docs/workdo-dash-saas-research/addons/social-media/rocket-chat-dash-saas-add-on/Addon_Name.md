# Rocket Chat — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Rocket Chat |
| **Full Marketplace Title** | Rocket Chat – Dash SaaS Add-On |
| **SEO Positioning Headline** | Rocket.Chat Integration for Private Team Communication |
| **Slug / Product ID** | `rocket-chat-dash-saas-add-on` (WP ID: `20293`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #299 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 4 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 07 February 2025 |
| **Last Updated** | 06 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/rocket-chat-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/rocket-chat-add-on-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RocketChat |
| **Captured Media Assets** | 6 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 38 Sections · 589 Words |

---

## 2. Core Add-On Function

The Rocket Chat Add-On links WorkDo Dash SaaS to self-hosted or private-cloud Rocket.Chat servers via Incoming Webhooks so privacy-conscious organizations receive real-time operational alerts inside their own controlled team chat infrastructure. Beyond standard webhook alerting across 18 modules (including HRM, Recruitment, Taskly, CMMS, Fix Equipment, Portfolio, Spreadsheet, and Visitor Management), it uniquely provides branded message customization—allowing admins to attach custom clickable Link Titles/URLs, upload a custom bot Avatar image, and localize notification message templates language-wise. Launched in v5.9 (4 sales, updated May 2026), it delivers sovereign internal alerting with rich branding and i18n controls.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Rocket.Chat Server Administrator**
- **HR, Recruitment & Operations Leads**
- **Project (Taskly), CMMS & Front-Desk Teams**

### Key Functional Capabilities
- Private Rocket.Chat Incoming Webhook URL configuration paired with a dedicated credential-generation guide
- Rich webhook payload branding under Additional Settings: customizable Link Title, clickable Add Link URL, and Select Logo Type supporting custom Avatar Image upload
- Language-wise notification message template customization (e.g., tailoring New User alerts per workspace language) directly inside settings
- 18-module event coverage spanning General, Account, Appointment, CMMS, Contract, HRM (New Award), Lead/Deal, Recruitment (New Candidate, Interview Schedule, Convert To Employee, New Job Posting), Retainer, Sales, Taskly, Training, Zoom Meeting, Portfolio, Spreadsheet, Fix Equipment, and Visitor Management
- Desktop and mobile cross-device reachability through native Rocket.Chat clients for remote and on-premise teams

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `POS` · `Project` · `Taskly` · `Sales` · `Invoice` · `Retainer` · `Contract` · `Webhook` · `Workflow` · `Zoom` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins on the organization's Rocket.Chat server by creating an Incoming Webhook integration and obtaining its Webhook URL. Inside Dash SaaS under Settings -> Rocket Chat, the admin enters the Rocket Chat Webhook URL and configures Additional Settings—setting a Link Title, clickable Add Link URL, and Logo Type (choosing Avatar to upload a custom bot avatar image). Next, the admin toggles notifications on/off across the 18 supported module groups and optionally customizes alert message phrasing per language (for example, tailoring Create User or Visitor Management messages). Whenever an enabled event fires—such as a New Visitor check-in, New Candidate application, Fix Equipment audit, or Taskly milestone—Dash SaaS POSTs a branded JSON payload (with avatar and link attachment) to the Rocket.Chat webhook for immediate team visibility across desktop and mobile.

```mermaid
flowchart TD
  A["Create Incoming Webhook in Rocket Chat Server"] --> B["Open Settings Rocket Chat in Dash SaaS"]
  B --> C["Configure Webhook URL Link Title URL and Custom Avatar"]
  C --> D["Customize Language-Wise Templates and 18 Module Toggles"]
  D --> E["ERP Recruitment or Visitor Event Fires"]
  E --> F["Render Localized Message with Branded Avatar and Link"]
  F --> G["POST Payload to Rocket Chat Incoming Webhook"]
  G --> H["Branded Alert Appears Across Rocket Chat Clients"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Webhook & Visual Branding Setup | Admin enters Rocket Chat Webhook URL, sets Link Title, Add Link URL, selects Logo Type -> Avatar, uploads an Avatar Image, and saves | Stores webhook endpoint, uploads and persists custom avatar asset URL, and saves attachment link metadata | Confirms saved Rocket Chat configuration ready to emit branded webhook cards |
| Language-Wise Template Customization | Admin edits an event's message text for a specific language (e.g., Create User in English or Spanish) and enables its toggle | Persists locale-keyed notification template strings alongside the event active flag | Subsequent notifications resolve and dispatch the customized wording matching the workspace/user locale |
| Recruitment, Taskly & Fix Equipment Alert | Staff logs a New Candidate, schedules an Interview, creates a Taskly Bug, or logs a Fix Equipment Audit | Event listener renders the localized template, attaches the configured Avatar URL and clickable Link Title/URL, and POSTs to Rocket.Chat | Branded notification appears instantly in the linked Rocket.Chat channel on desktop and mobile |
| Front-Desk Visitor & Appointment Alert | Reception registers a New Visitor or updates an Appointment Status | Dispatches a real-time Rocket.Chat webhook alert using the configured workspace channel endpoint | Notifies hosts immediately inside Rocket.Chat so visitors are greeted promptly |
| Self-Hosted SSL/Firewall Reachability Failure | Dash SaaS attempts to POST to an on-premise Rocket.Chat server with an expired self-signed certificate or IP firewall block | HTTP client fails TLS handshake or times out; exception is caught non-blockingly so the ERP save succeeds | Dash SaaS record saves normally while the Rocket.Chat message is dropped without an admin error banner |


---

## 5. Changelog & Version History

- **Published:** 07 February 2025 | **Last Updated:** 06 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v5.9` | February 19th 2025 | Added | Add-on : Rocket Chat Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Dynamic Deep-Link URLs & Rocket.Chat REST API Channel/DM Routing**
   Instead of attaching one static Add Link URL to every alert, dynamically inject the exact record deep-link (e.g., /recruitment/candidates/42) per event, and support Rocket.Chat REST API auth (X-Auth-Token + X-User-Id) to route alerts into department-specific private rooms or direct user DMs.

2. **[UX & UI] Align Product Expectations & Add Embedded Live-Chat / Test Webhook Button**
   Eliminate the gap between marketing copy (sending messages/files inside Dash) and webhook-only docs by either adding an optional embedded Rocket.Chat iframe SSO panel or clearly framing the settings screen with a live Rocket.Chat message preview and Send Test Webhook diagnostics button.

3. **[Workflow & Automation] Expand HRM Event Coverage & Interactive Action Buttons**
   Rocket.Chat's HRM group currently only documents New Award (omitting Payslips, Leave Approve/Reject, and Rotas); bring full HRM lifecycle parity and utilize Rocket.Chat's attachment action buttons to allow quick approval handoffs.

4. **[Security & Compliance] Custom CA Certificate Trust & Webhook Secret Validation for On-Premise Deployments**
   Because Rocket.Chat is frequently self-hosted behind corporate VPNs or private PKI, support custom CA trust configuration, explicit outbound timeout limits, and signed webhook headers with retry queuing for transient on-premise network blips.

5. **[Master HRMS Integration] Sovereign Enterprise HR Communications & Visitor Arrival Pings**
   Position Rocket.Chat inside Master HRMS as the premier air-gapped / data-sovereign team notification channel for defense, healthcare, and public-sector employers—delivering localized HR onboarding milestones, direct visitor-arrival DMs to host employees, and automated IT/Fix Equipment asset handoff alerts.
