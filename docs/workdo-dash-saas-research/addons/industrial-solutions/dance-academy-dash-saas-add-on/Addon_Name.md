# Dance Academy — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Dance Academy |
| **Full Marketplace Title** | Dance Academy – Dash SaaS Add-On |
| **SEO Positioning Headline** | Dance Academy Management Software for Class Enrolment |
| **Slug / Product ID** | `dance-academy-dash-saas-add-on` (WP ID: `25349`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #293 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 5 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 August 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/dance-academy-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/dance-academy-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DanceAcademy |
| **Captured Media Assets** | 13 Product Images · 13 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 2150 Words |

---

## 2. Core Add-On Function

Manages performing arts and dance school operations from configuring dance styles, instructors, and leveled class capacities through session scheduling, learner enrollment (with ID proof and medical notes), daily learner attendance clock-ins, audit-locked tuition fee payments, and multi-class recital/event calendar planning. Its seven-KPI dashboard gives academy directors real-time oversight of fee arrears and daily absenteeism.

### Primary Roles & Actors
- **Dance Academy Director / Owner**
- **Dance Instructor / Choreographer**
- **Event Coordinator (Core User)**
- **Academy Front-Desk & Fee Administrator**
- **Dance Learner / Student**

### Key Functional Capabilities
- Dance Academy Dashboard highlighting seven KPI cards (Total Classes, Total Learners, Total Events, Today's Absents, Paid Fees, Pending Fees, Overdue Fees), Monthly Fees Collection chart, and Learners by Dance Style enrollment breakdown
- System Setup for Dance Styles (with Instructor assignments and Active/Inactive status) and structured Class Levels for curriculum progression
- Capacity-aware Manage Dance Class catalog (Class ID, Style, Level, Location, Max Capacity, Start Date, Fees, Duration, Status) paired with granular Dance Class Schedule session tracking (Class Date, Start/End Time, Location, Scheduled/Completed/Postponed/Cancelled states)
- Comprehensive Dance Learners onboarding storing Photo, ID Proof, Medical Notes, Registration Date, Dance Style, and Dance Class—automatically locking learner records once fee payment is confirmed
- Daily Manage Attendances tracking Learner Clock In, Clock Out, Date, and Status (Present, Half Day, Absent) directly feeding the dashboard's Today's Absents metric
- Learner-initiated Manage Fees Payments (clickable Receipt IDs, Bank Account, reference, Paid/Pending/Cancelled) plus Manage Dance Events linking Posters, Coordinators, and multiple Dance Classes onto an interactive Month/Week/Day Calendar

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Academy directors configure Dance Styles (assigning instructors) and Class Levels under System Setup, create leveled courses with Max Capacity and tuition fees in Manage Dance Class, and schedule individual studio sessions in Dance Class Schedule (Scheduled -> Completed/Postponed/Cancelled). Front-desk staff enroll students in Dance Learners with photos, ID proofs, and medical notes, then click Fees Payment on the learner row to log tuition into Manage Fees Payments (confirming payment locks the learner record and updates Monthly Fees Collection and Paid/Pending/Overdue KPIs). Instructors mark daily Present/Half Day/Absent Clock In/Out entries in Manage Attendances, while coordinators organize recitals and showcases linking multiple classes onto the interactive calendar in Manage Dance Events.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Class & Schedule Configuration | Director saves an Active Dance Class (with Style, Level, Fees, Max Capacity) and adds dated sessions in Dance Class Schedule | Registers course curriculum metadata and session timetable states (Scheduled, Completed, Postponed, Cancelled) | Active classes populate learner enrollment and event multi-select dropdowns; schedules display in list/grid views filterable by Status |
| Learner Enrollment & Fee Locking | Admin enrolls a Dance Learner and confirms their tuition payment via the learner's Fees Payment button | Generates clickable Receipt ID in Manage Fees Payments, links Bank Account, and locks the associated learner record against post-payment tampering | Updates Paid/Pending/Overdue Fees KPI cards, Monthly Fees Collection chart, and Learners by Dance Style graph |
| Daily Attendance Telemetry | Staff records a learner's Date, Clock In, Clock Out, and Status (Present, Half Day, or Absent) in Manage Attendances | Persists daily attendance entry and recalculates current-day absence count | Today's Absents summary card on the Dance Academy Dashboard refreshes immediately |
| Recital & Event Calendar Sync | Coordinator creates a Dance Event with Poster, Event Date/Time, Coordinator, and multiple selected Dance Classes | Binds participating classes to the showcase timeline and updates Total Events count | Event renders interactively on the Month, Week, and Day calendar views and filterable Manage Dance Events table |
| Receipt Audit Retrieval | Administrator clicks a clickable Receipt ID link in Manage Fees Payments | Retrieves full linked learner, class, bank account, reference, and settlement status record | Displays full fee payment details for parent inquiry resolution or accounting verification |


### Documented State Transitions
- Status from the dropdown to set it as Active or Inactive

---

## 5. Changelog & Version History

- **Published:** 12 August 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Dance Academy Center Updated |
| `v6.7` | August 27th 2025 | Added | Add-on : Dance Academy Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Decouple Tuition Invoice Locking from Learner Profile Edits & Automate Recurring Billing**
   Lock only the finalized Fee Payment receipt snapshot rather than freezing the entire Dance Learner record (allowing medical notes, contacts, or multi-class upgrades to be edited), and add automated monthly/term recurring fee generation with Stripe/PayPal parent payment links.

2. **[UX & UI] Session-Linked Batch Roll-Call Attendance & Studio Room Conflict Checker**
   Link Manage Attendances directly to specific `Dance Class Schedule` session IDs with one-click batch class roll-call (and student QR check-in) instead of single-learner forms, and validate `Location` + `Start/End Time` to prevent double-booking studio floors.

3. **[Workflow & Automation] Enforce Max Capacity Waitlists & Automated Absentee/Overdue Parent Alerts**
   Actively enforce `Max Capacity` on Manage Dance Class with automatic waitlist promotion when a seat opens, and send automated WhatsApp/SMS/email alerts to parents when a minor learner is marked Absent or when tuition moves into Overdue Fees.

4. **[Security & Compliance] Protected Medical Notes Access, Guardian Consent & Recital Media Releases**
   Restrict sensitive Learner `Medical Notes` and `ID Proof` files with field-level RBAC encryption, and capture digital guardian emergency contacts, injury liability waivers, and event photo/video consent forms during enrollment.

5. **[Master HRMS Integration] Choreographer Per-Class Pay, Substitute Tracking & Instructor Certification Sync**
   Bind Dance Style Instructors and Event Coordinators directly to Master HRMS Employee/Contractor records so Completed Dance Class Schedules drive per-session teaching fees, substitute-instructor pay swaps, and child-safety background check expiries.
