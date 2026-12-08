# Consignment Management System — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Consignment Management System |
| **Full Marketplace Title** | Consignment Management System – Dash SaaS Add-On |
| **SEO Positioning Headline** | Consignment Inventory Management for Supplier Settlements |
| **Slug / Product ID** | `consignment-management-system-dash-saas-add-on` (WP ID: `9506`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #144 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 27 sales · 4.7/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 February 2024 |
| **Last Updated** | 26 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/consignment-management-system-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/consignment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ConsignmentManagement |
| **Captured Media Assets** | 11 Product Images · 9 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 1211 Words |

---

## 2. Core Add-On Function

The Consignment Management System Add-On enables wholesale, retail, and third-party distribution businesses to manage consigned inventory without transferring upfront ownership until goods sell. It unifies consigned product catalogs, commission-driven consignment batches, purchase and sales order conversions, shipment tracking, returns, quality inspections, contracts, and compliance logs inside WorkDo Dash SaaS. By automatically calculating subtotals, taxes, and percentage-based commissions across orders, it eliminates manual spreadsheet reconciliation between consignors, vendors, and buyers.

### Primary Roles & Actors
- **Consignment Operations Manager**
- **Inventory & Warehouse Coordinator**
- **Sales & Purchasing Officer**
- **Quality & Compliance Inspector**
- **External Consignor / Vendor**

### Key Functional Capabilities
- Consigned Item Catalog managing SKU, sale/purchase price, tax, category, unit, quantity, and weight attributes
- Multi-product Consignment Creation with repeater line items, auto-fetched pricing/tax defaults, and automatic commission percentage calculations
- Consignment-linked Purchase Order and Sales Order creation with one-click conversion into finalized purchases and customer invoices
- Shipment & Delivery Tracking linking carrier company, tracking numbers, shipping dates, estimated delivery dates, and Pending/Shipped/Delivered transitions
- Sales-Order-linked Return Handling capturing product quantities, return dates, reasons, and Pending/Approved/Rejected workflows
- Quality Control Inspections (Passed/Failed) alongside Customer Contract and Compliance (Compliant/Non-Compliant) registers

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Sales` · `Inventory` · `Contract`

---

## 3. High-Level Add-On Flow

Setup begins in Manage Items by defining consigned products with SKU, pricing, tax, unit, quantity, and weight, followed by creating formal consignor/customer agreements in Manage Contract. Core operations start in Manage Consignment where operators group products via a repeater form and assign a commission rate, then generate linked Purchase Orders (for vendors) and Sales Orders (for customers) whose line items auto-populate from the selected consignment. Downstream fulfillment flows through Manage Shipping for carrier tracking and Manage Quality Control for inspector sign-off, while post-sale exceptions route through Manage Return and regulatory checks through Manage Compliance. Cross-module outputs convert Purchase Orders into finalized Purchases and Sales Orders into Accounting Invoices while preserving source order references.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Consignment Batch Creation | Operator selects products in the Manage Consignment repeater and enters a Commission Rate (%) | Auto-fetches product Quantity, Price, and Tax (%) from Manage Items and computes line totals, aggregate Tax Amount, Commission, and Total Amount | Persists the consignment batch and displays computed Commission (%), Total Amount, Tax Amount, and Date in the Consignment table |
| Order Auto-Population & Conversion | Purchasing or Sales Officer selects a Consignment on a new Purchase Order or Sales Order and clicks Convert | Hydrates all associated consignment line items, applies tax and commission calculations, and transforms the draft order into a finalized Purchase or Invoice record | Generates a linked Accounting Purchase or Customer Invoice while retaining original and converted reference IDs in the order list |
| Shipment Status Progression | Warehouse Coordinator updates shipping record status across Pending, Shipped, or Delivered | Validates selected consignment linkage, tracking number, shipping date, and estimated delivery date before updating shipment state | Updates the shipment status badge in Manage Shipping and exposes searchable carrier tracking details |
| Return Authorization | Operations Manager selects a Sales Order in Manage Return and updates status to Pending, Approved, or Rejected | Auto-fetches products from the referenced Sales Order, validates return quantity and reason, and records status transition | Logs the return entry with Sale Order, Product Name, Quantity, Return Date, and approval status in the returns register |
| Quality & Compliance Recording | Inspector submits a Quality Control check (Passed/Failed) or Compliance record (Compliant/Non-Compliant) | Links auto-fetched consignment product or related entity metadata with inspector remarks, check/report dates, and pass/fail state | Displays searchable QC and Compliance rows with status badges for audit review and edit/delete management |


### Documented State Transitions
- Status from the options: Pending, Shipped, or Delivered
- Status from the options: Pending, Approved, or Rejected
- Status from the options: Passed or Failed
- Status from the options: Compliant or Non-Compliant

---

## 5. Changelog & Version History

- **Published:** 12 February 2024 | **Last Updated:** 26 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.7` | November 26th 2026 | Updated | Improved responsive UI & RTL in Consignment Management System Add-on : Consignment Management System Updated |
| `v3.5` | February 16th 2024 | Added | Add-on : Consignment Management System Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Consignor Settlement & Commission Payout Ledger**
   Consignment records currently calculate commission percentages per order without automatically generating net-of-commission vendor settlement statements when a Sales Order invoice is paid. Add an automated settlement engine that accrues payable balances to consignors upon invoice payment and deducts approved returns automatically.

2. **[Architecture & API] Real-Time Consigned vs. Owned Stock Reservation Lock**
   Prevent overselling consigned inventory across multiple Sales Orders by introducing atomic stock reservation counts per consignment batch and automatic stock restocking or quarantine write-offs when returns are marked Approved or QC inspections fail.

3. **[UX & UI] Unified Consignment Lifecycle Detail Drawer**
   Users must currently jump across nine separate tables (Consignment, PO, SO, Shipping, Return, QC, Compliance) to trace one consignment lot. Introduce a tabbed Consignment 360 detail screen showing linked orders, shipment timeline, inspection results, and remaining unsold units on one canvas.

4. **[Security & Compliance] Immutable Audit Trail for Commission & QC Overrides**
   Because unit prices, taxes, and commission percentages remain editable on consignment orders and QC/Compliance rows allow direct deletion, replace hard deletes with soft-delete archival and append immutable before/after audit logs for pricing and compliance edits.

5. **[Master HRMS Integration] Field Inspector & Sales Rep Commission Mapping**
   Bind Quality Control inspectors and Sales Order owners directly to Master HRMS employee profiles so consigned sales automatically credit internal sales-rep payroll incentives and QC workload balances against inspector shift rosters.
