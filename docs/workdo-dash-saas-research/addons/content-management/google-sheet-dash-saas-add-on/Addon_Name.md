# Google Sheet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Sheet |
| **Full Marketplace Title** | Google Sheet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Sheets Integration for Spreadsheet Data Sync |
| **Slug / Product ID** | `google-sheet-dash-saas-add-on` (WP ID: `8006`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #84 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 59 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 05 January 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-sheet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-sheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleSheets |
| **Captured Media Assets** | 6 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 642 Words |

---

## 2. Core Add-On Function

Google Sheet embeds live, bidirectionally synchronized Google Sheets management inside WorkDo Dash SaaS using Google Cloud OAuth credentials (Google Drive API + Google Sheets API). Users create new spreadsheets with custom titles inside specific Google Drive folders, inspect all sheets via List or Grid views with creation/modification timestamps, preview data safely in read-only View mode, edit cells directly inside Dash SaaS, and copy shareable links—keeping every change synced instantaneously in both directions with Google Drive.

### Primary Roles & Actors
- **Workspace / Google Cloud Administrator**
- **HR, Finance & Operations Analysts**
- **Project Managers & Coordinators**
- **Team Collaborators (via Shared Sheet Links)**

### Key Functional Capabilities
- Google Cloud Console OAuth integration requiring Client ID, Client Secret, Authorised Redirect URI, and both Google Drive API and Google Sheets API enabled
- Bidirectional real-time synchronization ensuring sheets created or edited in Dash SaaS appear immediately in Google Drive and vice versa
- Dual Google Sheets List View (columns: Sheets, Created Date, Updated On, Action) and visual card-based Grid View
- Dedicated Create New Google Sheet workflow supporting custom sheet titles and target Google Drive folder selection
- Role-safe inspection and editing with separate Read-Only View Sheet page (preventing accidental mutations) and full Edit Sheet page (renaming title and editing live cells), plus one-click Copy Link and Delete

### Cross-Module Ecosystem Touchpoints
`Account` · `Project`

---

## 3. High-Level Add-On Flow

Setup begins in Google Cloud Console by enabling both Google Drive API and Google Sheets API, registering the Authorised Redirect URI, and saving the Client ID and Client Secret under System Settings > Google Sheets Configuration before authenticating the Google account. Once connected, Dash SaaS synchronizes existing spreadsheets into Google Sheets Management, viewable as either a table (Sheets, Created Date, Updated On, Action) or visual Grid cards. Users click Create to specify a custom title and destination Google Drive folder; for any existing sheet, row actions allow one-click Copy Link to clipboard, opening Read-Only View to safely inspect cells, opening Edit to rename the title or edit live cell contents synced straight back to Google Drive, or Delete.

```mermaid
flowchart TD
  A["Enable Google Drive & Google Sheets APIs in Google Cloud"] --> B["Save Client ID, Client Secret & Redirect URI in Settings"]
  B --> C["Authorize Google OAuth & Sync Existing Sheets"]
  C --> D["Browse Sheets in List View or Card Grid View"]
  D --> E["Click Create: Set Custom Title & Target Google Drive Folder"]
  D --> F["Open Read-Only View Page to Inspect Cells Safely"]
  D --> G["Open Edit Page to Modify Title & Cell Data Live"]
  G --> H["Auto-Sync Bidirectional Changes with Google Drive & Copy Link"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Google Sheets API Configuration | Admin enters Google Client ID and Client Secret in Google Sheets Settings and completes OAuth authorization | Validates OAuth credentials against Google Drive and Google Sheets API scopes and stores refresh tokens | Activates bidirectional sheet synchronization and populates the Google Sheets list with existing Drive spreadsheets |
| New Google Sheet Creation | User clicks Create, enters a custom sheet title, selects a Google Drive folder, and submits | Invokes Google Sheets/Drive APIs to instantiate a new spreadsheet inside the chosen parent folder ID | Creates the spreadsheet in Google Drive and displays it immediately in Dash SaaS List and Grid views |
| Read-Only View Mode | User clicks View in the Action column of a Google Sheet | Loads the spreadsheet title and cell grid in non-editable preview mode | Opens the View Sheet page enabling stakeholders to inspect data safely without risk of accidental cell edits |
| Live Sheet Editing & Sync | User clicks Edit, updates the title or cell entries, and commits changes | Calls Google Drive metadata update and Google Sheets values/embedded editor sync endpoints | Saves updates directly to Google Drive and updates the 'Updated On' timestamp across both platforms |
| Clipboard Link Copy | User clicks Copy Link next to a sheet row/card | Resolves the direct canonical Google Sheets URL for the selected file ID | Copies the direct share URL to the user's clipboard with visual confirmation for stakeholder distribution |


---

## 5. Changelog & Version History

- **Published:** 05 January 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Google Sheet Add-on : Google Sheet Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Google Sheet Add-on : Google Sheet Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : Google Sheet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Scheduled Two-Way ERP Table-to-Sheet Data Connectors**
   Add scheduled export/import pipelines that sync live Master HRMS datasets (e.g., Monthly Attendance Matrix, Headcount by Department, Payroll Variance) directly into designated Google Sheet tabs with conflict-safe key columns.

2. **[Security & Compliance] In-App Google Sharing Permission Editor & Audit Trail**
   Before copying a share link, show current Google Drive sharing visibility (Restricted vs Anyone-with-link) and allow managing Viewer/Commenter/Editor ACLs directly from Dash SaaS so confidential HR/finance sheets are never inadvertently exposed.

3. **[UX & UI] Folder Tree Sidebar, Multi-Tab Preview & Search/Sort Controls**
   Add a collapsible Google Drive folder sidebar, sheet search by title/folder, and multi-worksheet tab selection inside the Read-Only View page.

4. **[Master HRMS Integration] Template-Based Compensation & Shift Roster Sheet Spawning**
   Allow HR managers to clone standardized Google Sheet templates (e.g., Annual Appraisal Calibration Sheet or Shift Schedule) pre-seeded with active department employee rows and formulas.
