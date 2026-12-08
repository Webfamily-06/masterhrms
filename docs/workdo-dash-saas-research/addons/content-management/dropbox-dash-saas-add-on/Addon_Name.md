# Dropbox — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Dropbox |
| **Full Marketplace Title** | Dropbox – Dash SaaS Add-On |
| **SEO Positioning Headline** | Dropbox Integration for Cloud File Sync and Sharing |
| **Slug / Product ID** | `dropbox-dash-saas-add-on` (WP ID: `3775`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #115 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 39 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 12 September 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/dropbox-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/dropbox-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Dropbox |
| **Captured Media Assets** | 5 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 48 Sections · 665 Words |

---

## 2. Core Add-On Function

Dropbox connects Dropbox cloud storage directly into WorkDo Dash SaaS via Dropbox App Key and App Secret OAuth credentials so teams can view, edit, and share documents, spreadsheets, and images without switching apps or downloading local copies. Administrators configure a single Dropbox connection in System Settings and selectively enable integration across more than 20 ERP modules—including General (Sales/Purchase Invoices, Proposals, Warehouse), Account, HRM (Employee, Payslip, Event, Leave), Recruitment (Job Posting, Application, Interview Schedule), CRM, POS, Sales, Taskly, Support Ticket, Assets, Retainer, DoubleEntry, LMS, School, and GymManagement.

### Primary Roles & Actors
- **Workspace / Company Administrator**
- **HR & Recruitment Coordinators**
- **Accounting, Sales & Support Teams**
- **Project & Industry Operations Staff**

### Key Functional Capabilities
- Dropbox Developer App OAuth setup requiring App Key, App Secret, Dropbox Redirect URL, and master integration toggle inside System Settings
- In-workspace Viewer/Editor enabling direct reading and editing of Word, Excel, text, and image files without local save round-trips
- Visual Grid View and organized List View navigation with module-level Dropbox folder assignment
- Extensive 22-module toggle matrix spanning General, Account, AIImage, Contract, HRM, CRM, POS, Product Service, Recruitment, Retainer, Sales, Support Ticket, Taskly, AIDocument, Notes, Assets, Quotation, DoubleEntry, vCard, LMS, School, and GymManagement
- Centralized per-module enable/disable control allowing organizations to scope Dropbox connectivity strictly to active operational areas

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Projects` · `Taskly` · `Sales` · `Invoice` · `Retainer` · `Contract` · `LMS` · `Support Ticket` · `Appointment` · `Assets` · `Deal`

---

## 3. High-Level Add-On Flow

Setup takes place inside Settings > Dropbox Settings: the administrator enables the Dropbox integration, creates an app in the Dropbox App Console, registers the displayed Dropbox Redirect URL, enters the App Key and App Secret, toggles on the specific target modules (such as HRM, Recruitment, General, Account, Taskly, Support Ticket, Assets), and completes OAuth authorization. Once active, enabled modules surface embedded Dropbox panels where staff link folders to submodules, inspect images and files across Grid and List views, and open or edit stored documents via the integrated Viewer/Editor directly inside WorkDo Dash SaaS.

```mermaid
flowchart TD
  A["Create Dropbox App & Register Redirect URL in Dropbox Console"] --> B["Enter App Key, App Secret & Enable Toggle in Dash SaaS Settings"]
  B --> C["Select Active Modules: HRM, Recruitment, Account, Taskly, LMS"]
  C --> D["Complete Dropbox OAuth Authorization Flow"]
  D --> E["Link Dropbox Folders to Enabled ERP Submodules"]
  E --> F["Browse Files via Visual Grid View or Organized List View"]
  F --> G["Open & Edit Documents, Sheets & Images in Embedded Viewer"]
  G --> H["Sync Changes Live with Connected Dropbox Account"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Dropbox App Credential Configuration | Admin enters App Key and App Secret, registers Redirect URL, enables target module checkboxes, and saves settings | Stores Dropbox OAuth app credentials and module-level activation toggles in tenant settings | Confirms configuration saved and prepares the OAuth handshake for Dropbox account connection |
| OAuth Authorization & Token Exchange | Admin authorizes Dash SaaS on the Dropbox consent screen via the registered Redirect URL | Exchanges OAuth authorization code for short-lived access token and offline refresh token (token_access_type=offline) | Activates live Dropbox browsing across every toggled ERP module |
| Module File Listing & View Switching | User opens the Dropbox view from an enabled module (e.g., Recruitment or HRM) and switches Grid/List views | Calls Dropbox API /files/list_folder and thumbnail batch endpoints for the linked module path | Displays visual thumbnails in Grid View or file metadata rows in List View |
| Direct Preview & Editing | User clicks View or Edit on a stored Dropbox file | Requests a temporary preview/shared edit link from Dropbox API | Opens the document in the embedded viewer/editor without requiring manual file download |


---

## 5. Changelog & Version History

- **Published:** 12 September 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Dropbox Add-on : Dropbox Updated |
| `v2.5` | September 8th 2023 | Added | Add-on : Dropbox Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Enforce Offline Refresh Tokens & Dropbox Business Team Space API**
   Ensure the OAuth flow explicitly requests token_access_type=offline (since Dropbox deprecated legacy long-lived tokens) and support Dropbox-API-Path-Root headers for Dropbox Business Team Spaces so enterprise folders survive admin turnover.

2. **[Master HRMS Integration] Direct Resume & Onboarding Packet Ingestion from Dropbox Recruitment Folders**
   Leverage Dropbox's explicit Recruitment toggle (Job Posting, Job Application, Interview Schedule) by auto-saving candidate resumes and signed offer packets into structured /HR/Recruitment/{JobID}/ subfolders and surfacing inline PDF previews in the Master HRMS ATS.

3. **[Security & Compliance] Scoped App Folder Mode & Granular RBAC Module Folder Isolation**
   Support Dropbox 'App Folder' access type as a safer alternative to 'Full Dropbox' access, and enforce ERP role permissions per module folder so Sales or POS staff cannot navigate into HRM Payslip or DoubleEntry BalanceSheet folders.

4. **[Workflow & Automation] Dropbox Webhook Delta Sync & Direct Chunked Upload Panel**
   Register Dropbox /list_folder/continue webhooks to reflect external desktop Dropbox edits instantaneously in Dash SaaS, and add drag-and-drop multi-file uploads with upload_session chunking for files over 150 MB.
