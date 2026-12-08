# Garden Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/garden-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Garden Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage plants, maintenance tasks, and garden operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/garden-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GardenManagement |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 874 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, Search, Edit, Delete, View |

---

## 2. End-to-End Functional Flow Explanation

Grounds managers begin by mapping physical zones in Garden Beds Management (with dimensions, locations, and soil types) and registering flora in Plants Management linked to those beds along with growth status and care requirements. Horticulturists configure recurring Watering Schedules and Fertilizer Schedules for each plant and outline multi-month Seasonal Plans (Spring through Winter). Field caretakers record completed pruning, watering, or upkeep tasks in Maintenance Logs and report emerging plant health issues in Pest & Diseases Management, updating symptoms, treatment dates, and recovery statuses until resolved.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Garden Beds (Size, Location, Soil Type)"] --> B["Register Plants Linked to Beds & Care Needs"]
  B --> C["Configure Watering & Fertilizer Schedules"]
  B --> D["Build Seasonal Activity Plans (Spring-Winter)"]
  C --> E["Execute & Log Daily Maintenance Activities"]
  E --> F["Detect Symptoms & Log Pest/Disease Reports"]
  F --> G["Apply Treatments & Track Plant Recovery Status"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Garden Bed Provisioning & Cascade Delete | Admin creates a new Garden Bed or deletes an existing Garden Bed record | Persists bed metadata (dimensions, soil type) or executes a relational cascade delete across dependent plant entries | New beds populate the Garden Bed dropdown in Plants Management; deleting a bed immediately removes all linked plant records |
| Plant Cataloging | Gardener registers a plant with Garden Bed, growth status, watering/fertilizer requirements, and planting date | Binds plant record to its host bed and exposes it across operational scheduling tables | Plant becomes selectable in Watering Schedules, Fertilizer Schedules, Maintenance Logs, and Pest & Diseases forms |
| Hydration & Nutrient Scheduling | Supervisor saves a Watering Schedule (frequency, water time) or Fertilizer Schedule (date applied, next due) | Stores recurring care intervals and due dates per plant | Schedules list in searchable operational tables showing Last Watered and Next Due markers for daily rounds |
| Maintenance Activity Recording | Caretaker submits a Maintenance Log with maintainer details, date, plant link, and activity notes | Appends historical care record tied to the target plant | Log renders in Maintenance Logs table searchable by maintainer, date, or plant with View/Edit/Delete controls |
| Pest & Disease Incident Resolution | Horticulturist reports a pest/disease with symptoms and later edits the record with treatment date and recovery status | Updates plant health incident lifecycle from reported through treated/recovered | Status updates in Pest & Diseases table providing longitudinal plant health audit history |


### Documented Data Table Schemas
- **Columns:** Name, Size, Location, Soil Type, and Actions
- **Columns:** Plant Name, Plant Type, Garden Bed, Growth Status, Water Requirements, Fertilizer Requirements, Planting Date, Last Watered Date, and Actions
- **Columns:** Plant Name, Frequency, Water Time, Last Watered, Status, and Actions
- **Columns:** Plant Name, Fertilizer Name, Type, Date Applied, Next Due, and Actions
- **Columns:** Plant Name, Name, Email, Date, and Actions
- **Columns:** Season, Start Date, End Date, and Actions
- **Columns:** Name, Plant, Reported Date, Status, Treatment Date, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Garden Management is a comprehensive operational Add-On designed to help you efficiently manage gardens, plants, and their ongoing care activities from a single platform. It enables you to organise garden beds, track plant growth, plan watering and fertiliser schedules, record maintenance activities, monitor pests and diseases, and manage seasonal planning with clarity and control.

This Add-On provides structured data management, scheduling, and historical tracking to ensure healthier plants, improved productivity, and better garden planning throughout the year.

### How To Install The Add-On?

Use the given link to set up Garden Management Add-On: Setup Add-On.

### How to Use the Garden Management Add-On?

- After purchasing the Add-On, search for the Garden Management Add-On in the sidebar.
- You will see seven subpages over there. The first one is for Garden beds.

#### Garden Beds Management

- Garden Beds Management allows you to define and organise different garden areas where plants are grown.
- To create a new garden bed, click the “Create” button at the top of the Garden Beds page. Enter the garden bed name, size (dimensions or area), physical location, and soil type, then save the record.
- The list page displays all garden beds in a table with columns for Name, Size, Location, Soil Type, and Actions. Use the Search option to quickly find specific garden beds.
- Available actions include Edit to modify information and Delete to remove the garden bed. Deleting a garden bed will automatically remove all related plant records to maintain data integrity.
- Garden beds serve as the foundation for plant assignment and overall garden structure.

- **UI Screenshot:** `garden-management-dash1.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash1.webp))

#### Plants Management

- Plants Management helps you track individual plants, their growth stages, and care requirements.
- To create a plant record, click “Create” and enter the plant name, plant type, Garden Bed, growth status, water requirements, fertilizer requirements, planting date, and last watered date Save the record to add it to the system.
- The list page shows plants with columns for Plant Name, Plant Type, Garden Bed, Growth Status, Water Requirements, Fertilizer Requirements, Planting Date, Last Watered Date, and Actions. Search and filter options allow quick access to specific plants.
- From the Actions column, you can Edit plant details as growth progresses, or Delete the plant record if it is no longer required.
- Plants act as the central link for watering schedules, fertiliser schedules, maintenance logs, and pest tracking.

- **UI Screenshot:** `garden-management-dash2.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash2.webp))

#### Watering Schedules Management

- Watering Schedules Management ensures plants receive water at the right frequency and time.
- To create a watering schedule, click “Create”, select the plant from the dropdown, define the watering frequency, set the scheduled water time, and enter the last watered date. Save the schedule.
- The list page displays schedules with columns for Plant Name, Frequency, Water Time, Last Watered, Status, and Actions. Use Search to locate specific schedules easily.
- Available actions include Edit to modify timing or frequency, Delete to remove a schedule.
- This module helps maintain consistent watering routines and avoid over- or under-watering.

- **UI Screenshot:** `garden-management-dash3.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash3.webp))

#### Fertilizer Schedules Management

- Fertilizer Schedules Management tracks fertilizer applications and future requirements.
- To create a fertiliser schedule, click “Create”, select the plant, enter the fertilizer name and type, set the applied date, define the next due date, and add optional notes. Save the schedule.
- The list page shows schedules with columns for Plant Name, Fertilizer Name, Type, Date Applied, Next Due, and Actions. Search helps quickly identify upcoming or past applications.
- Available actions include View for schedule details, Edit to modify dates or notes, and Delete to remove schedules.
- This ensures consistent nutrient management for optimal plant growth.

- **UI Screenshot:** `garden-management-dash4.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash4.webp))

#### Maintenance Logs Management

- Maintenance Logs Management records all maintenance activities performed on plants.
- To add a maintenance log, click “Create”, enter the maintainer’s name and email, select the maintenance date, describe the activity in detail, and link it to the relevant plant. Save the entry.
- The list page displays logs with columns for Plant Name, Name, Email, Date, and Actions. Use Search to filter logs by maintainer, date, or plant.
- Actions include View to see full maintenance details, Edit to update information, and Delete to remove outdated or incorrect logs.
- Maintenance logs provide a complete history of plant care activities for accountability and tracking.

- **UI Screenshot:** `garden-management-dash5.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash5.webp))

#### Seasonal Planning Management

- Seasonal Planning Management helps organise garden activities based on seasons.
- To create a seasonal plan, click “Create”, enter the season name (Spring, Summer, Fall, or Winter), define the start and end dates, and add planned activities. Save the plan.
- The list page shows records with columns for Season, Start Date, End Date, and Actions.
- Available actions include View for full seasonal plans, Edit to update schedules or activities, and Delete to remove obsolete plans.
- Seasonal planning ensures timely preparation and effective resource allocation throughout the year.

- **UI Screenshot:** `garden-management-dash6.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash6.webp))

#### Pest & Diseases Management

- Pest & Diseases Management enables early detection and treatment tracking to protect plant health.
- To create a record, click “Create”, enter the pest or disease name, select the affected plant, set the reported date, describe symptoms, add treatment details, specify the treatment date, and choose the status. Save the record.
- The list page displays columns for Name, Plant, Reported Date, Status, Treatment Date, and Actions. Use Search to locate specific issues.
- Actions include View to see complete details, Edit to update treatment information, Delete to remove records.
- This module helps maintain plant health and prevents widespread issues.

- **UI Screenshot:** `garden-management-dash7.webp` — garden management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** With 8 product screenshots and 7 documentation screenshots, Garden Management is a compact, standalone back-office module consisting exclusively of seven flat sidebar CRUD tables (Garden Beds, Plants, Watering Schedules, Fertilizer Schedules, Maintenance Logs, Seasonal Planning, Pest & Diseases) with simple keyword search and modal dialogs, lacking an executive dashboard, calendar view, or cross-module links.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Garden Beds Management | `garden-management-dash1.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash1.webp) |
| 2 | Plants Management | `garden-management-dash2.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash2.webp) |
| 3 | Watering Schedules Management | `garden-management-dash3.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash3.webp) |
| 4 | Fertilizer Schedules Management | `garden-management-dash4.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash4.webp) |
| 5 | Maintenance Logs Management | `garden-management-dash5.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash5.webp) |
| 6 | Seasonal Planning Management | `garden-management-dash6.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash6.webp) |
| 7 | Pest & Diseases Management | `garden-management-dash7.webp` | garden management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/garden-management-dash/garden-management-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : Garden Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Prevent Silent Cascade Deletion of Plant Histories on Bed Removal

Replace the destructive automatic cascade delete when removing a Garden Bed with a protective reassignment/archive workflow so multi-year plant, fertilizer, and pesticide treatment records cannot be accidentally wiped.

### 6.2 [Workflow & Automation] Automated Overdue Care Task Generation & Weather-Aware Alerts

Add a scheduled job that reads Watering Schedules and Fertilizer `Next Due` dates to auto-generate daily mobile/dashboard checklists and push overdue alerts, optionally pausing watering reminders via weather/rain forecast APIs.

### 6.3 [Master HRMS Integration] Replace Free-Text Maintainer Fields with HRMS Groundskeeper Assignments

Replace manual Maintainer Name and Email text inputs in Maintenance Logs with Master HRMS Employee selectors so field labor hours, pesticide-handling certifications, and seasonal shift rosters sync directly with HR and Payroll.

### 6.4 [UX & UI] Grounds Operations Dashboard, Spatial Bed Map & Care Calendar

Build a visual Garden Dashboard summarizing overdue waterings, upcoming fertilizations, active pest outbreaks, and a monthly calendar overlaying Seasonal Planning timelines across beds.

### 6.5 [Architecture & API] Consumables Inventory Link & IoT Soil Sensor Webhook Ingestion

Link Fertilizer and Pest Treatment applications to Core Inventory and Account modules to track chemical stock depletion and landscaping costs, and expose a webhook endpoint for IoT soil moisture and pH sensors.
