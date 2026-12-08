# Smart Reports — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/smart-reports-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Smart Reports – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Smart Reports Add-On for Dash SaaS with real-time business reporting and analytics. |
| **Official Guide URL** | https://workdo.io/documents/smart-reports-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SmartReports |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 2918 words |
| **Embedded Workflow Screenshots** | 16 images |
| **Cross-Module References** | CRM, Project, Projects, Sales, Inventory, Invoice, Deal |
| **Detected UI Actions** | View, Filter, Export, Pay, Grid View |

---

## 2. End-to-End Functional Flow Explanation

After installing and enabling Smart Reports in WorkDo Dash SaaS (no standalone setup form required), users open the centralized Smart Reports landing dashboard where eight KPI snapshot cards dynamically query enabled core modules (HRM, Accounting/Invoices, CRM, Inventory/Product Service, and Projects). Clicking any report card opens a dedicated report view pre-scoped to the current month (or prior payroll cycle for Payroll Sheet), displaying a four-metric summary bar and contextual filter controls (date range, branch, department, pipeline, category, warehouse, or project status). Users toggle between analytical view modes—such as Calendar/Timeline views for attendance and leave, Salary Comparison and dual-panel Task/Budget charts for payroll and projects, or grouping switches (By Pipeline/Stage/Status or By Category/Warehouse)—and conclude by exporting filtered outputs to Excel or PDF for executive packs and audits.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Smart Reports Add-On"] --> B["Open 8-Card Smart Reports Hub"]
  B --> C["Select Target Domain Report"]
  C --> D["Apply Date Range and Domain Filters"]
  D --> E["Query Live Cross-Module Data"]
  E --> F["Toggle View Mode or Grouping"]
  F --> G["Inspect KPI Bar and Drilldown Rows"]
  G --> H["Export Filtered Excel or PDF"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Hub Initialization | User opens Smart Reports from the sidebar | Aggregates live counts and current-month snapshot KPIs across HRM, Accounting, CRM, Inventory, and Projects tables | Renders 8 summary cards displaying live headline metrics (attendance rate, leave approvals, paid vs draft invoices, pipeline and stock totals) |
| Date & Dimension Filtering | User adjusts date range, branch, department, warehouse, or pipeline filter | Re-queries underlying module records within selected filter bounds and recalculates aggregate KPIs | Updates the four-metric top summary bar (e.g., Total Employees, Attendance Rate %, Working Hours, Overtime Hours) and refreshes rows |
| View & Grouping Toggle | User clicks Calendar/Chart/List view icons or grouping buttons (By Pipeline, By Stage, By Status, By Category, By Warehouse) | Re-shapes the filtered dataset into day-column timelines, multi-series comparison charts, or grouped rollups | Transitions the viewport between Salary Comparison 3-line chart, Leave Timeline matrix, dual-panel Project Progress view, or grouped tables |
| Stock & Budget Exception Detection | User loads Product Stock Report or Project Progress Report | Evaluates stock quantities against zero thresholds and compares project actual spend against allocated budget and target dates | Automatically highlights out-of-stock SKUs, computes average sale price/stock value, and flags delayed or overspending projects |
| Document Export | User clicks Export Excel or Export PDF at top right of a report | Serializes the currently active filter context, summary bar figures, and tabular breakdown into XLSX or printable PDF format | Triggers immediate browser file download preserving applied date ranges and filter criteria |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Smart Reports is a built-in reporting Add-On for Dash SaaS that helps you view important business data from one page. It includes ready-to-use reports, so you don’t need any technical skills or manual data work. Just choose a report, apply the filters you need, and the report is generated instantly. You can view the data on screen or export it when needed. The Add-On includes eight reports: Attendance Summary, Payroll Sheet, Leave Report, Sales Invoice, Purchase Invoice, Deal Pipeline, Product Stock, and Project Progress. This guide explains what each report shows, how to use the filters, and how to understand the data, views, and charts available in each report.

### How To Install The Add-On?

To set up the Smart Reports Add-On, you can follow this link: Setup Add-On.

### How to Use The Smart Reports Add-On?


#### Smart Reports

- The Smart Reports dashboard displays eight summary cards arranged across the screen, each showing the report name, a short description, and a live snapshot of its key metrics.
- The Attendance Summary card tracks employee attendance, late arrivals, and overtime, and shows the total number of employees and the current month’s attendance rate. The Payroll Sheet card covers employee salary breakdown with allowances and deductions, and displays last month’s gross pay and net pay.
- The Leave Report card tracks leave applications and leave balances, showing the total application count and how many are approved this month. The Sales Invoice Report card tracks sales invoices with customer, amount, and payment, showing total invoices along with the paid and draft counts for the current month.
- The Purchase Invoice Report card tracks purchase invoices with vendor, amount, and payment status, showing total invoices along with paid and draft counts. The Deal Pipeline Report card provides a sales pipeline analysis with deal stages and win/loss rates, showing total deals along with won and loss counts for this month.
- The Product Stock Report card provides an inventory overview with stock quantities, values, and warehouse-wise breakdown, showing total products alongside in-stock and out-of-stock counts.
- The Project Progress Report card tracks task completion, milestones, and budget status, showing the total projects and the total budget. Click View Report on any card to open that report.

- **UI Screenshot:** `smart-reports-dash1.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash1.webp))

##### Attendance Summary

- The Attendance Summary Report provides a complete day-by-day record of employee attendance for the selected date range. Set the date range; it defaults to the current month. Filter by All Employees and All Branches; select a branch first to enable the Department filter, then choose a department if needed, and filter by All Status. Click the search button to generate the report.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key metrics: Total Employees, Attendance Rate as a percentage, total Working Hours, and total Overtime Hours logged across all employees for the selected period.
- The report has two views, toggled using the view buttons on the right side of the summary bar. Calendar View is the default. It lays out attendance in a list where each column represents one day and each row represents one employee, showing their ID and department beneath their name.
- Each cell displays a status icon for that day: Present, Half Day, Absent, On Leave, Public Holiday, Weekend, or overtime beneath the icon when overtime was worked.
- Hover over any cell to see a pop-up showing clock-in time, clock-out time, total hours, overtime hours, and punctuality. Today’s column is highlighted in blue, and the employee name column stays fixed on the left as you scroll the calendar to the right. A legend at the top of the grid explains each icon.
- Table View groups all attendance records by employee, with one summary row per person showing the employee name, ID, department, total days in the period, present count, half-day count, absent count, on-leave count, and total hours worked.
- Click the arrow on any row to expand it and see the full day-by-day breakdown for that employee. Use the search bar at the top to find an employee by name, ID, or department

- **UI Screenshot:** `smart-reports-dash2.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash2.webp))

- **UI Screenshot:** `smart-reports-dash3.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash3.webp))

##### Payroll Sheet Report

- The Payroll Sheet Report shows the salary breakdown for each employee, gross pay, deductions, and net pay for the selected payroll period. Set the date range, it defaults to the previous month, filter by All Payrolls, All Employees, and All Departments, and click the search button to generate the report.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Employees total, total Gross Pay, total Deductions, and total Net Pay for the selected period.
- The report has two views, toggled using the icons on the right side of the summary bar. Chart View is the default. It displays a Salary Comparison Chart with three lines plotted across all employees for the selected period: Gross Pay, Net Pay, Deductions.
- Hover over any point on the chart to see a tooltip showing the employee’s name and exact figures for deductions, gross pay, and net pay. A color legend beneath the chart identifies each line. If there are many employees, the chart scrolls horizontally.
- Grid View displays each employee as an individual card showing the payroll period name, the employee name, ID, and department, the net salary as a large highlighted figure in the centre, and the gross pay and total deductions shown below it. Use the search bar to find employees by name.

- **UI Screenshot:** `smart-reports-dash4.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash4.webp))

- **UI Screenshot:** `smart-reports-dash5.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash5.webp))

##### Leave Report

- The Leave Report shows all leave applications submitted by employees, approved, pending, or rejected, for the selected period. Set the date range; it defaults to the current month. Filter by All Employees and All Branches; select a branch first to enable the Department filter; then choose a department if needed; and filter by All Leave Types and All Statuses. Click the search option to generate the report.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four counts: Total Applications, Pending, Approved, and Rejected.
- The report has three views, toggled using the buttons on the right side of the summary bar. Calendar View is the default. Leave Timeline with one row per employee and each column representing one day of the selected month.
- Leave periods appear as coloured horizontal bars stretching across the relevant days, Approved, Pending, and Rejected, with the leave type name shown inside each bar.
- Hover over any bar to see a pop-up showing the leave type, date range, number of days, status, and reason. A red dashed vertical line marks today’s date on the timeline, and weekend columns appear with a slightly grey background. Employee names stay fixed on the left as the calendar scrolls horizontally. Use the left and right arrow buttons at the top right of the timeline to move between months.
- Bar Chart View displays a grouped bar chart labelled Leave Days by Employee with one set of bars per employee, such as approved days, pending days, rejected days.
- Table View groups records by employee, with one summary row per person showing the employee name, ID, department, total applications, pending applications, approved applications, rejected applications, and total leave days.
- Click the arrow on any row to expand it and view each individual leave application, including the leave type, date range, number of days, reason, and status. Use the search box to filter by name, ID, or department, and use the pagination control to manage how many rows appear per page. Use the search bar to filter by name, ID, or department.

- **UI Screenshot:** `smart-reports-dash6.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash6.webp))

- **UI Screenshot:** `smart-reports-dash7.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash7.webp))

- **UI Screenshot:** `smart-reports-dash8.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash8.webp))

##### Sales Invoice Report

- The Sales Invoice Report shows all sales invoices raised for customers along with payment status, amounts billed, and outstanding balances. Set the date range, it defaults to the current month, filter by All Customers, All Warehouses, and All Status, and click the search option to generate the report.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Total Invoices, Total Amount, Paid Amount, and Balance Due.
- The report offers three grouping options, selected using the icons on the right side of the summary bar.
- By Customer is the default. Invoices are grouped by customer name and email, and each row shows the customer name and email, total invoice count, total amount billed, paid amount, balance due, and a green collection percentage bar indicating how much has been collected.
- Click the arrow on any row to expand it and see all invoices for that customer, including invoice number, warehouse, invoice date, due date, amount, paid amount, balance, and status.
- By Warehouse groups the same invoices by warehouse, and expanding a warehouse row reveals all invoices processed through that location.
- By Month groups invoices by billing month, for example, June 2026, and expanding a month row shows all invoices billed during that period. A search bar and pagination controls are available in all three grouping views.

- **UI Screenshot:** `smart-reports-dash9.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash9.webp))

##### Purchase Invoice Report

- The Purchase Invoice Report tracks all purchase invoices from vendors, including payment status and outstanding balances. Set the date range, it defaults to the current month, filter by All Vendors, All Warehouses, and All Status, and click the search option to generate the report.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Total Invoices, Total Amount, Paid Amount, and Balance Due.
- The report offers three grouping options, selected using the icons on the right side of the summary bar.
- By Vendor is the default. Invoices are grouped by vendor name and email, and each row shows the vendor name and email, total invoice count, total amount, paid amount, balance due, and a payment percentage bar showing how much has been settled.
- Click the arrow on any row to expand it and see all invoices from that vendor, including invoice number, warehouse, invoice date, due date, amount, paid amount, balance, and status.
- By Warehouse, groups invoices by warehouse, and expanding a warehouse row reveals all invoices associated with that location.
- By Month groups invoices by billing month, for example, June 2026, and expanding a month row shows all invoices from that period. A search bar and pagination controls are available in all three grouping views.

- **UI Screenshot:** `smart-reports-dash10.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash10.webp))

##### Deal Pipeline Report

- The Deal Pipeline Report provides a full view of your CRM sales pipeline, deals that are active, won, or lost across all pipelines and stages. Filter by All Pipelines, All Stages, and All Status, and click the search option to generate the report. Click the clear filter option to reset all filters.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Total Deals, Won Deals with the total won value shown below, Loss Deals with the total lost value shown below, and Win Rate as a percentage with the total pipeline value shown below.
- The report offers three grouping options, By Pipeline, By Stage, and By Status, selected using the buttons above the report area, and two views toggled using the icons on the right side of those buttons.
- Chart View is the default. The screen splits into two panels. The left panel displays a Deal Count by Pipeline bar chart with one set of bars per group, where each set: Active deal count, Won deal count, and Loss deal count.
- A colour legend beneath the chart identifies each segment. Hover over any bar to see exact counts in a tooltip. Click any bar to load that group’s deals in the right panel.
- The right panel shows a Deals by Pipeline summary table by default, listing each pipeline with its total, active, won, and loss counts. After clicking a bar, the right panel updates to show a mini summary strip and a detailed table of every deal in that group, including deal name, stage, value, and status.
- Click the clear button at the top right of the panel to return to the full group summary. Table View displays each group as one collapsible row showing the pipeline name, total deals, active count, won count, loss count, total value, and a win rate percentage bar.
- Click the arrow on any row to expand it and see every individual deal within that group, including deal name, stage, value, and status. Use the search bar at the top to find deals by name or pipeline.

- **UI Screenshot:** `smart-reports-dash11.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash11.webp))

- **UI Screenshot:** `smart-reports-dash12.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash12.webp))

##### Product Stock Report

- The Product Stock Report provides a current inventory overview for all products, broken down by category or warehouse. Filter by All Categories, All Warehouses, All Types, and the stock status filter, and click the search option to generate the report. Click the clear filter option to reset all filters.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Total Products, In Stock count with the total quantity shown below, Out of Stock count, and Stock Value with the average sale price shown below.
- The report offers two grouping options, By Category and By Warehouse, selected using the buttons above the report area, and two views toggled using the icons on the right.
- Chart View is the default. The screen splits into two panels. The left panel displays a Stock Status by Category horizontal bar chart with one row per category or warehouse.
- Each row has two bars, the in-stock product count and a red bar for the out-of-stock product count, with the exact count shown as a label next to each bar. A colour legend beneath the chart identifies each bar.
- The right panel shows an Out of Stock Products list by default, displaying each out-of-stock product’s name, SKU, category, and warehouse.
- Table View displays each category or warehouse as one collapsible row showing the name, total items, in-stock count, out-of-stock count, total quantity, and total stock value. Click the arrow on any row to expand it and see every product within that group. Use the search bar at the top to find products by name.

- **UI Screenshot:** `smart-reports-dash13.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash13.webp))

- **UI Screenshot:** `smart-reports-dash14.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash14.webp))

##### Project Progress Report

- The Project Progress Report shows the current status of all projects, tasks completed, milestones, budget used, and health. Set the date range, it defaults to the current month; filter by All Status and All Projects, and click the search option to generate the report. Click the clear filter option to reset all filters.
- The Export Excel and Export PDF buttons appear at the top right of the report page. Click Export Excel to download the data as a spreadsheet, or click Export PDF to download a printable version.
- The top summary bar displays four key figures: Total Projects, Avg Progress as a percentage with the overall completion percentage shown below, Tasks showing the completed count out of total tasks with a Completed label, and Budget showing the total budget amount with the total cost shown below.
- The report has two views, toggled using the icons on the right side of the summary bar. Chart View is the default. The screen splits into two panels. The left panel displays a Tasks & Milestones by Project bar chart with one set of bars per project, Completed Tasks, Pending Tasks, and Milestones Done.
- Hover over any bar to see a tooltip showing the completed tasks, milestones done, and pending tasks for that project. Click any bar or project label to load that project’s details in the right panel.
- The right panel shows Selected Project Details for the currently selected project, displaying the project name and date range at the top, a status badge (Ongoing, Delayed).
- Below those, four tiles show the full breakdown: the Progress tile shows the completion percentage with a progress bar; the Budget tile shows the total budget and a variance figure in green if under budget or red if over; the Tasks tile shows the completed and total task count with the number of pending tasks below it; and the Milestones tile shows the completed and total milestone count with the milestone cost.
- At the bottom, the days remaining for the project are shown — in green when on track, in amber when within 7 days, or in red with an overdue label if the deadline has passed.
- Table View displays each project as one row showing the project name, date range, and short description; a status badge; a health badge; progress percentage with a small progress bar, tasks as completed out of total; milestones as completed out of total, budget amount; milestone cost; variance in green or red; and days left, shown in red as overdue if the deadline has passed. Use the search bar at the top to find projects by name.

- **UI Screenshot:** `smart-reports-dash15.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash15.webp))

- **UI Screenshot:** `smart-reports-dash16.webp` — Smart Reports ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash16.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (16 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 10 product screenshots and 16 documentation screenshots, Smart Reports uses a clean two-tier architecture: a card-grid landing page displaying 8 live summary tiles, drilling down into standardized report canvases with a top filter bar, top-right Export Excel/PDF actions, a 4-KPI horizontal summary strip, and right-aligned view/grouping toggle icons. Individual reports mix specialized visual components—day-column attendance and leave calendars, a 3-line salary comparison chart, and a split two-panel project progress workspace—with responsive and RTL refinements introduced in v8.4.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Smart Reports | `smart-reports-dash1.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash1.webp) |
| 2 | Attendance Summary | `smart-reports-dash2.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash2.webp) |
| 3 | Attendance Summary | `smart-reports-dash3.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash3.webp) |
| 4 | Payroll Sheet Report | `smart-reports-dash4.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash4.webp) |
| 5 | Payroll Sheet Report | `smart-reports-dash5.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash5.webp) |
| 6 | Leave Report | `smart-reports-dash6.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash6.webp) |
| 7 | Leave Report | `smart-reports-dash7.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash7.webp) |
| 8 | Leave Report | `smart-reports-dash8.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash8.webp) |
| 9 | Sales Invoice Report | `smart-reports-dash9.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash9.webp) |
| 10 | Purchase Invoice Report | `smart-reports-dash10.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash10.webp) |
| 11 | Deal Pipeline Report | `smart-reports-dash11.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash11.webp) |
| 12 | Deal Pipeline Report | `smart-reports-dash12.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash12.webp) |
| 13 | Product Stock Report | `smart-reports-dash13.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash13.webp) |
| 14 | Product Stock Report | `smart-reports-dash14.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash14.webp) |
| 15 | Project Progress Report | `smart-reports-dash15.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash15.webp) |
| 16 | Project Progress Report | `smart-reports-dash16.webp` | Smart Reports | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/smart-reports-dash/smart-reports-dash16.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2026 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Smart Reports Add-on : Smart Reports Updated
- **v7.8** (July 6th 2026) [Added]: Add-on : Smart Reports Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Scheduled Report Delivery and Threshold Alerts

Add recurring email/Slack report subscriptions (e.g., weekly payroll sheet or monthly aging invoice PDFs) and threshold triggers (such as overtime exceeding 10% or out-of-stock SKU spikes) so managers receive exceptions proactively without manually opening each report.

### 6.2 [Architecture & API] Asynchronous Materialized Read Models and Cached Exports

Move heavy cross-module aggregations (especially Attendance day-by-day matrices and multi-warehouse Stock Valuation) off synchronous request threads onto indexed read replicas or incremental summary tables, with background job queues for large Excel/PDF exports.

### 6.3 [UX & UI] Custom Report Builder with Saved Filter Presets

Extend the fixed 8-report catalog with saved filter views per user, column pickers, and drill-through links from summary rows directly to the source employee, invoice, deal, or project detail screen.

### 6.4 [Security & Compliance] Granular Row-Level Scope Enforcement Across Modules

Enforce strict branch, department, and cost-center RBAC policies inside every report query—particularly Payroll Sheet and Deal Pipeline—alongside export audit logs recording who downloaded sensitive salary or customer receivable data.

### 6.5 [Master HRMS Integration] Unified People-Cost and Revenue-Per-Employee Analytics

Correlate HRM Attendance/Payroll Sheet costs directly with Project Progress utilization and CRM Deal closed-won revenue in Master HRMS to surface billable margin, overtime cost-to-project ratios, and department headcount ROI.
