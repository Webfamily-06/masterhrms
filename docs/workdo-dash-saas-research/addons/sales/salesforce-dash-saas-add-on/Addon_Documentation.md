# SalesForce — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/salesforce-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Salesforce – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync customers, leads, and data with Salesforce in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/salesforce-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SalesForce |
| **Documented Sections** | 11 |
| **Documentation Word Count** | 1125 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Account, CRM, Lead |
| **Detected UI Actions** | Save Changes, Create, Edit, Delete, Search, View, Download |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings -> Salesforce Settings where administrators copy the pre-displayed Callback URL into their Salesforce Connected App, toggle on Enable Salesforce Integration, and save the Connected App Consumer Key and Consumer Secret to authorize OAuth access. Once connected, the SalesForce menu appears in the left sidebar exposing seven operational workspaces: Manage Accounts, Manage Contacts, Manage Opportunities, Manage Leads, Managing Cases, Manage Tasks, and Manage Files. Teams can search synced Salesforce records by name/subject/case number, click View to inspect detailed metadata, create new records (e.g., logging a Case linked to an Account/Contact, assigning a Task with WhoId, or uploading an Account-linked File), and edit or delete outdated entries—pushing changes directly against the connected Salesforce org.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Copy Callback URL to Salesforce Connected App"] --> B["Enter Consumer Key, Secret and Enable Integration"]
  B --> C["Authenticate OAuth and Mount SalesForce Sidebar"]
  C --> D{"Select Synced CRM Object"}
  D -->|"Commercial"| E["Manage Accounts, Contacts, Leads and Opportunities"]
  D -->|"Service and Ops"| F["Manage Cases, Tasks WhoId and Linked Files"]
  E --> G["Search, View, Create, Edit, or Delete via Salesforce API"]
  F --> G
  G --> H["Reflect Live Updates in Connected Salesforce Org"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Connected App OAuth Handshake | Admin enables Salesforce Integration and saves Consumer Key and Consumer Secret matching the Callback URL | Executes Salesforce OAuth flow, validates Connected App scopes, and stores session/refresh tokens for the tenant | Activates the seven-object SalesForce sidebar menu and begins pulling live CRM records |
| CRM Entity CRUD Synchronization | User submits Create, Edit, or Delete on Accounts, Contacts, Opportunities, Leads, Cases, or Tasks | Dispatches REST sObject API calls to Salesforce enforcing relational IDs such as AccountId and Contact WhoId | Updates both Salesforce and the local Dash SaaS table immediately with confirmation feedback |
| Relational Lookup Population | User opens Create Case, Create Task, or Upload File modal | Loads synced Salesforce Account and Contact (WhoId) picklists and Salesforce Status/Priority/Stage metadata | Populates dropdown selectors dynamically so new child records link cleanly to parent Salesforce objects |
| File Attachment Upload & Download | User uploads a file linked to an Account or clicks View/Download on Manage Files | Streams binary attachment metadata (Title, Description, Type, Related To, Size) to/from Salesforce ContentVersion/Files API | Displays file preview or triggers direct browser download from the synced file table |


### Documented Data Table Schemas
- **Columns:** Name, Email, Phone, and Actions
- **Columns:** Name, Stage, Account, Amount, Probability, Close Date, and Actions
- **Columns:** Name, Company, Email, Phone, Status, Source, and Actions
- **Columns:** Subject, Contact, Due Date, Priority, Status, and Actions


### Documented Lifecycle & Status Transitions
- Status from the dropdown, choose the Priority from the dropdown, select the Account Name or Contact Name from th

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Salesforce Add-On integrates your Salesforce CRM data directly into the Dash system, allowing you to manage your accounts, contacts, opportunities, leads, cases, tasks, and files, all from one place. Once the integration is configured and authenticated, navigate to the left sidebar and click on SalesForce to expand the Add-On and access all seven sections.

### How to Install the Add-On?

To Set Up the Salesforce Add-On, you can follow this link: Setup Add-On.

### How To Use The Salesforce Add-On?


#### Setting Up the Salesforce

To begin using the Salesforce Integration, you first need to configure it within the system settings:

- Go to the Settings section and navigate to Salesforce Settings.
- At the top of the page, toggle on the Enable Salesforce Integration switch to allow data to be synced with Salesforce.
- Before proceeding, take note of the Callback URL displayed on the page:
- In the configuration form, you will be required to enter:
- If you haven’t set up a Connected App in Salesforce yet, follow the Setup Instructions panel on the right:
- Once all fields are filled out, click “Save Changes” to apply your configuration.
- The Authentication Status will update from Not Authenticated to Authenticated once the credentials are saved and verified successfully.
- Once the Salesforce Add-On is configured and authenticated, all your Salesforce data will be automatically synced and accessible within the Dash system. To access this, navigate to the left sidebar and click on SalesForce to expand the Add-On.
- Upon opening the SalesForce module, you will find seven sections available: Accounts, Contacts, Opportunities, Leads, Cases, Tasks, and Files. Each section mirrors the corresponding data from your connected Salesforce account, ensuring that both systems remain in sync at all times.

- **UI Screenshot:** `salesforce-dash1.webp` — Setting Up the Salesforce ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash1.webp))

#### Manage Accounts

- To add an account, click the “Create” button on the Manage Accounts page, then fill in the required details, including entering the Account Name, Phone, Website. Click Create to save the account.
- The Manage Accounts list page displays a table with columns, including Account Name, Phone, Website, and Actions. In the action column, you can use the Edit option to modify the data or Delete to remove the data permanently.
- The Accounts section displays all the company and organization records synced from your Salesforce account. To access this, navigate to SalesForce from the left sidebar, then click on Accounts. You can use the Search bar at the top of the page to quickly find a specific account by name.

- **UI Screenshot:** `salesforce-dash2.webp` — Manage Accounts ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash2.webp))

#### Manage Contacts

- To add a new contact, click the “Create” button on the manage Contacts page. Fill in the following details, such as the Name, Email, and Phone, and click Create to save the contact.
- The Manage Contacts page will display a list of all synced contacts in a table with columns such as Name, Email, Phone, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific contact by name. In the Actions column, you can use the Edit option to modify the contact details or Delete to permanently remove the record.

- **UI Screenshot:** `salesforce-dash3.webp` — Manage Contacts ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash3.webp))

#### Manage Opportunities

- To add a new opportunity, click the “Create” button on the Manage Opportunities page. Enter the Opportunity Name, Description, Amount, Probability (%), Stage, Close Date, and Account. Once all the required fields are filled, click Create to save the opportunity.
- The Manage Opportunities page will display a list of all synced opportunities in a table with columns such as Name, Stage, Account, Amount, Probability, Close Date, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific opportunity by name. In the Actions column, you can use the View option to see full details, Edit to modify the record, or Delete to permanently remove it.

- **UI Screenshot:** `salesforce-dash4.webp` — Manage Opportunities ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash4.webp))

#### Manage Leads

- To add a new lead, click the “Create” button on the Manage Leads page. Enter the lead’s First Name and Last Name, along with their Company, Title, Email, Phone, and Website.
- Select the appropriate Lead Status, Lead Source, and Industry from the dropdown menus. Provide additional details such as the Number of Employees, Annual Revenue, Mailing Address, and a Description if needed. Once all information is complete, click Create to save the lead.
- The Manage Leads page will display a list of all synced leads in a table with columns such as Name, Company, Email, Phone, Status, Source, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific lead by name. In the Actions column, you can use the View option to see full details, Edit to modify the record, or Delete to permanently remove it.

- **UI Screenshot:** `salesforce-dash5.webp` — Manage Leads ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash5.webp))

#### Managing Cases

- To log a new case, click the “Create” button on the Manage Cases page. Select the Status from the dropdown, choose the Priority from the dropdown, select the Account Name or Contact Name from their respective dropdown, and enter the Subject and Description. Click Create to log the case.
- The Manage Cases page will display a list of all synced cases in a table with the following columns: Case Number, Subject, Origin, Account, Contact, Status, Priority, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific case by subject or case number. In the Actions column, you can use the Edit option to modify the case details or Delete to permanently remove the record.

- **UI Screenshot:** `salesforce-dash6.webp` — Managing Cases ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash6.webp))

#### Manage Tasks

- To add a new task, click the “Create” button on the Manage Tasks page. Enter the Subject, set a Due Date, select WhoId (Contact) from the dropdown, choose the Status or Priority from their respective dropdown, and add the Description, then click Create to save the task.
- The Manage Tasks page will display a list of all existing tasks in a table with columns such as Subject, Contact, Due Date, Priority, Status, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific task by subject. In the Actions column, you can use the View option to see full details, Edit to modify the task, or Delete to permanently remove it.

- **UI Screenshot:** `salesforce-dash7.webp` — Manage Tasks ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash7.webp))

#### Manage Files

- To upload a new file, click the “Create” button on the Manage Files page. Choose File to select a file from your device. Enter the Title, Description, and select Link to Account from the dropdown.
- The Manage Files page will display a list of all uploaded files in a table with columns, like Image, Title, Description, Type, Related To, Size, Created Date, and Actions.
- You can use the Search bar at the top of the page to quickly find a specific file by title.In the Actions column, you can use the Download option to save the file, View to preview it, Edit to modify the details, or Delete to permanently remove it.

- **UI Screenshot:** `salesforce-dash8.webp` — Manage Files ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 7 product screenshots and 8 documentation screenshots, SalesForce delivers a uniform seven-page CRUD console mirroring core Salesforce standard objects (Accounts, Contacts, Opportunities, Leads, Cases, Tasks, Files), each built around a top search bar, Create button, clean metadata tables with exact Salesforce fields (WhoId, Case Number, Origin, Probability %), and row-level View/Edit/Delete/Download actions.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Setting Up the Salesforce | `salesforce-dash1.webp` | Setting Up the Salesforce | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash1.webp) |
| 2 | Manage Accounts | `salesforce-dash2.webp` | Manage Accounts | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash2.webp) |
| 3 | Manage Contacts | `salesforce-dash3.webp` | Manage Contacts | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash3.webp) |
| 4 | Manage Opportunities | `salesforce-dash4.webp` | Manage Opportunities | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash4.webp) |
| 5 | Manage Leads | `salesforce-dash5.webp` | Manage Leads | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash5.webp) |
| 6 | Managing Cases | `salesforce-dash6.webp` | Managing Cases | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash6.webp) |
| 7 | Manage Tasks | `salesforce-dash7.webp` | Manage Tasks | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash7.webp) |
| 8 | Manage Files | `salesforce-dash8.webp` | Manage Files | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/salesforce-dash/salesforce-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 11 January 2024 | **Last Update:** 03 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : SalesForce Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : SalesForce Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Local Caching, Pagination, and Change Data Capture (CDC) Webhook Sync

Avoid slow live synchronous SOQL queries on every page load (and prevent Salesforce 24-hour API limit exhaustion) by maintaining a local indexed cache refreshed incrementally via Salesforce Platform Events / CDC or scheduled delta cursors.

### 6.2 [Workflow & Automation] Cross-Sync Between Salesforce Closed-Won Opportunities and WorkDo Projects/Invoicing

Automate handoff from Salesforce Closed-Won Opportunities directly into WorkDo Dash SaaS Contracts, Projects, and Accounting Sales Invoices so operations teams do not re-key won enterprise deals.

### 6.3 [UX & UI] Custom Salesforce Fields, Kanban Opportunity View, and Lead Conversion Action

Discover org-specific Salesforce custom fields (`__c`) dynamically via the Describe sObject API, add a visual Kanban board for Opportunities, and implement native Salesforce Lead-to-Account/Contact/Opportunity conversion.

### 6.4 [Security & Compliance] Per-User Salesforce OAuth Mapping Instead of Shared Org Integration Token

Support optional per-user Salesforce OAuth bindings or strict Dash SaaS RBAC scoping so standard staff cannot view or delete executive Salesforce Opportunities or confidential Cases via a single shared admin API token.

### 6.5 [Master HRMS Integration] Sales Territory Owner Sync and Provisioning Automation

Map Salesforce User IDs to Master HRMS Employee profiles so employee onboarding, role changes, and offboarding automatically audit Salesforce record ownership and feed closed-won Opportunity amounts into HR commission workflows.
