# Google Sheet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-sheet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Sheets – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync and manage data with Google Sheets in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-sheet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleSheets |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 642 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, Project |
| **Detected UI Actions** | List View, Grid View, View, Edit, Create |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Google Cloud Console by enabling both Google Drive API and Google Sheets API, registering the Authorised Redirect URI, and saving the Client ID and Client Secret under System Settings > Google Sheets Configuration before authenticating the Google account. Once connected, Dash SaaS synchronizes existing spreadsheets into Google Sheets Management, viewable as either a table (Sheets, Created Date, Updated On, Action) or visual Grid cards. Users click Create to specify a custom title and destination Google Drive folder; for any existing sheet, row actions allow one-click Copy Link to clipboard, opening Read-Only View to safely inspect cells, opening Edit to rename the title or edit live cell contents synced straight back to Google Drive, or Delete.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Google Sheets API Configuration | Admin enters Google Client ID and Client Secret in Google Sheets Settings and completes OAuth authorization | Validates OAuth credentials against Google Drive and Google Sheets API scopes and stores refresh tokens | Activates bidirectional sheet synchronization and populates the Google Sheets list with existing Drive spreadsheets |
| New Google Sheet Creation | User clicks Create, enters a custom sheet title, selects a Google Drive folder, and submits | Invokes Google Sheets/Drive APIs to instantiate a new spreadsheet inside the chosen parent folder ID | Creates the spreadsheet in Google Drive and displays it immediately in Dash SaaS List and Grid views |
| Read-Only View Mode | User clicks View in the Action column of a Google Sheet | Loads the spreadsheet title and cell grid in non-editable preview mode | Opens the View Sheet page enabling stakeholders to inspect data safely without risk of accidental cell edits |
| Live Sheet Editing & Sync | User clicks Edit, updates the title or cell entries, and commits changes | Calls Google Drive metadata update and Google Sheets values/embedded editor sync endpoints | Saves updates directly to Google Drive and updates the 'Updated On' timestamp across both platforms |
| Clipboard Link Copy | User clicks Copy Link next to a sheet row/card | Resolves the direct canonical Google Sheets URL for the selected file ID | Copies the direct share URL to the user's clipboard with visual confirmation for stakeholder distribution |


### Documented Data Table Schemas
- **Columns:** Sheets, Created Date, Updated On, and Action


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Google Sheet Management is a powerful Add-On solution that allows users to seamlessly connect with their Google account and manage Google Sheets directly from the system. The software enables users to view, create, edit, and organise their Google Sheets without switching between different platforms. Users can perform essential operations like creating new sheets in specific folders, copying shareable links, editing sheet content and titles, and managing their Google Sheets efficiently from a centralised interface.

### How to Install the Add-On?

To Set Up the Google Sheet Add-On, you can follow this link: Setup Add-On.

### How to use the Google Sheet Add-On?


#### System Settings – Google Sheets Configuration

- After purchasing and installing the Google Sheets Add-On, navigate to the sidebar and search for this Add-On to begin using it.
- To set up Google Sheets integration, navigate to Google Sheets Settings. Here, you will need to add your Google Client ID and Client Secret generated from the Google Cloud Console.
- To learn how to generate the credentials, follow this link: https://console.cloud.google.com/.
- You need to enable the following APIs in your Google Console: Google Drive API and Google Sheets API. While creating credentials, make sure to set the Authorised Redirect URI properly, as it is required for authentication.
- Complete the authentication process by signing in with your Google account and granting the required permissions.

- **UI Screenshot:** `google-sheet-dash1.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash1.webp))

- After a successful connection with your Google account, you will be able to view and manage your Google Sheets directly from the system.

#### Google Sheets Management

- The Google Sheets List View displays all your sheets in a table format with columns including Sheets, Created Date, Updated On, and Action.
- The Grid View displays the same information in an organized card layout for better visual browsing.
- With the help of the action column, you can easily copy the link, view, edit, or delete the google sheets whenever you want.

- **UI Screenshot:** `google-sheet-dash2.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash2.webp))

#### Copy Link

- When you click the “Copy Link” button next to a Google Sheet, the direct link to that google sheets is automatically copied to your clipboard.
- You can also share this copied link with other team members or stakeholders to provide them direct access to the specific Google Sheet.

- **UI Screenshot:** `google-sheet-dash3.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash3.webp))

#### View

- If you click on the “View” button from the Action column, you will be taken to the View Sheet page where you can open and preview the sheet.
- On this page, you can see the sheet title and all its data in a read-only format.
- The page displays the actual Google Sheet data, allowing you to review cells, data entries, and existing information without making any modifications.
- This view mode is perfect for quickly checking sheet contents without the risk of accidental changes.

- **UI Screenshot:** `google-sheet-dash4.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash4.webp))

#### Edit

- If you click on the “Edit” button from the Action column, you will be taken to the Edit Sheet page where you can modify the sheet’s title and data.
- On this page, you can update the sheet title by editing the title field at the top of the page.
- Below that, you can modify the content of the sheet directly. The page displays the actual Google Sheet data in an editable format, allowing you to make changes to cells, add new data, or modify existing information.
- After making your changes, the updates are automatically saved to your Google Drive, ensuring seamless synchronisation between your project and Google Sheets.

- **UI Screenshot:** `google-sheet-dash5.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash5.webp))

#### Create New Google Sheet

- To create a new Google Sheet, click the “Create” button, and you will be taken to a form page with the following options:
- Fill in the following form details:
- Upon submission, the sheet is created in the selected folder in your Google Drive and becomes immediately visible in the sheets list.

- **UI Screenshot:** `google-sheet-dash6.webp` — google sheet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash6.webp))

> [!NOTE]
> Note: All sheets created in your project will automatically appear in your Google Drive, and any sheets created directly in Google Drive will also be visible in your project due to the bidirectional synchronisation feature.


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 6 product screenshots and 6 documentation screenshots (refined in v7.9 and v8.4 for UI polish and RTL), the interface covers a Google Sheets Settings screen, a clean List/Grid switcher (table showing Sheets, Created Date, Updated On, and Copy Link/View/Edit/Delete actions), a Create form with folder dropdown, and distinct full-width View Sheet and Edit Sheet pages.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings – Google Sheets Configuration | `google-sheet-dash1.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash1.webp) |
| 2 | Google Sheets Management | `google-sheet-dash2.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash2.webp) |
| 3 | Copy Link | `google-sheet-dash3.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash3.webp) |
| 4 | View | `google-sheet-dash4.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash4.webp) |
| 5 | Edit | `google-sheet-dash5.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash5.webp) |
| 6 | Create New Google Sheet | `google-sheet-dash6.webp` | google sheet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-sheet-dash/google-sheet-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 05 January 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Google Sheet Add-on : Google Sheet Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Google Sheet Add-on : Google Sheet Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Google Sheet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Scheduled Two-Way ERP Table-to-Sheet Data Connectors

Add scheduled export/import pipelines that sync live Master HRMS datasets (e.g., Monthly Attendance Matrix, Headcount by Department, Payroll Variance) directly into designated Google Sheet tabs with conflict-safe key columns.

### 6.2 [Security & Compliance] In-App Google Sharing Permission Editor & Audit Trail

Before copying a share link, show current Google Drive sharing visibility (Restricted vs Anyone-with-link) and allow managing Viewer/Commenter/Editor ACLs directly from Dash SaaS so confidential HR/finance sheets are never inadvertently exposed.

### 6.3 [UX & UI] Folder Tree Sidebar, Multi-Tab Preview & Search/Sort Controls

Add a collapsible Google Drive folder sidebar, sheet search by title/folder, and multi-worksheet tab selection inside the Read-Only View page.

### 6.4 [Master HRMS Integration] Template-Based Compensation & Shift Roster Sheet Spawning

Allow HR managers to clone standardized Google Sheet templates (e.g., Annual Appraisal Calibration Sheet or Shift Schedule) pre-seeded with active department employee rows and formulas.
