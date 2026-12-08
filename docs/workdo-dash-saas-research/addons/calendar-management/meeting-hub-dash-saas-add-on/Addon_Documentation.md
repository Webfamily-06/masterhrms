# Meeting Hub — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/meeting-hub-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Meeting Hub – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to schedule and manage meetings in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/meeting-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MeetingHub |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 947 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | HRM, Accounting, CRM, Project, Twilio, Lead |
| **Detected UI Actions** | Send, Create, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup begins on Manage Meeting Types by defining custom meeting categories (e.g., Board Meeting, Client Discovery, HR Review) and optionally enabling the Twilio Add-On if instant SMS logging is required. In Manage Meeting, organizers click Create, select the target source Module (such as HRM Employee, CRM Lead, or Accounting Client/Vendor), pick participants, Meeting Type, Subject, Location, and Description, and save the meeting entry. From any meeting row, clicking 'Meeting Minutes' opens minute logging where users pick the meeting contact, choose Log Type (Call or SMS with auto-filled phone number and instant Call/Send triggers), record Start and End times (auto-computing duration), and assign Priority, Status, Completion, and Importance flags. Clicking View inside Manage Meeting Minutes opens the collaborative record page to maintain descriptions, upload image attachments, log comments and notes, and assign follow-up tasks with deadlines. Leadership monitors meeting cadence over custom date ranges via the Meeting Report line chart.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Meeting Types & Optional Twilio SMS Add-On"] --> B["Create Meeting Linked to Source Module Entity & Users"]
  B --> C["Open Meeting Minutes & Select Contact + Log Type Call/SMS"]
  C --> D["Trigger Call or Twilio SMS & Auto-Calculate Duration"]
  D --> E["Set Priority, Status, Completed & Important Flags"]
  E --> F["Open Minute Detail: Add Description, Images, Notes & Tasks"]
  F --> G["Analyze Volume Peaks in Date-Filtered Meeting Report Chart"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cross-Module Entity Hydration | Organizer selects a Module (e.g., Accounting, CRM, HRM, Hospital, Property, Legal) inside Create Meeting | Resolves the module's corresponding contact directory (Client/Vendor, Lead, Employee, Doctor, Tenants, Advocate) and populates the user selection dropdown | Displays live domain contacts from the chosen add-on and binds the meeting record to that cross-module entity |
| Meeting Minutes Call/SMS Auto-Fill & Duration Calculation | User opens 'Meeting Minutes' from a meeting row, picks a contact user, chooses Call or SMS log type, and enters Start and End times | Auto-populates the selected user's phone number, validates Twilio Add-On availability for SMS dispatch, and computes duration from End Time minus Start Time | Displays calculated meeting duration and enables one-click Call or Twilio SMS Send actions directly from the minute form |
| Collaborative Minute Record Expansion | User clicks View on a row in Manage Meeting Minutes and uploads images, posts comments, adds notes, or assigns tasks with deadlines | Persists child attachment, comment, note, and task records linked to the minute ID and recalculates top summary counters | Updates the General section counters (attachments, comments, notes, tasks) and renders inline view/download/delete controls |
| Meeting Trends Report Filtering | Manager selects Start Date and End Date on Meeting Report and clicks Apply (or Clear) | Aggregates meeting counts grouped by date across the filtered interval | Redraws the Meeting Trends line chart displaying exact per-date hover tooltips to identify activity peaks and dips |


### Documented Data Table Schemas
- **Columns:** Name and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Meeting Hub Add-On is designed to simplify the entire process of managing meetings within your organization. It provides a structured system where users can create, schedule, and track meetings with ease, ensuring that no important discussion or decision is missed. With features like meeting details, participant management, agenda tracking, and status updates, the Add-On helps teams stay organized and focused. Whether for internal discussions, client presentations, or project reviews, Meeting Hub serves as a centralized space to plan, conduct, and monitor meetings efficiently. The Meeting Hub Add-On makes it easier for both administrators and team members to get the most out of the system.

### How To Install The Add-On?

To Set Up the Meeting Hub Add-On, you can follow this link: Setup Add-On.

### How To Use The Meeting Hub Add-On?


#### Manage Meeting

- On the meeting list page, you can easily create the meeting lists with the help of the create button given at the top. Just select the Module from the dropdown, select the users from the dropdown based on the selected module and generated from the users page, select the meeting type from the dropdown that is generated from the Meeting type module, enter the location, enter the meeting subject, and add the description last.
- Once you add the meeting list, it will be included in the list of meeting lists, including the details like module, from, user, meeting type, subject, and location. Besides all the details, you will see an action column from where you can see meeting minutes, view, edit, and delete buttons.

- **UI Screenshot:** `meeting-hub-dash1.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash1.webp))

- If you click on the “meeting minutes” button, first of all, you can choose the meeting user which you added on Meeting List, log type (Call/SMS), select the user, start time, end time, duration (auto-generate based on selected start time and end time range), phone, and you can also call that phone number whenever you want by clicking “Call” button, it’s appear when selected log type call. If you selected log type SMS, then Write Your SMS Here and the “Send” button appears. Select the status of the meeting minutes, select the priority from the dropdown, note, then you need to select whether the meeting is completed or not, and beside that, you will need to select whether the meeting is important or not.

- **UI Screenshot:** `meeting-hub-dash2.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash2.webp))

#### Manage Meeting Minutes

- The meeting minutes that you create on the meeting list page will be visible on this page. Here you will see the details like module, contact user, meeting type, log type, start time, end time, duration, priority, and an action column from where you can view or delete the meeting minutes whenever you want.

- **UI Screenshot:** `meeting-hub-dash3.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash3.webp))

- When you click on the view button, you will see several details over there. First comes the general section, where you can see the number of attachments, the number of comments, the number of notes, the number of tasks, and other details like subject, module, user, and type.
- Then you will get to see the start time, end time, duration, note, priority, status, see whether the meeting is completed or not, and lastly, you will see whether it is important or not.
- Then you will see the meeting description. You can add or edit the description whenever you want. Then comes the section for attachments, where you will upload multiple images and a list of attachments with view, download, and delete buttons.

- **UI Screenshot:** `meeting-hub-dash4.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash4.webp))

- After this comes the section for comments, where you can add the comments you want to add. Once the comments are sent, they will be visible below the comment box, and you can delete the comment whenever you want. After this comes the section for notes, where you can add notes and delete them whenever you want.
- At last, you will see the section of tasks where you can see the list of tasks, including the details like task name, priority, date & time, status, and action column from where you can edit or delete the task details. You can also create new tasks with the help of the create button given at the top of the tasks section. You just need to add the details like name, date, time, select the priority from the dropdown, and the status

- **UI Screenshot:** `meeting-hub-dash5.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash5.webp))

#### Meeting Report

- The Meeting Report page displays a Date Range section at the top, where you can set a Start Date and End Date, then click Apply to filter the report, or Clear to reset the range.
- Below that, the Meeting Trends section shows a line chart of your meeting volume over the selected date range, with each point on the graph representing the number of meetings held on that day.
- Hover over any point on the chart to view the exact meeting count for that specific date, making it easy to spot peaks and dips in activity throughout the month.

- **UI Screenshot:** `meeting-hub-dash6.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash6.webp))

#### Manage Meeting Types

- To create a new meeting type, click the “Create” button on the Manage Meeting Types page. In the Create Meeting Type window, enter a Name and click “Create” to save it.
- The Manage Meeting Types page shows a table of your meeting types with columns for Name and Actions. Use the Search bar to find a specific meeting type by name.
- In the Actions column, click the edit option to update a meeting type’s name, or click the delete option to trash it.

- **UI Screenshot:** `meeting-hub-dash7.webp` — Meeting Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash7.webp))

#### Note:

- You will only be able to send SMS if the Twilio Add-On is enabled on your platform.
- Here is a list of some Add-Ons that we can easily connect to with the Meeting Hub Add-On.

#### Accounting

- Client
- Vendor

#### CRM

- Lead

#### HRM

- Employee

#### School-Institute Management

- Parent

#### Legal Case Management

- Advocate

#### Agriculture Management

- Agriculture User

#### Property Management

- Tenants

#### Hospital Management

- Doctor


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 7 product and 7 doc screenshots, Meeting Hub utilizes a clean four-screen architecture: a simple Name/Actions table for Meeting Types, a cross-module Manage Meeting table with inline 'Meeting Minutes' triggers, a rich Minute Detail page topped by summary stat badges above tabbed/stacked panels for Description, Image Attachments, Comments, Notes, and Tasks, and a dedicated Meeting Report screen pairing a date-range filter card with an interactive trend line graph.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Meeting | `meeting-hub-dash1.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash1.webp) |
| 2 | Manage Meeting | `meeting-hub-dash2.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash2.webp) |
| 3 | Manage Meeting Minutes | `meeting-hub-dash3.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash3.webp) |
| 4 | Manage Meeting Minutes | `meeting-hub-dash4.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash4.webp) |
| 5 | Manage Meeting Minutes | `meeting-hub-dash5.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash5.webp) |
| 6 | Meeting Report | `meeting-hub-dash6.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash6.webp) |
| 7 | Manage Meeting Types | `meeting-hub-dash7.webp` | Meeting Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/meeting-hub-dash/meeting-hub-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 March 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Meeting Hub Add-on : Meeting Hub Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Meeting Hub Add-on : Meeting Hub Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Meeting Hub Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Meeting Hub Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Auto-Distribute PDF Meeting Minutes & Sync Action Tasks to Core Project/To-Do Modules

Tasks created inside Meeting Minutes live in an isolated sub-list rather than feeding into the assignee's main Project or To-Do workspace, and finalized minutes must be manually shared. Add a one-click 'Export & Email Minutes PDF' action to all attendees plus automatic push of assigned minute tasks into the platform's central Task/Reminder queue.

### 6.2 [Architecture & API] Integrate Video Conferencing & Calendar Sync (Google Meet / Zoom / Outlook)

Meeting Hub tracks physical locations and Twilio Call/SMS logs, yet lacks native launch/sync bridges to WorkDo's own Google Meet, Zoom, or Calendar add-ons. Allow meetings created in Meeting Hub to optionally generate a Google Meet/Zoom link and sync to calendars so scheduled sessions and post-meeting minutes share one canonical record.

### 6.3 [UX & UI] Support Rich Document Attachments (PDF/DOCX/Audio) and Structured Agenda Templates

The attachments section explicitly highlights uploading multiple images, limiting utility for board decks, contracts, or call recordings. Expand attachment MIME support to PDFs, spreadsheets, and audio recordings, and introduce reusable Agenda/Minutes Markdown templates per Meeting Type.

### 6.4 [Master HRMS Integration] Standardize 1:1 Performance Check-Ins, Disciplinary Hearings & Exit Interview Minutes

Because Meeting Hub already connects to HRM Employees, Master HRMS can elevate it into a compliant HR Case & 1:1 Minutes Repository—adding private/confidential visibility levels (Manager + HR only), mandatory employee sign-off on disciplinary/PIP minutes via Signature, and chronological display on the Employee Profile timeline.
