# Smart Reports — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Smart Reports |
| **Full Marketplace Title** | Smart Reports – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Reporting Software for Custom Business Reports |
| **Slug / Product ID** | `smart-reports-dash-saas-add-on` (WP ID: `36867`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #2 of 328 |
| **Price** | **Free** (was $39) |
| **Sales & Rating** | 365 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2026 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/smart-reports-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/smart-reports-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SmartReports |
| **Captured Media Assets** | 10 Product Images · 16 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 2918 Words |

---

## 2. Core Add-On Function

Smart Reports serves as a centralized, zero-SQL operational reporting hub in WorkDo Dash SaaS, consolidating eight pre-built cross-module reports covering HRM attendance, leave, and payroll alongside sales/purchase invoicing, CRM pipelines, inventory stock, and project progress. It eliminates manual spreadsheet compilation by rendering live KPI summary cards, multi-filter datasets, alternate visual modes (Calendar, Chart, and grouped views), and one-click Excel/PDF exports from a single navigation entry point.

### Primary Roles & Actors
- **HR Manager**
- **Finance Controller**
- **Sales Director**
- **Operations & Warehouse Manager**
- **Project Management Office (PMO) Lead**

### Key Functional Capabilities
- Unified 8-card Smart Reports hub surfacing live snapshot metrics across Attendance Summary, Payroll Sheet, Leave, Sales Invoice, Purchase Invoice, Deal Pipeline, Product Stock, and Project Progress reports
- HR workforce visibility combining day-by-day Attendance Calendar/List views with overtime tracking, Leave Timeline matrices across Approved/Pending/Rejected statuses, and Payroll Sheet salary breakdowns (gross pay, deductions, net pay) with a 3-line Salary Comparison Chart
- Receivables and payables audit views tracking billed, paid, and balance-due totals across customer Sales Invoices and vendor Purchase Invoices with three grouping toggles
- CRM Deal Pipeline analysis quantifying active, won, and lost deal counts, values, and win rate percentages with By Pipeline, By Stage, and By Status grouping
- Multi-warehouse Product Stock valuation and out-of-stock highlighting grouped By Category or By Warehouse, paired with Project Progress dual-panel task, milestone, and budget burn-rate views
- Instant spreadsheet (Excel) and print-ready (PDF) report export with persistent date-range, branch, department, warehouse, and status filters

### Cross-Module Ecosystem Touchpoints
`CRM` · `Project` · `Projects` · `Sales` · `Inventory` · `Invoice` · `Deal`

---

## 3. High-Level Add-On Flow

After installing and enabling Smart Reports in WorkDo Dash SaaS (no standalone setup form required), users open the centralized Smart Reports landing dashboard where eight KPI snapshot cards dynamically query enabled core modules (HRM, Accounting/Invoices, CRM, Inventory/Product Service, and Projects). Clicking any report card opens a dedicated report view pre-scoped to the current month (or prior payroll cycle for Payroll Sheet), displaying a four-metric summary bar and contextual filter controls (date range, branch, department, pipeline, category, warehouse, or project status). Users toggle between analytical view modes—such as Calendar/Timeline views for attendance and leave, Salary Comparison and dual-panel Task/Budget charts for payroll and projects, or grouping switches (By Pipeline/Stage/Status or By Category/Warehouse)—and conclude by exporting filtered outputs to Excel or PDF for executive packs and audits.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Hub Initialization | User opens Smart Reports from the sidebar | Aggregates live counts and current-month snapshot KPIs across HRM, Accounting, CRM, Inventory, and Projects tables | Renders 8 summary cards displaying live headline metrics (attendance rate, leave approvals, paid vs draft invoices, pipeline and stock totals) |
| Date & Dimension Filtering | User adjusts date range, branch, department, warehouse, or pipeline filter | Re-queries underlying module records within selected filter bounds and recalculates aggregate KPIs | Updates the four-metric top summary bar (e.g., Total Employees, Attendance Rate %, Working Hours, Overtime Hours) and refreshes rows |
| View & Grouping Toggle | User clicks Calendar/Chart/List view icons or grouping buttons (By Pipeline, By Stage, By Status, By Category, By Warehouse) | Re-shapes the filtered dataset into day-column timelines, multi-series comparison charts, or grouped rollups | Transitions the viewport between Salary Comparison 3-line chart, Leave Timeline matrix, dual-panel Project Progress view, or grouped tables |
| Stock & Budget Exception Detection | User loads Product Stock Report or Project Progress Report | Evaluates stock quantities against zero thresholds and compares project actual spend against allocated budget and target dates | Automatically highlights out-of-stock SKUs, computes average sale price/stock value, and flags delayed or overspending projects |
| Document Export | User clicks Export Excel or Export PDF at top right of a report | Serializes the currently active filter context, summary bar figures, and tabular breakdown into XLSX or printable PDF format | Triggers immediate browser file download preserving applied date ranges and filter criteria |


---

## 5. Changelog & Version History

- **Published:** 02 July 2026 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Smart Reports Add-on : Smart Reports Updated |
| `v7.8` | July 6th 2026 | Added | Add-on : Smart Reports Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Scheduled Report Delivery and Threshold Alerts**
   Add recurring email/Slack report subscriptions (e.g., weekly payroll sheet or monthly aging invoice PDFs) and threshold triggers (such as overtime exceeding 10% or out-of-stock SKU spikes) so managers receive exceptions proactively without manually opening each report.

2. **[Architecture & API] Asynchronous Materialized Read Models and Cached Exports**
   Move heavy cross-module aggregations (especially Attendance day-by-day matrices and multi-warehouse Stock Valuation) off synchronous request threads onto indexed read replicas or incremental summary tables, with background job queues for large Excel/PDF exports.

3. **[UX & UI] Custom Report Builder with Saved Filter Presets**
   Extend the fixed 8-report catalog with saved filter views per user, column pickers, and drill-through links from summary rows directly to the source employee, invoice, deal, or project detail screen.

4. **[Security & Compliance] Granular Row-Level Scope Enforcement Across Modules**
   Enforce strict branch, department, and cost-center RBAC policies inside every report query—particularly Payroll Sheet and Deal Pipeline—alongside export audit logs recording who downloaded sensitive salary or customer receivable data.

5. **[Master HRMS Integration] Unified People-Cost and Revenue-Per-Employee Analytics**
   Correlate HRM Attendance/Payroll Sheet costs directly with Project Progress utilization and CRM Deal closed-won revenue in Master HRMS to surface billable margin, overtime cost-to-project ratios, and department headcount ROI.
