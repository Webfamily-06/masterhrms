# Outlook Mail — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Outlook Mail |
| **Full Marketplace Title** | Outlook Mail – Dash SaaS Add-On |
| **SEO Positioning Headline** | Outlook Mail Integration for Business Email Management |
| **Slug / Product ID** | `outlook-mail-dash-saas-add-on` (WP ID: `24528`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #223 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 12 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 07 July 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/outlook-mail-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/outlook-mail-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OutlookMail |
| **Captured Media Assets** | 7 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 555 Words |

---

## 2. Core Add-On Function

Outlook Mail integrates Microsoft Outlook directly into WorkDo Dash SaaS using Microsoft Azure (Entra ID) OAuth authentication, eliminating password-based IMAP setup for Microsoft 365 organizations. Users access all six standard Outlook folders—Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive—compose rich HTML emails with multiple attachments, and manage threaded conversations directly inside the ERP dashboard. It provides Microsoft-centric teams with enterprise-grade email productivity tightly aligned to their Azure tenant identity.

### Primary Roles & Actors
- **Microsoft 365 Enterprise Employee**
- **HR Manager / Recruiter**
- **Workspace / IT Administrator (Azure Portal)**
- **Sales & Account Executive**

### Key Functional Capabilities
- Azure Portal App Registration integration configured via Outlook Client ID, Outlook Secret ID, Tenant ID, and Azure Redirect URL
- Real-time synchronization across six native Outlook folders: Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive preserving original folder hierarchy
- Rich HTML email composer supporting To, CC, Subject, formatted HTML body, multi-file attachments, immediate Send, and Save as Draft actions
- Threaded conversation viewer grouping related messages with per-message quick replies and full detail inspection (sender, receiver, subject, body, attachments)
- Interactive message state controls including Mark as Read, Flag/Unflag individual messages within conversations, Move to another folder, and Delete mail

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup requires an administrator to register an application in the Microsoft Azure Portal, configure the Outlook Mail Redirect URL copied from Dash SaaS, and enter the resulting Outlook Client ID, Outlook Secret ID, and Tenant ID inside the Outlook Mail Configuration panel. Once authenticated via Microsoft OAuth, the add-on fetches messages from six Outlook folders (Inbox, Junk Email, Drafts, Sent Items, Deleted Items, and Archive) via Microsoft Graph API. Users browse threaded conversations, click View to inspect full HTML content and attachments, perform inline triage (Mark as Read, Flag/Unflag, Move folder, Delete, Quick Reply), or click Compose to author HTML emails with multiple file attachments and either Send immediately or save to Drafts.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Azure Credential & OAuth Handshake | Admin enters Outlook Client ID, Secret ID, and Tenant ID and initiates account connection | Redirects to Microsoft Entra ID authorization endpoint for the configured Tenant ID and exchanges authorization code for Graph Mail access/refresh tokens | Confirms Outlook account connection and unlocks the six-folder workspace interface |
| Multi-Folder Fetch | User selects Inbox, Junk Email, Drafts, Sent Items, Deleted Items, or Archive | Calls Microsoft Graph /me/mailFolders/{folder}/messages endpoint preserving folder structure and conversationId threading | Displays organized message threads showing sender, subject, read/flag indicators, and action controls |
| Full Email & Attachment Inspection | User clicks View on a message row or expands a conversation thread | Retrieves full HTML body, recipient headers, and attachment metadata from Microsoft Graph | Renders the complete formatted email thread with downloadable attachments and inline Quick Reply/Flag actions |
| HTML Email Send or Draft Persistence | User composes an HTML email with CC and multiple attachments and clicks Send or Save as Draft | Constructs Microsoft Graph message payload with base64/upload-session file attachments and calls /sendMail or creates a draft message | Delivers the email (moving a copy to Sent Items) or persists it in Drafts with immediate status notification |
| Inline Message State Mutation | User clicks Mark as Read, Flag/Unflag, Move to Folder, or Delete on a specific message | Issues Graph PATCH (isRead, flag), POST /move, or DELETE requests against the targeted message ID | Updates read styling, flag icon, or removes the email from the current folder view while staying synced with Outlook desktop/web |


---

## 5. Changelog & Version History

- **Published:** 07 July 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.5` | July 14th 2025 | Added | Add-on : Outlook Mail Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Sanitize Inbound HTML Bodies & Enforce Per-User Delegated OAuth**
   Render inbound Outlook HTML emails inside a strict DOMPurify-sanitized sandboxed iframe with remote tracking-pixel blocking (preventing XSS and email open leaks), and support per-user delegated Graph tokens alongside tenant-level Azure app credentials.

2. **[Architecture & API] Microsoft Graph Delta Queries & Large Attachment Upload Sessions**
   Adopt Microsoft Graph delta query sync (/messages/delta) with webhook change notifications instead of full folder polling, and implement Graph createUploadSession for attachments exceeding 3 MB (where inline JSON attachment POST fails).

3. **[Master HRMS Integration] Auto-Log HR Offer & Candidate Threads with Calendar Free/Busy Lookup**
   Link Outlook Mail threads directly to Master HRMS employee/candidate profiles and combine Mail scopes with Microsoft Graph Calendar availability so HR recruiters can insert available interview slots directly while replying to candidates.

4. **[UX & UI] Support Custom Outlook Subfolders, BCC, Search & Focused Inbox**
   Expand beyond the six hardcoded default folders to dynamically load user-created custom Outlook folders, add BCC and inline image support to the Compose editor, and expose Graph $search filtering across subject, sender, and attachment names.
