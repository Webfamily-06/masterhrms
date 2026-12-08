# Quotation — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/quotation-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Quotation – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage quotations and pricing details in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/quotation-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Quotation |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 1127 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Accounting, Project, Sales, Inventory, Invoice |
| **Detected UI Actions** | Create, Download, View, Edit, Delete, Approve, Reject, Convert |

---

## 2. End-to-End Functional Flow Explanation

After configuring Warehouses and stocked Products/Services, sales reps open Create Quotation, pick Quotation/Due Dates, Customer, and Warehouse (with inline quick-create links), and add stocked line items with Qty, Unit Price, and Discount %. The system generates a QT-YYYY-MM-XXX number in Draft status (allowing Edit, Delete, Duplicate, PDF Download, and Send). Clicking Send Quotation notifies the customer and locks the draft against editing; from Sent status, users can Approve (Accepted) or Reject. For Sent, Accepted, or Rejected quotes needing repricing, reps click Create Revision on the detail page to spawn a tracked child version starting from Revision 1. Once a quote reaches Accepted, clicking Convert to Invoice (after confirming the guard prompt) creates a linked Sales Invoice once and transitions the quotation permanently to Converted.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Select Customer and Warehouse Stock"] --> B["Draft Quotation QT-YYYY-MM-XXX with Tax and Discount"]
  B --> C["Send Quotation PDF and Lock Edits"]
  C --> D{"Customer Response"}
  D -->|"Needs Repricing"| E["Create Child Revision Version"]
  E --> C
  D -->|"Rejected"| F["Status Rejected Duplicate or Revise"]
  D -->|"Accepted"| G["Confirm Convert to Sales Invoice"]
  G --> H["Generate Linked Sales Invoice Status Converted"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Stock-Gated Item Selection | User selects a Warehouse in the Create Quotation form | Queries live warehouse inventory balances and filters out zero-stock SKUs | Displays only available warehouse products in the item dropdown and dynamically computes Tax, Discount, and Total per line |
| Send & Edit Immutability Lock | User clicks Sent Quotation on a Draft card or list row | Transitions status from Draft to Sent, dispatches automated customer email notification, and disables edit/delete mutations | Updates card action row to Download PDF, Approve, Reject, Duplicate, and Create Version while locking record edits |
| Parent-Child Revision Creation | User clicks Create Revision on a Sent, Accepted, or Rejected quotation detail page | Validates non-Draft status, increments revision number, links child record to parent quotation, and snapshots original audit history | Generates a new editable revision draft preserving parent linkage and version comparison history |
| One-Time Invoice Conversion | User clicks Convert to Invoice on an Accepted quotation and confirms the modal prompt | Verifies Accepted status and single-conversion guard, copies line items/taxes/customer to Sales Invoice, and marks quote Converted | Creates the Sales Invoice in Accounting/Sales and disables subsequent re-conversion on the quotation |
| Independent Duplication | User clicks Duplicate from any quotation status | Clones line items and terms under a fresh QT-YYYY-MM-XXX identifier with no parent revision link | Creates a standalone Draft quotation ready for reuse with another customer |



### Documented Lifecycle & Status Transitions
- status changes to Sent and the quotation can no longer be edited
- status becomes Accepted
- status becomes Rejected
- status changes to Converted

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Quotation Management software is a comprehensive solution designed to help businesses create, manage, and track quotations efficiently. This system allows you to configure quotation settings, create professional quotations with multiple templates, manage items and pricing, and convert quotations into invoices or purchase orders. The software integrates with accounting, project management, and CMMS Add-Ons to provide flexible billing options based on your business needs. You can customize quotation appearance, manage customer relationships, track warehouse inventory, and generate professional documents with QR codes and custom branding.

### How to Install the Add-On?

To Set Up the Quotation Add-On, you can follow this link: Setup Add-On.

### How to Use the Quotation Add-On?


#### Setup & Configuration


##### Configure Warehouses

Click on “Create Warehouse” and fill in the required warehouse details. Warehouses are essential because they store your product inventory and determine which products are available when you create quotations.

##### Configure Products and Services

Click on “Create Product/Service” and enter the product details. Products must be configured in the system before you can add them to quotations. Only products with available stock in your selected warehouse will appear as options when creating quotation items.

#### Creating a Quotation


##### Basic Quotation Information

To create a new quotation, enter the Quotation Date, and optionally select a Due Date, then select a Customer and Warehouse from the dropdowns; if the customer or warehouse you need doesn’t exist yet, click the “Create customer” or “Create warehouse” link to add one on the fly. Optionally fill in Payment Terms and Notes.

Under Quotation Items, click “+ Add Item” to add a line, then choose a Product from the dropdown and set the Qty, Unit Price, and Discount %. The Tax and Total for each line, along with the overall Subtotal, Discount, Tax, and Total in the Quotation Summary, update automatically. Once everything’s filled in, click “Create” to save the quotation.

##### Adding Quotation Items

When you select a warehouse, the system automatically filters and shows only products that have stock available in that warehouse. For each item you add, select the product or service from the warehouse inventory, enter the quantity needed, review the unit price which defaults to the product’s price, add a discount percentage if applicable, and the total amount will be automatically calculated by multiplying quantity by unit price, then subtracting the discount and adding the tax. Use the “Add Item” button to include multiple products or services in a single quotation, and use the delete action to remove any items. The system calculates the subtotal, tax, discount, and total in real time as you add or modify items.

- **UI Screenshot:** `quotation-dash1.webp` — quotation ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash1.webp))

#### Managing Quotation Status


##### Understanding Quotation Status

Each quotation moves through a lifecycle with different statuses. A Draft quotation is newly created and can be edited or deleted at any time. Once you send it to a customer, the status changes to Sent and the quotation can no longer be edited. When a customer approves the quotation, the status becomes Accepted. If they decline, the status becomes Rejected. Finally, when you convert an accepted quotation into a sales invoice, the status changes to Converted.

##### Viewing Your Quotations

Navigate to the Quotations list page to see all quotations. You can search for quotations by their quotation number. The list displays the quotation number which you can click to view full details, the customer name, quotation date, due date showing “Expired” if the date has passed, subtotal amount, total tax applied, final total amount, and the current status with color coding to indicate the quotation stage.

- **UI Screenshot:** `quotation-dash2.webp` — quotation ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash2.webp))

#### Card Details

Every quotation card, regardless of status, displays the Quotation #, Total amount, Customer name, Issued and Due dates, along with a breakdown of Subtotal, Tax, Discount, and Terms, plus any Notes attached to the quotation.

##### For Draft Quotations

- If your quotation is in Draft status, the action row shows: Download PDF to generate a document, Sent Quotation to share it with the customer and move its status to Sent, Duplicate to create an independent copy (with a confirmation prompt), View to see the full details, Edit to modify any quotation details, and Delete to remove it completely.

##### For Sent Quotations

- Once sent to a customer, the action row shows: Download PDF to save a copy, Approve to mark it as accepted, Reject to mark it as rejected, Duplicate to create an independent copy, Create Version to generate a new revision, and View to see the full details.

##### For Accepted Quotations

- After a customer approves the quotation, the action row shows: Download PDF to save a copy, Convert to Invoice to create a sales invoice (with a confirmation prompt before converting), Duplicate to create an independent copy, Create Version to generate a new revision for any changes, and View to see the full details.

##### For Rejected Quotations

- If a customer rejects the quotation, the action row shows: Download PDF to save a copy, Duplicate to create an independent copy, Create Version to generate a new revision and re-engage the customer, and View to see the full details.

- **UI Screenshot:** `quotation-dash3.webp` — quotation ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash3.webp))

#### Quotation Details Page

When you click on a quotation number, the detail page displays the complete quotation information. The header shows the auto-generated quotation number, revision number which tracks the version starting at 1, customer details including name, email, and contact information, the quotation date and due date with expiry indicators, current status with a visual indicator, and a breakdown of subtotal, tax, discount, and total amounts. Also show the billing and shipping address if it exists. The items section shows all line items with product or service name and SKU, description, quantity and unit price, discount and tax calculations, line totals, and the overall quotation summary. From this page, you can convert an accepted quotation to an invoice, print or download a PDF copy.

- **UI Screenshot:** `quotation-dash4.webp` — quotation ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash4.webp))

#### Creating Quotation Revisions

Navigate to the quotation detail page and click “Create Revision”. You can only create revisions from quotations that are in Sent, Accepted, or Rejected status. You cannot create a revision from a quotation that is still in Draft status. When you create a revision, the system generates a new version with an incremented revision number, allowing you to track changes to the quotation over time.

- **UI Screenshot:** `quotation-dash5.webp` — quotation ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash5.webp))

#### Converting to Sales Invoice

Navigate to the quotation detail page. Click “Convert to Invoice” to create a sales invoice from your quotation. The quotation must have an Accepted status to be converted. You can only convert a quotation once. After conversion is complete, you will see a “View Sales Invoice” button on the quotation detail page that takes you to the created sales invoice.

#### Duplicating Quotations

You can duplicate a quotation from any status by clicking the “Duplicate” action. This creates an independent copy of the quotation, allowing you to quickly create similar quotations for other customers or situations without starting from scratch.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Showcased in 6 product screenshots and 5 documentation screenshots, Quotation blends list tables with rich Quotation Cards displaying Quotation #, Total, Customer, Issued/Due dates, Subtotal/Tax/Discount breakdown, Terms, Notes, and dynamically adapting status-specific action bars. The Quotation Detail page prominently surfaces revision numbers alongside comparison and conversion controls, with responsive/RTL updates delivered in v8.3.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Adding Quotation Items | `quotation-dash1.webp` | quotation | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash1.webp) |
| 2 | Viewing Your Quotations | `quotation-dash2.webp` | quotation | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash2.webp) |
| 3 | For Rejected Quotations | `quotation-dash3.webp` | quotation | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash3.webp) |
| 4 | Quotation Details Page | `quotation-dash4.webp` | quotation | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash4.webp) |
| 5 | Creating Quotation Revisions | `quotation-dash5.webp` | quotation | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/quotation-dash/quotation-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 April 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Quotation Add-on : Quotation Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Quotation Updated
- **v4.0** (April 26th 2024) [Added]: Add-on : Quotation Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Auto-Expiration Scheduler and Soft Stock Reservation

Automatically transition unaccepted Sent quotations past their Due/Expiry Date to an Expired status with optional reminder nudges, and support soft inventory reservation holds while high-value quotes await buyer sign-off.

### 6.2 [UX & UI] Interactive Customer Quote Portal with Optional Line Items

Provide a shareable web quote link where buyers can toggle optional add-on line items, adjust quantities within rep-defined bounds, e-sign approval directly, and trigger instant invoice conversion without manual rep status clicks.

### 6.3 [Security & Compliance] Discount-Threshold Margin Guardrails and Approval Routing

Enforce configurable floor-margin and maximum Discount % rules per role so quotations exceeding rep discount authority automatically route to a Sales Manager for approval before Send Quotation unlocks.

### 6.4 [Architecture & API] Unify Overlap Between Standalone Quotation Add-On and Sales CRM Quotes

Consolidate the standalone Quotation Add-On (QT-YYYY-MM-XXX with revisions) and the separate Quotes submodule inside the Sales Add-On onto a single canonical Quote aggregate so opportunities, revisions, and invoices never diverge.

### 6.5 [Master HRMS Integration] Resource-Rate Quoting and Sales Commission Attribution

Pull employee role billable rates from Master HRMS for professional-services quotes and propagate quotation creator/owner attribution onto converted Sales Invoices for accurate automated sales commission calculation.
