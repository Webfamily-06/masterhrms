# Call Hub — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/call-hub-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Call Hub – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage calls, call logs, and communication records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/call-hub-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CallHub |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 1107 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | HRM, Accounting, CRM, Twilio, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, Search, View, Edit, Delete, Send, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins under Call Hub > Manage Call Types, where admins define reusable communication categories (e.g., Interview Screening, Collection Follow-up, Support Callback) and configure cross-module event hooks (such as HRM New Monthly Payslip, Leave Approve/Reject, CRM New Lead/Deal, Accounting New Customer/Vendor). In core operations, staff open Manage Call Lists, click Create, bind a target Module/record, assign a User, pick Call Type and Direction (Inbound/Outbound/Other), and enter Subject/Description. As calls or SMS interactions occur, agents open Call History from the list's Actions column to log individual contact attempts with phone numbers, log type, start/end timestamps, duration, priority, status, and notes, expandable inline per call list. Finally, supervisors monitor team throughput in Call Report via KPI cards and 7/30/90-day Line or Bar trend charts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Define Custom Call Types in Manage Call Types"] --> B["Create Call List: Select Module, Assignee, Type & Direction"]
  B --> C["Display Summary KPIs: Total, Inbound, Outbound & Types"]
  C --> D["Open Call History & Initiate Call or SMS Follow-Up"]
  D --> E["Log Contact, Start/End Time, Duration, Priority, Status & Notes"]
  E --> F["Search & Filter Expandable History by Phone, Note or Type"]
  E --> G["Aggregate Call vs SMS Metrics in Call Report"]
  G --> H["Analyze 7/30/90-Day Trends via Line or Bar Charts"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Call Type Taxonomy Creation | Admin enters a Name in Create Call Type modal and clicks Create | Validates uniqueness and inserts the custom category into Call Types master lookup | Adds the new Call Type to the table and populates it immediately inside Call List creation and Call History filter dropdowns |
| Call List Creation & Cross-Module Binding | User selects Module (e.g., HRM, CRM, Accounting), Assignee, Call Type, Direction (Inbound/Outbound/Other), and Subject, then submits | Associates the call plan with the target module entity and assigned staff user, and recalculates top summary card counters | Renders the new entry in Manage Call Lists table (Module, Subject, Assigned To, Call Type, Direction, Date, Actions) and increments Total/Inbound/Outbound KPI cards |
| Call History Expansion & Filtering | User clicks the expand arrow on a call list entry or filters by phone number/note and All Types dropdown | Queries child call/SMS execution records linked to the parent call list matching search and type predicates | Expands an inline sub-table displaying Contact, Assigned To, Log Type, Start Time, Duration, Status, Priority, and row Actions |
| Call Outcome & Timestamp Logging | Agent records a completed call or SMS interaction with priority, status, and follow-up notes | Calculates elapsed call duration from start/end timestamps, persists the interaction log, and updates report aggregates | Appends the timestamped record to Call History and refreshes overall activity metrics |
| Reporting Period & Chart Mode Switch | Supervisor clicks Last 7 days / Last 30 days / Last 90 days or switches between Line Chart and Bar Chart on Call Report | Re-aggregates call and SMS log counts by day bucket and computes Avg/Day KPI over the selected range | Updates the 4 KPI summary cards and re-renders the Call Trends visualization in the selected chart style |


### Documented Data Table Schemas
- **Columns:** Module, Subject, Assigned To, Call Type, Direction, Date, and Actions
- **Columns:** Contact, Assigned To, Log Type, Start Time, Duration, Status, Priority, and Actions
- **Columns:** Name and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Call Hub Add-On lets you manage your organization’s calling activity in one place. Create call lists to plan and assign calls or SMS to your team across modules like Accounting, CRM, and HRM, then log the outcome of each interaction through Call History, complete with start and end times, duration, status, and priority. Organize your calls using customizable Call Types, and track overall performance through the Call Report, which gives you a quick summary of total, inbound, and outbound calls along with trends over time.

### How To Install The Add-On?


### How To Use The Call Hub Add-On?

After purchasing and installing the Call Hub Add-On, open the sidebar menu and search for Call Hub.

Click on the Call Hub menu, and you will see the following options: Call List, Call History, Report, and Call Types. Each section helps you manage different aspects of your business communication.

#### Manage Call Lists

- To create a new call list, click the “Create” button on the Manage Call List page. Select a Module from the dropdown. Available modules include Accounting (Client, Vendor), CRM (Lead, Deal), HRM (Employee, Award), and other enabled modules.
- Then select a User to assign the call to; if the user doesn’t exist yet, click the “Create user” link to add one on the fly (comes from the user management). Select a Call Type from the dropdown, or click “Create call type” to add a new one (comes from the Call Types).
- Select a Call Direction from the dropdown (Inbound, Outbound, or Other), enter a Subject, and optionally enter a Description. Click “Create” to save the call list, or “Cancel” to discard it.
- The Manage Call Lists page displays four summary cards at the top: Total Calls, Inbound, Outbound, and Call Types, giving you a quick overview of your calling activity.
- Below that, the page shows a table of your call lists with columns for Module, Subject, Assigned To, Call Type, Direction, Date, and Actions. Use the Search bar to find a specific call list by subject, user, or call type, and use the All Modules and All Call Types dropdowns to filter the list.
- In the Actions column, you can click the Call History option to create a new call history record, View to see the call details, Edit to update the call, or Delete to remove it.
- When you click the Call History option to open the Call History window, you can record the details of the call and track what happened during the conversation. You can switch between two types of call history.
- Select Call Users from the field to choose one or more users to log this call or SMS. Select a Log Type: Call or SMS.
- If you select Call, fill in Start Time, End Time (Duration is calculated automatically in HH:MM:SS format), User, Phone with a phone option to place a call directly, Status, Priority, Note, Completed (Yes/No), and Important (Yes/No). Click “Create” to save the call log, or “Cancel” to discard it.
- If you select SMS, fill in Start Time, End Time (Duration is calculated automatically in HH:MM:SS format), User, Phone (formatted as +[country code][phone number]), and Write Your SMS Here, then click “Send SMS” to send the message directly. Fill in Status, Priority, and Note. Click “Create” to save the SMS log, or “Cancel” to discard it.

- **UI Screenshot:** `call-hub-dash1.webp` — call hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash1.webp))

#### Manage Call History

- You can access the Manage Call History page by clicking the “Call History” option in the Actions column of the Manage Call Lists page. This opens the call history records associated with that specific call list entry.
- At the top of the page, use the Search bar to find a record by note or phone number, then click “Search” to filter the results. Use the filter All Types dropdown to filter by Call or SMS, the All Status dropdown to filter by Completed, Busy, No Answer, or Cancelled, and the All Priority dropdown to filter by High, Medium, or Low.
- The page displays a list of call list entries, each showing the Subject, the Module it belongs to (Employee, Client, and so on), the Call Type, the Direction (Inbound or Outbound), and a count badge showing the number of call history records logged against it.
- Click the arrow next to an entry to expand it and view its call history records in a table with columns for Contact, Assigned To, Log Type, Start Time, Duration, Status, Priority, and Actions.
- The Contact column shows the contact’s name and phone number. The Log Type column indicates whether the record is a Call or an SMS. The Duration column displays the calculated call or message length in HH:MM:SS format.
- In the Actions column, click the eye icon to view the call history record, or click the trash icon to delete it.

- **UI Screenshot:** `call-hub-dash2.webp` — call hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash2.webp))

#### Call Report

- The Call Report page displays four summary cards at the top: Total Calls, Inbound, Outbound, and Avg/Day, giving you a quick overview of your overall calling activity.
- Below that, the Call Trends section shows a chart of your call volume over time. Use the Last 7 days, Last 30 days, or Last 90 days buttons to quickly change the time range, or click the date range field to select a custom range.
- On the right side of the Call Trends section, use the two options to switch between a line chart view and a bar chart view of the same data.

- **UI Screenshot:** `call-hub-dash3.webp` — call hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash3.webp))

#### Manage Call Types

- To create a new call type, click the “Create” button on the Manage Call Types page. In the Create Call Type window, enter a Name and click “Create” to save it.
- The Manage Call Types page shows a table of your call types with columns for Name and Actions. Use the Search bar to find a specific call type by name.
- In the Actions column, click the edit option to update a call type’s name, or click the delete option to trash it.

- **UI Screenshot:** `call-hub-dash4.webp` — call hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash4.webp))

> [!NOTE]
> Note:

- You will only be able to send SMS if the Twilio module is enabled on your platform.
- Here is a list of some Add-Ons that we can easily connect to with the Call Hub Add-On.

#### Accounting

- New Customer
- New Revenue
- New Vendor
- Bank Transfer Payment Status Updated

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### School-Institute Management

- New Teacher
- New Admissions
- New Parents
- New Students
- New Homework
- New Time Table

#### Agriculture Management

- Agriculture User

#### Property Management

- Tenants

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

So, this is how you can use the Call Hub Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 7 product screenshots and 4 documentation screenshots (upgraded in v7.9 and v8.3 for UI polish and RTL), Call Hub presents a 4-item sidebar submenu (Call List, Call History, Report, Call Types). Both Manage Call Lists and Call Report open with a 4-card KPI strip at the top; Call History features an accordion-style expandable nested table with search/type filters, while Call Report combines quick-range toggle buttons (7/30/90 days) with an interactive dual-mode Line/Bar chart widget.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Call Lists | `call-hub-dash1.webp` | call hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash1.webp) |
| 2 | Manage Call History | `call-hub-dash2.webp` | call hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash2.webp) |
| 3 | Call Report | `call-hub-dash3.webp` | call hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash3.webp) |
| 4 | Manage Call Types | `call-hub-dash4.webp` | call hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/call-hub-dash/call-hub-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Call Hub Add-on : Call Hub Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Call Hub Add-on : Call Hub Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Call Hub Updated
- **v2.8** (October 6th 2023) [Added]: Add-on : Call Hub Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Native WebRTC Click-to-Call & Automated Telephony CDR Sync

Integrate directly with Twilio Voice/Programmable SIP or Exotel webhooks so clicking a contact number places an in-browser WebRTC call and automatically captures real call duration, disposition, and call recording URLs instead of relying on manual agent logging.

### 6.2 [Master HRMS Integration] Candidate Screening & Employee Wellness Check-In Integration

Bind Call Hub directly to Master HRMS Recruitment pipelines and Employee Helpdesk cases so recruiter phone screens automatically appear on the applicant's hiring timeline and trigger next-stage interview scheduling.

### 6.3 [Security & Compliance] Call Recording Consent Disclosure, DNC Scrubbing & PII Masking

Add Do-Not-Call (DNC) opt-out flags per contact, regional call-recording consent checklists, and role-based phone number masking so non-authorized staff cannot export raw employee or customer phone directories.

### 6.4 [Workflow & Automation] Follow-Up Callback Reminders & Outcome-Driven Task Triggers

Allow logging a call status such as 'No Answer' or 'Callback Requested' with a scheduled follow-up timestamp that automatically creates a To-Do reminder and calendar alert for the assigned agent.
