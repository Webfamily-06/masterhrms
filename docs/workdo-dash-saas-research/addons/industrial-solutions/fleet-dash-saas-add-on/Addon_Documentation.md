# Fleet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/fleet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Fleet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage vehicles, drivers, and fleet operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/fleet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Fleet |
| **Documented Sections** | 20 |
| **Documentation Word Count** | 1383 words |
| **Embedded Workflow Screenshots** | 15 images |
| **Cross-Module References** | Accounting, Account, System Setup |
| **Detected UI Actions** | Schedule, Create, Edit, Delete, Search, Grid View, View, Filter |

---

## 2. End-to-End Functional Flow Explanation

Fleet setup starts in System Settings by creating License Types, Vehicle Types, Fuel Types, and Maintenance Types, followed by registering Drivers (auto-generating Driver Codes linked to base users with salary and license expiry) and Vehicles (mapping multi-fuel specs, engine/chassis numbers, assigned drivers, and fitness/insurance expiry dates). Dispatchers create customer Trip Bookings (`BK-YYYY-0001`) with start/end addresses, vehicle/driver assignment, advance payments, and distance estimates, tracking settlements in Payment Management. During active operation, drivers and supervisors record Fuel fill-ups, auto-calculated odometer Logbook trips, recurring Insurance policies, priority-ranked Maintenance jobs, and Accounting-linked vehicle Expenses (using the Post action), rolling live cost metrics onto Company and Driver dashboards.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Driver & Booking Auto-Code Generation | Admin creates a new Driver linked to a base user or dispatches a new Customer Booking | Generates sequential Driver Code or BK-YYYY-0001 Booking Reference, calculates Remaining Payment from Total Price minus Advance Payment, and binds vehicle/driver schedules | Displays the driver in list/grid views and pushes scheduled trips directly into Today's Schedule on the assigned Driver Dashboard |
| Logbook Odometer Distance Calculation | Driver or clerk enters Start Odometer and End Odometer readings on a Logbook entry | Computes Distance automatically from End Odometer minus Start Odometer and stores trip purpose and pricing | Updates Total Distance on the Logbook table and feeds utilization metrics for the vehicle |
| Accounting Expense Posting | Finance clerk creates a Vehicle Expense tied to an Accounting Bank Account and clicks Post in the Actions column | Validates bank account linkage and posts the vehicle cost entry into the expense ledger while locking draft status | Updates the Company Dashboard Current Month Expense Costs metric alongside Fuel and Maintenance cost summaries |
| Vehicle Status & Expiry Visibility | Fleet admin updates a vehicle's status (Active, Maintenance, Retired, Out of Service) or logs an upcoming Maintenance Date | Recomputes fleet availability ratios and filters Maintenance Alerts for approaching due dates | Refreshes the Vehicle Status Distribution chart, hides inactive vehicles from Driver Assigned Vehicles, and surfaces Maintenance Alerts on the Company Dashboard |


### Documented Data Table Schemas
- **Columns:** Image, Driver Code, Name, Email, License Number, License Type, Join Date, and Status Salary
- **Columns:** Name, Driver Name, License Plate, Vehicle Type, Status, Make, Model
- **Columns:** Insurance Provider, Vehicle Name, Policy Number, Start Date, End Date, Premium Amount and Charge Payable
- **Columns:** Driver Name, Vehicle Name, Fuel Type Name, Fill Date, Quantity, Cost Per Unit, Total Cost, and Fuel Station
- **Columns:** Reference, Customer, Vehicle, Driver, Trip Type, Start Date, Total Price, Payment, and Status
- **Columns:** Booking Reference, Customer Name, Payment Amount, Payment Method, Payment Date, Reference Number, Description Available buttons include Search
- **Columns:** Service Name, Vehicle, Maintenance Type, Service Type, Priority, Maintenance Date and Total Cost
- **Columns:** Vehicle, Expense Type, Amount, Expense Date, and Status, Description
- **Columns:** Driver Name, Vehicle, Start Date, End Date, Start Odometer, End Odometer, Total Distance, and Total Price


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Fleet Management Add-On offers a powerful, all-in-one solution to efficiently manage drivers, vehicles, bookings, maintenance, fuel, and insurance operations. With multi-role dashboards, comprehensive CRUD operations, and smart system configurations, it provides complete visibility and control over fleet activities. From automated driver codes and booking references to integrated payment tracking, every feature is designed to streamline operations, reduce manual effort, and enhance overall productivity.

### How To Install The Add-On?

To Set Up the Fleet Add-On, you can follow this link: Setup Add-On.

### How To Use The Fleet Add-On?


#### Fleet Dashboard


##### Company Dashboard

- When you access the dashboard as a company user, you will see comprehensive fleet overview stats including Total Vehicles, Total Drivers, Active Bookings, Maintenance Alerts.
- Cost Analysis displays current month Fuel Costs, Maintenance Costs, and Expense Costs. Monthly Booking Statistics show the last 6 months booking trends with completed vs total bookings comparison.
- The dashboard displays Vehicle Status Distribution showing Active, Maintenance, Retired, and Out of Service vehicles. You’ll see Vehicle Types Distribution grouped by vehicle type with counts.
- Recent Bookings section shows the last bookings with vehicle, driver, customer details, route information (Start → End address), status and distance tracking. Maintenance Alerts show overdue maintenance count, and Driver Performance displays total bookings per driver, completion rates, and driver status tracking.

- **UI Screenshot:** `fleet-dash1.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash1.webp))

##### Driver Dashboard

- Driver users see Personal Stats including Total Bookings/Trips, Completed Bookings/Trips, Active Bookings/Trips, Cancelled Trips, Completion Rate, Total Earnings, and Fuel Consumed.
- The Assigned Vehicles section shows active vehicles only with vehicle details (name, license plate, make, model), fuel capacity and current mileage. Recent Bookings/Trips displays the last bookings with full details including route, status, distance, and earnings.
- Today’s Schedule shows current day bookings/trips with scheduled times and trip types.

- **UI Screenshot:** `fleet-dash2.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash2.webp))

#### System Settings


##### Vehicle Type

To create a new License Type, click the “Create” button. Enter the License Type Name in the form field and save. The list page displays all license types in a table with License Type Name and Created Date columns. You can Edit or Delete existing license types using the action buttons.

- **UI Screenshot:** `fleet-dash3.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash3.webp))

##### License Type

To add a new Vehicle Type, click the “Create” button. Fill in the Vehicle Type Name field and submit the form. The list page shows all vehicle types with Vehicle Type Name and Created Date columns. Available actions include Edit and Delete.

- **UI Screenshot:** `fleet-dash4.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash4.webp))

##### Fuel Type

To create a new Fuel Type, click the “Create” button. Enter the Fuel Type Name and save the record. The list page displays all fuel types in a table with Fuel Type Name and Created Date columns. You can Edit or Delete fuel types as needed.

- **UI Screenshot:** `fleet-dash5.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash5.webp))

##### Maintenance Type

To add a new Maintenance Type, click the “Create” button. Fill in the Maintenance Type Name field and submit. The list page displays all maintenance types with the Maintenance Type Name and Created Date columns. You can Edit or Delete maintenance types using the action buttons.

- **UI Screenshot:** `fleet-dash6.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash6.webp))

#### Driver Management

- To create a new Driver, click the “Create” button. The system will auto-generate a Driver Code. Select the User from the dropdown to link the driver to a user’s Modules.
- Enter License Number and select License Type from the dropdown (from System Setup). Add License Expiry Date, Date of Birth, Join Date, and fill in the Address. Enter Working Time and select Driver Status (active or inactive).
- Add Emergency Contact Name, Emergency Contact Phone, enter Salary, Hire Date, Termination Date, Blood Group, and set Is Active status.
- The list page shows all drivers with columns for Image, Driver Code, Name, Email, License Number, License Type, Join Date, and Status Salary. Available buttons include Search, Filters, and Grid View. Available actions are View, Edit, and Delete.
- When you click View, driver details are displayed including complete driver profile, license details and expiry, emergency contact information. You can add multiple file attachments like license documents, certificates, profile photos and ID proofs using the file management system.

- **UI Screenshot:** `fleet-dash7.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash7.webp))

#### Vehicle Management

- To create a new Vehicle, click the “Create” button. Enter Vehicle Name and Vehicle Type. Select Fuel Type (multiple fuel types can be selected), Registration Date, and Registration Expiry Date. Enter License Plate and Vehicle ID Number.
- Enter Driver Name, add Seat Capacity, Make, Model, Engine Number, and Chassis Number. Enter Purchase Date, Purchase Price, Fuel Capacity, Current Mileage, Insurance Expiry, Fitness Certificate Expiry, and Pollution Certificate Expiry and status.
- The list page shows all vehicles with columns for Name, Driver Name, License Plate, Vehicle Type, Status, Make, Model. Available buttons include Search, Filter and Grid View. Available actions are View, Edit, and Delete.

- **UI Screenshot:** `fleet-dash8.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash8.webp))

#### Insurance Management

- To create a new Insurance record, click the “Create” button. Enter Insurance Provider and select Vehicle from the dropdown. Add Start Date, End Date, Scheduled Date, Scheduled Period, Charge Payable, Policy Number, Premium Amount, Policy Document, Notes, Claim History, and Agent Contact.
- The list page displays all insurance records with columns for Insurance Provider, Vehicle Name, Policy Number, Start Date, End Date, Premium Amount and Charge Payable. Available buttons include Search, Filter and Grid View. Available actions are View, Edit, and Delete.

- **UI Screenshot:** `fleet-dash9.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash9.webp))

#### Fuel Management

- To create a new Fuel record, click the “Create” button. Fill Date, Quantity, Cost, Total Cost, Odometer Reading, Fuel Station, select Payment Method (Cash, Card, UPI, Cheque), Enter Receipt Number, Select Driver from the dropdown, Vehicle from the dropdown, and Fuel Type from the dropdown (from System Setup) and enter notes.
- The list page shows all fuel records with columns for Driver Name, Vehicle Name, Fuel Type Name, Fill Date, Quantity, Cost Per Unit, Total Cost, and Fuel Station. Available buttons include Search, Filter and Grid View. Available actions are View, Edit, and Delete.

- **UI Screenshot:** `fleet-dash10.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash10.webp))

#### Booking Management

- To create a new Booking, click the “Create” button. Enter Customer Name, Email, Phone, Address and Vehicle from the dropdown. Choose Driver and enter Trip Type.
- Enter Start Date, End Date, Start Address, and End Address. Add Total Price, Advance Payment, Remaining Payment, Enter Passenger Count, Distance, and Estimated Duration.
- the system will auto-generate a Booking Reference in BK-YYYY-0001 format. Add any Notes for the booking.
- The list page shows all bookings with columns for Reference, Customer, Vehicle, Driver, Trip Type, Start Date, Total Price, Payment, and Status. Available buttons include Search, Filter and Grid View. Available actions are View, Edit, and Delete.
- Payment management includes storing booking payments, marking payments as paid, deleting payments, and viewing a separate payment page.

- **UI Screenshot:** `fleet-dash11.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash11.webp))

#### Payment Management

- The Payment module provides a separate interface for managing all booking payments. You can view all payments, mark payments as paid, and delete payment records. The system tracks payment status and integrates with the booking management systems. You can change the view to monthly, yearly, or day-wise data to check vehicle and booking availability for different time periods.
- The list page shows all payments with columns for Booking Reference, Customer Name, Payment Amount, Payment Method, Payment Date, Reference Number, Description Available buttons include Search. Available actions are Mark as Paid and Delete.

- **UI Screenshot:** `fleet-dash12.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash12.webp))

#### Maintenance Management

- To create a new Maintenance record, click the “Create” button. Select Service Type from the dropdown, Enter Service For, Select Vehicle from dropdown, Maintenance Type ID from the dropdown (from System Setup).
- Enter Service Name, Charge, Charge Bear By, Maintenance Date, Priority, Total Cost, Odometer Reading, Next Service Date, Service Provider and Notes.
- The list page displays all maintenance records with columns for Service Name, Vehicle, Maintenance Type, Service Type, Priority, Maintenance Date and Total Cost. Available buttons include Search, Filter and Grid View. Available actions are View, Edit, and Delete.

- **UI Screenshot:** `fleet-dash13.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash13.webp))

#### Expense Management

- To create a new Expense record, click the “Create” button. Select Vehicle from the dropdown, enter Expense Type, Amount, Expense Date, select Bank Account from dropdown is fetched from accounting in the bank account module, upload the Upload Payment Receipt, and enter Description.
- The list page shows all expense records with columns for Vehicle, Expense Type, Amount, Expense Date, and Status, Description. Available actions are Edit, Delete, and Post.

- **UI Screenshot:** `fleet-dash14.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash14.webp))

#### Logbook Management

- To create a new Logbook entry, click the “Create” button. Select Driver from the dropdown and Vehicle from the dropdown.
- Enter Start Date, End Date, Start Odometer, End Odometer, Distance (calculated field), Purpose, and Notes.
- The list page displays all logbook entries with columns for Driver Name, Vehicle, Start Date, End Date, Start Odometer, End Odometer, Total Distance, and Total Price. Available actions are View, Edit, and Delete.

- **UI Screenshot:** `fleet-dash15.webp` — fleet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash15.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (15 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 8 product visuals and 15 documentation screenshots (updated in v8.7 with responsive and RTL enhancements), the Fleet UI stands out for its multi-role Company vs. Driver dashboards, Vehicle Status/Type distribution charts, and tabbed Vehicle detail views unifying specs, insurance, booking history, maintenance, and fuel. Grid/List toggles and search/filter toolbars provide smooth scanning across large vehicle rosters.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Company Dashboard | `fleet-dash1.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash1.webp) |
| 2 | Driver Dashboard | `fleet-dash2.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash2.webp) |
| 3 | Vehicle Type | `fleet-dash3.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash3.webp) |
| 4 | License Type | `fleet-dash4.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash4.webp) |
| 5 | Fuel Type | `fleet-dash5.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash5.webp) |
| 6 | Maintenance Type | `fleet-dash6.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash6.webp) |
| 7 | Driver Management | `fleet-dash7.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash7.webp) |
| 8 | Vehicle Management | `fleet-dash8.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash8.webp) |
| 9 | Insurance Management | `fleet-dash9.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash9.webp) |
| 10 | Fuel Management | `fleet-dash10.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash10.webp) |
| 11 | Booking Management | `fleet-dash11.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash11.webp) |
| 12 | Payment Management | `fleet-dash12.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash12.webp) |
| 13 | Maintenance Management | `fleet-dash13.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash13.webp) |
| 14 | Expense Management | `fleet-dash14.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash14.webp) |
| 15 | Logbook Management | `fleet-dash15.webp` | fleet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fleet-dash/fleet-dash15.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 September 2023 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Fleet Add-on : Fleet Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Fleet Updated
- **v2.5** (September 8th 2023) [Added]: Add-on : Fleet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated License, Insurance & Fitness Expiry Alerts with Dispatch Lockouts

Trigger automated 30/15/7-day alerts ahead of Driver License Expiry, Vehicle Insurance Expiry, and Fitness Expiry—and block booking assignments for any driver or vehicle with an expired compliance document.

### 6.2 [Architecture & API] GPS Telematics / OBD-II Ingestion & Fuel-Efficiency Anomaly Detection

Expose webhook endpoints for GPS/OBD-II trackers to auto-populate Current Mileage and Logbook End Odometer readings, flagging abnormal fuel consumption drops (potential siphoning or mechanical faults).

### 6.3 [UX & UI] Fix System Setup Label Parity & Add Total Cost of Ownership (TCO) per KM Report

Correct minor documentation/label mismatches between Vehicle Type and License Type setup screens and add a per-vehicle TCO dashboard dividing Fuel + Maintenance + Insurance + Expenses by Logbook kilometers.

### 6.4 [Master HRMS Integration] Sync Staff Drivers with Master HRMS Payroll, Overtime & Safety Violation Points

Link Staff-type Drivers directly to Master HRMS employee profiles so driver Salary, Hire/Termination dates, trip allowances, and traffic/accident safety records synchronize cleanly without duplicate HR entry.
