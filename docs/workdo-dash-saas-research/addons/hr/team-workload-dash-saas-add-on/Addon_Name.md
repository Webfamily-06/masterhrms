# Team Workload — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Team Workload |
| **Full Marketplace Title** | Team Workload – Dash SaaS Add-On |
| **SEO Positioning Headline** | Team Workload Management Software for Capacity Planning |
| **Slug / Product ID** | `team-workload-dash-saas-add-on` (WP ID: `7391`) |
| **Primary Category** | HR (`hr`) |
| **All Categories** | HR |
| **Catalog Popularity Rank** | #60 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 92 sales · 4.9/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 December 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/team-workload-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/team-workload-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=TeamWorkload |
| **Captured Media Assets** | 6 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 730 Words |

---

## 2. Core Add-On Function

Team Workload provides visual capacity planning, staff schedule allocation, and daily utilization monitoring across workspace teams. By pairing per-employee weekday hour capacities and holiday calendars with daily timesheet logging, it surfaces overloaded staff immediately through red overtime highlighting and executive utilization charts, helping operations and project leaders balance assignments before burnout or missed deadlines occur.

### Primary Roles & Actors
- **Resource / Operations Manager**
- **Project / Team Manager**
- **HR / Workspace Administrator**
- **Employee / Team Member**

### Key Functional Capabilities
- Staff Shifting matrix defining individualized daily working hours per weekday, per-staff holiday consideration toggles, and total weekly capacity limits.
- Workload Overview grid displaying every employee's name, role, capacity, and side-by-side daily Estimated Time (E) vs. Spent Time (S), automatically highlighting excess logged hours in red.
- Graphical Report dashboard featuring a Capacity Allocation Donut chart (total, available, spent), Weekly Capacity vs. Utilization Line graph, and per-employee Estimated vs. Actual Bar chart.
- Built-in multi-day Holiday management with date-range filters that gracefully defers to HRM's HR Admin Holiday module whenever HRM is active.
- Workload Timesheet submission (user, date, hours, minutes, notes) feeding daily Spent Time, similarly deferring to the dedicated Timesheet module when installed.

### Cross-Module Ecosystem Touchpoints
`HRM`

---

## 3. High-Level Add-On Flow

Workspace administrators begin in Staff Shifting by defining each team member's per-weekday working hours, holiday consideration toggle, and total weekly capacity. Next, holidays are configured either inside Team Workload's Holidays page or via HRM's HR Admin Holiday section if HRM is active. As work proceeds, employees or managers log daily hours, minutes, and notes via Workload Timesheet (or the standalone Timesheet module if active). The Workload Overview grid aggregates these logs against configured capacities day-by-day using Estimated (E) vs. Spent (S) indicators—flagging overtime entries in red—while the Report tab renders donut, line, and bar utilization visualizations for resource rebalancing.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Staff Capacity Configuration | Admin opens Staff Shifting, selects a staff member, enters weekday hour allotments, toggles holiday consideration, and saves. | Computes total weekly capacity across active workdays and stores creator-scoped staff schedule parameters. | Staff member appears in the Staff Shifting matrix with daily hours, holiday status, and weekly capacity total ready for utilization calculations. |
| Conditional Module Delegation (Holidays & Timesheets) | User attempts to manage Holidays or Workload Timesheets when HRM or Timesheet modules are already enabled. | Checks active module registry flags to prevent duplicate calendars or fragmented time logs across add-ons. | Redirects data authority to HRM HR Admin Holidays or the dedicated Timesheet menu while keeping Team Workload calculations synchronized. |
| Daily Timesheet Logging & Overflow Detection | User submits a timesheet entry with user, date, hours, minutes, and task notes exceeding daily estimated capacity. | Aggregates Spent Time (S) for that employee/date, subtracts from configured Estimated Time (E) adjusted for holidays, and evaluates overflow threshold. | Workload Overview cell updates S value immediately and highlights excess overtime hours in red to alert managers. |
| Capacity Analytics Rendering | Manager navigates to Overview -> Report. | Queries workspace staff capacities, holiday exclusions, and logged spent hours across the week to compute utilization percentages. | Renders three synchronized charts: Total/Available/Spent Donut chart, daily Capacity vs. Utilization Line graph, and individual Estimated vs. Actual Bar chart. |


---

## 5. Changelog & Version History

- **Published:** 21 December 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Team Workload Add-on : Team Workload Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Team Workload Add-on : Team Workload Updated |
| `v3.2` | December 21st 2023 | Added | Add-on : Team Workload Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Project Task Allocation Forecast & Overload Approval Alerts**
   Pull future Estimated Time (E) dynamically from assigned Project/Task due dates and estimated hours instead of static capacity ceilings, triggering automated Slack/email alerts when a new task assignment pushes an employee past 100% weekly utilization.

2. **[UX & UI] Interactive Drag-and-Drop Resource Reallocation Timeline**
   Upgrade the static E/S grid into an interactive heatmap timeline where managers can filter by skill/department and drag overloaded task blocks from red-flagged employees onto under-utilized teammates with instant capacity recalculation.

3. **[Master HRMS Integration] Live Leave, Shift Roster & Part-Time Contract Capacity Sync**
   Automatically deduct approved Master HRMS Leave requests (PTO, sick leave, half-days) and pull contracted hours directly from Shift Management and Employment Contracts instead of manually duplicating weekday schedules in Staff Shifting.

4. **[Architecture & API] Role/Department Rollups & Multi-Week Capacity Forecasting API**
   Extend reporting beyond single-week snapshots to 30/60/90-day capacity vs. demand forecasting grouped by Branch, Department, and Job Role, exposing a unified Capacity API for Recruitment headcount planning.

5. **[Security & Compliance] Labor-Law Overtime Caps & Rest-Period Enforcement**
   Add configurable jurisdictional maximum daily/weekly working-hour limits (e.g., EU Working Time Directive 48-hour cap) that distinguish soft warnings from hard compliance violations and feed auditable overtime logs to Payroll.
