# Inventory — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Inventory |
| **Full Marketplace Title** | Inventory – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Inventory Management Software for Stock Control |
| **Slug / Product ID** | `inventory-dash-saas-add-on` (WP ID: `3776`) |
| **Primary Category** | e-Commerces (`e-commerces`) |
| **All Categories** | e-Commerces |
| **Catalog Popularity Rank** | #11 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 211 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/inventory-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/inventory-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Inventory |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1584 Words |

---

## 2. Core Add-On Function

The Inventory Add-On elevates WorkDo Dash SaaS's Product & Service module into a perpetual, multi-warehouse inventory valuation and Cost of Goods Sold (COGS) engine supporting FIFO, LIFO, and Weighted Average accounting methods. It automates cost-layer creation on purchase invoices, COGS deduction on sales invoices, multi-item stock adjustments with approval lifecycles, reorder-level alerts, and three executive valuation/movement reports.

### Primary Roles & Actors
- **Inventory & Warehouse Manager**
- **Cost & Inventory Accountant**
- **Procurement Buyer**
- **Sales & Fulfillment Coordinator**

### Key Functional Capabilities
- Conditional inventory-control fields injected into Product & Service -> Item creation covering Reorder Level, Maximum Level, Valuation Method (FIFO, LIFO, Weighted Average), Tracked toggle, and multi-image support
- Multi-item Inventory Adjustments supporting stock increases, decreases, and physical recounts per Warehouse with auto-calculated Adjusted Quantity, notes, and a three-stage Draft -> Approved -> Posted lifecycle
- Automated perpetual cost-layer engine creating purchase cost layers (date, qty, unit cost) on posted Purchase Invoices and consuming layers according to FIFO, LIFO, or Weighted Average on posted Sales Invoices
- Manage Stock Valuation Report with warehouse filtering, Total Value/Total Items KPIs, Valuation by Method distribution chart, and an automated Low Stock Items alert panel
- Manage COGS Report plotting Monthly COGS Trend line charts and ranking Top 10 Items by COGS across date ranges and warehouses for margin analysis
- Manage Stock Movement Report visualizing Purchase (IN) vs Sales (OUT) Movement by Type bar charts and Monthly Movement Trend line graphs

### Cross-Module Ecosystem Touchpoints
`Sales` · `Inventory` · `Invoice`

---

## 3. High-Level Add-On Flow

When the Inventory Add-On is activated, Product & Service -> Create Item unlocks inventory tracking fields where warehouse admins toggle Tracked inventory, assign Reorder Level and Maximum Level thresholds, and pick each item's Valuation Method (FIFO, LIFO, or Weighted Average). During ongoing trade, posting a Purchase Invoice automatically writes cost layers (purchase date, quantity, unit cost) and increases warehouse stock, while posting a Sales Invoice consumes those cost layers per the item's valuation method, writes COGS history records, and decrements stock. For shrinkage, damage, or physical stocktakes, managers log multi-line Inventory Adjustments (viewing Current Quantity vs auto-computed Adjusted Quantity) and progress them from Draft to Approved to Posted. Finance and operations leaders continuously monitor inventory health through the Stock Valuation (with Low Stock Alerts), COGS (Monthly Trend + Top 10 Cost Items), and Stock Movement (IN vs OUT trends) reports.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Per-Item Valuation Configuration | Admin enables Inventory Add-On and creates/edits an item in Product & Service | Reveals conditional inventory fields (Tracked, Reorder Level, Maximum Level, Valuation Method) and saves valuation parameters | Displays the item in the Inventory Items table (Product, SKU, Reorder Level, Max Level, Valuation Method, Tracked) |
| Purchase Cost Layer Creation | Procurement posts a Purchase Invoice containing tracked inventory items | Appends a dated cost layer with quantity and unit cost in the destination warehouse and recalculates weighted average if applicable | Increments available stock levels and updates Stock Valuation and Stock Movement (IN) ledgers automatically |
| Automated COGS & Stock Deduction | Sales posts a Sales Invoice containing tracked inventory items | Consumes oldest (FIFO), newest (LIFO), or blended (Weighted Average) cost layers, generates COGS history entries, and reduces warehouse stock | Updates COGS Report trends, Stock Movement (OUT) metrics, and triggers Low Stock Items alerts if balance falls below Reorder Level |
| Inventory Adjustment State Transition | Warehouse manager creates an Adjustment, enters adjustment quantities, and transitions status Draft -> Approved -> Posted | Displays live Current Quantity -> Adjusted Quantity preview and commits permanent stock/cost variance only upon Posted transition | Locks the adjustment with full audit notes and updates warehouse valuation and movement history |
| Multi-Warehouse Analytical Filtering | Accountant selects a specific Warehouse or All Warehouses plus Date Range on Valuation, COGS, or Movement reports and clicks Apply | Aggregates warehouse-scoped cost layers, COGS history, and IN/OUT transaction series | Refreshes Valuation by Method, Monthly COGS Trend, Top 10 Items by COGS, and Movement IN/OUT charts |


### Documented State Transitions
- Status from the dropdown
- Status from the dropdown (options include Draft, Approved, and Posted)

---

## 5. Changelog & Version History

- **Published:** 12 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Inventory Add-on : Inventory Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Inventory Add-on : Inventory Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Inventory Add-on : Inventory Updated |
| `v2.5` | September 8th 2023 | Added | Add-on : Inventory Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Reorder Purchase Requisitions and Inter-Warehouse Stock Transfers**
   Convert Low Stock Items alerts into one-click draft Purchase Orders (calculating replenish quantity up to Maximum Level) and add formal In-Transit Inter-Warehouse Stock Transfers preserving cost layers across locations.

2. **[Architecture & API] Batch/Lot Number, Serial Number, and Expiry Date Traceability**
   Extend FIFO/LIFO cost layers with Lot/Batch numbers, FEFO (First-Expired, First-Out) picking, and serial-number tracking for regulated food, pharma, and electronics supply chains.

3. **[Security & Compliance] Lock Valuation Method Changes Post-Transaction and Auto-Post COGS Journals**
   Prevent switching an item between FIFO/LIFO/Weighted Average mid-fiscal-year once cost layers exist (requiring formal accounting restatement), and automatically post COGS & Inventory Adjustment variance journals into Double Entry.

4. **[UX & UI] Barcode Cycle-Count Sheet Import and Negative-Stock Policy Controls**
   Allow mobile barcode scanning or CSV upload of physical cycle counts straight into Inventory Adjustments, with tenant-level controls to warn or hard-block Sales Invoices that would drive warehouse stock negative.

5. **[Master HRMS Integration] Employee Uniform, PPE, and Consumable Equipment Issuance Tracking**
   Enable Master HRMS onboarding and workplace safety modules to draw consumables (PPE kits, safety vests, onboarding welcome kits) from Inventory warehouses with automatic department expense allocation.
