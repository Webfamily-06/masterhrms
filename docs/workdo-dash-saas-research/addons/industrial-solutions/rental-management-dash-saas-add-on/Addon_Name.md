# Rental Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Rental Management |
| **Full Marketplace Title** | Rental Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Rental Management Software for Lease Agreement Tracking |
| **Slug / Product ID** | `rental-management-dash-saas-add-on` (WP ID: `9769`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #119 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 39 sales · 4.3/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 20 February 2024 |
| **Last Updated** | 05 November 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/rental-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/rental-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=RentalManagement |
| **Captured Media Assets** | 9 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 7 Sections · 844 Words |

---

## 2. Core Add-On Function

The Rental Management add-on provides a streamlined asset and equipment leasing platform covering rental inventory setup, multi-duration bookings (Daily, Weekly, Monthly, Yearly), structured security deposit lifecycle controls, and warehouse-linked equipment maintenance. Every catalog item is strictly typed as `Rental` with automated price and tax inheritance during booking creation. A clear state machine governs security deposits from Pending through Approved to Returned (or Rejected), ensuring financial accountability over customer collateral.

### Primary Roles & Actors
- **Rental Operations Manager**
- **Booking & Counter Agent**
- **Finance / Deposit Approver**
- **Warehouse Maintenance Technician**

### Key Functional Capabilities
- Rental Item catalog (`Type = Rental`) tracking images, SKU, sale/purchase pricing, category, unit, multi-warehouse quantity, and search/filter tools
- Multi-item Rental Bookings supporting flexible rental periods (Daily, Weekly, Monthly, Yearly) with automatic Quantity, Price, Tax (%), Subtotal, and Total Amount calculation
- Strict Security Deposit state workflow (Pending -> Approved -> Returned, or Rejected) locking edits upon approval and revealing a dedicated Return Deposit form with return date and notes
- Warehouse-linked Equipment Maintenance tracking Maintenance Number, Item Name, Scheduled Date, Priority, Status, and Cost

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Inventory`

---

## 3. High-Level Add-On Flow

Rental operators first populate Manage Items with rentable assets (permanently tagged Type = Rental) including SKU, category, unit, pricing, tax rules, and warehouse quantities. Counter agents create Rental Bookings by choosing Daily, Weekly, Monthly, or Yearly rental periods, start/end dates, and adding multiple rental items whose prices and taxes auto-populate to calculate Subtotal and Total Amount. Finance then logs a Security Deposit bound to the Booking ID—approving it to lock modifications and reveal the Return Deposit action, or rejecting it (hiding further actions); upon lease completion, staff process Return Deposit with actual Return Amount, Return Date, and inspection notes to transition the record to Returned. Between leases, technicians schedule and log Warehouse Maintenance tasks with priority and repair cost to keep rental fleet inventory serviceable.

```mermaid
flowchart TD
  A["Catalog Rental Inventory Items (SKU, Price, Tax, Warehouse Qty)"] --> B["Create Rental Booking (Daily/Weekly/Monthly/Yearly)"]
  B --> C["Auto-Calculate Item Subtotals, Tax & Total Rental Amount"]
  C --> D["Record Booking Security Deposit (Pending)"]
  D --> E["Approve Deposit (Locks Edits, Enables Return Deposit)"]
  E --> F["Inspect Returned Gear & Process Deposit Return (Returned)"]
  F --> G["Schedule Warehouse Equipment Maintenance & Log Costs"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Rental Booking Item Auto-Calculation | Booking clerk adds one or more Rental items to a Booking and defines Start Date, End Date, and Rental Type | Pulls item Quantity, Price, and Tax (%) from Manage Items and computes booking duration subtotals, tax amounts, and grand total | Displays itemized Subtotal, Tax, and Total Amount in the booking form and persists a numbered Booking record |
| Security Deposit Approval Lock | Manager clicks Approve on a Pending Security Deposit record | Transitions deposit state to Approved and revokes mutability permissions to safeguard collateral integrity | Hides Edit and Delete buttons from the row and dynamically renders the Return Deposit action button |
| Security Deposit Return or Rejection | Agent submits the Return Deposit form (Return Amount, Return Date, Notes) or clicks Reject on a Pending deposit | Records final refund/deduction notes and transitions state to Returned—or transitions to Rejected and locks the row | Displays Returned status with a read-only View button, or sets Rejected status and hides all action buttons permanently |
| Warehouse Maintenance Scheduling | Technician creates a Maintenance record selecting a Warehouse, rental item, Scheduled Date, Priority, and Cost | Links the maintenance ticket to the warehouse inventory pool and generates a sequential Maintenance Number | Lists the service task in Manage Maintenance with Search/Filter tools and View/Edit/Delete controls |


### Documented State Transitions
- status changes to Approved
- status changes to Returned, and a View button appears in the Actions column
- status becomes Rejected, and all action buttons for that record are hidden

---

## 5. Changelog & Version History

- **Published:** 20 February 2024 | **Last Updated:** 05 November 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.6` | November 5th 2026 | Updated | Improved responsive UI & RTL in Rental Management Add-on : Rental Management Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Rental Management Updated |
| `v3.6` | February 26th 2024 | Added | Add-on : Rental Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Date-Range Availability Calendar & Automated Overdue Late-Fee Accrual**
   Enforce date-overlap stock reservation checks across Start Date to End Date (including scheduled Maintenance blackout dates) so double-booking rental SKUs is impossible, and automatically calculate daily late fees when returns pass End Date.

2. **[UX & UI] Rental Operations Dashboard & Digital Check-Out/Check-In Damage Inspection**
   Add a dedicated Rental Dashboard showing fleet utilization rate, pickups/returns due today, and active collateral held, plus a check-in damage checklist that auto-deducts repair estimates from the Return Deposit amount.

3. **[Architecture & API] Accounting Deposit Liability Integration & Recurring Subscription Invoicing**
   Post Approved Security Deposits to a dedicated liability account (rather than revenue) in Accounting, and generate automated recurring monthly/yearly rental invoices for long-term leases.

4. **[Master HRMS Integration] Warehouse Technician Dispatch & Rental Counter Shift Scheduling**
   Bind Maintenance assignments and booking handover clerks to Master HRMS employee rosters so technician labor hours, overtime, and damage-inspection accountability tie back to HR records.
