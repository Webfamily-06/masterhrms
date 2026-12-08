# Timesheet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Timesheet |
| **Full Marketplace Title** | Timesheet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Timesheet Management Software for Employee Hour Logging |
| **Slug / Product ID** | `timesheet-dash-saas-add-on` (WP ID: `2918`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #21 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 169 sales · 4.8/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 23 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/timesheet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/timesheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Timesheet |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 570 Words |

---

## 2. Core Add-On Function

The Timesheet Add-On provides centralized daily work-hour logging across WorkDo Dash SaaS through three adaptive capture modes—HRM Clock-In/Out attendance sync, Taskly project-task allocation, and standalone manual entry. Built with role-scoped visibility and a monthly calendar-matrix overview, it enables organizations to audit staff utilization, daily workforce totals, and project effort alongside leave and holiday context.

### Primary Roles & Actors
- **Staff Employee**
- **Project Manager**
- **HR Attendance Administrator**
- **Department Manager**
- **Client Billing / Finance Coordinator**

### Key Functional Capabilities
- Adaptive three-mode entry architecture automatically exposing Clock In/Out Wise when HRM is enabled, Project Wise when Taskly is active, and Manual entry as an always-available fallback
- Automatic hours and minutes pre-population from HRM attendance clock-in/clock-out logs for a chosen staff user and date
- Project-and-task linked time logging filtering selectable projects and child tasks to the assigned user with 0–12 hour and minute granular pickers plus work notes
- Role-based data isolation restricting Staff users to viewing and logging only their own timesheets and assigned tasks while granting Admins organization-wide oversight
- Monthly calendar-grid Manage Timesheet view displaying one row per employee across every day of the month, with inline Leave and Holiday legend indicators
- Automatic horizontal per-employee monthly Total column and vertical per-day Daily Total summation row

### Cross-Module Ecosystem Touchpoints
`HRM` · `Project` · `Projects` · `Taskly`

---

## 3. High-Level Add-On Flow

Once installed, Timesheet dynamically inspects active sibling add-ons: enabling HRM unlocks the Clock In/Out Wise radio option, while enabling Taskly unlocks Project Wise time entry; otherwise users default to Manual mode. To log time, an admin or staff member clicks Create, chooses the entry mode, selects the Staff user (restricted to self for Staff roles) and Date, and either pulls auto-populated hours/minutes from HRM attendance or picks an assigned Project/Task with hours (0–12), minutes, and descriptive notes. All entries aggregate into the monthly calendar-style Manage Timesheet matrix where employees appear as rows, calendar days as columns, leave/holiday days are visually marked via legends, and the system automatically computes each employee's monthly Total and the organization's Daily Total across all staff.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dynamic Mode Discovery | User opens the Create Timesheet modal | Checks module enablement flags for HRM and Taskly and inspects the logged-in user's role | Conditionally renders radio options for Clock In/Out Wise, Project Wise, and Manual, and restricts the Staff dropdown for non-admin users |
| HRM Attendance Synchronization | User selects Clock In/Out Wise, picks a Staff user, and chooses a Date | Queries HRM attendance records matching the user and date to compute elapsed duration between clock-in and clock-out | Automatically populates the Hours and Minutes fields if attendance exists on that date |
| Cascading Project Task Lookup | User selects Project Wise and picks a Project | Filters Taskly tasks belonging to the selected project and assigned to the target user | Populates the Task dropdown dynamically so users can only log time to authorized tasks |
| Monthly Calendar Matrix Aggregation | User loads Manage Timesheet for a given month | Pivots daily entries by Employee x Day, overlays HRM Leave and Holiday flags, and computes row and column sums | Renders the employee-by-day grid with Leave/Holiday visual legend markers, rightmost monthly Total column, and bottom Daily Total row |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 23 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v5.6` | December 23rd 2024 | Updated | Add-on : Timesheet Updated |
| `v1.4` | Jul 11th 2023 | Added | Add-on : Timesheet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Weekly Submission, Manager Approval, and Lock State Machine**
   Introduce formal Draft -> Submitted -> Approved/Rejected timesheet approval workflows with lock periods so managers verify logged hours before billing or payroll consumption instead of allowing unreviewed ad-hoc edits.

2. **[UX & UI] Remove 12-Hour Entry Cap and Add Weekly Grid Quick-Entry plus Live Timer**
   Lift the rigid 0–12 hour selector limitation to support double shifts or aggregate weekly entries, enable inline multi-day grid editing directly on the calendar matrix, and provide a start/stop stopwatch timer widget.

3. **[Architecture & API] Billable vs Non-Billable Flagging and One-Click Client Invoicing**
   Tag each timesheet entry with billable status, role/task hourly billing rate, and cost rate so approved Project Wise hours can convert directly into draft Sales Invoices and update project budget burn accurately.

4. **[Security & Compliance] Overtime Policy Enforcement and Duplicate-Hour Overlap Prevention**
   Validate that combined manual, project, and clock-in entries for an employee on a single date cannot exceed 24 hours or conflict with approved full-day leave records, flagging statutory overtime thresholds automatically.

5. **[Master HRMS Integration] Bidirectional Shift Roster and Payroll Overtime Feed**
   Feed approved regular, night-differential, and overtime hours directly into Master HRMS Payroll runs while reconciling discrepancies between biometric/web clock-in duration and logged project task hours.
