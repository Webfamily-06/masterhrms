# Google Forms — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Forms |
| **Full Marketplace Title** | Google Forms – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Forms Integration for Automated Response Collection |
| **Slug / Product ID** | `google-forms-dash-saas-add-on` (WP ID: `24974`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #215 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 13 sales · 4/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 July 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-forms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-forms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleForm |
| **Captured Media Assets** | 8 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 733 Words |

---

## 2. Core Add-On Function

Google Forms integrates WorkDo Dash SaaS with Google Cloud's Forms and Drive APIs so teams can author custom forms, manage reusable question templates, synchronize forms directly to Google Drive, and inspect responder submissions from a single ERP dashboard. It supports five structured question types, configurable email collection policies, and centralized response searching without requiring staff to jump between Google Drive tabs. For HR and operations teams, it streamlines surveys, feedback intake, onboarding questionnaires, and project data collection.

### Primary Roles & Actors
- **Workspace / System Administrator**
- **HR Operations & Engagement Manager**
- **Project & Operations Coordinator**
- **External & Internal Form Respondents**

### Key Functional Capabilities
- Google Cloud OAuth 2.0 integration requiring Client ID, Client Secret, Authorised Redirect URI copy helper, master enable/disable toggle, and enabled Google Forms + Google Drive APIs
- Reusable Google Form Template library supporting template creation, dynamic question repeaters (Add/Edit/Delete), search, edit, and delete workflows
- Dynamic Form Builder supporting Form Title, optional Document Title, Template pre-population, Description, Email Collection Mode (Verified, Responder Input, or Do Not Collect), and five question field types (text, paragraph, multiple choice, checkboxes, dropdown)
- Centralized Form Management dashboard with live Google sync, form link copying, direct Google editing, and search
- Responses overview listing submission cards with Responder Email, Created At timestamp, dynamic field-answer breakdown, and search filtering

### Cross-Module Ecosystem Touchpoints
`Account` · `Project`

---

## 3. High-Level Add-On Flow

Setup begins in Google Cloud Console by enabling both the Google Forms API and Google Drive API, registering the Authorised Redirect URI copied from Dash SaaS Settings, and saving the generated Client ID and Client Secret alongside the master enable toggle. Optional setup continues in Google Form Template, where staff author reusable question banks. In daily operations, clicking Create on the Google Form page triggers an OAuth authorization check if tokens are missing; once authorized, the user enters Form Title, optional Document Title, selects a Template, chooses Email Collection Mode (Verified / Responder Input / Do Not Collect), and adds/edits/deletes typed questions via a dynamic repeater. Submitting creates and syncs the form in Google Drive/Forms; as respondents submit answers, Dash SaaS fetches and displays each submission card (Responder Email, Created At, and dynamic field values) inside the searchable Responses page.

```mermaid
flowchart TD
  A["Enable Google Forms & Drive APIs in Google Cloud Console"] --> B["Save Client ID, Client Secret & Toggle in Dash SaaS Settings"]
  B --> C["Build Reusable Question Sets in Google Form Template"]
  C --> D["Authorize Google OAuth & Click Create Google Form"]
  D --> E["Set Title, Template, Email Collection Mode & Repeater Questions"]
  E --> F["Sync Form Creation to Google Forms & Google Drive"]
  F --> G["Share Form Link with Internal or External Respondents"]
  G --> H["Fetch & Search Submissions on Dash SaaS Responses Dashboard"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Settings Configuration & Redirect URI Exposure | Admin toggles Google Forms enabled and saves Client ID and Client Secret in System Settings | Stores OAuth client credentials and computes the workspace-specific Authorised Redirect URI | Displays the Authorised Redirect URI with a one-click Copy Link button and unlocks Google Forms navigation for end users |
| Lazy OAuth Authorization Prompt | User clicks Create on the Google Form page before completing Google account consent | Detects absent or expired OAuth access/refresh token for Google Forms and Drive scopes | Prompts the user with an authorization notice and button redirecting through Google OAuth consent before returning to the form builder |
| Form Creation & Repeater Sync | User picks a Template, selects Email Collection Mode, configures questions in the repeater, and submits | Calls Google Forms API to create the form resource and batchUpdate items/settings, syncing the file into Google Drive | Persists form metadata locally, displays the new form in the centralized list with Copy Link/Edit/Response actions |
| Response Retrieval & Search | User opens Responses for a form and enters a keyword in the top Search bar | Fetches form responses via Google Forms API (or synced local cache) and filters cards by responder email or answer text | Renders structured response cards showing Responder Email, Created At timestamp, and mapped question-answer pairs |
| Template Lifecycle Management | User creates, edits, or deletes a Google Form Template on the Template page | Validates template title and repeater question schema and commits changes to the local template repository | Updates the searchable template cards immediately, making updated templates selectable in new form creation |


---

## 5. Changelog & Version History

- **Published:** 25 July 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.6` | August 6th 2025 | Added | Add-on : Google Form Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Master HRMS Integration] Map Form Submissions Directly into HR Workflows & Employee Profiles**
   Build a field-to-entity mapper so responses from Google Forms (e.g., Employee Pulse Surveys, Exit Interviews, Benefit Elections, or Campus Recruiting Signups) automatically populate Master HRMS tables, trigger HR tickets, or update custom employee profile attributes.

2. **[Workflow & Automation] Google Forms Watch API Push Notifications & CSV/Chart Analytics**
   Subscribe to Google Forms API Watch events (via Cloud Pub/Sub webhook) for instant response ingestion rather than manual page polling, and add visual summary charts (pie/bar charts per multiple-choice question) plus CSV/Excel export on the Responses page.

3. **[UX & UI] Support Conditional Branching, Required Flags & Rich Question Types**
   Expand the 5-type question repeater to support 'Required' field toggles, Date/Time pickers, Linear Scale (1-5/1-10 eNPS ratings), File Uploads, and section-based conditional logic supported natively by Google Forms.

4. **[Security & Compliance] Token Refresh Resilience & Workspace-Scoped Authorization Control**
   Add automatic OAuth refresh-token rotation with explicit re-authorization health status badges in Settings, and restrict form deletion or sensitive HR survey response viewing via granular RBAC permissions.
