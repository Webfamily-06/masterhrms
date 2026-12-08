# Solar Hub — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/solar-hub-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Solar Hub – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage solar projects, services, and operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/solar-hub-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SolarHub |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 2377 words |
| **Embedded Workflow Screenshots** | 12 images |
| **Cross-Module References** | Account, Inventory, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Search, Filter, View, Assign, Download |

---

## 2. End-to-End Functional Flow Explanation

Solar administrators configure Product Types, Assurance Types, Service Types, and Property Types under System Setup, register technical PV hardware specifications in Manage Products, stock quantities with reorder thresholds in Manage Inventories, and price taxable warranty/AMC packages in Assurance Sub Types. Sales engineers create installation orders in Manage Orders capturing customer Load Demand (kW), delivery/installation dates, assigned technician, hardware line items, and assurance add-ons with automatic tax and discount calculation. Finance officers clear Draft transactions in Manage Payments, while field teams execute Initial, Routine, Final, or Complaint inspections in Manage Inspections and service post-delivery requests in Manage Maintenance.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Assurance Tax & Total Calculation | Admin creates an Assurance Sub Type with Price and selects an applicable Tax from the dropdown | Applies tax rate to base assurance unit price and stores computed Total Cost | Assurance Sub Type populates Manage Orders Assurance Items section with automatic tax rollups |
| Inventory Reservation & Low Stock Trigger | Warehouse controller updates Total/Reserved/Available stock against Min Stock and Reorder Level | Evaluates Available quantity against configured Reorder Level and Min Stock thresholds | Low Stock Alert summary card on Solar Hub Dashboard increments immediately to flag procurement needs |
| Installation Order Creation | Sales rep saves an Order with Load Demand (kW), Assigned User, Order Items, and Assurance Items | Calculates item discounts, Taxes, Tax Amounts, and Grand Total across hardware and assurance lines | Order appears in Recent Orders dashboard feed, generates linked Draft payment, and assigns installation work to the selected technician |
| Payment Clearing | Accounts officer clicks Mark as Cleared on a Draft row in Manage Payments or clears a Maintenance payment | Transitions payment status from Draft to Cleared and updates order/maintenance settlement indicators | Recent Payments widget and Total Revenue KPI reflect confirmed cleared funds |
| Inspection & Maintenance Execution | Technician updates Inspection Type (Initial/Routine/Final/Complaint) or Maintenance Status (Pending -> Assigned -> In Progress -> Completed) | Links post-installation field outcomes and service charges back to the originating Order Number | Dashboard Active Tasks, Maintenance, and Inspections cards update in real time with list/grid filtering |


### Documented Data Table Schemas
- **Columns:** Name, Slug, Description, Status, and Actions
- **Columns:** Name, Description, Status, and Actions
- **Columns:** Name, Description, Is Active, and Actions
- **Columns:** Name, Description, Status, and Actions
- **Columns:** Company Name, Product Type, Model Name, Capacity, Wattage, Efficiency, Purchase Price, Sale Price, and Actions
- **Columns:** Product, Product Type, Total Quantity, Reserved, Available, Min Stock, Reorder Level, Status, and Actions
- **Columns:** Name, Assurance Type, Unit, Price, Total Cost, Status, and Actions
- **Columns:** Order Number, Customer, Order Date, Total Amount, Order Status, Payment Status, and Actions
- **Columns:** Order Number, Payment Method, Amount, Payment Date, Transaction ID, Status, and Actions
- **Columns:** Order Number, Subject, Type, Amount, Request Date, Status, Payment, and Actions
- **Columns:** Order Number, Subject, Type, Inspection Date, Status, and Actions


### Documented Lifecycle & Status Transitions
- status from Draft to Cleared

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Solar Hub Add-On is a comprehensive solar business management solution that streamlines your operations from a single platform. It covers the full order lifecycle, from product and inventory management through to order processing, payment collection, maintenance, and inspections. With a real-time dashboard and flexible system setup options, the Solar Hub Add-On gives you complete visibility and control over your solar business operations.

### How To Install The Add-On?

To Set Up the Solar Hub Add-On, you can follow this link: Setup Add-On.

### How To Use The Solar Hub Add-On?


#### Solar Hub Dashboard

- The Solar Hub Dashboard provides a complete overview of your solar business operations at a glance. The dashboard displays key performance metrics through various widgets and panels.
- At the top of the dashboard, you’ll find seven important summary cards showing Total Orders, Total Revenue, Products, Active Tasks, Maintenance, Inspections, and Low Stock Alert.
- The Recent Orders panel lists the latest orders along with the order number, customer name, service type, date, and current status. This allows you to quickly review recent order activity and stay on top of incoming and ongoing orders across your customer base.
- The Recent Payments panel displays the latest payment transactions along with the order number, payment method, date, amount, and payment status. This helps you monitor incoming payments and identify any outstanding Draft transactions that are yet to be cleared.
- The Order Status Overview section provides a visual breakdown of all orders distributed across different statuses, including Assigned, Cancelled, On Hold, Completed, Delivered, Maintenance Due, In Progress, Approved, Rejected, and Pending.
- Each status card displays the count and its percentage of total orders, giving you an at-a-glance understanding of where your orders currently stand across the entire workflow.
- At the bottom of the dashboard, a summary bar displays five key order totals: Total Orders, Completed Orders, Pending Orders, Cancelled Orders, and In Progress Orders, giving you a quick consolidated view of your overall order pipeline at all times.

- **UI Screenshot:** `solar-hub-dash1.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash1.webp))

#### System Setup


##### Product Types

- To create a new Product Type, click the “Create” button on the Product Types page. Enter the Product Type name in the Name field. Optionally, enter a description in the Description field. Toggle the Status to set it as Active or Inactive, then click Create to save the record.
- The list page displays all product types in a table with columns for Name, Slug, Description, Status, and Actions. Status will show as either Active or Inactive, reflecting the current availability of that product type within the system.
- In the Actions column, use the Edit to update any product type information. Use the Delete to permanently remove the product type from the system.

- **UI Screenshot:** `solar-hub-dash2.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash2.webp))

##### Assurance Types

- To create a new Assurance Type, click the “Create” button on the Assurance Types page. Enter the Assurance Type name in the Name field. Optionally, enter a description in the Description field. Toggle the Status to set it as Active or Inactive, then click Create to save the record.
- The list page displays all assurance types in a table with columns for Name, Description, Status, and Actions. Status will show as either Active or Inactive, reflecting the current availability of that assurance type within the system.
- In the Actions column, use the Edit to update any assurance type information. Use the Delete to permanently remove the assurance type from the system.

- **UI Screenshot:** `solar-hub-dash3.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash3.webp))

##### Service Types

- To create a new Service Type, click the “Create” button on the Service Types page. Enter the Service Type name in the Name field. Optionally, enter a description in the Description field. Toggle the Status to set it as Active or Inactive, then click Create to save the record.
- The list page displays all service types in a table with columns for Name, Description, Is Active, and Actions. Is Active will show as either Active or Inactive, reflecting whether that service type is currently available within the system.
- In the Actions column, use the Edit to update any service type information. Use the Delete to permanently remove the service type from the system.

- **UI Screenshot:** `solar-hub-dash4.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash4.webp))

##### Property Types

- To create a new Property Type, click the “Create” button on the Property Types page. Enter the Property Type name in the Name field. Optionally, enter a description in the Description field. Toggle the Status to set it as Active or Inactive, then click Create to save the record.
- The list page displays all property types in a table with columns for Name, Description, Status, and Actions. Status will show as either Active or Inactive, reflecting the current availability of that property type within the system.
- In the Actions column, use the Edit to update any property type information. Use the Delete to permanently remove the property type from the system.

- **UI Screenshot:** `solar-hub-dash5.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash5.webp))

#### Manage Products

- To create a new Product, click the “Create” button on the Manage Products page. Select the Product Type from the dropdown, then enter the Company Name and Model Name in their respective fields.
- Optionally, enter the Serial Number, Product Category, Capacity, Wattage (W), Efficiency (%), Weight (KG), Max Voltage (V), Max Current (A), and Warranty Period (months). Enter the Purchase Price and Sale Price, and select the applicable Tax from the dropdown.
- Enter the Warranty Covered and Warranty Not Covered details in their respective text areas, and add a Description if needed, then click Create to save the record.
- The list page displays all products in a table with columns for Company Name, Product Type, Model Name, Capacity, Wattage, Efficiency, Purchase Price, Sale Price, and Actions.
- Use the Search bar to find products by name, or use the Filter by Product Type dropdown and click Apply to narrow results by product type. Click Clear to reset the filter. The list view can be toggled between list and grid layout using the view icons.
- In the Actions column, use the View to see the full details of a product. Use the Edit to update any product information. Use the Delete to permanently remove the product from the system.

- **UI Screenshot:** `solar-hub-dash6.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash6.webp))

#### Manage Inventories

- To create a new Inventory record, click the “Create” button on the Manage Inventories page. Select the Product Type from the dropdown, then select the Product from the Product dropdown. Enter the Total Quantity, and optionally enter the Reserved Quantity, Minimum Stock Level, and Reorder Level. Add any relevant Notes in the text area, then click Create to save the record.
- The list page displays all inventory records in a table with columns for Product, Product Type, Total Quantity, Reserved, Available, Min Stock, Reorder Level, Status, and Actions.
- Use the Search bar to find inventory records by product name, or use the Filter by Product Type and Filter by Status dropdowns and click Apply to narrow results. Click Clear to reset the filters.
- The list view can be toggled between list and grid layout using the view icons. Status will show as either Active or Inactive, reflecting the current availability of that inventory record within the system.
- In the Actions column, use the View to see the full details of an inventory record. Use the Edit to update any inventory information. Use the Delete to permanently remove the inventory record from the system.

- **UI Screenshot:** `solar-hub-dash7.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash7.webp))

#### Assurance Sub Types

- To create a new Assurance Sub Type, click the “Create” button on the Manage Assurance Sub Types page. Select the Assurance Type Id from the dropdown, then enter the Name in the text field.
- Optionally, enter the Unit and a Description. Enter the Price, and select the applicable Tax from the dropdown, the Total Cost will be calculated automatically. Check or uncheck the Is Active checkbox to set the record as active or inactive, then click Create to save the record.
- The list page displays all assurance sub types in a table with columns for Name, Assurance Type, Unit, Price, Total Cost, Status, and Actions.
- Use the Search bar to find assurance sub types by name, or use the Filter by Assurance Type and Filter by Status dropdowns and click Apply to narrow results. Click Clear to reset the filters.
- The list view can be toggled between list and grid layout using the view icons. Status will show as either Active or Inactive, reflecting the current availability of that assurance sub type within the system.
- In the Actions column, use the View to see the full details of an assurance sub type. Use the Edit to update any assurance sub type information. Use the Delete to permanently remove the assurance sub type from the system.

- **UI Screenshot:** `solar-hub-dash8.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash8.webp))

#### Manage Orders

- To create a new Order, click the “Create” button on the Manage Orders page. Under Order Details, select the Customer, Service Type, and Property Type from their respective dropdowns.
- Enter the Load Demand (kW), and set the Order Date, Delivery Date, and Installation Date using the date pickers. Assign a User from the Assign User dropdown. Set the Order Status (defaulting to Pending) and Payment Status (defaulting to Unpaid) from their respective dropdowns.
- Optionally, add an Order Description in the text area. Under Order Items, select the Product Type and Product, then enter the Quantity, Price, and Discount %. Taxes and Tax Amount will be calculated automatically, updating the Items Summary with Subtotal, Discount, Tax Amount, and Total.
- Click “Add Item” to include additional order items. Under Assurance Items, select the Assurance Type and Sub Type, then enter the Quantity, Price, and Discount %. Tax details will calculate automatically, updating the Assurance Summary accordingly. Click ” Add Assurance” to include additional assurance items. The overall Total Amount reflecting all items and assurances is displayed at the bottom of the page, then click Create to save the order.
- The list page displays all orders in a table with columns for Order Number, Customer, Order Date, Total Amount, Order Status, Payment Status, and Actions. Use the Search bar to find orders by order number or customer name, or use the Filter by Order Status and Filter by Payment Status dropdowns and click Apply to narrow results.
- Click Clear to reset the filters. Results can also be adjusted using the per-page selector to control how many records appear at a time. The list view can be toggled between list and grid layout using the view icons.
- Order Status may show as Pending, Approved, In Progress, Completed, Cancelled, Rejected, Maintenance Due, or On Hold. Payment Status will show as either Paid or Unpaid.
- In the Actions column, use the Download to export the order details. Use the View to see the full details of an order. Use the Edit to update any order information. Use the Delete to permanently remove the order from the system.

- **UI Screenshot:** `solar-hub-dash9.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash9.webp))

#### Manage Payments

- The list page displays all payment records in a table with columns for Order Number, Payment Method, Amount, Payment Date, Transaction ID, Status, and Actions. Use the Search bar to find payments by order number, or use the Filter by Payment Method and Filter by Status dropdowns and click Apply to narrow results.
- Click Clear to reset the filters. Results can also be adjusted using the per-page selector to control how many records appear at a time. The list view can be toggled between list and grid layout using the view icons. Status will show as either Cleared or Draft, reflecting the current state of the payment within the system.
- In the Actions column, use the Mark as Cleared to update a payment’s status from Draft to Cleared. Use the View to see the full details of a payment record. Use the Delete to permanently remove the payment record from the system.

- **UI Screenshot:** `solar-hub-dash10.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash10.webp))

#### Manage Maintenance

- To create a new Maintenance record, click the “Create” button on the Manage Maintenances page. Select the Order Number from the dropdown, then enter the Subject in the text field.
- Set the Request Date and optionally select a Delivery Date using the date pickers. Select the Maintenance Type (defaulting to Paid) and enter the Amount. Set the Status (defaulting to Pending) and optionally assign a User from the Assign User dropdown. Select the Bank Account from the dropdown, and optionally add a Description in the text area, then click Create to save the record.
- The list page displays all maintenance records in a table with columns for Order Number, Subject, Type, Amount, Request Date, Status, Payment, and Actions. Use the Search bar to find maintenance records by name, or use the Filter by Maintenance Type, Filter by Status, and Filter by Payment dropdowns and click Apply to narrow results. Click Clear to reset the filters.
- The list view can be toggled between list and grid layout using the view icons. Status may show as Completed, In Progress, Pending, or Assigned. Payment will show as either Paid or Unpaid, reflecting the current payment state of that maintenance record within the system.
- In the Actions column, use the Mark as Cleared to confirm and clear the payment for a maintenance record. Use the View to see the full details of a maintenance record. Use the Edit to update any maintenance information. Use the Delete to permanently remove the maintenance record from the system.

- **UI Screenshot:** `solar-hub-dash11.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash11.webp))

#### Manage Inspections

- To create a new Inspection, click the “Create” button on the Manage Inspections page. Select the Order Number from the dropdown, then enter the Subject in the text field. Set the Inspection Date using the date picker, and select the Inspection Type (defaulting to Routine) from the dropdown.
- Set the Status (defaulting to Pending) and optionally assign a User from the Assign User dropdown. Optionally, add any Remarks in the text area, then click Create to save the record.
- The list page displays all inspections in a table with columns for Order Number, Subject, Type, Inspection Date, Status, and Actions. Use the Search bar to find inspections by name, or use the Filter by Inspection Type and Filter by Status dropdowns and click Apply to narrow results. Click Clear to reset the filters.
- The list view can be toggled between list and grid layout using the view icons. Type may show as Complaint, Initial, Routine, or Final. Status may show as In Progress, Completed, or Pending, reflecting the current state of that inspection within the system.
- In the Actions column, use the View to see the full details of an inspection. Use the Edit to update any inspection information. Use the Delete to permanently remove the inspection from the system.

- **UI Screenshot:** `solar-hub-dash12.webp` — Solar Hub ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash12.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (12 screenshots)

> [!TIP]
> **Visual UX Review:** Across 8 product and 12 documentation screenshots, Solar Hub delivers a clean engineering-oriented EPC interface featuring technical solar spec fields (Wattage, Efficiency, Voltage, Current, Load Demand kW), consistent list/grid view toggles across Inventories, Payments, Maintenance, and Inspections, and a seven-card executive dashboard highlighting Low Stock Alerts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Solar Hub Dashboard | `solar-hub-dash1.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash1.webp) |
| 2 | Product Types | `solar-hub-dash2.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash2.webp) |
| 3 | Assurance Types | `solar-hub-dash3.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash3.webp) |
| 4 | Service Types | `solar-hub-dash4.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash4.webp) |
| 5 | Property Types | `solar-hub-dash5.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash5.webp) |
| 6 | Manage Products | `solar-hub-dash6.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash6.webp) |
| 7 | Manage Inventories | `solar-hub-dash7.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash7.webp) |
| 8 | Assurance Sub Types | `solar-hub-dash8.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash8.webp) |
| 9 | Manage Orders | `solar-hub-dash9.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash9.webp) |
| 10 | Manage Payments | `solar-hub-dash10.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash10.webp) |
| 11 | Manage Maintenance | `solar-hub-dash11.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash11.webp) |
| 12 | Manage Inspections | `solar-hub-dash12.webp` | Solar Hub | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/solar-hub-dash/solar-hub-dash12.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Solar Hub Center Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Solar Hub Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] PV System Sizing Calculator & Auto-Inventory Reservation on Order Approval

Add an interactive solar sizing estimator converting customer `Load Demand (kW)` into recommended panel count, inverter capacity, and string voltage/current safety checks, while automatically moving stock from `Available` to `Reserved` upon Order creation and deducting upon Installation completion.

### 6.2 [Workflow & Automation] Utility Net-Metering, Permitting & Subsidy Milestone Tracker

Insert a structured regulatory approval pipeline between Order Date and Installation Date tracking site survey, structural engineering sign-off, utility interconnection/net-metering approval, and government subsidy disbursement.

### 6.3 [Architecture & API] Automatic Warranty Eligibility Check & Inverter IoT Telemetry Alerts

Cross-check Order Installation Date plus Product `Warranty Period (months)` whenever a Maintenance ticket is raised (auto-classifying Warranty Covered vs. Paid AMC), and integrate solar inverter APIs (SolarEdge/Enphase/Fronius) to auto-create Complaint Inspections when kWh yield drops unexpectedly.

### 6.4 [Security & Compliance] Serialized Component Commissioning Proof & Electrical Safety Sign-Off

Record exact installed panel/inverter Serial Numbers per Order Number along with uploaded earthing/insulation test photos and customer commissioning e-signatures before marking Final Inspection Completed.

### 6.5 [Master HRMS Integration] Certified Solar Installer Crew Rosters, Safety Licenses & Commission Payroll

Link Assigned Users on Orders, Maintenance, and Inspections to Master HRMS Employee profiles to verify working-at-height and licensed-electrician credentials prior to dispatch and auto-calculate per-kW installation bonuses and sales commissions.
