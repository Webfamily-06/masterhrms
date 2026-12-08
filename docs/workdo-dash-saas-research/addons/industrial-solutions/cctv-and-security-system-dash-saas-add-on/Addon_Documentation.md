# CCTV & Security System — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/cctv-and-security-system-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | CCTV & Security System – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage CCTV and security system operations in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/cctv-and-security-system-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CctvSecuritySystem |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1550 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Account, Inventory, Invoice |
| **Detected UI Actions** | Create, Edit, Delete, Generate, View, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by organizing product families in Manage Categories, onboarding clients segmented by sector (Home, Company, Industrial, Government) in Manage Customers, and building the hardware catalog in Manage Items (auto-generating SKUs, Model Numbers, Brand, stock, pricing, and Warranty Months). Commercial delivery starts in Manage Orders where sales staff assemble multi-item quotes/orders (cameras, DVRs, cabling) with live Subtotal/Discount/Total calculations, track Due Amounts, and convert orders directly into Invoices. Post-sale fulfillment dispatches field technicians via Manage Installation tied to the Order Number across Scheduled, In Progress, Completed, and Canceled states. Ongoing after-sales support runs through Manage Maintenance (selecting an Order auto-populates the installed Item and surfaces Warranty Status to govern Charge Amount) and Manage Complaints (prioritized tickets assigned to Staff with an Is Chargeable flag for billable service calls).

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Hardware Categories, Clients (Home/Corp/Gov) & Items"] --> B["Create Multi-Item Security Order (Live Subtotal & Discount)"]
  B --> C["Generate Customer Invoice & Track Due Amount"]
  B --> D["Dispatch Installation Job (Scheduled to Completed)"]
  D --> E["Provide Post-Install Support"]
  E --> F["Log Warranty-Checked Maintenance (Auto-Load Order Item)"]
  E --> G["Log Priority Client Complaint (Chargeable Toggle)"]
  F --> H["Assign Field Technician & Collect Service Charges"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| SKU Auto-Generation & Warranty Registration | Inventory Clerk clicks Generate SKU in Manage Items and enters Brand, Model Number, Initial Stock, and Warranty (Months) | Mints unique alphanumeric SKU, registers stock count, and stores warranty duration for downstream service checks | Displays item row with thumbnail, SKU, Brand, Sale Price, Warranty, and Quantity across Manage Items and Order Item selectors |
| Real-Time Order Valuation & Invoice Conversion | Sales Clerk adds surveillance hardware lines with Qty, Price, and Discount in Manage Orders | Computes per-item Total dynamically, aggregates Subtotal, total Discount, final Total Amount, and Due Amount, and maps order lines to Invoice generation | Displays live Order Summary, generates unique Order Number, and supports direct Invoice creation without duplicate data entry |
| Order-to-Item Auto-Population in Maintenance | Dispatcher selects an existing Order Number inside Manage Maintenance | Looks up hardware line items purchased on that order and evaluates Warranty Status against order date and item warranty months | Automatically populates the associated Item dropdown/field and displays Warranty Status to determine whether Charge Amount applies |
| Field Installation Lifecycle Dispatch | Operations Manager assigns Staff and updates Installation Status (Scheduled, In Progress, Completed, Canceled) linked to an Order | Updates technician job status and schedule date metadata | Displays filterable installation queue by Date Range, Staff Name, Type, and Status for daily dispatch control |
| Chargeable Complaint Ticketing | Support Clerk logs a Complaint selecting Customer, Staff, Priority, and toggling Is Chargeable with an Amount | Generates sequential Complaint Number, binds billable flag and priority level, and routes ticket to assigned Staff | Lists prioritized complaint with Chargeable indicator and Amount filterable by Customer, Staff, Priority, and Status |


### Documented Data Table Schemas
- **Columns:** Name, Description, Status, and Actions
- **Columns:** Name, Mobile No, City, State, Zip Code, Address, Type, and Actions
- **Columns:** Image, Item Name, SKU, Brand, Sale Price, Category, Warranty, Quantity, and Actions
- **Columns:** Complaint Number, Customer Name, Staff Name, Title, Amount, Priority, Status, Chargeable, and Actions
- **Columns:** Order Number, Item Name, Staff Name, Start Date, Charge Amount, Warranty Status, Status, and Actions
- **Columns:** Order No, Staff Name, Date, Type, Status, and Actions
- **Columns:** Order Number, Order Date, Customer, Total Amount, Due Amount, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The CCTV & Security System Add-On is a comprehensive solution designed to streamline the management of your security operations. It enables businesses to efficiently handle customers, items, categories, and orders while tracking complaints, maintenance, and installations in one centralized platform. With intuitive list views, powerful filters, and easy-to-use forms, the Add-On keeps your team organized, your workflows on track, and your customers well-served.

### How to Install the Add-On?

To Set Up the CCTV & Security System Add-On, you can follow this link: Setup Add-On.

### How to Use the CCTV & Security System Add-On?


#### Manage Categories

- To create a new category, click the “Create” button on the Manage Categories page. Enter the Name of the category in the text field. Optionally, provide a Description to give additional context about the category. Toggle the Status switch to set the category as Active or Inactive, then click Create to save the category.
- The list page displays all categories in a table with columns for Name, Description, Status, and Actions. Each row represents a registered category along with its description and current availability status.
- Use the search bar to quickly locate a specific category by name. In the Actions column, use the Edit option to update any category information or the Delete option to permanently remove the category from the system.

- **UI Screenshot:** `cctv-security-system-dash1.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash1.webp))

#### Manage Customers

- To create a new customer, click the “Create” button on the Manage Customers page. Enter the customer’s Name in the text field. Provide the Mobile No. Enter the Email and Tax Number if applicable. Optionally, fill in the Contact Person Name and Contact Person Mobile for an alternate point of contact.
- Enter the required City, State, and Zip Code to define the customer’s location. Select the appropriate Type from the dropdown, such as Home, Company, Industrial, or Government, to categorize the customer. Fill in the required Address field with the full street address. Optionally, add any relevant Notes before clicking Create to save the customer.
- The list page displays all customers in a table with columns for Name, Mobile No, City, State, Zip Code, Address, Type, and Actions. Use the search bar to quickly locate a specific customer by name.
- Apply the City or Type filters and click Apply to narrow down results, or click Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the Edit option to update any customer information or the Delete option to permanently remove the customer from the system.

- **UI Screenshot:** `cctv-security-system-dash2.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash2.webp))

#### Manage Items

- To create a new item, click the “Create” button on the Manage Items page. Enter the Item Name in the text field. Provide a unique SKU manually or click Generate to auto-create one.
- Select the appropriate Category from the dropdown and optionally enter a Model Number for product identification. Enter the Brand name and specify the Unit (e.g., piece, box) for the item.
- Enter the required Sale Price and Purchase Price in the provided fields. Set the Initial Stock quantity to reflect the available inventory. Optionally, enter the Warranty (Months) to indicate the product’s warranty period. Provide a Description for additional product details. Upload a product Image by clicking Browse to select an image file, then click Create to save the item.
- The list page displays all items in a table with columns for Image, Item Name, SKU, Brand, Sale Price, Category, Warranty, Quantity, and Actions. Each row represents a registered item along with its key product and pricing details. Use the search bar to quickly locate a specific item by name.
- Apply the Category, Brand, or Stock Status filters and click Apply to narrow down results, or click Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the View option to see the full item profile, the Edit option to update any item information, or the Delete option to permanently remove the item from the system.

- **UI Screenshot:** `cctv-security-system-dash3.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash3.webp))

#### Manage Complaints

- To create a new complaint, click the “Create” button on the Manage Complaints page. Select the assigned Staff member from the dropdown. Choose the relevant Customer and set the Priority level ( Low, Medium, or High) to indicate the urgency of the complaint. Enter a clear Title to summarize the issue.
- Provide a detailed Description of the complaint to give full context. Toggle the Is Chargeable switch if the complaint resolution involves a billable amount, then click Create to save the complaint.
- The list page displays all complaints in a table with columns for Complaint Number, Customer Name, Staff Name, Title, Amount, Priority, Status, Chargeable, and Actions.
- Use the search bar to quickly locate a specific complaint. Apply the Customer Name, Staff Name, Priority, or Status filters and click Apply to narrow down results, or click Clear to reset them.
- Toggle between list view and grid view using the view buttons at the top right. In the Actions column, use the View option to see the full complaint details, the Edit option to update any complaint information, or the Delete option to permanently remove the complaint from the system.

- **UI Screenshot:** `cctv-security-system-dash4.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash4.webp))

#### Manage Maintenance

- To create a new maintenance record, click the “Create” button on the Manage Maintenance page. Select the relevant Order from the dropdown, and the associated Item will populate accordingly. Assign the responsible Staff member and set the Status (Pending, Scheduled, In Progress, or Completed) to reflect the current state of the maintenance task.
- Select the Start Date using the date picker to record when the maintenance begins. Optionally, provide an End Date to indicate the expected or actual completion date. Enter a detailed Issue Description to document the nature of the maintenance work. Select the appropriate Warranty Status, In Warranty or Out of Warranty, to indicate whether the item is covered, then click Create to save the record.
- The list page displays all maintenance records in a table with columns for Order Number, Item Name, Staff Name, Start Date, Charge Amount, Warranty Status, Status, and Actions.
- Use the search bar to quickly locate a specific maintenance record. Apply the Item Name, Staff Name, Warranty Status, or Status filters and click Apply to narrow down results, or click Clear to reset them. Toggle between list view and grid view using the view buttons.
- In the Actions column, use the View option to see the full maintenance details, the Edit option to update any information, or the Delete option to permanently remove the record from the system.

- **UI Screenshot:** `cctv-security-system-dash5.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash5.webp))

#### Manage Installation

- To create a new installation record, click the “Create” button on the Manage Installation page. Select the relevant Order Number from the dropdown to link the installation to an existing order. Assign the responsible Staff member who will carry out the installation.
- Select the Date using the date picker to record the scheduled or actual installation date. Set the Status (Scheduled, In Progress, Completed, or Canceled) to reflect the current state of the installation. Choose the Type (New, Upgrade, or Relocation) to categorize the nature of the installation, then click Create to save the record.
- The list page displays all installation records in a table with columns for Order No, Staff Name, Date, Type, Status, and Actions. Each row represents a logged installation task along with its scheduling and classification details.
- Use the search bar to quickly locate a specific installation record. Apply the Date Range, Staff Name, Type, or Status filters and click Apply to narrow down results, or click Clear to reset them.
- In the Actions column, use the Edit option to update any installation information or the Delete option to permanently remove the record from the system.

- **UI Screenshot:** `cctv-security-system-dash6.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash6.webp))

#### Manage Orders

- To create a new order, click the “Create” button on the Manage Orders page. Select the Order Date using the date picker to record when the order is placed. Choose the relevant Customer from the dropdown and select the Bank Account to be associated with the order. Optionally, enter any Special Notes to provide additional context or instructions for the order.
- In the Order Items section, select the Item from the dropdown and set the Qty, Price, and Discount for each line item. The Total will calculate automatically per item. Click “Add Item” to include additional products to the order.
- The Order Summary at the bottom will display the Subtotal, total Discount, and final Total amount in real time. Click Create to save the order once all details are filled in.
- The list page displays all orders in a table with columns for Order Number, Order Date, Customer, Total Amount, Due Amount, Status, and Actions. Each row represents a placed order along with its payment and status details. Order numbers are clickable links for quick access to the full order view.
- Use the search bar to quickly locate a specific order. Apply the Status or Date Range filters and click Apply to narrow down results, or click Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- For pending orders, use the Invoice option to generate an invoice, the View option to see full order details, the Edit option to update the order, or the Delete option to remove it. For completed orders, use Mark As Completed via the View option to finalize the order status.

- **UI Screenshot:** `cctv-security-system-dash7.webp` — CCTV & Security System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 10 product screenshots and 7 documentation images, CCTV & Security System delivers a crisp, no-nonsense field-service ERP across 7 well-structured tabular modules (Categories, Customers with list/grid toggle, Items, Complaints, Maintenance, Installation, Orders). Multi-criteria Apply/Clear filter panels, live inline order summary calculations, and conditional order-to-item lookups streamline daily service-desk operations, though an executive SLA/revenue dashboard is currently absent.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Categories | `cctv-security-system-dash1.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash1.webp) |
| 2 | Manage Customers | `cctv-security-system-dash2.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash2.webp) |
| 3 | Manage Items | `cctv-security-system-dash3.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash3.webp) |
| 4 | Manage Complaints | `cctv-security-system-dash4.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash4.webp) |
| 5 | Manage Maintenance | `cctv-security-system-dash5.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash5.webp) |
| 6 | Manage Installation | `cctv-security-system-dash6.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash6.webp) |
| 7 | Manage Orders | `cctv-security-system-dash7.webp` | CCTV & Security System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cctv-security-system-dash/cctv-security-system-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 27 August 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : CCTV & Security System Updated
- **v6.7** (August 27th 2025) [Added]: Add-on : CCTV & Security System Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Serialized Camera/NVR Asset Tracking, AMC Contracts & Auto-Warranty Expiry

Manage Items tracks SKU-level quantity and Warranty (Months), yet individual camera/NVR serial numbers and Annual Maintenance Contracts (AMC) are not stored per installed site. Capture serial numbers + MAC addresses during Manage Installation, auto-compute exact Warranty Expiry Dates per unit, and add recurring AMC renewal billing.

### 6.2 [UX & UI] Security Operations Dashboard, Site Topology Diagrams & Mobile Field Sign-Off

Add a dedicated Operations Dashboard surfacing open High-Priority Complaints, overdue Installations, expiring Warranties, and Due Amounts—plus site floor-plan camera-placement uploads and mobile technician completion forms capturing customer signature and post-install camera-feed proof photos.

### 6.3 [Workflow & Automation] Auto-Invoice Chargeable Complaints & Out-of-Warranty Maintenance + Stock Deduction

Manage Complaints (`Is Chargeable`) and Manage Maintenance (`Charge Amount`) record service fees without automatically pushing them to Dash SaaS Invoices, and Manage Orders does not explicitly document real-time Initial Stock deduction. Auto-decrement item stock on Order confirmation and add one-click Convert to Invoice on chargeable complaints and paid maintenance records.

### 6.4 [Security & Compliance] Encrypted Client NVR/Admin Credential Vault & Strict Government Data Isolation

Technicians servicing Company, Industrial, and Government installations often need site network/NVR configuration metadata. Never store site access info in plain text notes; provide an audited, encrypted Site Technical Credentials drawer with role-based access and break-glass view logging.

### 6.5 [Master HRMS Integration] Technician Skill-Certification Routing, Geo-Tracked Visits & Overtime Payroll

Connect assigned Staff across Installations, Maintenance, and Complaints to Master HRMS employee records to verify electrical/working-at-heights safety certifications, track field-site clock-in/clock-out attendance, and feed emergency after-hours callout bonuses straight into Payroll.
