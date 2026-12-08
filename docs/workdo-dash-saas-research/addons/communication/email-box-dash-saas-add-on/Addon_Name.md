# EMail Box — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | EMail Box |
| **Full Marketplace Title** | EMail Box – Dash SaaS Add-On |
| **SEO Positioning Headline** | Unified Email Inbox for Multiple Business Mail Accounts |
| **Slug / Product ID** | `email-box-dash-saas-add-on` (WP ID: `4363`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #18 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 195 sales · 4.7/5 (15 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 09 October 2023 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/email-box-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/email-box-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MailBox |
| **Captured Media Assets** | 6 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 608 Words |

---

## 2. Core Add-On Function

EMail Box embeds a unified IMAP/SMTP webmail client directly inside WorkDo Dash SaaS so employees can read, organize, compose, and reply to business emails without switching to external mail apps. Each user links their own mailbox (Gmail, Outlook, Yahoo, iCloud, or custom IMAP/SMTP server) and interacts with live-synced Inbox, Drafts, Sent, Spam, Trash, and Archive folders. By centralizing everyday correspondence inside the ERP workspace, it reduces tab-switching friction and establishes a foundation for contextual email workflows across company teams.

### Primary Roles & Actors
- **Company Employee / Staff Member**
- **HR Coordinator / Recruiter**
- **Account / Sales Representative**
- **Workspace Administrator**

### Key Functional Capabilities
- Quick Setup presets for Gmail, Outlook, Yahoo, iCloud, and Custom IMAP/SMTP servers that auto-populate host, port (e.g., 993), and SSL/TLS encryption fields
- Per-user email credential and sender identity configuration supporting App Passwords for 2FA-enabled accounts plus custom From Email and From Name display settings
- Real-time bidirectional IMAP synchronization mirroring Inbox, Sent, Drafts, Spam, Trash, and Archive folders with the upstream mail provider
- Built-in Compose dialog supporting To, CC, Subject, rich message body, and multi-file attachments delivered via configured SMTP
- Inline message triage actions including View full message, mark read/unread, star/unstar, move across folders, reply, forward, and delete to Trash

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup begins at the user level inside EMail Box configuration: the user selects a Quick Setup provider button (auto-filling IMAP host, port 993, and SSL/TLS encryption) or enters Custom server parameters, supplies their Email Address and Password/App Password with real-time validation, and defines Sender Information (From Email and optional From Name). During core operations, the module connects via IMAP to mirror Inbox, Sent, Drafts, Spam, Trash, and Archive folders; users click View to read threads, trigger dropdown actions (mark read, star, move folder, reply, forward, delete), or open Compose to draft messages with CC recipients and file attachments. Outgoing emails transmit through the user's configured SMTP server and sync back into the upstream Sent folder so folder state remains consistent across external email clients.

```mermaid
flowchart TD
  A["Select Quick Setup Provider or Custom Server"] --> B["Enter Email, App Password, IMAP/SMTP & Sender Info"]
  B --> C["Validate Credentials & Establish IMAP/SMTP Sync"]
  C --> D["Load Live Folders: Inbox, Sent, Drafts, Spam, Trash, Archive"]
  D --> E["Read, Star, Move, Reply, Forward or Delete Email"]
  D --> F["Compose Email with To, CC, Body & File Attachments"]
  F --> G["Dispatch via SMTP & Mirror Copy to Sent Folder"]
  E --> H["Sync Folder State Changes Back to Mail Server"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Quick Setup Provider Selection | User clicks Gmail, Outlook, Yahoo, iCloud, or Custom provider button in Email Configuration | Frontend preset resolver populates IMAP/SMTP host, default port (993), and SSL/TLS encryption dropdown while locking server fields for quick providers | Server settings auto-fill immediately and only Email Address, Password, and Sender fields remain active for user entry |
| Account Credential Validation | User enters Email Address and Password/App Password and submits configuration | Performs client/server email format validation and initiates an authenticated IMAP handshake against the configured host and port | Displays inline field validation errors on malformed addresses or failed handshakes, or persists encrypted account settings and unlocks the mailbox view |
| Live Folder Synchronization | User opens EMail Box or switches between Inbox, Sent, Drafts, Spam, Trash, and Archive | Executes live IMAP folder fetch querying message headers, flags (read/starred), and folder counts from the remote mail server | Renders the synchronized message list matching the remote mailbox structure with action icons and view toggles |
| Email Composition & Delivery | User fills To, CC, Subject, Content, attaches one or more files, and clicks Send | Packages MIME payload with uploaded attachments and relays the message through the user's configured SMTP server | Confirms dispatch via UI feedback, appends the sent message to the Sent folder, and mirrors it on the connected external email account |
| Message Triage & Folder Mutation | User clicks the action dropdown to mark as read, star, move folder, reply, forward, or delete an email | Sends corresponding IMAP flag/COPY/MOVE/EXPUNGE commands to the connected mail server for the selected message UID | Updates badge/row state in the workspace list immediately and reflects the folder or flag change on external mail clients |


---

## 5. Changelog & Version History

- **Published:** 09 October 2023 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in EMail Box Add-on : EMail Box Updated |
| `v5.6` | December 23rd 2024 | Updated | Add-on : EMail Box Updated |
| `v2.9` | October 12th 2023 | Added | Add-on : Email Box Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Replace Stored IMAP Passwords with OAuth 2.0 XOAUTH2**
   Deprecate raw password and static App Password storage for Gmail, Outlook, and iCloud by implementing OAuth 2.0 token flows (XOAUTH2) with KMS-encrypted refresh tokens and automatic revocation detection, preventing credential-stuffing exposure if the database is compromised.

2. **[Architecture & API] Background IMAP IDLE Sync Worker & Local Indexed Cache**
   Move blocking live IMAP requests off synchronous HTTP page loads into a queued background sync engine with Redis/database header caching and full-text search indexing so large mailboxes (10,000+ messages) load in sub-200ms without PHP timeout failures.

3. **[Master HRMS Integration] Contextual Entity Linking to Candidates, Employees & HR Tickets**
   Add automatic sender-email resolution against Master HRMS employee and applicant records so recruiters and HR admins can click one button to log an email thread directly onto a Candidate Timeline, Onboarding Case, or Employee Grievance file.

4. **[UX & UI] Threaded Conversations, HTML Signatures & Draft Auto-Save**
   Upgrade the flat message table into collapsible RFC-5322 In-Reply-To conversation threads, introduce per-user rich-text email signatures, and add 10-second debounced auto-saving to the Drafts folder to prevent lost correspondence.

5. **[Workflow & Automation] Shared HR Mailbox Routing & SLA Tagging**
   Support team-shared mailboxes (e.g., hr@company.com, careers@company.com) with round-robin assignment, internal collision detection (who is replying), and automated routing rules to convert inbound emails into HR Helpdesk requests.
