# Equipment Rental — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Equipment Rental |
| **Full Marketplace Title** | Equipment Rental – Dash SaaS Add-On |
| **SEO Positioning Headline** | Equipment Rental Management Software for Plant Hire |
| **Slug / Product ID** | `equipment-rental-dash-saas-add-on` (WP ID: `24454`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #228 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 11 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 02 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/equipment-rental-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/equipment-rental-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=EquipmentRental |
| **Captured Media Assets** | 11 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 1807 Words |

---

## 2. Core Add-On Function

The Equipment Rental Add-On provides construction suppliers, event AV rental firms, and industrial tool yards with centralized multi-warehouse rental inventory control, multi-item booking valuation, payment approval, repair servicing, and lost-asset tracking inside WorkDo Dash SaaS. It prevents branch-level stock mix-ups by scoping booking equipment lookups strictly to selected warehouse inventories while automatically calculating rental durations and unit pricing from start/end dates. Integrated repair logs and lost-item resolution states (Found, Replaced, Written Off) protect high-value capital equipment throughout every rental cycle.

### Primary Roles & Actors
- **Rental Yard Operations Manager**
- **Warehouse Stock Coordinator**
- **Rental Counter / Booking Agent**
- **Equipment Maintenance Technician**
- **Accounts & Claims Reviewer**

### Key Functional Capabilities
- System Setup Master Catalog configuring Equipment Categories (Name, Description, Status) and Equipment Units (Name, Short Code)
- Equipment Master Registry tracking Rental Price, capital Equipment Valuation Price, Duration Type (Day or Hour), Category, Available/Unavailable status, and toggleable list/grid views
- Multi-Warehouse Inventory Management mapping exact equipment stock quantities per physical warehouse location with instant reassignment and quantity updates
- Warehouse-Scoped Multi-Item Rental Bookings gating Equipment selection until a Warehouse is chosen, auto-calculating Duration and Price/Unit from Start/End Dates, summing live bottom-right Total Amount, and tracking Pending -> Approved -> Returned lifecycles
- Auto-Populated Booking Payments Console tracking payments created from Manage Bookings with Approved and Rejected verification states
- Repair Servicing & Lost Equipment Loss-Prevention Modules linking Equipment and Warehouse to Issue descriptions, Repair Dates, Bank-Account-backed repair costs, Lost/Reported Dates, affected quantities, and resolution statuses (Found, Replaced, Written Off)

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup by defining Equipment Categories and short-coded Equipment Units, followed by registering rentable assets in Manage Equipments (specifying Rental Price, Equipment Price, Day/Hour Duration Type, and Available status) and distributing stock quantities across branches in Manage Inventories. Core commercial operations execute in Manage Bookings: agents choose a Customer and select a Warehouse first—dynamically unlocking only equipment stocked at that warehouse—add one or more equipment lines with Start/End Dates (auto-calculating Duration, Price/Unit, and running Booking Summary Total Amount), and advance orders from Pending to Approved and Returned. Payments logged on bookings flow automatically into Booking Payments for Approved/Rejected financial clearance. When rented assets return damaged or go missing, staff log repair issues, quantities, repair costs, and bank accounts in Manage Repairs or record missing quantities and Found/Replaced/Written Off outcomes in Lost Items.

```mermaid
flowchart TD
  A["Configure Categories, Units, Equipment & Warehouse Stock"] --> B["Create Warehouse-Gated Multi-Item Rental Booking"]
  B --> C["Auto-Compute Duration, Unit Price & Total Amount"]
  C --> D["Approve Booking & Verify Booking Payment"]
  D --> E["Process Item-Level Equipment Return"]
  E --> F{"Return Condition"}
  F -->|"Good"| G["Restock Warehouse Inventory"]
  F -->|"Damaged / Missing"| H["Log Manage Repairs or Lost Items Resolution"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Warehouse-Gated Equipment Selection | Booking agent selects a Warehouse in Manage Bookings before picking equipment lines | Queries Manage Inventories strictly for equipment with active stock records in the chosen warehouse | Unlocks the Equipment dropdown populated exclusively with location-available assets to prevent cross-branch overbooking |
| Dynamic Duration & Multi-Item Rental Valuation | Agent picks Equipment, Start Date, End Date, and Quantity (and clicks Add Item for additional lines) | Computes elapsed Day or Hour duration from date pickers, multiplies by Equipment Rental Price and Quantity, and aggregates line totals | Auto-populates Duration and Price/Unit inline and updates the bottom-right Booking Summary Total Amount in real time |
| Automated Payment Ledger Propagation | Agent records a payment from Manage Bookings and Accounts reviews it in Booking Payments | Auto-inserts linked payment entry (preventing manual orphan payment creation) and applies Approved or Rejected verification status | Updates Booking Payment status and synchronizes booking payment clearance across customer rental records |
| Warehouse-Linked Repair & Expense Tracking | Technician logs a damaged unit in Manage Repairs specifying Equipment, Warehouse, Issue, Repair Date, Quantity, Amount, and Bank Account | Records servicing event tied to branch inventory and financial bank account with Pending/In-Progress/Completed status | Exposes searchable repair queue filterable by Warehouse, Repair Status, and Payment Status |
| Lost Equipment Incident & Resolution Logging | Coordinator files a Lost Item entry with Equipment, Warehouse, Reported Date, Lost Date, Quantity, and Status | Captures missing asset counts and tracks claims resolution across Found, Replaced, or Written Off states | Displays lost asset register filterable by Warehouse, Status, and Lost Date Range for insurance and write-off follow-up |


---

## 5. Changelog & Version History

- **Published:** 02 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Equipment Rental Center Updated |
| `v6.5` | July 14th 2025 | Added | Add-on : Equipment Rental Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Date-Range Availability Calendar & Atomic Inventory Reservation Engine**
   Manage Bookings filters by current warehouse stock but does not compute overlapping future date-range reservations (e.g., 5 generators stocked, 4 booked May 10-15, leaving only 1 available for May 12-14). Add time-phased availability checks that automatically subtract active Approved bookings, units currently in Manage Repairs, and unresolved Lost Items before confirming a booking.

2. **[Workflow & Automation] Security Deposit Holds, Late-Return Overdue Fees & Damage-to-Invoice Billing**
   Manage Equipments already records Equipment Price (capital replacement value), yet bookings lack refundable security deposit holds, automated overdue daily penalties after End Date passes, and one-click conversion of customer-caused Repair or Lost Item charges into supplemental Dash SaaS Invoices.

3. **[UX & UI] Rental Operations Dashboard, Delivery/Pickup Manifests & Serialized Unit QR**
   Equipment Rental currently lacks a dedicated dashboard highlighting due-back-today returns, overdue rentals, and fleet utilization %. Add an executive Rental Dashboard, printable PDF Rental Contracts + Pickup/Return condition checklists, and optional individual serial-number QR scanning for high-value heavy machinery.

4. **[Security & Compliance] Customer ID/Insurance Verification & Digital Check-Out/Check-In Signatures**
   Require customer driver's license / certificate-of-insurance uploads on high-value bookings and capture timestamped pre-rental photos + customer signature upon dispatch and return to eliminate damage and Lost Item liability disputes.

5. **[Master HRMS Integration] Delivery Driver & Field Technician Dispatch Sync with HRMS Shifts**
   Connect Warehouse pickups, on-site equipment setups, and Manage Repairs technicians to Master HRMS shift schedules, forklift/heavy-equipment operator certifications, and field-service overtime tracking.
