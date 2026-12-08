# Financial Goal — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/financial-goal-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Financial Goal – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to set, track, and manage financial goals in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/financial-goal-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Goal |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1033 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Accounting, Account |
| **Detected UI Actions** | Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Financial Goal requires the Accounting Add-On to be active (otherwise it stays hidden from navigation). Setup starts in Managing Categories where finance admins define active category codes. Next, users create objectives in Manage Goals by selecting a Goal Type (Savings, Debt Reduction, etc.), Category, Priority, Start/Target Dates, and Target Amount, and optionally break large objectives into staged checkpoints under Manage Milestones (saved initially as Pending). As funds move, Manage Contributions logs deposits or debt payments either automatically from linked Accounting General entries or via Manual Entry, updating the goal's Current Amount and automatically flipping crossed Milestones to Achieved. Finally, analysts record or review pace checkpoints in Managing Tracking—monitoring Progress %, Days Left, Projected Completion Date, and On Track/Behind/Critical statuses.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Accounting Prerequisite"] --> B["Create Financial Goal Categories"]
  B --> C["Define Goal with Type, Target Amount and Priority"]
  C --> D["Add Pending Sub-Milestones"]
  D --> E["Record Automated Ledger or Manual Contributions"]
  E --> F["Recalculate Progress Bar and Auto-Achieve Milestones"]
  F --> G["Log Tracking Snapshots with Days Left and Health Status"]
  G --> H["Monitor On Track, Behind, or Critical Variance"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dependency Visibility Gate | User opens workspace navigation after installing Financial Goal | Checks whether the Accounting Add-On is enabled for the active tenant | Displays Financial Goal sub-menus only when Accounting is active; hides the module completely when Accounting is inactive |
| Goal Progress Computation | Goal Current Amount is updated via contribution or edit | Calculates completion ratio using (Current Amount / Target Amount) x 100 | Renders an updated color-coded progress bar and percentage inside the Manage Goals table |
| Automated Milestone Achievement | Goal Current Amount equals or exceeds a child milestone's Target Amount | Compares updated goal balance against all Pending milestones linked to that goal | Automatically transitions qualifying milestones from Pending to Achieved and records Achieved Amount and Achieved Date |
| Dual-Source Contribution Ingestion | User records a linked transaction in General Accounting or submits a Manual Entry in Manage Contributions | Tags the contribution source type (system vs manual), validates target goal linkage, and appends to contribution history | Displays the new row in Manage Contributions (Goal, Date, Amount, Type, Notes) and updates associated goal totals |
| Health & Pace Tracking | Analyst creates a tracking snapshot in Managing Tracking | Captures point-in-time contribution, current amount, progress %, days remaining, projected completion date, and status | Lists the checkpoint with color-coded On Track, Behind, or Critical status badge for executive trend review |


### Documented Data Table Schemas
- **Columns:** Category Name, Category Code, Description, Is Active, and Actions
- **Columns:** View to see the milestones data, Edit to modify milestone details and Delete to remove the milestone permanently
- **Columns:** Goal Name, Category, Type, Target Amount, Current Amount, Progress, Target Date, Priority, Status, and Actions
- **Columns:** Goal, Milestone Name, Target Amount, Achieved Amount, Achieved Date, Target Date, Status, and Actions
- **Columns:** View to see the milestones data, Edit to modify milestone details and Delete to remove the milestone permanently
- **Columns:** Goal, Date, Amount, Type, Notes, and Actions
- **Columns:** Goal, Date, Contribution, Current Amount, Progress, Days Left, Status, and Actions


### Documented Lifecycle & Status Transitions
- status from the dropdown (on track, behind, critical)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Financial Goal is a goal-setting and tracking Add-On designed to help you define, monitor, and achieve financial objectives across savings, debt reduction, and expense management. The Add-On automatically tracks progress through account linkage, calculates projections based on contribution patterns, and provides real-time insights to keep you on target. Core features include goal categorization, milestone tracking, automatic contribution recording from journal entries, intelligent progress monitoring, and comprehensive reporting with status indicators showing whether you’re ahead, on track, behind, or critical.

> [!NOTE]
> Note: The Goal Add-On will be visible only if the Accounting Add-On is enabled. If the Accounting Add-On is not enabled, the Goal Add-On will not be shown.

### How To Install The Add-On?

To Set Up the Financial Goal Add-On, you can follow this link: Setup Add-On.

### How to Use the Financial Goal Add-On?


#### Managing Categories

- To create a new category, click the “Create” button at the top-right corner of the Manage Categories page. Enter the category name, and enter the category code. Add a description to explain the category’s purpose. Use the Is Active toggle switch to set the category status (enabled by default).
- The list page shows all categories in a table with columns for Category Name, Category Code, Description, Is Active, and Actions. Use the Search bar to find specific categories, and apply filters using the Is Active dropdown to show active or inactive categories. Click Apply to activate filters or Clear to remove them.
- Available actions in the Actions column include View to see the milestones data, Edit to modify milestone details and Delete to remove the milestone permanently.

- **UI Screenshot:** `financial-goal-dash1.webp` — Financial Goal ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash1.webp))

#### Manage Goals

- To create a new goal, click the “Create” button at the top-right corner of the Manage Goals page. Enter the goal name, select the goal type from the dropdown (Savings, Debt Reduction, or Expense Reduction), and enter the target amount.
- Set the start date and target date. Select a category from the dropdown (which comes from the category section), set the priority level (Low, Medium, High, or Critical – defaults to Medium), choose a Chart of Accounts from the dropdown (which is generated in the account Add-On), and add a description. The goal is initially saved as Draft status.
- The list page shows all goals in a table with columns for Goal Name, Category, Type, Target Amount, Current Amount, Progress, Target Date, Priority, Status, and Actions. Available grid/list view options. Use the Search field to find specific goals, and apply filters using the dropdown menus (Goal Type, Status, Priority, and Category). Click Apply to activate filters or Clear to remove them.
- The Progress column displays a visual progress bar with a percentage calculated as (Current Amount ÷ Target Amount) × 100. Update the current amount by editing the goal to keep progress tracking accurate.
- Priority levels are displayed with color-coded labels: Critical, High, Medium, and Low.

- **UI Screenshot:** `financial-goal-dash2.webp` — Financial Goal ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash2.webp))

#### Manage Milestones

- To create a new milestone, click the “Create” button at the top-right corner of the Manage Milestones page. Select a goal from the dropdown (which comes from the goal section), enter the milestone name, and enter the target amount. Set the target date, and add a description.
- The milestone is initially saved as Pending status. When the current amount in the goal is reached, you will automatically update the status Achieved in the milestone.
- The list page shows all milestones in a table with columns for Goal, Milestone Name, Target Amount, Achieved Amount, Achieved Date, Target Date, Status, and Actions. Use the Search bar to find specific milestones, and apply filters using the Goal dropdown, Status dropdown, and Target Date. Click Apply to activate filters or Clear to remove them.
- Available actions in the Actions column include View to see the milestones data, Edit to modify milestone details and Delete to remove the milestone permanently.

- **UI Screenshot:** `financial-goal-dash3.webp` — Financial Goal ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash3.webp))

#### Manage Contributions

- To create a new contribution, click the “Create” button at the top-right corner of the Manage Contributions page. Select a goal from the dropdown (which comes from the goal section), set the date, and enter the amount. At last, add notes.
- The list page shows all contributions in a table with columns for Goal, Date, Amount, Type, Notes, and Actions. Use the Search bar to find specific contributions, and apply filters using the Goal dropdown, Type dropdown, and Date Range date picker. Click Apply to activate filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- All entries are created from the General section and can appear in the Goal section in two ways. When an entry is added directly in the Goal section, it is called a Manual Entry. When an entry is added in the General section, it automatically appears in the Goal section, and this is called an Automatic Entry.
- Available actions you can use are edit to modify contribution details and delete to remove the details.
- Each contribution automatically updates the current amount of its associated goal, helping track progress toward the target. The Notes column provides additional context for each contribution entry.

- **UI Screenshot:** `financial-goal-dash4.webp` — Financial Goal ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash4.webp))

#### Managing Tracking

- To create a new tracking entry, click the “Create” button at the top-right corner of the Manage Tracking page. Select a goal from the dropdown (which comes from the goal section), set the tracking date, and enter the previous amount, contribution amount, and current amount.
- Enter the progress percentage and days remaining. Set a projected completion date and select a status from the dropdown (on track, behind, critical).
- The list page shows all tracking entries in a table with columns for Goal, Date, Contribution, Current Amount, Progress, Days Left, Status, and Actions. Use the Search bar to find specific tracking entries, and apply filters using the Goal dropdown, Status dropdown, and Date Range. Click Apply to activate filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- Available actions in the Actions column include: View to tracking entry details, edit to modify tracking details, and delete to remove tracking entry permanently.
- The Progress column shows the completion percentage, Days Left indicates the time remaining until the target date, and Current Amount reflects the total accumulated toward the goal. Tracking entries helps monitor goal performance and identify which goals need attention.

- **UI Screenshot:** `financial-goal-dash5.webp` — Financial Goal ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 6 product screenshots and 5 documentation screenshots, Financial Goal follows a uniform five-tab/five-page CRUD architecture (Categories, Goals, Milestones, Contributions, Tracking), each centered on a searchable/filterable data table with top-right Create buttons and row-level View/Edit/Delete controls. Goals embed inline visual progress bars and priority badges, while recent v8.0–v8.3 releases focused on UI polish, responsiveness, and RTL support; notably, the documentation reveals residual copy-paste UI/doc inconsistency where Category action text still references milestones.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Managing Categories | `financial-goal-dash1.webp` | Financial Goal | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash1.webp) |
| 2 | Manage Goals | `financial-goal-dash2.webp` | Financial Goal | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash2.webp) |
| 3 | Manage Milestones | `financial-goal-dash3.webp` | Financial Goal | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash3.webp) |
| 4 | Manage Contributions | `financial-goal-dash4.webp` | Financial Goal | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash4.webp) |
| 5 | Managing Tracking | `financial-goal-dash5.webp` | Financial Goal | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/financial-goal-dash/financial-goal-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Financial Goal Add-on : Financial Goal Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Financial Goal Add-on : Financial Goal Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Financial Goal Add-on : Financial Goal Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Eliminate Manual Current-Amount Edits and Manual Tracking Snapshots

Derive Current Amount strictly as an immutable rollup of verified linked bank/ledger contributions, and auto-generate weekly Tracking snapshots (computing velocity, days left, projected completion date, and On Track/Behind/Critical status algorithmically) instead of requiring manual form entry.

### 6.2 [Architecture & API] Rule-Based Ledger Account and Tag Auto-Allocation

Allow each Financial Goal to bind to specific Chart of Accounts codes, bank accounts, or transaction tags so incoming cash receipts or debt-principal payments auto-credit the goal in real time via accounting event listeners.

### 6.3 [UX & UI] Unified Goal Detail Cockpit and Burndown Chart

Consolidate fragmented top-level pages (Goals, Milestones, Contributions, Tracking) into a single tabbed Goal Detail workspace with a visual trajectory burndown/burnup chart comparing actual vs required savings pace, and clean up the category action labeling bugs.

### 6.4 [Security & Compliance] Reconciliation Audit Trail for Manual Off-System Contributions

Require supporting proof attachments and controller approval when logging Manual Entries outside the Accounting ledger so off-system adjustments cannot artificially inflate goal progress or trigger false milestone completions.

### 6.5 [Master HRMS Integration] Bonus Pool, Training Fund, and Headcount Reserve Goals

Connect Financial Goals to Master HRMS compensation planning so HR and Finance can co-track annual bonus pool accruals, L&D training reserves, and hiring expansion budgets tied to live payroll liabilities.
