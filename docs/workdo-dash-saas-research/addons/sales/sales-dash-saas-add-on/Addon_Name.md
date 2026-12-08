# Sales — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sales |
| **Full Marketplace Title** | Sales – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Sales Module Software for Order and Revenue Tracking |
| **Slug / Product ID** | `sales-dash-saas-add-on` (WP ID: `2904`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #7 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 310 sales · 4.8/5 (20 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sales-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sales-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Sales |
| **Captured Media Assets** | 9 Product Images · 29 Documentation Screenshots |
| **Documentation Depth** | 27 Sections · 6776 Words |

---

## 2. Core Add-On Function

The Sales Add-On is WorkDo Dash SaaS's full-featured B2B Sales CRM and Quote-to-Order engine, unifying Accounts, Contacts, stage-based Opportunities (with Kanban visualization), Quotes, Sales Orders, Sales Invoices, Support Cases, Calls, Meetings, hierarchical Sales Documents, and a unified Sales Streams activity feed. With dual Company and User dashboards plus deep quote/order/invoice analytics, it orchestrates enterprise commercial pipelines from initial account capture through order delivery and revenue reporting.

### Primary Roles & Actors
- **Sales Account Executive**
- **VP of Sales / Sales Manager**
- **Inside Sales / SDR**
- **Order Fulfillment Coordinator**
- **Customer Support / Account Manager**

### Key Functional Capabilities
- Dual-persona Dashboards: Company Sales Dashboard (4 KPI cards, org-wide Activities Calendar, Opportunities by Stage, Revenue by User, Top 5 Orders by User, 6-month Sales Trend) and personalized User Dashboard (5 assigned cards, personal calendar, donut Performance Overview, Assignment Summary)
- Comprehensive System Setup governing Account Types, Industries, color-coded ordered Opportunity Stages, Shipping Providers, Case Types, Document Types, and parent-child Document Folders
- Connected Account & Contact hierarchy with billing/shipping address copy toggles, assigned owners, List/Grid views, and linked Opportunities with Amount, Probability %, Close Date, and Kanban pipeline board
- End-to-end commercial conversion chain: Opportunity -> Quote (warehouse-backed with expiry, discounts, taxes) -> Sales Order (auto-inheriting Opportunity from Quote; tracking Draft/Confirmed/Processing/Shipped/Delivered/Cancelled) -> Sales Invoice
- Integrated engagement & service tooling covering Inbound/Outbound Calls and In-Person/Online Meetings (with auto-computed duration and polymorphic Parent linking), prioritized Sales Cases with attachments, and folder-structured Sales Documents
- Unified Sales Streams social activity feed across all sales records plus three-tab Sales Quote/Order/Invoice Reports (General Report, Amount Report, Staff Performance) with conversion/success/decline rate analytics

### Cross-Module Ecosystem Touchpoints
`Account` · `Sales` · `Invoice` · `System Setup` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Admins begin in System Setup configuring Account Types, Industries, ordered color-coded Opportunity Stages, Shipping Providers, Case Types, Document Types, and hierarchical Document Folders. Sales teams populate Accounts (using the Shipping-same-as-billing helper) and child Contacts, then manage deals in Manage Opportunities via List, Grid, or Kanban views tracking Amount, Probability %, and Close Date. Qualified opportunities convert seamlessly into Quotes (pulling Warehouse inventory, taxes, and discounts), which convert into Sales Orders (auto-filling and locking the linked Opportunity field and advancing through Confirmed -> Processing -> Shipped -> Delivered) and onward into Sales Invoices. Throughout the relationship, reps schedule Calls and Meetings (auto-calculating duration), log prioritized Cases, file opportunity-linked Documents into folders, collaborate in Sales Streams, and audit conversion metrics across Company/User dashboards and Quote/Order/Invoice Reports.

```mermaid
flowchart TD
  A["Configure System Setup Stages, Types and Folders"] --> B["Create Accounts and Linked Contacts"]
  B --> C["Track Opportunities in Kanban with Value and Probability"]
  C --> D["Generate Quote with Warehouse Items and Expiry"]
  D --> E["Convert Quote to Sales Order Draft to Delivered"]
  E --> F["Convert Sales Order to Sales Invoice"]
  B --> G["Log Calls, Meetings, Cases, Documents and Streams"]
  F --> H["Analyze Company/User Dashboards and Quote/Order Reports"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Role-Scoped Dashboard Rendering | Company Admin vs Sales User opens the Sales Dashboard | Evaluates user role scope to aggregate either organization-wide metrics or user-assigned workload | Displays 4 org KPIs + Revenue/Orders by User + 6-month Trend for admins, or 5 personal cards + Performance donut + Assignment Summary for reps |
| Opportunity-to-Quote-to-Order Inheritance | User selects a Quote when creating a Sales Order (or Opportunity when creating a Document) | Auto-resolves parent relational dependencies (Opportunity from Quote; Account from Opportunity) and copies billing/shipping profiles | Auto-fills and disables inherited parent fields to enforce relational data integrity across the quote-to-order chain |
| Call & Meeting Duration Computation | Rep picks Start Date/Time, End Date/Time, and Parent Type (Account, Contact, Opportunity, Case) on a Call or Meeting | Calculates elapsed time delta automatically and dynamically populates the parent entity lookup matching Parent Type | Displays computed duration, logs the activity on the Sales Activities Calendar View, and attaches it to the parent record |
| Unified Sales Streams Aggregation | Any team member posts a comment or update on an Account, Contact, Opportunity, or Case | Writes a polymorphic stream event tagged with author, entity type, record name, and comment label | Updates the chronological All Sales Streams feed and increments the stream entry counter |
| Quote & Sales Performance Analytics | Manager opens Sales Quote Reports and switches between General Report, Amount Report, and Staff Performance tabs | Computes status distributions (Accepted, Declined, Pending, Expired), Conversion Rate, Success Rate, Decline Rate, and monthly volumes | Renders 5 summary KPI cards with percentage shares, Quote Status Distribution donut, Performance Metrics panel, and monthly trend charts |


### Documented State Transitions
- Stage from the dropdown, which comes from the System Setup Opportunity Stages section
- status from the dropdown (Draft, Sent, Accepted, etc
- Status from the dropdown (Draft, Confirmed, Processing, Shipped, Delivered, Cancelled, etc
- Status from the dropdown (New, Assigned, Pending, Closed, Rejected, Duplicate)
- Status from the dropdown (Scheduled, In Progress, Completed, Cancelled, etc
- Status from the dropdown (Scheduled, In Progress, Completed, Cancelled, etc
- Status from the dropdown (Scheduled, In Progress, Completed, Cancelled, etc
- Status from the dropdown (Scheduled, In Progress, Completed, Cancelled, etc
- Status from the dropdown (Active, Draft, Expired, Cancelled, etc

---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Sales Add-on : Sales Updated |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Sales Agent Add-on : Sales Agent Updated |
| `v8.2` | September 9th 2026 | Updated | Improvements in Sales Mobile App : Sales Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Sales Add-on : Sales Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Sales Add-on : Sales Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Sales Agent Add-on : Sales Agent Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Sales Updated |
| `v6.5` | July 14th 2025 | Updated | Add-on : Sales Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Sales Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Sales Agent Updated |
| `v6.0` | March 3rd 2025 | Updated | Add-on : Sales Agent Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Sales Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Sales Agent Added |
| `v1.2` | Jun 23th 2023 | Added | Add-on : Sales Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Weighted Pipeline Forecasting and Stagnant Deal SLA Alerts**
   Multiply Opportunity Amount x Probability % automatically to deliver weighted revenue forecasts per close month, and alert managers when opportunities sit untouched past configurable stage-aging SLAs.

2. **[Architecture & API] Two-Way Email/Calendar Sync (Google/Microsoft 365) and Shipping Carrier Tracking**
   Synchronize scheduled Sales Calls and Meetings with Google Calendar/Outlook, log emails automatically into Sales Streams, and connect Shipping Providers to live carrier tracking numbers once Sales Orders move to Shipped.

3. **[UX & UI] Unified Account 360 Timeline Instead of Fragmented Sidebar Silos**
   Consolidate linked Contacts, Opportunities, Quotes, Orders, Cases, Calls, Meetings, and Documents onto a single tabbed Account 360 detail workspace so reps never jump across nine separate sidebar pages during a client call.

4. **[Security & Compliance] Territory-Based Record Sharing Rules and Document Permission Inheritance**
   Add territory/team hierarchies and granular RBAC permissions on Sales Documents and Opportunities so regional reps cannot view or delete other territories' Sales Streams or sensitive pricing proposals.

5. **[Master HRMS Integration] Sales Quota Attainment, Commission Accrual, and Territory Handover**
   Feed closed-won Sales Order/Invoice revenue per Assigned User straight into Master HRMS Sales Commission & Payroll incentives, and automate bulk Account/Opportunity reassignment when a sales rep exits or transfers.
