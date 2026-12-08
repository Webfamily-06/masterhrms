# Exam — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/exam-module-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Exam – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage exams and student results in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/exam-module-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=School,Exam |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 956 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Workflow |
| **Detected UI Actions** | Create, Edit, Delete, View |

---

## 2. End-to-End Functional Flow Explanation

After ensuring the prerequisite School / Institute Management Add-On is active, exam controllers navigate into its Exam sub-menu containing six operational pages. First, they define grading scales in Exam Grades and register physical venues with seating limits in Exam Hall Management. Next, they create an examination in Exam List selecting its Grade, uploading the syllabus, and specifying dates and total/passing marks. In Exam Time Table, selecting the exam auto-loads its subjects to schedule exam dates and times. Controllers then open Exam Hall Receipts to assign enrolled students into specific halls per timetabled subject while monitoring seat capacity. After exams conclude, teachers open Exam Marks, cascade through Grade -> Class -> Exam -> Subject filters, and perform bulk mark entry to compute grades and student performance records.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate School Add-On, Register Exam Halls & Grade Scales"] --> B["Create Grade-Linked Exam with Syllabus, Dates & Pass Marks"]
  B --> C["Build Subject-Wise Exam Time Table"]
  C --> D["Generate Exam Hall Receipts Assigning Students Within Capacity"]
  D --> E["Conduct Examinations in Allocated Venues"]
  E --> F["Filter Grade/Class/Exam/Subject for Bulk Exam Marks Entry"]
  F --> G["Map Scores to Grade Points & Publish Student Results"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Exam Creation & Syllabus Binding | Exam Controller clicks Create on Exam List, selects Grade from School Grades, uploads syllabus, sets dates/marks, and saves. | Validates School Add-On dependency, persists syllabus attachment, and makes the exam selectable across timetable, hall, and marks screens. | Exam renders in List and Grid views displaying Syllabus, Exam Name, Start/End Dates, Total Marks, Passing Marks, and Status. |
| Cascading Timetable Generation | Admin selects an Exam in Exam Time Table creation. | Dynamically queries subjects bound to the exam's School Grade/Class and validates subject schedule slots within exam date bounds. | Manage Time Tables groups subject-wise schedules cleanly under the parent Exam header. |
| Hall Receipt Allocation & Capacity Tracking | Controller selects an Exam in Exam Hall Receipts, picks Exam Halls per timetabled subject, and assigns students. | Auto-populates exam dates and subject schedules, verifies hall seating capacity constraints, and maps students to venues. | Manage Hall Receipts displays expandable hall-grouped cards summarizing Hall Name, Capacity, Location, and Total Receipts Created. |
| Bulk Marks Entry & Grading | Teacher selects Grade, Class, Exam, and dynamically filtered Subject in Exam Marks and submits bulk student scores. | Restricts Subject list strictly to timetabled/hall-assigned subjects, validates marks against Total/Passing thresholds, and maps scores to Exam Grades scales. | Manage Exam Marks groups student marks by grade, class, exam, and subject with View, Edit, and performance summary actions. |


### Documented Data Table Schemas
- **Columns:** Grade Name, Grade Point, Mark Range, and Comment


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Exam Management System is a comprehensive module designed to help educational institutions efficiently plan, schedule, conduct, and evaluate examinations. It provides administrators with structured tools to manage exams, exam halls, timetables, student assignments, grading scales, and exam results in one centralized system. The module ensures a smooth examination workflow by maintaining clear relationships between grades, classes, subjects, halls, and students.

This system is tightly integrated with the School Management module, allowing it to use existing school data such as grades, classes, subjects, and students. With features like dependent dropdowns, bulk mark entry, timetable scheduling, and advanced filtering, the Exam Management System simplifies complex examination processes and reduces manual work while ensuring accuracy and consistency.

Dependency Notice: The Exam Add-On is dependent on the School / Institute Management Add-On. If the School Add-On is disabled, the Exam Add-On will not function. Ensure that the School / Institute Management Add-On is activated to utilize the Exam features.

### How to Install the Add-On?

To Set Up the Exam Add-On you can follow this link: Setup Add-On.

### How to Use the Exam Add-On?

- Once you purchase the Add-On, go to the sidebar and find out the School / Institute Management Add-On.
- In this Add-On, find out the Exam Add-On given in the sub-pages. Here in the Exam Add-On, you will get to see 6 more sub-pages.

#### Exam List

- To create a new exam, click the Create button at the top of the page. Enter the Exam Name, then select the Grade from the dropdown loaded from the School Grades module. Based on the selected grade, choose the Class, which is dynamically filtered from the School Classes module. Next, define the Start Date and End Date, and specify the Total Marks and Passing Marks. You may also add an optional Description and upload the Exam Syllabus as a PDF or image file for reference. Finally, select the Status (Active or Inactive) and save the exam.
- Once created, the exam becomes available for timetable scheduling, hall assignment, and marks entry.
- The Exam List page displays all created exams in both list and grid views. The table includes Exam Syllabus, Exam Name, Start Date, End Date, Total Marks, Passing Marks, and Status. Administrators can search exams, filter records by date range or status, and manage records using Edit or Delete actions with confirmation.

- **UI Screenshot:** `exam-dash1.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash1.webp))

#### Exam Time Table

- To create a new exam timetable, click the Create button and select the Exam from the dropdown. Once selected, the system automatically loads all subjects linked to the exam’s assigned class. For each subject, enter the Exam Date, Start Time, End Time, and select the Exam Hall. These details are defined individually to ensure accurate subject-wise scheduling. After completing all required fields, click Create to save the timetable.
- The Manage Time Tables page displays all exam schedules grouped by exam name, along with the overall start and end dates. Administrators can view subject-wise exam details, including date, time slot, and hall assignment, in a structured format. Each timetable record includes action options to Edit, or Delete, ensuring flexible schedule management.

- **UI Screenshot:** `exam-dash2.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash2.webp))

#### Exam Hall Management

- To add an exam hall, click the Create button and enter the required details, including Hall Name, Seating Capacity, Location, Description, Facilities, and Status (Active or Inactive). After entering all information, click Create to save the hall.
- The Exam Hall List page displays all halls in a table showing Name, Capacity, Location, Description, Facilities, and Status. Administrators can search, filter, edit, or delete hall records as needed, provided there are no active dependencies.

- **UI Screenshot:** `exam-dash3.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash3.webp))

#### Exam Hall Receipts

- To create an exam hall receipt, click the Create button from the Hall Receipts page. Select the Exam, and the Start Date and End Date will be automatically populated. Choose the receipt Status and proceed to the timetable-based student assignment section.
- In the Exam Timetable & Student Assignment section, the system loads subjects along with their scheduled date and time. For each subject, select an appropriate Exam Hall and assign students using checkboxes. The hall capacity is displayed, and the system automatically tracks assigned students to prevent over-allocation. You can search students, select all, or clear selections as required. After completing assignments for all subjects, click Create to generate the hall receipt.
- The Manage Hall Receipts page displays receipts grouped by exam hall. Each group shows the hall name, capacity, location, and total receipts created. Expanding a hall reveals detailed records including Exam Name, Subject, Exam Date, Time Slot, and Assigned Student Count. Administrators can Edit or Delete hall receipts as needed.

- **UI Screenshot:** `exam-dash4.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash4.webp))

#### Exam Grades

- To create a new exam grade, click the Create button on the Manage Exam Grades page. In the popup form, enter the Grade Name, define the Grade Point, and specify the Mark From (%) and Mark To (%) range. You may also add an optional Comment describing the performance level. Click Create to save the grade.
- The Manage Exam Grades page lists all grade scales with columns for Grade Name, Grade Point, Mark Range, and Comment. Administrators can search, sort, edit, or delete grades as grading policies evolve.

- **UI Screenshot:** `exam-dash5.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash5.webp))

#### Exam Marks

- To record exam marks, click the Create button in the Exam Marks section. Select the Grade, Class, Exam, and Subject. The subject list is dynamically filtered based on exam timetables and hall receipts to ensure valid entries. Once selected, the system displays all enrolled students along with their Student Number and Name. Enter the marks for each student and click Create to save.
- The Manage Exam Marks page displays recorded marks grouped by grade, class, exam, and subject. Administrators can search and filter records, View detailed performance, Edit marks if corrections are needed, or Delete records with confirmation. Grades are automatically calculated based on configured grading rules, ensuring accurate and consistent evaluation.

- **UI Screenshot:** `exam-dash6.webp` — Exam Integration in Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 6 documentation screenshots and 8 product images, Exam is structured as a 6-subpage nested module inside School Management. It makes smart use of dependent cascading selectors (Grade -> Class -> Exam -> Subject), grouped accordion tables for Hall Receipts and Exam Marks, and dual List/Grid views for Exam List. Notably, its placement in WorkDo's 'HR' catalog category is a taxonomy mismatch, as its entire data model targets academic schools rather than corporate HR assessments.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Exam List | `exam-dash1.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash1.webp) |
| 2 | Exam Time Table | `exam-dash2.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash2.webp) |
| 3 | Exam Hall Management | `exam-dash3.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash3.webp) |
| 4 | Exam Hall Receipts | `exam-dash4.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash4.webp) |
| 5 | Exam Grades | `exam-dash5.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash5.webp) |
| 6 | Exam Marks | `exam-dash6.webp` | Exam Integration in Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/exam-dash/exam-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 March 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Exam Add-on : Exam Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Exam Add-on : Exam Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Exam Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Decouple From School Dependency to Support Corporate Certification & Recruitment Exams

In Master HRMS, extract the Exam/Assessment engine from any School Management dependency so HR can run online pre-employment skill tests (linked to Recruitment Candidate Assessments) and employee compliance certification exams (linked to LMS/Training) without enabling an academic School module.

### 6.2 [Workflow & Automation] Online CBT Delivery, Auto-Grading Question Banks & Invigilator Rostering

Extend physical hall scheduling to support computer-based online exams with randomized MCQ/coding question banks, automatic grading, timed proctoring, and automated invigilator/proctor shift assignment with room-conflict detection.

### 6.3 [UX & UI] Printable Student Admit Cards (QR Seating Slips) & Consolidated Report Cards

Add one-click bulk PDF generation for barcode/QR Exam Hall Admit Cards (with exact seat numbers) and multi-subject consolidated Student Report Cards with GPA calculation and class rank charts.

### 6.4 [Security & Compliance] Marks Moderation Lock, Role-Scoped Grader Permissions & Re-Evaluation Audit Log

Restrict teachers to editing marks strictly for their assigned classes/subjects, require Examination Controller sign-off to publish/lock grades, and maintain an immutable audit trail of any post-publication grade change or re-evaluation.

### 6.5 [Architecture & API] Real-Time Seat-Collision Validator & CSV/Excel Bulk Marks Import

Enforce server-side transactional locks preventing double-booking a hall or student across overlapping timetable slots, and add validated Excel/CSV upload templates for high-volume marks entry.
