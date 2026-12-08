# Retainer — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Retainer |
| **Full Marketplace Title** | Retainer – Dash SaaS Add-On |
| **SEO Positioning Headline** | Retainer Billing Software for Agency Client Agreements |
| **Slug / Product ID** | `retainer-dash-saas-add-on` (WP ID: `2913`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #50 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 108 sales · 4.8/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/retainer-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/retainer-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Retainer |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1151 Words |

---

## 2. Core Add-On Function

The Retainer Add-On manages upfront client deposit and recurring service/product retainer agreements in WorkDo Dash SaaS, covering warehouse-linked line-item drafting, multi-stage client lifecycle tracking, partial and full payment allocation, and seamless conversion into sales invoices. It provides agencies and service providers with strict visibility over unbilled client advances, payment clearance, and revenue recognition within the Accounting and Double Entry ledgers.

### Primary Roles & Actors
- **Agency Account Manager**
- **Accounts Receivable Specialist**
- **Finance Controller**
- **Client / External Customer**
- **Warehouse & Catalog Administrator**

### Key Functional Capabilities
- Structured retainer drafting with immutable auto-generated numbering (RET-YYYY-MM-XXX), customer selection, retainer/due dates, and warehouse-filtered product/service line items with prices, quantities, discounts, and taxes
- Defined multi-stage status state machine progressing from Draft -> Sent -> Accepted or Rejected -> Partial/Paid -> Converted to Invoice
- Context-aware row actions dynamically gated by retainer status (Edit/Delete/Send in Draft; PDF Print/Download, Accept/Reject, Payment Allocation, and Invoice Conversion in subsequent states)
- Dedicated Retainer Payments ledger enabling full or partial cash collection allocated to specific Accepted retainers and linked to Accounting bank accounts
- Payment clearing controls exposing Mark as Cleared, Cancel Payment, View, and Delete actions alongside overdue due-date indicators
- Direct Accounting and Double Entry integration auto-posting Retainer Payment and Retainer-to-Sales-Invoice journal entries

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Project` · `Sales` · `Inventory` · `Invoice` · `Retainer`

---

## 3. High-Level Add-On Flow

Prerequisites require configuring Warehouses under Purchase and Products/Services with default sale prices under Product & Service. Account managers create a retainer in Retainers -> Create by picking a Client, Warehouse, dates, and adding warehouse-available items; the system assigns an immutable RET-YYYY-MM-XXX identifier and saves it in Draft status. Sending the retainer transitions it to Sent (generating downloadable PDFs), after which it is marked Accepted or Rejected. Under Retainer Payments, finance clerks select a Client to surface only Accepted outstanding retainers, allocate partial or full receipts against a Bank Account, and trigger Mark as Cleared—automatically updating retainer status to Partial or Paid. Finally, once services are delivered or billed, staff convert the retainer into a formal Sales Invoice, updating the retainer state to Converted and synchronizing accounting entries.

```mermaid
flowchart TD
  A["Configure Warehouses and Product/Service Catalog"] --> B["Create Retainer RET-YYYY-MM-XXX in Draft"]
  B --> C["Send Retainer PDF to Customer"]
  C --> D{"Customer Decision"}
  D -->|"Rejected"| E["Mark Status Rejected"]
  D -->|"Accepted"| F["Record Partial or Full Retainer Payment"]
  F --> G["Mark Payment Cleared and Update Partial/Paid"]
  G --> H["Convert Retainer to Sales Invoice Status Converted"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Warehouse-Filtered Item Selection | User selects a Warehouse in Create Retainer form | Filters Product & Service catalog to items available in the chosen warehouse and locks auto-numbering pattern RET-YYYY-MM-XXX | Populates the item dropdown dynamically and calculates line totals, discounts, taxes, and grand total as items are added |
| Status-Driven Action Gating | Retainer transitions from Draft to Sent, Accepted, Partial/Paid, or Converted | Evaluates allowed state-machine operations for the retainer's current status and compares Due Date against current date | Renders color-coded status badges, Overdue flags on past-due records, and hides destructive actions (like Edit/Delete) once sent |
| Outstanding Retainer Lookup for Payment | Finance clerk opens Create Retainer Payment and picks a Customer | Queries only Accepted retainers with remaining unpaid balance belonging to that client | Displays the Outstanding Retainers panel with Add allocation buttons linked to the chosen Bank Account |
| Payment Clearing & Status Recalculation | Clerk clicks Mark as Cleared on a Retainer Payment row | Marks receipt cleared, recalculates cumulative paid amount vs retainer total, and posts Retainer Payment accounting journal | Transitions parent retainer status to Partial (if balance remains) or Paid (if settled in full) |
| Sales Invoice Conversion | User clicks Convert to Invoice on an accepted/paid retainer | Copies customer, items, tax, and advance payment allocations into a linked Sales Invoice and fires Double Entry Retainer-to-Invoice posting | Creates the new Sales Invoice and marks the retainer status as Converted |


### Documented State Transitions
- status becomes Accepted
- status changes to Rejected
- status changes to Partial if some payment is received or Paid if the retainer is fully paid
- status becomes Converted

---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Retainer Add-on : Retainer Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Retainer Add-on : Retainer Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Retainer Updated |
| `v6.3` | May 14th 2025 | Updated | Add-on : Retainer Updated |
| `v5.7` | January 10th 2025 | Updated | Add-on : Retainer Updated |
| `v1.4` | Jul 11th 2023 | Added | Add-on : Retainer Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Progressive Retainer Drawdown Across Multiple Invoices**
   Allow an upfront client retainer deposit to be drawn down incrementally across multiple monthly invoices or approved timesheet batches—tracking remaining unearned liability balance—rather than forcing a single one-time full conversion.

2. **[UX & UI] Decouple Service Retainers From Mandatory Warehouse Selection**
   Make Warehouse selection optional for pure intangible/service retainers (such as legal, consulting, or staffing retainers) so agencies are not forced to configure dummy Purchase Warehouses before billing services.

3. **[Architecture & API] Client Self-Service Portal Approval and Online Payment Links**
   Expose a tokenized client portal link on Sent retainers so customers can review line items, digitally Accept/Reject with comments, and pay the retainer deposit directly via Stripe/PayPal with automatic payment clearing.

4. **[Security & Compliance] Unearned Revenue Liability Tracking (ASC 606 / IFRS 15)**
   Enforce booking cleared retainer payments into a Deferred/Unearned Revenue liability account until milestone delivery or invoice conversion recognizes revenue, preventing premature income overstatement.

5. **[Master HRMS Integration] Dedicated Team Retainer Allocation and Utilization Burn Tracking**
   Connect client retainer agreements to Master HRMS employee project allocations and Timesheet hours so agencies see live retainer hours burned vs contracted monthly hours and get early overage alerts.
