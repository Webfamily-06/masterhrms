# Business Process Mapping — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/business-process-mapping-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Business Process Mapping – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to map workflows, processes, and business operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/business-process-mapping-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=BusinessProcessMapping |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 437 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Project, Projects, Contract, Lead, Deal |
| **Detected UI Actions** | Create, Search, Send, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Users start on the Business Process Mapping page and click Create to enter a Process Title, Description, and Related Module/Sub-module (such as Project, Lead, Deal, Property, or Contract), then open the visual Workflow Builder to arrange start points, sequential/branching steps, responsibilities, and end points. Once saved, the process appears both in the searchable, filterable Business Process Mapping registry (showing its Related To context) and directly inside the linked ERP module via the auto-injected Business Mapping action button. For distribution and collaboration, owners either click Send Email to dispatch process details to multiple recipient addresses or click Copy Link to copy a public read-only link for external partners or staff who do not hold ERP credentials.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Click Create on Business Process Mapping Page"] --> B["Define Process Title, Description & Linked Module/Sub-Module"]
  B --> C["Design Visual Flowchart with Start, Steps, Roles & End Nodes"]
  C --> D["Save Process to Searchable & Filterable Registry"]
  D --> E["Expose Contextual Business Mapping Button in Project, Lead, Deal, Property"]
  D --> F["Distribute Process Details via Multi-Recipient Send Email"]
  D --> G["Generate Public Shareable Link via Copy Link"]
  G --> H["External or Non-Logged-In Viewers Inspect Visual Flowchart"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Process Definition & Canvas Creation | User clicks Create, enters Title, Description, Related To module/sub-module, and draws workflow nodes/edges | Validates process metadata, serializes the visual diagram graph structure (nodes, connections, step descriptions), and links foreign module identifiers | Saves the workflow diagram and displays it in the Business Process Mapping list table with Related To metadata |
| Cross-Module Contextual Injection | Business Process Mapping add-on is enabled and a user opens a Project, Lead, Deal, or Property record | Checks module activation hooks and queries process mappings linked to the active module/record context | Renders a dedicated 'Business Mapping' button inside the target module enabling one-click access to the linked operational SOP |
| Email Distribution | User clicks Send Email on a process row and inputs multiple recipient email addresses | Validates email list and dispatches templated process summary emails with diagram reference links via workspace mail transport | Displays email delivery confirmation toast and notifies all listed recipients |
| Public Link Generation | User clicks Copy Link in the process row actions | Generates/retrieves a tokenized public view URL bypassing standard ERP session authentication | Copies the public URL to clipboard with confirmation feedback, allowing any link holder to view the flowchart read-only |
| Search & Module Filtering | User types in Search or applies module/sub-module Filters on the registry page | Filters stored process mappings by title keywords and Related To module taxonomy | Refreshes the process table showing matching workflows and row action menus (View, Edit, Send Email, Copy Link, Delete) |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Business Process Mapping Add-On allows you to create and manage visual flowcharts that represent your business processes and workflows. It helps you document step-by-step procedures for different business activities and link them with specific Projects, Tasks, Leads, Deals, Properties, or Contracts.

By using Business Process Mapping, organizations can standardize operations, improve internal communication, and ensure that processes are followed consistently across teams.

### How to Install the Add-On?

To Set Up the Business Process Mapping Add-On, you can follow this link: Setup Add-On.

### How to Use The Business Process Mapping Add-On?


#### Business Process Mapping

To create a new business process mapping, click the Create button at the top of the Business Process Mapping page. Enter a Title that clearly identifies your business process. Add a Description explaining the purpose and scope of the process. In the Related To field, select the module you want to connect this process with: Project, Task, Lead, Deal, Property, Contract, Other (for custom processes) After selecting the related module and items, click Save to create the business process mapping.

The list page provides Search, and Filters options at the top to help you manage business process mappings easily. The table displays the following columns: Related To Shows the module and sub-module associated with the process, Title Displays the name of the business process, Related Items Shows the connected records, such as projects or tasks, and Actions.

- **UI Screenshot:** `business-process-mapping-dash1.webp` — Business Process Mapping ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash1.webp))

Each business process mapping includes multiple actions that allow you to manage and share your processes effectively. Click Send Email to send process details via email. You can enter multiple recipient email addresses, customize the subject and message, and send the process link directly to participants.

- **UI Screenshot:** `business-process-mapping-dash2.webp` — Business Process Mapping ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash2.webp))

Click Copy Link to generate and copy a public shareable link for the business process mapping. This link allows anyone to view the process without logging in.

- **UI Screenshot:** `business-process-mapping-dash3.webp` — Business Process Mapping ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash3.webp))

Click Edit Flowchart to modify the flowchart structure, including process steps and connections.

- **UI Screenshot:** `business-process-mapping-dash4.webp` — Business Process Mapping ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash4.webp))

Click Show to view the visual flowchart of the business process in read-only mode and understand how the steps are connected. Also you can show email history in mail sent or not, sent by, recipients, and Message.

- **UI Screenshot:** `business-process-mapping-dash5.webp` — Business Process Mapping ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash5.webp))

Click Edit to update basic information such as the title, description, related module, or related items. Click Delete to permanently remove the business process mapping from the system.

#### Integration with Other Modules

When the Business Process Mapping Add-On is enabled, a Business Mapping button appears in the following modules:

- Project
- Lead
- Deal
- Property
- Contract

Clicking this button opens the Business Process Mapping page and automatically displays only the processes related to the selected item, making it easy to view all associated workflows.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 8 product screenshots and 5 documentation screenshots (with recent v8.2 UI polish and v8.4 responsive/RTL enhancements), the module features a registry data table (Title, Related To module/sub-module, Description, Actions) with top Search/Filters controls, an interactive node-and-connector visual diagram canvas for building step-by-step flows, a multi-recipient email modal, and a clean standalone read-only public viewer page.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Business Process Mapping | `business-process-mapping-dash1.webp` | Business Process Mapping | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash1.webp) |
| 2 | Business Process Mapping | `business-process-mapping-dash2.webp` | Business Process Mapping | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash2.webp) |
| 3 | Business Process Mapping | `business-process-mapping-dash3.webp` | Business Process Mapping | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash3.webp) |
| 4 | Business Process Mapping | `business-process-mapping-dash4.webp` | Business Process Mapping | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash4.webp) |
| 5 | Business Process Mapping | `business-process-mapping-dash5.webp` | Business Process Mapping | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/business-process-mapping-dash/business-process-mapping-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 15 February 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Business Process Mapping Add-on : Business Process Mapping Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Business Process Mapping Add-on : Business Process Mapping Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Business Process Mapping Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Expiring, Passcode-Protected & Revocable Public Share Links

Replace permanent unauthenticated public URLs—which risk leaking proprietary HR/finance SOPs if forwarded—with revocable signed share links supporting optional expiration dates, passcodes, domain restrictions, and view access logs.

### 6.2 [Workflow & Automation] Executable BPMN 2.0 Flows with Live Step Status & SLA Tracking

Evolve diagrams from static visual documentation into executable process instances where each node maps to an actual Master HRMS approval or task, lighting up active/completed/bottlenecked steps in real time on the canvas.

### 6.3 [Master HRMS Integration] Bind HR Lifecycle SOPs Directly to Onboarding, Payroll & Exit Modules

Extend the 'Business Mapping' button beyond Project/CRM/Property into Master HRMS Recruitment, Onboarding, Payroll Run, and Offboarding screens, paired with mandatory employee SOP acknowledgment sign-offs.

### 6.4 [UX & UI] Swimlane Role Layouts, Version History & SVG/PDF Export

Add horizontal/vertical role swimlanes (Employee, Manager, HR, Finance), version snapshots with visual diff rollback for compliance audits, and one-click high-resolution SVG/PNG/PDF export.
