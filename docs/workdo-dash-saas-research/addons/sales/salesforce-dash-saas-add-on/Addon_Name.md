# SalesForce — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | SalesForce |
| **Full Marketplace Title** | SalesForce – Dash SaaS Add-On |
| **SEO Positioning Headline** | Salesforce CRM Integration for Enterprise Sales Teams |
| **Slug / Product ID** | `salesforce-dash-saas-add-on` (WP ID: `8325`) |
| **Primary Category** | Sales (`sales`) |
| **All Categories** | Sales |
| **Catalog Popularity Rank** | #185 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 17 sales · 4.5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 11 January 2024 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/salesforce-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/salesforce-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SalesForce |
| **Captured Media Assets** | 7 Product Images · 8 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 1125 Words |

---

## 2. Core Add-On Function

The SalesForce Add-On embeds bidirectional enterprise Salesforce CRM object management directly inside WorkDo Dash SaaS via Connected App OAuth credentials. It consolidates seven core Salesforce entities—Accounts, Contacts, Opportunities, Leads, Cases, Tasks, and Files—into unified Dash SaaS tables so cross-functional teams can view, create, edit, and delete live Salesforce records without purchasing extra Salesforce seat logins or context-switching.

### Primary Roles & Actors
- **Enterprise Account Executive**
- **Salesforce CRM Administrator**
- **Customer Support Agent**
- **Sales Operations Analyst**
- **Project & Account Delivery Manager**

### Key Functional Capabilities
- Connected App integration setup under Settings -> Salesforce Settings displaying the platform Callback URL alongside Consumer Key, Consumer Secret, and Enable Salesforce Integration toggle
- Full CRUD Accounts and Contacts management synced from Salesforce (Account Name, Phone, Website; Contact Name, Email, Phone) with instant name search
- Salesforce Opportunity pipeline and Lead management capturing Stage, Amount, Probability %, Close Date, Lead Status, Lead Source, Industry, Employee Count, Annual Revenue, and Mailing Address
- Integrated Salesforce Case tracking displaying Case Number, Subject, Origin, Account, Contact, Status, and Priority dropdowns
- Salesforce Task management binding Subjects, Due Dates, WhoId (Contact) lookups, Priority, and Status with View/Edit/Delete actions
- Salesforce File repository enabling file upload linked to Accounts, listing Image, Title, Description, Type, Related To, Size, Created Date, with Preview (View) and Download actions

### Cross-Module Ecosystem Touchpoints
`Account` · `CRM` · `Lead`

---

## 3. High-Level Add-On Flow

Setup begins in Settings -> Salesforce Settings where administrators copy the pre-displayed Callback URL into their Salesforce Connected App, toggle on Enable Salesforce Integration, and save the Connected App Consumer Key and Consumer Secret to authorize OAuth access. Once connected, the SalesForce menu appears in the left sidebar exposing seven operational workspaces: Manage Accounts, Manage Contacts, Manage Opportunities, Manage Leads, Managing Cases, Manage Tasks, and Manage Files. Teams can search synced Salesforce records by name/subject/case number, click View to inspect detailed metadata, create new records (e.g., logging a Case linked to an Account/Contact, assigning a Task with WhoId, or uploading an Account-linked File), and edit or delete outdated entries—pushing changes directly against the connected Salesforce org.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Connected App OAuth Handshake | Admin enables Salesforce Integration and saves Consumer Key and Consumer Secret matching the Callback URL | Executes Salesforce OAuth flow, validates Connected App scopes, and stores session/refresh tokens for the tenant | Activates the seven-object SalesForce sidebar menu and begins pulling live CRM records |
| CRM Entity CRUD Synchronization | User submits Create, Edit, or Delete on Accounts, Contacts, Opportunities, Leads, Cases, or Tasks | Dispatches REST sObject API calls to Salesforce enforcing relational IDs such as AccountId and Contact WhoId | Updates both Salesforce and the local Dash SaaS table immediately with confirmation feedback |
| Relational Lookup Population | User opens Create Case, Create Task, or Upload File modal | Loads synced Salesforce Account and Contact (WhoId) picklists and Salesforce Status/Priority/Stage metadata | Populates dropdown selectors dynamically so new child records link cleanly to parent Salesforce objects |
| File Attachment Upload & Download | User uploads a file linked to an Account or clicks View/Download on Manage Files | Streams binary attachment metadata (Title, Description, Type, Related To, Size) to/from Salesforce ContentVersion/Files API | Displays file preview or triggers direct browser download from the synced file table |


### Documented State Transitions
- Status from the dropdown, choose the Priority from the dropdown, select the Account Name or Contact Name from th

---

## 5. Changelog & Version History

- **Published:** 11 January 2024 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : SalesForce Updated |
| `v3.3` | January 11th 2024 | Added | Add-on : SalesForce Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Local Caching, Pagination, and Change Data Capture (CDC) Webhook Sync**
   Avoid slow live synchronous SOQL queries on every page load (and prevent Salesforce 24-hour API limit exhaustion) by maintaining a local indexed cache refreshed incrementally via Salesforce Platform Events / CDC or scheduled delta cursors.

2. **[Workflow & Automation] Cross-Sync Between Salesforce Closed-Won Opportunities and WorkDo Projects/Invoicing**
   Automate handoff from Salesforce Closed-Won Opportunities directly into WorkDo Dash SaaS Contracts, Projects, and Accounting Sales Invoices so operations teams do not re-key won enterprise deals.

3. **[UX & UI] Custom Salesforce Fields, Kanban Opportunity View, and Lead Conversion Action**
   Discover org-specific Salesforce custom fields (`__c`) dynamically via the Describe sObject API, add a visual Kanban board for Opportunities, and implement native Salesforce Lead-to-Account/Contact/Opportunity conversion.

4. **[Security & Compliance] Per-User Salesforce OAuth Mapping Instead of Shared Org Integration Token**
   Support optional per-user Salesforce OAuth bindings or strict Dash SaaS RBAC scoping so standard staff cannot view or delete executive Salesforce Opportunities or confidential Cases via a single shared admin API token.

5. **[Master HRMS Integration] Sales Territory Owner Sync and Provisioning Automation**
   Map Salesforce User IDs to Master HRMS Employee profiles so employee onboarding, role changes, and offboarding automatically audit Salesforce record ownership and feed closed-won Opportunity amounts into HR commission workflows.
