# Dance Academy — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/dance-academy-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Dance Academy – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage dance classes, schedules, and student activities in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/dance-academy-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DanceAcademy |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 2150 words |
| **Embedded Workflow Screenshots** | 13 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, View, Schedule, Pay, List View |

---

## 2. End-to-End Functional Flow Explanation

Academy directors configure Dance Styles (assigning instructors) and Class Levels under System Setup, create leveled courses with Max Capacity and tuition fees in Manage Dance Class, and schedule individual studio sessions in Dance Class Schedule (Scheduled -> Completed/Postponed/Cancelled). Front-desk staff enroll students in Dance Learners with photos, ID proofs, and medical notes, then click Fees Payment on the learner row to log tuition into Manage Fees Payments (confirming payment locks the learner record and updates Monthly Fees Collection and Paid/Pending/Overdue KPIs). Instructors mark daily Present/Half Day/Absent Clock In/Out entries in Manage Attendances, while coordinators organize recitals and showcases linking multiple classes onto the interactive calendar in Manage Dance Events.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["System Setup: Dance Styles (Instructors) & Class Levels"] --> B["Create Dance Classes (Fees, Max Capacity) & Session Schedules"]
  B --> C["Enroll Dance Learners (Photo, ID Proof, Medical Notes)"]
  C --> D["Trigger Fees Payment from Learner Row to Record Receipt"]
  D --> E["Confirm Fee Payment to Auto-Lock Learner Record & Update Revenue"]
  B --> F["Record Daily Learner Attendance (Clock In/Out, Present/Absent)"]
  B --> G["Plan Multi-Class Dance Events on Month/Week/Day Calendar"]
  F --> H["Monitor Today's Absents, Overdue Fees & Style Mix on Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Class & Schedule Configuration | Director saves an Active Dance Class (with Style, Level, Fees, Max Capacity) and adds dated sessions in Dance Class Schedule | Registers course curriculum metadata and session timetable states (Scheduled, Completed, Postponed, Cancelled) | Active classes populate learner enrollment and event multi-select dropdowns; schedules display in list/grid views filterable by Status |
| Learner Enrollment & Fee Locking | Admin enrolls a Dance Learner and confirms their tuition payment via the learner's Fees Payment button | Generates clickable Receipt ID in Manage Fees Payments, links Bank Account, and locks the associated learner record against post-payment tampering | Updates Paid/Pending/Overdue Fees KPI cards, Monthly Fees Collection chart, and Learners by Dance Style graph |
| Daily Attendance Telemetry | Staff records a learner's Date, Clock In, Clock Out, and Status (Present, Half Day, or Absent) in Manage Attendances | Persists daily attendance entry and recalculates current-day absence count | Today's Absents summary card on the Dance Academy Dashboard refreshes immediately |
| Recital & Event Calendar Sync | Coordinator creates a Dance Event with Poster, Event Date/Time, Coordinator, and multiple selected Dance Classes | Binds participating classes to the showcase timeline and updates Total Events count | Event renders interactively on the Month, Week, and Day calendar views and filterable Manage Dance Events table |
| Receipt Audit Retrieval | Administrator clicks a clickable Receipt ID link in Manage Fees Payments | Retrieves full linked learner, class, bank account, reference, and settlement status record | Displays full fee payment details for parent inquiry resolution or accounting verification |


### Documented Data Table Schemas
- **Columns:** Dance Style, Instructors, Status, and Actions
- **Columns:** Class ID, Name, Dance Style, Class Level, Fees, Duration, Status, and Actions
- **Columns:** Dance Class Name, Class Date, Start Time, End Time, Status, and Actions
- **Columns:** Photo, Name, Registration Date, Dance Style, Class Name, Status, and Actions
- **Columns:** Learner Name, Clock In, Clock Out, Date, Status, and Actions
- **Columns:** Receipt ID, Learner Name, Class Name, Amount, Payment Date, Payment Status, and Actions
- **Columns:** Poster, Title, Event Date, Status, and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown to set it as Active or Inactive

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Dance Academy Add-On is a comprehensive management solution designed to streamline the day-to-day operations of a dance academy. It covers everything from system configuration to learner and class management, with dedicated modules for dance styles, class levels, schedules, attendance, fee payments, and events. The built-in dashboard provides real-time visibility into key metrics such as total classes, learner enrollment, and fee collection status, helping academy managers make informed decisions and keep operations running smoothly from one centralized platform.

### How to Install the Add-On?

To Set Up the Dance Academy Add-On, you can follow this link: Setup Add-On.

### How to use the Dance Academy Add-On?


#### Dance Academy Dashboard

- The Dance Academy Dashboard provides a complete overview of your academy’s operations at a glance. The dashboard displays key performance metrics through various widgets and charts.
- At the top of the dashboard, you’ll find seven important summary cards showing Total Classes, Total Learners, Total Events, Today’s Absents, Paid Fees, Pending Fees, and Overdue Fees.
- The Monthly Fees Collection chart displays fees collected over the course of the year, allowing you to track revenue trends month by month. This helps you identify growth patterns, monitor peak collection periods, and assess the overall financial health of your academy across the year.
- The Learners by Dance Style chart provides a visual breakdown of learner enrollment distributed across different dance styles, giving you an at-a-glance understanding of which styles are most popular. Alongside this, the Today’s Absent Learners panel displays a list of learners who are marked absent for the current day, or confirms when no absences have been recorded.
- The Recent Payments panel lists the latest fee transactions along with the learner name, receipt ID, payment date, and amount paid. This allows you to quickly review recent financial activity and keep track of incoming payments across your learner base.
- The Today’s Classes panel displays all dance classes scheduled for the current day, giving you a quick snapshot of the day’s session activity. If no classes are scheduled, the panel will reflect that accordingly, helping you stay informed about your daily operations at all times.

- **UI Screenshot:** `dance-academy-dash1.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash1.webp))

- **UI Screenshot:** `dance-academy-dash2.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash2.webp))

- For staff members, the dashboard presents a focused view tailored to day-to-day operational needs. At the top, four summary cards display Total Classes, Total Learners, Total Events, and Today’s Absents, giving staff a quick snapshot of current academy activity.
- The Learners by Dance Style chart provides a visual breakdown of learner enrollment across different dance styles. The Today’s Absent Learners panel highlights any learners marked absent for the current day, while the Today’s Classes panel shows all sessions scheduled for the day.
- The Upcoming Events panel lists forthcoming events along with their location, date, and current status, helping staff stay informed about planned academy activities.

- **UI Screenshot:** `dance-academy-dash3.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash3.webp))

#### System Setup


##### Dance Styles

- To create a new Dance Style, click the “Create” button on the Dance Styles page. Enter the Dance Style name in the text field. Select the Status from the dropdown to set it as Active or Inactive. Select one or more Instructors from the Instructors dropdown (from the user list) to assign them to the dance style, then click Create to save the record.
- The list page displays all dance styles in a table with columns for Dance Style, Instructors, Status, and Actions. Status will show as either Active or Inactive, reflecting the current availability of that dance style within the system.
- In the Actions column, use the Edit to update any dance style information. Use the Delete to permanently remove the dance style from the system.

- **UI Screenshot:** `dance-academy-dash4.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash4.webp))

##### Class Levels

- To create a new Class Level, click the “Create” button on the Class Levels page. Enter the class level Name in the text field, then click Create to save the record.
- The list page displays all class levels in a table with a Name column and an Actions column.
- In the Actions column, use the Edit to update the class level name. Use the Delete to permanently remove the class level from the system.

- **UI Screenshot:** `dance-academy-dash5.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash5.webp))

#### Manage Dance Class

- To create a new Dance Class, click the “Create” button on the Manage Dance Class page. Enter the class Name in the text field. Select the Class Level and Dance Style from their respective dropdowns (these are configured from the Class Levels and Dance Styles sections in System Setup). Select the Instructor from the dropdown to assign them to the class.
- Enter the Location where the class will be held and set the Max Capacity to define the maximum number of students allowed. Select the Start Date using the date picker and choose the Duration from the dropdown. Enter the Fees amount and use the Status dropdown to set the class as Active or Inactive. Optionally, add any relevant Notes before clicking Create to save the record.
- The list page displays all dance classes in a table with columns for Class ID, Name, Dance Style, Class Level, Fees, Duration, Status, and Actions. Status will show as either Active or Inactive, reflecting the class’s current availability.
- Use the search bar to quickly locate a specific class by Class ID or Name. Click Filters to expand the filter panel, then apply filters using the Dance Style dropdown, the Class Level dropdown, and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the View to see the full class profile and associated details. Use the Edit to update any class information, and the Delete to permanently remove the dance class from the system.

- **UI Screenshot:** `dance-academy-dash6.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash6.webp))

#### Dance Class Schedule

- To create a new Dance Class Schedule, click the “Create” button on the Manage Dance Class Schedule page. Select the Dance Class from the dropdown (comes from the Manage Dance Class section). Select the Class Date using the date picker, then set the Start Time and End Time using the time pickers to define the session duration.
- Enter the Location where the session will take place. Use the Status dropdown to set the schedule as Scheduled, Completed, Postponed, or Cancelled. Optionally, add any relevant Notes before clicking Create to save the record.
- The list page displays all scheduled sessions in a table with columns for Dance Class Name, Class Date, Start Time, End Time, Status, and Actions. Status will show as Scheduled, Completed, Postponed, or Cancelled, reflecting the current state of each session.
- Use the search bar to quickly locate a specific schedule by Dance Class Name. Click Filters to expand the filter panel, then apply a filter using the Status dropdown to narrow down results. Click Apply to activate the filter or Clear to reset it. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the View to see the full schedule details. Use the Edit to update any schedule information, and the Delete to permanently remove the schedule from the system.

- **UI Screenshot:** `dance-academy-dash7.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash7.webp))

#### Dance Learners

- To create a new Dance Learner, click the “Create” button on the Manage Dance Learners page. Enter the learner’s Name and select the Registration Date using the date picker. Enter the Contact Number and Email address. Select the Birth Date using the date picker and use the Status dropdown to set the learner as Active or Inactive. Select the Gender using the radio buttons (Male, Female, or Other).
- Select the Dance Style and Dance Class from their respective dropdowns (these come from the Dance Styles and Manage Dance Class sections). Upload a Photo and Id Proof by clicking the Browse button for each. Enter the learner’s Address and optionally add any Medical Notes before clicking Create to save the record.
- The list page displays all dance learners in a table with columns for Photo, Name, Registration Date, Dance Style, Class Name, Status, and Actions. Status will show as either Active or Inactive, reflecting the learner’s current enrollment state. The Name column supports sorting to help organize records.
- Use the search bar to quickly locate a specific learner by name. Click Filters to expand the filter panel, then apply filters using the Dance Style dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- Use the ID Proof to view the learner’s uploaded identification document. Use the View to see the full learner profile. Use the Edit to update learner information, and the Delete to permanently remove the learner from the system.

- **UI Screenshot:** `dance-academy-dash8.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash8.webp))

- In the Actions column, use the Fees Payment to record a fee payment for the learner. In the Fees Payment modal, the Learner Name, Dance Class, and Fees Amount are pre-filled based on the learner’s profile.
- Select the Payment Date, enter a Reference Number, and select the Bank Account from the dropdown. Optionally, add payment Notes before clicking Pay Fees to confirm. Note that once payment is made, the learner record cannot be edited or deleted.

- **UI Screenshot:** `dance-academy-dash9.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash9.webp))

#### Manage Attendances

- To create a new Attendance record, click the “Create” button on the Manage Attendances page. Select the Learner from the dropdown (comes from the Manage Dance Learners section).
- Select the Date using the date picker and use the Status dropdown to mark the attendance as Present, Half Day, or Absent. Set the Clock In and Clock Out times using the respective time pickers, then click Create to save the record.
- The list page displays all attendance records in a table with columns for Learner Name, Clock In, Clock Out, Date, Status, and Actions. Status will show as Present, Half Day, or Absent, reflecting the learner’s attendance for that session.
- Use the search bar to quickly locate attendance records by learner name. Click Filters to expand the filter panel, then apply filters using the Date picker and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, use the Edit to update any attendance information, and the Delete to permanently remove the attendance record from the system.

- **UI Screenshot:** `dance-academy-dash10.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash10.webp))

#### Manage Fees Payments

- In the Payment section, the displayed data reflects the records created from the Learner page via the Fees Payment button in the Action column.
- The Manage Fees Payments page displays all fee payment records in a table with columns for Receipt ID, Learner Name, Class Name, Amount, Payment Date, Payment Status, and Actions.
- Receipt IDs are displayed as clickable links for quick access to the full payment record. Payment Status will show as Paid, Pending, or Cancelled, reflecting the current state of each transaction.
- Use the search bar to quickly locate a specific payment by Receipt ID or Learner Name. Click Filters to expand the filter panel and narrow down results as needed.
- In the Actions column, available options vary based on the Payment Status. For Pending payments, use the Mark as Paid to confirm and update the payment status to Paid, and the Cancelled to cancel the payment.
- The View to see the full payment details, and the Delete to permanently remove the record. For Paid and Cancelled payments, only the View is available, as these records are locked from further modification.

- **UI Screenshot:** `dance-academy-dash11.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash11.webp))

#### Manage Dance Events

- To create a new Dance Event, click the “Create” button on the Manage Dance Events page. Enter the event Title and select the Coordinator from the dropdown (from the user list). Enter the Location and select the Event Date using the date picker.
- Set the Time using the time picker and use the Status dropdown to set the event as Upcoming, Completed, or Cancelled. Select one or more Dance Classes from the dropdown (comes from the Manage Dance Class section). Upload a Poster image by clicking the Browse button. Optionally, add a Description before clicking Create to save the record.
- The list page displays all dance events in a table with columns for Poster, Title, Event Date, Status, and Actions. Status will show as Upcoming, Completed, or Cancelled, reflecting the current state of each event.
- Use the search bar to quickly locate a specific event by name. Click Filters to expand the filter panel, then apply filters using the Event Date picker and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- Toggle between List View and Calendar View using the view buttons at the top right. In Calendar View, events are displayed on an interactive calendar with Month, Week, and Day views.
- An All Events panel on the right displays a chronological list of all events alongside their dates and statuses. Events are color-coded on the calendar based on their status for quick visual reference.
- In the Actions column, use the View to see the full event details. Use the Edit to update any event information, and the Delete to permanently remove the event from the system.

- **UI Screenshot:** `dance-academy-dash12.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash12.webp))

- **UI Screenshot:** `dance-academy-dash13.webp` — Dance Academy ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash13.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (13 screenshots)

> [!TIP]
> **Visual UX Review:** Across 13 product and 13 documentation screenshots, Dance Academy offers a polished back-office school management interface notable for its seven-card financial/attendance dashboard (separating Paid, Pending, and Overdue Fees alongside Today's Absents), clickable Receipt ID links, list/grid views on sessions, and an interactive Month/Week/Day Dance Events calendar.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dance Academy Dashboard | `dance-academy-dash1.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash1.webp) |
| 2 | Dance Academy Dashboard | `dance-academy-dash2.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash2.webp) |
| 3 | Dance Academy Dashboard | `dance-academy-dash3.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash3.webp) |
| 4 | Dance Styles | `dance-academy-dash4.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash4.webp) |
| 5 | Class Levels | `dance-academy-dash5.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash5.webp) |
| 6 | Manage Dance Class | `dance-academy-dash6.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash6.webp) |
| 7 | Dance Class Schedule | `dance-academy-dash7.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash7.webp) |
| 8 | Dance Learners | `dance-academy-dash8.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash8.webp) |
| 9 | Dance Learners | `dance-academy-dash9.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash9.webp) |
| 10 | Manage Attendances | `dance-academy-dash10.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash10.webp) |
| 11 | Manage Fees Payments | `dance-academy-dash11.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash11.webp) |
| 12 | Manage Dance Events | `dance-academy-dash12.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash12.webp) |
| 13 | Manage Dance Events | `dance-academy-dash13.webp` | Dance Academy | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dance-academy-dash/dance-academy-dash13.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 August 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Dance Academy Center Updated
- **v6.7** (August 27th 2025) [Added]: Add-on : Dance Academy Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Decouple Tuition Invoice Locking from Learner Profile Edits & Automate Recurring Billing

Lock only the finalized Fee Payment receipt snapshot rather than freezing the entire Dance Learner record (allowing medical notes, contacts, or multi-class upgrades to be edited), and add automated monthly/term recurring fee generation with Stripe/PayPal parent payment links.

### 6.2 [UX & UI] Session-Linked Batch Roll-Call Attendance & Studio Room Conflict Checker

Link Manage Attendances directly to specific `Dance Class Schedule` session IDs with one-click batch class roll-call (and student QR check-in) instead of single-learner forms, and validate `Location` + `Start/End Time` to prevent double-booking studio floors.

### 6.3 [Workflow & Automation] Enforce Max Capacity Waitlists & Automated Absentee/Overdue Parent Alerts

Actively enforce `Max Capacity` on Manage Dance Class with automatic waitlist promotion when a seat opens, and send automated WhatsApp/SMS/email alerts to parents when a minor learner is marked Absent or when tuition moves into Overdue Fees.

### 6.4 [Security & Compliance] Protected Medical Notes Access, Guardian Consent & Recital Media Releases

Restrict sensitive Learner `Medical Notes` and `ID Proof` files with field-level RBAC encryption, and capture digital guardian emergency contacts, injury liability waivers, and event photo/video consent forms during enrollment.

### 6.5 [Master HRMS Integration] Choreographer Per-Class Pay, Substitute Tracking & Instructor Certification Sync

Bind Dance Style Instructors and Event Coordinators directly to Master HRMS Employee/Contractor records so Completed Dance Class Schedules drive per-session teaching fees, substitute-instructor pay swaps, and child-safety background check expiries.
