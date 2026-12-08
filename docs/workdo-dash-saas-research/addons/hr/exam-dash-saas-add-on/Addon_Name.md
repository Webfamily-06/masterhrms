# Exam — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Exam |
| **Full Marketplace Title** | Exam – Dash SaaS Add-On |
| **SEO Positioning Headline** | Online Exam Management System for Assessment and Grading |
| **Slug / Product ID** | `exam-dash-saas-add-on` (WP ID: `10645`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #134 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 33 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 March 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/exam-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/exam-module-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=School,Exam |
| **Captured Media Assets** | 8 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 956 Words |

---

## 2. Core Add-On Function

Although cataloged under WorkDo's HR category, Exam is an academic examination administration module strictly dependent on the School / Institute Management Add-On. It centralizes the full school assessment lifecycle—creating grade-linked exams with uploaded syllabi, generating subject-wise timetables, managing physical exam hall capacities, issuing student hall receipts, defining GPA grade scales, and capturing bulk student marks.

### Primary Roles & Actors
- **School / Examination Controller**
- **Academic Administrator**
- **Subject Teacher / Grader**
- **Students (Exam Hall & Marks Subjects)**

### Key Functional Capabilities
- Tight integration with School / Institute Management Add-On, dynamically loading Grades, Classes, Subjects, and Student rosters via dependent dropdowns.
- Exam List management supporting Grade-based creation, syllabus document upload, Start/End dates, Total Marks, Passing Marks, and Status in List and Grid views.
- Subject-wise Exam Time Table builder automatically loading subjects linked to the exam's assigned grade/class for multi-subject scheduling.
- Exam Hall Management tracking venue Name, Seating Capacity, Location, Facilities, and Active/Inactive status.
- Exam Hall Receipts orchestrating student-to-hall assignments per scheduled subject with capacity validation and expandable hall-grouped receipt rosters.
- Configurable Exam Grades scale (Grade Name, Grade Point, Mark From %, Mark Range, Comment) paired with Bulk Exam Marks entry filtered dynamically by Grade, Class, Exam, and timetabled Subject.

### Cross-Module Ecosystem Touchpoints
`Workflow`

---

## 3. High-Level Add-On Flow

After ensuring the prerequisite School / Institute Management Add-On is active, exam controllers navigate into its Exam sub-menu containing six operational pages. First, they define grading scales in Exam Grades and register physical venues with seating limits in Exam Hall Management. Next, they create an examination in Exam List selecting its Grade, uploading the syllabus, and specifying dates and total/passing marks. In Exam Time Table, selecting the exam auto-loads its subjects to schedule exam dates and times. Controllers then open Exam Hall Receipts to assign enrolled students into specific halls per timetabled subject while monitoring seat capacity. After exams conclude, teachers open Exam Marks, cascade through Grade -> Class -> Exam -> Subject filters, and perform bulk mark entry to compute grades and student performance records.

```mermaid
flowchart TD
  A["Activate School Add-On, Register Exam Halls & Grade Scales"] --> B["Create Grade-Linked Exam with Syllabus, Dates & Pass Marks"]
  B --> C["Build Subject-Wise Exam Time Table"]
  C --> D["Generate Exam Hall Receipts Assigning Students Within Capacity"]
  D --> E["Conduct Examinations in Allocated Venues"]
  E --> F["Filter Grade/Class/Exam/Subject for Bulk Exam Marks Entry"]
  F --> G["Map Scores to Grade Points & Publish Student Results"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Exam Creation & Syllabus Binding | Exam Controller clicks Create on Exam List, selects Grade from School Grades, uploads syllabus, sets dates/marks, and saves. | Validates School Add-On dependency, persists syllabus attachment, and makes the exam selectable across timetable, hall, and marks screens. | Exam renders in List and Grid views displaying Syllabus, Exam Name, Start/End Dates, Total Marks, Passing Marks, and Status. |
| Cascading Timetable Generation | Admin selects an Exam in Exam Time Table creation. | Dynamically queries subjects bound to the exam's School Grade/Class and validates subject schedule slots within exam date bounds. | Manage Time Tables groups subject-wise schedules cleanly under the parent Exam header. |
| Hall Receipt Allocation & Capacity Tracking | Controller selects an Exam in Exam Hall Receipts, picks Exam Halls per timetabled subject, and assigns students. | Auto-populates exam dates and subject schedules, verifies hall seating capacity constraints, and maps students to venues. | Manage Hall Receipts displays expandable hall-grouped cards summarizing Hall Name, Capacity, Location, and Total Receipts Created. |
| Bulk Marks Entry & Grading | Teacher selects Grade, Class, Exam, and dynamically filtered Subject in Exam Marks and submits bulk student scores. | Restricts Subject list strictly to timetabled/hall-assigned subjects, validates marks against Total/Passing thresholds, and maps scores to Exam Grades scales. | Manage Exam Marks groups student marks by grade, class, exam, and subject with View, Edit, and performance summary actions. |


---

## 5. Changelog & Version History

- **Published:** 15 March 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Exam Add-on : Exam Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Exam Add-on : Exam Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Exam Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Decouple From School Dependency to Support Corporate Certification & Recruitment Exams**
   In Master HRMS, extract the Exam/Assessment engine from any School Management dependency so HR can run online pre-employment skill tests (linked to Recruitment Candidate Assessments) and employee compliance certification exams (linked to LMS/Training) without enabling an academic School module.

2. **[Workflow & Automation] Online CBT Delivery, Auto-Grading Question Banks & Invigilator Rostering**
   Extend physical hall scheduling to support computer-based online exams with randomized MCQ/coding question banks, automatic grading, timed proctoring, and automated invigilator/proctor shift assignment with room-conflict detection.

3. **[UX & UI] Printable Student Admit Cards (QR Seating Slips) & Consolidated Report Cards**
   Add one-click bulk PDF generation for barcode/QR Exam Hall Admit Cards (with exact seat numbers) and multi-subject consolidated Student Report Cards with GPA calculation and class rank charts.

4. **[Security & Compliance] Marks Moderation Lock, Role-Scoped Grader Permissions & Re-Evaluation Audit Log**
   Restrict teachers to editing marks strictly for their assigned classes/subjects, require Examination Controller sign-off to publish/lock grades, and maintain an immutable audit trail of any post-publication grade change or re-evaluation.

5. **[Architecture & API] Real-Time Seat-Collision Validator & CSV/Excel Bulk Marks Import**
   Enforce server-side transactional locks preventing double-booking a hall or student across overlapping timetable slots, and add validated Excel/CSV upload templates for high-volume marks entry.
