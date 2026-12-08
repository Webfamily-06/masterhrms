# Budget Planner — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/budget-planner-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Budget Planner – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage budgets and financial plans in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/budget-planner-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BudgetPlanner |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 796 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Accounting, Account |
| **Detected UI Actions** | Create, Search, Edit, Approve, Delete, Filter |

---

## 2. End-to-End Functional Flow Explanation

Dependent on the Accounting Add-On, Budget Planner starts in Budget Period where finance leaders define a financial year and start/end dates, then advance the period through Draft -> Approved -> Active (a prerequisite for activating child budgets). Next, planners author budgets under Manage Budget—selecting the Budget Period, Budget Type (Operational, Capital, Cash Flow), and Total Amount—and route them through Approve and Activate actions recording the approver identity. Inside Budget Allocation, controllers distribute each budget's funds across specific Chart of Accounts lines. As operational expenses post as Accounting journal entries within the valid date range, the system automatically updates Spent Amount, recalculates Remaining Amount (Allocated - Spent), and generates historical Budget Monitoring snapshots displaying Variance % trends until the period is Closed.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Budget Period State Progression | Controller clicks Approve, Activate, or Close on a Budget Period row | Validates sequential state transition (Draft -> Approved -> Active -> Closed) and enforces child budget activation dependencies | Updates period status badge and unlocks activation of budgets belonging to that period |
| Budget Approval & Activation | Approver clicks Approve and then Activate on a Manage Budget row | Records Approved By user from User Management, locks baseline total, and activates spend tracking | Replaces Draft Edit/Delete controls with Active governance status and populates the Approved By column |
| Account Allocation Formula | Planner allocates funds to a Chart of Accounts code under Manage Budget Allocations | Binds the GL account to the active budget and evaluates Remaining Amount = Allocated Amount - Spent Amount | Displays Allocated, Spent, and Remaining columns in the allocations table with live recalculations |
| Journal-Driven Spend Sync & Variance Snapshot | A journal entry posts to a budgeted GL account within the Budget Period date bounds | Validates posting date against period Start/End Dates, aggregates spent amount, and calculates Variance % | Updates Budget Allocation spent figures and generates read-only Budget Monitoring rows highlighting positive under-spend or negative over-spend variance |


### Documented Data Table Schemas
- **Columns:** Period Name, Financial Year, Start Date, End Date, Status, and Actions
- **Columns:** Edit (modify period details), Approve (change status from Draft to Approved), Activate (set status to Active), Close (end the period), and Delete
- **Columns:** Budget Name, Period, Type, Total Amount, Status, Approved by, and Actions
- **Columns:** Budget, Account, Allocated Amount, Spent Amount, Remaining Amount, and Actions
- **Columns:** Budget, Date, Allocated, Spent, Remaining, and Variance %


### Documented Lifecycle & Status Transitions
- status from Draft to Approved), Activate (set status to Active), Close (end the period), and Delete

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Budget Planner is a comprehensive financial planning and monitoring Add-On that helps you create, manage, and track your organisation’s budgets throughout the year. It automatically monitors your spending against allocated budgets and provides real-time insights into your financial performance. Users can create budget periods, define specific budgets, allocate amounts to the chart of accounts, and receive automated spending tracking with variance analysis.

> [!NOTE]
> Note: This Add-On is dependent on the Accounting Add-On, so you need to activate it first to access all Budget Planner features.

### How To Install The Add-On?

To Set Up the Budget Planner Add-On, you can follow this link: Setup Add-On.

### How to use the Budget Planner Add-On?


#### Budget Period

- To create a new budget period, click the “Create” button at the top of the budget period page. Enter the period name, define the financial year, and set the start and end dates based on this date; your system calculates the budget yearly. The period is initially saved as Draft status.
- The list page shows all budget periods in a table with columns for Period Name, Financial Year, Start Date, End Date, Status, and Actions. You can use the Search to filter records.
- Budget periods follow a status flow from Draft to Approved to Active to Closed. Periods must be approved before budgets within them can be activated. Available actions in the Action column include Edit (modify period details), Approve (change status from Draft to Approved), Activate (set status to Active), Close (end the period), and Delete.

- **UI Screenshot:** `budget-planner-dash1.webp` — budget planner ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash1.webp))

#### Manage Budget

- To create a budget, click “Create” and enter the budget name, select the budget period from the dropdown(which comes from the budget period section), choose the budget type from the dropdown (optional, capital, cash flow), and set the total budget amount. Save the budget as Draft.
- The list page displays budgets with columns for Budget Name, Period, Type, Total Amount, Status, Approved by, and Actions. Search bar to find a specific budget record, use the available grid or list view toggle button.
- In the Actions column, you’ll get to see approve, edit, or delete buttons. When you click the approve button, edit, or delete, and converts to an active option. Clicking the active button automatically converts it into a close option. According to this action process, status changes based on your action.

- **UI Screenshot:** `budget-planner-dash2.webp` — budget planner ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash2.webp))

#### Budget Allocation

- To create a new budget allocation, click the green “Create” button at the top-right corner of the Manage Budget Allocations page. Select a budget from the dropdown (which comes from the budget section), choose an account from the dropdown (which is generated from the account Add-On), and enter the allocated amount.
- The list page shows all budget allocations in a table with columns for Budget, Account, Allocated Amount, Spent Amount, Remaining Amount, and Actions. Use the Search bar to find specific budget allocations, and apply filters using the Budget dropdown (Filter by Budget) and Account dropdown (Filter by Account). Click Apply to activate filters or Clear to remove them.
- Each budget allocation displays the allocated amount, tracks the spent amount, and calculates the remaining amount automatically (Remaining Amount = Allocated Amount – Spent Amount).
- Available actions in the Actions column include: edit to modify budget allocation details. Delete to remove budget allocation permanently.
- Budget allocations help distribute funds across different accounts within a budget and monitor spending against allocations. The Remaining Amount column provides quick visibility into available funds for each account allocation.

- **UI Screenshot:** `budget-planner-dash3.webp` — budget planner ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash3.webp))

#### Budget Monitoring

- The Budget Monitoring page provides a read-only view to track and analyze budget performance over time. Use the Search bar to find specific budget records, and apply filters using the Budget dropdown (Filter by Budget) and Date Range date picker to view budget data for specific periods. Click Apply to activate filters or Clear to remove them.
- The monitoring list page table displays columns for Budget, Date, Allocated, Spent, Remaining, and Variance %. Each row represents a snapshot of budget status at a specific date, showing how allocated amounts compare to spent amounts over time.
- The Remaining column shows unspent funds (Allocated – Spent), and the Variance % column indicates performance against the budget, with positive percentages showing under-spending and negative percentages showing over-spending.
- Budget monitoring entries are automatically generated based on budget allocations and spending activities. This page provides historical tracking and trend analysis to help identify spending patterns, monitor budget compliance, and make informed financial decisions. Use date range filtering to compare performance across different time periods.

- **UI Screenshot:** `budget-planner-dash4.webp` — budget planner ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash4.webp))

#### Integration Features

- Budget Planner integrates with your Chart of Accounts to link budgets to existing account structures. It connects to Journal Entries for automatic spending tracking from posted transactions.
- User Management tracks who created and approved budgets for accountability. Date range validation respects budget period dates to ensure accurate calculations and prevent tracking outside defined periods.


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product screenshots and 4 documentation images, Budget Planner uses four structured tabular workspaces—Budget Period, Manage Budget, Budget Allocation, and read-only Budget Monitoring—featuring consistent search bars, green top-right Create actions, explicit Approver tracking columns, and color-coded status/variance indicators refined across v8.0 and v8.2 UI updates.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Budget Period | `budget-planner-dash1.webp` | budget planner | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash1.webp) |
| 2 | Manage Budget | `budget-planner-dash2.webp` | budget planner | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash2.webp) |
| 3 | Budget Allocation | `budget-planner-dash3.webp` | budget planner | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash3.webp) |
| 4 | Budget Monitoring | `budget-planner-dash4.webp` | budget planner | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/budget-planner-dash/budget-planner-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 April 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Budget PlannerAdd-on : Budget Planner Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Budget Planner Add-on : Budget Planner Updated
- **v4.1** (May 17th 2024) [Added]: Add-on : Budget Planner Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Pre-Spend Encumbrance Checks and Soft/Hard Overspend Gates

Integrate budget availability checks upstream into Purchase Orders, Expense Claims, and Petty Cash approvals so requests pushing a GL account past 80% trigger warnings and requests exceeding 100% require CFO budget-override or inter-account reallocation.

### 6.2 [UX & UI] Monthly Spread Matrix and Visual Budget-vs-Actual Waterfall Charts

Replace flat lump-sum period allocations with a 12-month spreadsheet grid supporting seasonal spreads, rolling reforecasts (V1/V2/V3), and interactive variance waterfall charts on the Budget Monitoring page.

### 6.3 [Architecture & API] Multi-Dimensional Cost-Center, Branch, and Project Budgeting

Extend Budget Allocation beyond pure GL Account mapping to support compound dimensions (Department + Branch + Project + GL Account) so multi-department organizations can isolate spending ownership accurately.

### 6.4 [Security & Compliance] Segregation of Duties and Immutable Budget Amendment Logs

Enforce that a budget's creator cannot self-approve their own budget, and require formal versioned Budget Transfer / Amendment requests rather than silent Edit mutations on active allocations.

### 6.5 [Master HRMS Integration] Headcount-Driven Workforce and Payroll Budget Planning

Link Master HRMS headcount plans, approved job requisitions, and salary bands directly to Operational Budget lines so every new hire or salary revision dynamically updates forecasted payroll burn against the annual HR budget.
