# Asset Borrow & Rent — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Asset Borrow & Rent |
| **Full Marketplace Title** | Asset Borrow & Rent – Dash SaaS Add-On |
| **SEO Positioning Headline** | Asset Borrowing and Rental System for Shared Equipment |
| **Slug / Product ID** | `asset-borrow-rent-dash-saas-add-on` (WP ID: `25133`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #172 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 21 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 31 July 2025 |
| **Last Updated** | 23 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/asset-borrow-rent-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/asset-borrow-and-rent-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Assets,AssetBorrowAndRent |
| **Captured Media Assets** | 7 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 821 Words |

---

## 2. Core Add-On Function

The Asset Borrow & Rent Add-On extends the core Assets module into an internal equipment lending and paid asset rental system within WorkDo Dash SaaS. It manages real-time lendable asset availability, staff borrowing lifecycles (Draft -> Approved -> Returned), integrated rental fee payment collection, and utilization/overdue reporting dashboards so organizations can monetize or govern shared equipment pools.

### Primary Roles & Actors
- **Equipment Pool / Asset Lending Coordinator**
- **Staff Borrower / Renter**
- **Department Approver**
- **Accounts Receivable / Rental Billing Clerk**
- **Operations Manager**

### Key Functional Capabilities
- Strict dependency extension over the core Assets Add-On reusing registered company equipment inventory and real-time available quantity tracking
- Split-panel Manage Asset Borrow & Rent workspace featuring 5 summary KPI cards (Total Assets, Total Requests, Pending Requests, Borrowed, Upcoming Returns) and a left-hand asset filter sidebar with list/grid views
- Structured borrowing workflow (Draft -> Approved -> Returned) supporting inline Create Staff User links, defined borrowing periods, actual return date logging, and return notes
- Dedicated Asset Borrow & Rent Payments console with 3 KPI cards (Total Transactions, Payment Received, Pending Payment), a 4-month interactive Transaction Report chart (Total/Received/Pending tabs), Payment Distribution donut, and multi-dropdown/date filters
- Executive Asset Borrow & Rent Report featuring 4 KPI cards (Total Borrows, Total Revenue, Active Borrows, Overdue Returns), Status Distribution donut, Recent Activity feed, and Most Borrowed Assets top-5 ranking

### Cross-Module Ecosystem Touchpoints
`Account` · `Assets`

---

## 3. High-Level Add-On Flow

Because Asset Borrow & Rent depends on the Assets Add-On, administrators must enable Assets and populate the equipment catalog first. Lending coordinators open Manage Asset Borrow & Rent, review live asset availability via the left Assets filter panel and five top KPI cards, and click Create to log a borrow/rent request—selecting a Staff User (or creating one inline), target Asset, quantity, and borrow/return dates in Draft status. Once approved, status transitions to Approved, decrementing available pool quantity and unlocking payment recording (amounts, payment dates, reference numbers) tracked in Asset Borrow & Rent Payments across Paid and Pending buckets. When equipment comes back, staff record the actual return date and condition notes to close the cycle as Returned, while management monitors revenue trends, overdue returns, and the Top 5 Most Borrowed Assets on the Report dashboard.

```mermaid
flowchart TD
  A["Verify Core Assets Add-On and Stock Catalog"] --> B["Create Borrow/Rent Request for Staff User in Draft"]
  B --> C["Check Real-Time Asset Availability"]
  C --> D["Approve Borrow/Rent Request"]
  D --> E["Record Rental Payment Amount, Date and Reference"]
  E --> F["Track Active Borrows and Upcoming/Overdue Returns"]
  F --> G["Log Actual Return Date and Notes Status Returned"]
  G --> H["Review Revenue, Status Donut and Top 5 Most Borrowed Report"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Borrow Request Creation & Availability Filter | Coordinator selects a specific asset from the left Assets sidebar or submits Create Asset Borrow & Rent | Filters requests by selected asset, verifies available quantity from Assets inventory, and records a Draft borrow request | Updates the 5 summary cards (Total Assets, Requests, Pending, Borrowed, Upcoming Returns) and lists the new Draft entry |
| Request Approval & Checkout | Approver transitions a Draft borrow request to Approved | Reserves/deducts borrowed quantity from available lendable stock and activates payment capture and return deadline tracking | Moves request count from Pending to Borrowed and exposes payment recording controls |
| Rental Payment Filtering & Visualization | User records a rental payment or applies Asset, Customer, Status, and Date Range filters on Payments page | Aggregates received vs pending rental amounts across the last 4 months and recalculates Paid/Pending proportions | Updates the 3 payment KPI cards, Transaction Report tabbed trend chart, and Payment Distribution donut |
| Asset Return & Overdue Monitoring | Staff marks an approved borrow as Returned with actual return date and notes (or due date passes) | Restores asset availability to the pool on return, or increments Overdue Returns count when past due | Updates Status Distribution donut, Recent Activity feed, and Most Borrowed Assets rankings on the Report dashboard |


---

## 5. Changelog & Version History

- **Published:** 31 July 2025 | **Last Updated:** 23 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Asset Borrow & Rent Add-on : Asset Borrow & Rent Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Asset Borrow & Rent Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Automated Late-Fee Accrual, Deposit Holds, and Return Reminders**
   Add configurable daily/hourly rental rate cards, refundable security deposits, automated overdue late-fee calculation, and scheduled return reminders 24 hours before due dates.

2. **[Architecture & API] External Customer Rental Support and Double Entry Revenue Posting**
   Notice Payments filters mention Customers while request creation targets Staff Users: explicitly support both internal Staff Borrowing (zero-cost or cost-center chargeback) and external Client Rentals with automatic Sales Invoice and Double Entry revenue posting.

3. **[UX & UI] Visual Availability Calendar and Conflict-Free Advance Reservations**
   Provide a Gantt/resource timeline calendar showing future bookings per asset so borrowers can reserve pool cameras, vehicles, or test rigs for upcoming dates without double-booking collisions.

4. **[Security & Compliance] Pre-Checkout & Post-Return Damage Inspection Checklists**
   Capture mandatory photo inspection checklists at handover and return, automatically spawning a Corrective Maintenance ticket in the parent Assets module whenever an item returns damaged.

5. **[Master HRMS Integration] Employee Equipment Payroll Deduction and Department Chargebacks**
   Allow staff rental fees or unreturned/damaged equipment recovery charges (subject to signed consent) to route into Master HRMS Payroll deductions or departmental cost-center allocations.
