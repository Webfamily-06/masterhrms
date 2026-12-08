# GoogleDrive — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | GoogleDrive |
| **Full Marketplace Title** | GoogleDrive – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Drive Integration for Cloud Document Access |
| **Slug / Product ID** | `googledrive-dash-saas-add-on` (WP ID: `3676`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #47 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 113 sales · 5/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/googledrive-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-drive-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleDrive |
| **Captured Media Assets** | 8 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 25 Sections · 844 Words |

---

## 2. Core Add-On Function

GoogleDrive connects Google Cloud Drive storage directly into WorkDo Dash SaaS so teams can browse, upload, view, and edit Google Drive documents, spreadsheets, PDFs, and images from inside their ERP workspace without downloading files locally. Administrators link OAuth credentials once and toggle integration across more than 20 operational modules—including HRM, Accounting, CRM, POS, Sales, Project, Contract, AI Document, Innovation Center, To Do, and industry verticals—mapping Drive folders straight to business modules. It bridges native ERP workflows with Google Workspace's collaborative file viewer and editor.

### Primary Roles & Actors
- **Company / Workspace Administrator**
- **HR, Finance & Project Staff**
- **CRM & Sales Teams**
- **Industry Module Operators (School, Hospital, Courier, Freight, Garage)**

### Key Functional Capabilities
- Google Cloud Console OAuth 2.0 setup using Client ID, Client Secret, copyable Authorised Redirect URI / Webhook URL, inline Setup Instructions, and master enable toggle
- In-app Google File Viewer and Editor rendering Word docs, Excel sheets, text files, and images without manual local download/re-upload cycles
- Dual visual Grid View (for images and media) and organized List View navigation with module-to-folder linking
- Broad cross-module integration matrix spanning 20+ modules including HRM (Payslip, Award, Event, Leave), Accounting, General (Invoices/Proposals), CRM (Lead/Deal), POS, Project, Contract, Sales, AI Document/Image, Notes, Innovation Center, To Do, Visitor, School, Insurance, Courier, Freight, Garage, and Hospital
- Selective per-module enablement toggles allowing admins to activate Drive connectivity only on relevant business workflows

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `Webhook` · `Workflow` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins in Settings > Google Drive Settings: the admin copies the displayed Authorised Redirect URI, creates OAuth credentials in Google Cloud Console following the inline Setup Instructions, toggles Enable Google Drive Integration on, enters Client ID and Client Secret, enables desired submodules across the 20+ module matrix (such as HRM, Accounting, CRM, Project, Contract), and clicks Save Changes before completing Google OAuth authorization. In daily use, enabled modules expose integrated Google Drive panels where staff link Drive folders to submodules, browse files in visual Grid or structured List views, and open or edit files via Google's embedded Viewer/Editor directly inside Dash SaaS.

```mermaid
flowchart TD
  A["Copy Redirect URI & Create OAuth App in Google Cloud Console"] --> B["Enable Google Drive Toggle & Save Client ID/Secret in Settings"]
  B --> C["Select Enabled Submodules Across HRM, CRM, Accounting, Project"]
  C --> D["Complete Google Account OAuth Authorization"]
  D --> E["Link Google Drive Folders to Active ERP Submodules"]
  E --> F["Browse Synced Files via Visual Grid View or Organized List View"]
  F --> G["Open & Edit Documents, Sheets & Images in Google Viewer/Editor"]
  G --> H["Persist Changes Directly to Connected Google Drive Storage"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| OAuth Setup & Credential Saving | Admin toggles Enable Google Drive Integration, inputs Client ID and Client Secret, activates target modules, and clicks Save Changes | Saves OAuth client settings and module activation flags, preparing the OAuth authorization URL | Confirms settings saved and exposes Google Drive authorization and module panels across all toggled add-ons |
| Google Account Authorization | Admin/user authenticates via Google OAuth consent screen using registered Redirect URI | Exchanges OAuth authorization code for Google Drive API access and refresh tokens | Establishes live Drive connectivity and loads root/submodule folders inside Dash SaaS |
| Submodule Folder Mapping & Browsing | User opens Google Drive panel from an enabled module (e.g., HRM or Project) and toggles List/Grid view | Queries Google Drive API for files and thumbnails inside the mapped submodule folder | Renders image thumbnails in Grid View or file metadata rows in List View with direct preview/edit links |
| Inline Cloud Viewing & Editing | User opens a document, spreadsheet, or image from the embedded Drive listing | Launches Google File Viewer/Editor URL with authenticated session permissions | Allows real-time viewing or editing without downloading copies locally, saving changes directly in Google Drive |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in GoogleDrive Add-on : GoogleDrive Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Google Drive Add-on : Google Drive Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : Google Drive Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Fix Documentation/Code Event Mismatch & Support Google Shared Drives**
   Audit the 20+ module toggle list (whose documentation mirrors event-notification items like 'Leave Approve/Reject' and 'New Monthly Payslip') to provide true automated archival rules (e.g., auto-save generated Payslip PDFs into /HR/Employees/{ID}/Payslips) and add Google Workspace Shared Drives (Team Drives) support using supportsAllDrives=true so company files do not break when an admin leaves.

2. **[Security & Compliance] Least-Privilege Drive Scopes (drive.file) & Role-Gated Folder ACLs**
   Replace overly broad full-account Drive scopes with scoped folder/app-created permissions (drive.file) or service-account domain delegation, and enforce ERP role permissions so non-HR users cannot browse HRM Drive folders through a shared company OAuth token.

3. **[Master HRMS Integration] Auto-Provision Per-Employee HR Folder Hierarchy on Hire**
   Automatically generate standardized Google Drive folder trees (/Employees/{EmpCode}-{Name}/Contracts, Payslips, Performance, Tax) upon Master HRMS onboarding and mirror Drive file links inside the Employee Documents tab.

4. **[UX & UI] Direct Drag-and-Drop Upload, Breadcrumb Navigation & Quota Telemetry**
   Enhance the module Drive panel with multi-file drag-and-drop uploads, deep folder breadcrumb trails, file type/date filters, and a live Google Drive storage quota indicator.
