# Timesheet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/timesheet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Timesheet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track work hours, timesheets, and employee productivity in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/timesheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Timesheet |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 570 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | HRM, Project, Projects, Taskly |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Once installed, Timesheet dynamically inspects active sibling add-ons: enabling HRM unlocks the Clock In/Out Wise radio option, while enabling Taskly unlocks Project Wise time entry; otherwise users default to Manual mode. To log time, an admin or staff member clicks Create, chooses the entry mode, selects the Staff user (restricted to self for Staff roles) and Date, and either pulls auto-populated hours/minutes from HRM attendance or picks an assigned Project/Task with hours (0–12), minutes, and descriptive notes. All entries aggregate into the monthly calendar-style Manage Timesheet matrix where employees appear as rows, calendar days as columns, leave/holiday days are visually marked via legends, and the system automatically computes each employee's monthly Total and the organization's Daily Total across all staff.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Timesheet Module"] --> B["Detect Active HRM and Taskly Add-Ons"]
  B --> C{"Select Entry Type"}
  C -->|"HRM Active"| D["Clock In/Out Wise Auto-Populate Hours"]
  C -->|"Taskly Active"| E["Project Wise Select Assigned Project and Task"]
  C -->|"Fallback"| F["Manual Date, Hours, Minutes and Notes"]
  D --> G["Save Time Entry Under Role-Based Scope"]
  E --> G
  F --> G
  G --> H["Aggregate Monthly Grid with Leave, Holiday and Totals"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dynamic Mode Discovery | User opens the Create Timesheet modal | Checks module enablement flags for HRM and Taskly and inspects the logged-in user's role | Conditionally renders radio options for Clock In/Out Wise, Project Wise, and Manual, and restricts the Staff dropdown for non-admin users |
| HRM Attendance Synchronization | User selects Clock In/Out Wise, picks a Staff user, and chooses a Date | Queries HRM attendance records matching the user and date to compute elapsed duration between clock-in and clock-out | Automatically populates the Hours and Minutes fields if attendance exists on that date |
| Cascading Project Task Lookup | User selects Project Wise and picks a Project | Filters Taskly tasks belonging to the selected project and assigned to the target user | Populates the Task dropdown dynamically so users can only log time to authorized tasks |
| Monthly Calendar Matrix Aggregation | User loads Manage Timesheet for a given month | Pivots daily entries by Employee x Day, overlays HRM Leave and Holiday flags, and computes row and column sums | Renders the employee-by-day grid with Leave/Holiday visual legend markers, rightmost monthly Total column, and bottom Daily Total row |


### Documented Data Table Schemas
- **Columns:** every day of the selected month


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Timesheet Add-On allows you to track and record work hours for staff members across different activities and projects. This Add-On provides three distinct methods for creating timesheets depending on which other Add-Ons are active in your system: Clock In/Clock Out tracking when the HRM Add-On is enabled, Project-based time tracking when the Taskly Add-On is active, and Manual time entry for flexible recording. The system automatically calculates hours and minutes while providing comprehensive reporting and management capabilities for time tracking across your organization.

### How to Install the Add-On?

To Set Up the Timesheet Add-On, you can follow this link: Setup Add-On.

### How to Use The Timesheet Add-On?


#### Clock In/Out via HRM Add-On

- To access the Timesheet Add-On, navigate to the sidebar and go to the Timesheet section. The system provides three different ways to create timesheets based on your Add-On configuration and tracking needs.
- The Clock In/Clock Out Wise option appears only when the HRM Add-On is active in your system. To create a timesheet using this method, click the “Create” button and select Clock In/Clock Out Wise from the available options.
- Choose a user from the dropdown, which displays all users from User Management with the Staff role. Select the Date for which you want to create the timesheet.
- The Hours and Minutes fields will automatically populate if the selected user has attendance recorded on the chosen date, pulling the time data directly from their clock-in and clock-out records. Add any specific details in the Notes section to provide context for the timesheet entry.

- **UI Screenshot:** `timesheet-dash1.webp` — timesheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash1.webp))

#### Log Time for Project Tasks

- The Project Wise option becomes available only when the Taskly Add-On is active in your system. To create a project-based timesheet, click the “Create” button and select Project Wise. Choose a user from the Staff role dropdown it comes from the user section, then select a Project from all available projects in the Projects section.
- The Task dropdown will populate with tasks related to your selected project. Choose the Date for the timesheet entry. Set the Hours by selecting a value from 0 to 12, and choose Minutes from the available options: 1 to 60. Enter any relevant information in the Notes section to document the work performed.

- **UI Screenshot:** `timesheet-dash2.webp` — timesheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash2.webp))

#### Manual Time Entry

- To add a new time entry, click the “Create” button at the top of the manage timesheet page. Choose the Type (Clock In/Out, Project, or Manual) by using the radio button, then select a User from the dropdown (comes from the user management), Date, and enter the Hours and Minutes worked. You can also add optional Notes for context.

- **UI Screenshot:** `timesheet-dash3.webp` — timesheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash3.webp))

#### Role-Based Timesheet Access & Controls

- The Manage Timesheet page gives you a calendar-style overview of employee working hours, letting you track time logged per day, per employee, across the month. At the top of the page, you can navigate between months and years using the “August” and “2026” dropdowns.
- Two legend indicators, “Leave” and “Holiday”, help you identify days marked as leave or holidays within the grid below.
- The timesheet grid lists each Employee in a row, with a column for every day of the selected month. Each cell shows the hours and minutes logged by that employee on that day, or a “–” if nothing was recorded.
- The rightmost “Total” column adds up each employee’s hours for the entire month, while the “Daily Total” row at the bottom sums up all employees’ hours for each individual day.

- **UI Screenshot:** `timesheet-dash4.webp` — timesheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product images and 4 documentation screenshots, the core visual centerpiece is a dense spreadsheet-like monthly calendar matrix showing employees down the left axis, day numbers across columns, color-coded Leave and Holiday legend indicators at the top, and bold summary totals on the right edge and bottom footer. The creation dialog uses radio-button mode switching to progressively reveal attendance-synced fields or cascading project/task selectors.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Clock In/Out via HRM Add-On | `timesheet-dash1.webp` | timesheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash1.webp) |
| 2 | Log Time for Project Tasks | `timesheet-dash2.webp` | timesheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash2.webp) |
| 3 | Manual Time Entry | `timesheet-dash3.webp` | timesheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash3.webp) |
| 4 | Role-Based Timesheet Access & Controls | `timesheet-dash4.webp` | timesheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/timesheet-dash/timesheet-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 23 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v5.6** (December 23rd 2024) [Updated]: Add-on : Timesheet Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : Timesheet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Weekly Submission, Manager Approval, and Lock State Machine

Introduce formal Draft -> Submitted -> Approved/Rejected timesheet approval workflows with lock periods so managers verify logged hours before billing or payroll consumption instead of allowing unreviewed ad-hoc edits.

### 6.2 [UX & UI] Remove 12-Hour Entry Cap and Add Weekly Grid Quick-Entry plus Live Timer

Lift the rigid 0–12 hour selector limitation to support double shifts or aggregate weekly entries, enable inline multi-day grid editing directly on the calendar matrix, and provide a start/stop stopwatch timer widget.

### 6.3 [Architecture & API] Billable vs Non-Billable Flagging and One-Click Client Invoicing

Tag each timesheet entry with billable status, role/task hourly billing rate, and cost rate so approved Project Wise hours can convert directly into draft Sales Invoices and update project budget burn accurately.

### 6.4 [Security & Compliance] Overtime Policy Enforcement and Duplicate-Hour Overlap Prevention

Validate that combined manual, project, and clock-in entries for an employee on a single date cannot exceed 24 hours or conflict with approved full-day leave records, flagging statutory overtime thresholds automatically.

### 6.5 [Master HRMS Integration] Bidirectional Shift Roster and Payroll Overtime Feed

Feed approved regular, night-differential, and overtime hours directly into Master HRMS Payroll runs while reconciling discrepancies between biometric/web clock-in duration and logged project task hours.
