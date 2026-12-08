# Calendar — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Calendar |
| **Full Marketplace Title** | Calendar – Dash SaaS Add-On |
| **SEO Positioning Headline** | Business Calendar Software for Team Schedule Management |
| **Slug / Product ID** | `calendar-dash-saas-add-on` (WP ID: `2942`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #17 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 200 sales · 4.7/5 (13 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/calendar-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-calendar-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Calendar |
| **Captured Media Assets** | 5 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 19 Sections · 600 Words |

---

## 2. Core Add-On Function

Acts as WorkDo Dash SaaS's unified cross-module scheduling aggregator and Google Calendar synchronization bridge, consolidating deadlines, meetings, payslips, leave decisions, work orders, interviews, and invoice dates from 12+ ERP add-ons onto a single interactive calendar. By connecting via a Google OAuth 2.0 Service Account JSON credential and per-event opt-in sync toggles, it eliminates context switching between operational ERP screens and Google Workspace schedules.

### Primary Roles & Actors
- **Company Administrator**
- **HR / Operations Manager**
- **Project & Sales Team Member**
- **Google Workspace Calendar User**

### Key Functional Capabilities
- Dual calendar engine supporting both the built-in Local/Internal Calendar and live Google Calendar synchronization via Google Calendar ID and uploaded/pasted OAuth 2.0 Service Account JSON credentials (with embedded setup guide)
- Manage Calendar command center displaying four top KPI summary cards (Today's Events, Total Events, Upcoming Events, Event Types), Month/Week/Day views, Today jump button, '+X more' overflow links, and right-hand Today and Upcoming Events side panels
- Module and event-type filtering via Calendar radio selector and event-type dropdown across General, Accounting, HRM, Hospital, Sales, School/Institute, CRM, Project, Appointment, CMMS, To Do, Zoom Meeting, and Contract
- Granular opt-in sync control via a 'Sync to Google Calendar' toggle injected into event creation and approval forms across integrated add-ons
- Wide cross-module event coverage including Sales/Purchase Invoices, Monthly Payslips, Awards, Leave Approve/Reject, Quotes, Sales Orders, Leads/Deals, Tasks/Bugs/Milestones, Work Orders/POs, Zoom Meetings, and Contracts

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `Google Calendar` · `Zoom` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup takes place under Settings > Google Calendar Settings, where the Company Admin flips 'Enable Google Calendar Integration', follows the embedded 'How to get Google Calendar JSON File' instructions in Google Cloud Console, enters the target Google Calendar ID, uploads or pastes the OAuth 2.0 Service Account JSON file, and clicks Save Changes. During ongoing operations across integrated add-ons (General, HRM, CRM, Project, Sales, Appointment, CMMS, Hospital, School, To Do, Zoom, Contract), users creating or approving supported records (such as Leave Approve/Reject, New Milestone, or New Sales Invoice) enable the 'Sync to Google Calendar' toggle to push the event to Google Calendar while also populating the internal ERP calendar. Users visit Manage Calendar to inspect KPI cards (Today's Events, Total Events, Upcoming Events, Event Types), toggle between internal and Google calendars, filter by module/event type, switch Month/Week/Day views, and monitor the Today and Upcoming Events right-hand panels.

```mermaid
flowchart TD
  A["Enable Google Calendar Integration in Settings"] --> B["Enter Google Calendar ID & Upload Service Account JSON"]
  B --> C["User Creates or Approves Record in Any Integrated Module"]
  C --> D{"Sync to Google Calendar Toggle Enabled?"}
  D -->|"No"| E["Store Event in Internal WorkDo Calendar Only"]
  D -->|"Yes"| F["Push Event via Google Calendar API & Store Locally"]
  E --> G["Render on Manage Calendar Month/Week/Day Grid"]
  F --> G
  G --> H["Filter by Event Type & Review Today/Upcoming Panels"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Google Service Account Credential Configuration | Admin enables Google Calendar Integration, enters Calendar ID, uploads/pastes JSON credentials, and clicks Save Changes | Validates JSON structure and service account keys, persists encrypted/stored credential configuration for the company workspace | Activates Google Calendar API syncing and reveals the 'Sync to Google Calendar' toggle on supported module creation/approval forms |
| Opt-In Cross-Module Event Push | User creates a supported entity (e.g., HRM New Event, Leave Approval, Project Milestone, or Zoom Meeting) with 'Sync to Google Calendar' toggled ON | Constructs a Google Calendar event payload with title, start/end timestamps, and module metadata, authenticates via service account JWT, and calls Google Calendar insert API | Creates the event in the linked Google Calendar and records it in the platform calendar database |
| Calendar Source & Event-Type Filtering | User selects Internal vs Google Calendar radio button and chooses a specific Event Type from the filter dropdown | Queries either local cross-module event tables or fetches live events from Google Calendar API filtered by module/event type | Re-renders the Month/Week/Day grid, updates the four top KPI cards, and refreshes the Today and Upcoming Events side panels |
| High-Density Day Overflow Inspection | Multiple cross-module events fall on the same date and user clicks the '+X more' link | Expands hidden event records for that calendar date slot | Opens a popover/day breakdown listing all event titles and times scheduled on that date |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Calendar Add-on : Calendar Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Calendar Add-on : Calendar Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Calendar Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Calendar Updated |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Migrate from Shared Service Account JSON Keys to Per-User OAuth 2.0 & Encrypt Private Keys**
   Uploading a single static Google Service Account JSON file per company creates a long-lived private key security risk, shares one company calendar across all staff, and violates least-privilege governance. Replace static service account JSON uploads with per-user OAuth 2.0 Authorization Code flow with refresh-token rotation and KMS-encrypted secret storage.

2. **[Architecture & API] Implement Two-Way Webhook Synchronization (Google Push Channels) & Conflict Handling**
   Sync is currently one-way at creation/approval time—if a meeting or interview is rescheduled or cancelled inside Google Calendar, the ERP record becomes stale, and vice versa if edited without re-toggling sync. Store Google `event_id` and `etag` mappings, propagate ERP updates/deletes automatically, and subscribe to Google Calendar watch webhooks for bidirectional sync.

3. **[UX & UI] Support Color-Coded Module Legends, Quick-Create on Grid Click, and ICS Subscription Feeds**
   With 12+ modules feeding one calendar (from Monthly Payslips to Hospital Appointments and Sales Invoices), visual clutter rises rapidly. Assign distinct semantic color tokens per module with multi-select visibility checkboxes, allow clicking an empty slot to quick-create an event, and expose tokenized read-only `.ics` feeds for Apple/Thunderbird users.

4. **[Master HRMS Integration] Build Privacy-Aware HR Team Calendars (Leave, Shifts, Interviews, Birthdays, Statutory Holidays)**
   Syncing sensitive HRM events like 'New Monthly Payslip' or 'Leave Approve/Reject' into a single shared company Google Calendar risks exposing private employee data. In Master HRMS, separate Personal Employee Calendar sync (own payslips, shifts, leave) from Team Availability Calendars (approved out-of-office blocks without private leave reasons) and Recruiting Interview Calendars.
