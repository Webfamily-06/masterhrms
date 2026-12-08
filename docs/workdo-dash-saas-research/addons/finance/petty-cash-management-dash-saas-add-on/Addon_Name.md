# Petty Cash Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Petty Cash Management |
| **Full Marketplace Title** | Petty Cash Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Petty Cash Management Software for Office Expense Logs |
| **Slug / Product ID** | `petty-cash-management-dash-saas-add-on` (WP ID: `20242`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #89 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 57 sales · 5/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 03 February 2025 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/petty-cash-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/petty-cash-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=PettyCashManagement |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1015 Words |

---

## 2. Core Add-On Function

The Petty Cash Management Add-On governs decentralized office cash floats, employee petty cash requests, receipt-backed reimbursements, and consolidated expense auditing inside WorkDo Dash SaaS. By linking cash fund top-ups directly to Accounting bank accounts and enforcing structured Pending -> Approved -> Rejected workflows, it brings audit transparency and real-time closing-balance visibility to daily small-ticket spending.

### Primary Roles & Actors
- **Petty Cash Custodian / Office Admin**
- **Staff Employee (Requester)**
- **Department Manager / Finance Approver**
- **Internal Auditor / Accountant**

### Key Functional Capabilities
- Petty Cash float ledger tracking Petty Cash Number, Opening Balance, Added Amount (sourced from Accounting Bank Accounts), Total Balance, Total Expense, Closing Balance, and Draft-to-Approved finalization
- Customizable Petty Cash Expense Categories supporting structured spend classification and search
- Employee Petty Cash Request submission and manager approval workflow capturing Requested Amount vs Approved Amount across Pending, Approved, and Rejected statuses
- Receipt-backed Reimbursement Management workflow allowing staff to upload proofs and track reimbursement approval decisions
- Read-only consolidated Manage Expenses audit ledger unifying all approved Petty Cash Requests and Reimbursements with Type provenance and multi-parameter filtering
- Automatic Double Entry accounting posting for finalized petty cash activity

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account`

---

## 3. High-Level Add-On Flow

Authenticated staff and administrators access Petty Cash Management directly from the sidebar. Setup starts by creating expense categories in Manage Categories and funding a petty cash pool in Manage Petty Cashes—selecting Date, Amount, and source Bank Account (pulled from Accounting)—then clicking Approve on the Draft float entry to finalize Opening/Total/Closing balances. Staff then submit either pre-spend Petty Cash Requests or post-spend Reimbursements (attaching receipts and selecting User from User Management and Category). Approvers filter Pending queues by User, Category, or Status and either Approve (confirming a final Approved Amount that may differ from Requested Amount) or Reject. Every approved request and reimbursement automatically flows into the read-only Manage Expenses audit table (tagged by Type, Request/Reimbursement Number, and Petty Cash Number) while decrementing the float's Closing Balance.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Float Funding & Approval | Custodian creates a Petty Cash entry linked to a Bank Account and clicks Approve on the Draft record | Computes Total Balance = Opening Balance + Added Amount, finalizes the float from Draft, and updates Accounting bank linkage | Locks the funding entry as Approved and makes the closing balance available for employee disbursements |
| Request & Reimbursement Submission | Staff member submits a Petty Cash Request or Reimbursement with Category, Amount, and receipt file | Generates sequential Request/Reimbursement Number, attaches uploaded receipt, and sets initial status to Pending | Appears in Pending filter queues with Requested Amount awaiting approver action |
| Approval with Adjusted Amount | Approver clicks Approve (or Reject) on a Pending request or reimbursement | Validates sufficient petty cash balance, stores final Approved Amount, deducts from active float Total Expense/Closing Balance, and emits ledger entry | Updates row status to Approved (or Rejected) and auto-inserts an immutable record into Manage Expenses |
| Consolidated Expense Audit Filtering | Auditor applies Type, Request Number, Reimbursement Number, or Petty Cash Number filters on Manage Expenses | Queries the read-only union of approved requests and reimbursements matching selected identifiers | Displays traceable expense lines with View-only action buttons preventing post-approval tampering |


---

## 5. Changelog & Version History

- **Published:** 03 February 2025 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Petty Cash Management Add-on : Petty Cash Management Updated |
| `v5.9` | February 19th 2025 | Added | Add-on : Petty Cash Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Imprest Float Replenishment Triggers and Per-Category Spend Caps**
   Support configurable minimum float thresholds that automatically notify Treasury to top up petty cash back to its imprest cap, plus per-category/per-transaction spending limits that auto-escalate high-value requests to Finance.

2. **[Security & Compliance] Physical Cash Count Reconciliation and Mandatory Receipt OCR**
   Add a periodic Cash Box Count reconciliation screen (comparing system Closing Balance against physical denomination counts and logging over/short variances) alongside receipt OCR duplicate-invoice detection.

3. **[UX & UI] Mobile-First Quick Receipt Capture and Self-Service Employee Portal**
   Remove the need for employees to pick themselves from a global User Management dropdown by auto-scoping staff submissions to the authenticated user, with camera receipt capture and instant status notifications.

4. **[Architecture & API] Multi-Branch / Multi-Custodian Petty Cash Wallets**
   Scope Petty Cash balances by Branch, Department, and assigned Custodian wallet rather than a single shared workspace balance so multi-site companies can audit each office's cash box independently.

5. **[Master HRMS Integration] Payroll-Linked Reimbursements and Expense Policy Enforcement**
   Allow approved out-of-pocket employee reimbursements to route either to petty cash payout or directly as a non-taxable addition on the employee's next Master HRMS Payroll payslip, enforcing grade-based travel/meal allowances.
