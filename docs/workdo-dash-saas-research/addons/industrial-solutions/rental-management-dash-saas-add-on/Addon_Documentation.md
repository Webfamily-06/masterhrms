# Rental Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/rental-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Rental Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage rental properties, bookings, and tenant records in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/rental-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RentalManagement |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 844 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Accounting, Inventory |
| **Detected UI Actions** | Create, Search, Filter, Edit, Delete, Approve, View, Reject |

---

## 2. End-to-End Functional Flow Explanation

Rental operators first populate Manage Items with rentable assets (permanently tagged Type = Rental) including SKU, category, unit, pricing, tax rules, and warehouse quantities. Counter agents create Rental Bookings by choosing Daily, Weekly, Monthly, or Yearly rental periods, start/end dates, and adding multiple rental items whose prices and taxes auto-populate to calculate Subtotal and Total Amount. Finance then logs a Security Deposit bound to the Booking ID—approving it to lock modifications and reveal the Return Deposit action, or rejecting it (hiding further actions); upon lease completion, staff process Return Deposit with actual Return Amount, Return Date, and inspection notes to transition the record to Returned. Between leases, technicians schedule and log Warehouse Maintenance tasks with priority and repair cost to keep rental fleet inventory serviceable.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Catalog Rental Inventory Items (SKU, Price, Tax, Warehouse Qty)"] --> B["Create Rental Booking (Daily/Weekly/Monthly/Yearly)"]
  B --> C["Auto-Calculate Item Subtotals, Tax & Total Rental Amount"]
  C --> D["Record Booking Security Deposit (Pending)"]
  D --> E["Approve Deposit (Locks Edits, Enables Return Deposit)"]
  E --> F["Inspect Returned Gear & Process Deposit Return (Returned)"]
  F --> G["Schedule Warehouse Equipment Maintenance & Log Costs"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Rental Booking Item Auto-Calculation | Booking clerk adds one or more Rental items to a Booking and defines Start Date, End Date, and Rental Type | Pulls item Quantity, Price, and Tax (%) from Manage Items and computes booking duration subtotals, tax amounts, and grand total | Displays itemized Subtotal, Tax, and Total Amount in the booking form and persists a numbered Booking record |
| Security Deposit Approval Lock | Manager clicks Approve on a Pending Security Deposit record | Transitions deposit state to Approved and revokes mutability permissions to safeguard collateral integrity | Hides Edit and Delete buttons from the row and dynamically renders the Return Deposit action button |
| Security Deposit Return or Rejection | Agent submits the Return Deposit form (Return Amount, Return Date, Notes) or clicks Reject on a Pending deposit | Records final refund/deduction notes and transitions state to Returned—or transitions to Rejected and locks the row | Displays Returned status with a read-only View button, or sets Rejected status and hides all action buttons permanently |
| Warehouse Maintenance Scheduling | Technician creates a Maintenance record selecting a Warehouse, rental item, Scheduled Date, Priority, and Cost | Links the maintenance ticket to the warehouse inventory pool and generates a sequential Maintenance Number | Lists the service task in Manage Maintenance with Search/Filter tools and View/Edit/Delete controls |


### Documented Data Table Schemas
- **Columns:** Image, Name, SKU, Sale Price, Purchase Price, Category, Unit, Quantity, and Type, which is always set to Rental
- **Columns:** Booking Number, Customer, Rental Type, Start Date, End Date, Subtotal, Tax, Total Amount, and Status
- **Columns:** Booking ID, Security Deposit, Status (Pending, Approved, Rejected), and Date
- **Columns:** Maintenance Number, Item Name, Scheduled Date, Status, Priority, and Cost


### Documented Lifecycle & Status Transitions
- status changes to Approved
- status changes to Returned, and a View button appears in the Actions column
- status becomes Rejected, and all action buttons for that record are hidden

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Rental Management Add-On is designed to simplify and automate rental operations across various sectors—whether it’s property, equipment, or service-based rentals. It enables users to create and manage rental orders with customizable durations, pricing, and product details. The system supports flexible rental types, recurring rentals, and seamless tracking of rental periods. With built-in invoicing, inventory tracking, and real-time updates, this module eliminates manual handling and ensures accuracy. Stay in control with detailed rental records, streamlined workflows, and efficient customer management all in one centralized solution.

### How to Install the Add-On?

To install the Rental Management Add-On, you can follow this link: Setup Add-On.

### How To Use the Rental Management Add-On?

Once you purchase and install the Add-On, go to the sidebar and search for the Rental management Add-On. You will get to see many pages over there. To start creating rentals, you must first add items with the type “Rent.” After that, you can easily create and manage rental orders for those items.

#### Manage Items

- To add a new item, click the Create button at the top of the Manage Items page. Enter the item details, including Name, SKU, Tax, Category, and Description. Next, fill in the pricing information by entering the Sale Price, Purchase Price, Unit, and Quantity. In the Media section, upload the product images. Then, select the appropriate Warehouse from the dropdown in the Warehouse Details section.
- After filling in all required fields, click Save to create the item.
- The list page displays all items with columns for Image, Name, SKU, Sale Price, Purchase Price, Category, Unit, Quantity, and Type, which is always set to Rental.
- You can use the Search and Filter options to quickly find specific items. In the Actions column, you can Edit item information or Delete the item record.

- **UI Screenshot:** `rental-management-dash1.webp` — rental-management dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash1.webp))

#### Manage Bookings

- To create a new booking, click the Create button at the top of the Manage Bookings page. Select the Rental Type from the dropdown (Daily, Weekly, Monthly, Yearly). Enter the Start Date; the End Date is automatically calculated based on the selected rental type. Choose a Customer from the dropdown list, which is fetched from the customer records in the Accounting module. Select the Warehouse from the dropdown, which is loaded from the Warehouse module, and enter any additional notes if required.
- In the Rental Items section, you can add multiple products by selecting them from the Manage Items list. Once an item is selected, its Quantity, Price, and Tax (%) are automatically populated and remain editable. The system automatically calculates the Amount, Subtotal, Discount, Tax, and Total Amount.
- Click Save to create the booking.
- The list page displays all bookings with columns for Booking Number, Customer, Rental Type, Start Date, End Date, Subtotal, Tax, Total Amount, and Status.
- In the Actions column, you can:

- **UI Screenshot:** `rental-management-dash2.webp` — rental-management dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash2.webp))

#### Manage Deposits

- To add a new deposit, click the Create button at the top of the Manage Deposits page. Select the Booking ID from the dropdown list, which is fetched from the Manage Bookings module. Enter the Security Deposit amount, and then click the Create button to save the deposit.
- The list page displays all deposit records, showing columns such as Booking ID, Security Deposit, Status (Pending, Approved, Rejected), and Date. The Actions column allows you to edit or delete a deposit record when the status is pending.
- When you click the Approve button, the deposit status changes to Approved. At this stage, the Edit and Delete buttons are hidden, and a Return Deposit button is added to the Actions column.
- Clicking on the Return Deposit button opens a form where you can view the Return Amount, enter the Return Date, and add Notes. After submitting the form, the deposit status changes to Returned, and a View button appears in the Actions column. Clicking this View button allows you to see the full deposit details.
- If you click the Reject button, the deposit status becomes Rejected, and all action buttons for that record are hidden.

- **UI Screenshot:** `rental-management-dash3.webp` — rental-management dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash3.webp))

#### Manage Maintenance

- To add a new maintenance record, click the Create button at the top of the Manage Maintenance page. Select the Warehouse from the dropdown list, which is loaded from the Warehouse module. Then choose the Item from the dropdown, which is fetched from the Manage Items module. Next, select the Status (Scheduled, In Progress, Completed, Cancelled) and Priority (Low, Medium, High, Critical) from their respective dropdown menus. Choose the Scheduled Date, enter the Technician Name, and provide the Estimated Hours, Cost, and a brief Description.
- After filling in all the required fields, click Save to create the maintenance record.
- The list page displays all maintenance entries with columns including Maintenance Number, Item Name, Scheduled Date, Status, Priority, and Cost.
- You can use the Search and Filter options to quickly find specific Maintenance. In the Actions column, you can View Maintenance details, Edit Maintenance information, or Delete the Maintenance.
- When you click the Start button, the maintenance status automatically updates from Scheduled to In Progress, and a Complete button appears in the Actions column. Clicking the Complete button updates the maintenance status to Completed.

- **UI Screenshot:** `rental-management-dash4.webp` — rental-management dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 9 product visuals and 4 guide screenshots (refreshed in v8.6 for RTL and responsive displays), the UI is crisp and minimalist across four core tables: Manage Items, Manage Bookings, Manage Deposits, and Manage Maintenance. Dynamic row-level state UI shines in Manage Deposits, where action controls intelligently mutate based on Pending, Approved, Returned, and Rejected states.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Items | `rental-management-dash1.webp` | rental-management dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash1.webp) |
| 2 | Manage Bookings | `rental-management-dash2.webp` | rental-management dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash2.webp) |
| 3 | Manage Deposits | `rental-management-dash3.webp` | rental-management dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash3.webp) |
| 4 | Manage Maintenance | `rental-management-dash4.webp` | rental-management dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rental-management-dash/rental-management-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 20 February 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Rental Management Add-on : Rental Management Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Rental Management Updated
- **v3.6** (February 26th 2024) [Added]: Add-on : Rental Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Date-Range Availability Calendar & Automated Overdue Late-Fee Accrual

Enforce date-overlap stock reservation checks across Start Date to End Date (including scheduled Maintenance blackout dates) so double-booking rental SKUs is impossible, and automatically calculate daily late fees when returns pass End Date.

### 6.2 [UX & UI] Rental Operations Dashboard & Digital Check-Out/Check-In Damage Inspection

Add a dedicated Rental Dashboard showing fleet utilization rate, pickups/returns due today, and active collateral held, plus a check-in damage checklist that auto-deducts repair estimates from the Return Deposit amount.

### 6.3 [Architecture & API] Accounting Deposit Liability Integration & Recurring Subscription Invoicing

Post Approved Security Deposits to a dedicated liability account (rather than revenue) in Accounting, and generate automated recurring monthly/yearly rental invoices for long-term leases.

### 6.4 [Master HRMS Integration] Warehouse Technician Dispatch & Rental Counter Shift Scheduling

Bind Maintenance assignments and booking handover clerks to Master HRMS employee rosters so technician labor hours, overtime, and damage-inspection accountability tie back to HR records.
