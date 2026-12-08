# Google Slides — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-slides-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Slides – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage Google Slides integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-slides-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleSlides |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 817 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Account, Project, Workspace, Webhook |
| **Detected UI Actions** | Create, Submit, Search, Filter, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins under Settings > Google Slides Settings, where the administrator copies the system-generated Authorised Redirect URI, registers it as the Callback URL in Google Cloud Console, and saves the Google Client ID and Client Secret back into Dash SaaS. Next, on the Google Slides Management page, the user completes OAuth 2.0 authorization with their Google account (prompted automatically if unauthorized), allowing the system to manage and auto-refresh tokens. During daily work, users create new decks by title, search/filter or star Favorites, duplicate templates with one click (`-copy`), copy direct links, or open the Settings panel to inspect metadata, audit the Version History and Activity Timeline, and assign or revoke Viewer/Commenter/Editor permissions by email. Clicking View or Edit opens the presentation directly inside the embedded Google Slides editor with speaker notes and real-time multi-user sync.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| OAuth 2.0 Authorization Gate | Unauthorized user opens Google Slides Management | Checks stored OAuth access/refresh token state for the authenticated workspace/user | Displays an authorization prompt banner ('You have not authorized...') guiding the user through Google OAuth consent before unlocking slide actions |
| Presentation Creation & Duplication | User submits Create with a Slides Name or clicks Duplicate on an existing row | Invokes Google Slides / Google Drive API to instantiate a blank deck or clone the file appending `-copy` to the filename | Synchronizes the newly created presentation into the Google Slides table immediately with Copy Link, View, Edit, Favorite, Settings, and Delete actions |
| Favorites & Filtering | User clicks the star icon on a presentation or applies Search / Favorites / Owner / Status / Date filters | Updates favorite flag metadata and queries filtered Drive/Slides listings | Toggles star state and narrows the table view to matching or starred presentations |
| Settings, Permissions & Audit Timelines | User opens the Settings button on a presentation and adds/revokes collaborator emails with Reader, Commenter, or Writer roles | Fetches Drive file metadata (Owner, Created date, File size, Status), Drive Revisions/View logs, Activity API events, and executes Google Drive Permissions API calls | Renders Share & Permissions controls alongside Version History and Activity Timeline panels and immediately updates Google Drive access rights |
| Embedded Real-Time Editing | User clicks Edit or View on a presentation row | Loads the Google Slides embedded interface using authorized Google session context | Opens the interactive slide editor with slide navigator, formatting toolbar, speaker notes, and automatic real-time cloud autosave |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

This Add-On provides seamless integration with Google Slides, allowing you to create, manage, and edit slide presentations directly from your dashboard. The system connects to your Google account and synchronizes all presentations between your project and Google Slides in real-time. You can create new presentations, share them instantly, and edit them without leaving your workspace.

### How To Install The Add-On?

To Set Up the Google Slides Add-On, you can follow this link: Setup Add-On.

### How to use the Google Slides Add-On?


#### System Settings – Google Slides Configuration

- Before using the Google Slides feature, you must configure the Settings. Navigate to the Settings module and locate the Google Slides Settings section.
- You will see the Google Slides Authorised redirect URIs displayed on the screen with a “Copy Link” button next to it. Click this button to copy the URL to your clipboard.
- Enter your Google Slides Client ID and Client Secret in the respective fields. These credentials are obtained from your Google Console.
- Important: You must set the displayed webhook URL as the Callback URL in your Google Console to enable proper integration.
- When creating credentials in your Google Console, make sure to enable the Google Slides API and set the displayed Webhook URL as the Callback URL to ensure proper integration.

- **UI Screenshot:** `google-slides-dash1.webp` — google slides ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash1.webp))

#### Google Slides Management

- To start using Google Slides, you need to authorize your Google account first. If you haven’t authorized your account, you will see a notification stating “You have not authorized your google account to browse. Click here to authorize.” Click on this notification to complete the authorization process.
- To create a new Google Slides presentation, click the “Create” button. Enter the title for your presentation in the Slides Name field. Click “Submit” to create the presentation.
- The list page displays all your presentations in a table with the Slides Name column. You can use the Search button to find specific presentations quickly.

- **UI Screenshot:** `google-slides-dash2.webp` — google slides ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash2.webp))

With the help of the action column, you can easily copy the link, view, edit, or delete the google slides whenever you want.

##### Copy link

- When you click the “Copy Link” button next to a Google Slides presentation, the direct link to that presentation is automatically copied to your clipboard. You can then paste this link into your browser, and it will open the presentation directly in your Google Slides account.
- Once opened, you’ll have full access to Google Slides features where you can create new slides, add content, and customize the design using various fonts, styles, layouts, and themes.
- You can write dynamic content, include speaker notes for each slide, and collaborate in real time with others if needed. The presentation can also be downloaded in different formats like PDF or PowerPoint.
- This simple link-sharing system helps you move quickly between your dashboard and Google Slides, making editing and presentation creation more efficient and accessible.

- **UI Screenshot:** `google-slides-dash3.webp` — google slides ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash3.webp))

##### Add to Favorites

- Mark important presentations using the star icon.
- Click the star icon to favorite.
- Use Favorites Filter to display only starred presentations.

##### Duplicate Presentation

- When you click the Duplicate button, a copy of the presentation is created. The duplicated presentation will have “-copy” added to the end of its name.

##### Setting

- When you click on the Settings button, you can view detailed information about the presentation, including:Owner, Created date, File size, Status.
- You can also access the Share & Permissions section. In this section, you can share the presentation with other users and manage their access permissions.
- Additionally, you can view the Version History, which shows how many users have viewed the presentation along with a timeline, allowing you to track all viewing activity.
- You can also view the Activity Timeline, where every change made to the presentation by any user is recorded, helping you monitor all updates and modifications.

- **UI Screenshot:** `google-slides-dash4.webp` — google slides ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash4.webp))

##### View & Edit

- If you click on the view button, you can view your presentations and slides easily including all the necessary details.
- If you click on the edit button, you can easily edit your presentation from the platform itself.
- Inside the embedded editor, you have full access to Google Slides’ editing tools. You can navigate between slides using the panel on the left, edit text, change fonts and colors, insert images, modify layouts, and apply themes. You can also use menu options like File, Insert, Format, and Tools, just as you would in the regular Google Slides application.
- Additionally, you can add speaker notes at the bottom of each slide and collaborate in real-time if the presentation is shared with other users. Any changes made here are automatically saved and synchronized with your Google account, meaning there’s no need to manually download or re-upload files.

- **UI Screenshot:** `google-slides-dash5.webp` — google slides ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash5.webp))

Delete: Click this button to remove the presentation from your account.

> [!NOTE]
> Note: All presentations created in your project will automatically appear in your Google Slides account, and any slides created directly in Google Slides will also be visible in your project due to the bidirectional synchronization feature.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 6 product images and 5 documentation screenshots, this is one of the most polished productivity connectors in Batch 6. It combines a structured presentation table (Slides Name, star favorite icon, search/filter controls, rich row action buttons) with a multi-tab Settings drawer/modal (Details, Share & Permissions, Version History, Activity Timeline) and an embedded full-canvas Google Slides editor iframe. Setup UX is also notably helpful, offering an explicit Copy Link button for the OAuth Redirect URI.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | System Settings – Google Slides Configuration | `google-slides-dash1.webp` | google slides | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash1.webp) |
| 2 | Google Slides Management | `google-slides-dash2.webp` | google slides | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash2.webp) |
| 3 | Copy link | `google-slides-dash3.webp` | google slides | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash3.webp) |
| 4 | Setting | `google-slides-dash4.webp` | google slides | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash4.webp) |
| 5 | View & Edit | `google-slides-dash5.webp` | google slides | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-slides-dash/google-slides-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.6** (August 6th 2025) [Added]: Add-on : Google Slides Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Least-Privilege OAuth Scopes (`drive.file`) and Per-User Token Isolation

Broad Google Drive scopes expose every unrelated file in a user's personal Google Drive inside the ERP dashboard, and shared workspace tokens blur who made edits. Scope OAuth permissions to `drive.file` or a designated Shared Drive folder, store encrypted per-user refresh tokens, and add a one-click Disconnect/Revoke Google Account control.

### 6.2 [UX & UI] Add Slide Thumbnail Grid View, Folder Browsing, and Direct PDF/PPTX Export

The current table only lists the Slides Name column. Add a visual thumbnail grid toggle (using Google Drive thumbnail links), Drive folder navigation, and direct server-side Export to PDF/PPTX buttons for offline executive packets.

### 6.3 [Workflow & Automation] Support Template Variable Replacement for Automated Deck Generation

Extend the Duplicate (`-copy`) capability with Google Slides `batchUpdate` (`replaceAllText`) templating so teams can generate branded decks automatically populated with live ERP/HRMS data (quarterly KPIs, candidate profiles, or client proposals).

### 6.4 [Master HRMS Integration] Attach Google Slides Decks to LMS Onboarding Modules, Training Sessions, and QBR Reviews

Link Google Slides directly inside Master HRMS Employee Onboarding checklists, Training courses, and Performance Review cycles—auto-granting Read-Only access to enrolled new hires and automatically revoking Drive sharing permissions when an employee is offboarded.
