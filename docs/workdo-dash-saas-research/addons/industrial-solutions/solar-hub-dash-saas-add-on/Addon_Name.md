# Solar Hub — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Solar Hub |
| **Full Marketplace Title** | Solar Hub – Dash SaaS Add-On |
| **SEO Positioning Headline** | Solar Installation Management Software for Panel Projects |
| **Slug / Product ID** | `solar-hub-dash-saas-add-on` (WP ID: `24784`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #277 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/solar-hub-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/solar-hub-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SolarHub |
| **Captured Media Assets** | 8 Product Images · 12 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 2377 Words |

---

## 2. Core Add-On Function

Provides solar EPC contractors and photovoltaic equipment dealers with an integrated operational suite spanning technical solar hardware cataloging (wattage, efficiency, voltage/current, warranty terms), real-time reserved/available inventory with low-stock alerts, kW-load installation orders bundled with tax-calculated assurance/AMC plans, payment clearance, post-install maintenance, and four-type field inspections.

### Primary Roles & Actors
- **Solar EPC Operations Manager**
- **Solar Sales & System Estimator**
- **Field Installation Technician / Inspector**
- **Warehouse & Inventory Controller**
- **Accounts & AMC Billing Coordinator**

### Key Functional Capabilities
- Solar Hub Dashboard presenting seven live KPI cards (Total Orders, Total Revenue, Products, Active Tasks, Maintenance, Inspections, Low Stock Alert) alongside Recent Orders, Recent Payments, and multi-stage order status breakdowns
- Four-tab System Setup configuring Product Types (panels, inverters, batteries, mounts), Assurance Types (warranties/AMC/service plans), Service Types, and Property Types
- Deep technical Manage Products catalog capturing Manufacturer/Company, Model, Serial Number, Capacity, Wattage (W), Efficiency (%), Weight (KG), Max Voltage (V), Max Current (A), Warranty Period (months), Warranty Covered/Not Covered clauses, and Purchase vs. Sale Prices
- Real-time Manage Inventories tracking Total Quantity, Reserved, Available, Min Stock, and Reorder Level with automated Low Stock Alert flagging on the dashboard
- Comprehensive Installation Orders (Manage Orders) linking Customer, Service/Property Type, Load Demand (kW), Order/Delivery/Installation dates, Assigned Technician, multi-line Product Order Items (auto-tax/discount), and tax-calculated Assurance Sub-Type bundles
- One-click Draft-to-Cleared Manage Payments, Order-linked Manage Maintenance (Paid/Free type, status Pending/Assigned/In Progress/Completed, single-click payment clearance), and four-category Manage Inspections (Initial, Routine, Final, Complaint)

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

Solar administrators configure Product Types, Assurance Types, Service Types, and Property Types under System Setup, register technical PV hardware specifications in Manage Products, stock quantities with reorder thresholds in Manage Inventories, and price taxable warranty/AMC packages in Assurance Sub Types. Sales engineers create installation orders in Manage Orders capturing customer Load Demand (kW), delivery/installation dates, assigned technician, hardware line items, and assurance add-ons with automatic tax and discount calculation. Finance officers clear Draft transactions in Manage Payments, while field teams execute Initial, Routine, Final, or Complaint inspections in Manage Inspections and service post-delivery requests in Manage Maintenance.

```mermaid
flowchart TD
  A["Setup Product, Assurance, Service & Property Types"] --> B["Catalog Technical Solar Products (W, %, V/A, Warranty) & Stock"]
  B --> C["Configure Taxable Assurance Sub-Types (AMC/Warranty)"]
  C --> D["Create Solar Order (Load kW, Hardware Items, Assurance, Tech)"]
  D --> E["Reserve Inventory, Trigger Low Stock Alerts & Schedule Install"]
  E --> F["Clear Order Payments (Draft to Cleared)"]
  E --> G["Run Field Inspections (Initial, Routine, Final, Complaint)"]
  G --> H["Log & Settle Post-Install Maintenance Tickets"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Assurance Tax & Total Calculation | Admin creates an Assurance Sub Type with Price and selects an applicable Tax from the dropdown | Applies tax rate to base assurance unit price and stores computed Total Cost | Assurance Sub Type populates Manage Orders Assurance Items section with automatic tax rollups |
| Inventory Reservation & Low Stock Trigger | Warehouse controller updates Total/Reserved/Available stock against Min Stock and Reorder Level | Evaluates Available quantity against configured Reorder Level and Min Stock thresholds | Low Stock Alert summary card on Solar Hub Dashboard increments immediately to flag procurement needs |
| Installation Order Creation | Sales rep saves an Order with Load Demand (kW), Assigned User, Order Items, and Assurance Items | Calculates item discounts, Taxes, Tax Amounts, and Grand Total across hardware and assurance lines | Order appears in Recent Orders dashboard feed, generates linked Draft payment, and assigns installation work to the selected technician |
| Payment Clearing | Accounts officer clicks Mark as Cleared on a Draft row in Manage Payments or clears a Maintenance payment | Transitions payment status from Draft to Cleared and updates order/maintenance settlement indicators | Recent Payments widget and Total Revenue KPI reflect confirmed cleared funds |
| Inspection & Maintenance Execution | Technician updates Inspection Type (Initial/Routine/Final/Complaint) or Maintenance Status (Pending -> Assigned -> In Progress -> Completed) | Links post-installation field outcomes and service charges back to the originating Order Number | Dashboard Active Tasks, Maintenance, and Inspections cards update in real time with list/grid filtering |


### Documented State Transitions
- status from Draft to Cleared

---

## 5. Changelog & Version History

- **Published:** 21 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Solar Hub Center Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Solar Hub Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] PV System Sizing Calculator & Auto-Inventory Reservation on Order Approval**
   Add an interactive solar sizing estimator converting customer `Load Demand (kW)` into recommended panel count, inverter capacity, and string voltage/current safety checks, while automatically moving stock from `Available` to `Reserved` upon Order creation and deducting upon Installation completion.

2. **[Workflow & Automation] Utility Net-Metering, Permitting & Subsidy Milestone Tracker**
   Insert a structured regulatory approval pipeline between Order Date and Installation Date tracking site survey, structural engineering sign-off, utility interconnection/net-metering approval, and government subsidy disbursement.

3. **[Architecture & API] Automatic Warranty Eligibility Check & Inverter IoT Telemetry Alerts**
   Cross-check Order Installation Date plus Product `Warranty Period (months)` whenever a Maintenance ticket is raised (auto-classifying Warranty Covered vs. Paid AMC), and integrate solar inverter APIs (SolarEdge/Enphase/Fronius) to auto-create Complaint Inspections when kWh yield drops unexpectedly.

4. **[Security & Compliance] Serialized Component Commissioning Proof & Electrical Safety Sign-Off**
   Record exact installed panel/inverter Serial Numbers per Order Number along with uploaded earthing/insulation test photos and customer commissioning e-signatures before marking Final Inspection Completed.

5. **[Master HRMS Integration] Certified Solar Installer Crew Rosters, Safety Licenses & Commission Payroll**
   Link Assigned Users on Orders, Maintenance, and Inspections to Master HRMS Employee profiles to verify working-at-height and licensed-electrician credentials prior to dispatch and auto-calculate per-kW installation bonuses and sales commissions.
