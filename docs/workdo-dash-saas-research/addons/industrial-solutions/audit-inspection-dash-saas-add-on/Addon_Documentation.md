# Audit Inspection — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/audit-inspection-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Audit & Inspection – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage audits, inspections, and compliance processes in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/audit-inspection-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AuditInspection |
| **Documented Sections** | 15 |
| **Documentation Word Count** | 1636 words |
| **Embedded Workflow Screenshots** | 11 images |
| **Cross-Module References** | System Setup, Workflow |
| **Detected UI Actions** | Schedule, Create, Edit, Delete, Search, View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup across four hierarchical layers: define questions with 0-10 minimum passing scores in Checklist Items, assemble question sets into Checklists, bind Checklists to Audit Types, and classify sectors in Industry Types. Administrators then onboard client facilities in Manage Factories (linking Client, Industry Type, address, and image). Core audit execution begins in Manage Audits where selecting an Audit Type dynamically unlocks its linked Checklist, assigning an Auditor and Schedule Date in Scheduled status—immediately surfacing on the Auditor's Today's Schedule and Client Dashboard. During fieldwork, the auditor records question scores (0-10) in Manage Audit Responses, which automatically computes Passed/Failed per question and transitions the parent Audit to In Progress. Finally, creating a record in Manage Audit Results locks in an auto-calculated read-only Compliance Score (%) and Compliance/Non-Compliance verdict, transitioning the Audit to Completed (and cleanly reverting to In Progress if the result record is removed).

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Build Checklist Items (Min Score), Checklists & Audit Types"] --> B["Register Client Factories by Industry Type"]
  B --> C["Schedule Audit (Auto-Load Checklist & Assign Auditor)"]
  C --> D["Surface Audit on Auditor Today's Schedule"]
  D --> E["Submit Question Scores (0-10) & Auto Pass/Fail"]
  E --> F["Auto-Transition Audit Status to In Progress"]
  F --> G["Generate Audit Result (Read-Only Compliance %)"]
  G --> H["Auto-Complete Audit & Update Client Compliance Dashboard"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cascading Audit Type to Checklist Loading | Administrator selects an Audit Type while scheduling a new visit in Manage Audits | Resolves the Checklist mapped to that Audit Type in System Setup and unlocks the dependent Checklist selector | Auto-populates the required checklist, schedules the audit as Scheduled, and pushes it to the assigned Auditor Dashboard and Client Dashboard |
| Response Scoring & Automatic In-Progress Transition | Auditor selects an Audit in Manage Audit Responses, chooses an auto-loaded Question, enters a 0-10 Score, and submits | Compares entered Score against the Checklist Item's Min Score threshold to determine Passed or Failed, and triggers parent Audit state mutation | Displays Passed/Failed badge on the response row and automatically transitions the parent Audit status from Scheduled to In Progress |
| Automated Compliance Score Calculation & Completion | Auditor or Admin creates an Audit Result for an audit in Manage Audit Results | Aggregates all submitted Audit Responses to auto-compute the read-only Compliance Score (%) and transitions parent Audit status | Populates non-editable Compliance Score (%), records Compliance/Non-Compliance badge, transitions Audit status to Completed, and refreshes Admin/Client Compliance Overview metrics |
| Result Deletion State Rollback | Administrator deletes an Audit Result record in Manage Audit Results | Removes final verdict entry and executes compensating state rollback on the parent Audit record | Automatically reverts the parent Audit status from Completed back to In Progress so additional responses or re-evaluation can proceed |
| Role-Based Multi-Tenant Dashboard Filtering | An Admin, Auditor, or Client logs into the Audit Inspection Dashboard | Applies role-scoped visibility predicates (all factories for Admin, assigned audits for Auditor, client-owned factories for Client) | Renders tailored KPI cards, Today's Schedule, or Client Compliance Overview strictly scoped to the signed-in role |


### Documented Data Table Schemas
- **Columns:** Question, Min Score, and Action
- **Columns:** Name, Questions, Status, and Action
- **Columns:** Name, Checklist, Description, Status, and Action
- **Columns:** Name, Description, Status, and Action
- **Columns:** Image, Name, Industry Type, Client Name, City, Country, and Action
- **Columns:** Audit Name, Audit Type, Auditor, Factory, Schedule Date, Status, and Actions
- **Columns:** Audit, Question, Score, Status, and Actions
- **Columns:** Audit Name, Compliance Score (%), Status, and Actions


### Documented Lifecycle & Status Transitions
- status changes to In Progress in the Audit section
- status changes to Completed; if deleted, it reverts to In Progress

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Audit Inspection Add-On is a comprehensive audit management solution that enables organizations to plan, conduct, and evaluate factory audits from end to end. From configuring checklists and audit types in System Setup to scheduling audits, submitting scored responses, and automatically generating compliance results, the platform streamlines the entire audit workflow. Dedicated dashboards for administrators, auditors, and clients provide real-time visibility into audit progress and compliance outcomes across all registered factories.

### How to Install the Add-On?

To Set Up the Asset Borrow & Rent Add-On, you can follow this link: Setup Add-On.

### How to use the Audit Inspection Add-On?


#### Audit Inspection Dashboard

- The Audit Inspection Dashboard provides a complete overview of the audit system’s performance through various visual elements and summary information.
- A row of summary cards at the top displays key metrics: Total Audits, Scheduled (upcoming audits), In Progress (active audits), Completed (finished audits), and Factories (total registered factories).
- The Audit Status Distribution chart presents a donut graph segmented by Completed, In Progress, and Scheduled audits, allowing quick assessment of overall audit progress.
- The Audit Results Overview panel summarizes compliance outcomes, including total Compliance results, Non-Compliance results, and the Average Compliance Score (%) across completed audits.
- The Recent Audits panel lists the latest audit activities, showing audit name, associated factory, audit type, assigned auditor, scheduled date, and current status badge for quick monitoring and action.

- **UI Screenshot:** `audit-inspection-dash1.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash1.webp))

##### Auditor Dashboard

- The Auditor Dashboard gives each auditor a personalized view of their assigned workload and schedule. At the top, summary cards display My Audits, Today, Scheduled, In Progress, and Completed counts.
- The Today’s Schedule section highlights audits assigned to the auditor for the current date, while the Recent Audits panel lists their most recently active audits along with the factory, audit type, date, and current status.

- **UI Screenshot:** `audit-inspection-dash2.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash2.webp))

##### Client Dashboard

- The Client Dashboard provides clients with a focused view of audits associated with their factories, with summary cards displaying My Audits, Scheduled, In Progress, and Completed counts.
- The Compliance Overview section shows the total number of Compliance results, Non-Compliance results, and the Average Compliance Score (%) across all audits linked to the client.
- The Recent Inspections panel lists the most recent inspections associated with the client, showing the audit name, factory, audit type, assigned auditor, date, and current status.

- **UI Screenshot:** `audit-inspection-dash3.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash3.webp))

#### System Setup

- The System Setup section allows administrators to configure foundational data used across the system. It currently includes Checklist Items, Checklists, Audit Types, and Industry Types, all of which are referenced when creating and managing audits throughout the platform.

##### Checklist Items

- To add a new checklist item, click the “Create” button on the Checklist Items page. Enter the Question in the provided text field and specify a Min Score between 0 and 10, representing the minimum acceptable score during an audit.
- The Checklist Items list displays all configured items in a table with columns for Question, Min Score, and Action.
- Available actions include Edit to update or modify an existing checklist item, and Delete to permanently remove the item from the system.
- Checklist items that are actively referenced in checklists should be managed carefully, as changes may affect existing checklists and related audit records.

- **UI Screenshot:** `audit-inspection-dash4.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash4.webp))

##### Checklists

- To add a new checklist, click the “Create” button on the Checklists page. Enter the Name of the checklist, select one or more Questions from the dropdown (sourced from configured Checklist Items), and toggle the Status switch to enable or disable the checklist upon creation.
- The Checklists list displays all configured checklists in a table with columns for Name, Questions, Status, and Action. The Questions column shows a preview of associated questions, with a “+more” indicator when additional questions exist beyond the visible preview.
- Available actions include Edit to update or modify an existing checklist, and Delete to permanently remove it from the system.
- Checklists that are actively linked to audit types should be managed carefully, as changes may impact ongoing or scheduled audits.

- **UI Screenshot:** `audit-inspection-dash5.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash5.webp))

##### Audit Types

- To add a new audit type, click the “Create” button on the Audit Types page. Enter the Name, select an associated Checklist from the dropdown to link a predefined set of questions, optionally add a Description for context, and toggle the Status switch to enable or disable the audit type upon creation.
- The Audit Types list displays all configured types in a table with columns for Name, Checklist, Description, Status, and Action. Status badges indicate whether an audit type is Active or Inactive.
- Available actions include Edit to update or modify an existing audit type, and Delete to permanently remove it from the system.
- Audit types that are actively in use should be managed carefully, as modifications may affect audit records and scheduled audits that reference them.

- **UI Screenshot:** `audit-inspection-dash6.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash6.webp))

##### Industry Types

- To add a new industry type, click the “Create” button on the Industry Types page. Enter the Name, optionally add a Description to explain the characteristics or scope of the industry, and toggle the Status switch to enable or disable the industry type upon creation.
- The Industry Types list displays all configured types in a table with columns for Name, Description, Status, and Action. Status badges indicate whether an industry type is Active or Inactive.
- Available actions include Edit to update or modify an existing industry type, and Delete to permanently remove it from the system.
- Industry types that are actively referenced in the platform should be managed carefully, as changes may affect records and configurations that depend on them.

- **UI Screenshot:** `audit-inspection-dash7.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash7.webp))

#### Manage Factories

- To add a new factory record, click the “Create” button on the Manage Factories page. Select the Client to associate the factory and choose the Industry Type to categorize it by sector.
- Enter the Factory Name and optionally provide City, State, Country, and Pincode to define the location. Use the Browse button to upload a Factory Image and optionally enter the full Address in the text area.
- The list page displays all factory records in a table with columns for Image, Name, Industry Type, Client Name, City, Country, and Action. The layout can be toggled between list view and grid view.
- Use the Search bar to find a factory by keyword. Apply filters using the Client and Industry Type dropdowns, then click Apply to activate filters or Clear to remove them.
- In the Actions column, select View to inspect full details, Edit to modify the record, or Delete to permanently remove the factory from the system.

- **UI Screenshot:** `audit-inspection-dash8.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash8.webp))

#### Manage Audits

- To add a new audit record, click the “Create” button on the Manage Audits page. Enter the Audit Name, select the Factory where the audit will take place, and choose the Audit Type to define the category.
- The Checklist dropdown becomes available only after selecting an Audit Type, as it loads the checklist linked to that type. Select the assigned Auditor and use the date picker to set the Schedule Date.
- The list page displays audit records in a table with columns for Audit Name, Audit Type, Auditor, Factory, Schedule Date, Status, and Actions. Audit Name and Schedule Date columns support sorting. Newly created audits are set to Scheduled by default.
- Status badges indicate whether an audit is Scheduled, In Progress, or Completed. The layout can be toggled between list view and grid view.
- Use the Search bar to find audits by keyword. Apply filters using Factory, Audit Type, Auditor, and Status dropdowns, then click Apply to activate filters or Clear to reset them.
- In the Actions column, select View to inspect full details, Edit to modify the record, or Delete to permanently remove the audit. Audits marked as Completed may have restricted editing options to preserve record integrity.

- **UI Screenshot:** `audit-inspection-dash9.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash9.webp))

#### Manage Audit Responses

- To add a new audit response, click the “Create” button on the Manage Audit Responses page. Select the Audit from the dropdown to associate the response with a specific audit.
- The Question dropdown becomes available only after selecting an Audit, as it loads the checklist questions linked to that audit. Enter a Score between 0 and 10 and optionally add a Description for additional context. Click Create to save or Cancel to discard the entry.
- The list page displays audit response records in a table with columns for Audit, Question, Score, Status, and Actions. The Audit column supports sorting for easier organization.
- Status badges indicate whether a response has Passed or Failed based on the score compared to the minimum score threshold. When responses are submitted, the associated audit status changes to In Progress in the Audit section.
- Use the Search bar to find responses by question keyword. Apply filters using the Audit and Status dropdowns, then click Apply to activate filters or Clear to reset them.
- In the Actions column, select View to inspect full details, Edit to modify the response, or Delete to permanently remove it. Responses linked to completed audits may have restricted editing options to preserve record integrity.

- **UI Screenshot:** `audit-inspection-dash10.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash10.webp))

#### Manage Audit Results

- To add a new audit result, click the “Create” button on the Manage Audit Results page. Select the Audit from the dropdown to associate the result with a specific audit.
- The Compliance Score (%) is automatically calculated from submitted audit responses and cannot be manually entered. Select the Status (Compliance or Non-Compliance) and optionally add a Remark for additional notes.
- The list page displays audit results in a table with columns for Audit Name, Compliance Score (%), Status, and Actions. Status badges indicate Compliance or Non-Compliance based on the calculated score. When a result is created, the audit status changes to Completed; if deleted, it reverts to In Progress.
- Use the Search bar to find results by audit name. Apply the Status filter to narrow results by compliance outcome, then click Apply to activate or Clear to remove the filter.
- In the Actions column, select View to inspect full details or Delete to permanently remove the result. Audit results are system-generated from responses and cannot be edited to preserve data accuracy and integrity.

- **UI Screenshot:** `audit-inspection-dash11.webp` — audit inspection ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash11.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (11 screenshots)

> [!TIP]
> **Visual UX Review:** Across 9 product images and 11 documentation screenshots, Audit Inspection exhibits crisp SaaS analytics design: three tailored dashboards (including an Admin donut chart for Scheduled/In Progress/Completed and Client/Auditor workload cards), toggleable list/grid views on Factories and Audits, sortable audit tables, and cascading modal forms where dependent dropdowns unlock dynamically (note: doc section D2 contains a copy-paste link typo referencing Asset Borrow & Rent).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Audit Inspection Dashboard | `audit-inspection-dash1.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash1.webp) |
| 2 | Auditor Dashboard | `audit-inspection-dash2.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash2.webp) |
| 3 | Client Dashboard | `audit-inspection-dash3.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash3.webp) |
| 4 | Checklist Items | `audit-inspection-dash4.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash4.webp) |
| 5 | Checklists | `audit-inspection-dash5.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash5.webp) |
| 6 | Audit Types | `audit-inspection-dash6.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash6.webp) |
| 7 | Industry Types | `audit-inspection-dash7.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash7.webp) |
| 8 | Manage Factories | `audit-inspection-dash8.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash8.webp) |
| 9 | Manage Audits | `audit-inspection-dash9.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash9.webp) |
| 10 | Manage Audit Responses | `audit-inspection-dash10.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash10.webp) |
| 11 | Manage Audit Results | `audit-inspection-dash11.webp` | audit inspection | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/audit-inspection-dash/audit-inspection-dash11.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 30 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Audit Inspection Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Audit Inspection Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Single-Screen Bulk Audit Questionnaire Runner with Photo Evidence

Manage Audit Responses currently forces auditors to click Create repeatedly one question at a time via a dropdown—impractical for 50-question factory audits. Build a single unified Audit Execution Sheet rendering every checklist question inline with 0-10 sliders, auto-save drafts, mandatory photo/evidence uploads on Failed items, and offline PWA caching for low-connectivity factory floors.

### 6.2 [Workflow & Automation] Corrective Action Plans (CAPA) & Automated Re-Audit Scheduling

Failed responses and Non-Compliance results currently terminate at Manage Audit Results with no remediation workflow. Auto-generate Corrective & Preventive Action (CAPA) tickets assigned to the Factory Client with remediation due dates, photographic proof uploads, and automatic follow-up audit scheduling.

### 6.3 [Architecture & API] Immutable Checklist Versioning Snapshots & Weighted Criteria

Docs warn that editing or deleting active Checklist Items affects existing checklists and audits. Snapshot the exact checklist questions, weights (e.g., Critical Zero-Tolerance safety items vs. Minor observations), and Min Scores onto the Audit at creation time so historical Compliance Scores remain mathematically immutable.

### 6.4 [Security & Compliance] Tamper-Evident Branded PDF Audit Certificates & Geotagged Check-Ins

Allow auditors and factory managers to co-sign completed Audit Results digitally, stamp GPS check-in coordinates proving on-site inspection, lock finalized results against silent deletion (requiring formal Re-Open Audit approval), and export ISO/ESG-ready PDF audit reports.

### 6.5 [Master HRMS Integration] Auditor Accreditation Matching & Field Travel Expense Sync

Connect Auditor selection to Master HRMS employee certifications (e.g., ISO 9001/45001 Lead Auditor credentials matched to Industry Type), active leave calendars, and field-audit travel/per-diem expense claims routed directly into HRMS Expense & Payroll.
