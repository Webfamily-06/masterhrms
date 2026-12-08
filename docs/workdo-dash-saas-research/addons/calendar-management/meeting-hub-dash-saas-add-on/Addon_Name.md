# Meeting Hub — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Meeting Hub |
| **Full Marketplace Title** | Meeting Hub – Dash SaaS Add-On |
| **SEO Positioning Headline** | Meeting Hub Software for Agenda and Minutes Management |
| **Slug / Product ID** | `meeting-hub-dash-saas-add-on` (WP ID: `10276`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #97 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 54 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 March 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/meeting-hub-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/meeting-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MeetingHub |
| **Captured Media Assets** | 7 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 947 Words |

---

## 2. Core Add-On Function

Centralizes cross-departmental meeting scheduling, Call/SMS communication logging, and structured meeting minutes tracking across WorkDo Dash SaaS's vertical and core add-ons. Unlike pure video-link tools, Meeting Hub acts as an enterprise system of record for meeting agendas, auto-calculated call/meeting durations, multi-image attachments, discussion comments, notes, follow-up tasks with deadlines, and time-series meeting volume analytics across Accounting, CRM, HRM, School, Legal, Agriculture, Property, and Hospital entities.

### Primary Roles & Actors
- **Department / Operations Manager**
- **Account / CRM / HR Coordinator**
- **Meeting Organizer & Minute-Taker**
- **Cross-Module Contact (Employee, Client, Vendor, Lead, Doctor, Tenant, Advocate, Parent)**

### Key Functional Capabilities
- Manage Meeting Types taxonomy builder allowing organizations to classify meetings (e.g., board sessions, client reviews, internal standups) with search, edit, and delete controls
- Cross-module Manage Meeting directory linking meetings directly to entities across Accounting (Client, Vendor), CRM (Lead), HRM (Employee), School (Parent), Legal Case (Advocate), Agriculture (Agriculture User), Property (Tenants), and Hospital (Doctor)
- Structured Manage Meeting Minutes capture supporting Call/SMS log types (with auto-filled contact phone numbers and Twilio-powered instant SMS sending), auto-calculated duration from Start/End times, Priority, Status, Completed flag, and Important marker
- Rich Minute Detail workspace featuring top summary counters (attachments, comments, notes, tasks), editable meeting description, multi-image upload (view/download/delete), threaded comments, persistent notes, and deadline-bound action tasks
- Meeting Report analytics screen providing Start/End Date Range filtering (Apply/Clear) and an interactive 30-day/period Meeting Trends line chart with hover point counts

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `CRM` · `Project` · `Twilio` · `Lead`

---

## 3. High-Level Add-On Flow

Setup begins on Manage Meeting Types by defining custom meeting categories (e.g., Board Meeting, Client Discovery, HR Review) and optionally enabling the Twilio Add-On if instant SMS logging is required. In Manage Meeting, organizers click Create, select the target source Module (such as HRM Employee, CRM Lead, or Accounting Client/Vendor), pick participants, Meeting Type, Subject, Location, and Description, and save the meeting entry. From any meeting row, clicking 'Meeting Minutes' opens minute logging where users pick the meeting contact, choose Log Type (Call or SMS with auto-filled phone number and instant Call/Send triggers), record Start and End times (auto-computing duration), and assign Priority, Status, Completion, and Importance flags. Clicking View inside Manage Meeting Minutes opens the collaborative record page to maintain descriptions, upload image attachments, log comments and notes, and assign follow-up tasks with deadlines. Leadership monitors meeting cadence over custom date ranges via the Meeting Report line chart.

```mermaid
flowchart TD
  A["Configure Meeting Types & Optional Twilio SMS Add-On"] --> B["Create Meeting Linked to Source Module Entity & Users"]
  B --> C["Open Meeting Minutes & Select Contact + Log Type Call/SMS"]
  C --> D["Trigger Call or Twilio SMS & Auto-Calculate Duration"]
  D --> E["Set Priority, Status, Completed & Important Flags"]
  E --> F["Open Minute Detail: Add Description, Images, Notes & Tasks"]
  F --> G["Analyze Volume Peaks in Date-Filtered Meeting Report Chart"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Cross-Module Entity Hydration | Organizer selects a Module (e.g., Accounting, CRM, HRM, Hospital, Property, Legal) inside Create Meeting | Resolves the module's corresponding contact directory (Client/Vendor, Lead, Employee, Doctor, Tenants, Advocate) and populates the user selection dropdown | Displays live domain contacts from the chosen add-on and binds the meeting record to that cross-module entity |
| Meeting Minutes Call/SMS Auto-Fill & Duration Calculation | User opens 'Meeting Minutes' from a meeting row, picks a contact user, chooses Call or SMS log type, and enters Start and End times | Auto-populates the selected user's phone number, validates Twilio Add-On availability for SMS dispatch, and computes duration from End Time minus Start Time | Displays calculated meeting duration and enables one-click Call or Twilio SMS Send actions directly from the minute form |
| Collaborative Minute Record Expansion | User clicks View on a row in Manage Meeting Minutes and uploads images, posts comments, adds notes, or assigns tasks with deadlines | Persists child attachment, comment, note, and task records linked to the minute ID and recalculates top summary counters | Updates the General section counters (attachments, comments, notes, tasks) and renders inline view/download/delete controls |
| Meeting Trends Report Filtering | Manager selects Start Date and End Date on Meeting Report and clicks Apply (or Clear) | Aggregates meeting counts grouped by date across the filtered interval | Redraws the Meeting Trends line chart displaying exact per-date hover tooltips to identify activity peaks and dips |


---

## 5. Changelog & Version History

- **Published:** 01 March 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Meeting Hub Add-on : Meeting Hub Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Meeting Hub Add-on : Meeting Hub Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Meeting Hub Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Meeting Hub Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Auto-Distribute PDF Meeting Minutes & Sync Action Tasks to Core Project/To-Do Modules**
   Tasks created inside Meeting Minutes live in an isolated sub-list rather than feeding into the assignee's main Project or To-Do workspace, and finalized minutes must be manually shared. Add a one-click 'Export & Email Minutes PDF' action to all attendees plus automatic push of assigned minute tasks into the platform's central Task/Reminder queue.

2. **[Architecture & API] Integrate Video Conferencing & Calendar Sync (Google Meet / Zoom / Outlook)**
   Meeting Hub tracks physical locations and Twilio Call/SMS logs, yet lacks native launch/sync bridges to WorkDo's own Google Meet, Zoom, or Calendar add-ons. Allow meetings created in Meeting Hub to optionally generate a Google Meet/Zoom link and sync to calendars so scheduled sessions and post-meeting minutes share one canonical record.

3. **[UX & UI] Support Rich Document Attachments (PDF/DOCX/Audio) and Structured Agenda Templates**
   The attachments section explicitly highlights uploading multiple images, limiting utility for board decks, contracts, or call recordings. Expand attachment MIME support to PDFs, spreadsheets, and audio recordings, and introduce reusable Agenda/Minutes Markdown templates per Meeting Type.

4. **[Master HRMS Integration] Standardize 1:1 Performance Check-Ins, Disciplinary Hearings & Exit Interview Minutes**
   Because Meeting Hub already connects to HRM Employees, Master HRMS can elevate it into a compliant HR Case & 1:1 Minutes Repository—adding private/confidential visibility levels (Manager + HR only), mandatory employee sign-off on disciplinary/PIP minutes via Signature, and chronological display on the Employee Profile timeline.
