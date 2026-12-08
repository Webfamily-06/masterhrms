# OneNote — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/onenote-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | OneNote – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage OneNote integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/onenote-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OneNote |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 751 words |
| **Embedded Workflow Screenshots** | 1 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Save Changes, Create, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the Azure Portal (`Azure Active Directory` > App registrations > New registration), where the admin registers an app, copies the Redirect URI displayed in WorkDo Settings (using its Copy button), generates a Client Secret under Certificates & secrets, and adds Microsoft Graph OneNote API permissions. Returning to WorkDo Settings > OneNote, the admin enables the OneNote Integration toggle, enters Client ID, Client Secret, and Email, follows the inline Setup Instructions pane, and authorizes to verify a connected Authentication Status. During daily operations, users navigate to OneNote in the sidebar, create new Notebooks by title, click the Create Section action directly from a notebook row, drill into the Sections list, and add structured Pages within any section—all synced live through the Microsoft Graph OneNote API.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register App in Azure AD and Add Graph OneNote Permissions"] --> B["Copy WorkDo Redirect URI into Azure App Registration"]
  B --> C["Save Client ID Secret Email and Toggle Enable in Settings"]
  C --> D["Authenticate via Microsoft OAuth and Verify Status"]
  D --> E["Open Sidebar OneNote and Create Notebook"]
  E --> F["Add Sections from Notebook Row Action"]
  F --> G["Create and Sync Pages Inside Sections via Graph API"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Azure OAuth Settings & Status Check | Admin enables OneNote toggle, saves Client ID, Client Secret, and Email, and completes Microsoft sign-in | Exchanges authorization code at Azure AD token endpoint for Microsoft Graph access/refresh tokens | Updates the right-hand Authentication Status panel to connected and unlocks Microsoft Graph OneNote calls |
| Notebook Creation | User opens OneNote > Notebooks, clicks Create, enters a Notebook Title, and submits | Sends `POST /me/onenote/notebooks` to Microsoft Graph API with authenticated Bearer token | Creates the cloud notebook in Microsoft OneNote and appends it to the Notebooks table with an inline Create Section action |
| Section Creation from Notebook Row | User clicks Create Section in a notebook's Action column and submits a section title | Calls `POST /me/onenote/notebooks/{id}/sections` via Microsoft Graph API | Adds the new section under the parent notebook and surfaces it on the Sections listing page |
| Page Authoring inside Section | User opens the Sections list and creates a new Page within a chosen section | Submits HTML page content payload to `POST /me/onenote/sections/{id}/pages` on Microsoft Graph | Synchronizes the page immediately to the user's Microsoft OneNote notebook across web, desktop, and mobile clients |


### Documented Data Table Schemas
- **Columns:** pages


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

This Add-On integrates seamlessly with Microsoft OneNote, enabling users to create and manage multiple notebooks within the platform. It helps organize personal notes and collaborative documents efficiently, ensuring structured information storage. With real-time synchronization, updates are instantly reflected across devices. The integration enhances accessibility, allowing users to stay productive anywhere.

### How to Install the Add-On?

To Set Up the OneNote Add-On you can follow this link: Setup Add-On.

### How to use the OneNote Add-On?


#### General setting

- In the Settings, you can configure OneNote integration settings to allow notes to be stored in OneNote. First, you will see the Enable OneNote Integration toggle to turn the integration on or off.
- Below the toggle, a note instructs you to add the displayed URL in the “Redirect URIs” Section while creating app registration, with a Copy button to quickly copy the redirect URL. Then enter the Client ID, Client Secret, and Email
- On the right side, the Setup Instructions section provides a step-by-step guide for configuring the integration.
- Below the setup instructions, the Authentication Status section displays the current connection status.
- Click the Save Changes button at the top right to save your OneNote integration settings.

- **UI Screenshot:** `onenote-dash1.webp` — OneNote Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onenote-dash/onenote-dash1.webp))

#### Notebook

- Once you do that, go to the sidebar and search for the OneNote.
- First of all, you can add new notebooks here, just go to the notebooks page, click on the create button, and enter the title of the notebook.
- Once you do this, you can also create new sections from the notebooks page with the help of the “Create” button given in the action column.
- Then comes the page for sections from where you can see the list of sections you have added from the notebooks page. You can add new pages in that particular section with the help of the “Create” button given in the action column.
- At last, there comes the column for pages. Here you can view the list of pages that you have added in the sections. You can move that page to OneNote by clicking on the button given in the action column, and edit or delete the pages from the action column.
- So, this is how you can have access and use the OneNote Add-On easily, but first you will need to generate credentials, so following are the steps with the help of which you can generate the credentials of OneNote.
- Once you add the credentials of OneNote in Dash, the notebooks, pages, and sections created in OneNote will be visible in the portal.

- **UI Screenshot:** `onenote-dash1.webp` — OneNote Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onenote-dash/onenote-dash1.webp))

- **UI Screenshot:** `onenote-dash1.webp` — OneNote Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onenote-dash/onenote-dash1.webp))

- **UI Screenshot:** `onenote-dash1.webp` — OneNote Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onenote-dash/onenote-dash1.webp))

### How to Generate the API Credentials:


#### 1. Register your Application in Azure AD:

Purpose: This step is crucial for creating an application that can access OneNote’s resources.

Process:

- Navigate to the Azure Active Directory portal (search for “Azure Active Directory” in the Azure portal).
- Click on “App registrations.”
- Click on “New registration.”
- Provide a name for your application.
- Choose the account type (e.g., “Personal Microsoft accounts only”).
- Set the redirect URI (e.g., “Web” and a URL where your application will receive the authentication response).
- Click “Register.”
- Note down the Application (client) ID and Directory (tenant) ID: as you will need them later.

#### 2. Obtain Client ID and Secret:

Client ID: This is the unique identifier for your application, obtained during the registration process.

Client Secret: This is a secret key that your application uses to authenticate with Azure AD.

- Go back to the app registration in the Azure portal.
- Click on “Certificates & secrets.”
- Click on “New client secret.”
- Provide a description for the secret.
- Choose an expiration period.
- Click “Add.”
- Note down the value of the client secret immediately, as it will not be displayed again.

#### 3. Choose OneNote Permissions:

Purpose: Determine which OneNote resources your application needs access to.

Process:

- Go back to the app registration in the Azure portal.
- Click on “API permissions.”
- Click on “Add a permission.”
- Select “Microsoft Graph.”
- Choose “Delegated permissions” (if your application will be acting on behalf of a user) or “Application permissions” (if your application will be acting on its own behalf).
- Select the specific OneNote permissions your application needs (e.g., “User.Read”, “Notes.Read”).
- Click “Add permissions.”
- Note: You might need to obtain administrator consent for certain permissions.

#### 4. Sign Users In and Get an Access Token:

Purpose: Authenticate users and obtain an access token that allows your application to access OneNote on their behalf.

Process:

- Use the client ID and client secret to obtain an access token from the Azure AD token endpoint.
- Use the access token to make API calls to the OneNote Graph API.


---

## 4. Visual Flow & Documentation Screenshot Inventory (1 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated with 6 product images and 1 documentation image, OneNote features a thoughtful split-column Settings screen (left: Enable toggle, Redirect URI copy helper, credentials form; right: embedded Setup Instructions card stacked above an Authentication Status indicator), paired with a simple hierarchical sidebar view (Notebooks -> Sections -> Pages). Note that the doc has only 1 guide screenshot and omits details on rich-text page editing, page deletion/search, or Tenant ID configuration (needed for single-tenant Entra ID apps).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | General setting | `onenote-dash1.webp` | OneNote Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/onenote-dash/onenote-dash1.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : OneNote Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Add Entra ID Tenant ID Support, Automatic Refresh-Token Rotation, and SharePoint Group Notebooks

Enterprise Microsoft 365 tenants frequently block multi-tenant `/common` OAuth apps, and `/me/onenote` only accesses personal OneDrive notebooks rather than shared team notebooks. Add an optional Tenant ID field, automated background refresh-token rotation, and Microsoft Graph `/groups/{id}/onenote` support for shared departmental notebooks.

### 6.2 [UX & UI] Embed Rich WYSIWYG HTML Page Editor, Full-Text Page Search, and Deep-Link to Native OneNote

OneNote Graph API renders and accepts structured HTML pages. Provide a clean rich-text editor (headings, checklists, embedded tables/images), cross-notebook search, and an 'Open in OneNote' deep-link (`onenoteWebUrl`) for heavy ink/canvas editing.

### 6.3 [Security & Compliance] Warn on Azure Client Secret Expiration and Enforce Per-User Delegated Auth

Azure Entra ID Client Secrets expire (typically 6–24 months) and silently break integrations if unmonitored. Store secret expiry metadata to alert admins 30 days ahead, and enforce per-user OAuth delegation so private HR notes in one user's OneNote are never exposed to workspace peers.

### 6.4 [Master HRMS Integration] Auto-Provision OneNote Interview Rubrics, 1-on-1 Coaching Logs, and Employee Onboarding Binders

In Master HRMS, link OneNote notebooks directly to 1-on-1 manager-employee review cycles and recruitment panels—automatically creating a structured Section per Employee or Candidate populated with standardized interview scorecards or OKR meeting templates.
