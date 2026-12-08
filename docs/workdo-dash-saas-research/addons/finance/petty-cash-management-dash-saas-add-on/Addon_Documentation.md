# Petty Cash Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/petty-cash-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Petty Cash Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track petty cash, expenses, and cash transactions in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/petty-cash-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PettyCashManagement |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1015 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Accounting, Account |
| **Detected UI Actions** | Create, View, Approve, Edit, Delete, Reject |

---

## 2. End-to-End Functional Flow Explanation

Authenticated staff and administrators access Petty Cash Management directly from the sidebar. Setup starts by creating expense categories in Manage Categories and funding a petty cash pool in Manage Petty Cashes—selecting Date, Amount, and source Bank Account (pulled from Accounting)—then clicking Approve on the Draft float entry to finalize Opening/Total/Closing balances. Staff then submit either pre-spend Petty Cash Requests or post-spend Reimbursements (attaching receipts and selecting User from User Management and Category). Approvers filter Pending queues by User, Category, or Status and either Approve (confirming a final Approved Amount that may differ from Requested Amount) or Reject. Every approved request and reimbursement automatically flows into the read-only Manage Expenses audit table (tagged by Type, Request/Reimbursement Number, and Petty Cash Number) while decrementing the float's Closing Balance.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Categories and Fund Float from Bank Account"] --> B["Approve Draft Float to Establish Available Balance"]
  B --> C{"Employee Spend Path"}
  C -->|"Advance Cash"| D["Submit Petty Cash Request"]
  C -->|"Out of Pocket"| E["Submit Reimbursement with Receipt"]
  D --> F{"Manager Approval"}
  E --> F
  F -->|"Rejected"| G["Mark Request Rejected"]
  F -->|"Approved"| H["Confirm Amount, Deduct Balance and Log in Manage Expenses"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Float Funding & Approval | Custodian creates a Petty Cash entry linked to a Bank Account and clicks Approve on the Draft record | Computes Total Balance = Opening Balance + Added Amount, finalizes the float from Draft, and updates Accounting bank linkage | Locks the funding entry as Approved and makes the closing balance available for employee disbursements |
| Request & Reimbursement Submission | Staff member submits a Petty Cash Request or Reimbursement with Category, Amount, and receipt file | Generates sequential Request/Reimbursement Number, attaches uploaded receipt, and sets initial status to Pending | Appears in Pending filter queues with Requested Amount awaiting approver action |
| Approval with Adjusted Amount | Approver clicks Approve (or Reject) on a Pending request or reimbursement | Validates sufficient petty cash balance, stores final Approved Amount, deducts from active float Total Expense/Closing Balance, and emits ledger entry | Updates row status to Approved (or Rejected) and auto-inserts an immutable record into Manage Expenses |
| Consolidated Expense Audit Filtering | Auditor applies Type, Request Number, Reimbursement Number, or Petty Cash Number filters on Manage Expenses | Queries the read-only union of approved requests and reimbursements matching selected identifiers | Displays traceable expense lines with View-only action buttons preventing post-approval tampering |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Petty Cash Management Add-On helps businesses efficiently track and manage small daily expenses. This documentation provides a step-by-step guide on how to set up the Add-On, record transactions, set spending limits, and monitor cash flow. Whether you’re handling office supplies, travel expenses, or other minor costs, this module ensures transparency and better financial control. By following this guide, you’ll learn how to streamline petty cash handling and maintain accurate records without relying on complex accounting tools.

### How to Install the Add-On?

To Set Up the Petty Cash Management Add-On, you can follow this link: Setup Add-On.

### How to use the Petty Cash Management Add-On?

Once the Petty Cash Management Add-On is purchased, it will automatically appear in the sidebar of your platform, making it easy for staff and admin users to access.

Any staff member who wants to use the petty cash features must first log into their account, as only authenticated users can access the Add-On.

#### Manage Petty Cashes

- To create a new petty cash entry, click the “Create” button and fill in the form. Enter the Date, specify the Amount, select the Bank Account from the dropdown (which comes from the accounts section), and optionally add Remarks. Click “Create” to save.
- The list page displays a table of the Petty Cash Number, Date, Opening Balance, Added Amount, Total Balance, Total Expense, Closing Balance, Status, and Action columns, showing each petty cash record along with its financial details. Use the search bar to find a specific petty cash record by its number.
- Click the Filters button to filter data by Status using the dropdown, then click Apply to filter the data or Clear to reset it.
- In the Action column, you can use the View button to see the full details of a petty cash record or the Approve button (available for records in Draft status) to confirm and finalize the entry. Once approved, only the View button remains available.

- **UI Screenshot:** `petty-cash-management-dash1.webp` — petty cash management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash1.webp))

#### Manage Categories

- To create a new category, click the “Create” button and fill in the form. Enter the Name of the category, then click “Create” to save.
- The list page displays a table of the Name and Action columns, showing each category used for organizing petty cash expenses. Use the search bar to find a specific category.
- In the Action column, you can use the Edit button to update the category’s name or the Delete button to remove the record.

- **UI Screenshot:** `petty-cash-management-dash2.webp` — petty cash management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash2.webp))

#### Petty Cash Request

- To create a new request, click the “Create” button and fill in the form. Select the User from the dropdown (comes from the User Management), select the Category from the dropdown (comes from the categories section), enter the Amount, and optionally add Remarks. Click “Create” to save.
- The list page displays a table of the Request Number, User Name, Category Name, Requested Amount, Approved Amount, Request Date, Status, and Action columns, showing each petty cash request submitted by users. Use the search bar to find a specific request by its number.
- Click the Filters button to filter data by User, Category, or Status using the dropdowns, then click Apply to filter the data or Clear to reset it.
- The Status column shows whether a request is Pending, Approved, or Rejected. Pending requests are awaiting a decision, Approved requests have been confirmed with a final amount, and Rejected requests have been declined with a reason.
- In the Action column, Pending requests show the Approve, Reject, view to see the details; Edit to update details, and Delete to remove it; Approved and Rejected requests show only the View button since the decision is already final.
- Clicking the approve button opens a form showing the User, Category, and Requested Amount as reference, where you enter the Approved Amount and click “Approve” to confirm.
- Clicking the reject button opens a form where you must enter a Rejection Reason, then click “Reject” to confirm.

- **UI Screenshot:** `petty-cash-management-dash3.webp` — petty cash management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash3.webp))

#### Manage Reimbursement

- To create a new reimbursement, click the “Create” button and fill in the form. Select the User from the dropdown (comes from the User Management), select the Category from the dropdown (comes from the categories section), enter the Amount, upload the Payment Receipt, and optionally add a Description. Click “Create” to save.
- The list page displays a table of the Reimbursement Number, User Name, Category Name, Requested Amount, Approved Amount, Request Date, Status, and Action columns, showing each reimbursement submitted by users. Use the search bar to find a specific reimbursement by its number.
- Click the Filters button to filter data by User, Category, or Status using the dropdowns, then click Apply to filter the data or Clear to reset it.
- The Status column shows whether a reimbursement is Pending, Approved, or Rejected. Pending reimbursements are awaiting a decision, Approved reimbursements have been confirmed with a final amount, and Rejected reimbursements have been declined with a reason.
- In the Action column, Pending reimbursements show Approve, Reject, and View to see the details; Edit to update details, and Delete to remove it; Approved and Rejected reimbursements show only the View button since the decision is already final.
- Clicking the Approve button opens a form showing the User, Category, and Requested Amount as reference, where you enter the Approved Amount and click “Approve” to confirm.
- Clicking the Reject button opens a form where you must enter a Rejection Reason, then click “Reject” to confirm.

- **UI Screenshot:** `petty-cash-management-dash4.webp` — petty cash management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash4.webp))

#### Manage Expenses

- This page shows a consolidated, read-only list of all approved petty cash requests and reimbursements. The list page displays a table of the Petty Cash Number, Request/Reimbursement Number, User, Category, Type, Amount, Approved At, Approved By, and Action columns. Use the search bar to find records by User Name.
- Click the Filters button to filter data by Type, Request Number, Reimbursement Number, or Petty Cash Number using the dropdowns, then click Apply to filter the data or Clear to reset it.
- The Type column shows whether the expense came from a Petty Cash request or a Reimbursement, helping you distinguish the source of each entry.
- In the Action column, only the View button is available to see the full details of each expense record.

- **UI Screenshot:** `petty-cash-management-dash5.webp` — petty cash management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Represented by 7 product images and 5 documentation screenshots, Petty Cash Management splits cleanly into five focused pages—Manage Petty Cashes (running balance ledger table), Manage Categories, Petty Cash Request, Manage Reimbursement, and read-only Manage Expenses—each using uniform top filter drawers (Apply/Clear), status pills (Draft/Pending/Approved/Rejected), and clean responsive/RTL tables updated in v8.4.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Petty Cashes | `petty-cash-management-dash1.webp` | petty cash management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash1.webp) |
| 2 | Manage Categories | `petty-cash-management-dash2.webp` | petty cash management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash2.webp) |
| 3 | Petty Cash Request | `petty-cash-management-dash3.webp` | petty cash management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash3.webp) |
| 4 | Manage Reimbursement | `petty-cash-management-dash4.webp` | petty cash management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash4.webp) |
| 5 | Manage Expenses | `petty-cash-management-dash5.webp` | petty cash management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/petty-cash-management-dash/petty-cash-management-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 03 February 2025 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Petty Cash Management Add-on : Petty Cash Management Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Petty Cash Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Imprest Float Replenishment Triggers and Per-Category Spend Caps

Support configurable minimum float thresholds that automatically notify Treasury to top up petty cash back to its imprest cap, plus per-category/per-transaction spending limits that auto-escalate high-value requests to Finance.

### 6.2 [Security & Compliance] Physical Cash Count Reconciliation and Mandatory Receipt OCR

Add a periodic Cash Box Count reconciliation screen (comparing system Closing Balance against physical denomination counts and logging over/short variances) alongside receipt OCR duplicate-invoice detection.

### 6.3 [UX & UI] Mobile-First Quick Receipt Capture and Self-Service Employee Portal

Remove the need for employees to pick themselves from a global User Management dropdown by auto-scoping staff submissions to the authenticated user, with camera receipt capture and instant status notifications.

### 6.4 [Architecture & API] Multi-Branch / Multi-Custodian Petty Cash Wallets

Scope Petty Cash balances by Branch, Department, and assigned Custodian wallet rather than a single shared workspace balance so multi-site companies can audit each office's cash box independently.

### 6.5 [Master HRMS Integration] Payroll-Linked Reimbursements and Expense Policy Enforcement

Allow approved out-of-pocket employee reimbursements to route either to petty cash payout or directly as a non-taxable addition on the employee's next Master HRMS Payroll payslip, enforcing grade-based travel/meal allowances.
