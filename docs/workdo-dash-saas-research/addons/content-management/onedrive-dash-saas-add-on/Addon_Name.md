# OneDrive — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | OneDrive |
| **Full Marketplace Title** | OneDrive – Dash SaaS Add-On |
| **SEO Positioning Headline** | OneDrive Integration for Microsoft 365 Document Access |
| **Slug / Product ID** | `onedrive-dash-saas-add-on` (WP ID: `3811`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #83 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 60 sales · 5/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 15 September 2023 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/onedrive-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/onedrive-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OneDrive |
| **Captured Media Assets** | 8 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 719 Words |

---

## 2. Core Add-On Function

OneDrive connects Microsoft 365 cloud storage directly into WorkDo Dash SaaS via Azure Portal App Registration so teams can browse, upload, view, and edit Word documents, Excel workbooks, text files, and images without leaving their ERP workspace. Administrators activate OneDrive across nearly 20 operational modules—including Accounting, HRM, CRM, POS, Sales, Project, Contract, AI Document/Image, ToDo, Innovation Center, Visitor, and vertical suites—linking dedicated OneDrive folders straight to business submodules. It streamlines Microsoft-ecosystem collaboration while eliminating repetitive local downloads.

### Primary Roles & Actors
- **Microsoft 365 / Azure Tenant Administrator**
- **HR, Accounting & Project Staff**
- **Sales & CRM Teams**
- **Vertical Operators (School, Hospital, Insurance, Courier, Freight, Garage)**

### Key Functional Capabilities
- Microsoft Azure Portal App Registration setup via Client ID, Client Secret, copyable Redirect URI, enable toggle, and embedded Setup Instructions
- Embedded Microsoft Viewer/Editor enabling live inspection and editing of Word, Excel, text, and image assets without local file round-trips
- Visual Grid View and organized List View file explorer supporting submodule-level OneDrive folder linking
- Granular per-module activation matrix covering Accounting, Product & Service, CRM, AI Image, Contract, HRM, POS, Sales, Project, AI Document, School, Insurance, Courier, Freight, Garage, Hospital, Innovation Center, ToDo, and Visitor Management
- Direct file upload, folder organization, and storage offloading directly from active Dash SaaS workspace modules

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins inside Settings > OneDrive Settings, where the administrator copies the generated Redirect URI, registers an application in Microsoft Azure Portal following the inline Setup Instructions, enables the OneDrive Integration toggle, saves Client ID and Client Secret, selects which operational modules (such as HRM, Accounting, CRM, Project, Contract, POS) should integrate, and completes Microsoft OAuth consent. During daily operations, staff access embedded OneDrive panels inside enabled modules, link module records to specific OneDrive folders, browse media in visual Grid View or structured List View, upload new files directly to cloud storage, and launch the integrated Microsoft Viewer/Editor to modify Office files in place.

```mermaid
flowchart TD
  A["Copy Redirect URI & Register App in Microsoft Azure Portal"] --> B["Enable OneDrive Toggle & Save Client ID/Secret in Settings"]
  B --> C["Toggle Target Modules Across HRM, CRM, Accounting & Project"]
  C --> D["Authenticate Microsoft Account via Azure OAuth"]
  D --> E["Link OneDrive Cloud Folders to Enabled ERP Submodules"]
  E --> F["Browse & Upload Files via Grid View or List View"]
  F --> G["Open Office Docs & Images in Embedded Viewer/Editor"]
  G --> H["Auto-Save Updates Directly to Microsoft 365 OneDrive"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Settings Persistence | Admin toggles Enable OneDrive Integration, inputs Client ID and Client Secret, checks module toggles, and clicks Save Changes | Persists Azure OAuth configuration and module integration bitmask in workspace settings | Confirms settings saved and exposes OneDrive authorization and module triggers across all enabled add-ons |
| Microsoft OAuth Authorization | Admin initiates Microsoft login via registered Azure Redirect URI | Exchanges OAuth code with Microsoft identity platform for Microsoft Graph Files.ReadWrite tokens | Establishes authenticated OneDrive connectivity and displays connected cloud directory structure |
| Submodule Folder Linking & Browsing | User opens OneDrive inside an enabled module (e.g., HRM or Project) and switches between Grid View and List View | Queries Microsoft Graph DriveItem children and thumbnail facets for the assigned OneDrive folder | Renders responsive media thumbnails in Grid View or tabular file listings in List View |
| In-Place File Viewing & Upload | User uploads a file or clicks View/Edit on a Word or Excel document inside the OneDrive panel | Streams binary upload to Microsoft Graph drive endpoint or generates authenticated Office Online preview/edit link | Persists the file in OneDrive immediately or opens the document in the integrated viewer/editor without local download |


---

## 5. Changelog & Version History

- **Published:** 15 September 2023 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in OneDrive Add-on : OneDrive Updated |
| `v2.6` | September 15th 2023 | Added | Add-on : OneDrive Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add SharePoint Document Library Support & Tenant ID Pinning**
   Extend beyond personal user OneDrive (/me/drive) to support Microsoft 365 SharePoint Sites and Document Libraries (/sites/{site-id}/drive) with explicit Azure Tenant ID configuration so enterprise HR and Finance archives remain centrally owned rather than tied to one employee's OneDrive account.

2. **[Security & Compliance] Automated Azure Client Secret Expiry Monitoring & Role-Scoped Folder ACLs**
   Track Azure App client secret expiration dates (which expire every 6-24 months in Entra ID) with proactive admin alerts 30 days ahead of failure, and map Master HRMS roles to specific subfolder access scopes.

3. **[Workflow & Automation] Automated Event Archival to Mapped OneDrive Paths**
   Turn the documented module event toggles (e.g., HRM New Monthly Payslip, New Contract, New Sales Invoice) into real automated archival pipelines that export PDFs directly into structured OneDrive/SharePoint paths using Microsoft Graph resumable upload sessions.

4. **[Master HRMS Integration] Zero-Copy HR Onboarding Document Collection via OneDrive File Requests**
   Allow HR coordinators to trigger OneDrive/SharePoint folder creation per new hire and surface real-time sync status badges inside the Master HRMS Employee Dossier.
