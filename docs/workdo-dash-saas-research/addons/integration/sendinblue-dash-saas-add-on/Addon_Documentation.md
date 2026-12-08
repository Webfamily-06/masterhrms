# Sendinblue — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/sendinblue-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Sendinblue – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Sendinblue integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/sendinblue-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Sendinblue |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 748 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Account, WhatsApp |
| **Detected UI Actions** | Send, Create, Filter, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup is a two-step process: first, the administrator generates an API Key inside Brevo (`brevo.com` > SMTP & API > API Keys) and saves it under System Settings > Sendinblue Settings; second, upon opening the Sendinblue sidebar module, they click Configuration and enter SMTP transport parameters (Mail Driver, Host, Port, Username, Password, Encryption, Mail From Address, Mail From Name). Once configured, teams organize audience structures via Manage Folders -> Manage Lists (filtering lists by folder) and populate Manage Contacts with multi-channel details (Email, SMS, WhatsApp, Job Title, External ID, List assignment). They design reusable branded templates under Email Templates (assigning Tags and Senders, toggling list/grid view), click Compose to send emails directly, and audit real-time message lifecycles (delivered, bounced, blocked, spam) across the Inbox, Sent, Block, Spam, and Trash views.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Save Brevo API Key in System Settings"] --> B["Configure SMTP Driver Host Port and Sender in Sendinblue"]
  B --> C["Organize Manage Folders and Manage Lists"]
  C --> D["Create Contacts with Email SMS WhatsApp and List Mapping"]
  B --> E["Author Reusable Tagged Email Templates"]
  E --> F["Compose and Dispatch Email via Brevo"]
  F --> G["Track Delivery Bounce Block and Spam Across 5 Inbox Folders"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Brevo API & SMTP Dual Configuration | Admin enters Brevo API Key in System Settings and saves Mail Driver/Host/Port/Username/Password/Encryption/From settings in Sendinblue Configuration | Authenticates Brevo REST v3 API calls for contacts/lists/templates/events while configuring the SMTP mailer transport for outbound dispatch | Synchronizes Brevo account folders, lists, contacts, templates, and email event logs into the Dash SaaS sidebar workspace |
| Email Composition & Sending | User clicks Compose, populates To, Subject, and Message, and clicks Send | Transmits message through configured Brevo SMTP/API pipeline and logs outbound tracking identifier | Moves message into the Sent section and streams subsequent Brevo delivery/bounce/spam events into the Events column |
| Template Authoring & Preview | User creates an Email Template (Name, Subject, Tag, Sender dropdown, Description) or toggles list/grid view | Calls Brevo SMTP Templates API to persist template record and refreshes Status and Last Modified metadata | Displays the template in list or grid mode with live View preview, Edit, and Delete controls |
| Folder, List & Multi-Channel Contact Sync | User creates a Folder, creates a List under that Folder, and adds a Contact with Email, SMS, WhatsApp, External ID, and List memberships | Executes Brevo Folders/Lists/Contacts REST API mutations maintaining hierarchical folder->list->contact associations | Updates Manage Folders, Manage Lists (filterable by folder), and Manage Contacts tables in sync with Brevo |
| Deliverability & Reputation Triage | User switches between Inbox, Sent, Block, Spam, and Trash tabs | Queries Brevo transactional email event logs categorized by delivery outcome | Surfaces sender, subject, and Events status indicators so teams catch hard bounces, spam complaints, or blocked addresses immediately |


### Documented Data Table Schemas
- **Columns:** Template Name, Subject, Tag, Sender, Status, and Last Modified date
- **Columns:** Name, Email, SMS, WhatsApp, and External ID
- **Columns:** List Name and Folder


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Sendinblue Add-On integrates your platform with Brevo (formerly Sendinblue), allowing users to compose and send emails, track delivery status, manage templates, and organize contacts, all in one place. Any emails sent or received are fully synchronized between your platform and Brevo for a seamless experience.

### How to Install the Add-On?

To Set Up the SendInBlue Add-On you can follow this link: Setup Add-On.

### How to use the SendInBlue Add-On?


#### Setting Up

- To use the Sendinblue Add-On, go to the System Settings page and find Sendinblue Settings. Enter the API Key generated from your Sendinblue/Brevo account.
- To generate the API Key, log in to your Brevo account at https://www.brevo.com/, navigate to the SMTP & API section, click on the API Keys tab, and generate a new key or copy an existing one. Paste it into the field provided.

- **UI Screenshot:** `sendinblue-dash1.webp` — Setting Up ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash1.webp))

#### Configuration Process

- After entering the API Key, find the Sendinblue Add-On in the sidebar. Inside, you will see multiple sections to manage your emails and contacts. Before anything else, you will need to complete the configuration process.
- Click on the Configuration button and add the necessary details: Mail Driver, Mail Host, Mail Port, Mail Username, Mail Password, Mail Encryption, Mail From Address, and Mail From Name. Once all details are filled in, save the configuration to activate the Add-On.

- **UI Screenshot:** `sendinblue-dash2.webp` — Configuration Process ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash2.webp))

#### Composing and Sending Emails

- Once the configuration is complete, users can start sending emails directly from the platform.
- Click the Compose button at the top to draft a new email. Fill in the recipient’s email address in the To field, add a Subject, and type your message in the Message field. Once done, click Send Email to deliver it.

- **UI Screenshot:** `sendinblue-dash3.webp` — Composing and Sending Emails ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash3.webp))

#### Managing the Inbox or Tracking Email Status

- Users can view and track all emails directly from the platform across five sections; Inbox, Sent, Block, Spam, and Trash. Each section displays key details, including Sender, Subject, Event Status, and Date/Time.
- The Events column helps track the status of each email:

#### Email Template

- To create a new template, click the “Create” button on the email templates page. Enter Template Name, Subject, Tag, select Sender from a dropdown, and Description. The description field comes with a rich text editor.
- The Manage Templates page displays all created templates in a table with columns for Template Name, Subject, Tag, Sender, Status, and Last Modified date. The Status column indicates whether a template is Active or Inactive at a glance. Templates can be filtered by status using the Filter option at the top.
- You can search for specific templates using the search bar. The page also allows you to toggle between list view and grid view.
- Available Actions: Use the View to preview a template, the Edit to update or modify an existing template, and the Delete to permanently remove it from the system.

- **UI Screenshot:** `sendinblue-dash4.webp` — Email Template ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash4.webp))

#### Manage Contacts

- To create a new contact, click the “Create” button on the Manage Contacts page. Fill in the First Name, Last Name, Email, Job Title, External ID, select Contact Lists from a dropdown, enter SMS and WhatsApp numbers, and LinkedIn profile URL. Click Create to save.
- The Manage Contacts page displays all contacts in a table with columns for Name, Email, SMS, WhatsApp, and External ID. You can search for specific contacts using the search bar. The page also allows you to toggle between list view and grid view.
- Available Actions: Use the View to preview contact details, the Edit to update or modify an existing contact, and the Delete to permanently remove a contact from the system.

- **UI Screenshot:** `sendinblue-dash5.webp` — Manage Contacts ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash5.webp))

#### Manage Folders

- To create a new folder, click the “Create” button on the Manage Folders page. Enter the Folder Name and click Create to save.
- The Manage Folders page displays all created folders in a table with the Folder Name column. You can search for specific folders using the search bar at the top.
- In the action column, you can use the Delete to permanently remove a folder from the system.

- **UI Screenshot:** `sendinblue-dash6.webp` — Manage Folders ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash6.webp))

#### Manage Lists

- To create a new list, click the “Create” button on the Manage Lists page. Enter the List Name and select a Folder from the dropdown. Click Create to save.
- The Manage Lists page displays all created lists in a table with columns for List Name and Folder. Lists can be filtered by folder using the Filter option at the top. You can search for specific lists using the search bar at the top.
- In the action column, you can use the Delete icon to permanently remove a list from the system.

- **UI Screenshot:** `sendinblue-dash7.webp` — Manage Lists ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** With 9 product screenshots and 7 documentation images, Sendinblue is a rich multi-page communication suite featuring a webmail-style 5-folder navigation shell (Inbox, Sent, Block, Spam, Trash), a dual list/grid Email Templates gallery, and dedicated Folder, List, and Contact tables exposing multi-channel columns (SMS, WhatsApp, External ID). Requiring users to configure BOTH a Brevo API Key in System Settings AND full 8-field SMTP credentials inside the module adds avoidable friction compared to pure Brevo REST v3 transactional sending.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting Up | `sendinblue-dash1.webp` | Setting Up | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash1.webp) |
| 2 | Configuration Process | `sendinblue-dash2.webp` | Configuration Process | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash2.webp) |
| 3 | Composing and Sending Emails | `sendinblue-dash3.webp` | Composing and Sending Emails | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash3.webp) |
| 4 | Email Template | `sendinblue-dash4.webp` | Email Template | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash4.webp) |
| 5 | Manage Contacts | `sendinblue-dash5.webp` | Manage Contacts | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash5.webp) |
| 6 | Manage Folders | `sendinblue-dash6.webp` | Manage Folders | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash6.webp) |
| 7 | Manage Lists | `sendinblue-dash7.webp` | Manage Lists | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/sendinblue-dash/sendinblue-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 March 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Sendinblue Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Sendinblue Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Unify Sending on Brevo REST API v3 and Eliminate Redundant 8-Field SMTP Setup

Brevo's `/v3/smtp/email` REST API uses the exact same API Key already stored in System Settings, supports native Template IDs + dynamic `params`, and avoids firewall-blocked SMTP ports (587/465). Drop mandatory SMTP credential entry and wire Brevo Webhooks for instant bounce/open/click/unsubscribe updates.

### 6.2 [UX & UI] Allow Selecting Saved Email Templates & Lists Directly Inside the Compose Screen

Currently Compose only describes manual To, Subject, and Message inputs, leaving Templates and Lists disconnected from bulk/campaign dispatch. Add a Template picker with live preview and a Target List/Campaign sender directly inside Compose, and rebrand UI labels from legacy 'Sendinblue' to 'Brevo'.

### 6.3 [Security & Compliance] Verify SPF/DKIM/DMARC Sender Domains and Enforce Double Opt-In / Unsubscribe Suppression

Surface Brevo authenticated domain status (SPF/DKIM health) inside Configuration so HR/sales emails do not land in Spam, and automatically block sending to addresses flagged in Brevo's Block/Spam suppression lists.

### 6.4 [Master HRMS Integration] Power Candidate Drip Campaigns, Offer Letters, and Employee Newsletter Analytics via Brevo

Sync Master HRMS Candidates and Employees into Brevo Lists automatically (using `External ID` = Employee/Candidate UUID) so HR can send branded onboarding sequences, benefits announcements, and policy updates while tracking exact read/delivery compliance per employee.
