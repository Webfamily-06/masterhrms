# Spreadsheet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/spreadsheet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Spreadsheet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, edit, and manage spreadsheets in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/spreadsheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Spreadsheet |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 937 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | CRM, Project, Projects, Sales, Inventory, Contract, LMS, Assets, Lead, Deal |
| **Detected UI Actions** | Create, Search, Filter, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Users open Manage Spreadsheets, where four summary cards summarize Total Items, Total Folders, Total Files, and Total Size. They click New Folder to establish nested departmental hierarchies or New File to launch the full-featured native spreadsheet editor and save structured data tables. From the Actions column on any file or folder, owners click Related Folder to bind the asset to a specific ERP model/record (such as a CRM Lead/Deal, Project, Asset, or Contract—which also exposes a dedicated Spreadsheet button at the top of those modules), click Share to grant named users View or Edit access, click View for safe read-only review, click Edit to modify sheet cells or rename folders, or Delete to permanently remove files/folders.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Folder & File Creation | User clicks New Folder (entering Name/Description) or New File (entering File Name and sheet data) and clicks Create | Inserts hierarchical tree node or persists native serialized spreadsheet payload and recalculates total byte size | Displays the new folder/file card in the library, opens the editor for new files, and updates Total Items, Folders, Files, and Size KPI cards |
| Cross-Module Related Folder Binding | User selects Related Folder in Actions and links a file or folder to a specific ERP module/record (e.g., Project or Contract) | Saves polymorphic model relation connecting the spreadsheet node to the target ERP entity | Makes the linked spreadsheet immediately reachable from the dedicated Spreadsheet shortcut button at the top of the linked module |
| Per-User Share Permission Assignment | Owner clicks Share, selects target users, assigns View or Edit permission, and submits | Persists user-scoped ACL grants for the file or folder | Automatically exposes the shared item in recipients' Spreadsheet workspaces with Edit controls locked for View-only users |
| Read-Only View vs Full Edit Opening | User clicks View (files only) or Edit on a spreadsheet file or folder | Checks user ACL level; loads read-only sheet renderer for View or interactive cell editor / folder rename modal for Edit | Safely displays spreadsheet data without mutation risk in View mode or commits live cell updates in Edit mode |
| Cascading Deletion | User clicks Delete on a file or folder and confirms the prompt | Permanently deletes the target record and recursively removes all nested child files/folders when deleting a folder | Removes entries immediately from owner and shared users' views and decrements the four library KPI counters |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Spreadsheets Add-On gives you a dedicated space to create, organize, and manage all your business data in spreadsheet format. You can build folders to group related files, create spreadsheets with a full-featured editor for tasks like budgeting, inventory tracking, and performance analysis, and link any folder or file to relevant business records such as Leads, Projects, or Assets. With built-in search, filtering, and sharing options, you can quickly find what you need and control who has access to it, keeping your spreadsheet library organized and easy to navigate as it grows.

### How to Install the Add-On?

To Set Up the Spreadsheet Add-On, you can follow this link: Setup Add-On.

You can easily connect the data of these Add-Ons with the Spreadsheet in real-time. There will be a dedicated button for the spreadsheet at the top of all the Add-Ons mentioned, by clicking which you can connect all the required data in the form of a spreadsheet.

- CRM
- Project
- Assets
- Contract
- LMS
- CMMS
- School / Institute Management
- Newspaper Distribution Management
- Tour & Travel Management
- Hospital Management

### How to use the Spreadsheet Add-On?


#### Manage Spreadsheets

- The Spreadsheets Add-On lets you organize and manage your files using folders and cards, giving you a clear visual overview of your entire spreadsheet library.
- To create a new folder, click the “New Folder” button at the top-right of the page. Enter a required Folder Name. Optionally, add a Description. Click Create to add the folder to your grid.
- To create a new file, use the “New File” button by entering the File Name and adding your content or data in sheet format. Click Create to open the spreadsheet editor. Use the toolbar to build your data; options include undo/redo, print, font family and size, bold/italic/underline/strikethrough, text color, fill color, merge cells, borders, cell alignment, text wrap, insert table, filter, and a sum/functions menu. Use spreadsheets to track budgets, manage inventory, or analyze performance data.
- Four summary cards at the top of the page show Total Items, Total Folders, Total Files, and Total Size, giving you an instant snapshot of your spreadsheet library. Use the Search bar to find folders and files by name.
- Two filter dropdowns help narrow results: Filter by Related (categories such as Project, Contract, Lead, Deal, Tour & Travel, Hospital, Purchase, CMMS, LMS, Sales, School & Institute, Newspaper, and Assets) and Filter by Module, which lets you drill down to a specific record once a related category is selected. After selecting the filters, click Apply Filter to view the filtered data. To remove the filters and display all records again, click Clear Filter.
- The Folders section displays each folder as a card showing its name, Updated At date, and Items count. If a folder is linked to a business record, its card also shows a Related To label along with avatars of the linked users.
- The Files section displays each spreadsheet as its own card, showing the file name, Updated At date, and file Size.
- Folder or file card to access quick actions: View to open the folder or file, Edit to make changes to the folder details or spreadsheet content. Share to grant access to other users. Related: Link the item to a business record. Delete to remove the folder or file permanently in the system.
- When a folder or file card is selected, share the option. In the Share Spreadsheet popup, select a User from the dropdown. Choose a Permission level. Click “+ Add User” to share with additional people, or use the trash icon to remove a row. Click Share to confirm, or Cancel to close without saving.
- When a folder or file card is selected, the Related option. In the Related Modules popup, choose a module from the Related To dropdown (for example, Assets). Use the Select Module field to choose the specific record you want to link to the item; the selected record appears as a removable tag. Click Save to apply the changes, or Cancel to close the popup without saving.
- When you click the View button, the folder card opens. The same stat cards, search bar, and filter dropdowns remain available inside the folder. If the folder has no spreadsheets yet, click Create Spreadsheet in the empty state to add the first file directly inside that folder.

- **UI Screenshot:** `spreadsheet-dash1.webp` — spreadsheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash1.webp))

#### Working with Files and Folders

- In the Action column, you can access several functions that enable comprehensive file management. “Related Folder” allows you to link a file or folder with a specific model and its record, such as connecting a spreadsheet to “Website Development Project” or a specific tour in Tour & Travel. This linking ensures your spreadsheets maintain contextual relationships with your business operations.

- **UI Screenshot:** `spreadsheet-dash2.webp` — spreadsheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash2.webp))

- “Share” lets you share files or folders with specific users and set permissions as either View or Edit. When shared, the particular user will see the shared file or folder in their login. This feature enables team collaboration while maintaining control over who can view or modify your spreadsheets.

- **UI Screenshot:** `spreadsheet-dash3.webp` — spreadsheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash3.webp))

- “View” opens and displays the content of a file in read-only mode, perfect for reviewing data without risk of accidental changes. This button is only visible for files, not folders, since folders serve as containers rather than having viewable content.

- **UI Screenshot:** `spreadsheet-dash4.webp` — spreadsheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash4.webp))

- “Edit” allows you to rename a folder or update the content of a file. For folders, this means changing the folder name to better reflect its purpose. For files, you get full editing capabilities to modify data, formulas, and formatting.
- “Delete” permanently removes a file or folder from the system. Use this function carefully as the deletion cannot be undone, and deleting a folder will also remove all its contents.


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 4 documentation screenshots (refreshed in v7.6 and v8.1), the workspace opens with 4 KPI summary cards (Total Items, Total Folders, Total Files, Total Size), top-right New Folder and New File CTAs, Search/Filter controls, a folder-and-card explorer with per-item Actions (Related Folder, Share, View, Edit, Delete), and an embedded web spreadsheet grid with formula/formatting toolbar.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Spreadsheets | `spreadsheet-dash1.webp` | spreadsheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash1.webp) |
| 2 | Working with Files and Folders | `spreadsheet-dash2.webp` | spreadsheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash2.webp) |
| 3 | Working with Files and Folders | `spreadsheet-dash3.webp` | spreadsheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash3.webp) |
| 4 | Working with Files and Folders | `spreadsheet-dash4.webp` | spreadsheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/spreadsheet-dash/spreadsheet-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 October 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in Spreadsheet Add-on : Spreadsheet Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Spreadsheet Updated
- **v3.0** (November 20th 2023) [Added]: Add-on : Spreadsheet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Soft-Delete Recycle Bin & Automatic Version Snapshots

Replace irreversible cascading folder deletion—explicitly warned as unrecoverable in docs—with a 30-day Trash Bin and timestamped revision snapshots so accidental deletion of a payroll or project budget folder can be undone instantly.

### 6.2 [Architecture & API] Real-Time Collaborative Locking / CRDT Editing & XLSX/CSV Import-Export

Prevent last-write-wins overwrite collisions when two users hold Edit permission simultaneously by implementing WebSocket cell-presence locking (or Yjs CRDT sync) alongside lossless XLSX/CSV import and export.

### 6.3 [Master HRMS Integration] Live Read-Only ERP Data Queries (Attendance, Payroll & Headcount Sync)

Allow creating 'Connected HR Sheets' that pull live filtered snapshots from Master HRMS tables (e.g., Monthly Attendance Summary, Overtime Allowances, Salary Revisions) so HR analysts can model compensation scenarios without manual CSV exports.

### 6.4 [Security & Compliance] Cell-Level Audit Logging & Inherited Folder ACL Overrides

Log every Edit save event (user, timestamp, changed cell ranges) and visually display inherited vs explicit user permissions when sharing nested folders containing sensitive HR spreadsheets.
