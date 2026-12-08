# Warranty — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/warranty-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Warranty – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage product warranties, claims, and coverage records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/warranty-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Warranty |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 943 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, Sales, Invoice |
| **Detected UI Actions** | Create, Approve, View, Edit, Delete, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Product & Service > Manage Items, where catalog managers create or edit Product/Part items, switch 'Warranty Active' ON, pick Warranty Type (Days, Months, or Years), and specify duration. During core sales operations, posting a Sales Invoice containing any warranty-enabled item automatically creates a tracked Active warranty entry in Manage Warranties (while admins can also register warranties manually by selecting a warranty-enabled Product, Warehouse, Quantity, and Customer). If a customer returns goods via a Sales Return against that invoice, completing the two-step 'Approve' -> 'Complete Return' sequence immediately adjusts covered quantities on the warranty—flipping status to 'Partial Void' on partial returns or 'Voided' on full returns—while elapsed expiry dates automatically transition records to 'Expired'. When a covered defect occurs, service staff initiate a claim directly from the warranty record specifying claim date, quantity, problem description, Repair Cost, and Customer Charge; approvers filter and adjudicate requests in Manage Warranty Claims through Pending -> Approved/Rejected -> Completed.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Warranty Toggle & Set Days/Months/Years on Product/Part"] --> B["Post Sales Invoice with Warranty-Enabled Product"]
  B --> C["Auto-Create Active Warranty Record Linked to Customer & Expiry"]
  C --> D{"Sales Return Completed or Expiry Passed?"}
  D -->|"Partial/Full Return Completed"| E["Recalculate Covered Qty & Set Partial Void or Voided"]
  D -->|"Expiry Date Elapsed"| F["Auto-Transition Warranty Status to Expired"]
  D -->|"Still Active"| G["Raise Warranty Claim with Problem, Repair Cost & Customer Charge"]
  G --> H["Adjudicate Claim: Approve/Reject then Complete Resolution"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Sales Invoice Post Auto-Registration | Billing clerk posts a Sales Invoice containing mixed warranty-enabled and non-warranty line items | Filters invoice lines where `warranty_active == true`, calculates `expiry_date = purchase_date + duration(Days/Months/Years)`, and creates warranty records linked to customer, warehouse, and quantity | Automatically populates Manage Warranties with clickable Warranty IDs in Active status for covered products while skipping non-warranty items |
| Two-Step Sales Return Warranty Sync | Staff creates a Sales Return reducing quantity, clicks 'Approve', and then clicks the newly revealed 'Complete Return' button | Deducts returned quantity from the linked warranty's covered balance; transitions status to Partial Void if partial quantity remains or Voided if zero remains | Immediately reflects updated quantity and Partial Void / Voided badge inside Manage Warranties |
| Automated Expiry Evaluation & Filtering | Warranty Expiry Date passes or admin filters Manage Warranties by status/product | Compares current date against Expiry Date to mark overdue records as Expired and executes filtered table queries | Displays accurate Active, Partial Void, Expired, or Voided status badges across the 7-column warranty table |
| Claim Creation & Cost Allocation | Service coordinator raises a claim from an Active warranty specifying claimed Quantity, date, problem description, Repair Cost, and Customer Charge | Validates claim quantity against remaining active warranty coverage and initializes claim status as Pending | Creates a numbered Claim entry in Manage Warranty Claims showing Repair Cost vs Customer Charge and exposes Approve/Reject actions |
| Claim Approval & Resolution | Approver clicks Approve (or Reject) and subsequently Complete on a Pending warranty claim | Transitions claim status across Pending -> Approved -> Completed (or Rejected) and records resolution state | Updates the claim status badge and locks decision actions for complete service transparency |


### Documented Data Table Schemas
- **Columns:** Warranty ID (a clickable link to each ID number), Product, Customer, Duration, Purchase Date, Expiry Date, and Status


### Documented Lifecycle & Status Transitions
- status from the dropdown (all status, Active, Partial Void, Expired, Voided)
- Status from the dropdown to filter by claim status (pending, completed, approved, rejected)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Warranty Add-On helps businesses track and manage product warranties. Users can set warranty details during product creation, and sales or returns automatically update warranty records. The Manage Warranties section displays warranty status and allows for easy searching and filtering. Warranty claims can be created, processed, and updated through the Manage Warranty Claims section, where claims can be approved, rejected, or edited. This tool simplifies warranty management, ensuring accurate tracking and efficient customer service.

### How to Install the Add-On?

To Set Up the Warranty Add-On, you can follow this link: Setup Add-On.

### How to Use the Warranty Add-On?


#### Product & Service

- In the manage item section, when you click the “Create” button to add a new item at that time you need to select the item type from the dropdown (product, part). According to your selection, you’ll get to see the warranty information section.
- In the warranty information section, first switch to enable the “Warranty Active” toggle button. Then select the Warranty Type from the dropdown menu (Days, Months, Years). Next, enter the Warranty Duration and Warranty Terms.

- **UI Screenshot:** `warranty-dash1.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash1.webp))

#### Sales invoice

- When you create a sales invoice and select a product that has warranty enabled, and then post the invoice, a warranty entry will automatically be created in the Manage Warranties section. However, if you select a product that does not have a warranty enabled and post the invoice, no warranty entry will be created.
- When you create a sales return from an invoice and change the quantity being returned, you will see the updated quantity and status on the list page. To confirm the return, click the “Approve” button in the Action column.
- After clicking the “Approve” button, the “Complete Return” button will become visible. When you click the “Complete Return” button, the quantity changes you made in the sales return will automatically appear in the Warranty section, and the warranty claim quantity will be updated accordingly.

- **UI Screenshot:** `warranty-dash2.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash2.webp))

#### Manage Warranties

- To add a new warranty, click the “Create” button at the top of the manage warranties page. Select the product from the drop-down (comes from the item in the product base). Note: Only products that have an active warranty will show up in this list.
- Select the warehouse from the dropdown (which comes from the base), enter the Quantity numbers, and select the Customer name from the dropdown (comes from the user in the base). Note: Only users with a client role will appear in this list. Set the Purchase Date, and the expiry date will show automatically based on the warranty duration you set in the item section.
- The list page shows all warranty records in a table with these columns including Warranty ID (a clickable link to each ID number), Product, Customer, Duration, Purchase Date, Expiry Date, and Status.
- “The status column displays different statuses based on the warranty condition: by default, it shows ‘Active’ when the warranty is valid, changes to ‘Partial Void’ when half the quantity is returned via sales return, updates to ‘Voided’ when all quantities are returned via sales return, and shows ‘Expired’ when the warranty expiry date has passed.
- Use the search bar to find the specific warranties in the list. And apply the filter, select product from the dropdown (comes from the product in base), choose customer from the dropdown (comes from the customer in base), select status from the dropdown (all status, Active, Partial Void, Expired, Voided). Click apply to activate the filter or clear to remove it.
- In the Actions column, you will see the “claim” button to create a warranty claim. Fill in the required details like set claim date, select bank account details from the drop-down (which comes from the base), add claim quantities, add repair cost, customer charge amount, or write product issue, and Charge Reason.
- When you click the “Create Claim” button in the Action column, you can create claims based on the available quantity. Once you have created claims for all available quantities, the claim button will be removed from that warranty record. The created claim data will automatically appear in the Manage Warranty Claim section.
- You will also see the View action to see the full warranty details, the Edit button to modify the warranty record, and the Delete button to remove that information permanently.

- **UI Screenshot:** `warranty-dash3.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash3.webp))

- **UI Screenshot:** `warranty-dash4.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash4.webp))

#### Manage Warranty Claims

- The Manage Warranty Claims page displays all warranty claim requests.
- The list page displays all warranty claims in a table with columns, including Claim (claim number), Product, Customer, Quantity, Status, Repair Cost, Customer Charge, and Actions.
- Use the search bar to find specific claims. Click the Filters button to open the filter section. Select Product from the dropdown (comes from the item in the product base), choose Customer from the dropdown (comes from the customer in base), and select Status from the dropdown to filter by claim status (pending, completed, approved, rejected). Click Apply to filter results or Clear to reset all filters.
- In the Actions column, you will find several actions, including Approve, Reject, Complete, Edit, View, and Delete.
- When you click the “Approve” button, a form will open where you need to set the Solution Date and write the Product Solution explaining how the issue was fixed. After clicking approve, the status will change from “Pending” to “Approved” on the list page, and the Approve action will be replaced with a “Completed” button in the Action column.
- Click the Completed button to change the status to “Completed”. When you click the “Reject” button, the status will change to “Rejected”. Using the “Edit”, you can update your claim data. Click the “View” button to see complete claim details. Use the “Delete” button to remove the claim data permanently.

- **UI Screenshot:** `warranty-dash5.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash5.webp))

- **UI Screenshot:** `warranty-dash6.webp` — warranty Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** With 7 product images and 6 doc screenshots, Warranty embeds seamlessly into existing Product & Service and Sales Invoice/Return screens while contributing two clean operational workspaces: Manage Warranties (clickable Warranty ID links, duration/expiry dates, color-coded Active/Partial Void/Expired/Voided badges) and Manage Warranty Claims (8-column table contrasting Repair Cost against Customer Charge with product/status filter bar and inline Approve/Reject/Complete buttons).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Product & Service | `warranty-dash1.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash1.webp) |
| 2 | Sales invoice | `warranty-dash2.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash2.webp) |
| 3 | Manage Warranties | `warranty-dash3.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash3.webp) |
| 4 | Manage Warranties | `warranty-dash4.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash4.webp) |
| 5 | Manage Warranty Claims | `warranty-dash5.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash5.webp) |
| 6 | Manage Warranty Claims | `warranty-dash6.webp` | warranty Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/warranty-dash/warranty-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 30 April 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.3** (May 14th 2025) [Added]: Add-on : Warranty Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Serial Number / IMEI / Batch Tracking Instead of Bulk Quantity-Only Warranties

Tracking warranties solely by aggregate line-item Quantity (causing 'Partial Void' when half are returned) cannot distinguish which physical unit failed or detect fraudulent claims on non-sold serials. Add per-unit Serial Number / IMEI capture at Sales Invoice dispatch and Sales Return receipt so every physical item carries an individually verifiable warranty certificate.

### 6.2 [Workflow & Automation] Auto-Generate Customer Charge Invoices, Repair Work Orders & Expiry Renewal Offers

Manage Warranty Claims captures `Repair Cost` and `Customer Charge`, yet does not automatically post a Sales Invoice for the Customer Charge, post an Expense/COGS journal for the Repair Cost, or spawn a Machine/Repair Management work order. Wire approved claims to Accounting and Repair modules, and trigger Reminder alerts 30 days before expiry to upsell extended warranties.

### 6.3 [UX & UI] Provide Self-Service Customer Warranty Lookup & Claim Submission Portal

Currently only internal staff can register warranties and log claims. Expose a branded customer portal (lookup by Invoice Number + Serial/Warranty ID) where buyers can verify expiry status, upload defect photos, and submit claims directly into the Pending queue.

### 6.4 [Master HRMS Integration] Track Corporate IT Asset & Employee Equipment Warranties Against Assigned Staff

In Master HRMS, mirror this warranty & claim ledger on internal IT/Company Assets assigned to employees (laptops, phones, field equipment)—automatically surfacing vendor warranty expiry before scheduling repairs and tracking employee damage charges vs vendor-covered warranty replacements during onboarding and offboarding clearances.
