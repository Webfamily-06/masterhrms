# Construction Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/construction-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Construction Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage projects, sites, and construction operations in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/construction-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ConstructionManagement |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 2010 words |
| **Embedded Workflow Screenshots** | 12 images |
| **Cross-Module References** | Project, Projects, System Setup, Workflow |
| **Detected UI Actions** | View, Create, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Project admins establish foundational Material Units, Site Inspection Types, and Site Compliance Types in System Setup before creating Construction Sites (Planned, In Progress, or Completed) with assigned project teams. Site managers catalog Construction Materials with unit costs and stock quantities; as work progresses, Material Pickings draw stock out of inventory (automatically decreasing available quantity) and Internal Pickings transfer surplus materials between job sites. Leftover or damaged items from construction, pickings, or internal pickings are recorded as categorized Material Scraps (automatically reducing internal picking balances and documenting reuse conditions). Concurrently, inspectors schedule and complete Site Inspections whose findings generate linked Compliance records tracked from Pending and In Progress through Approved.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Material Units, Inspection Types & Compliance Types"] --> B["Create Construction Sites & Assign Site Teams"]
  B --> C["Register Site Construction Materials & Costs"]
  C --> D["Create Material Pickings (Auto-Decrease Site Stock)"]
  D --> E["Execute Inter-Site Internal Pickings"]
  E --> F["Log Categorized Material Scraps (Adjust Balances)"]
  B --> G["Conduct Site Inspections & Track Compliance Approval"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Site Material Picking Deduction | Logistics coordinator creates a Material Picking referencing a Construction Site material and quantity | Validates stock availability, persists delivery status (Pending, In Progress, Completed, Cancelled), and subtracts picked quantity from the parent Construction Material stock | Decreases remaining material quantity automatically on the Construction Materials ledger and updates site resource summaries |
| Internal Picking Scrap Adjustment | Site engineer logs a Material Scrap referencing an active Internal Picking source | Categorizes scrap by origin source, computes net retained transfer balance, and decrements the linked Internal Picking quantity | Populates the source-segregated column on the Material Scraps board and updates the Internal Picking balance |
| Consolidated Site Detail Inspection | Manager clicks View on a Construction Site row | Aggregates site metadata, summary metric counts, linked Site Inspections, and Construction Materials into a unified context | Renders the Site General overview with inline Create/Edit/Delete controls for inspections and materials without leaving the site screen |
| Inspection-to-Compliance Tracking | Inspector completes a Scheduled Site Inspection and Compliance Officer creates a linked Compliance record | Binds Site, Inspection Name, and System-Setup Compliance Type and tracks state across Pending, In Progress, and Approved | Updates the 6-Month Construction Trend chart on the dashboard and maintains an auditable resolution register per job site |


### Documented Data Table Schemas
- **Columns:** each category of scrap


### Documented Lifecycle & Status Transitions
- status from the dropdown like “Pending”, “In Progress”, “Completed”, “Cancelled” and Description ensuring materi
- status from the dropdown like “Scheduled”, “In Progress”, “Completed”, “Cancelled”, the inspector’s name, email,

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

This documentation provides a comprehensive guide to integrating Construction Management features, enabling efficient handling of materials, inspections, compliance, pickings, internal pickings, and scraps. It covers key functionalities such as project creation, resource allocation, task management, and reporting. Whether you are setting up the system for the first time or optimizing an existing workflow, this guide serves as a complete resource to streamline construction operations and enhance overall project efficiency.

### How to Install the Add-On?

To Set Up the Construction Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Construction Management Add-On?

- After purchasing the Construction Management Add-On, go to the sidebar of your dashboard, where you’ll find the Construction Management page. This is where you will begin using the Add-On and managing all the construction-related tasks.

#### Dashboard Overview

The Dashboard, which provides a complete overview of your ongoing construction activities through key metrics, charts, and recent updates.

- The Top Dashboard Summary Cards provide a quick snapshot of key construction metrics, including the total number of construction sites with counts of active and completed sites, the total materials with pickings and low-stock indicators, a breakdown of good and damaged material scraps, and the total inspections, along with passed and failed counts.
- The Sites Status Distribution chart visually displays the current status of all construction sites. It categorizes sites into Active, Completed, and Planned, helping you quickly understand project progress and workload distribution across all locations.
- The Partner Performance chart highlights the activity levels and overall performance of project partners. It provides insights into how actively each partner is contributing to ongoing tasks, helping assess efficiency, reliability, and collaboration quality.
- The Construction Trend (Last 6 Months) chart presents a month-by-month overview of key project metrics. It shows the progress of Inspections, Materials, and Sites over the past six months, allowing you to track growth trends, identify patterns, and monitor operational performance over time.
- The Recent Sites section displays the most newly created construction sites, along with their current status and creation date. It helps you quickly view the latest additions to ongoing projects, and the View All option opens the complete list of all construction sites.
- The Recent Inspections section lists the latest inspection records, showing key details such as the inspection title, associated construction site, scheduled date, and current status. This allows you to easily track recent inspection activities and follow up on pending or completed tasks.

- **UI Screenshot:** `construction-management-dash1.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash1.webp))

#### System Setup

When you enter the system setup, it provides sections, which are as follows: Material Units, Site Inspection Types, and Site Compliance Types

##### Material Units

- To create a new material unit, click the “Create” button at the top of the page and enter the name and select the status in the dropdown “Active” or ”Inactive”.
- The list page displays material units with their name and is active.
- You can click the “Edit” button to modify an existing material unit or the “Delete” button to remove the material unit.

- **UI Screenshot:** `construction-management-dash2.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash2.webp))

##### Site Inspection Types

- To create a new site inspection type, click the “Create” button at the top of the page and enter the name and select the status in the dropdown “Active” or ”Inactive”.
- The list page displays site inspection types with their name and is active.
- You can click the “Edit” button to modify an existing site inspection type or the “Delete” button to remove the site inspection type.

- **UI Screenshot:** `construction-management-dash3.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash3.webp))

##### Site Compliance Types

- To create a new site compliance type, click the “Create” button at the top of the page and enter the name and select the status in the dropdown “Active” or ”Inactive”.
- The list page displays site compliance types with their name and is active.
- You can click the “Edit” button to modify an existing site compliance type or the “Delete” button to remove the site compliance type.

- **UI Screenshot:** `construction-management-dash4.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash4.webp))

#### Construction Site

- On the Construction Management page, the first task is to create a construction site, which can be done by clicking the “Create” button at the top of the site page.
- You will need to fill in the necessary details, such as the name of the construction site, the status of the site (which can be “Planned,” “In Progress,” or “Completed”), the start and end dates for the construction, the construction partner’s name, and a description of the construction site.
- Once you’ve filled in all the details and saved the record, the construction site will be successfully added and stored for future reference on the site page.
- You can also view, edit, or delete the construction sites whenever you want.

- **UI Screenshot:** `construction-management-dash5.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash5.webp))

#### View a Construction Site

- If you click on the view button, you will see all the details regarding that construction site. First of all, you will see the
- The General section provides a comprehensive snapshot of the selected construction site. At the top, it displays the Site Name along with summary cards showing the total counts of Material Pickings, Internal Pickings, Inspections, and Compliances for quick reference. The Basic Information panel highlights essential site details, including the site name, current status, start and end dates, and a visual progress bar indicating the overall completion percentage. On the right side, the Construction Partners panel lists all associated partners along with their contact information. At the bottom of the section, the Description area provides additional notes or detailed information related to the construction site.
- Below that, there is a list of inspections. You can add new construction inspections with the help of the create button given at the top of the list, and also view, edit, and delete the inspections from the action column.
- Besides this, you will see the list of construction materials. You can easily create, edit, or delete the materials with the help of their respective buttons.
- After that, you will get to see the list of inspection compliances, at the top of which there is a create button through which you can create new inspection compliances, and you can also view, edit, or delete the inspection compliances easily.
- Below these lists, you will also see the lists of construction pickings, construction scraps, and internal pickings. You can create, view, edit, or delete these things very easily from here.

- **UI Screenshot:** `construction-management-dash6.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash6.webp))

#### Construction Materials

- After setting up a construction site, the next step is to build a record of the materials used for the construction, which you can do by going to the Construction Materials page.
- On the Construction Materials page, click the create button to create a new material record, and provide the necessary material details such as the material name, select the unit form, dropdown its load from the System setup in Material Units, quantity, cost per unit, select the Construction Site from dropdown its load from in Construction Site and status select in dropdown “Available”, “Not Available”.
- Once you create the construction materials, they will be visible on the materials page, and you can edit or delete them easily.
- When you create a picking with this material, the quantity of that material will decrease.
- If you edit or delete a picking and its status is not “delivered”, the quantity will increase or decrease automatically.
- Once saved, the material will be listed on the Materials page, where you can view its details, make edits, or delete it as needed.

- **UI Screenshot:** `construction-management-dash7.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash7.webp))

#### Material Pickings

- After you’ve created the materials, you can move on to the material pickings, which involve selecting and gathering the materials or tools required for a specific task or project.
- To initiate material pickings, go to the material pickings page and click on the “Create” button to create a new picking record.
- You will need to enter details such as the picking name, the construction site where the construction material will be used, the material unit and material quantity, materials delivery date, the supplier name, the supplier email, supplier phone number, and status select in the dropdown “Ordered”, “Delivered”, “Cancelled.”
- Once you create the picking, you can view its details on the pickings page and edit or delete it whenever you want.
- The picking quantity decreases when internal picking is created using the selected picking.
- If the internal picking status is not “Delivered” and it is later edited or deleted, the picking quantity will automatically increase or decrease.

- **UI Screenshot:** `construction-management-dash8.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash8.webp))

#### Internal Picking

- In addition to standard picking, you can also manage internal picking if you need to transfer materials from one construction site to another.
- To create an internal picking record, navigate to the Internal Picking page and click on the “Create” button. Here, you will need to enter details Internal Picking Name, Material Unit Auto-filled from picking, select the From Site form the dropdown, select the To Site from the dropdown, select the From Site Pickings from the dropdown, select the To Site Pickings from the dropdown, Material Quantity, select the status from the dropdown like “Pending”, “In Progress”, “Completed”, “Cancelled” and Description ensuring materials are correctly assigned between the two sites involved.
- After creating the internal picking, you can view its details on the internal picking page, and also view, edit, or delete it whenever you want.
- The quantity in internal picking decreases when scraps are created using a selected internal picking.
- If scraps are edited or deleted, the internal picking quantity will automatically increase or decrease.

- **UI Screenshot:** `construction-management-dash9.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash9.webp))

#### Material Scraps

- The final step in the construction management process is managing scraps, which are leftover materials or items from construction, pickings, or internal pickings.
- You can create the scraps with the help of the create button given at the top. Just select the construction site from the dropdown, select the type of scrap from the dropdown, select the scrap materials from the dropdown, the material unit will be generated automatically, enter the material quantity, material condition, and add the description last.
- After creating the scraps, the entry of it will be recorded on the scraps page, including all the necessary details. You can view, edit, or delete the scraps easily.
- On the Scraps page, you will see separate columns for each category of scrap. You can add scraps to the appropriate category based on the source of the scrap; for example, if the scrap is leftover material, you will add it under the “Material” column.
- When scraps are created using selected internal picking, the internal picking quantity decreases.
- If a scrap record is edited or deleted, the quantity of both used material types will automatically adjust (increase or decrease).

- **UI Screenshot:** `construction-management-dash10.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash10.webp))

#### Site Inspections

- After the picking process, you may need to conduct inspections to ensure construction quality and adherence to standards.
- To record an inspection, go to the Inspection page, click on the “Create” button, and enter essential inspection details, including the inspection name, the site being inspected, select inspection type from the dropdown it will comes from system setup inspection type section, select the status from the dropdown like “Scheduled”, “In Progress”, “Completed”, “Cancelled”, the inspector’s name, email, and phone, the date and time of the inspection, as well as a brief description of the inspection.
- After saving the details, the inspection will be listed on the Inspection page for easy tracking and review. You can also view, edit, or delete the inspections whenever you want.

- **UI Screenshot:** `construction-management-dash11.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash11.webp))

#### Compliance

- Once inspections are completed, navigate to the Compliance page to add the necessary compliance records based on the inspector’s findings.
- To create a new compliance, click on the create button given at the top, add the necessary details like compliance name, compliance type, its load from the System setup in compliance type, select the construction site from the dropdown, select the construction inspections from the dropdown, its load from the inspections section, and add the compliance description last.
- Once you create the compliance, it will be visible on the compliance page including all the necessary details like construction site, inspection name, compliance type, status, and an action column from which you can view, edit or delete the compliance whenever you want. You can change the status of compliance with the help of the edit button.
- On this page, you can also monitor the current status of the compliance, which can be either “Approved,” “Pending,” or “In Progress,” depending on the stage of each compliance resolution.

- **UI Screenshot:** `construction-management-dash12.webp` — Construction Management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash12.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (12 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 8 product visuals and 12 documentation screenshots (updated in v8.4 for responsive and RTL views), the UI centers on an analytical dashboard featuring Sites Status Distribution, Partner Performance, and a 6-month multi-metric trend chart. Operational screens use a clean parent-child Site View hub alongside dedicated tables for Materials, Pickings, Internal Pickings, multi-column categorized Scraps, Inspections, and Compliance.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard Overview | `construction-management-dash1.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash1.webp) |
| 2 | Material Units | `construction-management-dash2.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash2.webp) |
| 3 | Site Inspection Types | `construction-management-dash3.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash3.webp) |
| 4 | Site Compliance Types | `construction-management-dash4.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash4.webp) |
| 5 | Construction Site | `construction-management-dash5.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash5.webp) |
| 6 | View a Construction Site | `construction-management-dash6.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash6.webp) |
| 7 | Construction Materials | `construction-management-dash7.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash7.webp) |
| 8 | Material Pickings | `construction-management-dash8.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash8.webp) |
| 9 | Internal Picking | `construction-management-dash9.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash9.webp) |
| 10 | Material Scraps | `construction-management-dash10.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash10.webp) |
| 11 | Site Inspections | `construction-management-dash11.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash11.webp) |
| 12 | Compliance | `construction-management-dash12.webp` | Construction Management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/construction-management-dash/construction-management-dash12.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 February 2025 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Construction Management Add-on : Construction Management Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Construction Management Add-on : Construction Management Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Construction Management Updated
- **v5.9** (February 19th 2025) [Added]: Add-on : Construction Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] BOQ (Bill of Quantities), Budget vs. Actual Cost Variance & WBS Milestones

Add project Bill of Quantities budgets per Construction Site so Material Pickings, Scrap losses, and subcontractor costs automatically compute real-time budget burn and flag material overruns before picking approval.

### 6.2 [Architecture & API] Bi-Directional Sync with Core Projects, Purchase Orders & Equipment Rentals

Link Construction Sites directly to WorkDo Projects tasks/Gantt schedules and auto-generate supplier Purchase Orders when site material quantities drop below critical reorder thresholds.

### 6.3 [Security & Compliance] Geo-Tagged Inspection Photos, Non-Conformance Corrective Actions & Digital Sign-Off

Require GPS-stamped photo evidence and mandatory safety checklist sign-offs on Site Inspections and prevent a Construction Site from moving to Completed while open Pending Compliance issues exist.

### 6.4 [Master HRMS Integration] Site Crew Geofenced Attendance, Subcontractor Safety Inductions & Labor Costing

Integrate assigned site users with Master HRMS geofenced mobile clock-ins, OSHA/safety training badge verification, and daily crew labor allocation per Construction Site.
