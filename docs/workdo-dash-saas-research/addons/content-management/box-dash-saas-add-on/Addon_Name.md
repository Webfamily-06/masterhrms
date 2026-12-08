# Box — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Box |
| **Full Marketplace Title** | Box – Dash SaaS Add-On |
| **SEO Positioning Headline** | Box Integration for Secure Enterprise File Management |
| **Slug / Product ID** | `box-dash-saas-add-on` (WP ID: `3677`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #165 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 22 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/box-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/box-com-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Box |
| **Captured Media Assets** | 9 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 51 Sections · 870 Words |

---

## 2. Core Add-On Function

Box integrates enterprise Box.com cloud content management directly into WorkDo Dash SaaS via Box Custom App Standard OAuth 2.0, automatically injecting a dedicated Box.com action button inside every activated ERP module. Teams upload multiple files via drag-and-drop directly to Box.com, dynamically reassign which Box.com folder is bound to each module via an in-panel folder picker, and browse content across Grid and List views without leaving Dash SaaS. With activation toggles across 19+ modules—including General, Accounting, HRM, CRM, Recruitment, Taskly, DoubleEntry, Retainer, Support Ticket, Assets, and VCard—it anchors enterprise Box governance inside daily ERP operations.

### Primary Roles & Actors
- **Enterprise IT / Box Developer Console Admin**
- **Company Workspace Administrator**
- **HR, Recruitment & Finance Staff**
- **Project, CRM & Support Operators**

### Key Functional Capabilities
- Box Developer Console Custom App (Standard OAuth 2.0) configuration via Client ID, Client Secret, copyable Redirect URI, and step-by-step Setup Instructions
- Automatic injection of a dedicated Box.com button inside all activated ERP modules (19+ modules including General, Accounting, HRM, CRM, POS, Recruitment, Retainer, Sales, Support Ticket, Taskly, Assets, Quotation, DoubleEntry, VCard)
- In-panel 'Upload' dropzone supporting multi-file drag-and-drop and 'Choose Multiple Files' direct upload into Box.com storage
- In-panel 'Change Folder' modal ('Choose Existing Folder') allowing users to browse existing Box.com directories and click 'Assign Folder' or 'Assign Current Folder' per module
- Dual Grid View and List View browsing with Download, View, and Delete actions plus module-specific event/feature toggles

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Projects` · `Taskly` · `Sales` · `Invoice` · `Retainer` · `Contract` · `LMS` · `Support Ticket` · `Appointment` · `Assets` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins in Company Settings > Box.com Settings: the admin notes the displayed Redirect URI, creates a Custom App with Standard OAuth 2.0 in the Box Developer Console, pastes the Redirect URI, copies Client ID and Client Secret back into Dash SaaS, enables desired ERP modules (e.g., General, Accounting, HRM, CRM, Recruitment, Taskly, DoubleEntry), clicks Save Changes, and completes Box OAuth authentication. Once active, every enabled module displays a Box.com button that opens the embedded Box.Com panel. From the panel's top-right toolbar, users click Upload to drag-and-drop multiple files directly to Box, click Change Folder to navigate existing Box directories and Assign Folder / Assign Current Folder to the module, switch between Grid and List views, and View, Download, or Delete files.

```mermaid
flowchart TD
  A["Create Custom App (Standard OAuth 2.0) in Box Developer Console"] --> B["Save Client ID, Client Secret, Redirect URI & Module Toggles"]
  B --> C["Complete Box.com OAuth Authorization"]
  C --> D["Auto-Display Box.com Button on All Activated ERP Modules"]
  D --> E["Open Box.Com Module Panel (Grid View & List View)"]
  E --> F["Click Change Folder to Browse & Assign Existing Box Folder"]
  E --> G["Click Upload to Drag-and-Drop Multiple Files to Box.com"]
  E --> H["View, Download or Delete Synced Enterprise Box Files"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Box Developer OAuth Configuration | Admin enters Box Client ID and Client Secret, enables target ERP modules, and clicks Save Changes | Stores Box OAuth credentials and per-module visibility flags, then exchanges OAuth code via the registered Redirect URI | Activates the Box.com integration and automatically renders the Box.com toolbar button across every enabled module |
| Dynamic Module Folder Reassignment | User clicks Change Folder inside a module's Box.Com panel, browses directories, and clicks Assign Folder or Assign Current Folder | Queries Box API folder hierarchy (/folders/{id}/items) and binds the chosen Box folder_id to the current ERP module context | Re-anchors the module panel to the selected Box directory and immediately reloads its file listing |
| Multi-File Drag-and-Drop Upload | User clicks Upload and drags multiple files (or uses Choose Multiple Files) into the upload dialog | Streams multipart file uploads to Box Upload API targeting the currently assigned module folder_id | Uploads files directly into Box.com cloud storage and appends them to the panel's Grid and List views |
| File Operations & View Switching | User toggles Grid/List View or clicks View, Download, or Delete on a Box file entry | Executes Box API preview embed link, download stream, or file trash request | Renders inline Box preview, initiates file download, or removes the item from the assigned Box folder |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Box Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : Box Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Box Server Authentication (CCG/JWT) & Clarify Notification Docs**
   Add Box Client Credentials Grant (CCG) / App User authentication for unattended server-side enterprise sync alongside user OAuth 2.0 (whose access tokens expire every 60 minutes), and clean up documentation/UI text where Box storage toggles are conflated with user-creation notifications.

2. **[Security & Compliance] Box Shield Classification Badges, Retention Lock Indicators & Version History**
   Surface Box enterprise metadata (Confidentiality Classification labels, Legal Hold/Retention locks, and file version history) inside the Dash SaaS panel and restrict the 'Change Folder' reassignment button to Admins so regular staff cannot unlink a department's folder.

3. **[Master HRMS Integration] Record-Level Folder Binding for Employee Files & Recruiting Requisitions**
   Extend folder assignment from coarse module-level folders (one folder for all of HRM) to record-level auto-created folders (one secured Box folder per Employee ID or Recruitment Job) with Box UI Elements embedded preview.

4. **[Workflow & Automation] Box Sign E-Signature Triggering for HR Contracts & Policies**
   Integrate Box Sign API inside the Box.Com panel so HR and Legal teams can send uploaded Offer Letters and Contracts stored in Box directly for legally binding e-signature without leaving Master HRMS.
