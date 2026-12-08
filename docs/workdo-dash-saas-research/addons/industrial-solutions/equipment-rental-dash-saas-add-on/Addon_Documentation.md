# Equipment Rental — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/equipment-rental-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Equipment Rental – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage equipment rentals, bookings, and inventory in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/equipment-rental-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=EquipmentRental |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 1807 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | Account, Inventory, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, View, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by defining Equipment Categories and short-coded Equipment Units, followed by registering rentable assets in Manage Equipments (specifying Rental Price, Equipment Price, Day/Hour Duration Type, and Available status) and distributing stock quantities across branches in Manage Inventories. Core commercial operations execute in Manage Bookings: agents choose a Customer and select a Warehouse first—dynamically unlocking only equipment stocked at that warehouse—add one or more equipment lines with Start/End Dates (auto-calculating Duration, Price/Unit, and running Booking Summary Total Amount), and advance orders from Pending to Approved and Returned. Payments logged on bookings flow automatically into Booking Payments for Approved/Rejected financial clearance. When rented assets return damaged or go missing, staff log repair issues, quantities, repair costs, and bank accounts in Manage Repairs or record missing quantities and Found/Replaced/Written Off outcomes in Lost Items.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Categories, Units, Equipment & Warehouse Stock"] --> B["Create Warehouse-Gated Multi-Item Rental Booking"]
  B --> C["Auto-Compute Duration, Unit Price & Total Amount"]
  C --> D["Approve Booking & Verify Booking Payment"]
  D --> E["Process Item-Level Equipment Return"]
  E --> F{"Return Condition"}
  F -->|"Good"| G["Restock Warehouse Inventory"]
  F -->|"Damaged / Missing"| H["Log Manage Repairs or Lost Items Resolution"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Warehouse-Gated Equipment Selection | Booking agent selects a Warehouse in Manage Bookings before picking equipment lines | Queries Manage Inventories strictly for equipment with active stock records in the chosen warehouse | Unlocks the Equipment dropdown populated exclusively with location-available assets to prevent cross-branch overbooking |
| Dynamic Duration & Multi-Item Rental Valuation | Agent picks Equipment, Start Date, End Date, and Quantity (and clicks Add Item for additional lines) | Computes elapsed Day or Hour duration from date pickers, multiplies by Equipment Rental Price and Quantity, and aggregates line totals | Auto-populates Duration and Price/Unit inline and updates the bottom-right Booking Summary Total Amount in real time |
| Automated Payment Ledger Propagation | Agent records a payment from Manage Bookings and Accounts reviews it in Booking Payments | Auto-inserts linked payment entry (preventing manual orphan payment creation) and applies Approved or Rejected verification status | Updates Booking Payment status and synchronizes booking payment clearance across customer rental records |
| Warehouse-Linked Repair & Expense Tracking | Technician logs a damaged unit in Manage Repairs specifying Equipment, Warehouse, Issue, Repair Date, Quantity, Amount, and Bank Account | Records servicing event tied to branch inventory and financial bank account with Pending/In-Progress/Completed status | Exposes searchable repair queue filterable by Warehouse, Repair Status, and Payment Status |
| Lost Equipment Incident & Resolution Logging | Coordinator files a Lost Item entry with Equipment, Warehouse, Reported Date, Lost Date, Quantity, and Status | Captures missing asset counts and tracks claims resolution across Found, Replaced, or Written Off states | Displays lost asset register filterable by Warehouse, Status, and Lost Date Range for insurance and write-off follow-up |


### Documented Data Table Schemas
- **Columns:** Category Name, Description, Status, and Action
- **Columns:** Unit Name, Short Code, and Action
- **Columns:** Equipment Name, Category, Rental Price, Status, and Actions
- **Columns:** Warehouse, Equipment, Quantity, and Actions
- **Columns:** Booking Number, Customer, Total Amount, Items, Payment Status, Status, and Actions
- **Columns:** Booking Number, Customer Name, Payment Amount, Payment Date, Status, and Actions
- **Columns:** Equipment, Warehouse, Issue, Repair Date, Amount, Quantity, Status, Payment Status, and Actions
- **Columns:** Equipment, Warehouse, Reported Date, Lost Date, Quantity, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Equipment Rental Add-On is a comprehensive solution designed to manage the full lifecycle of equipment rental operations. It covers everything from foundational configuration in System Setup to tracking equipment records, inventory levels across warehouses, and end-to-end booking management, including approvals, payments, and returns. Additional modules for Repairs and Lost Items ensure that post-rental activities are also tracked and resolved efficiently, giving administrators complete visibility and control over their rental operations in one centralized platform.

### How To Install Add-On?

To Set Up the Equipment Rental Add-On, you can follow this link: Setup Add-On.

### How to Use the Equipment Rental Add-On?


#### System Setup

- The System Setup section allows administrators to configure foundational data used across the system. It currently includes Equipment Categories and Equipment Units, both of which are referenced when managing equipment throughout the platform.

##### Equipment Categories

- To add a new category, click the “Create” button on the Equipment Categories page. In the form that opens, enter the Name of the category in the provided field. Optionally, add a Description to explain the type of equipment the category covers. Toggle the Active switch to enable or disable the category upon creation.
- The Equipment Categories list displays all configured categories in a table with columns for Category Name, Description, Status, and Action.
- Available Actions: use Edit to update or modify an existing category’s details, and Delete to permanently remove the category from the system. Note that categories actively in use should be managed carefully, as changes may affect existing equipment records that reference them.

- **UI Screenshot:** `equipment-rental-dash1.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash1.webp))

##### Equipment Units

- To add a new unit, click the “Create” button on the Equipment Units page. In the form that opens, enter the Name of the unit in the provided field, along with a Short Code (for example, PCS for Piece or HR for Hour).
- The Equipment Units list displays all configured units in a table with columns for Unit Name, Short Code, and Action.
- Available Actions: use Edit to update or modify an existing unit’s name or short code, and Delete to permanently remove the unit from the system. Note that units actively associated with equipment records should be managed with care, as modifications may impact existing data that references them.

- **UI Screenshot:** `equipment-rental-dash2.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash2.webp))

#### Manage Equipments

- To create a new equipment record, click the “Create” button on the Manage Equipment page. Fill in the Equipment Name, then select Category from the dropdown (comes from the equipment category > System setup), and choose Unit from the dropdowns (comes from the equipment units > System setup).
- Enter the Rental Price and the Equipment Price, and select Duration Type from the dropdown (Day, Hour). Use the Status dropdown to mark the equipment as Available or Unavailable. Optionally, add a Description to provide additional details about the equipment.
- The list page displays all equipment records in a table with columns for Equipment Name, Category, Rental Price, Status, and Actions. Use the search bar to quickly locate a specific piece of equipment by name.
- Apply filters using the Category dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons.
- In the Actions column, use View to see the full details of an equipment record, Edit to update or modify existing equipment information, and Delete to permanently remove the equipment from the system.

- **UI Screenshot:** `equipment-rental-dash3.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash3.webp))

#### Manage Inventories

- To create a new inventory record, click the “Create” button on the Manage Inventories page. Select the Warehouse from the dropdown to specify where the equipment is being stocked. Choose Equipment from the dropdown (come from the equipment section), then enter the Quantity to indicate how many units are available at that location.
- The list page displays all inventory records in a table with columns for Warehouse, Equipment, Quantity, and Actions. Use the search bar to quickly locate a specific inventory record by warehouse name or equipment.
- In the Actions column, use Edit to update or modify an existing inventory record, such as adjusting the quantity or reassigning the equipment to a different warehouse, and Delete to permanently remove the inventory record from the system.

- **UI Screenshot:** `equipment-rental-dash4.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash4.webp))

#### Manage Bookings

- To create a new booking, click the “Create” button on the Manage Bookings page. Under Booking Details, select the Customer from the dropdown to assign the booking to the appropriate customer, and choose the Warehouse from which the equipment will be sourced. Optionally, add a Note for any additional context related to the booking.
- In the Equipment Items section, at least one item is required. Note that the Equipment dropdown will only become available after selecting a Warehouse first, as the system uses this value to determine which equipment is stocked at that location.
- For each item, set the Start Date and End Date using the date pickers, the Duration and Price/Unit fields will auto-calculate based on the selected equipment and dates. Enter the Qty to specify how many units are being booked.
- Click “Add Item” to include additional equipment lines to the same booking. The Booking Summary at the bottom right displays the running Total Amount as items are added.
- The list page displays all bookings in a table with columns for Booking Number, Customer, Total Amount, Items, Payment Status, Status, and Actions. Payment Status will show as either Paid or Unpaid, while booking Status will reflect one of the following states: Pending, Approved, Rejected, or Returned.
- Use the search bar to quickly locate a specific booking by booking number. Apply filters using the Customer dropdown, Status dropdown, Payment Status dropdown, and Date Range picker to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons.
- Available actions: For Pending bookings, use Approve to confirm and approve the booking, or Reject to decline it. Use View to see the full booking details.
- For Approved bookings, use Payment to record a payment against the booking. The payment form will auto-fill the Payment Amount, Booking ID, and Customer Name. Select the Payment Method, confirm the Payment Date, optionally enter a Reference Number, choose a Bank Account from the dropdown, and add a Description if needed before submitting. Use Return to initiate the equipment return process, and View to see full booking details.
- For Approved bookings with payment recorded, use Return to process equipment returns. The Return Equipment page displays the booking summary, including Booking Number, Customer, Warehouse, and Total Amount, along with an Equipment Items table showing each item’s Duration, Booked Quantity, Pending Quantity, Returned Quantity, Lost Quantity, Total Price, and Return Status (e.g., Not Returned, Fully Returned).

- **UI Screenshot:** `equipment-rental-dash5.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash5.webp))

- Click the Return icon on an individual item to open the Booking Item Return form, where the Equipment and Warehouse are pre-filled. Enter the Return Quantity and Lost Quantity as applicable, and click Process Return to complete the return for that item.
- For Rejected or Returned bookings, only View is available to review the booking record.

- **UI Screenshot:** `equipment-rental-dash6.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash6.webp))

- **UI Screenshot:** `equipment-rental-dash7.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash7.webp))

#### Booking Payments

- Payments listed here are automatically populated whenever a payment is added through the Manage Bookings section, no entries are created directly from this page.
- The list displays all payment records in a table with columns for Booking Number, Customer Name, Payment Amount, Payment Date, Status, and Actions. In the Actions column, use View to see the full details of a payment record.
- Status will show as either Approved or Rejected, reflecting whether the associated booking payment has been accepted or declined. Use the search bar to quickly locate a specific payment record.

- **UI Screenshot:** `equipment-rental-dash8.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash8.webp))

#### Manage Repairs

- To create a new repair record, click the “Create” button on the Manage Repairs page. Select the Equipment from the dropdown (comes from the equipment section). Note that the Warehouse dropdown will only become available after selecting the Equipment first, as the system uses this value to determine where the equipment is located.
- Enter the Issue description to detail the nature of the repair needed, and select the Repair Date using the date picker. Enter the Quantity of units being sent for repair and the Amount representing the repair cost. Select the Bank Account to associate the repair expense with the appropriate account. Optionally, add a Description for any further context about the repair.
- The list page displays all repair records in a table with columns for Equipment, Warehouse, Issue, Repair Date, Amount, Quantity, Status, Payment Status, and Actions. The Status reflects the current stage of the repair and can be one of the following: Pending, In Progress, On Hold, Completed, Failed, or Cancelled. The Payment Status indicates whether the repair record is in Draft or has been Posted.
- Use the search bar to quickly locate a specific repair record by issue or equipment name. Apply filters using the Warehouse dropdown, Repair Status dropdown, and Payment Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons.
- The available Actions vary depending on the current status of the repair record. For records in Draft payment status, use Edit to update or modify the repair details, and Delete to permanently remove the record from the system.
- For records with a Posted payment status, only View is available, as posted records are locked from further modification. Use View at any stage to see the full details of a repair record.

- **UI Screenshot:** `equipment-rental-dash9.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash9.webp))

#### Lost Items

- To create a new lost item record, click the “Create” button on the Manage Lost Items page. Select Equipment from the dropdown (comes from the equipment section). Note that the Warehouse dropdown will only become available after selecting the Equipment first, as the system uses this value to determine the equipment’s assigned location.
- Set the Reported Date to indicate when the loss was officially reported, and the Lost Date to record when the item was actually lost. Enter the Quantity of units that have gone missing. Optionally, add a Description to provide additional context about the circumstances of the loss.
- The list page displays all lost item records in a table with columns for Equipment, Warehouse, Reported Date, Lost Date, Quantity, Status, and Actions. The Status reflects the current resolution state of the lost item and can be one of the following: Lost, Found, Replaced, or Written Off.
- Use the search bar to quickly locate a specific record by equipment name. Apply filters using the Warehouse dropdown, Status dropdown, and Lost Date Range picker to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use View to see the full details of a lost item record, Edit to update or modify the record, such as changing the status as the situation is resolved, and Delete to permanently remove the record from the system.

- **UI Screenshot:** `equipment-rental-dash10.webp` — Equipment Rental ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Covering 11 product screenshots and 10 documentation pages, Equipment Rental maintains a crisp, strictly operational ERP aesthetic without storefront bloat: 2 System Setup tabs and 6 linked CRUD screens (Equipments with list/grid toggle, Inventories, Bookings, Booking Payments, Repairs, Lost Items) with sticky bottom-right Booking Summary totals and consistent Apply/Clear warehouse and status filter panels.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Equipment Categories | `equipment-rental-dash1.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash1.webp) |
| 2 | Equipment Units | `equipment-rental-dash2.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash2.webp) |
| 3 | Manage Equipments | `equipment-rental-dash3.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash3.webp) |
| 4 | Manage Inventories | `equipment-rental-dash4.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash4.webp) |
| 5 | Manage Bookings | `equipment-rental-dash5.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash5.webp) |
| 6 | Manage Bookings | `equipment-rental-dash6.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash6.webp) |
| 7 | Manage Bookings | `equipment-rental-dash7.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash7.webp) |
| 8 | Booking Payments | `equipment-rental-dash8.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash8.webp) |
| 9 | Manage Repairs | `equipment-rental-dash9.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash9.webp) |
| 10 | Lost Items | `equipment-rental-dash10.webp` | Equipment Rental | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/equipment-rental-dash/equipment-rental-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 02 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Equipment Rental Center Updated
- **v6.5** (July 14th 2025) [Added]: Add-on : Equipment Rental Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Date-Range Availability Calendar & Atomic Inventory Reservation Engine

Manage Bookings filters by current warehouse stock but does not compute overlapping future date-range reservations (e.g., 5 generators stocked, 4 booked May 10-15, leaving only 1 available for May 12-14). Add time-phased availability checks that automatically subtract active Approved bookings, units currently in Manage Repairs, and unresolved Lost Items before confirming a booking.

### 6.2 [Workflow & Automation] Security Deposit Holds, Late-Return Overdue Fees & Damage-to-Invoice Billing

Manage Equipments already records Equipment Price (capital replacement value), yet bookings lack refundable security deposit holds, automated overdue daily penalties after End Date passes, and one-click conversion of customer-caused Repair or Lost Item charges into supplemental Dash SaaS Invoices.

### 6.3 [UX & UI] Rental Operations Dashboard, Delivery/Pickup Manifests & Serialized Unit QR

Equipment Rental currently lacks a dedicated dashboard highlighting due-back-today returns, overdue rentals, and fleet utilization %. Add an executive Rental Dashboard, printable PDF Rental Contracts + Pickup/Return condition checklists, and optional individual serial-number QR scanning for high-value heavy machinery.

### 6.4 [Security & Compliance] Customer ID/Insurance Verification & Digital Check-Out/Check-In Signatures

Require customer driver's license / certificate-of-insurance uploads on high-value bookings and capture timestamped pre-rental photos + customer signature upon dispatch and return to eliminate damage and Lost Item liability disputes.

### 6.5 [Master HRMS Integration] Delivery Driver & Field Technician Dispatch Sync with HRMS Shifts

Connect Warehouse pickups, on-site equipment setups, and Manage Repairs technicians to Master HRMS shift schedules, forklift/heavy-equipment operator certifications, and field-service overtime tracking.
