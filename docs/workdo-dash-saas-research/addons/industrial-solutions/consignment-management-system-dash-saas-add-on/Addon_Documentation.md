# Consignment Management System — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/consignment-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Consignment – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage consignments, inventory, and vendors in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/consignment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ConsignmentManagement |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 1211 words |
| **Embedded Workflow Screenshots** | 9 images |
| **Cross-Module References** | Accounting, Sales, Inventory, Contract |
| **Detected UI Actions** | Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Manage Items by defining consigned products with SKU, pricing, tax, unit, quantity, and weight, followed by creating formal consignor/customer agreements in Manage Contract. Core operations start in Manage Consignment where operators group products via a repeater form and assign a commission rate, then generate linked Purchase Orders (for vendors) and Sales Orders (for customers) whose line items auto-populate from the selected consignment. Downstream fulfillment flows through Manage Shipping for carrier tracking and Manage Quality Control for inspector sign-off, while post-sale exceptions route through Manage Return and regulatory checks through Manage Compliance. Cross-module outputs convert Purchase Orders into finalized Purchases and Sales Orders into Accounting Invoices while preserving source order references.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Define Consigned Items & Contracts"] --> B["Create Consignment Batch with Commission %"]
  B --> C["Generate Consignment Purchase Order"]
  B --> D["Generate Consignment Sales Order"]
  C --> E["Convert PO to Finalized Purchase"]
  D --> F["Convert SO to Customer Invoice"]
  B --> G["Track Shipping & QC Inspection"]
  F --> H["Process Returns & Compliance Logs"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Consignment Batch Creation | Operator selects products in the Manage Consignment repeater and enters a Commission Rate (%) | Auto-fetches product Quantity, Price, and Tax (%) from Manage Items and computes line totals, aggregate Tax Amount, Commission, and Total Amount | Persists the consignment batch and displays computed Commission (%), Total Amount, Tax Amount, and Date in the Consignment table |
| Order Auto-Population & Conversion | Purchasing or Sales Officer selects a Consignment on a new Purchase Order or Sales Order and clicks Convert | Hydrates all associated consignment line items, applies tax and commission calculations, and transforms the draft order into a finalized Purchase or Invoice record | Generates a linked Accounting Purchase or Customer Invoice while retaining original and converted reference IDs in the order list |
| Shipment Status Progression | Warehouse Coordinator updates shipping record status across Pending, Shipped, or Delivered | Validates selected consignment linkage, tracking number, shipping date, and estimated delivery date before updating shipment state | Updates the shipment status badge in Manage Shipping and exposes searchable carrier tracking details |
| Return Authorization | Operations Manager selects a Sales Order in Manage Return and updates status to Pending, Approved, or Rejected | Auto-fetches products from the referenced Sales Order, validates return quantity and reason, and records status transition | Logs the return entry with Sale Order, Product Name, Quantity, Return Date, and approval status in the returns register |
| Quality & Compliance Recording | Inspector submits a Quality Control check (Passed/Failed) or Compliance record (Compliant/Non-Compliant) | Links auto-fetched consignment product or related entity metadata with inspector remarks, check/report dates, and pass/fail state | Displays searchable QC and Compliance rows with status badges for audit review and edit/delete management |


### Documented Data Table Schemas
- **Columns:** Order Number, Consignment Name, Vendor, Date, Commission, Tax Amount, and Total Amount
- **Columns:** Order Number, Consignment Name, Customer, Date, Commission, Tax Amount, and Total Amount
- **Columns:** Sale Order, Product Name, Quantity, Return Date, and Status
- **Columns:** Customer, Company, Start Date, End Date, and Contract Type


### Documented Lifecycle & Status Transitions
- Status from the options: Pending, Shipped, or Delivered
- Status from the options: Pending, Approved, or Rejected
- Status from the options: Passed or Failed
- Status from the options: Compliant or Non-Compliant

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Consignment Management

Consignment Management is a comprehensive software solution designed to help businesses manage inventory on consignment, track products, handle purchase and sale orders, and manage shipping and returns. The system allows you to create and track consignment arrangements, calculate commission rates, process purchases and sales, and monitor shipping status. It streamlines the entire consignment process from product setup to final sale, with features for managing contracts, quality control, and returns.

### How To Install the Add-On?

To Set Up the Consignment Management Add-On, you can follow this link: Setup Add-On.

### Manage Items

- To add a new item, click the “Create” button at the top of the Manage items page. Enter item details, including name, SKU, Tax, Category, and Description. Fill in the pricing information by entering Sale Price, Purchase Price, Unit, and Quantity. Upload the product Image in the media section. Enter the product Weight in the Consignment section. Select the appropriate Warehouse from the dropdown menu in the Warehouse Details section. The warehouse list is populated from the Purchase.
- Click “Save” to create the item.
- The list page shows all products with columns displaying Image, Name, SKU, Sale Price, Purchase Price, Category, Unit, Quantity, and Weight.
- You can use the Search and Filters buttons to find Item information. In the Actions column, you can edit the Item information or delete the Item.

- **UI Screenshot:** `consignment-management-system-dash1.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash1.webp))

### Manage Consignment

- To create a new consignment, click the “Create” button on the Manage Consignment page. Enter the Title, commission rate(%), and Date.
- In the product repeater section, you can add multiple products by selecting them from the Manage Products. When you select a product, the Quantity, Price, and Tax (%) are automatically fetched based on the product and are editable. The system automatically calculates the Amount, Subtotal, Consignment commission (based on the entered Consignment percentage), Tax, and Total Amount.
- Click “Save” to create the consignment.
- The list page displays all consignments with columns showing Title, Commission (%), Total Amount, Tax Amount, and Date.
- You can use the Search and Filters buttons to find consignment information. In the Actions column, you can View consignment details, Edit the consignment information, or Delete the consignment.

- **UI Screenshot:** `consignment-management-system-dash2.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash2.webp))

### Manage Purchase Order

- To create a new purchase order, click the Create button on the Manage Purchase Order page. Select a Consignment from the dropdown, which is fetched from the Manage Consignment module. Choose a Vendor from the dropdown list, which is loaded from the vendor records in the Accounting module, and choose the date.
- The system automatically displays the list of products associated with the consignment, including Product, Quantity, Price, Tax, Amount, Subtotal, Tax Amount, Consignment, and Total Amount. Note that the consignment commission amount is deducted from the subtotal and tax-inclusive total.
- After reviewing the details, click Save to create the purchase order.
- The purchase order list page displays all created orders with columns such as Order Number, Consignment Name, Vendor, Date, Commission, Tax Amount, and Total Amount.
- In the Actions column, you can:

- **UI Screenshot:** `consignment-management-system-dash3.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash3.webp))

### Manage Sales Order

- To create a new sales order, click the Create button on the Manage Sales Order page. Select a Consignment from the Manage Consignment module. Choose a Customer from the dropdown list, which is obtained from the User section. The Date is automatically filled based on the selected consignment.
- The system automatically displays the list of consignment products, including Product, Quantity, Price, Tax, Amount, Subtotal, Tax Amount, Consignment, and Total Amount. Note that the consignment commission amount is added (+) to the subtotal and tax-inclusive total.
- Click Save to create the sales order.
- The list page shows all sales orders with columns for Order Number, Consignment Name, Customer, Date, Commission, Tax Amount, and Total Amount.
- In the Actions column, you can:

- **UI Screenshot:** `consignment-management-system-dash4.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash4.webp))

### Manage Shipping

- To add new shipping information, click the “Create” button on the Manage Shipping page. Select a Consignment from the dropdown, which is obtained from the Manage Consignment section. Enter the Tracking Number and Shipping Company. Select the Status from the options: Pending, Shipped, or Delivered. Enter the Shipping Date and Estimated Delivery Date.
- Click “Save” to create the shipping record.
- The list page displays all shipping records with columns showing Consignment name, Shipping Company, Tracking Number, Status, Shipping Date, and Estimated Delivery Date.
- You can use the Search and Filters buttons to find shipping information. In the Actions column, you can Edit shipping details or Delete the shipping record.

- **UI Screenshot:** `consignment-management-system-dash5.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash5.webp))

### Manage Return

- To add a new return record, click the “Create” button on the Manage Return page. Select a Sales Order from the Manage Sales Orders. The Product will be automatically fetched based on the selected Sales Order. Enter the Quantity of products being returned. Provide the Return Reason explaining why the product is being returned. Enter the Return Date. Select the Status from the options: Pending, Approved, or Rejected.
- Click “Save” to create the return record.
- The list page shows all returns with columns for Sale Order, Product Name, Quantity, Return Date, and Status.
- You can use the Search and Filters buttons to find return information. In the Actions column, you can View return details, Edit return details, or Delete the return record.

- **UI Screenshot:** `consignment-management-system-dash6.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash6.webp))

### Manage Quality Control

- To add a new quality control record, click the “Create” button on the Manage Quality Control page. Select a Consignment from the Manage Consignment. The Product will be automatically fetched based on the selected Consignment. Enter the Check Date when the quality control was performed. Select the Status from the options: Passed or Failed. Enter the Inspector’s name who performed the quality check. Add any Remarks regarding the quality control process or findings.
- Click “Save” to create the quality control record.
- The list page displays all quality control records with columns showing Consignment name, Product, Inspector, Check Date, Status, and Remarks.
- You can use the Search and Filters buttons to find quality control information. In the Actions column, you can Edit quality control details or Delete the quality control record.

- **UI Screenshot:** `consignment-management-system-dash7.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash7.webp))

### Manage Contract

- To add a new contract, click the “Create” button on the Manage Contract page. Select a Customer from the dropdown menu, which is fetched from the User. Enter the Company name, the Start Date, and the End Date of the contract. Select the Contract Type from the options: Supply or Purchase. Enter the Terms and Conditions of the contract.
- Click “Save” to create the contract.
- The list page shows all contracts with columns for Customer, Company, Start Date, End Date, and Contract Type.
- You can use the Search and Filters buttons to find contract information. In the Actions column, you can View contract details, Edit the contract information, or Delete the contract.

- **UI Screenshot:** `consignment-management-system-dash8.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash8.webp))

### Manage Compliance

- To add a new compliance record, click the “Create” button on the Manage Compliance page. Enter the Related Entity that this compliance record applies to. Specify the Compliance Type being tracked. Select the Status from the options: Compliant or Non-Compliant. Enter the Report Date when the compliance was assessed. Add any Remarks regarding the compliance status or requirements.
- Click “Save” to create the compliance record.
- The list page displays all compliance records with columns showing Related Entity, Compliance Type, Status, and Report Date.
- You can use the Search and Filters buttons to find compliance information. In the Actions column, you can View compliance details, Edit compliance details, or Delete the compliance record.

- **UI Screenshot:** `consignment-management-system-dash9.webp` — Consignment Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash9.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (9 screenshots)

> [!TIP]
> **Visual UX Review:** Across 11 product screenshots and 9 documentation screens (recently refreshed in v8.7 with responsive UI and RTL support), the module follows a uniform CRUD workspace with 9 left-sidebar pages (Items, Consignment, Purchase Order, Sales Order, Shipping, Return, Quality Control, Contract, Compliance). Forms rely heavily on master-detail repeater tables that auto-populate line pricing and recalculate subtotals/taxes/commissions client-side, while listing views standardize search bars, filter drawers, status pills, and inline View/Edit/Delete action columns.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Items | `consignment-management-system-dash1.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash1.webp) |
| 2 | Manage Consignment | `consignment-management-system-dash2.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash2.webp) |
| 3 | Manage Purchase Order | `consignment-management-system-dash3.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash3.webp) |
| 4 | Manage Sales Order | `consignment-management-system-dash4.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash4.webp) |
| 5 | Manage Shipping | `consignment-management-system-dash5.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash5.webp) |
| 6 | Manage Return | `consignment-management-system-dash6.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash6.webp) |
| 7 | Manage Quality Control | `consignment-management-system-dash7.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash7.webp) |
| 8 | Manage Contract | `consignment-management-system-dash8.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash8.webp) |
| 9 | Manage Compliance | `consignment-management-system-dash9.webp` | Consignment Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consignment-management-system-dash/consignment-management-system-dash9.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 February 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Consignment Management System Add-on : Consignment Management System Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Consignment Management System Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Consignor Settlement & Commission Payout Ledger

Consignment records currently calculate commission percentages per order without automatically generating net-of-commission vendor settlement statements when a Sales Order invoice is paid. Add an automated settlement engine that accrues payable balances to consignors upon invoice payment and deducts approved returns automatically.

### 6.2 [Architecture & API] Real-Time Consigned vs. Owned Stock Reservation Lock

Prevent overselling consigned inventory across multiple Sales Orders by introducing atomic stock reservation counts per consignment batch and automatic stock restocking or quarantine write-offs when returns are marked Approved or QC inspections fail.

### 6.3 [UX & UI] Unified Consignment Lifecycle Detail Drawer

Users must currently jump across nine separate tables (Consignment, PO, SO, Shipping, Return, QC, Compliance) to trace one consignment lot. Introduce a tabbed Consignment 360 detail screen showing linked orders, shipment timeline, inspection results, and remaining unsold units on one canvas.

### 6.4 [Security & Compliance] Immutable Audit Trail for Commission & QC Overrides

Because unit prices, taxes, and commission percentages remain editable on consignment orders and QC/Compliance rows allow direct deletion, replace hard deletes with soft-delete archival and append immutable before/after audit logs for pricing and compliance edits.

### 6.5 [Master HRMS Integration] Field Inspector & Sales Rep Commission Mapping

Bind Quality Control inspectors and Sales Order owners directly to Master HRMS employee profiles so consigned sales automatically credit internal sales-rep payroll incentives and QC workload balances against inspector shift rosters.
