# Google Slides — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Slides |
| **Full Marketplace Title** | Google Slides – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Slides Integration for Presentation Management |
| **Slug / Product ID** | `google-slides-dash-saas-add-on` (WP ID: `24736`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #229 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 11 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 July 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-slides-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-slides-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleSlides |
| **Captured Media Assets** | 6 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 817 Words |

---

## 2. Core Add-On Function

Integrates Google Slides directly into WorkDo Dash SaaS via Google OAuth 2.0 so teams can create, search, filter, favorite, duplicate, share with granular permissions, and interactively edit slide decks inside an embedded presentation workspace without leaving their ERP/HRMS dashboard. With 11 sales ($39), it streamlines pitch decks, training presentations, project reviews, and executive briefings with centralized activity and version visibility.

### Primary Roles & Actors
- **Workspace Administrator**
- **Project Manager / Team Lead**
- **HR Training & Onboarding Specialist**
- **Internal & External Collaborators (Reader, Commenter, Writer)**

### Key Functional Capabilities
- OAuth 2.0 configuration under Settings > Google Slides Settings with auto-generated Authorised Redirect URI (one-click Copy Link), Client ID, Client Secret, and automatic access-token refresh
- Full presentation lifecycle in Google Slides Management: Create (by Slides Name), Search, Filter (owner, shared/private status, date range), View, Delete, and one-click Duplicate (appending `-copy` suffix)
- Favorites workflow with star icon toggling and dedicated Favorites Filter to pin high-priority decks at the top
- Direct Copy Link clipboard sharing plus a rich Settings inspector exposing File Metadata (Owner, Created date, File size, Status), Share & Permissions (assign/revoke Viewer/Reader, Commenter, or Editor/Writer roles by email), Version History view timeline, and Activity Timeline
- Embedded Google Slides View & Edit experience supporting left-hand slide navigation, typography/color formatting, speaker notes, real-time collaborative editing, and multi-format downloads

### Cross-Module Ecosystem Touchpoints
`Account` · `Project` · `Workspace` · `Webhook`

---

## 3. High-Level Add-On Flow

Setup begins under Settings > Google Slides Settings, where the administrator copies the system-generated Authorised Redirect URI, registers it as the Callback URL in Google Cloud Console, and saves the Google Client ID and Client Secret back into Dash SaaS. Next, on the Google Slides Management page, the user completes OAuth 2.0 authorization with their Google account (prompted automatically if unauthorized), allowing the system to manage and auto-refresh tokens. During daily work, users create new decks by title, search/filter or star Favorites, duplicate templates with one click (`-copy`), copy direct links, or open the Settings panel to inspect metadata, audit the Version History and Activity Timeline, and assign or revoke Viewer/Commenter/Editor permissions by email. Clicking View or Edit opens the presentation directly inside the embedded Google Slides editor with speaker notes and real-time multi-user sync.

```mermaid
flowchart TD
  A["Configure Google OAuth Client ID Secret and Callback URI"] --> B{"User Google Account Authorized?"}
  B -->|"No"| C["Complete Google OAuth 2.0 Consent and Token Storage"]
  B -->|"Yes"| D["Browse Search Filter and Star Favorite Decks"]
  C --> D
  D --> E["Create New Deck or Duplicate Existing with -copy Suffix"]
  E --> F["Open Embedded Google Slides Editor with Speaker Notes"]
  E --> G["Open Settings for Share Roles Version and Activity Timeline"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| OAuth 2.0 Authorization Gate | Unauthorized user opens Google Slides Management | Checks stored OAuth access/refresh token state for the authenticated workspace/user | Displays an authorization prompt banner ('You have not authorized...') guiding the user through Google OAuth consent before unlocking slide actions |
| Presentation Creation & Duplication | User submits Create with a Slides Name or clicks Duplicate on an existing row | Invokes Google Slides / Google Drive API to instantiate a blank deck or clone the file appending `-copy` to the filename | Synchronizes the newly created presentation into the Google Slides table immediately with Copy Link, View, Edit, Favorite, Settings, and Delete actions |
| Favorites & Filtering | User clicks the star icon on a presentation or applies Search / Favorites / Owner / Status / Date filters | Updates favorite flag metadata and queries filtered Drive/Slides listings | Toggles star state and narrows the table view to matching or starred presentations |
| Settings, Permissions & Audit Timelines | User opens the Settings button on a presentation and adds/revokes collaborator emails with Reader, Commenter, or Writer roles | Fetches Drive file metadata (Owner, Created date, File size, Status), Drive Revisions/View logs, Activity API events, and executes Google Drive Permissions API calls | Renders Share & Permissions controls alongside Version History and Activity Timeline panels and immediately updates Google Drive access rights |
| Embedded Real-Time Editing | User clicks Edit or View on a presentation row | Loads the Google Slides embedded interface using authorized Google session context | Opens the interactive slide editor with slide navigator, formatting toolbar, speaker notes, and automatic real-time cloud autosave |


---

## 5. Changelog & Version History

- **Published:** 17 July 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.6` | August 6th 2025 | Added | Add-on : Google Slides Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Enforce Least-Privilege OAuth Scopes (`drive.file`) and Per-User Token Isolation**
   Broad Google Drive scopes expose every unrelated file in a user's personal Google Drive inside the ERP dashboard, and shared workspace tokens blur who made edits. Scope OAuth permissions to `drive.file` or a designated Shared Drive folder, store encrypted per-user refresh tokens, and add a one-click Disconnect/Revoke Google Account control.

2. **[UX & UI] Add Slide Thumbnail Grid View, Folder Browsing, and Direct PDF/PPTX Export**
   The current table only lists the Slides Name column. Add a visual thumbnail grid toggle (using Google Drive thumbnail links), Drive folder navigation, and direct server-side Export to PDF/PPTX buttons for offline executive packets.

3. **[Workflow & Automation] Support Template Variable Replacement for Automated Deck Generation**
   Extend the Duplicate (`-copy`) capability with Google Slides `batchUpdate` (`replaceAllText`) templating so teams can generate branded decks automatically populated with live ERP/HRMS data (quarterly KPIs, candidate profiles, or client proposals).

4. **[Master HRMS Integration] Attach Google Slides Decks to LMS Onboarding Modules, Training Sessions, and QBR Reviews**
   Link Google Slides directly inside Master HRMS Employee Onboarding checklists, Training courses, and Performance Review cycles—auto-granting Read-Only access to enrolled new hires and automatically revoking Drive sharing permissions when an employee is offboarded.
