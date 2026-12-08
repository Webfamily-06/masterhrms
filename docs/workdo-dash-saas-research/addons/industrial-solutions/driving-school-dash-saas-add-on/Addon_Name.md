# Driving School — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Driving School |
| **Full Marketplace Title** | Driving School – Dash SaaS Add-On |
| **SEO Positioning Headline** | Driving School Management Software for Lesson Booking |
| **Slug / Product ID** | `driving-school-dash-saas-add-on` (WP ID: `11167`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #168 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 22 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 27 March 2024 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/driving-school-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/driving-school-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=DrivingSchool |
| **Captured Media Assets** | 9 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 1779 Words |

---

## 2. Core Add-On Function

The Driving School Add-On equips driver education academies and commercial licensing institutes with unified management of student enrollment, dual-control training fleets, class schedules, auto-generated practical lessons, skill progress evaluations, licensing milestones, and driving tests. Administrators monitor total students, instructors, classes, and lesson status distributions from a calendar-centric dashboard while tracking automated payment orders from student enrollment through exam readiness. It eliminates scheduling overlaps across instructors and training vehicles while preserving verifiable student progression records.

### Primary Roles & Actors
- **Driving School Administrator**
- **Certified Driving Instructor (Teacher)**
- **Learner Student**
- **Driving Test Examiner**
- **Accounts / Payment Reviewer**

### Key Functional Capabilities
- Calendar-Driven Dashboard showing KPI cards (Students, Teachers, etc.), interactive class date calendar, Lesson Status pie chart (Draft, Start, Complete, Cancel), and Current Month Class listing
- Student & Training Vehicle Registries tracking student profiles/codes and instructor-assigned vehicles with chassis number, odometer, model year, engine transmission, and Active/Inactive/Under Maintenance state
- Class Management & Auto-Generated Lesson Engine creating structured training classes tied to vehicles, instructors, locations, and fees, which automatically spawn child Lessons managed through Draft -> Start -> Complete/Cancel statuses
- Student Progress Reports capturing skills assessed, performance ratings, instructor remarks, and completed vs. assigned lesson visibility
- License Tracking & Driving Test Hub monitoring license applications (Pending/Approved/Rejected, license number, issue/expiry dates) and test evaluations (Test Type, score, Pass/Fail, remarks)
- Automated Payment Orders & System Setup reviewing student-initiated class payments with Approve/Reject re-payment flows and configurable Licence Types and Test Types

### Cross-Module Ecosystem Touchpoints
`System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by defining standardized Licence Types and Test Types, registering staff instructors, and onboarding training vehicles in Vehicle Management (assigning teachers, chassis number, odometer, and transmission type). Enrollment begins in Student Management, after which admins schedule cohort or individual courses in Class Management linking vehicle, teacher, schedule, location, and fees. Creating a Class automatically generates its constituent sessions in Lesson Management (lessons cannot be created standalone), where instructors open Lesson View to manage student attendance and advance status across Draft, Start, Complete, or Cancel. Instructors record skills and ratings in Progress Report Management, evaluate exam readiness in Driving Test Hub (Pass/Fail scores), and update student licensing milestones in Licence Tracking, while finance staff approve or reject student-generated Payment Orders.

```mermaid
flowchart TD
  A["Configure Licence/Test Types, Vehicles & Students"] --> B["Create Scheduled Classes & Auto-Generate Lessons"]
  B --> C["Generate Student Payment Order"]
  C --> D{"Payment Verification"}
  D -->|"Approved"| E["Confirm Enrollment & Active Lessons"]
  D -->|"Rejected"| F["Allow Student Payment Retry"]
  E --> G["Run Lessons (Start to Complete) & Rate Progress"]
  G --> H["Evaluate Driving Test (Pass/Fail) & Track License"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Class Creation & Lesson Auto-Generation | Admin creates a Class specifying Start/End Date & Time, Vehicle, Teacher, Location, Fees, and Schedule | Validates class configuration and automatically generates linked child Lesson records in Draft status | Plots the class on the Dashboard calendar and Current Month Class widget and populates Lesson Management with clickable Lesson IDs |
| Lesson Status & Attendance Progression | Instructor opens Lesson Details via Lesson ID / View and updates the top Status dropdown (Draft, Start, Complete, Cancel) | Records lesson state transition alongside student attendance and session period details | Updates Lesson Status badge in Lesson Management and recalculates the Dashboard Lesson Status pie chart |
| Student Payment Order Verification | Admin clicks Approve or Reject on an auto-generated Payment Order submitted by a student | Transitions payment order status to Approved (confirming class payment) or Rejected (re-opening payment eligibility) | Marks order paid upon approval, or updates status to Rejected enabling the student to submit payment again |
| Progress Evaluation & Test Scoring | Instructor submits a Progress Report (skills assessed, rating, remarks) or Driving Test record (Test Type, Test Score, Pass/Fail) | Links evaluation to student, class, and instructor records using configured Test Types from System Setup | Displays rated progress history and Pass/Fail test scores across filterable reporting grids |
| Vehicle Assignment & Readiness Lookup | Admin assigns a teacher and sets Vehicle status (Active, Inactive, Under Maintenance) with odometer and transmission specs | Updates fleet availability metadata for class creation dropdowns | Reflects updated vehicle status and teacher linkage across Vehicle Management and Class vehicle selectors |


### Documented State Transitions
- status changes to Rejected, and the student can make the payment again

---

## 5. Changelog & Version History

- **Published:** 27 March 2024 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.8` | April 3rd 2024 | Added | Add-on : Driving School Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Double-Booking Conflict Engine for Vehicles & Instructors**
   Class and Lesson scheduling currently does not enforce temporal conflict checks when assigning a Vehicle or Teacher to overlapping Start/End Date & Time slots, nor does it block vehicles marked Under Maintenance. Add real-time conflict validation across both instructor calendars and active vehicle availability.

2. **[UX & UI] Correct Licence Tracking Form & Prerequisite Hours Gating**
   Ensure Licence Tracking provides a dedicated document-upload and expiry-tracking screen (distinct from Progress Reports, addressing the vendor doc overlap) and auto-gate Driving Test Hub eligibility until a student completes the statutory minimum Practical/Theory hours mandated by their selected Licence Type.

3. **[Architecture & API] Odometer Auto-Increment & Fuel/Maintenance Log Per Lesson**
   Vehicle odometer is currently a static manual field. Prompt instructors to enter start/end odometer readings when transitioning a Lesson from Start to Complete so fleet mileage, maintenance due alerts, and insurance utilization update automatically.

4. **[Security & Compliance] Learner Permit Verification & Digital Attendance Signatures**
   Many transport authorities require verifiable proof of in-car instruction hours before issuing a license. Capture timestamped digital student + instructor signatures (and optional GPS start/end points) on completed lessons and export regulator-ready Completion Certificates.

5. **[Master HRMS Integration] Instructor Certification Expiry & Per-Lesson Payroll Commission**
   Tie driving teachers to Master HRMS employee profiles to enforce Driving Instructor License renewal alerts before scheduling classes, and automatically stream Completed lesson hours into HRMS Payroll for hourly/per-session instructor payouts.
