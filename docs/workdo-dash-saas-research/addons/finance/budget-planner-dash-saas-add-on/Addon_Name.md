# Budget Planner — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Budget Planner |
| **Full Marketplace Title** | Budget Planner – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Budgeting Software for Forecast and Spend Tracking |
| **Slug / Product ID** | `budget-planner-dash-saas-add-on` (WP ID: `12462`) |
| **Primary Category** | Finance (`finance`) |
| **All Categories** | Finance |
| **Catalog Popularity Rank** | #64 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 82 sales · 4.8/5 (12 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 29 April 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/budget-planner-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/budget-planner-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BudgetPlanner |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 796 Words |

---

## 2. Core Add-On Function

The Budget Planner Add-On delivers structured financial planning, account-level fund allocation, and real-time spend-versus-budget variance monitoring built directly onto the WorkDo Dash SaaS Accounting module. Supporting operational, capital, and cash flow budgets with formal Draft-to-Active approval workflows, it synchronizes actual expenditure directly from posted Chart of Accounts journal entries to prevent overspending.

### Primary Roles & Actors
- **Chief Financial Officer**
- **FP&A / Financial Planning Analyst**
- **Department Head / Cost-Center Owner**
- **Finance Controller**

### Key Functional Capabilities
- Fiscal Budget Period governance following a strict four-state lifecycle (Draft -> Approved -> Active -> Closed) enforcing date-range boundaries
- Multi-type Budget creation supporting Operational, Capital, and Cash Flow budgets tied to approved Budget Periods with creator and approver accountability
- Account-level Budget Allocation mapping specific monetary ceilings directly to Accounting Chart of Accounts lines with live Remaining Amount calculations (Allocated - Spent)
- Automated real-time expenditure synchronization pulling actual spend directly from posted Accounting Journal Entries without manual expense re-entry
- Read-only Budget Monitoring ledger capturing historical date snapshots of Allocated, Spent, Remaining, and Variance % (positive for underspend, negative for overspend)
- Searchable, date-validated filtering across periods, budgets, allocations, and monitoring snapshots ensuring period integrity

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account`

---

## 3. High-Level Add-On Flow

Dependent on the Accounting Add-On, Budget Planner starts in Budget Period where finance leaders define a financial year and start/end dates, then advance the period through Draft -> Approved -> Active (a prerequisite for activating child budgets). Next, planners author budgets under Manage Budget—selecting the Budget Period, Budget Type (Operational, Capital, Cash Flow), and Total Amount—and route them through Approve and Activate actions recording the approver identity. Inside Budget Allocation, controllers distribute each budget's funds across specific Chart of Accounts lines. As operational expenses post as Accounting journal entries within the valid date range, the system automatically updates Spent Amount, recalculates Remaining Amount (Allocated - Spent), and generates historical Budget Monitoring snapshots displaying Variance % trends until the period is Closed.

```mermaid
flowchart TD
  A["Enable Accounting and Chart of Accounts"] --> B["Create Budget Period and Approve to Active"]
  B --> C["Create Operational, Capital, or Cash Flow Budget"]
  C --> D["Approve and Activate Budget with Approver Audit"]
  D --> E["Allocate Budget Amounts to GL Accounts"]
  E --> F["Sync Actual Spend from Posted Journal Entries"]
  F --> G["Compute Remaining Balance and Variance Percentage"]
  G --> H["Review Historical Budget Monitoring and Close Period"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Budget Period State Progression | Controller clicks Approve, Activate, or Close on a Budget Period row | Validates sequential state transition (Draft -> Approved -> Active -> Closed) and enforces child budget activation dependencies | Updates period status badge and unlocks activation of budgets belonging to that period |
| Budget Approval & Activation | Approver clicks Approve and then Activate on a Manage Budget row | Records Approved By user from User Management, locks baseline total, and activates spend tracking | Replaces Draft Edit/Delete controls with Active governance status and populates the Approved By column |
| Account Allocation Formula | Planner allocates funds to a Chart of Accounts code under Manage Budget Allocations | Binds the GL account to the active budget and evaluates Remaining Amount = Allocated Amount - Spent Amount | Displays Allocated, Spent, and Remaining columns in the allocations table with live recalculations |
| Journal-Driven Spend Sync & Variance Snapshot | A journal entry posts to a budgeted GL account within the Budget Period date bounds | Validates posting date against period Start/End Dates, aggregates spent amount, and calculates Variance % | Updates Budget Allocation spent figures and generates read-only Budget Monitoring rows highlighting positive under-spend or negative over-spend variance |


### Documented State Transitions
- status from Draft to Approved), Activate (set status to Active), Close (end the period), and Delete

---

## 5. Changelog & Version History

- **Published:** 29 April 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Budget PlannerAdd-on : Budget Planner Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Budget Planner Add-on : Budget Planner Updated |
| `v4.1` | May 17th 2024 | Added | Add-on : Budget Planner Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Pre-Spend Encumbrance Checks and Soft/Hard Overspend Gates**
   Integrate budget availability checks upstream into Purchase Orders, Expense Claims, and Petty Cash approvals so requests pushing a GL account past 80% trigger warnings and requests exceeding 100% require CFO budget-override or inter-account reallocation.

2. **[UX & UI] Monthly Spread Matrix and Visual Budget-vs-Actual Waterfall Charts**
   Replace flat lump-sum period allocations with a 12-month spreadsheet grid supporting seasonal spreads, rolling reforecasts (V1/V2/V3), and interactive variance waterfall charts on the Budget Monitoring page.

3. **[Architecture & API] Multi-Dimensional Cost-Center, Branch, and Project Budgeting**
   Extend Budget Allocation beyond pure GL Account mapping to support compound dimensions (Department + Branch + Project + GL Account) so multi-department organizations can isolate spending ownership accurately.

4. **[Security & Compliance] Segregation of Duties and Immutable Budget Amendment Logs**
   Enforce that a budget's creator cannot self-approve their own budget, and require formal versioned Budget Transfer / Amendment requests rather than silent Edit mutations on active allocations.

5. **[Master HRMS Integration] Headcount-Driven Workforce and Payroll Budget Planning**
   Link Master HRMS headcount plans, approved job requisitions, and salary bands directly to Operational Budget lines so every new hire or salary revision dynamically updates forecasted payroll burn against the annual HR budget.
