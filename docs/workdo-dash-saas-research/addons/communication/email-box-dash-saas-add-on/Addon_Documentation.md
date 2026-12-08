# EMail Box — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/email-box-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Email Box – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage emails, inboxes, and communications in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/email-box-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MailBox |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 608 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Send, View |

---

## 2. End-to-End Functional Flow Explanation

Setup begins at the user level inside EMail Box configuration: the user selects a Quick Setup provider button (auto-filling IMAP host, port 993, and SSL/TLS encryption) or enters Custom server parameters, supplies their Email Address and Password/App Password with real-time validation, and defines Sender Information (From Email and optional From Name). During core operations, the module connects via IMAP to mirror Inbox, Sent, Drafts, Spam, Trash, and Archive folders; users click View to read threads, trigger dropdown actions (mark read, star, move folder, reply, forward, delete), or open Compose to draft messages with CC recipients and file attachments. Outgoing emails transmit through the user's configured SMTP server and sync back into the upstream Sent folder so folder state remains consistent across external email clients.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Quick Setup Provider Selection | User clicks Gmail, Outlook, Yahoo, iCloud, or Custom provider button in Email Configuration | Frontend preset resolver populates IMAP/SMTP host, default port (993), and SSL/TLS encryption dropdown while locking server fields for quick providers | Server settings auto-fill immediately and only Email Address, Password, and Sender fields remain active for user entry |
| Account Credential Validation | User enters Email Address and Password/App Password and submits configuration | Performs client/server email format validation and initiates an authenticated IMAP handshake against the configured host and port | Displays inline field validation errors on malformed addresses or failed handshakes, or persists encrypted account settings and unlocks the mailbox view |
| Live Folder Synchronization | User opens EMail Box or switches between Inbox, Sent, Drafts, Spam, Trash, and Archive | Executes live IMAP folder fetch querying message headers, flags (read/starred), and folder counts from the remote mail server | Renders the synchronized message list matching the remote mailbox structure with action icons and view toggles |
| Email Composition & Delivery | User fills To, CC, Subject, Content, attaches one or more files, and clicks Send | Packages MIME payload with uploaded attachments and relays the message through the user's configured SMTP server | Confirms dispatch via UI feedback, appends the sent message to the Sent folder, and mirrors it on the connected external email account |
| Message Triage & Folder Mutation | User clicks the action dropdown to mark as read, star, move folder, reply, forward, or delete an email | Sends corresponding IMAP flag/COPY/MOVE/EXPUNGE commands to the connected mail server for the selected message UID | Updates badge/row state in the workspace list immediately and reflects the folder or flag change on external mail clients |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Email Box Add-On is a powerful email management Add-On that gives you real-time access and control over your email accounts directly from within your system. This Add-On connects via IMAP and supports live sync with your SMTP server, allowing seamless management of your email folders and communication without needing to switch platforms. You can access all email folders including Inbox, Sent, Drafts, Spam, Trash, and Archive, compose and send emails, attach multiple files, and perform actions like star, mark unread, and move folders that sync with your actual email provider.

### How to Install the Add-On?

To Set Up the EmailBox Add-On, you can follow this link: Setup Add-On.

### How to Use The EmailBox Add-On?


#### Configure Your Email Account

- Each user must connect their own email account using correct IMAP settings. You will need your Email Address, Email Password or App Password which is recommended for Gmail if 2FA is enabled, IMAP Host such as imap.gmail.com, and IMAP Port which is usually 993 for SSL connections.
- You can refer to the credential finding guide at https://workdo.io/documents/finding-email-credentials-for-the-emailbox-module-in-dash-saas/ for detailed instructions on obtaining these settings.

#### Add Your Email Configuration


##### 1. Quick Setup Section

- Provider Buttons:
- Gmail, Outlook, Yahoo, iCloud, Custom
- Selecting a provider auto-fills server settings
- Only email and password fields remain editable for quick providers
- Custom option allows manual configuration of all fields

##### 2. Account Information Section

- Form Fields:
- Email Address: Required, validated email format
- Password: Required, with show/hide toggle button
- Real-time validation with error messages

##### 3. Server Settings Section

- IMAP Configuration
- IMAP Host: Server hostname (auto-filled from quick setup)
- IMAP Port: Port number (typically 993)
- Encryption: SSL/TLS dropdown selection
- SMTP Configuration:
- SMTP Port: Outgoing mail port (typically 587)
- Mail Driver: SMTP, Sendmail, Mailgun, SES, Postmark, Log, or Custom input

##### 4. Sender Information Section

- Display Settings:
- From Email Address: Required, for outgoing messages
- From Name: Optional display name for sent emails

- **UI Screenshot:** `email-box-dash1.webp` — emailbox ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash1.webp))

#### Composing an Email

- To send a new email, click the “Compose” in the Email Box Add-On. Fill in the To field by entering the recipient’s email address. Add CC recipients if needed by entering secondary recipient email addresses.
- Enter your email subject in the Subject field. Type your message content in the Content field. Upload one or more files using the Attachments option if you need to include documents or images.
- Once you have completed all fields, click “Send” to deliver your email. Your email will be sent using your configured SMTP server and automatically saved in the Sent folder.

- **UI Screenshot:** `email-box-dash2.webp` — emailbox ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash2.webp))

#### Access and Manage Folders

- The Email Box Add-On automatically syncs and organizes your emails into different folders that mirror your actual email account. The Inbox folder contains all received emails. The Starred folder shows emails you have marked as important.

- **UI Screenshot:** `email-box-dash3.webp` — emailbox ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash3.webp))

- The Sent folder displays emails you have sent from the system. The Drafts folder stores emails you have saved but not yet sent. The Spam folder contains emails marked as junk or unwanted. The Trash folder holds deleted emails. The Archive folder stores archived messages.
- All folder actions you perform in the system reflect live changes on your connected email account, ensuring your email management stays synchronized across platforms.
- You can click the first icon to open a dropdown menu with various email management options. Use the View icon to open and read the selected email content. You can mark emails as read or unread to manage your email status. Star or unstar important emails for easy identification.
- Move emails to different folders for better organization, delete emails to move them to trash, and use reply or forward functions for standard email interactions. All these actions sync with your actual email provider to maintain consistency across platforms.

- **UI Screenshot:** `email-box-dash4.webp` — emailbox ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash4.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 6 product screenshots and 4 documentation screenshots (with recent v8.5 responsive UI and RTL improvements), the interface splits into a guided 4-part Configuration wizard (Quick Setup provider buttons, Account Information with password show/hide toggle, IMAP Server Settings, and Sender Information) and a classic two-pane webmail workspace. The main view presents a left folder navigation rail (Inbox, Drafts, Sent, Spam, Trash, Archive), a top Compose button, a tabular message list with quick action dropdown and View icons, and a compose modal/panel supporting multi-file attachments.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | 4. Sender Information Section | `email-box-dash1.webp` | emailbox | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash1.webp) |
| 2 | Composing an Email | `email-box-dash2.webp` | emailbox | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash2.webp) |
| 3 | Access and Manage Folders | `email-box-dash3.webp` | emailbox | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash3.webp) |
| 4 | Access and Manage Folders | `email-box-dash4.webp` | emailbox | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/email-box-dash/email-box-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 October 2023 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in EMail Box Add-on : EMail Box Updated
- **v5.6** (December 23rd 2024) [Updated]: Add-on : EMail Box Updated
- **v2.9** (October 12th 2023) [Added]: Add-on : Email Box Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Replace Stored IMAP Passwords with OAuth 2.0 XOAUTH2

Deprecate raw password and static App Password storage for Gmail, Outlook, and iCloud by implementing OAuth 2.0 token flows (XOAUTH2) with KMS-encrypted refresh tokens and automatic revocation detection, preventing credential-stuffing exposure if the database is compromised.

### 6.2 [Architecture & API] Background IMAP IDLE Sync Worker & Local Indexed Cache

Move blocking live IMAP requests off synchronous HTTP page loads into a queued background sync engine with Redis/database header caching and full-text search indexing so large mailboxes (10,000+ messages) load in sub-200ms without PHP timeout failures.

### 6.3 [Master HRMS Integration] Contextual Entity Linking to Candidates, Employees & HR Tickets

Add automatic sender-email resolution against Master HRMS employee and applicant records so recruiters and HR admins can click one button to log an email thread directly onto a Candidate Timeline, Onboarding Case, or Employee Grievance file.

### 6.4 [UX & UI] Threaded Conversations, HTML Signatures & Draft Auto-Save

Upgrade the flat message table into collapsible RFC-5322 In-Reply-To conversation threads, introduce per-user rich-text email signatures, and add 10-second debounced auto-saving to the Drafts folder to prevent lost correspondence.

### 6.5 [Workflow & Automation] Shared HR Mailbox Routing & SLA Tagging

Support team-shared mailboxes (e.g., hr@company.com, careers@company.com) with round-robin assignment, internal collision detection (who is replying), and automated routing rules to convert inbound emails into HR Helpdesk requests.
