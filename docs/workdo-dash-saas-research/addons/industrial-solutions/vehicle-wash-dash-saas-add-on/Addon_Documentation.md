# Vehicle Wash — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/vehicle-wash-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Vehicle Wash – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage vehicle wash services, bookings, and customer operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/vehicle-wash-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VehicleWash |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 1780 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, Filter, View, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Owners set up Vehicle Types, Washing Plans, optional Wash Services, and Expense Categories under System Setup and register customers in Manage Customers. When a vehicle arrives or books a mobile wash, staff create a booking in Manage Bookings selecting the customer, vehicle type, assigned attendant (Washed By), washing plan (auto-filling price), and extra detailing services (auto-summing Total Amount), progressing job status from Pending to In Progress and Completed. A corresponding record spawns in Manage Payments where cashiers Approve (clear) or Reject pending settlements. Operating costs (soap, water, equipment supplies) are captured with receipts in Manage Expenses, and managers review period KPIs, volume/revenue trend charts, and unpaid balances inside Manage Reports.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dynamic Wash Package Pricing | Staff selects a Washing Plan and checks optional Additional Wash Services in Create Booking | Fetches active plan base price plus each selected add-on service price and recalculates booking Total Amount | Plan and service totals populate automatically and save into Manage Bookings with linked customer history |
| Job Status Progression | Supervisor clicks Status Change action on a booking row in Manage Bookings | Transitions job workflow stage (Pending -> In Progress -> Completed) and records assigned Washed By attendant | Status badge updates in real time across Manage Bookings and summary counters inside Manage Reports |
| Payment Approval Gate | Cashier clicks Approve or Reject on a Pending row in Manage Payments | Validates payment clearance or rejection and updates the parent booking's Payment indicator | Cleared revenue aggregates into Financial reports while unpaid/pending balances remain visibly flagged |
| Expense Receipt Archiving | Manager saves an Expense with Expense Category, Amount, Date, and uploaded receipt file | Stores categorized cost entry and attaches proof-of-purchase file | Expense becomes filterable by Expense Category for operating margin reconciliation |
| Period Analytics Generation | Owner selects Booking or Financial Report Type and date range in Manage Reports | Aggregates bookings, statuses, revenue totals, pending collections, and time-series trends over the chosen window | Renders top summary KPI cards, Booking/Revenue Trend line graph, and itemized Booking Details table |


### Documented Data Table Schemas
- **Columns:** Name and Status
- **Columns:** Name, Price, Description, and Status
- **Columns:** Name, Price, and Status
- **Columns:** Name and Status
- **Columns:** Avatar, Name, Email, Mobile, and Status
- **Columns:** Booking ID, Vehicle Type, Washing Plan, Washed By, Total Amount, Booking Date, Status, and Payment
- **Columns:** Booking ID, Customer, Vehicle Type, Total Amount, Booking Date, Status, and Payment
- **Columns:** Booking ID, Customer, Amount, Payment Date, and Payment Status
- **Columns:** Expense Title, Expense Category, Amount, and Expense Date
- **Columns:** Booking Number, Customer, Vehicle Type, Washing Plan, Amount, Date, Status, and Payment
- **Columns:** Booking Number, Customer, Washing Plan, Amount, Date, and Payment status


### Documented Lifecycle & Status Transitions
- status from the Filter by Status dropdown to view Active or Inactive customers
- Status Change to update the current booking status, View to see the complete booking details, Edit to modify booking

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Vehicle Wash Add-On is a comprehensive management solution designed to streamline the day-to-day operations of a vehicle wash business. It provides a centralized platform to manage vehicle types, washing plans, services, and expense categories through a structured System Setup. Beyond configuration, it offers dedicated modules to manage customers, create and track bookings, process payments, log expenses, and generate financial reports, giving you everything you need to run and monitor your wash business efficiently in one place.

### How to Install the Add-On?

To Set Up the Vehicle Wash Add-On, you can follow this link: Setup Add-On.

### How to use the Vehicle Wash Add-On?


#### System Setup

The System Setup section allows you to manage the core reference data used across the system. It contains four subsections accessible from the left sidebar: Vehicle Types, Washing Plans, Wash Services, and Expense Categories.

##### Vehicle Types

- To create a new vehicle type, click the “Create” button on the Vehicle Types page. Enter the name of the vehicle type and toggle the Is Active switch to set its status. Click “Create” to save it to the system.
- The list displays all vehicle types with columns for Name and Status. Available actions for each record include Edit to modify the vehicle type name or status, and Delete to remove it from the system. Only active vehicle types will appear as options in the vehicle type dropdown when creating or editing a record.

- **UI Screenshot:** `vehicle-wash-dash1.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash1.webp))

##### Washing Plans

- To create a new washing plan, click the “Create” button on the Washing Plans page. Enter the plan name, set the price, add an optional description, and toggle the Is Active switch to set its status. Click “Create” to save it to the system.
- The list displays all washing plans with columns for Name, Price, Description, and Status. Available actions for each record include Edit to modify the plan details or status, and Delete to remove it from the system. Only active washing plans will be available for selection when creating or managing a service order.

- **UI Screenshot:** `vehicle-wash-dash2.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash2.webp))

##### Wash Services

- To create a new wash service, click the “Create” button on the Wash Services page. Enter the service name, set the price, add an optional description, and toggle the Is Active switch to set its status. Click “Create” to save it to the system.
- The list displays all wash services with columns for Name, Price, and Status. Available actions for each record include Edit to modify the service details or status, and Delete to remove it from the system. Only active wash services will appear as selectable options when configuring or processing a wash order.

- **UI Screenshot:** `vehicle-wash-dash3.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash3.webp))

##### Expense Categories

- To create a new expense category, click the “Create” button on the Expense Categories page. Enter the name of the category and toggle the Is Active switch to set its status. Click “Create” to save it to the system.
- The list displays all expense categories with columns for Name and Status. Available actions for each record include Edit to modify the category name or status, and Delete to remove it from the system. Only active expense categories will appear as options in the category dropdown when logging or managing expenses.

- **UI Screenshot:** `vehicle-wash-dash4.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash4.webp))

#### Manage Customers

- To create a new customer, click the “Create” button on the Manage Customers page. Enter the customer’s name, email address, and mobile number. Add the customer’s address in the address field to keep location details on record.
- You can also upload a profile avatar by clicking the Browse button and selecting an image from your device. Toggle the Status switch to set the customer as Active or Inactive. Click “Create” to save the record to the system.
- The list page displays all customers with columns for Avatar, Name, Email, Mobile, and Status. The search bar allows you to find specific customers by name or other details. You can also toggle between list view and grid view using the view options at the top right.
- Use the Filters option to narrow down the customer list. Select a status from the Filter by Status dropdown to view Active or Inactive customers. Click Apply to filter the results or Clear to reset the filter and return to the full list.
- Available actions for each record include View to see the complete customer profile, Edit to modify customer information, and Delete to permanently remove the customer record from the system.
- When you click “View” on a customer record, the View Customer page opens displaying the customer’s complete profile, including their name, status, email address, mobile number, and address. Below the profile section, the Booking History table shows all bookings associated with that customer along with the total booking count. The table includes columns for Booking ID, Vehicle Type, Washing Plan, Washed By, Total Amount, Booking Date, Status, and Payment. You can click the View action on any booking entry to open the full details of that specific booking.

- **UI Screenshot:** `vehicle-wash-dash5.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash5.webp))

#### Manage Bookings

- To create a new booking, click the “Create” button on the Manage Bookings page. Select the customer and vehicle type from their respective dropdown menus. Choose the booking date and assign the staff member responsible for the wash using the Washed By dropdown.
- Select a Washing Plan from the dropdown, the plan price will populate automatically. Optionally, select any Additional Services to include; the service price will update accordingly. The Total Amount is calculated automatically based on the selected plan and services.
- Set the booking Status (e.g., Pending, In Progress, Completed) and enter the service address in the Address field. You can also add any relevant Notes for the booking. Click “Create” to save the booking to the system.
- The list page displays all bookings with columns for Booking ID, Customer, Vehicle Type, Total Amount, Booking Date, Status, and Payment. The search bar allows you to find specific bookings by booking ID or customer name. You can toggle between list view and grid view, and control the number of records displayed per page.
- Use the Filters option to narrow down the list. Filter by Status (e.g., Pending, In Progress, Completed) and Payment Status (e.g., Paid, Unpaid, Pending) using their respective dropdowns. Click Apply to filter the results or Clear to reset and return to the full list.
- Available actions for each booking record include Status Change to update the current booking status, View to see the complete booking details, Edit to modify booking information, and Delete to remove the booking from the system. For bookings with an Unpaid payment status, a Create Payment action is also available.
- To record a payment, click the Create Payment icon on an unpaid booking. The payment form will pre-fill the Booking Number, Customer Name, and Amount automatically. Select the payment Date, choose the Bank Account from the dropdown, and add an optional Description. You can also upload a Payment Receipt by selecting a file from your device. Click “Create” to save the payment record.

- **UI Screenshot:** `vehicle-wash-dash6.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash6.webp))

#### Manage Payments

- The Manage Payments page provides an overview of all payment records linked to bookings. The list displays columns for Booking ID, Customer, Amount, Payment Date, and Payment Status.
- Use the search bar to find specific payment records by booking number or customer name. You can also control the number of records displayed per page using the per page dropdown.
- Use the Filters option to narrow down the list by Payment Status (e.g., Pending, Cleared). Click Apply to filter the results or Clear to reset and return to the full list.
- Payments with a Pending status have three available actions: Approve to confirm and clear the payment, Reject to decline the payment, and Delete to permanently remove the payment record from the system. Payments with a Cleared status have no further actions available, as they have already been processed.

- **UI Screenshot:** `vehicle-wash-dash7.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash7.webp))

#### Manage Expenses

- To create a new expense, click the “Create” button on the Manage Expenses page. Enter the Expense Title and specify the Amount. Select the Expense Date using the date picker and choose the appropriate Expense Category from the dropdown.
- Add an optional Description to provide additional context about the expense. You can also upload a Receipt by clicking the Browse button and selecting a file from your device. Click “Create” to save the expense record to the system.
- The list page displays all expenses with columns for Expense Title, Expense Category, Amount, and Expense Date. Use the search bar to find specific expense records and control the number of entries displayed per page using the per page dropdown.
- Use the Filters option to narrow down the list by Expense Category. Click Apply to filter the results or Clear to reset and return to the full list.
- Available actions for each record include Edit to modify the expense details and Delete to permanently remove the expense record from the system.

- **UI Screenshot:** `vehicle-wash-dash8.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash8.webp))

#### Manage Reports

- The Reports page allows you to generate and review booking and financial summaries for the business. To generate a report, select the Report Type from the dropdown, either Booking Summary or Revenue Summary, then choose the Period (Monthly, Daily) and set the Date From and Date To range using the date pickers. Click Apply to load the report.
- Booking Summary, The summary section at the top displays five key metrics for the selected period: Total (the overall number of bookings), Pending (bookings awaiting confirmation), In Progress (bookings currently being serviced), Completed (successfully finished bookings), and Cancelled (bookings that were called off within the period).
- The Booking Trend chart provides a visual line graph representation of booking volume over time, broken down by the selected period. This allows you to quickly spot peak and slow periods at a glance.
- The Booking Details table below the chart lists individual booking records that make up the report. It includes columns for Booking Number, Customer, Vehicle Type, Washing Plan, Amount, Date, Status, and Payment. Status and Payment badges are color-coded for quick reference: Completed in green, In Progress in blue, Pending in yellow, Cancelled in red, Paid in green, and Unpaid in red.

- **UI Screenshot:** `vehicle-wash-dash9.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash9.webp))

- Revenue Summary, The summary section at the top displays four key metrics for the selected period: Total Revenue (payments that have been cleared), Pending Revenue (payments awaiting approval), Unpaid Revenue (amounts not yet collected), and Total Bookings (the total number of bookings within the period).
- The Revenue Trend chart provides a visual bar graph representation of revenue over time, broken down by the selected period. This allows you to quickly identify high and low revenue months at a glance.
- The Revenue Details table below the chart lists the individual booking records that make up the report. It includes columns for Booking Number, Customer, Washing Plan, Amount, Date, and Payment status. Payment statuses are color-coded for quick reference: Paid in green, Pending in yellow, and Unpaid in red.

- **UI Screenshot:** `vehicle-wash-dash10.webp` — Vehicle Wash ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Across 8 product and 10 documentation screenshots, Vehicle Wash provides a lean, strictly back-office administrative UI—no live homepage dashboard or customer booking portal, relying instead on Manage Reports for visual charts and KPI summaries alongside clean modal CRUD lists with per-page controls and status filters.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Vehicle Types | `vehicle-wash-dash1.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash1.webp) |
| 2 | Washing Plans | `vehicle-wash-dash2.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash2.webp) |
| 3 | Wash Services | `vehicle-wash-dash3.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash3.webp) |
| 4 | Expense Categories | `vehicle-wash-dash4.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash4.webp) |
| 5 | Manage Customers | `vehicle-wash-dash5.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash5.webp) |
| 6 | Manage Bookings | `vehicle-wash-dash6.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash6.webp) |
| 7 | Manage Payments | `vehicle-wash-dash7.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash7.webp) |
| 8 | Manage Expenses | `vehicle-wash-dash8.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash8.webp) |
| 9 | Manage Reports | `vehicle-wash-dash9.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash9.webp) |
| 10 | Manage Reports | `vehicle-wash-dash10.webp` | Vehicle Wash | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/vehicle-wash-dash/vehicle-wash-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 May 2025 | **Last Update:** 03 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Vehicle Wash Updated
- **v6.4** (June 11th 2025) [Added]: Add-on : Vehicle Wash Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Vehicle-Type Price Matrix & Customer Multi-Vehicle License-Plate Garage

Allow customers to save multiple specific vehicles (License Plate, Make/Model, Color, Vehicle Type) instead of picking generic Vehicle Type each visit, and introduce a Vehicle Type x Washing Plan pricing matrix so SUVs/trucks automatically price higher than sedans.

### 6.2 [UX & UI] Live Service-Bay Queue Board & Automated Pickup SMS Alerts

Add a Kanban bay-throughput board (Waiting -> Pre-Wash -> Detailing -> Drying -> Ready) and send automatic WhatsApp/SMS notifications to the customer the moment Status switches to Completed.

### 6.3 [Architecture & API] Monthly Unlimited Wash-Club Subscriptions & Customer Self-Booking Portal

Introduce a public mobile/bay booking portal with QR express check-in and recurring monthly unlimited wash memberships with license-plate recognition (ANPR) or QR redemption.

### 6.4 [Master HRMS Integration] Detailer Productivity, Tip-Pool & Shift Payroll Sync via Washed By

Bind the `Washed By` field directly to Master HRMS Employee profiles so completed detailing jobs drive per-vehicle commission bonuses, shared tip-pool splits, and attendance payroll.

### 6.5 [Security & Compliance] Pre-Wash Vehicle Damage Walkaround Photos & Audit-Locked Payments

Allow attendants to attach pre-wash scratch/dent walkaround photos to bookings to prevent liability claims, and remove hard Delete on Manage Payments in favor of auditable void/refund records.
