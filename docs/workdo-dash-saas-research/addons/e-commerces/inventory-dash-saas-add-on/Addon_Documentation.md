# Inventory — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/inventory-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Inventory – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage inventory, stock levels, and product records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/inventory-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Inventory |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1584 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Sales, Inventory, Invoice |
| **Detected UI Actions** | Create, Track, Approve |

---

## 2. End-to-End Functional Flow Explanation

When the Inventory Add-On is activated, Product & Service -> Create Item unlocks inventory tracking fields where warehouse admins toggle Tracked inventory, assign Reorder Level and Maximum Level thresholds, and pick each item's Valuation Method (FIFO, LIFO, or Weighted Average). During ongoing trade, posting a Purchase Invoice automatically writes cost layers (purchase date, quantity, unit cost) and increases warehouse stock, while posting a Sales Invoice consumes those cost layers per the item's valuation method, writes COGS history records, and decrements stock. For shrinkage, damage, or physical stocktakes, managers log multi-line Inventory Adjustments (viewing Current Quantity vs auto-computed Adjusted Quantity) and progress them from Draft to Approved to Posted. Finance and operations leaders continuously monitor inventory health through the Stock Valuation (with Low Stock Alerts), COGS (Monthly Trend + Top 10 Cost Items), and Stock Movement (IN vs OUT trends) reports.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Inventory Fields on Product and Service Items"] --> B["Set Reorder/Max Levels and FIFO/LIFO/Weighted Avg"]
  B --> C["Post Purchase Invoice to Create Cost Layers and Stock"]
  B --> D["Create Multi-Item Stock Adjustment Draft to Approved to Posted"]
  C --> E["Post Sales Invoice to Consume Layers and Record COGS"]
  D --> E
  E --> F["Trigger Low Stock Alerts Below Reorder Level"]
  E --> G["Analyze Stock Valuation, COGS and Movement Reports"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Per-Item Valuation Configuration | Admin enables Inventory Add-On and creates/edits an item in Product & Service | Reveals conditional inventory fields (Tracked, Reorder Level, Maximum Level, Valuation Method) and saves valuation parameters | Displays the item in the Inventory Items table (Product, SKU, Reorder Level, Max Level, Valuation Method, Tracked) |
| Purchase Cost Layer Creation | Procurement posts a Purchase Invoice containing tracked inventory items | Appends a dated cost layer with quantity and unit cost in the destination warehouse and recalculates weighted average if applicable | Increments available stock levels and updates Stock Valuation and Stock Movement (IN) ledgers automatically |
| Automated COGS & Stock Deduction | Sales posts a Sales Invoice containing tracked inventory items | Consumes oldest (FIFO), newest (LIFO), or blended (Weighted Average) cost layers, generates COGS history entries, and reduces warehouse stock | Updates COGS Report trends, Stock Movement (OUT) metrics, and triggers Low Stock Items alerts if balance falls below Reorder Level |
| Inventory Adjustment State Transition | Warehouse manager creates an Adjustment, enters adjustment quantities, and transitions status Draft -> Approved -> Posted | Displays live Current Quantity -> Adjusted Quantity preview and commits permanent stock/cost variance only upon Posted transition | Locks the adjustment with full audit notes and updates warehouse valuation and movement history |
| Multi-Warehouse Analytical Filtering | Accountant selects a specific Warehouse or All Warehouses plus Date Range on Valuation, COGS, or Movement reports and clicks Apply | Aggregates warehouse-scoped cost layers, COGS history, and IN/OUT transaction series | Refreshes Valuation by Method, Monthly COGS Trend, Top 10 Items by COGS, and Movement IN/OUT charts |


### Documented Data Table Schemas
- **Columns:** Product, SKU, Reorder Level, Maximum Level, Valuation Method, Tracked, and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown
- Status from the dropdown (options include Draft, Approved, and Posted)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Inventory Add-On allows businesses to efficiently manage their stock levels, track inventory movements, and calculate costs of goods sold (COGS) using various valuation methods like FIFO, LIFO, and Weighted Average. By enabling inventory tracking, users can set reorder and maximum stock levels, upload product images, and perform adjustments such as increases, decreases, or recounts. Detailed reports, including stock valuation, COGS, and stock movement, provide insights into inventory performance across different warehouses, helping users make informed decisions about stock management. With intuitive features like filtering, searching, and visual charts, businesses can streamline their inventory operations and maintain accurate, up-to-date records.

### How to Install the Add-On?

To Set Up the Inventory Add-On, you can follow this link: Setup Add-On.

### How to use the Inventory Add-On?


#### Inventory Items

- To access the inventory fields, navigate to the Product & Service Add-On from the main menu. Once there, select the Item page and click the Create Item button to open the item creation form.
- The inventory-related fields shown in the form are only visible when the Inventory Add-On is enabled. If the Inventory Add-On is not enabled, these fields will not appear in the form.
- In the form, you can upload a Product Image by clicking the Browse button and selecting an image file. For Additional Images, click the Browse button to select and upload multiple product images.
- Set your inventory levels by entering the Reorder Level (the minimum quantity that triggers reordering) and Maximum Level (the maximum quantity to maintain in stock).
- Choose your Valuation Method from the dropdown menu, which includes options for FIFO, LIFO, and Weighted Average.
- Enable the Track Inventory checkbox if you want to track this item in your inventory system, or leave it unchecked if tracking is not required.
- After filling in all the necessary information, click the Update button to save the item. Once the item is created and saved, it will appear as an entry in the Inventory Items section, where you can view and manage it.
- The list page displays all products in a table with columns for Product, SKU, Reorder Level, Maximum Level, Valuation Method, Tracked, and Actions.
- Use the search button to find the specific inventory record. Click the Filters button to access filtering options, including selecting Valuation Method from the dropdown (options include FIFO, LIFO, and Weighted Average) and choosing Tracked from the dropdown (options include Yes and No). Click the Apply button to filter the data or the Clear button to reset the filters.
- You can use the toggle between list view and grid view. Available actions: You can use the view to see the product details.

- **UI Screenshot:** `inventory-dash1.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash1.webp))

#### Inventory Adjustments

- To create a new adjustment, click the “Create” button at the top of the inventory adjustments page.
- Fill in the Adjustment Details section by selecting the Adjustment Date, choosing a Warehouse from the dropdown menu, and selecting the Adjustment Type from the dropdown (options include Increase, Decrease, and Recount). At the end, enter the reason.
- In the Adjustment Items section, select an Inventory Item from the dropdown menu. The Current Quantity field displays the existing stock level for the selected item.
- Enter the Quantity you are adjusting, and the system will automatically display the Adjusted Quantity based on your entry. At the end add the note.
- Click the Add Item button to include additional items in the same adjustment if needed.
- The list page displays all adjustments in a table with columns that include Adjustment Number, Date, Warehouse, Type, Status, and Actions. Use the search function to find the specific adjustments record.
- Click the Filters button to access filtering options, including selecting Type from the dropdown and choosing Status from the dropdown. Click the Apply button to filter the data or the Clear button to reset the filters.
- Click the Filters button to access filtering options, including selecting Type from the dropdown (options include Increase, Decrease, and Recount) and choosing Status from the dropdown (options include Draft, Approved, and Posted). Click the Apply button to filter the data or the Clear button to reset the filters.
- In the action column, you can use the action option like approve (clicking on this will make the status in Approved), view (clicking on this to see the inventory adjustment details), and delete (clicking on this to remove the existing data).
- After clicking the Approve option, the system displays the post action and hides the Approve option; clicking Post will update the stock levels in the system and change the status to Posted.
- When you post a sales invoice, the system automatically calculates Cost of Goods Sold (COGS) based on the selected valuation method, creates COGS history records, reduces available stock quantities, and updates inventory valuation accordingly.

- **UI Screenshot:** `inventory-dash2.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash2.webp))

#### Valuation Methods Explained:

- FIFO (First In, First Out) means the system uses the cost of the oldest stock first when calculating costs. For example, if you bought 10 items at $5 each in January and 10 items at $7 each in February, when you sell items in March, the system will use the $5 cost first. This method works well for businesses selling products that expire or get outdated quickly.
- LIFO (Last In, First Out) means the system uses the cost of the newest stock first when calculating costs. Using the same example above, when you sell items in March, the system will use the $7 cost first instead of $5. This method shows your current buying prices more accurately in your cost reports.
- Weighted Average means the system calculates the average cost of all your stock and uses that for cost calculation. In the example above, the system will use $6 (the average of $5 and $7) as the cost. This method is simpler and keeps your costs steady even when purchase prices change.

#### Automated Stock Valuation and COGS Handling

- When you post a purchase invoice, the system automatically creates cost layers for tracked inventory items, records the purchase date, quantity, and unit cost, updates available stock quantities, and maintains cost history for accurate valuation.
- When you post a sales invoice, the system calculates Cost of Goods Sold (COGS) based on your selected valuation method, creates COGS history records, reduces available stock quantities, and updates inventory valuation accordingly.

- **UI Screenshot:** `inventory-dash3.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash3.webp))

#### Stock Valuation Report

- On the Manage Stock Valuation Report page, you can view complete inventory valuation data across your warehouses. The page displays key metrics, including Total Value, Total Items, and Total Quantity in summary cards at the top.
- Use the Warehouse filter dropdown to select a specific warehouse or choose “All Warehouses” to view consolidated data. Click the Apply button to update the report or the Clear button to reset the filter.
- The Valuation by Method chart displays a visual breakdown of your inventory valuation methods, showing the distribution between FIFO, LIFO, and Weighted Average methods used across your inventory items.
- The Low Stock Items section alerts you to items that have fallen below their reorder level. When all items are above the reorder threshold, the section displays “No low stock items” with the message “All items are above reorder level.”
- The Valuation by Warehouse chart provides a bar graph showing the inventory value distributed across different warehouse locations, allowing you to compare stock values by location at a glance.

- **UI Screenshot:** `inventory-dash4.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash4.webp))

#### COGS Report

- On the Manage COGS Report page, you can analyze Cost of Goods Sold (COGS) data to gain profitability insights by product and track historical cost trends. The page displays key metrics, including Total COGS, Total Quantity Sold, and Avg Unit Cost in summary cards at the top.
- Use the Date Range filter to select a specific time period, and choose a Warehouse from the dropdown to filter by location or select “All Warehouses” for consolidated data. Click the Apply button to update the report or the Clear button to reset the filters.
- The Monthly COGS Trend chart displays a line graph showing your cost of goods sold over time, allowing you to track historical cost trends and identify patterns across months from January through December.
- The Top 10 Items by COGS section ranks your inventory items by their cost of goods sold, helping you identify which products have the highest costs and analyze profitability by product. When no data is available, the section displays “No data found.”
- The Recent COGS Transactions section shows the latest cost of goods sold transactions, providing visibility into recent inventory movements and their associated costs. When no transactions exist, the section displays “No COGS transactions.”

- **UI Screenshot:** `inventory-dash5.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash5.webp))

#### Stock Movement Report

- On the Manage Stock Movement Report page, you can track all inventory transactions and monitor increases, decreases, and current balances across your warehouses. The page displays key metrics, including Total In, Total Out, and Net Movement in summary cards at the top.
- Use the Date Range filter to select a specific time period, and choose a Warehouse from the dropdown to filter by location or select “All Warehouses” for consolidated data. Click the Apply button to update the report or the Clear button to reset the filters.
- The Movement by Type chart displays a bar graph comparing Purchase (IN) transactions against Sales (OUT) transactions, giving you a clear view of inventory inflow and outflow by transaction type.
- The Monthly Movement Trend chart shows a line graph tracking both “In” and “Out” movements over time, allowing you to identify patterns and trends in your inventory transactions across months from February through December.
- The Recent Movements section displays the latest inventory transactions, providing real-time visibility into stock changes. When no recent activity exists, the section displays “No recent movements.”

- **UI Screenshot:** `inventory-dash6.webp` — support ticket dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 7 product images and 6 documentation screenshots, Inventory combines transactional controls (conditional Product form fields and multi-line Draft/Approved/Posted adjustment screens) with three rich visual reporting dashboards featuring KPI summary cards, Warehouse/Date filter bars with Apply/Clear buttons, method-breakdown charts, IN-vs-OUT movement bars, Top-10 COGS rankings, and a dedicated Low Stock Items alert widget—updated across v7.9–v8.3 for responsive and RTL polish.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Inventory Items | `inventory-dash1.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash1.webp) |
| 2 | Inventory Adjustments | `inventory-dash2.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash2.webp) |
| 3 | Automated Stock Valuation and COGS Handling | `inventory-dash3.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash3.webp) |
| 4 | Stock Valuation Report | `inventory-dash4.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash4.webp) |
| 5 | COGS Report | `inventory-dash5.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash5.webp) |
| 6 | Stock Movement Report | `inventory-dash6.webp` | support ticket dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/inventory-dash/inventory-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Inventory Add-on : Inventory Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Inventory Add-on : Inventory Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Inventory Add-on : Inventory Updated
- **v2.5** (September 8th 2023) [Added]: Add-on : Inventory Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Reorder Purchase Requisitions and Inter-Warehouse Stock Transfers

Convert Low Stock Items alerts into one-click draft Purchase Orders (calculating replenish quantity up to Maximum Level) and add formal In-Transit Inter-Warehouse Stock Transfers preserving cost layers across locations.

### 6.2 [Architecture & API] Batch/Lot Number, Serial Number, and Expiry Date Traceability

Extend FIFO/LIFO cost layers with Lot/Batch numbers, FEFO (First-Expired, First-Out) picking, and serial-number tracking for regulated food, pharma, and electronics supply chains.

### 6.3 [Security & Compliance] Lock Valuation Method Changes Post-Transaction and Auto-Post COGS Journals

Prevent switching an item between FIFO/LIFO/Weighted Average mid-fiscal-year once cost layers exist (requiring formal accounting restatement), and automatically post COGS & Inventory Adjustment variance journals into Double Entry.

### 6.4 [UX & UI] Barcode Cycle-Count Sheet Import and Negative-Stock Policy Controls

Allow mobile barcode scanning or CSV upload of physical cycle counts straight into Inventory Adjustments, with tenant-level controls to warn or hard-block Sales Invoices that would drive warehouse stock negative.

### 6.5 [Master HRMS Integration] Employee Uniform, PPE, and Consumable Equipment Issuance Tracking

Enable Master HRMS onboarding and workplace safety modules to draw consumables (PPE kits, safety vests, onboarding welcome kits) from Inventory warehouses with automatic department expense allocation.
