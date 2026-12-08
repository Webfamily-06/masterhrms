# Spreadsheet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Spreadsheet |
| **Full Marketplace Title** | Spreadsheet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Online Spreadsheet Software for Built-In Data Tables |
| **Slug / Product ID** | `spreadsheet-dash-saas-add-on` (WP ID: `4627`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #49 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 112 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 October 2023 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/spreadsheet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/spreadsheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Spreadsheet |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 937 Words |

---

## 2. Core Add-On Function

Spreadsheet brings a self-hosted, built-in online spreadsheet workspace directly inside WorkDo Dash SaaS, removing dependency on third-party office suites for tabular tracking and operational calculations. Teams organize unlimited nested folders and native spreadsheet files, monitor library metrics via four top KPI cards, bind files or folders directly to records across CRM, Project, Assets, Contract, LMS, Sales, and Inventory, and collaborate securely with per-user View or Edit permissions. It enables ERP teams to keep ad-hoc trackers (budgets, asset audits, attendance reconciliations, deal sheets) inside the governed application perimeter.

### Primary Roles & Actors
- **HR & Payroll Operations Analyst**
- **Finance / Operations Coordinator**
- **Project & Asset Manager**
- **Collaborating Staff (View or Edit Access)**

### Key Functional Capabilities
- Hierarchical folder tree management supporting unlimited nested folders (New Folder with Name and optional Description) and recursive navigation
- Native in-browser Spreadsheet Editor created via New File with toolbar formatting, tabular cell editing, and read-only View mode to prevent accidental edits
- Executive library KPI header displaying four real-time summary cards: Total Items, Total Folders, Total Files, and Total Size
- Cross-module 'Related Folder' record linking plus dedicated top-bar Spreadsheet shortcut buttons inside CRM, Project, Assets, Contract, LMS, Sales, and Inventory
- Granular per-user Share permission controls granting either View-only or full Edit rights, automatically surfacing shared sheets inside each recipient's workspace
- Search, filtering, folder renaming, and permanent Delete (with cascading subfolder deletion warning)

### Cross-Module Ecosystem Touchpoints
`CRM` · `Project` · `Projects` · `Sales` · `Inventory` · `Contract` · `LMS` · `Assets` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Users open Manage Spreadsheets, where four summary cards summarize Total Items, Total Folders, Total Files, and Total Size. They click New Folder to establish nested departmental hierarchies or New File to launch the full-featured native spreadsheet editor and save structured data tables. From the Actions column on any file or folder, owners click Related Folder to bind the asset to a specific ERP model/record (such as a CRM Lead/Deal, Project, Asset, or Contract—which also exposes a dedicated Spreadsheet button at the top of those modules), click Share to grant named users View or Edit access, click View for safe read-only review, click Edit to modify sheet cells or rename folders, or Delete to permanently remove files/folders.

```mermaid
flowchart TD
  A["Open Manage Spreadsheets & Inspect 4 Library KPI Cards"] --> B["Create Nested Folders via New Folder Button"]
  B --> C["Create Native Sheet via New File & Enter Tabular Data"]
  C --> D["Link File/Folder to ERP Models via Related Folder Action"]
  D --> E["Expose Real-Time Spreadsheet Button in CRM, Project, Assets, Contract"]
  C --> F["Share with Specific Users Using View or Edit Permissions"]
  F --> G["Collaborators Open Read-Only View or Full Edit Mode"]
  C --> H["Search, Filter, Rename or Permanently Delete Items"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Folder & File Creation | User clicks New Folder (entering Name/Description) or New File (entering File Name and sheet data) and clicks Create | Inserts hierarchical tree node or persists native serialized spreadsheet payload and recalculates total byte size | Displays the new folder/file card in the library, opens the editor for new files, and updates Total Items, Folders, Files, and Size KPI cards |
| Cross-Module Related Folder Binding | User selects Related Folder in Actions and links a file or folder to a specific ERP module/record (e.g., Project or Contract) | Saves polymorphic model relation connecting the spreadsheet node to the target ERP entity | Makes the linked spreadsheet immediately reachable from the dedicated Spreadsheet shortcut button at the top of the linked module |
| Per-User Share Permission Assignment | Owner clicks Share, selects target users, assigns View or Edit permission, and submits | Persists user-scoped ACL grants for the file or folder | Automatically exposes the shared item in recipients' Spreadsheet workspaces with Edit controls locked for View-only users |
| Read-Only View vs Full Edit Opening | User clicks View (files only) or Edit on a spreadsheet file or folder | Checks user ACL level; loads read-only sheet renderer for View or interactive cell editor / folder rename modal for Edit | Safely displays spreadsheet data without mutation risk in View mode or commits live cell updates in Edit mode |
| Cascading Deletion | User clicks Delete on a file or folder and confirms the prompt | Permanently deletes the target record and recursively removes all nested child files/folders when deleting a folder | Removes entries immediately from owner and shared users' views and decrements the four library KPI counters |


---

## 5. Changelog & Version History

- **Published:** 17 October 2023 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Spreadsheet Add-on : Spreadsheet Updated |
| `v7.6` | May 29th 2026 | Updated | Add-on : Spreadsheet Updated |
| `v3.0` | November 20th 2023 | Added | Add-on : Spreadsheet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Soft-Delete Recycle Bin & Automatic Version Snapshots**
   Replace irreversible cascading folder deletion—explicitly warned as unrecoverable in docs—with a 30-day Trash Bin and timestamped revision snapshots so accidental deletion of a payroll or project budget folder can be undone instantly.

2. **[Architecture & API] Real-Time Collaborative Locking / CRDT Editing & XLSX/CSV Import-Export**
   Prevent last-write-wins overwrite collisions when two users hold Edit permission simultaneously by implementing WebSocket cell-presence locking (or Yjs CRDT sync) alongside lossless XLSX/CSV import and export.

3. **[Master HRMS Integration] Live Read-Only ERP Data Queries (Attendance, Payroll & Headcount Sync)**
   Allow creating 'Connected HR Sheets' that pull live filtered snapshots from Master HRMS tables (e.g., Monthly Attendance Summary, Overtime Allowances, Salary Revisions) so HR analysts can model compensation scenarios without manual CSV exports.

4. **[Security & Compliance] Cell-Level Audit Logging & Inherited Folder ACL Overrides**
   Log every Edit save event (user, timestamp, changed cell ranges) and visually display inherited vs explicit user permissions when sharing nested folders containing sensitive HR spreadsheets.
