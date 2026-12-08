# Outlook Calendar — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Outlook Calendar |
| **Full Marketplace Title** | Outlook Calendar – Dash SaaS Add-On |
| **SEO Positioning Headline** | Outlook Calendar Sync Integration for Appointment Booking |
| **Slug / Product ID** | `outlook-calendar-dash-saas-add-on` (WP ID: `17086`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #162 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 23 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 September 2024 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/outlook-calendar-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/outlook-calendar-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OutlookCalendar |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 27 Sections · 661 Words |

---

## 2. Core Add-On Function

Provides real-time Microsoft Outlook Calendar synchronization for WorkDo Dash SaaS via Microsoft Azure App Registration and Microsoft Graph API, giving Microsoft 365 organizations the exact enterprise counterpart to the Google Calendar add-on. It aggregates and pushes scheduled events across 18+ ERP add-ons—including HRM, Recruitment, Rotas, Team Workload, CRM, Sales, Procurement, Legal, CMMS, Project, Hospital, School, Appointment, Contract, and Google Meet—so teams stay aligned without leaving Outlook.

### Primary Roles & Actors
- **Company Administrator (Azure AD / Entra App Configurator)**
- **Microsoft 365 Enterprise Employee**
- **HR / Recruitment / Operations Coordinator**
- **Project & Sales Manager**

### Key Functional Capabilities
- Azure App Registration settings panel capturing Client ID, Client Secret, Tenant ID (supporting specific tenant IDs or 'common' for multi-tenant Microsoft accounts), copyable Authorised Redirect URI, and embedded Setup Instructions
- Interactive Outlook Calendar page featuring Calendar source radio toggle, module/event-type filter dropdown, Month/Week/Day view switches, navigation arrows, Today jump button, and color-coded labeled event bars with click-to-inspect details
- Opt-in real-time Microsoft API event synchronization triggered via a 'Sync to Outlook Calendar' toggle embedded in event creation and approval forms across supported modules
- Expansive 18+ add-on event coverage spanning General (New User, Sales Invoice/Status, Proposal), Base (Sales/Purchase Invoice), HRM (Payslip, Award, Event, Leave Approve/Reject), Recruitment (Interview Schedule), Procurement (Interview Schedule), Rotas (Rota), Team Workload (Holiday), Legal (Hearing Date), CRM, Sales, CMMS, Contract, Google Meet, Hospital, School, Project, and To Do

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `Workflow` · `Zoom` · `Google Meet` · `Appointment` · `Procurement` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins in Settings > Outlook Calendar Settings, where the Company Admin enables the 'Enable Outlook Calendar Integration' toggle, copies the displayed Redirect URI into Microsoft Azure App Registration under Authorised Redirect URIs, enters the Azure Client ID, Client Secret, and Tenant ID (or 'common' for multi-tenant), and saves changes. During day-to-day workflows across integrated modules (such as creating a Rota shift, scheduling a Recruitment Interview, approving HRM Leave, setting a Legal Hearing Date, or issuing a Sales Invoice), users flip the 'Sync to Outlook Calendar' toggle on the form. Upon saving or approving, the system calls Microsoft's API in real time to push the event into the connected Outlook Calendar while also exposing it inside the platform's Outlook Calendar screen, where users switch between Month/Week/Day views, filter by module or event type, and click color-coded event bars to view details.

```mermaid
flowchart TD
  A["Register Azure App & Add WorkDo Authorised Redirect URI"] --> B["Save Client ID, Secret & Tenant ID in Outlook Settings"]
  B --> C["User Creates or Approves Event in Any of 18+ Modules"]
  C --> D{"Sync to Outlook Calendar Toggle ON?"}
  D -->|"No"| E["Retain Event in Platform Calendar Only"]
  D -->|"Yes"| F["Push Event via Microsoft Graph API in Real Time"]
  E --> G["Render Color-Coded Bars on Outlook Calendar Grid"]
  F --> G
  G --> H["Filter by Module, Switch Month/Week/Day & Inspect Event Details"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Azure Entra ID OAuth Configuration | Admin toggles Enable Outlook Calendar Integration, supplies Client ID, Client Secret, Tenant ID ('common' or tenant GUID), and clicks Save Changes | Persists Microsoft OAuth application credentials and binds the redirect URI for token exchange | Activates Microsoft Graph calendar connectivity and injects the 'Sync to Outlook Calendar' toggle into supported module creation/approval forms |
| Real-Time Event Push on Creation/Approval | User submits a supported form (e.g., HRM Leave Approve/Reject, Recruitment Interview Schedule, Rotas Shift, or Sales Invoice) with 'Sync to Outlook Calendar' enabled | Refreshes/acquires Microsoft Graph OAuth bearer token and POSTs formatted calendar event payload to the Outlook Calendar REST endpoint | Creates the event in Microsoft Outlook in real time and surfaces a color-coded labeled bar (e.g., Sales Invoice entry) inside the Outlook Calendar view |
| Calendar View Switching & Module Filtering | User selects a module event type from the dropdown and switches between Month, Week, Day, or Today controls | Queries synced events for the selected timeframe and event-type filter | Highlights selected dates and renders filtered color-coded event bars across the calendar grid |
| Event Detail Inspection | User clicks on a specific date or individual color-coded event bar on the Outlook Calendar grid | Fetches full metadata for the linked module event record | Highlights the active date cell and opens the event's detail panel/modal |


---

## 5. Changelog & Version History

- **Published:** 12 September 2024 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Outlook Calendar Updated |
| `v5.1` | September 25th 2024 | Added | Add-on : Outlook Calendar Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Microsoft Graph Change Notification Subscriptions (Webhooks) & Delta Sync**
   Real-time push currently fires only on creation/approval; subsequent edits, cancellations, or reschedules made inside Outlook Desktop/Mobile do not sync back into WorkDo, and Azure client secrets expire periodically without warning. Implement Microsoft Graph delta queries, change-notification webhooks, and a secret-expiry health monitor in Settings.

2. **[Security & Compliance] Support Per-Employee Delegated OAuth Scopes and Least-Privilege Microsoft Entra Consent**
   Using a single tenant-wide Outlook connection conflates personal schedules with company-wide ERP events (like Payslips or Hearing Dates). Allow individual employees to link their own Microsoft 365 accounts via least-privilege `Calendars.ReadWrite` delegated permissions with explicit disconnect/revoke controls.

3. **[Workflow & Automation] Unify Google Calendar and Outlook Calendar Behind a Single Multi-Provider Calendar Sync Engine**
   Maintaining separate Calendar (Google) and Outlook Calendar add-ons duplicates UI grids and event-hook logic across 18+ modules. Abstract calendar sync into a unified Calendar Sync Engine supporting Google, Microsoft 365/Outlook, and CalDAV providers with per-module default auto-sync rules (eliminating repetitive manual toggles).

4. **[Master HRMS Integration] Enable Automated Microsoft Teams Meeting Links & Out-of-Office (OOF) Auto-Replies on Approved Leave**
   For Microsoft 365 enterprises adopting Master HRMS, extending the Azure Graph connection allows approved HRM Leave to automatically set Outlook Free/Busy status to OOF (Out of Office) and lets Recruitment Interview Schedules automatically attach a Microsoft Teams join link alongside the Outlook invite.
