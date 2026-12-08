# Team Workload — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/team-workload-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Team Workload – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage team workloads, tasks, and resource allocation in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/team-workload-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TeamWorkload |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 730 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | HRM |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Workspace administrators begin in Staff Shifting by defining each team member's per-weekday working hours, holiday consideration toggle, and total weekly capacity. Next, holidays are configured either inside Team Workload's Holidays page or via HRM's HR Admin Holiday section if HRM is active. As work proceeds, employees or managers log daily hours, minutes, and notes via Workload Timesheet (or the standalone Timesheet module if active). The Workload Overview grid aggregates these logs against configured capacities day-by-day using Estimated (E) vs. Spent (S) indicators—flagging overtime entries in red—while the Report tab renders donut, line, and bar utilization visualizations for resource rebalancing.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Per-Staff Weekday Hours & Holiday Toggle in Staff Shifting"] --> B{"HRM Module Active?"}
  B -->|"Yes"| C["Sync Holidays from HRM HR Admin"]
  B -->|"No"| D["Create Multi-Day Holidays in Team Workload"]
  C --> E["Log Daily Hours, Minutes & Notes via Timesheet"]
  D --> E
  E --> F["Compare Estimated vs Spent Hours in Workload Grid"]
  F --> G["Highlight Overtime in Red & Render Donut/Line/Bar Reports"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Staff Capacity Configuration | Admin opens Staff Shifting, selects a staff member, enters weekday hour allotments, toggles holiday consideration, and saves. | Computes total weekly capacity across active workdays and stores creator-scoped staff schedule parameters. | Staff member appears in the Staff Shifting matrix with daily hours, holiday status, and weekly capacity total ready for utilization calculations. |
| Conditional Module Delegation (Holidays & Timesheets) | User attempts to manage Holidays or Workload Timesheets when HRM or Timesheet modules are already enabled. | Checks active module registry flags to prevent duplicate calendars or fragmented time logs across add-ons. | Redirects data authority to HRM HR Admin Holidays or the dedicated Timesheet menu while keeping Team Workload calculations synchronized. |
| Daily Timesheet Logging & Overflow Detection | User submits a timesheet entry with user, date, hours, minutes, and task notes exceeding daily estimated capacity. | Aggregates Spent Time (S) for that employee/date, subtracts from configured Estimated Time (E) adjusted for holidays, and evaluates overflow threshold. | Workload Overview cell updates S value immediately and highlights excess overtime hours in red to alert managers. |
| Capacity Analytics Rendering | Manager navigates to Overview -> Report. | Queries workspace staff capacities, holiday exclusions, and logged spent hours across the week to compute utilization percentages. | Renders three synchronized charts: Total/Available/Spent Donut chart, daily Capacity vs. Utilization Line graph, and individual Estimated vs. Actual Bar chart. |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Team Workload Add-On is a highly effective tool for managing employee workloads with ease and efficiency. It tracks and records each employee’s workload information, which can be used to monitor progress and enhance productivity. This Add-On also offers the ability to view graphical representations of workload reports, providing a clearer understanding of overall workload distribution. You can easily add users along with their daily working capacity, and the system will automatically calculate and display their total working hours per week, making weekly workload management simple. Overall, this platform is an excellent solution for managing employee workloads efficiently and effectively.

### How to Install the Add-On?

To Set Up the Team Workload Add-On, you can follow this link: Setup Add-On.

### How To Use The Team Workload Add-On?

- Once you purchase and install the Team Workload Add-On, go to the sidebar and search for the Team Workload Add-On. You will get to see many pages over there.

#### Overview

- So this overview contains two kinds of overviews: workload and report, which are explained below.

#### Workload

- To create a new timesheet, click on the create button at the top of the page. Enter important details such as selected user, date, hours, minutes, and notes.
- On this page, you will see the list of employees. Having information such as the employee’s name, role, and capacity.
- E stands for Estimated Time, and S stands for Spent Time.
- In the following rows, information about working hours is displayed along with the corresponding day and date.
- If the time spent exceeds the estimated time, it will automatically be highlighted in red. The total of all the information will be given below:

- **UI Screenshot:** `team-workload-dash1.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash1.webp))

#### Report

- A graphical overview of staff capacity is provided in this section that displays comprehensive workforce metrics, utilization patterns, and capacity distribution to monitor team performance and optimize resource allocation.
- The donut chart displays information on total capacity, available capacity, and time spent, with visual segments showing the breakdown of capacity allocation and utilization status across the team.
- The line graph illustrates the weekly capacity vs utilization trends for each day throughout the week, showing capacity levels and utilization percentages to identify workload patterns and distribution.
- The bar graph illustrates the total capacity hours for each employee by comparing estimated hours against actual hours worked, providing individual performance metrics for all team members.
- When filtering by a specific employee in the overview section, the report dynamically updates to display detailed information and performance metrics specific to the selected employee only.

- **UI Screenshot:** `team-workload-dash2.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash2.webp))

#### Staff Shifting

- To create staff workload settings, click on the create button at the top of the page to add new staff members and configure their work schedule details.
- Enter important details such as staff member name, working hours for each day of the week, holiday allocation, and total weekly capacity to establish complete scheduling parameters.
- The staff shifting table displays all team members with their daily working hours for each day of the week, holiday status, and total weekly capacity hours for easy visibility and management.
- Each staff member record includes edit and delete action buttons in the Actions column, allowing you to modify staff details or remove staff members from the workload settings as needed.

- **UI Screenshot:** `team-workload-dash3.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash3.webp))

- **UI Screenshot:** `team-workload-dash4.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash4.webp))

#### Holidays

- To create holidays, click on the create button at the top of the page. Enter important details such as occasion, start date, and end date.
- You can also filter the holidays, start, and end dates.
- On this page, you can see the list of holidays with the option to edit and delete the list.
- Note: When the HRM module is not active, only you can create Holidays from the Team Workload module; otherwise, you can create Holidays from the HRM module’s HR Admin menu, Holidays

- **UI Screenshot:** `team-workload-dash5.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash5.webp))

#### Workload Timesheet

- To create a new timesheet, click on the create button at the top of the page. Enter important details such as users, date, hours, minutes, and notes.
- On this page, you can see the list of timesheets with the option to edit and delete them list.
- The timesheet created by the user by adding the date, hours, and minutes will be considered the timesheet for that particular selected user and day. This will count as the time spent on that particular day.

- **UI Screenshot:** `team-workload-dash6.webp` — team-workload ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash6.webp))

> [!NOTE]
> Note: When the Timesheet module is not active, only you can create Workload Timesheet from the Team Workload module; otherwise, you can create Timesheet from the Timesheet module’s menu.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Across 6 documentation images and 6 product screenshots, Team Workload balances dense operational grids with executive telemetry: the Staff Shifting and Workload Overview screens use spreadsheet-style day-column tables with E/S cell pairs and red alert badges for over-allocation, while the Report screen showcases a clean 3-chart analytical layout (Donut, Line, Bar) styled consistently with WorkDo's responsive RTL-ready card framework.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Workload | `team-workload-dash1.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash1.webp) |
| 2 | Report | `team-workload-dash2.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash2.webp) |
| 3 | Staff Shifting | `team-workload-dash3.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash3.webp) |
| 4 | Staff Shifting | `team-workload-dash4.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash4.webp) |
| 5 | Holidays | `team-workload-dash5.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash5.webp) |
| 6 | Workload Timesheet | `team-workload-dash6.webp` | team-workload | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/team-workload-dash/team-workload-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 December 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Team Workload Add-on : Team Workload Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Team Workload Add-on : Team Workload Updated
- **v3.2** (December 21st 2023) [Added]: Add-on : Team Workload Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Project Task Allocation Forecast & Overload Approval Alerts

Pull future Estimated Time (E) dynamically from assigned Project/Task due dates and estimated hours instead of static capacity ceilings, triggering automated Slack/email alerts when a new task assignment pushes an employee past 100% weekly utilization.

### 6.2 [UX & UI] Interactive Drag-and-Drop Resource Reallocation Timeline

Upgrade the static E/S grid into an interactive heatmap timeline where managers can filter by skill/department and drag overloaded task blocks from red-flagged employees onto under-utilized teammates with instant capacity recalculation.

### 6.3 [Master HRMS Integration] Live Leave, Shift Roster & Part-Time Contract Capacity Sync

Automatically deduct approved Master HRMS Leave requests (PTO, sick leave, half-days) and pull contracted hours directly from Shift Management and Employment Contracts instead of manually duplicating weekday schedules in Staff Shifting.

### 6.4 [Architecture & API] Role/Department Rollups & Multi-Week Capacity Forecasting API

Extend reporting beyond single-week snapshots to 30/60/90-day capacity vs. demand forecasting grouped by Branch, Department, and Job Role, exposing a unified Capacity API for Recruitment headcount planning.

### 6.5 [Security & Compliance] Labor-Law Overtime Caps & Rest-Period Enforcement

Add configurable jurisdictional maximum daily/weekly working-hour limits (e.g., EU Working Time Directive 48-hour cap) that distinguish soft warnings from hard compliance violations and feed auditable overtime logs to Payroll.
