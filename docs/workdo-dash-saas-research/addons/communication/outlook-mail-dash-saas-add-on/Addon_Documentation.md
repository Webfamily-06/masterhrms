# Outlook Mail — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/outlook-mail-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Outlook Mail – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Outlook Mail integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/outlook-mail-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OutlookMail |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 555 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Send, Generate |

---

## 2. End-to-End Functional Flow Explanation

Setup requires an administrator to register an application in the Microsoft Azure Portal, configure the Outlook Mail Redirect URL copied from Dash SaaS, and enter the resulting Outlook Client ID, Outlook Secret ID, and Tenant ID inside the Outlook Mail Configuration panel. Once authenticated via Microsoft OAuth, the add-on fetches messages from six Outlook folders (Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive) via Microsoft Graph API. Users browse threaded conversations, click View to inspect full HTML content and attachments, perform inline triage (Mark as Read, Flag/Unflag, Move folder, Delete, Quick Reply), or click Compose to author HTML emails with multiple file attachments and either Send immediately or save to Drafts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register App in Azure Portal & Add Redirect URL"] --> B["Save Outlook Client ID, Secret ID & Tenant ID in Config"]
  B --> C["Complete Microsoft OAuth Consent & Acquire Graph Token"]
  C --> D["Fetch Six Folders: Inbox, Junk, Drafts, Sent, Deleted, Archive"]
  D --> E["Open Threaded Conversation or Click View for Full Details"]
  E --> F["Mark Read, Flag/Unflag, Move Folder, Quick Reply or Delete"]
  D --> G["Click Compose: Fill To, CC, Subject, HTML Body & Attachments"]
  G --> H["Send via Microsoft Graph API or Save to Drafts"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Azure Credential & OAuth Handshake | Admin enters Outlook Client ID, Secret ID, and Tenant ID and initiates account connection | Redirects to Microsoft Entra ID authorization endpoint for the configured Tenant ID and exchanges authorization code for Graph Mail access/refresh tokens | Confirms Outlook account connection and unlocks the six-folder workspace interface |
| Multi-Folder Fetch | User selects Inbox, Junk Email, Drafts, Sent Items, Deleted Items, or Archive | Calls Microsoft Graph /me/mailFolders/{folder}/messages endpoint preserving folder structure and conversationId threading | Displays organized message threads showing sender, subject, read/flag indicators, and action controls |
| Full Email & Attachment Inspection | User clicks View on a message row or expands a conversation thread | Retrieves full HTML body, recipient headers, and attachment metadata from Microsoft Graph | Renders the complete formatted email thread with downloadable attachments and inline Quick Reply/Flag actions |
| HTML Email Send or Draft Persistence | User composes an HTML email with CC and multiple attachments and clicks Send or Save as Draft | Constructs Microsoft Graph message payload with base64/upload-session file attachments and calls /sendMail or creates a draft message | Delivers the email (moving a copy to Sent Items) or persists it in Drafts with immediate status notification |
| Inline Message State Mutation | User clicks Mark as Read, Flag/Unflag, Move to Folder, or Delete on a specific message | Issues Graph PATCH (isRead, flag), POST /move, or DELETE requests against the targeted message ID | Updates read styling, flag icon, or removes the email from the current folder view while staying synced with Outlook desktop/web |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Outlook Mail is a comprehensive email management software that allows you to sync and manage your Microsoft Outlook emails directly within the system. This module provides full access to your Outlook account, enabling you to read, organise, compose, and manage emails from various folders, including Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive. The software supports all standard email operations such as marking emails as read, flagging, moving between folders, and composing new messages with attachments.

### How To Install The Add-On?

To Set Up the Outlook Mail Add-On, you can follow this link: Setup Add-On.

### How To Use Outlook Mail Add-On?


#### Outlook Mail Configuration

- To set up Outlook Mail integration, navigate to Outlook Mail in the Configuration section. Enter your Outlook Client ID, Outlook Secret ID and Tenant ID in the respective fields.
- Make sure to add the Outlook Mail Redirect URL to your Azure portal Register Application before proceeding.
- To generate the credentials, you can follow these steps:
  - Register Application in Azure
  -   - Log in to Azure Portal
  -   - Go to Microsoft Entra ID → App registrations
  -   - Click + New Registration
  -   - Fill in:
  -   -   - Name: e.g., Outlook Mail Integration
  -   -   - Under Supported account types – select: Accounts in any organizational directory (Any Microsoft Entra ID tenant – Multitenant) and personal Microsoft accounts (e.g., Skype, Xbox)
  -   -   - Redirect URI: Paste the one from your system
  -   - Click Register
  -   - Go to Certificates & Secrets → + New client secret
  -   -   - Set description and expiration
  -   -   - Copy the Secret Value (you won’t see it again!)
  -   - Copy the Application (client) ID from the overview page
  - Add Required API Permissions
  -   - Navigate to your registered app → API permissions → + Add a permission → Select Microsoft Graph → Delegated permissions, and then add:
  -   -   - Mail.Read – Read user’s mail
  -   -   - Mail.ReadWrite – Read and write access to mail
  -   -   - Mail.Send – Send mail as user
  -   -   - offline_access – Maintain access to data when the user is not online
  -   -   - User.Read – Sign in and read user profile
  -   - After adding, click “Grant admin consent” for your organisation.
- After saving the credentials successfully, click the “Generate Token” button to sync with your Outlook account and establish the connection.

- **UI Screenshot:** `outlook-mail-dash1.webp` — outlook mail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash1.webp))

#### Email Folder Access

- Once your account is connected, you can access emails from six different Outlook folders: Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive.
- The system will fetch emails from these folders and display them in an organised manner.
- For each email, you can perform several actions, including mark as Read, Mark as Flag/Unflag, move to another folder, delete mail, and view full email details.
- Click the “view” button to view complete email information, including sender/receiver, subject, content, and attachments.

- **UI Screenshot:** `outlook-mail-dash2.webp` — outlook mail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash2.webp))

#### Compose New Email

- To create a new email, click the “Compose” button to open the email composition form. Fill in the required fields, including To, CC, Subject, and Content. The Content field supports HTML formatting for rich text emails.
- You can attach multiple files using the Attachments feature. Once you have completed composing your email, you can either send it immediately or save it as a draft for later use.

- **UI Screenshot:** `outlook-mail-dash3.webp` — outlook mail ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 3 documentation screenshots (launched in v6.5), the layout pairs an Azure Configuration screen (Client ID, Secret ID, Tenant ID, Redirect URL) with a clean Microsoft-inspired webmail UI featuring a 6-folder navigation list, threaded message rows with Read/Flag/Move/Delete/View controls, and a rich HTML Compose modal with multi-file attachment uploader.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Outlook Mail Configuration | `outlook-mail-dash1.webp` | outlook mail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash1.webp) |
| 2 | Email Folder Access | `outlook-mail-dash2.webp` | outlook mail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash2.webp) |
| 3 | Compose New Email | `outlook-mail-dash3.webp` | outlook mail | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/outlook-mail-dash/outlook-mail-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 07 July 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.5** (July 14th 2025) [Added]: Add-on : Outlook Mail Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Sanitize Inbound HTML Bodies & Enforce Per-User Delegated OAuth

Render inbound Outlook HTML emails inside a strict DOMPurify-sanitized sandboxed iframe with remote tracking-pixel blocking (preventing XSS and email open leaks), and support per-user delegated Graph tokens alongside tenant-level Azure app credentials.

### 6.2 [Architecture & API] Microsoft Graph Delta Queries & Large Attachment Upload Sessions

Adopt Microsoft Graph delta query sync (/messages/delta) with webhook change notifications instead of full folder polling, and implement Graph createUploadSession for attachments exceeding 3 MB (where inline JSON attachment POST fails).

### 6.3 [Master HRMS Integration] Auto-Log HR Offer & Candidate Threads with Calendar Free/Busy Lookup

Link Outlook Mail threads directly to Master HRMS employee/candidate profiles and combine Mail scopes with Microsoft Graph Calendar availability so HR recruiters can insert available interview slots directly while replying to candidates.

### 6.4 [UX & UI] Support Custom Outlook Subfolders, BCC, Search & Focused Inbox

Expand beyond the six hardcoded default folders to dynamically load user-created custom Outlook folders, add BCC and inline image support to the Compose editor, and expose Graph $search filtering across subject, sender, and attachment names.
