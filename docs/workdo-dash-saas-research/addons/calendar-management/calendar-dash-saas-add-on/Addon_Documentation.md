# Calendar — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-calendar-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Calendar – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync events and manage schedules with Google Calendar in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-calendar-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Calendar |
| **Documented Sections** | 19 |
| **Documentation Word Count** | 600 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Invoice, Contract, Google Calendar, Zoom, Appointment, Lead, Deal |
| **Detected UI Actions** | Sync, Save Changes, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup takes place under Settings > Google Calendar Settings, where the Company Admin flips 'Enable Google Calendar Integration', follows the embedded 'How to get Google Calendar JSON File' instructions in Google Cloud Console, enters the target Google Calendar ID, uploads or pastes the OAuth 2.0 Service Account JSON file, and clicks Save Changes. During ongoing operations across integrated add-ons (General, HRM, CRM, Project, Sales, Appointment, CMMS, Hospital, School, To Do, Zoom, Contract), users creating or approving supported records (such as Leave Approve/Reject, New Milestone, or New Sales Invoice) enable the 'Sync to Google Calendar' toggle to push the event to Google Calendar while also populating the internal ERP calendar. Users visit Manage Calendar to inspect KPI cards (Today's Events, Total Events, Upcoming Events, Event Types), toggle between internal and Google calendars, filter by module/event type, switch Month/Week/Day views, and monitor the Today and Upcoming Events right-hand panels.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Google Service Account Credential Configuration | Admin enables Google Calendar Integration, enters Calendar ID, uploads/pastes JSON credentials, and clicks Save Changes | Validates JSON structure and service account keys, persists encrypted/stored credential configuration for the company workspace | Activates Google Calendar API syncing and reveals the 'Sync to Google Calendar' toggle on supported module creation/approval forms |
| Opt-In Cross-Module Event Push | User creates a supported entity (e.g., HRM New Event, Leave Approval, Project Milestone, or Zoom Meeting) with 'Sync to Google Calendar' toggled ON | Constructs a Google Calendar event payload with title, start/end timestamps, and module metadata, authenticates via service account JWT, and calls Google Calendar insert API | Creates the event in the linked Google Calendar and records it in the platform calendar database |
| Calendar Source & Event-Type Filtering | User selects Internal vs Google Calendar radio button and chooses a specific Event Type from the filter dropdown | Queries either local cross-module event tables or fetches live events from Google Calendar API filtered by module/event type | Re-renders the Month/Week/Day grid, updates the four top KPI cards, and refreshes the Today and Upcoming Events side panels |
| High-Density Day Overflow Inspection | Multiple cross-module events fall on the same date and user clicks the '+X more' link | Expands hidden event records for that calendar date slot | Opens a popover/day breakdown listing all event titles and times scheduled on that date |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Calendar Add-On helps you view and manage events from different Add-Ons in one place. It supports two calendar types: the internal calendar from your system and Google Calendar. You can search and filter events by event type and calendar type. If Google Calendar is enabled, events can be synced automatically during creation or approval by using the “Sync to Google Calendar” toggle.

### How to Install the Add-On?

To Set Up the Google Calendar Add-On, you can follow this link: Setup Add-On.

### How to use the Google Calendar Add-On?


#### Setting configuration

- To activate this Add-On, navigate to the settings page and find the Google Calendar Settings section. Toggle Enable Google Calendar Integration to allow events to be synced with Google Calendar.
- Once enabled, enter your Google Calendar ID, then upload your Google Calendar JSON File, either by choosing a file or pasting your Google OAuth 2.0 service account JSON configuration directly into the box provided.
- To help you generate this JSON file, the settings page includes a “How to get Google Calendar JSON File” guide with the following steps:
- After entering all required details, click the Save Changes button to apply the updates and start the synchronization process.

- **UI Screenshot:** `calendar-dash1.webp` — calendar document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash1.webp))

#### Manage Calendar

- The Manage Calendar page displays four summary cards at the top: Today’s Events, Total Events, Upcoming Events, and Event Types, giving you a quick overview of your calendar activity.
- Use the Calendar radio button along with the dropdown to view events from All modules or filter by a specific event type. Use Month, Week, or Day views, and Today to navigate.
- The calendar grid displays all your events by date, with each event showing its title and time; if there are more events on a given day than can be shown, a “+X more” link appears to view the rest.
- On the right, the Today panel lists events scheduled for the current day, the Upcoming Events panel shows events coming up over the next few days along with their dates and times, and the By Type panel breaks down your total events by category, showing the count for each.

- **UI Screenshot:** `calendar-dash2.webp` — calendar document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash2.webp))

#### Google Calendar with Events Sync

- To make sure new events are synced with your Google Calendar, enable the “Sync to Google Calendar” toggle during event creation or event approval.
- Only events with this toggle turned on will be added to your connected Google Calendar.

- **UI Screenshot:** `calendar-dash3.webp` — calendar document ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash3.webp))

- So, this is how you can integrate the Google Calendar with your platform.

For example, if you enable the create user setting from General, then the notification via Calendar will be sent to that particular user when the user is created.

#### Here is the list of Add-Ons and their Event types you can sync with Google Calendar:


#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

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

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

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

#### To Do

- New To Do
- Complete To Do

#### Zoom Meeting

- New Zoom Meeting

#### Contract

- New Contract

So, this is how you can use the Calendar Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 5 product images and 3 doc screenshots, Manage Calendar delivers a modern workspace layout: four top summary metric cards above a split canvas pairing a main Month/Week/Day calendar grid (with module dropdown filter, Calendar type radio switch, and '+X more' links) on the left with stacked Today and Upcoming Events panels on the right. Settings uses a single-panel configuration form embedding inline Google JSON setup documentation.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting configuration | `calendar-dash1.webp` | calendar document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash1.webp) |
| 2 | Manage Calendar | `calendar-dash2.webp` | calendar document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash2.webp) |
| 3 | Google Calendar with Events Sync | `calendar-dash3.webp` | calendar document | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/calendar-dash/calendar-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Calendar Add-on : Calendar Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Calendar Add-on : Calendar Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Calendar Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Calendar Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Migrate from Shared Service Account JSON Keys to Per-User OAuth 2.0 & Encrypt Private Keys

Uploading a single static Google Service Account JSON file per company creates a long-lived private key security risk, shares one company calendar across all staff, and violates least-privilege governance. Replace static service account JSON uploads with per-user OAuth 2.0 Authorization Code flow with refresh-token rotation and KMS-encrypted secret storage.

### 6.2 [Architecture & API] Implement Two-Way Webhook Synchronization (Google Push Channels) & Conflict Handling

Sync is currently one-way at creation/approval time—if a meeting or interview is rescheduled or cancelled inside Google Calendar, the ERP record becomes stale, and vice versa if edited without re-toggling sync. Store Google `event_id` and `etag` mappings, propagate ERP updates/deletes automatically, and subscribe to Google Calendar watch webhooks for bidirectional sync.

### 6.3 [UX & UI] Support Color-Coded Module Legends, Quick-Create on Grid Click, and ICS Subscription Feeds

With 12+ modules feeding one calendar (from Monthly Payslips to Hospital Appointments and Sales Invoices), visual clutter rises rapidly. Assign distinct semantic color tokens per module with multi-select visibility checkboxes, allow clicking an empty slot to quick-create an event, and expose tokenized read-only `.ics` feeds for Apple/Thunderbird users.

### 6.4 [Master HRMS Integration] Build Privacy-Aware HR Team Calendars (Leave, Shifts, Interviews, Birthdays, Statutory Holidays)

Syncing sensitive HRM events like 'New Monthly Payslip' or 'Leave Approve/Reject' into a single shared company Google Calendar risks exposing private employee data. In Master HRMS, separate Personal Employee Calendar sync (own payslips, shifts, leave) from Team Availability Calendars (approved out-of-office blocks without private leave reasons) and Recruiting Interview Calendars.
