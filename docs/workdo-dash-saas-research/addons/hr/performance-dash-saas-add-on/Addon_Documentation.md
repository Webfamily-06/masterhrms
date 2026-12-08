# Performance — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/performance-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Performance – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track employee performance and manage evaluations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/performance-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Performance |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 784 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | HRM, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, View, Grid View |

---

## 2. End-to-End Functional Flow Explanation

After activating the prerequisite HRM Add-On, HR administrators populate System Setup by creating Indicator Categories and Goal Types. They then define reusable Performance Indicators specifying category, measurement unit, and target value, and establish organizational Review Cycles (Monthly, Quarterly, Semi-annual, or Annual). Managers create Employee Goals mapped to HRM employees with targets, timelines, and progress tracking. When an appraisal window opens, HR or managers schedule Employee Reviews pairing each employee with a designated reviewer and cycle; reviewers open the Conduct Review page to score ratings and document pros/cons, updating the review status and central appraisal ledger.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate HRM Add-On & Define Indicator Categories and Goal Types"] --> B["Configure Performance Indicators with Units & Target Values"]
  B --> C["Create Review Cycles (Monthly, Quarterly, Semi-Annual, Annual)"]
  C --> D["Assign Time-Bound Employee Goals to HRM Staff"]
  D --> E["Schedule Employee Review Pairing Reviewee, Reviewer & Cycle"]
  E --> F["Execute Conduct Review with Ratings, Pros & Cons"]
  F --> G["Publish Completed Appraisal Record to Performance Ledger"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Taxonomy & Indicator Setup | HR Admin creates Indicator Categories, Goal Types, and Performance Indicators with target units and values. | Validates unique names and Active status flags, storing taxonomy records for downstream dropdown population. | Active categories and goal types immediately populate dropdowns in Performance Indicators and Employee Goals forms; records render in searchable CRUD tables. |
| Employee Goal Assignment | Manager selects an HRM employee, Goal Type, Start/End dates, Target, and initial Progress on Manage Employee Goals. | Binds goal to the HRM employee foreign key, validates date ranges, and calculates visual progress indicator state. | Goal entry appears in List and Grid views displaying Title, Employee, Goal Type, Target, Progress bar, dates, and status badge. |
| Review Cycle & Appraisal Scheduling | HR creates a Review Cycle and schedules an Employee Review selecting Reviewee, Reviewer, Cycle, and Review Date. | Links two HRM employee records (reviewee and reviewer) to the active Review Cycle and initializes review status as pending. | Scheduled review appears in Manage Employee Reviews table with Conduct Review action enabled for the assigned reviewer. |
| Conducting Formal Appraisal | Reviewer opens the Conduct Review page, enters performance ratings, writes pros/cons feedback, and submits. | Aggregates overall rating value, persists qualitative strengths and improvement commentary, and transitions review status to Completed. | Appraisal row updates with computed Rating and Completed status, becoming available for historical View inspection. |


### Documented Data Table Schemas
- **Columns:** Name, Description, and Status
- **Columns:** Name, Description, and Status
- **Columns:** Name, Category, Unit, Target Value, and Status
- **Columns:** Title, Employee, Goal Type, Target, Progress, Start Date, End Date, and Status
- **Columns:** Name, Frequency, Description, Status, and Created date
- **Columns:** Employee, Reviewer, Review Cycle, Review Date, Rating, and Status


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Performance Add-On is a comprehensive system designed to help organizations manage and track employee performance. It enables you to create performance indicators, conduct appraisals, set and monitor goals, and manage the performance types and competencies used in evaluations. This software integrates with your HRM system to ensure consistent employee data across your organization.

> [!NOTE]
> Note: This Add-On is based on the HRM Add-On, so you will need to activate it first.

### How To Install a Add-On?

To Set Up the Performance Add-On, you can follow this link: Setup Add-On.

### How To Use The Performance Add-On?


#### System Setup


##### Manage Indicator Categories

- Click the “Create” button on the indicator Category page to add a new type. Enter the indicator Category name, provide a description, and set the status (Active or Inactive).
- The indicator Category list page shows all Categories with columns for Name, Description, and Status. Each indicator Category record has Edit and Delete options in the Actions column.

- **UI Screenshot:** `performance-dash1.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash1.webp))

##### Manage Goal Types

- Click the “Create” button on the goal types page to add a new type. Enter the goal type name, provide a description, and set the status (Active or Inactive).
- The goal types list page shows all types with columns for Name, Description, and Status. Each goal type record has Edit and Delete options in the Actions column.

- **UI Screenshot:** `performance-dash2.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash2.webp))

#### Manage Performance Indicators

- Click the “Create” button on the performance indicators page to add a new indicator. Enter the indicator name and select the category from the dropdown (populated from the Performance System Setup Indicator Categories module). Provide a description, specify the measurement unit, set the target value, and choose the status (Active or Inactive).
- The performance indicators list page shows all indicators with columns for Name, Category, Unit, Target Value, and Status. You can search for specific indicators using the search button at the top. For each indicator record, use the View action to see complete performance indicator details, Edit to update information, or Delete the record as needed.

- **UI Screenshot:** `performance-dash3.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash3.webp))

#### Manage Employee Goals

- Click the “Create” button on the employee goals page to set up a new goal. Select the employee from the dropdown (populated from HRM Add-On employees) and choose the goal type from the dropdown (populated from the Performance System Setup Goal Type section).
- Enter the goal title and provide a description. Set the start date and end date using the date pickers, specify the target, and enter the current progress. Choose the status (Not Started, In Progress, Completed, or Overdue) to track goal progress.
- The employee goals list page shows all goals with columns for Title, Employee, Goal Type, Target, Progress, Start Date, End Date, and Status. You can search for specific goals or switch to Grid View for an alternative display layout using the buttons at the top. For each goal record, use the View action to see complete employee goal details, Edit to update information, or Delete the record as needed.

- **UI Screenshot:** `performance-dash4.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash4.webp))

#### Manage Review Cycles

- Click the “Create” button on the review cycles page to create a new cycle. Enter the cycle name and select the frequency (Monthly, Quarterly, Semi-annual, or Annual) from the dropdown. Provide a description and set the status (Active or Inactive) to control cycle availability.
- The review cycles list page shows all cycles with columns for Name, Frequency, Description, Status, and Created date. You can search for specific review cycles using the search button at the top. For each cycle record, use the View action to see complete review cycle details, Edit to update information, or Delete the record as needed.

- **UI Screenshot:** `performance-dash5.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash5.webp))

#### Manage Employee Reviews

- Click the “Create” button on the employee reviews page to schedule a new review. Select the employee being reviewed from the dropdown (populated from HRM Add-On employees section) and choose the reviewer from the dropdown (also populated from HRM Add-On employees). Select the review cycle from the dropdown (populated from the Performance Review Cycles section), set the review date using the date picker, and choose the status (Pending, In Progress, Completed, or Cancelled).
- The employee reviews list page shows all reviews with columns for Employee, Reviewer, Review Cycle, Review Date, Rating, and Status. You can search for specific reviews using the search button at the top. For each review record, use the Conduct Review action to open the review form, the View action to see complete employee review details, Edit to update information, or the Delete action to delete the record as needed.

- **UI Screenshot:** `performance-dash6.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash6.webp))

##### Conduct Review Page:

- The conduct review interface displays review information, including the employee name, reviewer name, and review cycle. In the performance ratings section, provide a rating using the rating field, enter pros and cons for comprehensive feedback, and set the completion date using the date picker to finalize the review.

- **UI Screenshot:** `performance-dash7.webp` — performance dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 documentation screenshots and 6 product images, the UI follows a minimalist enterprise CRUD architecture: nested System Setup tables for Categories and Goal Types, searchable List/Grid views with progress bars for Employee Goals, and a dedicated Conduct Review form page featuring employee/reviewer header metadata, star/numeric rating inputs, and structured Pros/Cons text blocks. Notably, it lacks an analytical bell-curve or calibration dashboard compared to newer modules like Recruitment or Performance Indicator.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Indicator Categories | `performance-dash1.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash1.webp) |
| 2 | Manage Goal Types | `performance-dash2.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash2.webp) |
| 3 | Manage Performance Indicators | `performance-dash3.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash3.webp) |
| 4 | Manage Employee Goals | `performance-dash4.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash4.webp) |
| 5 | Manage Review Cycles | `performance-dash5.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash5.webp) |
| 6 | Manage Employee Reviews | `performance-dash6.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash6.webp) |
| 7 | Conduct Review Page: | `performance-dash7.webp` | performance dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/performance-dash/performance-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 6
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Performance Add-on : Performance Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Performance Add-on : Performance Updated
- **v7.8** (July 6th 2026) [Updated]: Add-on : Performance Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Performance Indicator Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Performance Indicator Added
- **v1.2** (Jun 23th 2023) [Added]: Add-on : Performance Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] 360-Degree Multi-Rater, Self-Appraisal & Automated Cycle Rollouts

Extend the single-reviewer model to support employee self-assessments, peer nominations, skip-level sign-off, and automated bulk review generation when a Review Cycle start date arrives, complete with overdue escalation reminders.

### 6.2 [UX & UI] 9-Box Talent Grid & Calibration Dashboard

Add a manager calibration matrix and 9-box Performance-vs-Potential scatter view so HR and executives can normalize rating inflation across departments before finalizing appraisal outcomes.

### 6.3 [Architecture & API] Weighted OKR Alignment & Real-Time KPI Data Binding

Allow Performance Indicators to support weighted scoring formulas and bind dynamically to live ERP/HRMS metrics (e.g., attendance punctuality, project delivery rate, sales quota attainment) rather than manual static progress entry.

### 6.4 [Security & Compliance] Employee Acknowledgment Sign-Off & Immutable Appraisal Snapshots

Require timestamped digital acknowledgment (with optional employee rebuttal comment) after manager review release, and lock finalized review records against silent post-hoc edits via an append-only audit trail.

### 6.5 [Master HRMS Integration] Direct Link to Compensation Merit Cycles, PIPs & Training Plans

Connect finalized Master HRMS appraisal ratings directly to annual merit increase/bonus eligibility bands in Payroll, trigger Performance Improvement Plans (PIPs) below threshold scores, and auto-recommend Training/LMS courses for documented 'cons' skill gaps.
