# Sales Agent — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sales Agent |
| **Full Marketplace Title** | Sales Agent – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sales Agent Management Software for Field Sales Teams |
| **Slug / Product ID** | `sales-agent-dash-saas-add-on` (WP ID: `5018`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #39 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 127 sales · 4.9/5 (9 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 October 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sales-agent-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sales-agent-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SalesAgent |
| **Captured Media Assets** | 9 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 17 Sections · 2538 Words |

---

## 2. Core Add-On Function

The Sales Agent add-on provides a full commercial field-force management suite covering geographic sales territories, multi-tier and hybrid commission structures, customer-to-agent account ownership, quota tracking, manual adjustments, and partial/full payment allocations. Unlike the simpler Commission module, it models agent employment lifecycles (Internal, External, Freelance) and automatically attributes posted Sales Invoices via customer ownership rather than manual per-invoice selection. It gives sales leadership real-time quota attainment analytics and strict financial approval controls.

### Primary Roles & Actors
- **Sales Operations Manager**
- **Field Sales Agent**
- **Finance Approver**
- **Territory Director**

### Key Functional Capabilities
- Sales Agent Dashboard with KPI cards, Agent Performance & Commission Trends horizontal bar chart, and Territory Distribution donut chart
- Hierarchical Sales Territory registry down to Region, Country, State, City, and Postal Codes with list/grid view toggles
- Four commission plan models (Percentage, Fixed, Tiered, Hybrid base + tier bonus) across Gross Sales, Net Sales, or Profit Margin and Monthly/Quarterly/Yearly frequencies
- Agent profile lifecycle with auto-generated unique Agent Codes, bank routing details, customer ownership assignments, and quota targets with live invoice attainment progress
- Commission Adjustments approval queue (Pending, Approved, Rejected) and multi-invoice Payment Allocation screen supporting full or partial payouts

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Sales` · `Invoice`

---

## 3. High-Level Add-On Flow

Setup begins by creating geographic Sales Territories and configuring Commission Plans (Percentage, Fixed, Tiered, or Hybrid) with calculation bases, min/max guardrails, and non-overlapping tiers. Admins register Sales Agents linked to base users (auto-generating Agent Codes, recording employment status, territory, plan, and bank coordinates), map Customers to Agents, and establish Monthly/Quarterly/Yearly Sales Targets. When a Sales Invoice is posted for an assigned customer, the engine verifies the agent is Active and the plan is valid, computes the commission, and increments the agent's Sales Target achievement bar. Managers review Commission Calculations, approve or reject manual Commission Adjustments, allocate full or partial unpaid balances into Commission Payments, and run date-bounded Sales Agent Performance Reports.

```mermaid
flowchart TD
  A["Setup Sales Territories & Commission Plans"] --> B["Onboard Sales Agents & Assign Customers"]
  B --> C["Set Periodic Sales Targets"]
  C --> D["Post Customer Sales Invoice"]
  D --> E["Auto-Calculate Commission & Update Target Progress"]
  E --> F["Approve or Reject Commission Adjustments"]
  F --> G["Allocate Unpaid Balances to Commission Payment"]
  G --> H["Generate Agent Performance Reports"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Sales Agent Registration | Admin selects a base User, Agent Type (Internal/External/Freelance), Territory, Commission Plan, and bank info on Manage Sales Agents | Auto-generates a unique sequential Agent Code, validates employment dates, and binds territory and payout metadata to the user account | Displays the agent with avatar, generated Agent Code, and Active/Inactive/Suspended/Terminated badge in the agent directory |
| Invoice Posting & Target Progress Update | A Sales Invoice is posted for a customer mapped in Sales Agent Customers | Resolves the assigned agent, validates Active employment and active plan effective dates, applies Percentage/Fixed/Tiered/Hybrid math (Gross, Net, or Margin), and adds invoice value to active Sales Target achievement | Creates a Commission Calculation row and updates the Progress percentage indicator on the Sales Targets table and dashboard charts |
| Commission Adjustment Approval | Manager clicks Approve or Reject in the Actions column of a Pending Commission Adjustment record | Transitions adjustment state from Pending to Approved or Rejected and includes approved deltas in the agent's payable balance | Updates the status badge immediately and reflects approved bonus or clawback adjustments in the payment allocation pool |
| Partial or Full Payment Allocation | Finance officer selects a Sales Agent on Create Commission Payment and selects or edits amounts across unpaid commission items | Loads all unpaid commission records for the agent, validates allocated line amounts against outstanding balances, and recalculates total Payment Amount in real time | Generates a sequential payment record, locks cleared allocations upon payment clearing, and updates remaining unpaid balances |
| Performance Report Generation | Director selects a Sales Agent and Start/End date range and clicks Generate Reports | Aggregates total commission earned, paid disbursements, and pending balances across the selected date window | Renders a synchronized visual performance chart alongside a tabular breakdown of commissions, payments, and pending totals |


### Documented State Transitions
- status from the dropdown (Active or Inactive)
- Status from the dropdown (Active, Inactive, suspended, Terminated)
- Status from the dropdown (Active, Inactive)
- status from the dropdown (Active, Completed, or Cancelled)
- status from the dropdown, and set the payment date range

---

## 5. Changelog & Version History

- **Published:** 25 October 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Sales Agent Add-on : Sales Agent Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Sales Agent Add-on : Sales Agent Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Sales Agent Updated |
| `v6.0` | March 3rd 2025 | Updated | Add-on : Sales Agent Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Sales Agent Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Prevent Overlapping Postal Codes & Duplicate Customer Ownership**
   Enforce server-side geospatial/postal-code conflict validation across territories and effective-dated customer ownership transfers so historical invoices stay attributed to the original agent after territory realignment.

2. **[UX & UI] Self-Service Agent Statement Portal & Real-Time Quota Simulator**
   Add a scoped agent portal showing their pipeline-to-tier accelerator progress and downloadable PDF commission statements per pay period, reducing finance inquiry tickets.

3. **[Security & Compliance] Encrypt Bank Routing Details & Enforce Adjustment Reason Codes**
   Store agent account and routing numbers encrypted at rest with masked UI display, and require structured reason codes plus supporting file attachments for every manual Commission Adjustment.

4. **[Master HRMS Integration] Unified Employee/Contractor Directory & Payroll/AP Routing**
   Synchronize Internal agents directly with Master HRMS employee records (auto-suspending commission accrual upon offboarding/termination) while routing External/Freelance payouts to Accounts Payable with 1099/withholding tax tracking.

5. **[Workflow & Automation] Automated Period-End Statement Generation & Approval Escalation**
   Add scheduled batch jobs matching each plan's Payment Frequency (Monthly/Quarterly/Yearly) to lock period calculations, generate draft payout batches, and route manager approval reminders automatically.
