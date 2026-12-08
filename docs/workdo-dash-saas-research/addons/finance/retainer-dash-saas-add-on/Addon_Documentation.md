# Retainer — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/retainer-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Retainer – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage retainers, recurring billing, and client agreements in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/retainer-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Retainer |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1151 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Accounting, Account, Project, Sales, Inventory, Invoice, Retainer |
| **Detected UI Actions** | Create, Delete, Edit, Send, Print, Download, Reject, Convert, View |

---

## 2. End-to-End Functional Flow Explanation

Prerequisites require configuring Warehouses under Purchase and Products/Services with default sale prices under Product & Service. Account managers create a retainer in Retainers -> Create by picking a Client, Warehouse, dates, and adding warehouse-available items; the system assigns an immutable RET-YYYY-MM-XXX identifier and saves it in Draft status. Sending the retainer transitions it to Sent (generating downloadable PDFs), after which it is marked Accepted or Rejected. Under Retainer Payments, finance clerks select a Client to surface only Accepted outstanding retainers, allocate partial or full receipts against a Bank Account, and trigger Mark as Cleared—automatically updating retainer status to Partial or Paid. Finally, once services are delivered or billed, staff convert the retainer into a formal Sales Invoice, updating the retainer state to Converted and synchronizing accounting entries.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Warehouses and Product/Service Catalog"] --> B["Create Retainer RET-YYYY-MM-XXX in Draft"]
  B --> C["Send Retainer PDF to Customer"]
  C --> D{"Customer Decision"}
  D -->|"Rejected"| E["Mark Status Rejected"]
  D -->|"Accepted"| F["Record Partial or Full Retainer Payment"]
  F --> G["Mark Payment Cleared and Update Partial/Paid"]
  G --> H["Convert Retainer to Sales Invoice Status Converted"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Warehouse-Filtered Item Selection | User selects a Warehouse in Create Retainer form | Filters Product & Service catalog to items available in the chosen warehouse and locks auto-numbering pattern RET-YYYY-MM-XXX | Populates the item dropdown dynamically and calculates line totals, discounts, taxes, and grand total as items are added |
| Status-Driven Action Gating | Retainer transitions from Draft to Sent, Accepted, Partial/Paid, or Converted | Evaluates allowed state-machine operations for the retainer's current status and compares Due Date against current date | Renders color-coded status badges, Overdue flags on past-due records, and hides destructive actions (like Edit/Delete) once sent |
| Outstanding Retainer Lookup for Payment | Finance clerk opens Create Retainer Payment and picks a Customer | Queries only Accepted retainers with remaining unpaid balance belonging to that client | Displays the Outstanding Retainers panel with Add allocation buttons linked to the chosen Bank Account |
| Payment Clearing & Status Recalculation | Clerk clicks Mark as Cleared on a Retainer Payment row | Marks receipt cleared, recalculates cumulative paid amount vs retainer total, and posts Retainer Payment accounting journal | Transitions parent retainer status to Partial (if balance remains) or Paid (if settled in full) |
| Sales Invoice Conversion | User clicks Convert to Invoice on an accepted/paid retainer | Copies customer, items, tax, and advance payment allocations into a linked Sales Invoice and fires Double Entry Retainer-to-Invoice posting | Creates the new Sales Invoice and marks the retainer status as Converted |


### Documented Data Table Schemas
- **Columns:** Retainer Number (clickable to view details), Customer name, Retainer Date, Due Date (showing “Overdue” if the date has passed), Subtotal, Tax Amount, Total Amount, and Status with color coding to show the current state


### Documented Lifecycle & Status Transitions
- status becomes Accepted
- status changes to Rejected
- status changes to Partial if some payment is received or Paid if the retainer is fully paid
- status becomes Converted

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Retainer Management System is a comprehensive financial management solution designed to help businesses create, manage, and track retainer agreements with their customers. This system handles the complete retainer lifecycle from initial setup and warehouse configuration to payment collection and invoice conversion. The system integrates with inventory management and accounting modules to provide flexible billing options, supports multiple payment methods with bank account integration, and includes automated numbering and status tracking. Whether you’re managing product retainers, service agreements, or project-based retainers, this software provides all the tools needed to streamline your retainer management process and maintain professional client relationships.

### How to Install the Add-On?

To Set Up the Retainer Add-On, you can follow this link: Setup Add-On.

### How to Use The Retainer Add-On?


#### Setup & Configuration


##### Configure Warehouses

- To set up warehouses for your retainer system, navigate to Purchase and select Warehouses. Click the “Create” button to add the warehouse Name, Address, City, ZIP Code, Phone, Email, and select the Status (Active/Inactive).

##### Configure Products/Services

- To create products and services for retainers, navigate to Product & Service and select Items. Click the “Create” button to add a new item. Enter the Product Name, SKU Code, and both Short and Detailed Descriptions for clear identification, then select the applicable Taxes and Category.
- Set the Sale Price, which will be used as the default unit price in retainers. You can upload Product Images for better visual representation. Select the appropriate Unit or enter the Quantity as needed. These products will be available for selection when creating retainer line items, with availability filtered based on the selected Warehouse.

#### Retainer Creation

- To create a new retainer, navigate to Retainers and click on Retainers, then click the “Create” button. Select the Retainer Date and Due Date, choose a Customer (users with the Client role), select a Warehouse, enter the Payment Terms, and add any Notes as needed.
- You can then add Retainer Items. Items in the product dropdown will only be visible after selecting a Warehouse, and products will be displayed based on the selected warehouse. You can change the Quantity, Unit Price, apply a Discount, and view the applicable Product Tax. The system also displays the total for each added item, as well as the overall Subtotal, Discount, Tax, and Total Amount for all added items.
- You can add multiple items by clicking the “Add Item” button and remove any added item using the “Delete” button.
- The retainer number is auto-generated in the format RET-YYYY-MM-XXX (for example, RET-2024-01-001) and cannot be manually edited. When you have finished entering all details, click “Create” to save the retainer. Your new retainer will initially be in Draft status, which means you can still edit or delete it before sending it to the customer.

- **UI Screenshot:** `retainer-dash1.webp` — retainer ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash1.webp))

#### Retainer management

- A retainer progresses through a defined status lifecycle. A retainer in Draft status is newly created and can be edited or deleted. When you send the retainer, its status changes from Draft to Sent, indicating that it has been shared with the customer and can no longer be edited. Once the customer approves the retainer, the status becomes Accepted. If the customer rejects it, the status changes to Rejected.
- As payments are received, the status changes to Partial if some payment is received or Paid if the retainer is fully paid. Finally, when you convert it to an invoice, the status becomes Converted.
- Navigate to Retainers → Retainer List to see all your retainers. You can search by retainer number to find specific retainers quickly. The list displays columns including Retainer Number (clickable to view details), Customer name, Retainer Date, Due Date (showing “Overdue” if the date has passed), Subtotal, Tax Amount, Total Amount, and Status with color coding to show the current state.
- The available actions depend on the retainer’s current status. For Draft retainers, you can Edit the details, Delete it, Send it to the customer, Print/Download PDF to generate a document, or Duplicate it to create a copy. For Sent retainers, you can Accept it (mark as approved on the company side), Reject it, Print/Download PDF, or Duplicate it.
- For Accepted, Partial, or Paid retainers, you can Convert to Invoice to create a sales invoice, View Sales Invoice if already converted, Print/Download PDF, or Duplicate it.

- **UI Screenshot:** `retainer-dash2.webp` — retainer ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash2.webp))

#### Retainer Detail Page

- When you click a Retainer Number from the list or open a specific retainer, the detail page displays comprehensive information. The Header section shows the auto-generated Retainer Number, Customer Details (including name, email, and billing and shipping addresses if available), as well as the Retainer Date and Due Date, with overdue indicators when applicable. It also displays the current Status with a visual indicator and a complete amount breakdown, including Subtotal, Tax, Discount, and Total.
- Below the header, the Retainer Items Section lists each product or service included in the retainer. For each item, you can see the Product name, SKU and description, the Quantity and Unit Price, and the Discount and Tax calculations applied to that line. Individual Line Totals show the calculated amount for each item. At the bottom, the Overall Retainer Summary displays the complete Subtotal, Tax, Total Amount, and Balance Amount.

- **UI Screenshot:** `retainer-dash3.webp` — retainer ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash3.webp))

#### Retainer Payments

- To create a Retainer Payment, navigate to Retainer Payments under the Retainer menu. Click the Create button, then select the Payment Date, choose a Customer (users with the Client role), select a Bank Account, enter a Reference Number, specify the Payment Amount, and add any Notes.
- When you select a customer, the system displays Outstanding Retainers. Only retainers with the status Accepted will be shown. Within Outstanding Retainers, click the Add button to include a retainer in the Payment Summary. In the Payment Summary, you can adjust the Amount or use the Delete button to remove an entry. After clicking the Add button, the Total Payment Amount cannot be modified.
- The Retainer Payment list page displays a table with the following columns: Payment Number, Customer, Payment Date, Amount, Bank Account, Status, and Actions.
- In the Actions column, the available buttons are Mark as Cleared, Cancel Payment, View, and Delete.
- When you click Mark as Cleared, the payment status changes from Pending to Cleared. After this action, the Cancel Payment and Delete buttons are no longer visible, and only the View button remains available.
- When you click Cancel Payment, the payment status changes from Pending to Cancelled. After cancellation, the Mark as Cleared and Delete buttons are no longer visible, and only the View button remains available.
- You can delete a retainer payment only when the status is Pending.
- Click the View button to see payment details. The view modal displays Payment Information and Retainer Allocations, including Retainer Number, Retainer Date, Retainer Total, and Allocated Amount. The Total Payment Amount is shown at the bottom.
- When a payment is cleared, the retainer status is updated based on the payment amount (either Partial or Paid). After payment, the retainer can be converted into a Sales Invoice.

- **UI Screenshot:** `retainer-dash4.webp` — retainer ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash4.webp))

- **UI Screenshot:** `retainer-dash5.webp` — retainer ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product images and 5 documentation screenshots, Retainer presents two primary tabular workspaces—Retainer List (showing clickable RET numbers, customer, dates with Overdue tags, subtotal, tax, total, color-coded status, and status-specific buttons) and Retainer Payments (Payment Number, Customer, Date, Amount, Bank Account, Status, and Clear/Cancel/View/Delete controls)—plus a clean structured Retainer Detail view, refined for responsive and RTL usage in v8.3.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Retainer Creation | `retainer-dash1.webp` | retainer | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash1.webp) |
| 2 | Retainer management | `retainer-dash2.webp` | retainer | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash2.webp) |
| 3 | Retainer Detail Page | `retainer-dash3.webp` | retainer | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash3.webp) |
| 4 | Retainer Payments | `retainer-dash4.webp` | retainer | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash4.webp) |
| 5 | Retainer Payments | `retainer-dash5.webp` | retainer | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/retainer-dash/retainer-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 6
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Retainer Add-on : Retainer Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Retainer Add-on : Retainer Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Retainer Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Retainer Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Retainer Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : Retainer Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Progressive Retainer Drawdown Across Multiple Invoices

Allow an upfront client retainer deposit to be drawn down incrementally across multiple monthly invoices or approved timesheet batches—tracking remaining unearned liability balance—rather than forcing a single one-time full conversion.

### 6.2 [UX & UI] Decouple Service Retainers From Mandatory Warehouse Selection

Make Warehouse selection optional for pure intangible/service retainers (such as legal, consulting, or staffing retainers) so agencies are not forced to configure dummy Purchase Warehouses before billing services.

### 6.3 [Architecture & API] Client Self-Service Portal Approval and Online Payment Links

Expose a tokenized client portal link on Sent retainers so customers can review line items, digitally Accept/Reject with comments, and pay the retainer deposit directly via Stripe/PayPal with automatic payment clearing.

### 6.4 [Security & Compliance] Unearned Revenue Liability Tracking (ASC 606 / IFRS 15)

Enforce booking cleared retainer payments into a Deferred/Unearned Revenue liability account until milestone delivery or invoice conversion recognizes revenue, preventing premature income overstatement.

### 6.5 [Master HRMS Integration] Dedicated Team Retainer Allocation and Utilization Burn Tracking

Connect client retainer agreements to Master HRMS employee project allocations and Timesheet hours so agencies see live retainer hours burned vs contracted monthly hours and get early overage alerts.
