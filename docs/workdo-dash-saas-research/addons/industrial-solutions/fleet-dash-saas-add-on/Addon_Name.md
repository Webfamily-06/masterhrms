# Fleet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Fleet |
| **Full Marketplace Title** | Fleet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Fleet Management Software for Vehicle Cost and Servicing |
| **Slug / Product ID** | `fleet-dash-saas-add-on` (WP ID: `3777`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #124 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 36 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 September 2023 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/fleet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/fleet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fleet |
| **Captured Media Assets** | 8 Product Images · 15 Documentation Screenshots |
| **Documentation Depth** | 20 Sections · 1383 Words |

---

## 2. Core Add-On Function

The Fleet add-on provides a multi-role vehicle operations and fleet cost-control ERP serving company dispatchers, drivers, and administrative staff—and also acts as the foundational dependency layer for both Garage Workshop Management and Vehicle Booking Management. It unifies driver HR/licensing profiles, multi-fuel vehicle registries, customer trip bookings (`BK-YYYY-0001`), odometer-driven logbooks, fuel fill-ups, insurance policies, scheduled maintenance, and bank-posted vehicle expenses. Dual Company and Driver dashboards deliver real-time cost analysis (Fuel, Maintenance, Expense) alongside personal driver schedules and completion metrics.

### Primary Roles & Actors
- **Fleet Operations Manager**
- **Vehicle Driver (Staff / Contractor)**
- **Dispatch & Booking Coordinator**
- **Fleet Finance & Maintenance Officer**

### Key Functional Capabilities
- Multi-role Dashboards: Company Dashboard (Total Vehicles/Drivers, Active Bookings, Maintenance Alerts, Monthly Cost Analysis for Fuel/Maintenance/Expenses, 6-Month Booking Trends, Vehicle Status & Type Distributions) and Driver Dashboard (Personal Trips, Completion Rate, Earnings, Fuel Consumed, Assigned Vehicles, Today's Schedule)
- System Settings configuring Vehicle Types, License Types, Fuel Types, and Maintenance Types
- Driver Registry supporting Staff and Contractor types with auto-generated Driver Codes, license expiry, salary, emergency contacts, and Vehicle Registry with multi-fuel support, chassis/engine numbers, insurance/fitness expiry, and tabbed vehicle views
- Customer Trip Bookings (auto-generating `BK-YYYY-0001` references with start/end addresses, advance/remaining payments, distance, passenger count) and separate Payment Management
- Operational Cost Controls covering Fuel Management (odometer, Cash/Card/UPI/Cheque), Insurance Policies, Priority Maintenance Management, Bank-account Expense Management (with Post action to Accounting), and auto-distance Logbook Management

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `System Setup`

---

## 3. High-Level Add-On Flow

Fleet setup starts in System Settings by creating License Types, Vehicle Types, Fuel Types, and Maintenance Types, followed by registering Drivers (auto-generating Driver Codes linked to base users with salary and license expiry) and Vehicles (mapping multi-fuel specs, engine/chassis numbers, assigned drivers, and fitness/insurance expiry dates). Dispatchers create customer Trip Bookings (`BK-YYYY-0001`) with start/end addresses, vehicle/driver assignment, advance payments, and distance estimates, tracking settlements in Payment Management. During active operation, drivers and supervisors record Fuel fill-ups, auto-calculated odometer Logbook trips, recurring Insurance policies, priority-ranked Maintenance jobs, and Accounting-linked vehicle Expenses (using the Post action), rolling live cost metrics onto Company and Driver dashboards.

```mermaid
flowchart TD
  A["Setup Vehicle, License, Fuel & Maintenance Types"] --> B["Register Drivers (Driver Code) & Vehicles (Multi-Fuel/Expiry)"]
  B --> C["Create Trip Booking (BK-YYYY-0001) & Assign Driver/Vehicle"]
  C --> D["Track Payments & View Today's Schedule on Driver Dashboard"]
  D --> E["Record Fuel Fill-Ups & Auto-Distance Odometer Logbooks"]
  B --> F["Manage Vehicle Insurance, Maintenance Alerts & Bank Expenses"]
  E --> G["Analyze Monthly Cost Breakdown & 6-Month Booking Trends"]
  F --> G
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Driver & Booking Auto-Code Generation | Admin creates a new Driver linked to a base user or dispatches a new Customer Booking | Generates sequential Driver Code or BK-YYYY-0001 Booking Reference, calculates Remaining Payment from Total Price minus Advance Payment, and binds vehicle/driver schedules | Displays the driver in list/grid views and pushes scheduled trips directly into Today's Schedule on the assigned Driver Dashboard |
| Logbook Odometer Distance Calculation | Driver or clerk enters Start Odometer and End Odometer readings on a Logbook entry | Computes Distance automatically from End Odometer minus Start Odometer and stores trip purpose and pricing | Updates Total Distance on the Logbook table and feeds utilization metrics for the vehicle |
| Accounting Expense Posting | Finance clerk creates a Vehicle Expense tied to an Accounting Bank Account and clicks Post in the Actions column | Validates bank account linkage and posts the vehicle cost entry into the expense ledger while locking draft status | Updates the Company Dashboard Current Month Expense Costs metric alongside Fuel and Maintenance cost summaries |
| Vehicle Status & Expiry Visibility | Fleet admin updates a vehicle's status (Active, Maintenance, Retired, Out of Service) or logs an upcoming Maintenance Date | Recomputes fleet availability ratios and filters Maintenance Alerts for approaching due dates | Refreshes the Vehicle Status Distribution chart, hides inactive vehicles from Driver Assigned Vehicles, and surfaces Maintenance Alerts on the Company Dashboard |


---

## 5. Changelog & Version History

- **Published:** 12 September 2023 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Fleet Add-on : Fleet Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Fleet Updated |
| `v2.5` | September 8th 2023 | Added | Add-on : Fleet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated License, Insurance & Fitness Expiry Alerts with Dispatch Lockouts**
   Trigger automated 30/15/7-day alerts ahead of Driver License Expiry, Vehicle Insurance Expiry, and Fitness Expiry—and block booking assignments for any driver or vehicle with an expired compliance document.

2. **[Architecture & API] GPS Telematics / OBD-II Ingestion & Fuel-Efficiency Anomaly Detection**
   Expose webhook endpoints for GPS/OBD-II trackers to auto-populate Current Mileage and Logbook End Odometer readings, flagging abnormal fuel consumption drops (potential siphoning or mechanical faults).

3. **[UX & UI] Fix System Setup Label Parity & Add Total Cost of Ownership (TCO) per KM Report**
   Correct minor documentation/label mismatches between Vehicle Type and License Type setup screens and add a per-vehicle TCO dashboard dividing Fuel + Maintenance + Insurance + Expenses by Logbook kilometers.

4. **[Master HRMS Integration] Sync Staff Drivers with Master HRMS Payroll, Overtime & Safety Violation Points**
   Link Staff-type Drivers directly to Master HRMS employee profiles so driver Salary, Hire/Termination dates, trip allowances, and traffic/accident safety records synchronize cleanly without duplicate HR entry.
