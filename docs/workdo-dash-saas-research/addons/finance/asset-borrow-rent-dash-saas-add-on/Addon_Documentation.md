# Asset Borrow & Rent — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/asset-borrow-and-rent-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Asset Borrow & Rent – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage asset borrowing and rental operations in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/asset-borrow-and-rent-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Assets,AssetBorrowAndRent |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 821 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Assets |
| **Detected UI Actions** | Track, Create, Approve, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Because Asset Borrow & Rent depends on the Assets Add-On, administrators must enable Assets and populate the equipment catalog first. Lending coordinators open Manage Asset Borrow & Rent, review live asset availability via the left Assets filter panel and five top KPI cards, and click Create to log a borrow/rent request—selecting a Staff User (or creating one inline), target Asset, quantity, and borrow/return dates in Draft status. Once approved, status transitions to Approved, decrementing available pool quantity and unlocking payment recording (amounts, payment dates, reference numbers) tracked in Asset Borrow & Rent Payments across Paid and Pending buckets. When equipment comes back, staff record the actual return date and condition notes to close the cycle as Returned, while management monitors revenue trends, overdue returns, and the Top 5 Most Borrowed Assets on the Report dashboard.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Borrow Request Creation & Availability Filter | Coordinator selects a specific asset from the left Assets sidebar or submits Create Asset Borrow & Rent | Filters requests by selected asset, verifies available quantity from Assets inventory, and records a Draft borrow request | Updates the 5 summary cards (Total Assets, Requests, Pending, Borrowed, Upcoming Returns) and lists the new Draft entry |
| Request Approval & Checkout | Approver transitions a Draft borrow request to Approved | Reserves/deducts borrowed quantity from available lendable stock and activates payment capture and return deadline tracking | Moves request count from Pending to Borrowed and exposes payment recording controls |
| Rental Payment Filtering & Visualization | User records a rental payment or applies Asset, Customer, Status, and Date Range filters on Payments page | Aggregates received vs pending rental amounts across the last 4 months and recalculates Paid/Pending proportions | Updates the 3 payment KPI cards, Transaction Report tabbed trend chart, and Payment Distribution donut |
| Asset Return & Overdue Monitoring | Staff marks an approved borrow as Returned with actual return date and notes (or due date passes) | Restores asset availability to the pool on return, or increments Overdue Returns count when past due | Updates Status Distribution donut, Recent Activity feed, and Most Borrowed Assets rankings on the Report dashboard |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Asset Borrow & Rent Add-On lets you manage the complete lifecycle of lending and renting company assets to staff, all in one place. Track borrow requests through their status flow, from Draft to Approved to Returned, while keeping an eye on due dates and overdue items. Manage associated payments, tracking totals received versus pending. A dedicated Report page brings it all together with visual summaries of borrowing activity, revenue, status breakdowns, most borrowed assets, and top borrowers.

### How to Install the Add-On?

To Set Up the Asset Borrow & Rent Add-On, you can follow this link: Setup Add-On.

### How to Use the Asset Borrow & Rent Add-On?


#### Manage Asset Borrow & Rent

- To create a new borrow/rent request, click the “Create” button at the top of the Manage Asset Borrow & Rent page. This opens the Create Asset Borrow & Rent form, where you’ll enter the request details.
- Select a Staff User from the dropdown; if the user you need doesn’t exist yet, click the “Create staff user” link to add one on the fly (comes from the User Management). Select an Asset from the dropdown, or click “Create asset” to add one on the fly (comes from the asset section). Enter the Start Date and End Date, set the Quantity, and optionally add a Purpose describing the request.
- The Manage Asset Borrow & Rent page opens with five summary cards: Total Assets, Total Requests, Total Pending Requests, Total Borrowed, and Total Upcoming Returns, giving you a quick snapshot of your borrow/rent activity.
- On the left, an Assets panel lists All Assets along with each individual asset, so you can filter the table by a specific asset.
- The requests table shows Image, Asset, User, Start Date, End Date, Actual Return Date, Rent Quantity, and Status (Draft, Returned, etc.) for each request. Overdue requests are flagged in red under the End Date column.
- Use the All Users dropdown and the date range picker along with the green checkmark “Apply” button to filter results. Tabs above the table (All, Draft, Approved, Returned, Upcoming Returns) let you quickly switch between request states.
- The Actions column displays different options based on the request’s current status. For requests with a ‘Draft’ status, four actions are available: Approve the request. View the request details, Edit the request, or Delete the request.
- For requests with an ‘Approved’ status, three actions are available: Add Payment to add a payment, Return the asset, or View the request details.
- Add Payment modal: Enter Payment Amount, Payment Date, Reference Number, and Bank Account; Customer Name and Asset are pre-filled. Note: Payment can be processed only once. After successful payment, the payment button will no longer be available. Confirm with “Add Payment” or “Cancel”.
- The ‘returned’ status shows just one option: View to see details, since no further actions can be taken once an asset is returned.

- **UI Screenshot:** `asset-borrow-and-rent-dash1.webp` — Asset Borrow And Rent ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash1.webp))

### Asset Borrow & Rent Payments

- The Asset Borrow & Rent Payments page opens with three summary cards: Total Transactions, Total Payment Received, and Total Pending Payment, each showing the amount, number of payments, and percentage change for the month.
- On the right, a Transaction Report chart displays the trend over the Last 4 months, with tabs to toggle between Total, Received, and Pending views.
- Below that, a Payment Distribution donut chart breaks down the total amount into Paid and Pending segments.
- Use the All Assets, All Customers, and All Status dropdowns along with the date range picker and green checkmark “Apply” button to filter results.
- The table lists each payment with Asset, Customer Name, Reference Number, Payment Amount, Payment Date, and Status (Draft or Paid).
- The Actions column displays different options based on the payment’s current status. For payments with a ‘Draft’ status, three actions are available: Mark as Paid to confirm the payment, View the payment details, or Delete the payment.
- For payments with a ‘Paid’ status, two actions are available: View the payment details, or Delete the payment, since a paid payment can no longer be marked as paid.

- **UI Screenshot:** `asset-borrow-and-rent-dash2.webp` — Asset Borrow And Rent ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash2.webp))

### Asset Borrow & Rent Report

- The Asset Borrow & Rent Report page opens with four summary cards: Total Borrows, Total Revenue, Active Borrows, and Overdue Returns, giving a quick snapshot of all-time borrowing activity.
- The Status Distribution panel shows a donut chart breaking down all 30 requests by status (Approved, Returned, and Draft) with the count and percentage share for each.
- The Recent Activity panel lists the latest borrow requests with the asset name, current status, and date, along with a “View All” link to see the full activity log.
- The Most Borrowed Assets panel ranks the top 5 assets by number of borrows, showing each asset’s name, code, and total Borrows count, with a “View All” link for the complete list.
- The Top Borrowers panel ranks the top 5 users by number of borrows, showing each user’s name, email, and total Borrows count, with a “View All” link for the complete list.

- **UI Screenshot:** `asset-borrow-and-rent-dash3.webp` — Asset Borrow And Rent ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Showcased in 7 product screenshots and 3 documentation images, Asset Borrow & Rent boasts a notably modern analytical UI across three pages: a split-sidebar Manage Borrow workspace with 5 KPI cards and list/grid switching, a Payments analytics page with a 4-month tabbed trend chart and Paid/Pending donut, and a Report dashboard combining 4 KPI cards, Status Distribution donut, Recent Activity log, and Top 5 Most Borrowed Assets ranking, refined in v7.9.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Asset Borrow & Rent | `asset-borrow-and-rent-dash1.webp` | Asset Borrow And Rent | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash1.webp) |
| 2 | Asset Borrow & Rent Payments | `asset-borrow-and-rent-dash2.webp` | Asset Borrow And Rent | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash2.webp) |
| 3 | Asset Borrow & Rent Report | `asset-borrow-and-rent-dash3.webp` | Asset Borrow And Rent | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/asset-borrow-and-rent-dash/asset-borrow-and-rent-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 31 July 2025 | **Last Update:** 23 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Asset Borrow & Rent Add-on : Asset Borrow & Rent Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Asset Borrow & Rent Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Late-Fee Accrual, Deposit Holds, and Return Reminders

Add configurable daily/hourly rental rate cards, refundable security deposits, automated overdue late-fee calculation, and scheduled return reminders 24 hours before due dates.

### 6.2 [Architecture & API] External Customer Rental Support and Double Entry Revenue Posting

Notice Payments filters mention Customers while request creation targets Staff Users: explicitly support both internal Staff Borrowing (zero-cost or cost-center chargeback) and external Client Rentals with automatic Sales Invoice and Double Entry revenue posting.

### 6.3 [UX & UI] Visual Availability Calendar and Conflict-Free Advance Reservations

Provide a Gantt/resource timeline calendar showing future bookings per asset so borrowers can reserve pool cameras, vehicles, or test rigs for upcoming dates without double-booking collisions.

### 6.4 [Security & Compliance] Pre-Checkout & Post-Return Damage Inspection Checklists

Capture mandatory photo inspection checklists at handover and return, automatically spawning a Corrective Maintenance ticket in the parent Assets module whenever an item returns damaged.

### 6.5 [Master HRMS Integration] Employee Equipment Payroll Deduction and Department Chargebacks

Allow staff rental fees or unreturned/damaged equipment recovery charges (subject to signed consent) to route into Master HRMS Payroll deductions or departmental cost-center allocations.
