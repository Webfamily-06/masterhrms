# Bakery Store — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Bakery Store |
| **Full Marketplace Title** | Bakery Store – Dash SaaS Add-On |
| **SEO Positioning Headline** | Bakery Management Software for Production and Retail Sales |
| **Slug / Product ID** | `bakery-store-dash-saas-add-on` (WP ID: `24680`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #276 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/bakery-store-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/bakery-store-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BakeryStore |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1147 Words |

---

## 2. Core Add-On Function

Streamlines daily retail bakery operations by consolidating categorized baked-goods product stock, customer order intake with multi-line discount calculation, bank-linked operating expense approvals, and structured product wastage logging. It provides small and medium bakeries with simple inventory visibility and spoilage reason tracking to curb perishable losses.

### Primary Roles & Actors
- **Bakery Owner / Store Manager**
- **Counter Sales Cashier**
- **Head Baker / Kitchen Coordinator**
- **Accounts & Expense Approver**

### Key Functional Capabilities
- Active/Inactive Category management (Manage Categories) that automatically excludes inactive categories from product creation and selection dropdowns
- Product Catalog & Stock registry (Manage Products) storing Product Name, Category, Unit Price, and real-time Stock quantity with category filtering
- Multi-item Customer Orders (Manage Orders) recording Order Date, Customer contact details, delivery/special notes, multi-line Product/Qty/Price/Discount items with auto-calculated totals, clickable Order Numbers, and Pending/Completed fulfillment tracking
- Approval-controlled Manage Expenses capturing Title, Amount, Date, Payment Method, linked Bank Account, list/grid views, Date Range filtering, and Draft-to-Approved verification workflow
- Dedicated Manage Wastage ledger recording discarded Product, Quantity, Date, and Wastage Reason to surface recurring spoilage, overproduction, or damage loss patterns
- Integration hooks with Core Account, Inventory, and Invoice modules for baseline financial continuity

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `Invoice`

---

## 3. High-Level Add-On Flow

Bakery managers activate product groups in Manage Categories (e.g., Breads, Cakes, Pastries) and register finished goods with prices and stock levels in Manage Products. Counter staff create customer orders in Manage Orders by entering customer and delivery details, adding multiple product lines with quantities and discounts (auto-calculating totals), and tracking fulfillment from Pending to Completed. Operational purchases (ingredients, packaging, utilities) are logged in Manage Expenses against bank accounts and progress from Draft to Approved. At day's end, kitchen staff log unsold or damaged perishables with specific causes in Manage Wastage to monitor recurring stock loss.

```mermaid
flowchart TD
  A["Activate Bakery Categories & Catalog Products with Stock"] --> B["Create Multi-Item Customer Order with Qty & Discounts"]
  B --> C["Auto-Calculate Order Total & Track Fulfillment (Pending to Completed)"]
  A --> D["Log Perishable Spoilage & Reason in Manage Wastage"]
  A --> E["Record Bakery Operating Expenses with Bank Account (Draft)"]
  E --> F["Manager Reviews & Approves Expense (Draft to Approved)"]
  C --> G["Reconcile Retail Revenue Against Expenses & Wastage"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Category Visibility Control | Admin toggles Active/Inactive switch on a category in Manage Categories | Updates category eligibility flag for catalog forms | Inactive categories are automatically omitted from Manage Products creation dropdowns while preserving historical records |
| Multi-Item Order Total Calculation | Cashier adds multiple bakery products with Qty, Price, and Discount inside Create Order | Computes per-line net amounts and aggregates order Grand Total automatically | Order saves with clickable Order Number in Pending state until marked Completed upon handover/delivery |
| Expense Verification Gate | Staff logs an expense linked to a Bank Account (Draft) and Manager approves it | Transitions expense state from Draft to Approved and binds verified cash outflow to the payment method/bank account | Expense updates in list/grid views filterable by Status and Expense Date Range |
| Spoilage & Loss Documentation | Baker selects a Product, Quantity, Date, and Reason in Manage Wastage | Appends timestamped shrinkage record linked to the bakery product ID | Wastage log displays searchable product loss history to highlight chronic over-baking or shelf-life issues |
| Inventory Filtering & Lookup | Store manager searches or filters Manage Products by Category | Queries live product catalog for matching stock and pricing entries | Displays current Price and Stock levels for quick daily bake-plan restocking checks |


---

## 5. Changelog & Version History

- **Published:** 11 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Bakery Store Center Updated |
| `v6.5` | July 14th 2025 | Added | Add-on : Bakery Store Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Auto-Deduct Stock on Order Completion & Wastage + Recipe BOM Production**
   Automatically decrement `Manage Products` stock when Orders move to Completed or Wastage is logged, and introduce Recipe Bills-of-Materials (flour, sugar, dairy raw ingredients -> finished daily bake batches) with batch shelf-life expiry timestamps and allergen tags.

2. **[UX & UI] Executive Bakery Margin Dashboard & Fast Counter Touch POS Mode**
   Add a Bakery Dashboard visualizing daily revenue vs. approved expenses vs. financial cost of wastage (shrinkage %), paired with a fast touch/barcode counter POS screen and custom-cake advance order calendar (capturing message inscriptions, flavor tiers, pickup slots, and deposits).

3. **[Architecture & API] Persistent Customer Registry & Online Pre-Order Storefront**
   Extract recurring customer data out of per-order free-text inputs into a dedicated Customer Directory with order history/loyalty points, and add a customer-facing pre-order storefront with Stripe/PayPal payment and automated pickup reminders.

4. **[Security & Compliance] FSSAI/FDA Food-Safety Batch Traceability & Audit-Safe Wastage Approval**
   Track ingredient supplier lot numbers and cold-storage temperature logs for food-safety recalls, and require manager sign-off (with photo proof) on high-value Manage Wastage entries to prevent internal inventory pilferage.

5. **[Master HRMS Integration] Early-Morning Baker Shift Rosters, Hygiene Certifications & Delivery Driver Sync**
   Link bakers, pastry decorators, cashiers, and delivery couriers to Master HRMS Employee schedules to manage pre-dawn shift differentials, track mandatory food-handler medical/hygiene certificate renewals, and compute overtime automatically.
