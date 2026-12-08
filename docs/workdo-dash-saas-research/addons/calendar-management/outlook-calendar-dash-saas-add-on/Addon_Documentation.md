# Outlook Calendar — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/outlook-calendar-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Outlook Calendar – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Outlook Calendar integration in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/outlook-calendar-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OutlookCalendar |
| **Documented Sections** | 27 |
| **Documentation Word Count** | 661 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Invoice, Contract, Workflow, Zoom, Google Meet, Appointment, Procurement, Lead, Deal |
| **Detected UI Actions** | Save Changes, Sync, Create, Approve, Reject, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings > Outlook Calendar Settings, where the Company Admin enables the 'Enable Outlook Calendar Integration' toggle, copies the displayed Redirect URI into Microsoft Azure App Registration under Authorised Redirect URIs, enters the Azure Client ID, Client Secret, and Tenant ID (or 'common' for multi-tenant), and saves changes. During day-to-day workflows across integrated modules (such as creating a Rota shift, scheduling a Recruitment Interview, approving HRM Leave, setting a Legal Hearing Date, or issuing a Sales Invoice), users flip the 'Sync to Outlook Calendar' toggle on the form. Upon saving or approving, the system calls Microsoft's API in real time to push the event into the connected Outlook Calendar while also exposing it inside the platform's Outlook Calendar screen, where users switch between Month/Week/Day views, filter by module or event type, and click color-coded event bars to view details.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Azure Entra ID OAuth Configuration | Admin toggles Enable Outlook Calendar Integration, supplies Client ID, Client Secret, Tenant ID ('common' or tenant GUID), and clicks Save Changes | Persists Microsoft OAuth application credentials and binds the redirect URI for token exchange | Activates Microsoft Graph calendar connectivity and injects the 'Sync to Outlook Calendar' toggle into supported module creation/approval forms |
| Real-Time Event Push on Creation/Approval | User submits a supported form (e.g., HRM Leave Approve/Reject, Recruitment Interview Schedule, Rotas Shift, or Sales Invoice) with 'Sync to Outlook Calendar' enabled | Refreshes/acquires Microsoft Graph OAuth bearer token and POSTs formatted calendar event payload to the Outlook Calendar REST endpoint | Creates the event in Microsoft Outlook in real time and surfaces a color-coded labeled bar (e.g., Sales Invoice entry) inside the Outlook Calendar view |
| Calendar View Switching & Module Filtering | User selects a module event type from the dropdown and switches between Month, Week, Day, or Today controls | Queries synced events for the selected timeframe and event-type filter | Highlights selected dates and renders filtered color-coded event bars across the calendar grid |
| Event Detail Inspection | User clicks on a specific date or individual color-coded event bar on the Outlook Calendar grid | Fetches full metadata for the linked module event record | Highlights the active date cell and opens the event's detail panel/modal |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Outlook Calendar integration allows users to sync events between their product calendar and their Microsoft Outlook account. This integration helps keep all scheduled activities updated across both platforms, ensuring that important meetings, tasks, appointments, and reminders are never missed. By using secure Microsoft authentication and real-time synchronization, users can manage all events from one centralized calendar view without maintaining separate schedules.

### How To Install the Add-On?

To Set Up the Outlook Calendar Add-On, you can follow this link: Setup Add-On.

### How to Use the Outlook Calendar Add-On?


#### Setting configuration

- To activate this Add-On, navigate to the settings page and find the Outlook Calendar Settings section. Toggle Enable Outlook Calendar Integration to allow events to be synced with Microsoft Outlook Calendar.
- Once enabled, note the redirect URL displayed on the page. This URL must be added to your Azure App Registration under the “Authorised redirect URIs” section.
- Enter your Client ID, Client Secret, and Tenant ID in the fields provided. Use “common” for the Tenant ID if you want multi-tenant support, or enter your specific tenant ID.
- To help you generate these credentials, the settings page includes a “Setup Instructions” guide with the following steps:
- After entering all required details, click the Save Changes button to apply the updates. Once connected, the Authentication Status will update from “Not Authenticated” to reflect a successful connection with Microsoft.

- **UI Screenshot:** `outlook-calendar-dash1.webp` — outlook calendar ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash1.webp))

### Outlook Calendar

- The Outlook Calendar page displays a Calendar radio button along with a dropdown to view events from All modules or filter by a specific event type.
- Use the Month, Week, or Day view toggles, along with the left/right arrows and the Today button, to navigate between different time periods.
- The calendar grid displays all your synced events by date, with each event shown as a colored bar labeled with its title, such as Sales Invoice entries tagged with their respective invoice numbers.
- Clicking on any date highlights that day on the grid, and clicking on an individual event allows you to view its details.

- **UI Screenshot:** `outlook-calendar-dash2.webp` — outlook calendar ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash2.webp))

### Syncing Events

- To ensure that an event is synced with your Outlook Calendar, the Sync to Outlook Calendar toggle must be enabled while creating or approving the event. This option is available during event creation and, in some cases, at the approval stage for workflow-based events. Only events with this sync option enabled will be pushed to Outlook and appear on your Outlook Calendar.
- Once enabled, events are automatically synced in real time using Microsoft’s secure API. Synced events can be viewed directly inside the platform, and Outlook events can also be managed from the calendar interface. The system automatically refreshes authentication tokens to maintain uninterrupted synchronization.

- **UI Screenshot:** `outlook-calendar-dash3.webp` — outlook calendar ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash3.webp))

For example, if you enable the Create User setting from General, then the notification via Outlook Calendar will be sent to that particular user when the user is created.

#### Supported Add-Ons and Event Types


#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Base

- Sales Invoice
- Purchase Invoice

#### Appointment

- New Appointment
- Appointment Status

#### CMMS

- Work Order Request
- New Supplier
- New POs
- Work Order Assigned
- New Component
- New Location
- New Pms

#### Contract

- New Contract

#### Google Meet

- Google Meet

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Legal Case Management

- Hearing Date

#### Procurement

- Procurement Interview Schedule

#### Recruitment

- Interview Schedule

#### Rotas

- Rota

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### School / Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Time Table

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Team Workload

- Holiday

#### To Do

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### vCard

- vCard Appointment

#### Zoom Meeting

- New Zoom Meeting

So, this is how you can use the Outlook Calendar Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product images and 3 doc screenshots, the UI intentionally mirrors the Google Calendar add-on's clean grid ergonomics while adapting Settings to Microsoft Azure's Client ID/Secret/Tenant ID + Redirect URI schema. The main screen presents a module dropdown filter, Calendar radio switch, Month/Week/Day toolbar, and a date grid filled with crisp color-coded event bars (note a minor documentation copy-paste artifact where the To Do section repeats Project's four event bullets, signaling manual doc maintenance).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting configuration | `outlook-calendar-dash1.webp` | outlook calendar | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash1.webp) |
| 2 | Outlook Calendar | `outlook-calendar-dash2.webp` | outlook calendar | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash2.webp) |
| 3 | Syncing Events | `outlook-calendar-dash3.webp` | outlook calendar | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-calendar-dash/outlook-calendar-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 September 2024 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.6** (May 29th 2026) [Updated]: Add-on : Outlook Calendar Updated
- **v5.1** (September 25th 2024) [Added]: Add-on : Outlook Calendar Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Microsoft Graph Change Notification Subscriptions (Webhooks) & Delta Sync

Real-time push currently fires only on creation/approval; subsequent edits, cancellations, or reschedules made inside Outlook Desktop/Mobile do not sync back into WorkDo, and Azure client secrets expire periodically without warning. Implement Microsoft Graph delta queries, change-notification webhooks, and a secret-expiry health monitor in Settings.

### 6.2 [Security & Compliance] Support Per-Employee Delegated OAuth Scopes and Least-Privilege Microsoft Entra Consent

Using a single tenant-wide Outlook connection conflates personal schedules with company-wide ERP events (like Payslips or Hearing Dates). Allow individual employees to link their own Microsoft 365 accounts via least-privilege `Calendars.ReadWrite` delegated permissions with explicit disconnect/revoke controls.

### 6.3 [Workflow & Automation] Unify Google Calendar and Outlook Calendar Behind a Single Multi-Provider Calendar Sync Engine

Maintaining separate Calendar (Google) and Outlook Calendar add-ons duplicates UI grids and event-hook logic across 18+ modules. Abstract calendar sync into a unified Calendar Sync Engine supporting Google, Microsoft 365/Outlook, and CalDAV providers with per-module default auto-sync rules (eliminating repetitive manual toggles).

### 6.4 [Master HRMS Integration] Enable Automated Microsoft Teams Meeting Links & Out-of-Office (OOF) Auto-Replies on Approved Leave

For Microsoft 365 enterprises adopting Master HRMS, extending the Azure Graph connection allows approved HRM Leave to automatically set Outlook Free/Busy status to OOF (Out of Office) and lets Recruitment Interview Schedules automatically attach a Microsoft Teams join link alongside the Outlook invite.
