# Sales — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sales |
| **Full Marketplace Title** | Sales – Dash Mobile App |
| **SEO Positioning Headline** | Mobile CRM and Field Sales Performance Tracking Solution |
| **Slug / Product ID** | `sales-dash-mobile-app` (WP ID: `14722`) |
| **Primary Category** | Dash Mobile Apps (`dash-mobile-apps`) |
| **All Categories** | Dash Mobile Apps |
| **Catalog Popularity Rank** | #98 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 53 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 June 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sales-dash-mobile-app/ |
| **Official Documentation** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/sales-app-dash/sales-app-dash.apk |
| **Captured Media Assets** | 8 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 952 Words |

---

## 2. Core Add-On Function

Equips field sales representatives and commercial managers with a native Flutter mobile CRM and quote-to-order command center connected to WorkDo Dash SaaS's Sales Add-On. It puts real-time KPI counts (users, accounts, contacts, opportunities, invoices, sales orders), full Opportunity pipeline tracking, Quote approval follow-ups, Sales Order lifecycle control, and analytical sales reports directly on mobile devices to accelerate field deal velocity.

### Primary Roles & Actors
- **Field Sales Representative**
- **Inside Sales / Account Executive**
- **Sales Director / Regional Manager**
- **Mobile Build & Deployment Engineer (Flutter)**

### Key Functional Capabilities
- Centralized Sales Mobile Dashboard surfacing live counts of Users, Accounts, Contacts, Opportunities, Invoices, and Sales Orders with real-time pipeline KPIs
- Dedicated Opportunities Tracking workspace enabling reps to inspect and advance active deals from initial contact through final negotiation
- Quotes Management screen allowing reps to review quote lists, monitor pricing/tax details, track progress, and follow up on pending quote approvals
- Sales Orders Management screen providing end-to-end visibility and status tracking from order capture to fulfillment synced with ERP and accounting
- Detailed Sales Reports module offering mobile drill-down analytics across Invoices, Quotes, and Sales Orders for on-the-go forecasting and rep performance review

### Cross-Module Ecosystem Touchpoints
`Project` · `Assets`

---

## 3. High-Level Add-On Flow

After a developer configures and compiles the Flutter Sales Mobile App (installing Flutter SDK, replacing Android/iOS icons, customizing app name and package/bundle IDs, setting the WorkDo Dash SaaS `baseUrl` inside `lib/utils/base_api/`, and building APK/IPA packages), field sales reps sign into their workspace account. They open the central Sales Dashboard to monitor real-time counts across Accounts, Contacts, Opportunities, Quotes, Sales Orders, and Invoices. During customer visits or calls, reps navigate to the Opportunities page to review and update negotiation stages, open Quotes to check pending approvals and share accurate pricing, and monitor confirmed orders on the Sales Orders page from creation through fulfillment. Managers inspect Invoices, Quotes, and Sales Orders reports directly from mobile to evaluate conversion velocity, with all updates synced live to the WorkDo Sales and Accounting web modules.

```mermaid
flowchart TD
  A["Customize Flutter Branding, Package ID & Tenant baseUrl"] --> B["Compile & Distribute Sales Mobile App to Field Reps"]
  B --> C["Rep Logs In & Reviews Real-Time Sales KPI Dashboard"]
  C --> D["Track Account & Contact Pipelines on Opportunities Page"]
  D --> E["Review Quote Details & Follow Up Pending Approvals"]
  E --> F["Track & Manage Confirmed Sales Orders to Fulfillment"]
  F --> G["Drill Into Invoice, Quote & Sales Order Mobile Reports"]
  G --> H["Sync Order & Pipeline Telemetry Back to Web Sales & Accounting"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sales Dashboard KPI Hydration | Sales rep or manager signs into the Sales Mobile App | Queries WorkDo Sales REST API for live entity totals (Users, Accounts, Contacts, Opportunities, Invoices, Sales Orders) and recent activity | Populates the centralized mobile command center cards with up-to-date commercial metrics |
| Opportunity Pipeline Progression | Rep opens the Opportunities page, selects a prospect deal, and updates stage or next-step details | Validates opportunity permissions and PATCH/POSTs updated stage metadata to the web Sales Add-On | Moves the opportunity forward in the pipeline view and refreshes stage metrics across web and mobile |
| Quote Review & Sales Order Tracking | Rep views pending Quotes or opens a Sales Order detail record to inspect status, line items, pricing, and tax | Fetches linked quote/order records, tax totals, and current approval/fulfillment status from ERP backend | Displays structured quote approval state and order fulfillment status ready for instant client follow-up |
| Mobile Sales Analytics Drill-Down | Sales manager opens the Reports section for Invoices, Quotes, or Sales Orders | Aggregates filtered revenue and document-volume metrics across the workspace | Renders mobile charts and summary breakdowns comparing quote conversion, order volume, and invoiced revenue |


---

## 5. Changelog & Version History

- **Published:** 25 June 2024 | **Last Updated:** 09 September 2026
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

1. **[Workflow & Automation] Add One-Tap Mobile Quote-to-Order Conversion, PDF WhatsApp/Email Sharing & Field E-Signature**
   Field reps frequently close deals face-to-face at a client site. Enable generating branded Quote/Order PDFs directly from the mobile app, sharing them via native iOS/Android share sheet (WhatsApp/Email), capturing on-glass customer signature via WorkDo's Signature API, and converting Approved Quotes to Sales Orders with one tap.

2. **[Architecture & API] Implement Offline-First Catalog & Order Draft Sync with Live Inventory Checks**
   Field sales teams visiting warehouses or rural customer sites routinely lose cellular signal. Persist cached Product/Price/Tax catalogs locally in encrypted storage with an offline Draft Quote/Order queue that verifies real-time Warehouse stock levels upon reconnect before committing orders.

3. **[UX & UI] Add Tap-to-Call/Email/Maps Actions & Voice-to-Text Call Note Capture**
   Typing detailed meeting summaries on a smartphone keyboard slows rep adoption. Add one-tap native phone dialer, email, and GPS navigation links on Account/Contact cards plus post-call voice dictation prompts that log structured call outcomes automatically.

4. **[Master HRMS Integration] Connect Verified Field Sales Visits, Territory Mileage & Closed Orders to HR Commissions & Expenses**
   In Master HRMS, pair geotagged field sales check-ins and closed Sales Orders directly with employee Attendance (verifying field workdays), automated Mileage/Travel Expense claims, and real-time Sales Commission payroll calculations.
