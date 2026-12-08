# Training — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/training-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Training – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage training programs, sessions, and employee progress in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/training-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Training |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 714 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | HRM, Accounting, System Setup |
| **Detected UI Actions** | Create, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

With the prerequisite HRM Add-On active, L&D administrators first establish Training Types mapped to HRM Branches and Departments, and register internal or external instructors in Manage Trainer with qualifications and expertise. Next, coordinators create programs in Manage Training List by choosing the Training Type, Trainer, schedule dates/times, max participants, location, cost (linked to Accounting for expense visibility), and initial Scheduled status. From any training record, administrators drill into Manage Training Tasks to assign follow-up exercises with due dates to specific HRM employees, and finally collect 1-5 star ratings and written evaluations under Manage Task Feedbacks as the session progresses through Ongoing to Completed.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate HRM Add-On & Define Branch/Dept Training Types"] --> B["Register Internal & External Trainers with Qualifications"]
  B --> C["Schedule Training Session with Capacity, Location & Cost"]
  C --> D["Link Session Cost to Accounting & Track Status Lifecycle"]
  D --> E["Drill Into Training Tasks & Assign Deliverables to HRM Staff"]
  E --> F["Collect 1-5 Star Task Feedback & Comments"]
  F --> G["Close Training Session as Completed"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Training Taxonomy & Trainer Setup | Coordinator creates a Training Type and registers a Trainer linked to an HRM Branch and Department. | Validates branch/department foreign keys from HRM and stores instructor credentials and expertise tags. | New Training Types and Trainers become selectable in the Training creation modal dropdowns and searchable in their respective management tables. |
| Training Session Creation & Costing | Admin submits Manage Training List form with Trainer, start/end date-time, max participants, location, cost, and Scheduled status. | Persists training record, enforces date/time validity, and associates training cost metadata with the Accounting expense context. | Training row appears in Manage Training List (Title, Type, Trainer, Dates, Status, Branch, Location) with contextual Tasks, Edit, and Delete actions. |
| Task Assignment Drill-Down | Admin clicks the Tasks action button on a training row and creates a Training Task assigned to an HRM Employee. | Scopes task creation to the parent training ID and binds the assignee from the active HRM employee roster with a target Due Date. | Task renders in the scoped Training Tasks list (Title, Assigned To, Due Date, Status) with a Feedbacks action button. |
| Feedback Capture | Reviewer or participant clicks Feedbacks on a task, selects a 1-5 star rating, enters comments, and submits. | Associates user identity, timestamp, star score, and comment text with the target task record. | Feedback card immediately appears in the searchable Task Feedback grid showing user name, date, star rating, and commentary. |


### Documented Data Table Schemas
- **Columns:** Name, Branch, Department, and Description
- **Columns:** Name, Contact, Email, Experience, Branch, and Department
- **Columns:** Title, Training Type, Trainer, Start Date, End Date, Status, Branch, and Location
- **Columns:** Title, Assigned To, Due Date, and Status


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Training software is a comprehensive system designed to manage and track employee training programs within your organization. It allows you to create and monitor training sessions, manage trainers, and define training types. This software integrates with your HRM system and Accounting Add-On to ensure consistent data management across your organization.

> [!NOTE]
> Note: This Add-On is based on the HRM Add-On, so you must first activate it.

### How to Install the Add-On?

To Set Up the Training Add-On you can follow this link: Setup Add-On.

### How To Use The Training Add-On?


#### Manage Training Type

- To add a new training type, click the “Create” button on the training type page. Enter the name of the training type and provide a description. Select the branch from the dropdown (populated from the HRM System Setup), and the department dropdown will be populated based on the selected branch (comes from the HRM System Setup).
- The training type list page shows all training types with columns for Name, Branch, Department, and Description. You can search for specific training types using the search button at the top. Each training type record has Edit and Delete options in the Actions column.

- **UI Screenshot:** `training-dash1.webp` — training ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash1.webp))

#### Manage Trainer

- Click the “Create” button on the trainer page. Enter the trainer’s name, contact number, email address, years of experience, expertise, and qualifications. Select the branch from the dropdown (populated from the HRM System Setup), and the department dropdown will be populated based on the selected branch (comes from the HRM System Setup).
- The trainer list page shows all trainers with columns for Name, Contact, Email, Experience, Branch, and Department. You can search for specific trainers using the search button at the top. Each trainer record has Edit and Delete options in the Actions column.

- **UI Screenshot:** `training-dash2.webp` — training ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash2.webp))

#### Manage Training List

- To add a new training, click the “Create” button on the training list page. Enter the training title and select the training type from the dropdown (populated from the Training Type module) and trainer from the dropdown (populated from the Trainer module). Select the branch from the dropdown (populated from the HRM System Setup), and the department dropdown will be populated based on the selected branch.
- Enter the start date, end date, start time, and end time using the respective pickers. Specify the maximum participants, location, and cost for the training.
- Provide a description and select the status (Scheduled, Ongoing, Completed, or Cancelled) for the training.
- The training list page shows all trainings with columns for Title, Training Type, Trainer, Start Date, End Date, Status, Branch, and Location. You can search for specific trainings using the search button at the top. For each training record, use the Tasks action to open the Training Tasks page and manage tasks for that specific training, or use the Edit and Delete options as needed.

- **UI Screenshot:** `training-dash3.webp` — training ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash3.webp))

#### Manage Training Tasks

- Note: This page opens when clicking the Tasks button from the Training List and shows tasks specific to the selected training.
- To add a new training task, click the “Create” button on the training tasks page. Enter the task title, select the employee to assign from the dropdown (populated from HRM employees), set the due date using the date picker, and provide a description.
- The training tasks list page shows all tasks with columns for Title, Assigned To, Due Date, and Status. You can search for specific tasks using the search button at the top. For each task record, use the Mark Complete action to change the status to completed (this button will not display once the task is completed). You can also use the Edit action to update task details, the Feedbacks action to open the Task Feedbacks page and view or add feedback, or Delete the task as needed.

- **UI Screenshot:** `training-dash4.webp` — training ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash4.webp))

#### Manage Task Feedbacks

- Note: This page opens when clicking the Feedbacks button from Training Tasks and shows feedback specific to the selected task.
- To add new feedback, click the “Create” button on the task feedback page. Select a rating from 1 to 5 stars and enter your comments about the task.
- The task feedback page displays all feedback in a grid view showing the user name, feedback date, rating, and comments. You can search for specific feedback using the search button at the top. The feedback count is displayed in the Tasks list for easy tracking.

- **UI Screenshot:** `training-dash5.webp` — training ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 5 documentation images and 7 product screenshots, Training employs a straightforward hierarchical drill-down layout: top-level CRUD tables for Training Types, Trainers, and Training List, stepping down via row action buttons into contextual Training Tasks tables and finally a card-based Grid View for 1-5 star Task Feedbacks. The interface is clean and responsive (updated for RTL in v8.3), though it lacks calendar scheduling views, attendance sheets, or trainer utilization analytics.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Training Type | `training-dash1.webp` | training | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash1.webp) |
| 2 | Manage Trainer | `training-dash2.webp` | training | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash2.webp) |
| 3 | Manage Training List | `training-dash3.webp` | training | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash3.webp) |
| 4 | Manage Training Tasks | `training-dash4.webp` | training | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash4.webp) |
| 5 | Manage Task Feedbacks | `training-dash5.webp` | training | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/training-dash/training-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Training Add-on : Training Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Training Add-on : Training Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Training Add-on : Training Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : Training Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Session Attendance Tracking, Waitlists & Automated Recertification

Add per-session attendee enrollment/waitlist rosters enforcing the 'maximum participants' cap, QR/check-in attendance sheets, and automated renewal alerts for recurring compliance trainings (e.g., annual safety or HIPAA certifications).

### 6.2 [UX & UI] Employee Self-Nomination Catalog & Manager Approval Queue

Provide an employee-facing training calendar where staff can request seats in upcoming workshops, routing through their line manager and L&D budget approver before confirming enrollment.

### 6.3 [Architecture & API] Unified L&D Bridge Between Instructor-Led Training and LMS Courses

Merge instructor-led sessions (Training) and self-paced e-learning (LMS) into a single blended-learning catalog API with shared competency tags, pre-work quizzes, and post-training Kirkpatrick evaluation surveys.

### 6.4 [Security & Compliance] Auditable Compliance Transcripts & Mandatory Training Escalations

Generate tamper-evident compliance completion certificates with expiry dates and automatic escalation notices to HR and department heads when mandatory regulatory training passes its due date.

### 6.5 [Master HRMS Integration] Skills Matrix Auto-Update, Training Budget Ledger & Leave/Shift Conflict Check

Automatically append completed trainings and competencies to the employee's Master HRMS Skills Matrix, check Attendance/Shift/Leave schedules to prevent booking conflicts, and post actual trainer/venue invoices directly to departmental L&D budgets.
