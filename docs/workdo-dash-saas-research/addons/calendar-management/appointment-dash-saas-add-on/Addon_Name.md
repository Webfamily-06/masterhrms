# Appointment — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Appointment |
| **Full Marketplace Title** | Appointment – Dash SaaS Add-On |
| **SEO Positioning Headline** | Appointment Scheduling Software for Staff Availability |
| **Slug / Product ID** | `appointment-dash-saas-add-on` (WP ID: `3607`) |
| **Primary Category** | Calendar Management (`calendar-management`) |
| **All Categories** | Calendar Management |
| **Catalog Popularity Rank** | #26 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 157 sales · 4.8/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 August 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/appointment-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/appointment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Appointment |
| **Captured Media Assets** | 8 Product Images · 16 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 2180 Words |

---

## 2. Core Add-On Function

Provides an end-to-end client appointment scheduling, intake questionnaire, staff assignment, and post-appointment callback management suite for WorkDo Dash SaaS. It combines a branded public self-booking portal supporting both Free and Paid appointment types with dual Admin and Staff dashboards, real-time weekly business-hour slot validation, approval workflows, and a structured callback loop for missed or follow-up consultations.

### Primary Roles & Actors
- **Appointment System Administrator**
- **Assigned Staff / Consultant**
- **Booking Coordinator / Approver**
- **External Client / Customer**

### Key Functional Capabilities
- Dual role-specific dashboards: Appointment Dashboard (Active/Inactive appointment metrics, Active Appointment Forms cards, Recent Schedules/Callbacks, Schedule vs Callback Status bar chart) and Staff Dashboard (Assigned/Approved/Completed KPIs, monthly Staff Calendar, Status Distribution donut chart, My Recent Schedules)
- Manage Active Appointments builder supporting Free and Paid types, custom weekday availability, duration, phone requirement toggles, and drag-and-drop Custom Question Builder (Radio, Dropdown, Checkbox, Text with Required/Active toggles)
- White-label System Setup covering weekly Appointment Hours (Mon–Sun start/end times), Brand Settings (logo, favicon, title/footer), FAQ Settings, Privacy Policy, and Terms & Conditions
- Interactive Appointment Calendar combining a color-coded monthly booking-count badge grid on the left with a slot-by-slot day timeline on the right featuring All / Schedule / Callback tabs and timeline visibility toggles
- Full Schedule approval lifecycle on Manage Schedules (Unique Code, Customer contact, Date/Time, Assign User dropdown on Pending, Approve/Reject/Complete transitions) plus post-completion frontend Appointment Callback requests

### Cross-Module Ecosystem Touchpoints
`System Setup` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup where admins define weekly Appointment Hours (Mon–Sun), Brand Settings (logo, favicon, title, footer), FAQs, Privacy Policy, and Terms & Conditions. Next, admins create reusable intake prompts in Manage Questions (Radio, Dropdown, Text, Checkbox; Required/Active flags) and build Free or Paid appointment types in Manage Active Appointments by setting duration, weekday rules, phone visibility, and dragging selected questions into display order. Admins copy each appointment's public URL via 'Copy Link' and share it with clients. On the branded Frontend Appointment Form, clients browse available slots, answer custom questions, book a time (generating a Unique Code searchable via 'Search Appointment'), and optionally request a callback after completion. Back-office coordinators review incoming Pending entries in Manage Schedules or the Appointment Calendar, assign a Staff member, click Approve or Reject, and later mark appointments Complete—automatically updating the assigned employee's Staff Dashboard, status donut chart, and callback tracker.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Custom Question Assembly & Reordering | Admin adds questions from Available to Selected (or uses Add all/Remove all) and drags them to reorder inside Create Appointment | Persists ordered appointment-question pivot mappings alongside Required/Active flags and phone-field toggle | Dynamically compiles the live Frontend Appointment Form displaying only the selected fields and questions in the chosen sequence |
| Frontend Slot Booking & Code Generation | Client opens the copied Appointment Form link, picks an available time slot, answers required custom questions, and submits | Validates required question responses and weekly Appointment Hours bounds, creates a schedule record with Pending status, and generates a Unique Code | Confirms the booking with a searchable Unique Code (usable via 'Search Appointment') and increments Pending counters on Appointment Dashboard and Calendar |
| Staff Assignment & Approval Transition | Admin clicks View on a Pending schedule in Manage Schedules, selects a staff member from Assign User, and clicks Approve or Reject | Updates assigned_user_id and transitions status from Pending to Approved or Rejected, recalculating dashboard bar and donut chart aggregates | Moves the booking onto the assigned employee's Staff Dashboard and monthly calendar (if Approved) and updates the color-coded badge on Appointment Calendar |
| Appointment Calendar Split Day Drill-Down | Admin clicks a date badge on the monthly Appointment Calendar and switches All / Schedule / Callback tabs | Loads all Schedule and Callback records for that date grouped by time slots and filters by selected type toggles | Renders the right-hand day timeline with total counts and individual time-slot cards |
| Post-Completion Callback Submission | After an appointment is marked Complete, the client requests a follow-up callback from the frontend | Links a new Callback record (Pending) to the parent appointment and customer details | Surfaces the entry in Manage Appointment Callbacks (List/Grid view with date/status/appointment filters) and updates Recent Callbacks on the dashboard |


### Documented State Transitions
- Status from the dropdown, an Appointment from the dropdown, and a Callback Date range, then click “Apply” to act

---

## 5. Changelog & Version History

- **Published:** 24 August 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Appointment Add-on : Appointment Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Appointment Add-on : Appointment Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Appointment Add-on : Appointment Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Appointment Updated |
| `v2.3` | August 25th 2023 | Added | Add-on : Appointment Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Staff-Specific Availability Buffers, Capacity Limits, and Automated Round-Robin Assignment**
   Currently business hours are defined globally in System Setup and staff are only assigned manually after a booking arrives in Pending status—risking double-booking a consultant across overlapping slots. Introduce per-staff working schedules, pre/post buffer minutes, real-time busy-time lookup against Google/Outlook Calendar, and optional round-robin auto-assignment upon booking.

2. **[UX & UI] Add Client Self-Service Reschedule/Cancel Links and Timezone Auto-Detection**
   Clients can search an appointment by Unique Code or request a callback only after completion, but lack a self-service reschedule/cancel flow or timezone display. Auto-detect browser IANA timezone on the frontend booking widget and include signed reschedule/cancel links with configurable cutoff windows (e.g., 24h notice).

3. **[Architecture & API] Auto-Provision Video Links (Google Meet/Zoom) on Appointment Approval**
   Approved appointments do not natively trigger meeting-link generation from the companion Google Meet or Zoom add-ons. Emit an `AppointmentApproved` domain event that automatically creates a virtual meeting room and emails `.ics` invites with join links to both client and assigned staff.

4. **[Master HRMS Integration] Power Candidate Interview Scheduling and Employee HR Consultation Bookings**
   In Master HRMS, reuse this slot-booking + custom intake question + Staff Dashboard engine for two internal HR workflows: (1) self-service Candidate Interview Scheduling synced to Hiring Managers' calendars, and (2) internal Employee HR Desk appointments (benefits counseling, onboarding Q&A, grievance hearings).
