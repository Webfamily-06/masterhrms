# Google Forms — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-forms-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Forms – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage Google Forms integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-forms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GoogleForm |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 733 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Account, Project |
| **Detected UI Actions** | Generate, Create, Edit, Delete, Search |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Google Cloud Console by enabling both the Google Forms API and Google Drive API, registering the Authorised Redirect URI copied from Dash SaaS Settings, and saving the generated Client ID and Client Secret alongside the master enable toggle. Optional setup continues in Google Form Template, where staff author reusable question banks. In daily operations, clicking Create on the Google Form page triggers an OAuth authorization check if tokens are missing; once authorized, the user enters Form Title, optional Document Title, selects a Template, chooses Email Collection Mode (Verified / Responder Input / Do Not Collect), and adds/edits/deletes typed questions via a dynamic repeater. Submitting creates and syncs the form in Google Drive/Forms; as respondents submit answers, Dash SaaS fetches and displays each submission card (Responder Email, Created At, and dynamic field values) inside the searchable Responses page.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Settings Configuration & Redirect URI Exposure | Admin toggles Google Forms enabled and saves Client ID and Client Secret in System Settings | Stores OAuth client credentials and computes the workspace-specific Authorised Redirect URI | Displays the Authorised Redirect URI with a one-click Copy Link button and unlocks Google Forms navigation for end users |
| Lazy OAuth Authorization Prompt | User clicks Create on the Google Form page before completing Google account consent | Detects absent or expired OAuth access/refresh token for Google Forms and Drive scopes | Prompts the user with an authorization notice and button redirecting through Google OAuth consent before returning to the form builder |
| Form Creation & Repeater Sync | User picks a Template, selects Email Collection Mode, configures questions in the repeater, and submits | Calls Google Forms API to create the form resource and batchUpdate items/settings, syncing the file into Google Drive | Persists form metadata locally, displays the new form in the centralized list with Copy Link/Edit/Response actions |
| Response Retrieval & Search | User opens Responses for a form and enters a keyword in the top Search bar | Fetches form responses via Google Forms API (or synced local cache) and filters cards by responder email or answer text | Renders structured response cards showing Responder Email, Created At timestamp, and mapped question-answer pairs |
| Template Lifecycle Management | User creates, edits, or deletes a Google Form Template on the Template page | Validates template title and repeater question schema and commits changes to the local template repository | Updates the searchable template cards immediately, making updated templates selectable in new form creation |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Google Form Management System is a comprehensive software solution that allows you to create, manage, and track Google Forms directly from your application. This system integrates seamlessly with Google’s services to provide smooth form creation, template management, and response tracking capabilities. You can build custom forms with various question types, use pre-built templates to save time, and monitor all form responses in one centralized location. Additionally, the system requires proper Google account authorization and configuration to function correctly with all features.

### How to Install the Add-On?

To Set Up the Google Form Management Add-On, you can follow this link: Setup Add-On.

### How to use the Google Form Management Add-On?


#### System Settings

- Before using any Google Form features, you must first configure the Settings properly. Navigate to the Settings page to set up your Google integration.
- To configure Google Form Settings, you need to enter your Client ID and Client Secret.
- There is a toggle button given at the top of the Google Forms settings, if you enable that button the Google Forms Add-On will work, and if you click the disable button the end user will see a message that “The Add-On is disabled” when he opens the form.
- Once you complete this step, the system will display Authorised redirect URIs with a “Copy Link” button.
- For a smooth and quick setup, copy this Authorised redirect URIs and use it as the Callback URL in your Google Cloud Console.
- This ensures proper communication and integration between your system and Google Forms.

#### Generate Google Credentials

To learn how to create the required credentials, refer to this guide: Google Cloud Console

- **UI Screenshot:** `google-form-dash1.webp` — Google Forms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash1.webp))

> [!NOTE]
> Note: You need to enable the Google Form API, and Google Drive API from Google Console, to have access to the Google forms Add-On.

#### Google Form

- To create a new Google Form, click the “Create” button at the top of the Google Form page. And you will get the message to authorize access to Google Form Settings > click the “authorization link” to proceed with the setup.
- Start by entering the Form Title, and then optionally add a Document Title. Next, select a Template from the dropdown menu, then add a Description.
- After completing the basic information, choose your Email Collection Mode from three available options(Verified/Responder Input/or Do Not Collect ).
- Now you can add Form Questions using the repeater section where you can Add, Edit, and Delete questions as needed. For each question, enter the Name and select the Type from the dropdown menu. There is a back button given at the top of google form create page, if you click on that button you will be navigated to the index page directly.

- **UI Screenshot:** `google-form-dash2.webp` — Google Forms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash2.webp))

- The list page displays all your Google Forms with a Search button at the top for easy navigation. Each form card shows important details including the Document Title, Created At date, Trashed status, and Owner Name.
- Apart from that, this page provides several action columns like copy to copy the google slide link, Open to open the Google Form, Responses to responses the Google Form, Edit to editing within the project, and Delete to permanently remove.
- It’s important to note that if data from your project appears in Google Forms, then forms created directly in Google Forms will also be visible in your project, ensuring complete synchronization.

- **UI Screenshot:** `google-form-dash3.webp` — Google Forms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash3.webp))

#### Responses

- The Responses page shows all form submissions with a Search button at the top for finding specific responses.
- Each response card displays information including the Responder Email, Created At timestamp, and all form fields based on the original form structure.

- **UI Screenshot:** `google-form-dash4.webp` — Google Forms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash4.webp))

#### Google Form Template

- On this page, you can create a new Google Form template by clicking the “Create” button at the top of the page. Enter a template title.
- Next, add from question with edit or delete option. For each question, enter name, then select type from the dropdown menu.There is a back button given at the top of google form template create page, if you click on that button you will be navigated to the index page directly.

- **UI Screenshot:** `google-form-dash5.webp` — Google Forms ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash5.webp))

- After creating your templates, the list page shows all your templates with a Search button at the top for easy management. Each template card displays details including the Title and Created At date.
- On this page, you can use two Actions columns, which are edit allow to modify for direct editing a template or deleting it to permanently remove the template.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 8 product screenshots and 5 documentation screenshots (introduced in v6.6), the module spans four distinct views: System Settings (enable toggle, Client ID/Secret fields, copyable Authorised Redirect URI), Google Form Template (card list with Search and Edit/Delete actions plus a repeater builder), Google Form management (Create modal/page with Email Collection Mode selector and question repeater), and a card-based Responses inspector with top search.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Generate Google Credentials | `google-form-dash1.webp` | Google Forms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash1.webp) |
| 2 | Google Form | `google-form-dash2.webp` | Google Forms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash2.webp) |
| 3 | Google Form | `google-form-dash3.webp` | Google Forms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash3.webp) |
| 4 | Responses | `google-form-dash4.webp` | Google Forms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash4.webp) |
| 5 | Google Form Template | `google-form-dash5.webp` | Google Forms | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-form-dash/google-form-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 July 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.6** (August 6th 2025) [Added]: Add-on : Google Form Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Map Form Submissions Directly into HR Workflows & Employee Profiles

Build a field-to-entity mapper so responses from Google Forms (e.g., Employee Pulse Surveys, Exit Interviews, Benefit Elections, or Campus Recruiting Signups) automatically populate Master HRMS tables, trigger HR tickets, or update custom employee profile attributes.

### 6.2 [Workflow & Automation] Google Forms Watch API Push Notifications & CSV/Chart Analytics

Subscribe to Google Forms API Watch events (via Cloud Pub/Sub webhook) for instant response ingestion rather than manual page polling, and add visual summary charts (pie/bar charts per multiple-choice question) plus CSV/Excel export on the Responses page.

### 6.3 [UX & UI] Support Conditional Branching, Required Flags & Rich Question Types

Expand the 5-type question repeater to support 'Required' field toggles, Date/Time pickers, Linear Scale (1-5/1-10 eNPS ratings), File Uploads, and section-based conditional logic supported natively by Google Forms.

### 6.4 [Security & Compliance] Token Refresh Resilience & Workspace-Scoped Authorization Control

Add automatic OAuth refresh-token rotation with explicit re-authorization health status badges in Settings, and restrict form deletion or sensitive HR survey response viewing via granular RBAC permissions.
