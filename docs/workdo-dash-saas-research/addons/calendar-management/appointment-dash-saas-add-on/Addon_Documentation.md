# Appointment — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/appointment-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Appointment – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage appointments, schedules, and bookings in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/appointment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Appointment |
| **Documented Sections** | 20 |
| **Documentation Word Count** | 2180 words |
| **Embedded Workflow Screenshots** | 16 images |
| **Cross-Module References** | System Setup, Appointment |
| **Detected UI Actions** | View, Schedule, Assign, Approve, Reject, Search, Create, Save Changes, Submit, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup where admins define weekly Appointment Hours (Mon–Sun), Brand Settings (logo, favicon, title, footer), FAQs, Privacy Policy, and Terms & Conditions. Next, admins create reusable intake prompts in Manage Questions (Radio, Dropdown, Text, Checkbox; Required/Active flags) and build Free or Paid appointment types in Manage Active Appointments by setting duration, weekday rules, phone visibility, and dragging selected questions into display order. Admins copy each appointment's public URL via 'Copy Link' and share it with clients. On the branded Frontend Appointment Form, clients browse available slots, answer custom questions, book a time (generating a Unique Code searchable via 'Search Appointment'), and optionally request a callback after completion. Back-office coordinators review incoming Pending entries in Manage Schedules or the Appointment Calendar, assign a Staff member, click Approve or Reject, and later mark appointments Complete—automatically updating the assigned employee's Staff Dashboard, status donut chart, and callback tracker.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Hours, Brand, FAQs & Policies"] --> B["Build Custom Questions & Create Free/Paid Appointments"]
  B --> C["Share Copy Link to Branded Frontend Form"]
  C --> D["Client Books Slot, Answers Questions & Gets Unique Code"]
  D --> E{"Admin Assigns Staff & Reviews Schedule"}
  E -->|"Approve"| F["Show on Staff Dashboard & Mark Complete"]
  E -->|"Reject"| G["Update Status to Rejected on Dashboard"]
  F --> H["Client Optionally Requests Post-Completion Callback"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Custom Question Assembly & Reordering | Admin adds questions from Available to Selected (or uses Add all/Remove all) and drags them to reorder inside Create Appointment | Persists ordered appointment-question pivot mappings alongside Required/Active flags and phone-field toggle | Dynamically compiles the live Frontend Appointment Form displaying only the selected fields and questions in the chosen sequence |
| Frontend Slot Booking & Code Generation | Client opens the copied Appointment Form link, picks an available time slot, answers required custom questions, and submits | Validates required question responses and weekly Appointment Hours bounds, creates a schedule record with Pending status, and generates a Unique Code | Confirms the booking with a searchable Unique Code (usable via 'Search Appointment') and increments Pending counters on Appointment Dashboard and Calendar |
| Staff Assignment & Approval Transition | Admin clicks View on a Pending schedule in Manage Schedules, selects a staff member from Assign User, and clicks Approve or Reject | Updates assigned_user_id and transitions status from Pending to Approved or Rejected, recalculating dashboard bar and donut chart aggregates | Moves the booking onto the assigned employee's Staff Dashboard and monthly calendar (if Approved) and updates the color-coded badge on Appointment Calendar |
| Appointment Calendar Split Day Drill-Down | Admin clicks a date badge on the monthly Appointment Calendar and switches All / Schedule / Callback tabs | Loads all Schedule and Callback records for that date grouped by time slots and filters by selected type toggles | Renders the right-hand day timeline with total counts and individual time-slot cards |
| Post-Completion Callback Submission | After an appointment is marked Complete, the client requests a follow-up callback from the frontend | Links a new Callback record (Pending) to the parent appointment and customer details | Surfaces the entry in Manage Appointment Callbacks (List/Grid view with date/status/appointment filters) and updates Recent Callbacks on the dashboard |


### Documented Data Table Schemas
- **Columns:** Unique Code, Customer (with email and phone), Appointment, Date & Time, Status, and Actions
- **Columns:** Unique Code, Customer (with email and phone), Appointment, Date & Time, Status, and Actions
- **Columns:** Number, Appointment Name, Owner, Appointment Type, and Enabled status


### Documented Lifecycle & Status Transitions
- Status from the dropdown, an Appointment from the dropdown, and a Callback Date range, then click “Apply” to act

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Appointment Management Add-On helps users efficiently manage and monitor appointment schedules within an organization. It includes tools to create appointments, customize appointment types, configure related questions, and oversee schedules and callbacks. This Add-On provides a complete overview through dashboards, list views, and actions, allowing businesses to handle free or paid bookings, approve or reject schedules, and maintain organized appointment records. It also connects to other Add-Ons like Questions and Feedback to enhance the appointment process with user-defined fields and post-appointment feedback.

### How To Install The Add-On?

To Set Up the Appointment Add-On, you can follow this link: Setup Add-On.

### Appointment Dashboard

- The Appointment Dashboard provides an overview of your appointment system with key metrics displayed in cards showing Appointments (with Active/Inactive counts), Schedules (with Today/This Week counts), Callbacks (with Today/This Week counts), and Questions (with Active/Inactive counts).
- The Active Appointment Forms section displays each appointment type as a card, showing its name, pricing badge (Paid or Free), available days, duration, and total schedules booked. Each card includes a “Copy Link” button that copies the form’s link, which you can share to let people book appointments directly from the frontend.
- The Recent Schedules and Recent Callbacks sections display the latest bookings with the person’s name, schedule ID, appointment type, date and time, and status (Complete, Rejected, etc.), with a “View all” link to see the complete list.
- The Schedule & Callback Status chart displays a bar graph comparing Callbacks and Schedules across different statuses (Pending, Approved, Complete, Rejected, and Cancelled), giving you a quick visual breakdown of your appointment activity.

- **UI Screenshot:** `appointment-dash1.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash1.webp))

### Staff Dashboard

- The Staff Dashboard provides an overview of your staff assigned appointment management system with key metrics displayed in cards showing Assigned Schedules, Approved, Completed, and Pending appointments.
- The dashboard features staff Appointment Calendar that displays all scheduled appointment data in a visual monthly calendar format with navigation controls and view options to switch between Month, Week, and Day displays.
- A Status Distribution donut chart shows appointment schedule status data with different segments representing various appointment statuses including Completed, Approved, and Pending categories with their respective counts.
- The My Recent Schedules section displays the most recently assigned appointment schedules, giving you quick access to the latest bookings and their current status.

#### Appointment Calendar

- The Appointment Calendar page allows you to filter data using the Appointment dropdown (All Appointments) and Type dropdown (All) and displays four summary cards at the top: Schedules, Schedule Pending, Callbacks, and Callback Pending, giving you a quick overview of your appointment activity.
- The Calendar panel on the left displays a month view where each date shows a colored badge count for its bookings; badges are color-coded by status: Pending, Approved, Complete, Rejected, and Cancel. Use the arrows to navigate months, or click “Today” to jump back to the current date.
- Clicking a date opens its detailed day view on the right, showing the selected date, a summary of total schedules and callbacks for that day, and a time-slot breakdown listing each booking with its time, name, and appointment type.
- Use the All / Schedule / Callback tabs to filter the day view by type, and use the TYPE toggles at the bottom to show or hide Schedule and Callback entries on the timeline.

#### Manage Schedules

- The Manage Schedules page displays a table of all schedules with columns for Unique Code, Customer (with email and phone), Appointment, Date & Time, Status, and Actions. (Pending, Approved, Rejected, Complete, Cancel).
- In the Actions column, you can use the view option to see the schedule details and the delete option to remove it.
- When you click the view option, it opens the Schedule Details popup, showing the Unique Code, Name, Email, Phone, Date, Time, Appointment, Assigned User, Status, and Type (Paid or Free) for that schedule, along with a Questions & Answers section listing the customer’s responses to the appointment form.
- If the schedule is Pending, select a user from the Assign User dropdown, then click “Approve” to accept the schedule or “Reject” to decline it. If the schedule is Approved, click “Complete” to mark the appointment as finished once it’s been carried out.
- Use the Search bar to find a specific schedule, and toggle between list view and grid view using the icons. Apply filters by Status, Appointment, and Appointment Date range, then click “Apply” to activate the filters or “Clear” to reset them.

#### Appointment Callbacks

- The Manage Appointment Callbacks page displays a table of all callbacks with columns for Unique Code, Customer (with email and phone), Appointment, Date & Time, Status, and Actions. In the Actions column, you can use the view option to see the callback details and the delete option to remove it.
- Use the Search bar to find a specific callback, and toggle between list view and grid view using the icons. Apply filters by selecting a Status from the dropdown, an Appointment from the dropdown, and a Callback Date range, then click “Apply” to activate the filters or “Clear” to reset them.

#### Manage Active Appointments

- To create a new appointment, click the “Create” button to open the Create Appointment form. Under Basic Information, enter the Appointment Name, select the Appointment Type from the dropdown (Paid or Free), enter the Duration in minutes, and choose the Available Days from the dropdown. You can also toggle Phone Enabled on to collect the customer’s phone number and toggle Active on to make the appointment bookable.
- Under Questions & Custom Fields, click on a question from the Available list to add it to the Selected list, or use the “Add all” and “Remove all” shortcuts; once added, drag a question to reorder it. Click “Create” to save the appointment, or “Cancel” to discard your changes.
- The Manage Active Appointments page displays each appointment type as a card, showing its name, description, duration, availability, pricing badge (Paid or Free), phone collection status, available days, total schedules, and total questions.
- Each card includes a “Copy Link” button to copy the form’s link, along with a calendar icon to view the appointment’s calendar, a view option to preview the form, an edit option to modify it, and a delete option to remove it. Clicking the Schedules count on a card opens “View Schedules” for that appointment.
- Use the Search bar to find a specific appointment, and use the All / Paid / Free tabs to filter appointments by pricing type.

#### Manage Questions

- To create a new question, click the “Create” button to open the Create Question form. Enter the question, and select the Question Type from the dropdown (Radio, Dropdown, Text, or Checkbox). If you select Radio, Dropdown, or Checkbox, an Available Answers section appears. Click “+ Add Answer” to add each answer option.
- Toggle Required on if the customer must answer the question, and toggle Active on to show it in the appointment form. Click “Create” to save the question or “Cancel” to discard your changes.
- The Manage Questions page displays a summary line at the top showing Total, Active, Inactive, Required, and Optional question counts. Below that, each question is displayed as a card showing its Question Type badge, the question text, its available answer options (or a “Free text answer” note for text-type questions), and its Optional/Required and Active/Inactive status. Each card includes Design and Preview links at the top, along with an edit icon and a delete icon.
- Use the Search bar to find a specific question. Apply filters by selecting a Question Type from the dropdown, a Required filter, and a Status filter, then click “Apply” to activate the filters or “Clear” to reset them.

- **UI Screenshot:** `appointment-dash2.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash2.webp))

### System Setup

The System Setup section manages appointment hours, brand settings, FAQ settings, privacy policy, and terms & conditions sections.

#### Appointment Hours

- The Appointment Hours section allows you to set your weekly business hours for accepting appointments. For each day (Monday through Sunday), enter the Start Time and End Time, or toggle Day off to mark that day as unavailable for bookings. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `appointment-dash3.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash3.webp))

#### Brand Settings

- The Brand Settings section allows you to configure the basic branding of your appointment platform. In this section, you can upload the Logo and Favicon by clicking “Browse” and enter the Title Text and Footer Text. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `appointment-dash4.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash4.webp))

#### FAQ Settings

- The FAQ Settings section allows you to manage the frequently asked questions shown on your appointment website. In this section, you can enter the FAQ Title and FAQ Description shown above the questions. To add a new question, click “+ Add Question,” then enter the Question Title and Question Description for that item, and use the delete option to remove an item if no longer needed. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `appointment-dash5.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash5.webp))

- **UI Screenshot:** `appointment-dash6.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash6.webp))

#### Privacy Policy

- The Privacy Policy section allows you to manage the privacy policy shown to customers on your appointment website. Toggle Enable Privacy Policy on to display it, then write or edit the Privacy Policy Content using the rich text editor, which supports formatting options like bold, italic, underline, alignment, lists, and links. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `appointment-dash7.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash7.webp))

- **UI Screenshot:** `appointment-dash8.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash8.webp))

#### Terms & Conditions

- The Terms & Conditions section allows you to manage the terms shown to customers on your appointment website. Toggle Enable Terms & Conditions on to display it, then write or edit the Terms & Conditions Content using the rich text editor, which supports formatting options like bold, italic, underline, alignment, lists, and links. After entering all required details, click the Save Changes button to apply the updates.

- **UI Screenshot:** `appointment-dash9.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash9.webp))

- **UI Screenshot:** `appointment-dash10.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash10.webp))

### Manage Appointment

- To create a new appointment, click the “Create” button on the appointment management page. Enter the appointment name and select the appointment type as either Free or Paid. Choose the weekday when this appointment will be available and set the enable or disable status for phone fields.
- Set the duration for the appointment and add questions from the Question section by selecting the checkbox option for questions and custom fields.
- Use the appointment enable or disable toggle checkbox to control whether the appointment is shown to clients. Once all details are filled, click “Submit” to create the appointment.
- The list page shows all appointments in a table with columns for Number, Appointment Name, Owner, Appointment Type, and Enabled status. The Calendar View button displays all appointments in calendar format and shows the appointment list.
- Actions available include View Schedule, Copy Link to copy the appointment page link, View to show appointment details, Edit to modify appointment details, and Delete to remove appointments.

- **UI Screenshot:** `appointment-dash11.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash11.webp))

#### Appointment Form (Frontend)

- This section allows users to view and submit appointment forms on the frontend (user-facing side).
- The logo, favicon, title text and footer text added in Brand Settings are displayed here. The “Search Appointment” button can be used to find appointment details
- By clicking “Copy link,” you can see the appointment form details. This “Copy Link” button is what you will need to copy from the Manage Appointment section.
- While creating an appointment in the Manage Appointment section, enable or disable specific fields (like Phone), and include any custom questions configured from the Manage Question section. These selected options will be visible on the frontend when the appointment form is opened by the user.
- The form displays available timeslots according to the duration you set when creating the appointment in the Manage Appointment section. When clients select a date, available timeslot options will appear for that specific date, allowing them to choose their preferred time slot.
- In the footer, the text from Brand Settings will be displayed along with the Privacy Policy and Terms & Conditions, if they are enabled from System Setup.

- **UI Screenshot:** `appointment-dash12.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash12.webp))

#### Manage Question

- To create a new question, click the “Create” button.
- Enter the question name and choose the question type (radio, dropdown, text, or checkbox).
- For non-text types, provide the available answer options.
- Use toggle checkboxes to mark the question as required and to enable or disable it.
- The list page displays all questions in a table with the following columns: No, Question, Question Type, Required Answer, and Enabled.
- You can also edit or delete any existing question from this page.

- **UI Screenshot:** `appointment-dash13.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash13.webp))

#### Manage Schedule

- On the Manage Schedule page, view all scheduled appointments and related details.
- The table includes these columns: No, Name, Date, Start Time, End Time, Appointments (linked from the Appointment section), Owner, and Status (Pending, Approved, Complete, Reject).
- You can assign the users while the status is pending.
- Under the Actions column, click “View” to see appointment details. You can also update the status to “Complete”.

- **UI Screenshot:** `appointment-dash14.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash14.webp))

#### Manage Appointment Callback

- This section helps track callbacks related to existing appointments.
- The list shows all callback schedules in a table with columns: No, Name, Date, Start Time, End Time, Appointments (from the Appointment section), Owner, and Status (Pending, Approved, Complete, Reject).
- Under the Action column, click “View” to open appointment details or choose Delete to remove a callback entry.
- You can request the appointment callback from the frontend side after the appointment is completed.

- **UI Screenshot:** `appointment-dash15.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash15.webp))

- **UI Screenshot:** `appointment-dash16.webp` — appointment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash16.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (16 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 8 product images and 16 documentation screenshots, Appointment offers one of the most polished UIs in Batch 3: dedicated Admin and Staff dashboards combining KPI cards, bar graphs (Schedule vs Callback Status), and donut charts; a split-pane Appointment Calendar with color-coded day counts on the left and a tabbed slot timeline on the right; card-based Active Appointments with Copy Link / Preview / Calendar icons; and a clean multi-section System Setup CMS. Note the documentation still retains legacy duplicate sections ('Manage Appointment' alongside refreshed 'Manage Active Appointments'), indicating a major v7.9–v8.0 UI modernization.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Appointment Dashboard | `appointment-dash1.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash1.webp) |
| 2 | Manage Questions | `appointment-dash2.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash2.webp) |
| 3 | Appointment Hours | `appointment-dash3.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash3.webp) |
| 4 | Brand Settings | `appointment-dash4.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash4.webp) |
| 5 | FAQ Settings | `appointment-dash5.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash5.webp) |
| 6 | FAQ Settings | `appointment-dash6.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash6.webp) |
| 7 | Privacy Policy | `appointment-dash7.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash7.webp) |
| 8 | Privacy Policy | `appointment-dash8.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash8.webp) |
| 9 | Terms & Conditions | `appointment-dash9.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash9.webp) |
| 10 | Terms & Conditions | `appointment-dash10.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash10.webp) |
| 11 | Manage Appointment | `appointment-dash11.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash11.webp) |
| 12 | Appointment Form (Frontend) | `appointment-dash12.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash12.webp) |
| 13 | Manage Question | `appointment-dash13.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash13.webp) |
| 14 | Manage Schedule | `appointment-dash14.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash14.webp) |
| 15 | Manage Appointment Callback | `appointment-dash15.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash15.webp) |
| 16 | Manage Appointment Callback | `appointment-dash16.webp` | appointment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/appointment-dash/appointment-dash16.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 August 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Appointment Add-on : Appointment Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Appointment Add-on : Appointment Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Appointment Add-on : Appointment Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Appointment Updated
- **v2.3** (August 25th 2023) [Added]: Add-on : Appointment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Staff-Specific Availability Buffers, Capacity Limits, and Automated Round-Robin Assignment

Currently business hours are defined globally in System Setup and staff are only assigned manually after a booking arrives in Pending status—risking double-booking a consultant across overlapping slots. Introduce per-staff working schedules, pre/post buffer minutes, real-time busy-time lookup against Google/Outlook Calendar, and optional round-robin auto-assignment upon booking.

### 6.2 [UX & UI] Add Client Self-Service Reschedule/Cancel Links and Timezone Auto-Detection

Clients can search an appointment by Unique Code or request a callback only after completion, but lack a self-service reschedule/cancel flow or timezone display. Auto-detect browser IANA timezone on the frontend booking widget and include signed reschedule/cancel links with configurable cutoff windows (e.g., 24h notice).

### 6.3 [Architecture & API] Auto-Provision Video Links (Google Meet/Zoom) on Appointment Approval

Approved appointments do not natively trigger meeting-link generation from the companion Google Meet or Zoom add-ons. Emit an `AppointmentApproved` domain event that automatically creates a virtual meeting room and emails `.ics` invites with join links to both client and assigned staff.

### 6.4 [Master HRMS Integration] Power Candidate Interview Scheduling and Employee HR Consultation Bookings

In Master HRMS, reuse this slot-booking + custom intake question + Staff Dashboard engine for two internal HR workflows: (1) self-service Candidate Interview Scheduling synced to Hiring Managers' calendars, and (2) internal Employee HR Desk appointments (benefits counseling, onboarding Q&A, grievance hearings).
