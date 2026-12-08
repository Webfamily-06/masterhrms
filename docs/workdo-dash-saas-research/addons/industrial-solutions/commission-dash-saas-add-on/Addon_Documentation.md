# Commission — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/commission-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Commission – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage commissions, payouts, and earnings in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/commission-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Commission |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 994 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Accounting, Account, Sales, Invoice, Deal |
| **Detected UI Actions** | Create, Search, Filter, View, Edit, Delete, Pay, Approve |

---

## 2. End-to-End Functional Flow Explanation

Administrators begin by configuring Commission Plans with unique plan codes, active lifecycle states (Active, Inactive, Expired), user assignments, and payout rules (Percentage, Fixed, or progressive Tier brackets). During daily commercial operations, staff select an eligible Commission Plan and Sales Agent while creating a Sales Invoice; once posted, the module automatically evaluates the rule formula and writes a Commission Receipt linked to the invoice. Finance reviewers inspect, filter, and approve earned Commission Receipts, then issue Commission Payments by selecting the agent, payment date, and bank account from the Account add-on, tracking each payout through Pending, Cleared, or Cancelled states.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Define Commission Plan (Percentage, Fixed, or Tiered)"] --> B["Assign Plan & Sales Agent on Sales Invoice"]
  B --> C["Post Sales Invoice"]
  C --> D["Auto-Calculate & Create Commission Receipt"]
  D --> E["Review & Approve Commission Receipt"]
  E --> F["Create Commission Payment via Account Bank"]
  F --> G["Reconcile Payout Status (Pending, Cleared, Cancelled)"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Commission Plan Configuration | Admin clicks Create on Manage Commission Plans and submits Plan Name, unique Plan Code, type (Percentage, Fixed, Tiered), and bracket rates | Validates plan code uniqueness, verifies tier Min/Max bracket bounds, and persists plan status (Active, Inactive, or Expired) with assigned users | Renders the new plan row in the Commission Plans table with status badge and makes the plan selectable inside the Sales Invoice dropdown |
| Sales Invoice Commission Trigger | User posts a Sales Invoice with both a Commission Plan and an Agent selected | Evaluates the invoice sale amount against the assigned plan formula (flat percentage, fixed value, or matching tier bracket) and computes commission earnings | Automatically creates a linked Commission Receipt record showing clickable invoice number, sale amount, applied rate, and computed commission amount |
| Commission Receipt Review & Filtering | Finance manager enters an invoice number in Search or applies Agent, Commission Plan, Approval Status, or Date filters | Queries the Commission Receipts ledger with compound predicates and updates record approval timestamps upon approval action | Filters the receipt table in real time and marks approved records eligible for disbursement while exposing deletion controls for invalid entries |
| Commission Payment Disbursement | Accountant clicks Create on Manage Commission Payments, picks an Agent, Bank Account from Account Add-On, and enters Reference Number | Fetches approved unpaid commission totals for the selected agent, auto-populates the payout amount, and creates a sequential Payment Number record | Adds the transaction to the Commission Payments table under Pending, Cleared, or Cancelled status with bank reference audit notes |


### Documented Data Table Schemas
- **Columns:** Plan Name, Plan Code, Type(Percentage, Fixed, Tiered), Rate, Users, Status(Active, Inactive, or Expired), and Actions
- **Columns:** Invoice number as a clickable link, Agent, Commission Plan, Sale Amount, Commission Rate, Commission Amount, Status, Approval Date, and Actions
- **Columns:** Payment Number, Payment Date, Agent, Amount, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Commission is a sales Add-On that helps you calculate, track, and pay commissions to your sales agents automatically. It works with different commission types, calculates amounts from sales invoices, and manages payments from approval to payment. It connects with your existing sales and accounting systems, so you can see commissions in real time. With flexible plans and approval workflows, it helps motivate your sales team while keeping commission costs under control.

### How to Install the Add-On?

To Set Up the Commission Add-On, you can follow this link: Setup Add-On.

### How to Use the Commission Add-On?


#### Commission Plans

- To create a new commission plan, click the “Create” button at the top-right corner of the Manage Commission Plans page. Enter the plan name, and enter a unique plan code. Choose the commission type from the dropdown (Percentage, Fixed, or Tiered), and select the status (Active, Inactive, or Expired).
  - Percentage: Set commission rate (%) – commission calculated as a percentage of sale amount
  - Fixed Amount: Set a fixed amount – commission remains constant regardless of sale value
  - Tiered: Configure multiple tiers with tier name, Min Amount, Max Amount, and Commission Rate (%) for each tier – allows progressive rates based on sale brackets.
- Then, set the commission rate (%), Minimum Sale Amount, Maximum Commission Amount, and select the effective date or expiry date. Next, select the multiple agent from the dropdown (which is populated from the agent plan) and optionally add a note.
- The list page shows all commission plans in a table with columns for Plan Name, Plan Code, Type(Percentage, Fixed, Tiered), Rate, Users, Status(Active, Inactive, or Expired), and Actions.
- Use the Search bar to find specific commission plans, and apply filters using the Agent dropdown (Filter by Agent), Status dropdown (Filter by Status), and Commission Type dropdown (Filter by Type). Click Apply to activate filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- Available actions in the Actions column include: View to see commission plan details, Edit to modify the commission plan, and Delete to remove the commission plan permanently.

#### Understanding Commission Types


##### Percentage Commission:

- Calculate commission as a percentage of the sale amount using the formula: Commission = Sale Amount × Commission Rate%
- Example: A 5% commission rate on a $10,000 sale results in $500 commission
- Best suited for sales teams where commission should scale with deal size

##### Fixed Commission:

- Pay a fixed dollar amount per sale regardless of sale value
- Example: $100 commission per sale, whether the sale is $1,000 or $10,000
- Ideal for standardized products or when you want consistent commission amounts

##### Tiered Commission:

- Apply different commission rates based on sale amount ranges to incentivize higher-value sales
- Example tier structure:
  - $0 – $5,000: 3% commission rate
  - $5,001 – $10,000: 5% commission rate
  - $10,001+: 7% commission rate
- For a $12,000 sale, the agent earns 7% commission = $840
- Requires setting up multiple tier ranges with corresponding rates during plan creation

- **UI Screenshot:** `commission-dash1.webp` — Commission ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash1.webp))

#### Sales Invoice Commission

- To create a sales invoice with commission tracking, create a sales invoice following your standard invoice creation process. Select a commission plan from the dropdown to assign commission calculations to this sale, and optionally select an agent from the chosen plan to receive the commission. Complete all required invoice details and click Post to finalize the invoice.
- When the invoice is posted, the system automatically calculates and creates a commission record if both a commission plan and an agent are selected. The commission record captures the sale amount (invoice total), commission rate (from the selected plan), calculated commission amount, and is initially set to Pending status. The commission is automatically linked to both the invoice and the assigned agent for tracking purposes.

- **UI Screenshot:** `commission-dash2.webp` — Commission ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash2.webp))

#### Managing Commission Receipts

- The list page shows all commission receipts in a table with columns for Invoice number as a clickable link, Agent, Commission Plan, Sale Amount, Commission Rate, Commission Amount, Status, Approval Date, and Actions.
- Use the search bar to find specific commission receipts by entering the invoice number, and apply filters using the Agent dropdown (Filter by Agent), Commission Plan dropdown (Filter by Plan), Status dropdown (Approve, pending, Partially, Paid), and Approval Date Range (Select date range). Click Apply to activate filters or Clear to remove them.
- With the help of the Action column, you can delete to permanently remove the commission receipt.

- **UI Screenshot:** `commission-dash3.webp` — Commission ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash3.webp))

#### Commission Payments

- To create a new commission payment, click the ”Create” button at the top-right corner of the Manage Commission Payments page. Set the payment date, and select an agent from the dropdown (which comes from the sales agent Add-On) to specify who receives the payment.
- Choose a bank account from the dropdown (populated from the Account Add-On), and add a reference number to get the autofilled payment amount. At the end, add the note.
- The list page shows all commission payments in a table with columns for Payment Number, Payment Date, Agent, Amount, Status, and Actions.
- Use the Search bar to find specific payment records, and apply filters using the Agent dropdown (Filter by Agent), Status dropdown (Cleared, cancelled, pending), and Payment Date Range. Click Apply to activate filters or Clear to remove them.
- After approving the commission receipt status, when you create a payment in the Commission Payment section, the payment status will be shown below the payment fields. If the full payment is made, the status will change to Paid. If no action is taken on the payment, it will remain in the default Pending status. If a partial payment is made in the Allocation section, the payment status will be shown as Partially Paid.
- In the Action column, there is a Clear Status button. After clicking this button, you cannot edit the payment. The payment status then changes to Cleared. After that, you can cancel the payment using the options in the Action column. Once the payment is cancelled, you can view the full details of the commission payment by clicking the View button.

- **UI Screenshot:** `commission-dash4.webp` — Commission ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 6 product screenshots and 4 documentation visuals (recently refreshed in v8.3 with responsive and RTL layouts), the UI centers on three clean tabular management pages: Commission Plans, Commission Receipts, and Commission Payments. Each screen pairs a top-right Create modal trigger with top search/dropdown filter toolbars and structured data tables displaying clickable invoice links, color-coded status badges, and inline action buttons.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Tiered Commission: | `commission-dash1.webp` | Commission | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash1.webp) |
| 2 | Sales Invoice Commission | `commission-dash2.webp` | Commission | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash2.webp) |
| 3 | Managing Commission Receipts | `commission-dash3.webp` | Commission | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash3.webp) |
| 4 | Commission Payments | `commission-dash4.webp` | Commission | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/commission-dash/commission-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 19 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Commission Add-on : Commission Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Commission Add-on : Commission Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Commission Add-on : Commission Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Commission Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Credit Note Clawback & Partial Payment Pro-Rata Engine

Trigger automatic negative commission adjustments when a linked Sales Invoice is refunded, voided, or credited, and support cash-basis payout release proportional to customer invoice payments collected rather than posting alone.

### 6.2 [Security & Compliance] Immutable Receipt Ledger & Maker-Checker Payout Approval

Replace hard Delete actions on Commission Receipts with audit-logged voiding and enforce dual-control approval so the user who creates or edits a commission plan cannot self-approve disbursements.

### 6.3 [Architecture & API] Marginal vs. Cliff Tier Calculation Modes & Split Commissions

Extend the Tiered engine to distinguish progressive marginal tiers from retroactive cliff brackets, and allow multi-agent split percentages on a single Sales Invoice for collaborative enterprise deals.

### 6.4 [Master HRMS Integration] Direct Payroll Variable-Pay Sync for Internal Sales Staff

Allow approved Commission Receipts for internal employees to route directly into Master HRMS monthly payroll as taxable variable pay lines, reserving standalone bank vouchers solely for external contractors.
