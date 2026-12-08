# School / Institute Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | School / Institute Management |
| **Full Marketplace Title** | School / Institute Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | School Management Software for Institute Administration |
| **Slug / Product ID** | `school-institute-management-dash-saas-add-on` (WP ID: `9130`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #86 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 58 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 January 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/school-institute-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/school-institute-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=School |
| **Captured Media Assets** | 23 Product Images · 40 Documentation Screenshots |
| **Documentation Depth** | 53 Sections · 7432 Words |

---

## 2. Core Add-On Function

The School / Institute Management add-on is a multi-branch academic and campus administration ERP supporting the entire student and faculty lifecycle—from 5-step admissions and class timetables to attendance, digital assessments, custom fee structures, alumni records, library, transport, and hostel operations. It delivers tailored role-based dashboards for Administrators, Teachers, Students, and Parents so academic schedules, homework, attendance, and pending fees stay visible in real time. Built-in Branch, Department, Designation, and 5-step Employee onboarding mirror institutional hierarchy across campuses.

### Primary Roles & Actors
- **School / Institute Administrator**
- **Teacher / Faculty Member**
- **Student**
- **Parent / Guardian**

### Key Functional Capabilities
- Role-Based Dashboards serving Admins (Total Students/Employees/Parents, interactive Calendar, Recent Notices, Upcoming Events), Teachers (My Classes, Today Attendance, Pending Homework), Students, and Parents
- Multi-Branch Institutional Setup covering Branches, Departments (with HOD), Designations, color-coded Event Types, and Health Record Types
- 5-Step Admissions wizard (Basic Info with auto Admission Number, Student demographics/blood group, Parent/Guardian, Academic, Documents) converting applicants to enrolled Students with auto Student Numbers
- Academic Curriculum & Scheduling covering Grades, Capacity-tracked Classes, Core/Elective/Extra Subjects with Credit Hours, and Monday-Saturday Class & Teacher Timetables with auto-summed daily/weekly hours
- 5-Step Staff/Employee Onboarding, Parent accounts with Father/Mother portals, customizable Fee Categories (Monthly/Quarterly/Half-Yearly/Yearly, Mandatory flags), Alumni network, Events, Library, Transport, and Hostel coordination

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Campus admins first populate System Setup with Branches, Departments, Designations, color-coded Event Types, and Health Record Types, followed by Academic structures (Grades, Classes with student capacity, and Subjects mapped to Teachers). Prospective learners enter via the 5-step Admissions wizard (generating prefixed Admission Numbers and reviewing Pending/Approved/Rejected applications) before enrolling as active Students with linked Parent accounts and 5-step Employee records for teaching/admin staff. Academic teams assemble weekly Class Timetables—automatically projecting Teacher Timetables and total teaching hours—while finance defines mandatory and optional Fee Categories across payment frequencies. Daily operations run through role-based dashboards for bulk attendance, homework, online assessments, notices, events, fee tracking, and eventual graduation into the Alumni registry.

```mermaid
flowchart TD
  A["Configure Branches, Departments, Designations & Fee Categories"] --> B["Build Grades, Classes, Subjects & Onboard Faculty"]
  B --> C["Process 5-Step Student Admission & Approve Application"]
  C --> D["Enroll Student, Generate Student No & Link Parent Portal"]
  D --> E["Build Weekly Class & Teacher Timetables"]
  E --> F["Track Attendance, Homework, Exams, Events & Fee Payments"]
  F --> G["Transition Graduates to Alumni Registry"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| 5-Step Admission Submission | Admissions officer completes Basic Info, Student, Parent/Guardian, Academic, and Documents steps and submits | Generates a prefixed Admission Number, stores multi-section student/guardian profiles and documents, and sets application status to Pending | Displays the application in Manage Admissions filterable by Branch and Status (Pending, Approved, Rejected) |
| Timetable Period Scheduling | Academic coordinator clicks Add Period on Class Timetable, selecting Class, Day (Mon-Sat), Time Slot, Subject, and Teacher | Persists the scheduled slot, recalculates daily total instructional hours for the class, and projects the assignment onto the selected Teacher's weekly schedule | Renders a period card showing time, subject code, and teacher name while updating Teacher Timetable Total Classes, Total Subjects, and Weekly Hours automatically |
| Role-Based Dashboard Rendering | A Parent, Student, Teacher, or Admin authenticates and opens the School Dashboard | Resolves authenticated user role and linked student/class/teacher mappings to scope queries | Dynamically adapts KPI widgets—displaying Child Attendance & Pending Fees for Parents, My Attendance & Homework for Students, or My Classes & Today Attendance for Teachers |
| Student & Parent Account Management | Admin enrolls a Student (Active/Inactive/Graduate/Transferred) or manages a Parent record and triggers Change Password | Generates sequential Student Number, binds Grade/Class capacity and Parent credentials, and hashes updated login passwords | Activates role-scoped portal access for both student and parents and updates Total/Active Student metrics on the main dashboard |


### Documented State Transitions
- Status from the dropdown (Pending, Approved, or Rejected), choose the Branch from the system-configured dropdown
- Status from the dropdown (Pending, Approved, or Rejected), choosing Branch from the dropdown(which comes from th
- Status from the dropdown (Active or Inactive) and then click Apply to activate the filter or Clear to reset it
- Status from the dropdown menu (Active, Inactive)
- Status from the dropdown (Active or Inactive)
- Status from the dropdown menu (Active or Inactive), enter the LinkedIn Profile URL and Address, and add the Achi
- Status from the dropdown (Active or Inactive), then click Apply to activate the filters or Clear to reset them
- Status from the dropdown menu(Active or Inactive), and add the Description details
- Status from the dropdowns(Active or Inactive), then click Apply to activate the filters or Clear to reset them
- Status from the dropdown (Active, Inactive, Graduate, or Transferred), and enter the Password

---

## 5. Changelog & Version History

- **Published:** 29 January 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in School / Institute Management Add-on : School / Institute Management Updated |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in School / Institute Management Add-on : School / Institute Management Updated |
| `v3.4` | January 31st 2024 | Added | Add-on : School / Institute management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Timetable Clash Detection & Academic Year Bulk Promotion Engine**
   Add real-time conflict validation when scheduling Class Periods so a teacher or classroom cannot be double-booked in the same time slot, plus a one-click academic year-end batch promotion wizard moving students across grades and archiving graduates to Alumni.

2. **[Master HRMS Integration] Unify School Employees Module with Master HRMS Core Directory & Payroll**
   Replace the siloed 5-step School Employees table with direct bi-directional synchronization to Master HRMS so teacher contracts, leave substitution, attendance, and payroll processing share a single authoritative employee record.

3. **[Security & Compliance] FERPA/GDPR Health Record Encryption & Guardian Pickup Verification**
   Apply field-level encryption and strict nurse/admin RBAC to Student Health Records and Blood Group data, and introduce guardian authorization tokens/QR badges for verified school dismissal and transport tracking.

4. **[Architecture & API] Automated Fee Invoice Generation, Sibling Discounts & Payment Gateways**
   Link Fee Categories directly to recurring student fee invoices with automatic sibling/scholarship waivers, late-fee accrual, and online parent checkout via Stripe/PayPal/bank transfer.

5. **[UX & UI] Dedicated Exam Report Card Designer & Parent Push Notification Feed**
   Provide configurable GPA/grading scale templates generating downloadable PDF report cards and instant push/WhatsApp alerts when teachers mark a student absent or post overdue fees.
