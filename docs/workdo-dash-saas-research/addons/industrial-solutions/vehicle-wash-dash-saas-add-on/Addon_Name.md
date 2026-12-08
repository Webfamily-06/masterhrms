# Vehicle Wash — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Vehicle Wash |
| **Full Marketplace Title** | Vehicle Wash – Dash SaaS Add-On |
| **SEO Positioning Headline** | Car Wash Management Software for Vehicle Service Bays |
| **Slug / Product ID** | `vehicle-wash-dash-saas-add-on` (WP ID: `22651`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #264 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 7 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 23 May 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/vehicle-wash-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/vehicle-wash-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VehicleWash |
| **Captured Media Assets** | 8 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 1780 Words |

---

## 2. Core Add-On Function

Streamlines car wash, detailing bay, and mobile vehicle-cleaning operations through configurable vehicle categories, washing plans, add-on detailing services, customer history tracking, staff job assignment, payment clearance approvals, operational expense logging, and period-based booking and financial analytics. It replaces paper wash tickets with a structured operational and cash-reconciliation trail.

### Primary Roles & Actors
- **Car Wash Owner / Bay Manager**
- **Wash Attendant / Detailer (Washed By)**
- **Front-Desk Cashier / Payment Approver**
- **Vehicle Owner / Customer**

### Key Functional Capabilities
- Four-part System Setup configuring Active/Inactive Vehicle Types, Washing Plans (base packages with price and description), Wash Services (optional detailing add-ons), and Expense Categories without destructive deletion
- Customer Directory (Manage Customers) with avatar, contact, address, Active/Inactive status, and automatically linked complete vehicle wash booking history
- Consolidated Manage Bookings workflow capturing customer, vehicle type, booking date, assigned Washed By staff, auto-populated Washing Plan price, additive Wash Services pricing, job status (Pending/In Progress/Completed), and service address
- Auditable Manage Payments queue linked 1-to-1 with bookings supporting Pending -> Approve (Cleared) / Reject review workflow and receipt storage
- Categorized Manage Expenses ledger capturing title, amount, expense date, category, and uploaded vendor receipts (detergents, wax, utilities)
- Dedicated Manage Reports engine switching between Booking Summary and Financial reports with custom date ranges, five period KPI metrics, a Booking/Revenue Trend line chart, and drill-down Booking Details table

### Cross-Module Ecosystem Touchpoints
`Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Owners set up Vehicle Types, Washing Plans, optional Wash Services, and Expense Categories under System Setup and register customers in Manage Customers. When a vehicle arrives or books a mobile wash, staff create a booking in Manage Bookings selecting the customer, vehicle type, assigned attendant (Washed By), washing plan (auto-filling price), and extra detailing services (auto-summing Total Amount), progressing job status from Pending to In Progress and Completed. A corresponding record spawns in Manage Payments where cashiers Approve (clear) or Reject pending settlements. Operating costs (soap, water, equipment supplies) are captured with receipts in Manage Expenses, and managers review period KPIs, volume/revenue trend charts, and unpaid balances inside Manage Reports.

```mermaid
flowchart TD
  A["System Setup: Vehicle Types, Plans, Wash Services & Expense Cats"] --> B["Register Customer Profiles"]
  B --> C["Create Wash Booking (Vehicle Type, Plan, Add-Ons, Washed By)"]
  C --> D["Auto-Calculate Total & Progress Job (Pending to Completed)"]
  D --> E["Review Linked Payment (Pending to Approve / Reject)"]
  A --> F["Log Operating Expenses with Uploaded Receipts"]
  E --> G["Generate Booking & Financial Trend Reports"]
  F --> G
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dynamic Wash Package Pricing | Staff selects a Washing Plan and checks optional Additional Wash Services in Create Booking | Fetches active plan base price plus each selected add-on service price and recalculates booking Total Amount | Plan and service totals populate automatically and save into Manage Bookings with linked customer history |
| Job Status Progression | Supervisor clicks Status Change action on a booking row in Manage Bookings | Transitions job workflow stage (Pending -> In Progress -> Completed) and records assigned Washed By attendant | Status badge updates in real time across Manage Bookings and summary counters inside Manage Reports |
| Payment Approval Gate | Cashier clicks Approve or Reject on a Pending row in Manage Payments | Validates payment clearance or rejection and updates the parent booking's Payment indicator | Cleared revenue aggregates into Financial reports while unpaid/pending balances remain visibly flagged |
| Expense Receipt Archiving | Manager saves an Expense with Expense Category, Amount, Date, and uploaded receipt file | Stores categorized cost entry and attaches proof-of-purchase file | Expense becomes filterable by Expense Category for operating margin reconciliation |
| Period Analytics Generation | Owner selects Booking or Financial Report Type and date range in Manage Reports | Aggregates bookings, statuses, revenue totals, pending collections, and time-series trends over the chosen window | Renders top summary KPI cards, Booking/Revenue Trend line graph, and itemized Booking Details table |


### Documented State Transitions
- status from the Filter by Status dropdown to view Active or Inactive customers
- Status Change to update the current booking status, View to see the complete booking details, Edit to modify booking

---

## 5. Changelog & Version History

- **Published:** 23 May 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Vehicle Wash Updated |
| `v6.4` | June 11th 2025 | Added | Add-on : Vehicle Wash Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Vehicle-Type Price Matrix & Customer Multi-Vehicle License-Plate Garage**
   Allow customers to save multiple specific vehicles (License Plate, Make/Model, Color, Vehicle Type) instead of picking generic Vehicle Type each visit, and introduce a Vehicle Type x Washing Plan pricing matrix so SUVs/trucks automatically price higher than sedans.

2. **[UX & UI] Live Service-Bay Queue Board & Automated Pickup SMS Alerts**
   Add a Kanban bay-throughput board (Waiting -> Pre-Wash -> Detailing -> Drying -> Ready) and send automatic WhatsApp/SMS notifications to the customer the moment Status switches to Completed.

3. **[Architecture & API] Monthly Unlimited Wash-Club Subscriptions & Customer Self-Booking Portal**
   Introduce a public mobile/bay booking portal with QR express check-in and recurring monthly unlimited wash memberships with license-plate recognition (ANPR) or QR redemption.

4. **[Master HRMS Integration] Detailer Productivity, Tip-Pool & Shift Payroll Sync via Washed By**
   Bind the `Washed By` field directly to Master HRMS Employee profiles so completed detailing jobs drive per-vehicle commission bonuses, shared tip-pool splits, and attendance payroll.

5. **[Security & Compliance] Pre-Wash Vehicle Damage Walkaround Photos & Audit-Locked Payments**
   Allow attendants to attach pre-wash scratch/dent walkaround photos to bookings to prevent liability claims, and remove hard Delete on Manage Payments in favor of auditable void/refund records.
