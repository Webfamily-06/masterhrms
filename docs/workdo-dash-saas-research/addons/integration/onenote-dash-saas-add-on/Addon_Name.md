# OneNote — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | OneNote |
| **Full Marketplace Title** | OneNote – Dash SaaS Add-On |
| **SEO Positioning Headline** | OneNote Integration for Project Note Taking and Research |
| **Slug / Product ID** | `onenote-dash-saas-add-on` (WP ID: `21170`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #287 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 5 sales · 4/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 March 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/onenote-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/onenote-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OneNote |
| **Captured Media Assets** | 6 Product Images · 1 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 751 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Microsoft OneNote via Azure Active Directory (Microsoft Entra ID) OAuth 2.0 and the Microsoft Graph API so teams can create, structure, and synchronize Notebooks, Sections, and Pages directly from their ERP dashboard. Priced at $39 (5 sales), it keeps project plans, meeting minutes, and research logs organized in Microsoft 365 without losing centralized workspace access.

### Primary Roles & Actors
- **Microsoft 365 / Azure AD Administrator**
- **Company Workspace Admin**
- **Project Manager / Knowledge Worker**
- **HR / Meeting Facilitator**

### Key Functional Capabilities
- Azure AD App Registration OAuth integration configured under Settings > OneNote with Enable OneNote Integration toggle, Client ID, Client Secret, Email, one-click Copy Redirect URI, embedded right-hand Setup Instructions, and live Authentication Status panel
- Microsoft Graph OneNote API permission binding and OAuth access-token authorization flow
- Three-tier OneNote hierarchy management inside sidebar > OneNote: Create Notebooks by title, spawn Sections directly from each Notebook's action column, and view/add Pages inside Sections
- Real-time cloud synchronization keeping personal notes, meeting records, and collaborative project documentation aligned with Microsoft OneNote
- Access-controlled note workspace leveraging Azure AD enterprise authentication

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup begins in the Azure Portal (`Azure Active Directory` > App registrations > New registration), where the admin registers an app, copies the Redirect URI displayed in WorkDo Settings (using its Copy button), generates a Client Secret under Certificates & secrets, and adds Microsoft Graph OneNote API permissions. Returning to WorkDo Settings > OneNote, the admin enables the OneNote Integration toggle, enters Client ID, Client Secret, and Email, follows the inline Setup Instructions pane, and authorizes to verify a connected Authentication Status. During daily operations, users navigate to OneNote in the sidebar, create new Notebooks by title, click the Create Section action directly from a notebook row, drill into the Sections list, and add structured Pages within any section—all synced live through the Microsoft Graph OneNote API.

```mermaid
flowchart TD
  A["Register App in Azure AD and Add Graph OneNote Permissions"] --> B["Copy WorkDo Redirect URI into Azure App Registration"]
  B --> C["Save Client ID Secret Email and Toggle Enable in Settings"]
  C --> D["Authenticate via Microsoft OAuth and Verify Status"]
  D --> E["Open Sidebar OneNote and Create Notebook"]
  E --> F["Add Sections from Notebook Row Action"]
  F --> G["Create and Sync Pages Inside Sections via Graph API"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Settings & Status Check | Admin enables OneNote toggle, saves Client ID, Client Secret, and Email, and completes Microsoft sign-in | Exchanges authorization code at Azure AD token endpoint for Microsoft Graph access/refresh tokens | Updates the right-hand Authentication Status panel to connected and unlocks Microsoft Graph OneNote calls |
| Notebook Creation | User opens OneNote > Notebooks, clicks Create, enters a Notebook Title, and submits | Sends `POST /me/onenote/notebooks` to Microsoft Graph API with authenticated Bearer token | Creates the cloud notebook in Microsoft OneNote and appends it to the Notebooks table with an inline Create Section action |
| Section Creation from Notebook Row | User clicks Create Section in a notebook's Action column and submits a section title | Calls `POST /me/onenote/notebooks/{id}/sections` via Microsoft Graph API | Adds the new section under the parent notebook and surfaces it on the Sections listing page |
| Page Authoring inside Section | User opens the Sections list and creates a new Page within a chosen section | Submits HTML page content payload to `POST /me/onenote/sections/{id}/pages` on Microsoft Graph | Synchronizes the page immediately to the user's Microsoft OneNote notebook across web, desktop, and mobile clients |


---

## 5. Changelog & Version History

- **Published:** 17 March 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.1` | March 21st 2025 | Added | Add-on : OneNote Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Entra ID Tenant ID Support, Automatic Refresh-Token Rotation, and SharePoint Group Notebooks**
   Enterprise Microsoft 365 tenants frequently block multi-tenant `/common` OAuth apps, and `/me/onenote` only accesses personal OneDrive notebooks rather than shared team notebooks. Add an optional Tenant ID field, automated background refresh-token rotation, and Microsoft Graph `/groups/{id}/onenote` support for shared departmental notebooks.

2. **[UX & UI] Embed Rich WYSIWYG HTML Page Editor, Full-Text Page Search, and Deep-Link to Native OneNote**
   OneNote Graph API renders and accepts structured HTML pages. Provide a clean rich-text editor (headings, checklists, embedded tables/images), cross-notebook search, and an 'Open in OneNote' deep-link (`onenoteWebUrl`) for heavy ink/canvas editing.

3. **[Security & Compliance] Warn on Azure Client Secret Expiration and Enforce Per-User Delegated Auth**
   Azure Entra ID Client Secrets expire (typically 6–24 months) and silently break integrations if unmonitored. Store secret expiry metadata to alert admins 30 days ahead, and enforce per-user OAuth delegation so private HR notes in one user's OneNote are never exposed to workspace peers.

4. **[Master HRMS Integration] Auto-Provision OneNote Interview Rubrics, 1-on-1 Coaching Logs, and Employee Onboarding Binders**
   In Master HRMS, link OneNote notebooks directly to 1-on-1 manager-employee review cycles and recruitment panels—automatically creating a structured Section per Employee or Candidate populated with standardized interview scorecards or OKR meeting templates.
