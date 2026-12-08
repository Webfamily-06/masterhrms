# Assets — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/assets-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Assets – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage assets, tracking, and asset records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/assets-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Assets |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 1543 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Inventory, Assets |
| **Detected UI Actions** | Create, Edit, Delete, View, Assign |

---

## 2. End-to-End Functional Flow Explanation

Setup begins by configuring Asset Categories and hierarchical Locations (nesting Rooms/Floors under Buildings/Sites with contact metadata). Asset managers then register equipment in Manage Assets—entering serial codes, quantities, unit prices (auto-calculating total Purchase Cost), warranty dates, and photos—or create missing categories/locations inline. During active service life, coordinators allocate available units in Manage Assignments (capturing assignment condition and expected return dates while blocking duplicate assignments), log Preventive, Corrective, or Emergency repairs with technician costs in Manage Maintenance, and attach depreciation schedules (Straight Line, Declining Balance, or Sum of Years) in Manage Depreciation. The system continuously updates book values, flags overdue returns, and populates five depreciation KPI cards plus trend and status visualizations for financial audits.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Categories and Hierarchical Locations"] --> B["Register Asset with Serial, Warranty and Cost"]
  B --> C["Assign Asset to Employee with Condition Grade"]
  C --> D["Monitor Active and Overdue Return Status"]
  B --> E["Schedule Preventive or Corrective Maintenance"]
  E --> F["Track Technician Cost and Next Service Date"]
  B --> G["Configure Straight Line or Declining Depreciation"]
  G --> H["Compute Live Book Value and Trend Charts"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Asset Cost Calculation | User enters Quantity and Unit Price in Create Asset form | Multiplies Quantity by Unit Price client- and server-side while validating unique Serial Code | Automatically populates Purchase Cost and saves the asset with visual thumbnail and location binding |
| Assignment Custody Validation | Coordinator assigns an asset to a staff user with Condition and Expected Return Date | Verifies asset availability to block duplicate concurrent assignment and records custody state | Creates an Active Assignment, updates the 4 top KPI cards (Total, Active, Returned, Overdue), and monitors return deadline |
| Maintenance Lifecycle Transition | Technician updates a maintenance record from Scheduled to In Progress and Completed with Cost and Completed Date | Logs cumulative maintenance expenditure against the asset and optionally queues the Next Maintenance Date | Updates work order status badge and preserves full maintenance cost history in asset detail view |
| Depreciation Schedule & Book Value Computation | Accountant attaches a Depreciation rule (Straight Line, Declining Balance, or Sum of Years) with useful life and salvage value | Computes annual depreciation, accumulated depreciation to date, and remaining net book value | Updates the 5 summary cards (Total Assets, Current Book Value, Annual Depreciation, Avg Useful Life, Fully Depreciated), Depreciation Trend chart, and Assets by Status donut |
| Inline Master Data Creation | User clicks Create category, Create location, or Create asset link inside dependent forms | Opens quick-create flow without abandoning the parent asset, assignment, or maintenance form | Persists the new reference record and immediately makes it selectable in the active dropdown |


### Documented Data Table Schemas
- **Columns:** each category, click the Edit button to update the category name or the Delete button to trash it
- **Columns:** each location, click the View button to see details, the Edit button to update the location, or the Delete button to trash it
- **Columns:** each record, click the view button to see details, the edit button to modify the maintenance entry, or the delete button to trash it


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Asset Management Add-On is a simple tool used to manage all company assets in one place. It helps users add, view, update, search, filter, and delete asset records easily. It also keeps track of important details like asset information, costs, status, and how the asset is used over time. The system shows quick summaries and charts to help users understand asset performance and usage at a glance. Overall, it helps organizations keep accurate records and manage the full life of their assets in an easy and organized way.

### How To Install The Add-On?

To Set Up the Assets Add-On, you can follow this link: Setup Add-On.

### How To Use The Assets Add-On ?


#### Manage Category

- To create a new category, click the “Create” button on the Manage Categories page. This opens the Create Category form, where you’ll enter a Name.
- The Manage Categories page lists all categories in a simple table showing Name and Actions. Use the search bar to find a specific category.
- In the Actions column for each category, click the Edit button to update the category name or the Delete button to trash it.

- **UI Screenshot:** `assets-dash1.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash1.webp))

#### Manage Locations

- To create a new location, click the “Create” button on the Manage Locations page. This opens the Create Location form, where you’ll enter the location’s details.
- Enter a Name and Code for the location, then select a Type from the dropdown (Building, Warehouse, Site, Floor, or Room). Optionally, select a Parent Location to nest it under an existing location in the hierarchy.
- Fill in the Address, City, State, Country, and Postal Code fields to record where the location is situated, along with a Contact Person, Contact Phone, and Contact Email for the point of contact.
- Add a Description with any additional details, and use the Active toggle to mark whether the location is currently in use.
- The Manage Locations page lists all locations in a table showing Name, Code, Type, Parent Location, Status (Active or Inactive), and Actions. Use the search bar to find locations. You can switch between list view and grid view using the toggle buttons.
- Click “Filters” to narrow results by Type or Status; select your criteria and click “Apply” to filter or “Clear” to reset. This makes it easy to isolate, for example, only Active Rooms or Inactive Warehouses.
- In the Actions column for each location, click the View button to see details, the Edit button to update the location, or the Delete button to trash it.

- **UI Screenshot:** `assets-dash2.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash2.webp))

#### Manage Assets

- To create a new asset, click the “Create” button on the Manage Assets page. This opens the Create Asset form, where you’ll enter the asset’s details.
- Enter a Name for the asset, then select a Purchase Date and, optionally, a Supported Date. Choose a Category from the dropdown; if the category you need doesn’t exist yet, click the “Create category” link to add one on the fly (comes from the category section).
- Enter a Serial Code to uniquely identify the asset, and specify the Quantity. Enter the Unit Price, and the Purchase Cost will be calculated automatically based on the quantity and unit price.
- Optionally, enter a Warranty Period and select a Location for the asset; if the location isn’t listed yet, click the “Create location” link to add a new one. Add a Description if needed, and upload an Image by clicking “Browse” or dragging a file into the Image field.
- The Manage Assets page displays four summary cards at the top: Total Assets, Available Assets, Under Maintenance, and Total Purchase Cost, giving you a quick overview of your asset inventory.
- Below that, assets are displayed as cards showing the asset name, category, image, Serial Code, Purchase Date, Location, Unit Price, Quantity, and Purchase Cost. Use the search bar to find a specific asset. You can switch between grid view and list view using the view toggle buttons.
- In the actions row at the bottom of each asset card, you can click the View button to see asset details, the Edit button to modify the asset data, or the Delete button to remove it.

- **UI Screenshot:** `assets-dash3.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash3.webp))

#### Manage Assignments

- To create a new assignment, click the “Create” button on the Manage Assignments page. This opens the Create Assignment form, where you’ll enter the assignment’s details.
- Select an Asset from the dropdown; if the asset you need doesn’t exist yet, click the “Create asset” link to add one on the fly (comes from the asset section). Then select a user to Assign To; if the user isn’t listed yet, click the “Create user” link to add one (comes from the user management).
- Enter the Assigned Date and, optionally, an Expected Return Date. Choose a Condition on Assignment from the dropdown (Excellent, Good, Fair, or Poor), and optionally add Assignment Notes with any relevant details.
- The Manage Assignments page displays four summary cards at the top: Total Assignments, Active Assignments, Returned Assets, and Overdue Assignments, each with a percentage breakdown, giving you a quick overview of your assignment activity.
- Below that, assignments are displayed as cards showing the asset name, image, Assigned To user, Category, Serial Code, Assigned Date, and Expected Return date (overdue returns are flagged in red). Each card also shows the current Status and Condition of the asset.
- Use the search bar to find a specific assignment. You can switch between grid view and list view using the view toggle buttons.
- In the actions row at the bottom of each assignment card, you can click the Return button to open the Return Asset window, the view button to see assignment details, the Edit button to modify the assignment, or the Delete button to trash it.
- When you click the Return button, the Return Asset window opens, showing the Assignment Details for reference: Asset, Serial number, Assigned To, Assigned Date, Expected Return Date, and Original Condition.
- Select the Return Date and choose the Condition on Return from the dropdown. Optionally, add Return Notes about the asset’s condition or the return process. Click “Return Asset” to complete the return, or “Cancel” to discard it.
- Note: The Return action can only be performed once per asset. After a successful return, the Return and Edit buttons will no longer appear on that assignment card.

- **UI Screenshot:** `assets-dash4.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash4.webp))

#### Manage Maintenance

- To create a new maintenance record, click the “Create” button on the Manage Maintenance page. This opens the Create Maintenance form, where you’ll enter the maintenance details.
- Select an Asset from the dropdown; if the asset you need doesn’t exist yet, click the “Create asset” link to add one on the fly. Choose a Type from the dropdown (Preventive, Corrective, or Emergency), then enter a Title.
- Add a Description with relevant details, then set the Scheduled Date and, once work is finished, the Completed Date.
- Enter the Cost and Technician Name, then choose a Status (Scheduled, In Progress, Completed) and Priority (Low, Medium, High, Critical) from their dropdowns. Optionally set a Next Maintenance Date. Add any additional details in Notes.
- The Manage Maintenance page lists all records in a table showing Title, Asset, Type, Scheduled Date, Cost, Status, Priority, and Actions.
- Use the search bar to find a specific record. You can switch between list view and grid view using the toggle buttons. Click “Filters” to narrow results by Asset, Scheduled Date Range, Type, Status, or Priority; select your criteria and click “Apply” to filter or “Clear” to reset.
- In the Actions column for each record, click the view button to see details, the edit button to modify the maintenance entry, or the delete button to trash it.

- **UI Screenshot:** `assets-dash5.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash5.webp))

#### Manage Depreciation

- To create a new depreciation record, click the “Create” button on the Manage Depreciation page. This opens the Create Depreciation form, where you’ll enter the depreciation details.
- Select an Asset from the dropdown; if the asset you need doesn’t exist yet, click the “Create asset” link to add one on the fly (comes from the asset section). Choose a Depreciation Method from the dropdown(Straight Line, Declining Balance, or Sum of Years), and enter the Useful Life in years. Enter the Salvage Value and Start Date, and optionally add Notes with any relevant details.
- The Manage Depreciation page opens with five summary cards: Total Assets, Current Book Value, Annual Depreciation, Average Useful Life, and Fully Depreciated, giving you a quick snapshot of your asset depreciation activity.
- Below that, three panels visualize the data: a Depreciation Trend chart plotting monthly Annual vs Accumulated depreciation, an Assets by Status donut chart breaking down Partially Depreciated vs Fully Depreciated assets, and a Depreciation Methods panel showing the share of assets using each method (Straight Line, Declining Balance, Sum of Years).
- Assets are displayed as cards showing the asset name, Start Date, Useful Life, Method, and Status (Active or Fully Depreciated), along with Salvage Value, Annual and Accumulated depreciation, and current Book Value.
- Use the search bar to find a specific asset. You can switch between grid view and list view using the view toggle buttons. The All Assets / All Methods / All Status dropdowns, the date range picker, and the green checkmark “Apply” button are shown in this crop.
- In the actions row at the bottom of each card, click the View button to see details, the Edit button to update the depreciation record, or the Delete button to trash it.

- **UI Screenshot:** `assets-dash6.webp` — assets integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 6 product images and 6 documentation images, Assets uses a six-section operational layout (Categories, Locations, Assets, Assignments, Maintenance, Depreciation) with consistent View/Edit/Delete action buttons and helpful inline quick-create links in dropdowns. Assignments feature a 4-card percentage KPI header, while Depreciation provides the richest visual analytics view with 5 top KPI cards above a monthly Annual vs Accumulated trend chart and status donut, upgraded for responsive/RTL screens in v8.3.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Category | `assets-dash1.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash1.webp) |
| 2 | Manage Locations | `assets-dash2.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash2.webp) |
| 3 | Manage Assets | `assets-dash3.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash3.webp) |
| 4 | Manage Assignments | `assets-dash4.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash4.webp) |
| 5 | Manage Maintenance | `assets-dash5.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash5.webp) |
| 6 | Manage Depreciation | `assets-dash6.webp` | assets integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/assets-dash/assets-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Assets Add-on : Assets Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Assets Add-on : Assets Updated
- **v5.6** (December 23rd 2024) [Updated]: Add-on : Assets Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : Assets Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Automated Monthly Depreciation Journal Posting to Double Entry

Connect the Depreciation engine directly to Double Entry / Accounting so monthly depreciation expense and accumulated depreciation journal entries post automatically by asset category instead of remaining isolated in the Assets sub-ledger.

### 6.2 [UX & UI] QR/Barcode Asset Tag Printing and Mobile Audit Scanning

Generate printable QR/barcode labels from Serial Codes and provide a mobile physical-audit scanner to verify floor/room custody, update asset condition photos, and flag missing equipment during annual stocktakes.

### 6.3 [Workflow & Automation] Warranty Expiry, Overdue Return, and Preventive Service Alerts

Add automated notifications ahead of warranty expiration, upcoming preventive maintenance dates, and overdue employee returns, plus an explicit disposal/write-off workflow calculating gain or loss on disposal.

### 6.4 [Security & Compliance] Employee Digital Custody Handover Acknowledgement

Require employees to digitally sign asset receipt and return condition checklists (with photo evidence for Poor/Damaged returns) to create defensible custody audit trails for high-value laptops and machinery.

### 6.5 [Master HRMS Integration] Automated Offboarding Clearance and Onboarding Kit Provisioning

Tie Assets Assignments directly into Master HRMS onboarding and separation workflows so terminating an employee automatically flags unreturned equipment as a blocking clearance gate before final payroll settlement.
