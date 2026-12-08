# Commission — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Commission |
| **Full Marketplace Title** | Commission – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sales Commission Management Software for Payout Rules |
| **Slug / Product ID** | `commission-dash-saas-add-on` (WP ID: `4805`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #34 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 132 sales · 4.7/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 19 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/commission-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/commission-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Commission |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 994 Words |

---

## 2. Core Add-On Function

The Commission add-on automates sales incentive calculations, receipt tracking, and disbursement workflows directly inside WorkDo Dash SaaS. By embedding commission plan and agent selection into standard Sales Invoices, it eliminates manual spreadsheet reconciliations and enforces transparent payout governance across Percentage, Fixed, and Tiered incentive structures. It connects commercial deal closure to treasury disbursement via bank accounts managed in the Account add-on.

### Primary Roles & Actors
- **Sales Manager**
- **Sales Agent**
- **Finance & Accounts Officer**
- **Workspace Administrator**

### Key Functional Capabilities
- Configurable Commission Plans supporting Percentage (Sale Amount x Rate%), Fixed Amount per sale, and multi-bracket Tiered structures (Min/Max Amount brackets)
- Direct Sales Invoice hook that auto-calculates and generates Commission Receipts upon invoice posting when both Plan and Agent are assigned
- Commission Receipts ledger tracking clickable Invoice Number links, Sale Amount, Commission Rate, Commission Amount, Status, and Approval Date
- Multi-dimensional filtering across Plans (agent, status, type) and Receipts/Payments (invoice, agent, plan, approval status, payment date range)
- Bank-linked Commission Payments disbursement workflow drawing accounts from the Account add-on with reference numbers and status states (Pending, Cleared, Cancelled)

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Sales` · `Invoice` · `Deal`

---

## 3. High-Level Add-On Flow

Administrators begin by configuring Commission Plans with unique plan codes, active lifecycle states (Active, Inactive, Expired), user assignments, and payout rules (Percentage, Fixed, or progressive Tier brackets). During daily commercial operations, staff select an eligible Commission Plan and Sales Agent while creating a Sales Invoice; once posted, the module automatically evaluates the rule formula and writes a Commission Receipt linked to the invoice. Finance reviewers inspect, filter, and approve earned Commission Receipts, then issue Commission Payments by selecting the agent, payment date, and bank account from the Account add-on, tracking each payout through Pending, Cleared, or Cancelled states.

```mermaid
flowchart TD
  A["Define Commission Plan (Percentage, Fixed, or Tiered)"] --> B["Assign Plan & Sales Agent on Sales Invoice"]
  B --> C["Post Sales Invoice"]
  C --> D["Auto-Calculate & Create Commission Receipt"]
  D --> E["Review & Approve Commission Receipt"]
  E --> F["Create Commission Payment via Account Bank"]
  F --> G["Reconcile Payout Status (Pending, Cleared, Cancelled)"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Commission Plan Configuration | Admin clicks Create on Manage Commission Plans and submits Plan Name, unique Plan Code, type (Percentage, Fixed, Tiered), and bracket rates | Validates plan code uniqueness, verifies tier Min/Max bracket bounds, and persists plan status (Active, Inactive, or Expired) with assigned users | Renders the new plan row in the Commission Plans table with status badge and makes the plan selectable inside the Sales Invoice dropdown |
| Sales Invoice Commission Trigger | User posts a Sales Invoice with both a Commission Plan and an Agent selected | Evaluates the invoice sale amount against the assigned plan formula (flat percentage, fixed value, or matching tier bracket) and computes commission earnings | Automatically creates a linked Commission Receipt record showing clickable invoice number, sale amount, applied rate, and computed commission amount |
| Commission Receipt Review & Filtering | Finance manager enters an invoice number in Search or applies Agent, Commission Plan, Approval Status, or Date filters | Queries the Commission Receipts ledger with compound predicates and updates record approval timestamps upon approval action | Filters the receipt table in real time and marks approved records eligible for disbursement while exposing deletion controls for invalid entries |
| Commission Payment Disbursement | Accountant clicks Create on Manage Commission Payments, picks an Agent, Bank Account from Account Add-On, and enters Reference Number | Fetches approved unpaid commission totals for the selected agent, auto-populates the payout amount, and creates a sequential Payment Number record | Adds the transaction to the Commission Payments table under Pending, Cleared, or Cancelled status with bank reference audit notes |


---

## 5. Changelog & Version History

- **Published:** 19 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Commission Add-on : Commission Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Commission Add-on : Commission Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Commission Add-on : Commission Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Commission Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Credit Note Clawback & Partial Payment Pro-Rata Engine**
   Trigger automatic negative commission adjustments when a linked Sales Invoice is refunded, voided, or credited, and support cash-basis payout release proportional to customer invoice payments collected rather than posting alone.

2. **[Security & Compliance] Immutable Receipt Ledger & Maker-Checker Payout Approval**
   Replace hard Delete actions on Commission Receipts with audit-logged voiding and enforce dual-control approval so the user who creates or edits a commission plan cannot self-approve disbursements.

3. **[Architecture & API] Marginal vs. Cliff Tier Calculation Modes & Split Commissions**
   Extend the Tiered engine to distinguish progressive marginal tiers from retroactive cliff brackets, and allow multi-agent split percentages on a single Sales Invoice for collaborative enterprise deals.

4. **[Master HRMS Integration] Direct Payroll Variable-Pay Sync for Internal Sales Staff**
   Allow approved Commission Receipts for internal employees to route directly into Master HRMS monthly payroll as taxable variable pay lines, reserving standalone bank vouchers solely for external contractors.
