# Vehicle Trade — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Vehicle Trade |
| **Full Marketplace Title** | Vehicle Trade – Dash SaaS Add-On |
| **SEO Positioning Headline** | Vehicle Trading Management Software for Dealer Margins |
| **Slug / Product ID** | `vehicle-trade-dash-saas-add-on` (WP ID: `21253`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #234 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 10 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 20 March 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/vehicle-trade-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/vehicle-trade-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VehicleTrade |
| **Captured Media Assets** | 9 Product Images · 17 Documentation Screenshots |
| **Documentation Depth** | 19 Sections · 2735 Words |

---

## 2. Core Add-On Function

Centralizes used and new vehicle dealership trading operations by uniting vehicle inventory cataloging, buyer/seller party registries, buy-sell trade margin and dealer commission tracking, and payment approval workflows. It also maintains full vehicle provenance across service histories, physical condition ratings, ownership/accident histories, insurance policies, inspections, and evaluation reports so dealers can price stock accurately and verify compliance before closing deals.

### Primary Roles & Actors
- **Dealership Owner / Trade Administrator**
- **Vehicle Acquisition & Sales Executive**
- **Vehicle Inspector / Service Coordinator**
- **Accounts & Payment Approver**
- **Buyer / Seller Party (External Counterparty)**

### Key Functional Capabilities
- Real-time Vehicle Trade Dashboard featuring four KPI summary cards, 7-day Daily Trades line chart, Recent Trades feed, and Top Performing Vehicles revenue rankings
- Comprehensive vehicle inventory profiles capturing VIN, license plate, make, model, year, mileage, pricing, fuel/transmission/vehicle taxonomy, availability status, and attached compliance documents
- Structured Party registry and Trade ledger that links Seller, Buyer, and Vehicle while automatically calculating dealer commission from purchase price versus sale price
- Multi-method Trade Payment management (Cash, UPI, Bank Transfer) with reference numbers, bank account mapping, and a Pending-to-Approved/Rejected verification workflow
- 360-degree Vehicle Provenance modules covering Service Histories (with next service due dates), Technical Specifications, Exterior/Interior/Mechanical/Tire Condition ratings, Previous Ownership/Accident/Modification Histories, and Insurance Policy tracking
- Formal Vehicle Inspection logging (1-10 overall rating, inspection cost, findings, repair recommendations) alongside customizable structured Evaluation Reports

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup` · `Deal`

---

## 3. High-Level Add-On Flow

Administrators first populate reference tables under System Setup (Vehicle Types, Fuel Types, Transmission Types) and register vehicles with VINs, technical specifications, condition ratings, service/insurance/ownership histories, and formal inspection reports. Sales staff register buyer and seller counterparties under Manage Party, then execute deals in Manage Trades by linking a vehicle, seller, buyer, purchase price, sale price, and dealer commission. Buyer and seller settlements are logged under Trade Payments with payment mode and bank reference details, passing through a Pending review stage before finance Approves or Rejects them, updating dashboard revenue trends, top-performing vehicle rankings, and Deal/Account visibility.

```mermaid
flowchart TD
  A["System Setup: Vehicle, Fuel, Transmission Types"] --> B["Register Vehicle Profile, VIN & Specs"]
  B --> C["Record History, Insurance, Condition & Inspection"]
  C --> D["Register Seller & Buyer Parties"]
  D --> E["Create Vehicle Trade & Calculate Dealer Commission"]
  E --> F["Log Buyer/Seller Trade Payments (Cash, UPI, Bank)"]
  F --> G{"Finance Approval Gate"}
  G -->|"Approve"| H["Confirm Settlement & Update Trade Dashboard KPIs"]
  G -->|"Reject"| F
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| System Reference Configuration | Admin creates a Vehicle Type, Fuel Type, or Transmission Type and sets status to Active | Persists taxonomy entry and marks it eligible for inventory dropdown bindings | New active reference option immediately populates dropdown selectors in the Manage Vehicles registration form |
| Vehicle Intake & Documentation | Dealer submits Manage Vehicles form with VIN, license plate, mileage, price, and attachments | Validates required vehicle attributes and links vehicle ID to auxiliary provenance tables | Vehicle appears in inventory grid/list view and becomes selectable in Trades, Inspections, Conditions, and Histories dropdowns |
| Trade Execution | Sales executive creates a trade selecting Vehicle, Seller, Buyer, Purchase Price, and Sale Price | Links counterparty records to vehicle stock, computes dealer margin/commission, and assigns Transaction ID | Trade row renders in Manage Trades with Pending payment status and updates the 7-day Daily Trades chart |
| Payment Verification | Finance approver clicks Approve or Reject on a Pending row in Trade Payments | Validates bank reference/payment method record and transitions payment status state machine | Status badge changes from Pending to Approved or Rejected, updating overall trade payment reconciliation and monthly revenue metrics |
| Inspection & Service Compliance | Inspector logs a 1-10 rating with repair notes or service coordinator records a maintenance visit with Next Service Due | Appends chronological inspection or service entry linked to the vehicle profile | Records become filterable by Vehicle and Date Range in Manage Inspections and Service Histories for buyer transparency |


### Documented State Transitions
- status from the dropdown menu (active or inactive)
- status from the dropdown menu as Active or Inactive
- Status from the dropdown menu, then click the Apply button to filter the data or the Clear button to reset it

---

## 5. Changelog & Version History

- **Published:** 20 March 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Vehicle Trade Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Vehicle Trade Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Unified Tabbed Vehicle 360 Dossier**
   Consolidate Specifications, Conditions, Service Histories, Ownership Histories, Insurance, Inspections, and Reports into a single tabbed Vehicle Profile workspace instead of seven separate sidebar CRUD lists requiring repeated vehicle dropdown selection.

2. **[Workflow & Automation] Automated Inventory Locking & Trade State Machine**
   Automatically transition a vehicle's availability status from Active to Reserved upon Trade creation and Sold upon full Payment Approval, preventing double-selling the same VIN across concurrent trades.

3. **[Architecture & API] VIN Decoder & Automated Accounting Journal Posting**
   Integrate external VIN-decoding APIs (NHTSA/Carfax-style) to pre-fill make, model, engine specs, and accident checks, and auto-post approved buyer receipts, seller payouts, and dealer margin commissions directly into the core Account double-entry ledger.

4. **[Security & Compliance] Automated Insurance/Service Expiry Alerts & Immutable Trade Audit Trail**
   Replace destructive Delete actions on trades, inspections, and insurance histories with soft-archive audit logs, and run scheduled alerts before insurance policy End Dates or Next Service Due dates lapse.

5. **[Master HRMS Integration] Dealer Sales Rep Commission & Inspector Payroll Sync**
   Link every Trade and Inspection record to an HRMS Employee ID so approved dealer commissions and per-vehicle inspection bonuses flow directly into Master HRMS Payroll variable pay cycles.
