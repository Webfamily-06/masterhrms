# Sendinblue — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Sendinblue |
| **Full Marketplace Title** | Sendinblue – Dash SaaS Add-On |
| **SEO Positioning Headline** | Sendinblue Integration for Transactional Email Delivery |
| **Slug / Product ID** | `sendinblue-dash-saas-add-on` (WP ID: `21168`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #286 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 5 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 17 March 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/sendinblue-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/sendinblue-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Sendinblue |
| **Captured Media Assets** | 9 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 11 Sections · 748 Words |

---

## 2. Core Add-On Function

Integrates Brevo (formerly Sendinblue) directly into WorkDo Dash SaaS as a complete transactional and marketing email management workspace, uniting API-backed email status tracking (Inbox, Sent, Block, Spam, Trash with delivery/bounce/spam events), SMTP email composition, reusable tagged Email Templates (list & grid views), multi-channel Contacts (Email, SMS, WhatsApp, External ID), and hierarchical Folders & Lists. Priced at $39 (5 sales), it lets teams run branded outreach and monitor email deliverability without switching into Brevo.

### Primary Roles & Actors
- **Marketing & Communications Manager**
- **Company Workspace Admin**
- **Sales / CRM Outreach Specialist**
- **HR Internal Communications Coordinator**

### Key Functional Capabilities
- Dual-layer setup combining Brevo API Key in System Settings > Sendinblue Settings with SMTP Mail Configuration inside the Sendinblue sidebar (Mail Driver, Host, Port, Username, Password, Encryption, Mail From Address, Mail From Name)
- Direct email Composer (To, Subject, Message) synchronized with Brevo plus a 5-folder inbox/deliverability monitor (Inbox, Sent, Block, Spam, Trash) surfacing an Events status column for delivery, bounce, and spam outcomes
- Email Templates manager (Template Name, Subject, Tag, Sender dropdown, Description, Status, Last Modified) featuring search, list/grid view toggle, View preview, Edit, and Delete
- Manage Contacts CRM directory capturing First Name, Last Name, Email, Job Title, External ID, Contact Lists, SMS, and WhatsApp attributes with View, Edit, Delete, and search
- Two-level audience taxonomy via Manage Folders (Folder Name) and Manage Lists (List Name assigned to Folder, filterable by Folder)

### Cross-Module Ecosystem Touchpoints
`Account` · `WhatsApp`

---

## 3. High-Level Add-On Flow

Setup is a two-step process: first, the administrator generates an API Key inside Brevo (`brevo.com` > SMTP & API > API Keys) and saves it under System Settings > Sendinblue Settings; second, upon opening the Sendinblue sidebar module, they click Configuration and enter SMTP transport parameters (Mail Driver, Host, Port, Username, Password, Encryption, Mail From Address, Mail From Name). Once configured, teams organize audience structures via Manage Folders -> Manage Lists (filtering lists by folder) and populate Manage Contacts with multi-channel details (Email, SMS, WhatsApp, Job Title, External ID, List assignment). They design reusable branded templates under Email Templates (assigning Tags and Senders, toggling list/grid view), click Compose to send emails directly, and audit real-time message lifecycles (delivered, bounced, blocked, spam) across the Inbox, Sent, Block, Spam, and Trash views.

```mermaid
flowchart TD
  A["Save Brevo API Key in System Settings"] --> B["Configure SMTP Driver Host Port and Sender in Sendinblue"]
  B --> C["Organize Manage Folders and Manage Lists"]
  C --> D["Create Contacts with Email SMS WhatsApp and List Mapping"]
  B --> E["Author Reusable Tagged Email Templates"]
  E --> F["Compose and Dispatch Email via Brevo"]
  F --> G["Track Delivery Bounce Block and Spam Across 5 Inbox Folders"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Brevo API & SMTP Dual Configuration | Admin enters Brevo API Key in System Settings and saves Mail Driver/Host/Port/Username/Password/Encryption/From settings in Sendinblue Configuration | Authenticates Brevo REST v3 API calls for contacts/lists/templates/events while configuring the SMTP mailer transport for outbound dispatch | Synchronizes Brevo account folders, lists, contacts, templates, and email event logs into the Dash SaaS sidebar workspace |
| Email Composition & Sending | User clicks Compose, populates To, Subject, and Message, and clicks Send | Transmits message through configured Brevo SMTP/API pipeline and logs outbound tracking identifier | Moves message into the Sent section and streams subsequent Brevo delivery/bounce/spam events into the Events column |
| Template Authoring & Preview | User creates an Email Template (Name, Subject, Tag, Sender dropdown, Description) or toggles list/grid view | Calls Brevo SMTP Templates API to persist template record and refreshes Status and Last Modified metadata | Displays the template in list or grid mode with live View preview, Edit, and Delete controls |
| Folder, List & Multi-Channel Contact Sync | User creates a Folder, creates a List under that Folder, and adds a Contact with Email, SMS, WhatsApp, External ID, and List memberships | Executes Brevo Folders/Lists/Contacts REST API mutations maintaining hierarchical folder->list->contact associations | Updates Manage Folders, Manage Lists (filterable by folder), and Manage Contacts tables in sync with Brevo |
| Deliverability & Reputation Triage | User switches between Inbox, Sent, Block, Spam, and Trash tabs | Queries Brevo transactional email event logs categorized by delivery outcome | Surfaces sender, subject, and Events status indicators so teams catch hard bounces, spam complaints, or blocked addresses immediately |


---

## 5. Changelog & Version History

- **Published:** 17 March 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Sendinblue Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Sendinblue Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Unify Sending on Brevo REST API v3 and Eliminate Redundant 8-Field SMTP Setup**
   Brevo's `/v3/smtp/email` REST API uses the exact same API Key already stored in System Settings, supports native Template IDs + dynamic `params`, and avoids firewall-blocked SMTP ports (587/465). Drop mandatory SMTP credential entry and wire Brevo Webhooks for instant bounce/open/click/unsubscribe updates.

2. **[UX & UI] Allow Selecting Saved Email Templates & Lists Directly Inside the Compose Screen**
   Currently Compose only describes manual To, Subject, and Message inputs, leaving Templates and Lists disconnected from bulk/campaign dispatch. Add a Template picker with live preview and a Target List/Campaign sender directly inside Compose, and rebrand UI labels from legacy 'Sendinblue' to 'Brevo'.

3. **[Security & Compliance] Verify SPF/DKIM/DMARC Sender Domains and Enforce Double Opt-In / Unsubscribe Suppression**
   Surface Brevo authenticated domain status (SPF/DKIM health) inside Configuration so HR/sales emails do not land in Spam, and automatically block sending to addresses flagged in Brevo's Block/Spam suppression lists.

4. **[Master HRMS Integration] Power Candidate Drip Campaigns, Offer Letters, and Employee Newsletter Analytics via Brevo**
   Sync Master HRMS Candidates and Employees into Brevo Lists automatically (using `External ID` = Employee/Candidate UUID) so HR can send branded onboarding sequences, benefits announcements, and policy updates while tracking exact read/delivery compliance per employee.
