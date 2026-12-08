# Fast2 SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fast2 SMS |
| **Full Marketplace Title** | Fast2 SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Fast2SMS Bulk SMS Integration for Indian Small Business |
| **Slug / Product ID** | `fast2-sms-dash-saas-add-on` (WP ID: `20407`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #311 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 3 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 February 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fast2-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/fast2sms-add-on-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fast2SMS |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 329 Words |

---

## 2. Core Add-On Function

Integrates Fast2SMS—an affordable Indian SMB SMS gateway—into WorkDo Dash SaaS using a single Fast2SMS API Key, enabling automatic event-driven text alerts across HRM, Accounting, CRM, Projects, Sales, Contracts, Zoom, and Appointments. Priced at $39 (3 sales, updated April 2026 in v7.4), it gives small Indian businesses a low-friction way to notify offline employees and customers without heavy enterprise carrier setup.

### Primary Roles & Actors
- **SMB Workspace Admin (India)**
- **HR & Operations Manager**
- **Sales / Project Coordinator**
- **Employees & Customers (SMS Recipients)**

### Key Functional Capabilities
- Minimal single-credential setup inside Settings > System Settings > Fast2SMS requiring only the Fast2SMS API Key
- User phone-number prerequisite enforced during user creation to unlock automated SMS alerting
- Selective per-Add-On event notification triggers covering General, Accounting, HRM, CRM, Project, Sales, Contract, CMMS, Fleet, Zoom, and Appointment modules
- Instant offline mobile delivery for task assignments, project updates, system alerts, and deadline reminders
- Lightweight onboarding aligned with Fast2SMS self-service Indian account registration

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins by creating a Fast2SMS account and generating an API Key in the Fast2SMS dashboard, while ensuring all target Dash SaaS users have mobile numbers populated when created. Inside Settings > System Settings > Fast2SMS, the admin pastes the Fast2SMS API Key and enables the specific Add-On notification switches they want monitored (such as task assignments, project updates, CRM alerts, or HR reminders). During live operations, whenever an enabled module action executes, WorkDo Dash SaaS resolves the user's phone number and invokes the Fast2SMS HTTP API to dispatch an immediate text message straight to the recipient's mobile phone.

```mermaid
flowchart TD
  A["Create Fast2SMS Account and Generate API Key"] --> B["Ensure Mobile Number Added on User Creation"]
  B --> C["Enter Fast2SMS API Key in System Settings / Fast2SMS"]
  C --> D["Select Enabled Module Notification Triggers"]
  D --> E["Module Activity Fires e.g. Task Assignment or HR Reminder"]
  E --> F["Transmit SMS Request via Fast2SMS API Key"]
  F --> G["Deliver Real-Time SMS to Indian Mobile Handset"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Single-Key Gateway Binding | Admin enters Fast2SMS API Key in System Settings > Fast2SMS and saves | Persists the API authorization key used in Fast2SMS `authorization` HTTP headers | Activates Fast2SMS notification routing for the workspace |
| Notification Scope Configuration | Admin toggles specific Add-On notification switches on or off | Stores workspace event notification flags across HRM, Accounting, CRM, Project, Sales, Contract, Zoom, and Appointment | Restricts Fast2SMS API calls to selected business updates so wallet balance is preserved |
| Event-Triggered SMS Delivery | Toggled event occurs (e.g., new task assigned, project status updated, or appointment reminder) | Looks up the target user's 10-digit Indian mobile number and submits an outbound POST request to Fast2SMS Bulk V2 API | Delivers instant SMS alert to the recipient's phone even without app or internet access |
| Wallet / DLT Route Failure Handling | Event triggers when Fast2SMS wallet balance is exhausted or route requires DLT approval | Fast2SMS API responds with error JSON (`return: false`) indicating insufficient balance or unapproved route/sender | Core module operation succeeds, but failed SMS dispatch is not surfaced in a dedicated delivery log UI |


---

## 5. Changelog & Version History

- **Published:** 17 February 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Fast2 SMS Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Fast2SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Explicit Fast2SMS Route Selector (DLT vs Quick SMS vs OTP) and Wallet Balance API Check**
   Fast2SMS's Bulk V2 API charges dramatically different rates for `q` (Quick SMS without DLT) versus `dlt` (TRAI DLT with registered Sender ID & Message ID). Expose a Route dropdown, conditional DLT Sender ID + per-event Message ID mapping, and a live `/dev/wallet` balance badge inside Settings.

2. **[Security & Compliance] Sanitize Indian 10-Digit Mobile Numbers and Enforce DND/Transactional Routing Compliance**
   Fast2SMS expects clean 10-digit Indian numbers (stripping `+91` or leading `0`), whereas global user profiles often include `+91-` prefixes. Normalize phone numbers automatically before dispatch, reject non-Indian destinations gracefully, and warn admins if Quick SMS promotional routes risk TRAI DND filtering.

3. **[UX & UI] Provide Inline Test SMS Diagnostics and Outbound Failure Queue**
   Surface exact Fast2SMS API error messages (invalid API key, low balance, DLT header mismatch) via a Test SMS button in Settings and log failed dispatches in a retryable audit table.

4. **[Master HRMS Integration] Use Fast2SMS Low-Cost Route for Indian SMB Daily Attendance, Salary Credit, and Shift Alerts**
   For cost-sensitive Indian SMBs adopting Master HRMS, map Fast2SMS DLT templates directly to daily shift punch-in reminders, payroll bank-credit confirmations, and leave approvals with automatic monthly budget alerts per branch.
