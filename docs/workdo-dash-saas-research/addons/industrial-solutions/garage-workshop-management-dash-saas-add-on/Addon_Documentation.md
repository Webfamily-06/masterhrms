# Garage Workshop Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/garage-workshop-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Garage & Workshop Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage vehicle repairs, services, and workshop records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/garage-workshop-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GarageManagement |
| **Documented Sections** | 15 |
| **Documentation Word Count** | 1057 words |
| **Embedded Workflow Screenshots** | 11 images |
| **Cross-Module References** | Inventory, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, View, Assign, Convert, Download |

---

## 2. End-to-End Functional Flow Explanation

After activating the prerequisite Fleet Add-On, garage admins populate System Setup taxonomies (Vehicle Types, Brands, Colours, Fuel Types, Repair Categories) and register incoming customer or fleet Vehicles with mechanical identifiers (Key Number, Gear Box, Engine Number, Plate Number). Service advisors log a Service record assigning a mechanic, Repair Category, Service Charge, Free/Paid type, and Motor Test flag, then click `Convert to Job Card` to spawn an active Job Card in `Open` status. Assigned mechanics view their queue on the My Garage Staff Dashboard, add itemized Inspection parts and costs using repeater rows inside the Job Card view, progress status through `Open -> Accepted -> Close -> Complete`, download final job sheets, and record post-repair part Warranties linked to Product & Service inventory.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Fleet Prerequisite & Setup Brands, Colours & Repair Categories"] --> B["Register Vehicle Specs (Plate, Engine, Gear Box, Key No)"]
  B --> C["Create Service Record (Free/Paid, Motor Test, Assign Mechanic)"]
  C --> D["Convert Service to Open Job Card"]
  D --> E["Add Repeater Inspection Products & Repair Costs"]
  E --> F["Progress Job Card (Accepted to Close to Complete) & Download"]
  F --> G["Issue Spare-Part Warranty & Track Staff Dashboard Trends"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Service-to-Job Card Conversion | Service advisor clicks the default Convert to Job Card action button on a registered Service row | Clones vehicle, repair category, assigned mechanic, and service card metadata into a new Job Card record initialized to Open status | Generates a Job Card Number linked to the Service Card Number and surfaces the assignment immediately on the technician's My Garage Staff Dashboard |
| Job Card Inspection Itemization | Mechanic opens Job Card View, clicks Create under Inspection, and adds multiple Product and Cost repeater rows | Aggregates added inspection part costs alongside base service charges under the active Job Card | Displays the itemized parts inspection breakdown inside the downloadable Job Card view |
| Job Card Lifecycle Progression | Technician or manager updates the Job Card status dropdown across Open, Accepted, Close, and Complete | Persists status change and recalculates Pending Tasks vs. Completed Tasks counters for both company and assigned staff | Updates Staff Dashboard KPI cards and Services Trend charts in real time and enables final Job Card download |
| Part Warranty Binding | Advisor creates a Warranty record selecting a Part from Product & Service with Warranty Start, End, and Terms | Stores warranty validity dates linked to the installed spare part item | Lists active warranty coverage in Warranty Management with View, Edit, and Delete controls |


### Documented Data Table Schemas
- **Columns:** Image,Model Name, Plate Number, Type, Brand, Year, and Cost
- **Columns:** Card Number, Title, Vehicle Type, Repair Category, Service Date, Service Type, and Service Charge
- **Columns:** Job Card Number, Service Card Number, Vehicle Type, Repair Category, Assign To, Service Date, and Status
- **Columns:** Part Name, Warranty Start, Warranty End, Terms, and Status


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Garage Workshop Management software is designed to help automotive service centers manage their daily operations efficiently. This comprehensive Add-On handles vehicle registration, service scheduling, job card management, inventory tracking, and warranty management. The software streamlines workshop processes from initial vehicle setup to service completion, making it easy for garage owners and staff to track repairs, manage parts inventory, and maintain customer records.

Dependency Notice: This Add-On is dependent on the Fleet Add-On, so you need to activate it first to access all Garage Workshop features.

### How To Install The Add-On?

To Set Up the Garage Workshop Management Add-On, you can follow this link: Setup Add-On.

### How To Use The Garage Workshop Management Add-On?


#### Garage Management Dashboard

- After accessing the Garage Management module, navigate to the Dashboard column and look for the Garage Dashboard section. On this dashboard, you will first see four main cards: Total Vehicles, Total Services, Total Job Cards, Total Warranties, providing a quick overview of your garage operations.
- Below the summary cards, the Services Trend chart provides a visual representation of the month-wise total number of services, allowing users to easily track service trends over time.
- At the bottom of the dashboard, the Recent Items and Recent Vehicles sections are presented side by side.

- **UI Screenshot:** `garage-workshop-management-dash1.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash1.webp))

##### Staff Dashboard

- When staff members log in, the My Garage Dashboard displays four main cards: Assigned Services, Job Cards, Pending Tasks, and Completed tasks, providing a quick overview of their workload.
- Below this, My Services Trend chart provides a visual representation of the month-wise total number of services assigned to staff, allowing staff to easily track service trends over time.
- At the bottom, Recent Job Cards and Recent Services sections are displayed side by side, showing the latest work assignments with status, and service dates. Both sections provide quick access to current and recent work activities.

- **UI Screenshot:** `garage-workshop-management-dash2.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash2.webp))

#### System Setup


##### Vehicle Type

- To create a new Vehicle Type, click the “Create” button at the top of the Vehicle Type page. Enter the Vehicle Type Name in the form field.
- The list page displays all vehicle types in a table with the Vehicle Type Name column. You can perform actions like ‘Edit’ or ‘Delete’ on each record using the action buttons.

- **UI Screenshot:** `garage-workshop-management-dash3.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash3.webp))

##### Vehicle Brand

- To create a new Vehicle Brand, click the “Create” button. Fill in the Vehicle Brand Name field in the form.
- The list page shows all vehicle brands with the Vehicle Brand Name column. Available actions include ‘Edit’ and ‘Delete’ for each brand record.

- **UI Screenshot:** `garage-workshop-management-dash4.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash4.webp))

##### Vehicle Colours

- To create a new Vehicle Color, click the “Create” button on the Vehicle Colors page. Enter the Vehicle Colors Name in the required field.
- The list page displays all available colours with the Vehicle Colours Name column. You can edit or delete any colour record using the action buttons.

- **UI Screenshot:** `garage-workshop-management-dash5.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash5.webp))

##### Fuel Type

- To add a new Fuel Type, click the “Create” button. Enter the Fuel Type Name in the form field.
- The list page shows all fuel types with the Fuel Type Name column. Actions available are ‘Edit’ and ‘Delete’ for each fuel type record.

- **UI Screenshot:** `garage-workshop-management-dash6.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash6.webp))

##### Repair Category

- To create a new Repair Category, click the “Create” button. Fill in the Repair Category Name field.
- The list page displays all repair categories with the Repair Category Name column. You can edit or delete any repair category using the action buttons.

- **UI Screenshot:** `garage-workshop-management-dash7.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash7.webp))

#### Vehicle Management

- To register a new Vehicle, click the “Create” button at the top of the vehicle page. Select the Vehicle Type from the dropdown menu (this comes from System Setup), Choose the Vehicle Brand from the dropdown (this comes from System Setup), Pick the Vehicle Color from the dropdown (this comes from System Setup), Select the Fuel type from the dropdown (this comes from System Setup).
- Then enter the Model Name, Model Year, Plate Number, Key Number, Gear Box, Engine Number, Production Date, Cost, and Notes. Upload the vehicle Image to complete the registration.
- The list page shows all vehicles with columns for Image,Model Name, Plate Number, Type, Brand, Year, and Cost. Available actions include ‘View’, ‘Edit’ and ‘Delete’ for each vehicle record.

- **UI Screenshot:** `garage-workshop-management-dash8.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash8.webp))

#### Service Management

- To add a new Service record, click the “Create” button on the service page. Enter the Card Number and Title. Select the Assign To user from the dropdown menu. Choose the Vehicle Type Name from the dropdown (this comes from System Setup). Select the Repair Category from the dropdown (this comes from System Setup).
- Fill in the Service Date and Return Date. Enter the Service Charge amount. Choose the Service Type using the radio buttons (Free or Paid). Select the Motor Test option using radio buttons (Yes or No). Choose the Wash option using the radio buttons (Yes or No). Add any additional Notes.
- By default, the “Convert to Job Card” button is shown. Click this button to convert the service record to a job card view.
- The list page displays all services with columns for Card Number, Title, Vehicle Type, Repair Category, Service Date, Service Type, and Service Charge. Available actions include ‘Convert to Jobcard’,’View Jobcard’,‘Edit’ and ‘Delete’.

- **UI Screenshot:** `garage-workshop-management-dash9.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash9.webp))

#### Job Card

- The Job Card section shows service details that have been converted from the Service using the “Convert to Job Card” action. The status is set to “Open” by default.
- The list page displays all job cards with columns for Job Card Number, Service Card Number, Vehicle Type, Repair Category, Assign To, Service Date, and Status.
- Click the “View action” button to access the job card details. In the View section, you can change the Status using the dropdown (Open, Accepted, Close, Complete) and you can download the job card PDF by clicking the Download button next to the Status dropdown. The Job Card Number, Vehicle Type, Repair Category, Assign To, and Service Details fields are automatically filled from the original service record.
- For Inspection, click the “Create” button to add inspection items using the repeater fields for Product and Cost.

- **UI Screenshot:** `garage-workshop-management-dash10.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash10.webp))

#### Warranty Management

- To add a new Warranty record, click the “Create” button on the warranty page. Select the Parts from the Item dropdown (this comes from the product & service section). specify the warranty date range, and Fill in the Terms and Conditions. Set the Status of the warranty.
- The list page displays all warranty records with columns for Part Name, Warranty Start, Warranty End, Terms, and Status.Available actions include ‘View’, ‘Edit’ and ‘Delete’ for each warranty record.

- **UI Screenshot:** `garage-workshop-management-dash11.webp` — Garage workshop management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash11.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (11 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 8 product screenshots and 11 documentation images (refreshed in v8.6 with RTL and responsive refinements), the UI splits cleanly between the main Garage Dashboard and the technician-scoped My Garage Dashboard, each displaying four KPI cards, a monthly trend graph, and twin recent-activity tables. Operational depth concentrates inside the Job Card View page, combining status transitions, downloadable documents, and repeater-based inspection costing.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Garage Management Dashboard | `garage-workshop-management-dash1.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash1.webp) |
| 2 | Staff Dashboard | `garage-workshop-management-dash2.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash2.webp) |
| 3 | Vehicle Type | `garage-workshop-management-dash3.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash3.webp) |
| 4 | Vehicle Brand | `garage-workshop-management-dash4.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash4.webp) |
| 5 | Vehicle Colours | `garage-workshop-management-dash5.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash5.webp) |
| 6 | Fuel Type | `garage-workshop-management-dash6.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash6.webp) |
| 7 | Repair Category | `garage-workshop-management-dash7.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash7.webp) |
| 8 | Vehicle Management | `garage-workshop-management-dash8.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash8.webp) |
| 9 | Service Management | `garage-workshop-management-dash9.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash9.webp) |
| 10 | Job Card | `garage-workshop-management-dash10.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash10.webp) |
| 11 | Warranty Management | `garage-workshop-management-dash11.webp` | Garage workshop management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garage-workshop-management-dash/garage-workshop-management-dash11.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 January 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Garage Workshop Management Add-on : Garage Workshop Management Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Garage Workshop Management Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Garage/Workshop Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Customer Digital Estimate Approval & Automated Invoice Conversion on Job Card Complete

Send itemized Inspection Product + Cost estimates to vehicle owners for digital sign-off before work starts, and automatically convert a Completed Job Card into a payable customer Invoice with multi-warehouse part stock deduction.

### 6.2 [Architecture & API] Deduplicate Fleet Vehicle/Fuel Master Data & Link Warranties to Specific Job Cards/VINs

Eliminate redundant Vehicle Type/Fuel Type/Vehicle creation between Fleet and Garage by directly referencing Fleet vehicle records via VIN/Plate, and bind Part Warranties to the exact Vehicle and Job Card Number.

### 6.3 [UX & UI] Service Bay Capacity Board, VIN Decoder & Vehicle Intake Damage Diagram

Provide a visual bay-scheduling board for mechanics, VIN barcode lookup auto-filling Make/Model/Year, and an interactive car-body sketch to mark pre-existing scratches/dents upon drop-off.

### 6.4 [Master HRMS Integration] Mechanic Flat-Rate Labor Hours, Certification Levels & Productivity Payroll

Link Assign To technicians directly to Master HRMS employee accounts to track booked flat-rate hours versus clock-in hours, verify ASE/EV-safety certifications, and automate mechanic productivity bonuses.
