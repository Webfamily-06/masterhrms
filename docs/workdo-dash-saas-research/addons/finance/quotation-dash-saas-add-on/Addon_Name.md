# Quotation — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Quotation |
| **Full Marketplace Title** | Quotation – Dash SaaS Add-On |
| **SEO Positioning Headline** | Quotation Management Software for Sales Proposal Tracking |
| **Slug / Product ID** | `quotation-dash-saas-add-on` (WP ID: `12354`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #55 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 102 sales · 4.7/5 (12 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 April 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/quotation-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/quotation-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Quotation |
| **Captured Media Assets** | 6 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 21 Sections · 1127 Words |

---

## 2. Core Add-On Function

The Quotation Add-On orchestrates the commercial pre-sales quoting workflow in WorkDo Dash SaaS—from warehouse stock-validated quote drafting and formal parent-child revision control through customer approval and single-click conversion into sales invoices. With structured numbering (QT-YYYY-MM-XXX), status-locked lifecycle governance, and version rollback capabilities, it eliminates quoting errors and accelerates quote-to-cash cycles.

### Primary Roles & Actors
- **Sales Representative**
- **Sales Operations Manager**
- **Customer / Buyer**
- **Accounts Receivable Clerk**
- **Warehouse Inventory Coordinator**

### Key Functional Capabilities
- Automated sequential quotation numbering (QT-YYYY-MM-XXX) with multi-tax per-line calculations, line-item Discount %, and live Subtotal/Discount/Tax/Grand Total rollups
- Real-time warehouse stock filtering exposing only in-stock products for the chosen warehouse during item selection, plus inline Create Customer and Create Warehouse shortcuts
- Strict lifecycle state machine covering Draft, Sent (edit-locked), Accepted, Rejected, and Converted statuses with automated email notifications on status changes
- Parent-child Revision Management & Version Control enabling new numbered revisions from Sent, Accepted, or Rejected quotations while preserving audit trails, version diffs, and rollback
- Independent quotation Duplication from any status to accelerate repeat proposals for other customers
- Single-use Accepted-to-Sales-Invoice conversion with confirmation prompt transferring all customer, item, discount, and tax details into Accounting

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Project` · `Sales` · `Inventory` · `Invoice`

---

## 3. High-Level Add-On Flow

After configuring Warehouses and stocked Products/Services, sales reps open Create Quotation, pick Quotation/Due Dates, Customer, and Warehouse (with inline quick-create links), and add stocked line items with Qty, Unit Price, and Discount %. The system generates a QT-YYYY-MM-XXX number in Draft status (allowing Edit, Delete, Duplicate, PDF Download, and Send). Clicking Send Quotation notifies the customer and locks the draft against editing; from Sent status, users can Approve (Accepted) or Reject. For Sent, Accepted, or Rejected quotes needing repricing, reps click Create Revision on the detail page to spawn a tracked child version starting from Revision 1. Once a quote reaches Accepted, clicking Convert to Invoice (after confirming the guard prompt) creates a linked Sales Invoice once and transitions the quotation permanently to Converted.

```mermaid
flowchart TD
  A["Select Customer and Warehouse Stock"] --> B["Draft Quotation QT-YYYY-MM-XXX with Tax and Discount"]
  B --> C["Send Quotation PDF and Lock Edits"]
  C --> D{"Customer Response"}
  D -->|"Needs Repricing"| E["Create Child Revision Version"]
  E --> C
  D -->|"Rejected"| F["Status Rejected Duplicate or Revise"]
  D -->|"Accepted"| G["Confirm Convert to Sales Invoice"]
  G --> H["Generate Linked Sales Invoice Status Converted"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Stock-Gated Item Selection | User selects a Warehouse in the Create Quotation form | Queries live warehouse inventory balances and filters out zero-stock SKUs | Displays only available warehouse products in the item dropdown and dynamically computes Tax, Discount, and Total per line |
| Send & Edit Immutability Lock | User clicks Sent Quotation on a Draft card or list row | Transitions status from Draft to Sent, dispatches automated customer email notification, and disables edit/delete mutations | Updates card action row to Download PDF, Approve, Reject, Duplicate, and Create Version while locking record edits |
| Parent-Child Revision Creation | User clicks Create Revision on a Sent, Accepted, or Rejected quotation detail page | Validates non-Draft status, increments revision number, links child record to parent quotation, and snapshots original audit history | Generates a new editable revision draft preserving parent linkage and version comparison history |
| One-Time Invoice Conversion | User clicks Convert to Invoice on an Accepted quotation and confirms the modal prompt | Verifies Accepted status and single-conversion guard, copies line items/taxes/customer to Sales Invoice, and marks quote Converted | Creates the Sales Invoice in Accounting/Sales and disables subsequent re-conversion on the quotation |
| Independent Duplication | User clicks Duplicate from any quotation status | Clones line items and terms under a fresh QT-YYYY-MM-XXX identifier with no parent revision link | Creates a standalone Draft quotation ready for reuse with another customer |


### Documented State Transitions
- status changes to Sent and the quotation can no longer be edited
- status becomes Accepted
- status becomes Rejected
- status changes to Converted

---

## 5. Changelog & Version History

- **Published:** 24 April 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Quotation Add-on : Quotation Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Quotation Updated |
| `v4.0` | April 26th 2024 | Added | Add-on : Quotation Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Auto-Expiration Scheduler and Soft Stock Reservation**
   Automatically transition unaccepted Sent quotations past their Due/Expiry Date to an Expired status with optional reminder nudges, and support soft inventory reservation holds while high-value quotes await buyer sign-off.

2. **[UX & UI] Interactive Customer Quote Portal with Optional Line Items**
   Provide a shareable web quote link where buyers can toggle optional add-on line items, adjust quantities within rep-defined bounds, e-sign approval directly, and trigger instant invoice conversion without manual rep status clicks.

3. **[Security & Compliance] Discount-Threshold Margin Guardrails and Approval Routing**
   Enforce configurable floor-margin and maximum Discount % rules per role so quotations exceeding rep discount authority automatically route to a Sales Manager for approval before Send Quotation unlocks.

4. **[Architecture & API] Unify Overlap Between Standalone Quotation Add-On and Sales CRM Quotes**
   Consolidate the standalone Quotation Add-On (QT-YYYY-MM-XXX with revisions) and the separate Quotes submodule inside the Sales Add-On onto a single canonical Quote aggregate so opportunities, revisions, and invoices never diverge.

5. **[Master HRMS Integration] Resource-Rate Quoting and Sales Commission Attribution**
   Pull employee role billable rates from Master HRMS for professional-services quotes and propagate quotation creator/owner attribution onto converted Sales Invoices for accurate automated sales commission calculation.
