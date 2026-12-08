# Pipedrive — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/pipedrive-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Pipedrive – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Pipedrive integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/pipedrive-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Pipedrive |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 1796 words |
| **Embedded Workflow Screenshots** | 13 images |
| **Cross-Module References** | Account, CRM, System Setup, Lead, Deal |
| **Detected UI Actions** | Sync, Save Changes, Create, Edit, Delete, Search, View, Kanban |

---

## 2. End-to-End Functional Flow Explanation

Setup begins under System Settings > Pipedrive, where the admin activates the Enable Pipedrive Integration toggle, pastes their Pipedrive API Token, clicks Save Changes, and can invoke Refresh Pipedrive Data anytime to synchronize remote records. Administrators manage foundational structures inside Pipedrive System Setup—creating or reviewing Pipelines, Stages, colour-coded Lead Labels, Persons, and Organizations—and maintain product pricing under Manage Products. Sales reps track opportunities under Manage Leads (clicking Sync on any lead to import it directly into the native WorkDo CRM module, updating its badge to Synced) and manage active revenue inside Manage Deals using either the table List View or visual stage Kanban View, logging follow-up Activities, internal Notes, File attachments, and line-item Products with auto-computed discounts and taxes. Sales leaders inspect quota attainment under Manage Goals, opening Goal Details to inspect the live Progress Overview bar, remaining targets, timeline, and user/team assignments.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Enable Pipedrive Toggle and Save API Token in Settings"] --> B["Sync or Configure Pipelines Stages Labels Persons and Orgs"]
  B --> C["Manage Leads and Click Sync to Import into Native CRM"]
  B --> D["Manage Deals in List or Stage Kanban View"]
  D --> E["Log Activities Notes Files and Taxed Deal Products"]
  D --> F["Track Sales Targets in Manage Goals Progress Overview"]
  F --> G["Manual Refresh Pipedrive Data Keeps Records Aligned"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pipedrive Token & Manual Data Refresh | Admin toggles Enable Pipedrive Integration, enters API Token, saves, or clicks Refresh Pipedrive Data | Authenticates with Pipedrive REST API and pulls Pipelines, Stages, Labels, Persons, Organizations, Leads, Deals, Products, and Goals into Dash SaaS | Populates all Pipedrive System Setup and operational pages with synchronized sales records |
| One-Click Lead Sync to WorkDo CRM | Sales rep clicks the Sync icon on an unsynced lead row in Manage Leads and completes the CRM mapping form | Copies Pipedrive lead attributes into WorkDo's native CRM Leads table and marks the Pipedrive lead mapping as synchronized | Updates the Sync Status column to Synced and automatically hides the Sync button on that row to prevent duplicate imports |
| Deal Stage Kanban & Product Financials | Rep switches Manage Deals to Kanban View or links Products with quantity, unit price, discount, and tax percentage to a deal | Groups deals by configured Pipeline Stages and automatically computes line-item Subtotal, Net Amount, Tax, and Grand Total synced to Pipedrive | Renders visual stage columns alongside real-time financial deal totals, activity history, internal notes, and file attachments |
| System Setup Entity Creation | Admin creates a Pipeline, Stage (assigned to Pipeline), colour-coded Lead Label, Person, or Organization | Calls corresponding Pipedrive API create endpoint and updates relational picklists across Lead and Deal modals | Makes newly created stages, labels, persons, and organizations immediately selectable when authoring leads or deals |
| Sales Goal Progress Tracking | Sales manager clicks View on a goal row in Manage Goals | Fetches Pipedrive Goal metrics, calculates current progress vs target and remaining count, and aggregates duration/assignment metadata | Displays the Goal Details dashboard featuring a visual Progress Overview completion bar, Goal Information parameters, Timeline card, and Assignment panel |


### Documented Data Table Schemas
- **Columns:** Title, Person, Organization, Value, Expected Close, Sync Status, and Actions


### Documented Lifecycle & Status Transitions
- Stage from the dropdown
- status from the dropdown

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Pipedrive Add-On allows you to pull your existing Pipedrive data directly into the Pipedrive module. Once connected, you can manage Pipelines, Stages, Lead Labels, Leads, Deals, and Products all within the system. The Sync feature imports your Pipedrive records into the CRM so everything stays in one place. Goals from Pipedrive are also visible with live status tracking.

### How to Install the Add-On?

To Set Up the Pipedrive Add-On, you can follow this link: Setup Add-On.

### How to use the Pipedrive Add-On?


#### Pipedrive Settings Configuration

- Go to System Settings and locate the Pipedrive section. Toggle on the Enable Pipedrive Integration option to allow your data to be managed via Pipedrive CRM. Enter your API Token in the provided field to connect your Pipedrive account.
- This will sync your Pipedrive data with the system. Once configured, click Save Changes to apply your settings.
- To generate your API token, follow the steps below:
- To manually trigger a data sync at any time, click the Refresh Pipedrive Data button available on the settings page.
- Note: When data is updated directly in Pipedrive, it may take a few minutes to reflect in the system. If you don’t see immediate updates, please check back after a short while. Your Pipedrive API token is used to manage deals, persons, organizations, and activities across the platform.

- **UI Screenshot:** `pipedrive-dash1.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash1.webp))

#### System Setup

- The System Setup section allows administrators to configure foundational data used across the Pipedrive integration. It includes Pipelines, Stages, Lead Labels, Persons, and Organizations, all of which are referenced when managing leads and deals throughout the platform.

##### Pipelines

- To add a new pipeline, click the “Create” button, enter the pipeline name in the form that opens, and click Create. The Pipelines page shows all your pipelines in a list with their name and sync status. For each pipeline, you can click Sync to pull an existing Pipedrive pipeline into the CRM pipeline, Edit to update its name, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash2.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash2.webp))

##### Stages

- To add a new stage, click the “create” button, enter the stage name, select the pipeline it belongs to from the dropdown, and click Create. The Stages page shows all deal stages grouped by pipeline. You can switch between pipelines using the tabs at the top. Each stage displays its name, order, and sync status. For each stage, you can click Sync to pull an existing Pipedrive deal stage into the CRM deal stage, Edit to update its details, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash3.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash3.webp))

##### Lead Labels

- To add a new label, click the “Create” button, enter the label name, choose a color from the dropdown, and click Create. The Lead Labels page shows all labels that can be assigned to leads, displayed as colored tags. For each label, you can Edit it to update its name or color, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash4.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash4.webp))

##### Persons

- To add a new person, click the “Create” button, enter the person’s name, email, and phone number, and click Create. The Persons page shows all contacts in a list with their name, email, and phone number. For each person, you can Edit their details or Delete them if they’re no longer needed.

- **UI Screenshot:** `pipedrive-dash5.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash5.webp))

##### Organizations

- To add a new organization, click the “Create” button, enter the organization’s name and address in the form that opens, and click Create. The Organizations page shows all organizations in a list with their name and address. For each organization, you can Edit its details or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash6.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash6.webp))

#### Manage Leads

- To add a new lead, click the “Create” button on the manage lead page. Fill in the lead’s enter the Title, select the Person or Organization from the dropdown, choose the Labels from the dropdown, set a Value and Currency, and choose an Expected Close Date.
- The list page shows all lead in a table with columns for Title, Person, Organization, Value, Expected Close, Sync Status, and Actions. Use the Search bar at the top to quickly find a specific lead.
- For each lead in the list, you have a set of quick action options in the Actions column. Click the Sync to pull an existing Pipedrive lead into the CRM lead. A form will appear where you enter the lead’s Name, Email, Subject, User, Phone Number, Follow Up Date, and select a Pipeline, then click Sync.
- Once successfully synced, the Sync Status column will update to Synced, and the Sync will no longer appear. Click the View to open the full details of that lead. You can also Edit a lead to update its information, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash7.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash7.webp))

- When you click View, the Lead Details page opens. On this page, you can access four tabs: General, Notes, Activities, and Files.
- The General tab displays the lead’s core information, including its creation date, value, expected close date, labels, and any linked person or organization details.
- The Notes tab allows you to add internal notes to the lead. Click the “Create” button to open a note input field, write your note, and click Save. Notes are useful for tracking conversations, observations, or any context related to the lead.
- The Activities tab lets you log and track tasks associated with the lead. Click the “Create” button to add a new activity. Fill in the Subject, select an activity Type from the dropdown, set a Due Date and Due Time, add an optional Note, and toggle Mark as Done if the activity is already completed. Click Save to log it.
- The Files tab allows you to upload and manage documents or files related to the lead. Click the upload at the top right to attach files. All uploaded files are displayed with their name, size, and upload date.

- **UI Screenshot:** `pipedrive-dash8.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash8.webp))

#### Manage Deals

- To add a new deal, click the “Create” button on the Manage Deals page. Fill in the deal’s title, select the person or organization from the dropdown, select the Pipeline from the dropdown, and choose Stage from the dropdown.
- Set a value and currency, and choose status from the dropdown. Add Expected Close Date.
- The Manage Deals page shows all your deals in a list with key details like the deal title, person, organization, value, expected close date, deal stage, status, Sync status, and Action.
- You can search for a specific deal using the search bar at the top. If you prefer a visual overview, click the Kanban View option at the top right to see your deals grouped by stage as cards on a board.
- For each deal in the list, you have a set of quick action options in the Actions column. Click Sync to pull an existing Pipedrive deal into the CRM deal. A form will appear where you enter the deal’s name, email, subject, assigned user, phone number, follow-up date, and select a pipeline, then click Sync.
- Once successfully synced, the Sync Status column will update to Synced, and the Sync will no longer appear. Click View to open the full details of that deal. You can also Edit a deal to update its information, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash9.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash9.webp))

- When you click View to open a deal, the Deal Details page opens with a sidebar containing five tabs: General, Notes, Activities, Files, and Products.
- The General tab shows the deal’s core information like its pipeline, value, expected close date, creation date, and any linked person or organization details, including their name, email, phone, and address.
- The Notes tab is where you can add internal notes to keep track of conversations or important context related to the deal. Click the “Create” button, write your note, and click Save. All saved notes are displayed below the input field with their date.
- The Activities tab lets you log tasks linked to the deal. Click the “Create” button to add a new activity, fill in the subject, pick an activity type, set a due date and time, add an optional note, and toggle Mark as Done if it’s already completed. Click Save to log it. All activities appear in a list showing their subject, type, due date, due time, and current status.
- The Files tab is where you can upload and manage any documents or files related to the deal. Click the upload at the top right to attach a file. All uploaded files are shown with their name, size, and upload date.
- The Products tab lets you link products to the deal. Click the “Create” button to add a product, select the product from the dropdown, set the quantity, choose a product price, adjust the unit price, apply a discount percentage if needed, and set the tax handling method. A calculation summary shows the subtotal, net amount, tax, and total amount. Click Save to add the product. All added products are listed with their name, quantity, unit price, and total.

- **UI Screenshot:** `pipedrive-dash10.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash10.webp))

#### Manage Products

- To add a new product, click the “Create” button on the Manage Products page. Fill in the product’s name, enter a product code, specify the unit, set a tax percentage, and add pricing details, including the price, currency, and cost. You can also click “Add Price” to include additional pricing items.
- The Manage Products page shows all your products in a list with key details like the product name, code, price, unit, and action. You can search for a specific product using the search bar button.
- For each product in the list, you have a set of quick action options in the Actions column. Click Edit to update the product’s information, or Delete it if it’s no longer needed.

- **UI Screenshot:** `pipedrive-dash11.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash11.webp))

#### Manage Goals

- The Manage Goals page shows all your goals in a list with key details like the goal title, type, target, period, current status, and action. You can search for a specific goal using the search bar.
- For each goal in the list, you have a quick action option in the Actions column. Click View to open the full details of that goal and track its progress.

- **UI Screenshot:** `pipedrive-dash12.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash12.webp))

- When you click View, the goal details page opens, showing a Progress Overview at the top with the current progress, target, remaining count, and a progress bar indicating the completion percentage.
- Below that, the Goal Information section displays the goal’s title, status, goal type, frequency, target, tracking metric, and target parameters, such as the pipelines and activity types the goal is tracking.
- On the right side, the Timeline section shows the start date, end date, and duration of the goal. The Assignment section shows who the goal is assigned to, such as an individual user or a team.

- **UI Screenshot:** `pipedrive-dash13.webp` — Pipedrive ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash13.webp))

> [!NOTE]
> Note: The Sync column and Sync action for Pipelines, Stages, Leads, and Deals are only visible when the CRM Module subscription is active. If the CRM Module is not subscribed, these options will not appear.


---

## 4. Visual Flow & Documentation Screenshot Inventory (13 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 8 product images and 13 documentation screenshots, Pipedrive is exceptionally thorough visually: it mirrors Pipedrive's core IA with a nested System Setup section (5 sub-pages), a clean Manage Leads table with state-aware Sync buttons (`Sync` disappears once `Synced`), dual List/Kanban Deal screens with rich sub-tabs (Activities, Notes, Files, Products financial breakdown), and a polished Goal Details screen combining a top completion progress bar with two-column Goal Info + Timeline/Assignment cards.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Pipedrive Settings Configuration | `pipedrive-dash1.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash1.webp) |
| 2 | Pipelines | `pipedrive-dash2.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash2.webp) |
| 3 | Stages | `pipedrive-dash3.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash3.webp) |
| 4 | Lead Labels | `pipedrive-dash4.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash4.webp) |
| 5 | Persons | `pipedrive-dash5.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash5.webp) |
| 6 | Organizations | `pipedrive-dash6.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash6.webp) |
| 7 | Manage Leads | `pipedrive-dash7.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash7.webp) |
| 8 | Manage Leads | `pipedrive-dash8.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash8.webp) |
| 9 | Manage Deals | `pipedrive-dash9.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash9.webp) |
| 10 | Manage Deals | `pipedrive-dash10.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash10.webp) |
| 11 | Manage Products | `pipedrive-dash11.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash11.webp) |
| 12 | Manage Goals | `pipedrive-dash12.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash12.webp) |
| 13 | Manage Goals | `pipedrive-dash13.webp` | Pipedrive | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/pipedrive-dash/pipedrive-dash13.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.5** (May 13th 2026) [Updated]: Add-on : Pipedrive Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Pipedrive Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Pipedrive Webhooks v2 for Real-Time Incremental Sync and OAuth 2.0 Auth

Relying on a personal API Token and manual Refresh Pipedrive Data button causes sync drift and exposes the admin's full Pipedrive scope. Adopt Pipedrive OAuth 2.0 plus Webhooks v2 (`updated.deal`, `added.lead`, `updated.activity`) to keep Deal Kanban stages and Goals live without full re-pulls.

### 6.2 [Workflow & Automation] Support Bulk Lead/Deal Sync and Bidirectional Stage Change Propagation Back to WorkDo CRM

Currently reps click Sync one lead at a time and once marked Synced, subsequent Pipedrive stage or value edits do not automatically re-sync into WorkDo CRM. Add bulk selection sync plus a Re-Sync/Continuous Two-Way Sync mode keeping Won/Lost deals aligned with WorkDo Invoices.

### 6.3 [UX & UI] Enable Interactive Drag-and-Drop Deal Movement on Kanban and Win/Loss Reason Capture

Upgrade the Deal Kanban View with optimistic drag-and-drop stage transitions, weighted pipeline value totals per stage column, and a Won/Lost modal capturing Pipedrive `lost_reason`.

### 6.4 [Master HRMS Integration] Feed Pipedrive Sales Goals Attainment & Closed-Won Deals into HRMS Performance & Commission Payroll

In Master HRMS, link Pipedrive Deal owners and Goal assignees to Employee IDs so monthly Goal attainment percentages (already tracked in Pipedrive Goals) flow directly into employee Performance Appraisals and automated tiered sales commission calculations in Payroll.
