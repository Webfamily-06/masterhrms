# Fix Equipment — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/fix-equipment-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Fix Equipment – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage equipment repairs, maintenance, and service records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/fix-equipment-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FixEquipment |
| **Documented Sections** | 18 |
| **Documentation Word Count** | 1542 words |
| **Embedded Workflow Screenshots** | 15 images |
| **Cross-Module References** | Inventory, System Setup, Workflow, Assets |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Implementation starts in System Setup by establishing Locations, Depreciation percentages, Manufacturers, five-type Categories, and color-coded Statuses. Asset administrators then register core Equipment items (binding model, serial number, vendor-role supplier, purchase price, location, and photo) and attach subordinate Licenses (with expiration dates), Accessories, Consumables, Components, or reusable Pre-Defined Kits. Throughout active service, technicians record scheduled or reactive Maintenance entries with cost and date—appearing on the dashboard calendar—while auditors conduct periodic Multi-Asset Audits by selecting target assets, reviewing auto-populated item/quantity grids, and updating audit verification statuses.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Locations, Depreciation, Manufacturers, Categories & Statuses"] --> B["Register Fixed Assets with Serial, Vendor & Purchase Cost"]
  B --> C["Attach Licenses, Accessories, Consumables & Components"]
  C --> D["Bundle Standardized Pre-Defined Kits"]
  B --> E["Schedule & Log Maintenance Events & Costs"]
  B --> F["Execute Multi-Asset Condition Audits"]
  E --> G["Monitor Status Distribution Pie Chart & Maintenance Calendar"]
  F --> G
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| System Setup Foundation | Admin creates a Category with Category Type (Asset, Accessories, Licenses, Components, Consumables) and defines custom Status colors | Partitions taxonomy records by domain type and registers hex color metadata for visual status rendering | Populates type-filtered Category dropdowns in each corresponding child module and updates color segments on the Asset Status Distribution pie chart |
| Asset & Supplier Registration | User submits a new Asset form selecting a Vendor-role supplier, Location, Manufacturer, Category, and Purchase Price | Stores the asset record with uploaded image and links foreign keys to vendor, location, and status tables | Displays the asset thumbnail and metadata in both List/Grid views and appends it to the Dashboard Recent Assets widget |
| Multi-Asset Audit Preparation | Auditor clicks Create on Audit Management and selects multiple Assets from the multi-select dropdown | Dynamically resolves metadata for every selected asset ID and compiles an inspection manifest | Renders an inline data table listing the type, title, and quantity of each selected asset prior to saving the dated audit record |
| Maintenance Cost Logging | Technician records a Maintenance entry specifying Maintenance Type, Asset, Price, Date, and Description | Persists the service cost against the target asset and schedules/plots the event date | Adds a color-coded marker on the Dashboard Maintenance Calendar and updates the Recent Maintenance feed |


### Documented Data Table Schemas
- **Columns:** Attachment, Location Name, Address, and Description
- **Columns:** Depreciation Title and Depreciation Rate
- **Columns:** Manufacturer
- **Columns:** Category and Category Type
- **Columns:** Title and Color
- **Columns:** Asset image, Asset, Name, Purchase Price, Category, Purchase Date, and Status
- **Columns:** Title, Category, Asset, License Number, Purchase Price, Purchase Date, and Expire Date
- **Columns:** Title, Category, Asset, Manufacturer, Price, and Quantity
- **Columns:** No, Title, Category, Asset, Manufacturer, Price, Quantity, and Date
- **Columns:** Title, Category, Asset, Price, and Quantity
- **Columns:** Title, Asset, and Component
- **Columns:** Maintenance Type, Asset, Price, and Maintenance Date
- **Columns:** Title, Date, and Status


### Documented Lifecycle & Status Transitions
- status from the dropdown (comes from the system-setup status section) using the filter, and choose location from
- Status from the dropdown (comes from the system setup status Section)

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Fix Equipment software is a comprehensive asset management system designed to help organizations track, maintain, and manage their equipment inventory with advanced analytics and workflow integration. This system provides complete control over assets, accessories, components, consumables, licenses, and maintenance activities through both standalone modules and integrated asset-centric workflows. It includes features for real-time equipment monitoring, interactive dashboard analytics, depreciation tracking, multi-asset audit management, calendar-based maintenance scheduling, and detailed reporting with compliance alerts.

### How to Install the Add-On?

To Set Up the Fix Equipment Add-On, you can follow this link: Setup Add-On.

### How to Use the Fix Equipment Add-On?


#### Fix Equipment Dashboard

- The Fix Equipment Dashboard provides a comprehensive overview of your equipment inventory and activities. The dashboard displays multiple statistics cards showing totals for Assets, Audits, Maintenance, Accessories, Components, and Consumables.
- The dashboard features an interactive maintenance calendar with color-coded status indicators that allow you to view and schedule maintenance activities.
- The Asset Status Distribution section displays a dynamic pie chart showing status-wise asset distribution with custom color coding based on your configured statuses. The chart includes a legend with count badges and handles assets without status assignments.
- The Recent Assets section shows recently added assets with images and details. The Recent maintenance section shows recent maintenance activities with status badges. The Quick Actions panel provides direct navigation to key modules, while the Compliance Alerts section highlights expired licenses and rejected audits.

- **UI Screenshot:** `fix-equipment-dash1.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash1.webp))

#### System Setup

The System Setup section allows you to configure the foundational data required for the Fix Equipment system. This section includes five main configuration areas that must be set up before using other parts of the system, providing the backbone for all dropdown selections and relationships throughout the application.

##### Location Management

- To create a new Location, click the “Create” button at the top of the location page. Enter the Location Name, Address, and Description.
- You can also upload an Attachment if needed. The list page shows all locations in a table with columns for Attachment, Location Name, Address, and Description. You can perform actions like edit or delete on each location record.

- **UI Screenshot:** `fix-equipment-dash2.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash2.webp))

##### Depreciation Management

- To add a new Depreciation record, click the “Create” button. Fill in the Depreciation Title and enter the Depreciation Rate percentage.
- The list page displays all depreciation records with columns for Depreciation Title and Depreciation Rate. Available actions include edit and delete.

- **UI Screenshot:** `fix-equipment-dash3.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash3.webp))

##### Manufacturer Management

- To create a new Manufacturer, click the “Create” button and enter the Manufacturer Title. The list page shows all manufacturers with columns for Manufacturer. You can edit or delete each manufacturer record.

- **UI Screenshot:** `fix-equipment-dash4.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash4.webp))

##### Category Management

- To add a new Category, click the “Create” button. Enter the Category Title and select the Category Type from Asset, Accessories, Licenses, Components, and Consumables.
- The list page displays categories with columns for Category and Category Type. Actions available are edit and delete.

- **UI Screenshot:** `fix-equipment-dash5.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash5.webp))

##### Status Management

- To create a new Status, click the “Create” button. Enter the Status name and choose a Status Color to represent this status visually.
- The list page shows all status records with columns for Title and Color. You can edit or delete each status record.

- **UI Screenshot:** `fix-equipment-dash6.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash6.webp))

#### Asset Management

- To create a new Asset, click the “Create” button at the top of the assets page. Enter the Asset Name, Model, and Serial Number. Upload an Asset Image if available.
- Fill in the Purchase Date and Purchase Price. Select the Location from the dropdown menu, choose the Supplier from users with a vendor role, select the Manufacturer and Category from their respective dropdowns. Choose the Status, Asset image, and Depreciation method, then add a Description.
- The list page shows all assets with columns for Asset image, Asset, Name, Purchase Price, Category, Purchase Date, and Status. Available actions include View, Edit, and Delete. You can also reset, reload, and export the list whenever you want.
- You can use the search function to find a specific Asset. Switch between list and grid view using the view toggle buttons. And apply the filter Category from the dropdown (comes from the system set-up category Section), status from the dropdown (comes from the system-setup status section) using the filter, and choose location from the dropdown (comes from the system set-up location Section). Click apply to activate the filter or clear to remove it.

- **UI Screenshot:** `fix-equipment-dash7.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash7.webp))

- When clicking View on an asset, you can access detailed information, including Asset Details, and manage related items like Accessories, Components, Consumables, Maintenance records, and Licenses. Each of these sections has its own create and manage functionality within the asset view.

- **UI Screenshot:** `fix-equipment-dash8.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash8.webp))

#### License Management

- To create a new License, click the “Create” button at the top of the licenses page. Enter the Title and select the Category from the dropdown. Choose the Asset this license is associated with, then enter the License Number.
- Fill in the Purchase Date, Expire Date, and Purchase Price. The list page displays all licenses with columns for Title, Category, Asset, License Number, Purchase Price, Purchase Date, and Expire Date. You can edit or delete each license record.
- You can use the search function to find a specific License. Switch between list and grid view using the view toggle buttons. And apply the filter Category from the dropdown (comes from the system set-up category section), asset from the dropdown (comes from the asset section). Click apply to activate the filter or clear to remove it.

- **UI Screenshot:** `fix-equipment-dash9.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash9.webp))

#### Accessories Management

- To create a new Accessory, click the “Create” button at the top of the accessories page. Enter the Title and select the Category from the dropdown menu.
- Choose the Asset this accessory belongs to and select the Manufacturer from the dropdown. Select the Supplier from users whose role is vendor, then enter the Price and Quantity.
- The list page shows all accessories with columns for Title, Category, Asset, Manufacturer, Price, and Quantity. You can edit or delete each accessory record.
- You can use the search function to find a specific accessory. Switch between list and grid view using the view toggle buttons. And apply the filter Manufacturer from the dropdown (comes from the system set-up manufacturer section). Click apply to activate the filter or clear to remove it.

- **UI Screenshot:** `fix-equipment-dash10.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash10.webp))

#### Consumable Management

- To add a new Consumable, click the “Create” button at the top of the consumables page. Enter the Title and select the Category from the dropdown. Choose the Asset this consumable is related to and select the Manufacturer from the dropdown.
- Enter the Date, Price, and Quantity for the consumable item. The list page displays all consumables with columns for No, Title, Category, Asset, Manufacturer, Price, Quantity, and Date. Available actions include edit and delete.
- You can use the search function to find a specific Consumable. Switch between list and grid view using the view toggle buttons. And apply the filter Manufacturer from the dropdown (comes from the system set-up manufacturer section). Click apply to activate the filter or clear to remove it.

- **UI Screenshot:** `fix-equipment-dash11.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash11.webp))

#### Components Management

- To create a new Component, click the “Create” button at the top of the Components page. Enter the Title and select the Category from the dropdown menu.
- Choose the Asset this component belongs to, then enter the Price and Quantity. The list page shows all components with columns for Title, Category, Asset, Price, and Quantity. You can edit or delete each component record.
- You can use the search function to find a specific Component. Switch between list and grid view using the view toggle buttons.

- **UI Screenshot:** `fix-equipment-dash12.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash12.webp))

#### Pre Defined Kit Management

- To create a new Pre Defined Kit, click the “Create” button at the top of the page. Enter the Kit Title and select the Asset from the dropdown menu.
- Choose the Component from the dropdown that will be included in this kit. The list page displays all kits with columns for Title, Asset, and Component. Available actions are edit and delete. You can use the search function to find a specific Pre Defined Kit.

- **UI Screenshot:** `fix-equipment-dash13.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash13.webp))

#### Maintenance Management

- To add a new Maintenance record, click the “Create” button at the top of the maintenance page. Add the Maintenance Type manually and choose the Asset from the dropdown menu.
- Enter the Price for the maintenance, select the Maintenance Date, and add a Description of the maintenance performed.
- The list page shows all maintenance records with columns for Maintenance Type, Asset, Price, and Maintenance Date. You can edit or delete each maintenance record.
- You can use the search function to find a specific Maintenance. Switch between list and grid view using the view toggle buttons.

- **UI Screenshot:** `fix-equipment-dash14.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash14.webp))

#### Audit Management

- To create a new Audit, click the “Create” button at the top of the audit page. Enter the Audit Title and select multiple Assets from the dropdown menu and select date.
- When you select multiple assets, a data table will display showing the type, title, and quantity for each selected asset.
- Choose the Audit Date and click the “Create” button to complete the audit creation. The list page displays all audits with columns for Title, Date, and Status. Available actions include Status (clicking this opens a pop-up where you can set the audit status to Approved or Rejected), View, Edit, and Delete.
- You can use the search function to find a specific Audit. And apply the filter Status from the dropdown (comes from the system setup status Section). Click apply to activate the filter or clear to remove it.

- **UI Screenshot:** `fix-equipment-dash15.webp` — fix equipment ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash15.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (15 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 17 product visuals and 15 documentation screenshots (recently refined in v8.3 for responsive and RTL grids), the interface leads with an executive dashboard combining summary stat tiles, a color-coded maintenance calendar, and a custom-styled Asset Status pie chart. Sub-modules consistently offer search bars, category/manufacturer/status filter panels, and list/grid view toggle buttons for visual hardware browsing.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Fix Equipment Dashboard | `fix-equipment-dash1.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash1.webp) |
| 2 | Location Management | `fix-equipment-dash2.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash2.webp) |
| 3 | Depreciation Management | `fix-equipment-dash3.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash3.webp) |
| 4 | Manufacturer Management | `fix-equipment-dash4.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash4.webp) |
| 5 | Category Management | `fix-equipment-dash5.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash5.webp) |
| 6 | Status Management | `fix-equipment-dash6.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash6.webp) |
| 7 | Asset Management | `fix-equipment-dash7.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash7.webp) |
| 8 | Asset Management | `fix-equipment-dash8.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash8.webp) |
| 9 | License Management | `fix-equipment-dash9.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash9.webp) |
| 10 | Accessories Management | `fix-equipment-dash10.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash10.webp) |
| 11 | Consumable Management | `fix-equipment-dash11.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash11.webp) |
| 12 | Components Management | `fix-equipment-dash12.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash12.webp) |
| 13 | Pre Defined Kit Management | `fix-equipment-dash13.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash13.webp) |
| 14 | Maintenance Management | `fix-equipment-dash14.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash14.webp) |
| 15 | Audit Management | `fix-equipment-dash15.webp` | fix equipment | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/fix-equipment-dash/fix-equipment-dash15.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 October 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Fix Equipment Add-on : Fix Equipment Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Fix Equipment Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automated Depreciation Book Calculations & License Expiry Alerts

Actively calculate monthly Straight-Line or Declining-Balance net book value using the configured Depreciation Rates (posting journal entries to Accounting) and send automated 60/30/7-day renewal notifications before License Expire Dates.

### 6.2 [Master HRMS Integration] Employee Asset Custody Check-Out & Offboarding Clearance Gate

Bind Fix Equipment assets, kits, and licenses directly to Master HRMS employees (recording signed handover receipts) and block final payroll settlement during HR offboarding until all assigned hardware is returned or audited.

### 6.3 [UX & UI] QR/Barcode Asset Tag Printing & Mobile Audit Scanning

Generate printable QR/asset-tag stickers per serial number so auditors can scan physical rooms via mobile camera during Multi-Asset Audits to automatically flag missing, damaged, or relocated equipment.

### 6.4 [Architecture & API] Unify Maintenance Type Taxonomy & Consumable Stock Thresholds

Replace free-text Maintenance Type entry with structured configurable types (Preventive, Corrective, Calibration) and enforce automatic reorder alerts when Consumable quantities fall below par levels.
