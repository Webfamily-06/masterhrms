# Smart Dashboard Analytics — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Smart Dashboard Analytics |
| **Full Marketplace Title** | Smart Dashboard Analytics – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Dashboard Software with Real-Time Business Widgets |
| **Slug / Product ID** | `smart-dashboard-analytics-dash-saas-add-on` (WP ID: `36866`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #3 of 328 |
| **Price** | **Free** (was $39) |
| **Sales & Rating** | 348 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2026 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/smart-dashboard-analytics-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/smart-dashboard-analytics-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SmartDashboardAnalytics |
| **Captured Media Assets** | 6 Product Images · 17 Documentation Screenshots |
| **Documentation Depth** | 27 Sections · 4443 Words |

---

## 2. Core Add-On Function

Smart Dashboard Analytics is the executive BI and operational cockpit of WorkDo Dash SaaS, unifying real-time telemetry across HRM, CRM, Accounting, POS, Projects, Sales, and Inventory into four dedicated analytical domains (Executive Overview, Financial Analytics, Sales & Customer, and Operational Analytics). It replaces fragmented module dashboards with condition-triggered Quick Insights alerts, a 90-day cash flow forecast, customer RFM/revenue segmentation, and ranked performance leaderboards for rapid executive intervention.

### Primary Roles & Actors
- **Chief Executive Officer / Founder**
- **Chief Financial Officer**
- **VP of Sales & Revenue Operations**
- **HR Director**
- **Retail & Operations Manager**

### Key Functional Capabilities
- Executive Overview featuring 6 headline KPI cards (Monthly Revenue, Net Margin, Total Employees with hires/attrition, Active Projects, Today's Attendance, Sales Pipeline), severity-coded Quick Insights alert cards, and 7 cross-module summary tiles
- Performance leaderboards comparing Top 10 Employees (tasks, attendance %, score), Top 10 Customers in a 4-across Active/Inactive ranked card grid, and recent Transactions with dataset export
- Five-tab Financial Analytics suite spanning Revenue by Source donut breakdown, 12-month Expense Trends by category, Revenue-to-Expenses-to-Profit bars, 90-Day Cash Flow Forecast with sub-zero liquidity warnings, and expandable Journal Entries with sub-line drilldown
- Seven-tab Sales & Customer analytics covering CRM Lead Funnels and conversion volume by source, Deal stage/pipeline breakdowns, Sales Invoice collection vs overdue ratios, Proposal conversion tracking, Purchase payables, VIP/Medium/Low customer tiers, and monthly Sales vs Purchase gross margin comparison
- Four-tab Operational Analytics monitoring Inventory stock value by category/warehouse with SKU tables, hourly POS sales velocity and weekly top products, Project health, and Procurement spend
- Conditional anomaly detection via dynamic Quick Insights cards that surface only when thresholds breach (e.g., low stock minimums, attendance below 50%, unhealthy profit margins)

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Projects` · `Sales` · `Inventory` · `Invoice` · `Bill` · `Procurement` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup requires activating seven upstream prerequisite add-ons (HRM, CRM, Accounts, POS, Projects, Sales, and Product Service) before enabling Smart Dashboard Analytics so all cross-module queries resolve accurately. Executives land on the Executive Overview to scan 6 top KPI cards, inspect red/amber Quick Insights alerts that dynamically render only when business rules trigger, review 7 module health summaries, and switch between Top Employees, Top Customers, and Transactions tabs (with one-click export). From there, leadership drills into three multi-tab workspaces—Financial Analytics (Revenue, Expenses, Profitability, Cash Flow, Journal Entries), Sales & Customer (7 commercial tabs including clickable Invoice/Proposal/Purchase detail links), and Operational Analytics (Inventory, POS, Projects, Purchasing)—using collapsible filter drawers, interactive chart tooltips, and row expansions to diagnose anomalies and initiate corrective actions in source modules.

```mermaid
flowchart TD
  A["Enable 7 Core Prerequisite Modules"] --> B["Open Executive Overview and Evaluate Quick Insights"]
  B --> C["Review 6 KPI Cards and 7 Module Summaries"]
  C --> D{"Select Deep-Dive Domain"}
  D -->|"Finance"| E["Financial Analytics and 90-Day Cash Forecast"]
  D -->|"Commercial"| F["Sales, CRM, Invoices and VIP Customer Tabs"]
  D -->|"Operations"| G["Inventory, Hourly POS and Project Telemetry"]
  E --> H["Expand Journal Sub-Lines or Export Dataset"]
  F --> H
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Conditional Alert Evaluation | Executive Overview loads or refreshes | Evaluates real-time rules against stock minimum thresholds, daily attendance (<50%), overdue receivables, and profit margin targets | Dynamically mounts color-coded Critical/Warning Quick Insights cards only for breached thresholds and hides passing conditions |
| Profitability & Margin Calculation | User opens Financial Analytics Profitability or Executive Revenue & Expense card | Subtracts total period expenses from gross revenue across POS, Sales Invoices, Service Invoices, and Other Revenue | Renders side-by-side Revenue/Expenses/Profit bars, displays warning icons for low margins, and flips the Net Profit bar color when expenses exceed revenue |
| 90-Day Liquidity Projection | User switches to Cash Flow tab | Aggregates bank cash balances, open Accounts Receivable due dates, and Accounts Payable obligations across the next 90 calendar days | Plots the 90-Day Cash Flow Forecast line with interactive hover tooltips highlighting dates where projected net cash dips below zero |
| Journal Line Expansion | User applies collapsible Filters and clicks the expand arrow on a Journal Entries row | Fetches child debit/credit accounting sub-lines linked to the source transaction reference | Expands an inline sub-table showing line-level account debits, credits, and posted status badges with pagination |
| Deep-Link & Data Export | User clicks a Proposal #, Purchase Invoice #, POS Sale #, or clicks Export | Navigates to the originating module record detail view or compiles the active leaderboard/tab dataset for download | Opens the target source transaction screen or downloads the filtered analytical dataset |


---

## 5. Changelog & Version History

- **Published:** 02 July 2026 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Smart Dashboard Analytics Add-on : Smart Dashboard Analytics Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Smart Dashboard Analytics Add-on : Smart Dashboard Analytics Updated |
| `v7.8` | July 6th 2026 | Added | Add-on : Smart Dashboard Analytics Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Graceful Module-Optional Degradation Instead of Hard 7-Addon Lock**
   Decouple dashboard widgets via a capability registry so workspaces without POS or Projects still render HRM, Accounting, and Sales analytics cleanly—hiding or showing modular enablement prompts for uninstalled domains rather than displaying empty/broken states.

2. **[UX & UI] Configurable Quick Insights Thresholds and Role-Based Layouts**
   Allow administrators to customize Quick Insights alert rules (such as attendance warning threshold, margin floor, or DSO limit) instead of hard-coding values like 50% attendance, and provide drag-and-drop widget pinning per executive persona.

3. **[Workflow & Automation] Actionable Alert Playbooks Directly From Insight Cards**
   Attach direct one-click remediation workflows to Quick Insights cards—such as creating a restock purchase requisition from a Low Stock alert, triggering an HR attendance check-in broadcast, or sending payment reminders for overdue invoices.

4. **[Architecture & API] Incremental Caching and Period-Over-Period Comparison Selector**
   Introduce a global date-range and comparison selector (MoM, QoQ, YoY, Custom) backed by pre-aggregated daily metric snapshots so the 16+ analytical tabs load in sub-second latency even for multi-year high-volume tenants.

5. **[Master HRMS Integration] Executive Workforce & Payroll Sensitivity Layer**
   Incorporate payroll run projections into the 90-Day Cash Flow Forecast and enrich the Top Employees tab with objective SLA/utilization KPIs, attrition risk indicators, and leave-coverage impact analysis from Master HRMS.
