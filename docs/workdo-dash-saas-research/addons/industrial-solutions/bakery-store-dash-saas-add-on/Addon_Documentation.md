# Bakery Store — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/bakery-store-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Bakery Store – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage bakery products, orders, and store operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/bakery-store-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BakeryStore |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1147 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Account, Inventory, Invoice |
| **Detected UI Actions** | Create, Search, View, Edit, Delete, Approve |

---

## 2. End-to-End Functional Flow Explanation

Bakery managers activate product groups in Manage Categories (e.g., Breads, Cakes, Pastries) and register finished goods with prices and stock levels in Manage Products. Counter staff create customer orders in Manage Orders by entering customer and delivery details, adding multiple product lines with quantities and discounts (auto-calculating totals), and tracking fulfillment from Pending to Completed. Operational purchases (ingredients, packaging, utilities) are logged in Manage Expenses against bank accounts and progress from Draft to Approved. At day's end, kitchen staff log unsold or damaged perishables with specific causes in Manage Wastage to monitor recurring stock loss.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Bakery Categories & Catalog Products with Stock"] --> B["Create Multi-Item Customer Order with Qty & Discounts"]
  B --> C["Auto-Calculate Order Total & Track Fulfillment (Pending to Completed)"]
  A --> D["Log Perishable Spoilage & Reason in Manage Wastage"]
  A --> E["Record Bakery Operating Expenses with Bank Account (Draft)"]
  E --> F["Manager Reviews & Approves Expense (Draft to Approved)"]
  C --> G["Reconcile Retail Revenue Against Expenses & Wastage"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Category Visibility Control | Admin toggles Active/Inactive switch on a category in Manage Categories | Updates category eligibility flag for catalog forms | Inactive categories are automatically omitted from Manage Products creation dropdowns while preserving historical records |
| Multi-Item Order Total Calculation | Cashier adds multiple bakery products with Qty, Price, and Discount inside Create Order | Computes per-line net amounts and aggregates order Grand Total automatically | Order saves with clickable Order Number in Pending state until marked Completed upon handover/delivery |
| Expense Verification Gate | Staff logs an expense linked to a Bank Account (Draft) and Manager approves it | Transitions expense state from Draft to Approved and binds verified cash outflow to the payment method/bank account | Expense updates in list/grid views filterable by Status and Expense Date Range |
| Spoilage & Loss Documentation | Baker selects a Product, Quantity, Date, and Reason in Manage Wastage | Appends timestamped shrinkage record linked to the bakery product ID | Wastage log displays searchable product loss history to highlight chronic over-baking or shelf-life issues |
| Inventory Filtering & Lookup | Store manager searches or filters Manage Products by Category | Queries live product catalog for matching stock and pricing entries | Displays current Price and Stock levels for quick daily bake-plan restocking checks |


### Documented Data Table Schemas
- **Columns:** Name, Category, Price, and Stock
- **Columns:** Order Number, Order Date, Customer, Total, and Status
- **Columns:** Title, Date, Amount, Payment Method, and Status
- **Columns:** Product, Quantity, Date, and Reason
- **Columns:** Name and Status


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Bakery Store Add-On is a comprehensive tool designed to simplify and organize bakery operations, covering products, orders, expenses, wastage, and categories. It enables users to manage records efficiently, track inventory, monitor order status, calculate totals, and document important details such as customer information, payments, and reasons for wastage. Advanced search, filtering, and pagination features make it easy to locate specific records, while status indicators provide a clear overview of progress for orders, expenses, and categories, ensuring smooth and well-structured business management.

### How to Install the Add-On?

To Set Up the Bakery Store Add-On, you can follow this link: Setup Add-On.

### How to Use the Bakery Store Add-On?


#### Manage Products

- To add a new product record, click the “Create” button on the Manage Products page. In the form that opens, enter the Product Name and select the Category from the dropdown (populated from the categories section). Enter the Price and Quantity in their respective fields, then provide an optional Description in the text area. Click Create to save the record, or Cancel to discard it.
- The list page displays all product records in a table with columns for Name, Category, Price, and Stock.
- Use the Search bar to find specific products by name. Apply filters using the Category dropdown to narrow down results. Click Apply to activate the filter or Clear to remove it. Use the pagination control to adjust how many records are displayed per page.
- In the Actions column, select the View to inspect the full details of a product record, the Edit to modify an existing record, and the Delete to permanently remove the product from the system.

- **UI Screenshot:** `Bakery-Store-dash1.webp` — Bakery Store ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash1.webp))

#### Manage Orders

- To add a new order record, click the “Create” button on the Manage Orders page. In the form that opens, enter the Order Date, Customer Name, Contact No, and Email under the Order Details section. Provide the Address, select the Bank Account from the dropdown, and enter any Extra Charge if applicable. Fill in the Prescription Details and Special Notes in their respective text areas.
- Under the Order Items section, select a Product from the dropdown, then enter the Qty, Price, and Discount for each line item. The Total is calculated automatically per item and reflected in the Order Summary, which displays the Subtotal, Discount, and overall Total. Click ” Add Item” to include additional products in the order. Click Create to save the record, or Cancel to discard it.
- The list page displays all order records in a table with columns for Order Number, Order Date, Customer, Total, and Status. The Order Number is displayed as a clickable link for quick access to the full order details.
- The Status field reflects the current state of the order. It can be one of two values: Pending (the order has been placed and is awaiting fulfillment) or Completed (the order has been successfully processed and fulfilled).
- Use the Search bar to find specific orders by name. Apply filters using the Status dropdown and the Date Range picker to narrow down results. Click Apply to activate the filters or Clear to remove them. Use the pagination control to adjust how many records are displayed per page. The page also allows you to toggle between list view and grid view.
- In the Actions column, select the Post Order to mark a pending order as posted, the Invoice to generate an invoice for the order, the View to inspect the full details of an order record, the Edit to modify an existing record, and the Delete to permanently remove the order from the system. Note that the Post Order action is available only for Completed orders, while the Invoice, Edit, and Delete actions are available only for Pending orders.

- **UI Screenshot:** `Bakery-Store-dash2.webp` — Bakery Store ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash2.webp))

#### Manage Expenses

- To add a new expense record, click the “Create” button on the Manage Expenses page. In the form that opens, enter the Title and Amount, then select the Expense Date using the date picker. Enter the Payment Method and select the Bank Account from the dropdown. Provide an optional Description in the text area. Click Create to save the record, or Cancel to discard it.
- The list page displays all expense records in a table with columns for Title, Date, Amount, Payment Method, and Status. The page also allows you to toggle between list view and grid view.
- The Status field reflects the current state of the expense. It can be one of two values: Draft (the expense has been recorded but is pending approval) or Approved (the expense has been reviewed and confirmed).
- Use the Search bar to find specific expenses by title. Apply filters using the Status dropdown and the Expense Date Range picker to narrow down results. Click Apply to activate the filters or Clear to remove them. Use the pagination control to adjust how many records are displayed per page.
- In the Actions column, select Approve to approve a draft expense, View to inspect the full details of an expense record, Edit to modify an existing record, and Delete to permanently remove the expense from the system. Note that the Approve, Edit, and Delete actions are available only for Draft expenses, while Approved expenses display only the View action.

- **UI Screenshot:** `Bakery-Store-dash3.webp` — Bakery Store ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash3.webp))

#### Manage Wastage

- To add a new wastage record, click the “Create” button on the Manage Wastage page. In the form that opens, select the Product from the dropdown (comes from the Product section), enter the Quantity, and choose the Date using the date picker. Provide a reason in the textarea to document the cause of the wastage. Click Create to save the record, or Cancel to discard it.
- The list page displays all wastage records in a table with columns for Product, Quantity, Date, and Reason.
- Use the Search bar to find specific wastage records by product name. Use the pagination control to adjust how many records are displayed per page.
- In the Actions column, select Edit to modify an existing record, and Delete to permanently remove the wastage entry from the system.

- **UI Screenshot:** `Bakery-Store-dash4.webp` — Bakery Store ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash4.webp))

#### Manage Categories

- To add a new category record, click the “Create” button on the Manage Categories page. In the form that opens, enter the Category Name and toggle the Active switch to set the category’s initial status. Click Create to save the record, or Cancel to discard it.
- The list page displays all category records in a table with columns for Name and Status. The Status field reflects the current state of the category. It can be one of two values: Active (the category is enabled and available for use across the system) or Inactive (the category is disabled and will not appear in category selections).
- Use the Search bar to find specific categories by name. Use the pagination control to adjust how many records are displayed per page.
- In the Actions column, select Edit to modify an existing record, and Delete to permanently remove the category from the system

- **UI Screenshot:** `Bakery-Store-dash5.webp` — Bakery Store ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Across 7 product and 5 documentation screenshots, Bakery Store is a minimalist 5-table back-office add-on (Products, Orders, Expenses, Wastage, Categories) with list/grid toggling on Expenses and clickable Order Numbers, notably lacking a dedicated Bakery Dashboard, customer master directory, or touch-friendly retail POS screen.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Products | `Bakery-Store-dash1.webp` | Bakery Store | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash1.webp) |
| 2 | Manage Orders | `Bakery-Store-dash2.webp` | Bakery Store | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash2.webp) |
| 3 | Manage Expenses | `Bakery-Store-dash3.webp` | Bakery Store | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash3.webp) |
| 4 | Manage Wastage | `Bakery-Store-dash4.webp` | Bakery Store | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash4.webp) |
| 5 | Manage Categories | `Bakery-Store-dash5.webp` | Bakery Store | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/bakery-store-dash/Bakery-Store-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Bakery Store Center Updated
- **v6.5** (July 14th 2025) [Added]: Add-on : Bakery Store Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Auto-Deduct Stock on Order Completion & Wastage + Recipe BOM Production

Automatically decrement `Manage Products` stock when Orders move to Completed or Wastage is logged, and introduce Recipe Bills-of-Materials (flour, sugar, dairy raw ingredients -> finished daily bake batches) with batch shelf-life expiry timestamps and allergen tags.

### 6.2 [UX & UI] Executive Bakery Margin Dashboard & Fast Counter Touch POS Mode

Add a Bakery Dashboard visualizing daily revenue vs. approved expenses vs. financial cost of wastage (shrinkage %), paired with a fast touch/barcode counter POS screen and custom-cake advance order calendar (capturing message inscriptions, flavor tiers, pickup slots, and deposits).

### 6.3 [Architecture & API] Persistent Customer Registry & Online Pre-Order Storefront

Extract recurring customer data out of per-order free-text inputs into a dedicated Customer Directory with order history/loyalty points, and add a customer-facing pre-order storefront with Stripe/PayPal payment and automated pickup reminders.

### 6.4 [Security & Compliance] FSSAI/FDA Food-Safety Batch Traceability & Audit-Safe Wastage Approval

Track ingredient supplier lot numbers and cold-storage temperature logs for food-safety recalls, and require manager sign-off (with photo proof) on high-value Manage Wastage entries to prevent internal inventory pilferage.

### 6.5 [Master HRMS Integration] Early-Morning Baker Shift Rosters, Hygiene Certifications & Delivery Driver Sync

Link bakers, pastry decorators, cashiers, and delivery couriers to Master HRMS Employee schedules to manage pre-dawn shift differentials, track mandatory food-handler medical/hygiene certificate renewals, and compute overtime automatically.
