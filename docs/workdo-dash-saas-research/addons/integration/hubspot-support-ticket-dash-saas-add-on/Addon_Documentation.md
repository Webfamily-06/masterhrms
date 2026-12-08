# Hubspot Support Ticket — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/hubspot-support-ticket-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | HubSpot Support Ticket – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage HubSpot support ticket integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/hubspot-support-ticket-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HubspotSupportTicket |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 1152 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Account, Workflow, Support Ticket |
| **Detected UI Actions** | Create, Search, Send, Sync |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in the HubSpot portal under Settings > Integrations > Private Apps, where the admin creates a Private App to generate a scoped Access Token. In WorkDo Dash SaaS, they navigate to Settings > HubSpot Support Ticket, turn on the Enable toggle (unlocking the form fields), enter the Access Token and default Owner EmailId, and optionally activate `HubSpot New Ticket` and `HubSpot New Ticket Reply` inside System Settings > Email Notification Settings. During daily service operations, tickets created in HubSpot sync automatically into Dash SaaS and new tickets created via Dash SaaS's Create modal sync back to HubSpot with the default owner assigned; agents can also trigger individual or bulk manual syncs anytime. Clicking a ticket's Reply icon opens the full ticket conversation view (with stage, priority, timestamps, and Owner Information on the right sidebar) where agents send email replies—provided the ticket has a valid assigned HubSpot owner—while managing associated customer profiles under Manage HubSpot Contacts.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create HubSpot Private App and Generate Access Token"] --> B["Enable Toggle Enter Token and Default Owner Email in Settings"]
  B --> C["Configure Email Alerts for New Ticket and Ticket Reply"]
  C --> D["Bidirectional Auto Sync plus Single or Bulk Manual Refresh"]
  D --> E["Create Search Filter Tickets and Manage HubSpot Contacts"]
  E --> F{"Ticket Has Assigned HubSpot Owner?"}
  F -->|"Yes"| G["Compose and Send Reply Synced to HubSpot and Email"]
  F -->|"No"| H["Block Reply Until Owner Assigned in HubSpot"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Conditional Settings Activation | Admin switches the HubSpot Enable/Disable toggle off or on and saves Access Token and Owner EmailId | Locks/unlocks the configuration inputs client-side, validates Private App bearer credentials against HubSpot CRM API v3, and resolves default Owner EmailId | Activates bidirectional HubSpot ticket/contact sync and exposes the HubSpot Support Ticket workspace in the dashboard |
| Ticket Creation & Default Owner Assignment | Agent clicks Create on the Ticket List, fills Subject and ticket attributes, and submits | Creates the ticket locally and posts to HubSpot Tickets API assigning the configured default Owner EmailId; fires `HubSpot New Ticket` email if enabled | Adds the synchronized ticket row (Ticket ID, Subject, Owner, Status) to the table and reflects it immediately in HubSpot |
| Single & Bulk Manual Synchronization | Agent clicks the sync icon on an individual ticket row or invokes the bulk sync action | Polls HubSpot Tickets/Owners/Associations APIs to reconcile remote stage, priority, owner, and timestamp updates | Updates the Sync Status column and refreshes Ticket ID details without waiting for automatic sync cycles |
| Owner-Guarded Ticket Reply Dispatch | Agent clicks Reply on a ticket row and submits To Email and Reply Message in the Add Reply form | Checks whether Owner Name and Owner Email exist from HubSpot—blocking replies if absent; otherwise posts reply/engagement to HubSpot and fires `HubSpot New Ticket Reply` email | Appends the reply to the ticket conversation thread, updates the right-hand Updated timestamp, and emails the recipient |
| HubSpot Contacts Lifecycle | Agent opens Contacts from the ticket header and creates, edits, searches, or deletes a contact (First Name, Email, Phone) | Executes HubSpot Contacts CRM API v3 CRUD mutations and syncs local contact table state | Updates the Contact List table (Name, Email, Phone, Created At) in sync with HubSpot CRM |


### Documented Data Table Schemas
- **Columns:** individual tickets or using the bulk sync function
- **Columns:** Name, Email, Phone, Created At, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The HubSpot Support Ticket integration Add-On connects your platform system with HubSpot’s ticketing platform. This integration allows you to sync support tickets between both systems, manage HubSpot tickets directly from the platform, and automatically synchronize ticket replies. The Add-On enables seamless ticket management across platforms while maintaining data consistency.

### How To Install The Add-On?

To Set Up the Hubspot Support Ticket Add-On, you can follow this link: Setup Add-On

### How to Use The Hubspot Support Ticket Add-On?


#### Settings Configuration

- To configure the HubSpot Support Ticket integration, navigate to Settings then HubSpot Support Ticket. Here you will find five main configuration options that control how the integration works.
- First, use the Enable/Disable Toggle to activate or deactivate the entire integration. When disabled, you cannot enter any configuration details. When enabled, you can access all other settings and the integration will become active after saving changes.
- Next, enter your Access Token in the designated field. This token must be generated from your HubSpot account and enables the secure connection between HubSpot and the platform for ticket data exchange.
- Then specify the Owner EmailId, which sets the default HubSpot user email address to whom new tickets will be automatically assigned when created through the integration.
- Configure the Synchronize toggle to control automatic syncing. When enabled, any new or updated support tickets created in the platform’s Support Ticket Add-On will automatically sync with your HubSpot account. Disabling this also hides the Synchronization Status in the ticket list.
- Finally, set the Reply toggle to manage reply synchronization. When enabled, any replies made to tickets in the platform’s Support Ticket Add-On will automatically be pushed to the corresponding ticket in HubSpot.

- **UI Screenshot:** `hubspot-dash1.webp` — hubspot support ticket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash1.webp))

#### Email Notification Settings

- To set up email notifications for HubSpot ticket activities, go to Settings, then System Settings, then Email Notification Settings and locate the HubSpot Support Ticket section.
- Enable “HubSpot New Ticket” to receive email notifications whenever a new ticket is created through the integration.
- Enable “HubSpot New Ticket Reply” to receive email notifications whenever a reply is added to any HubSpot ticket through the system.

- **UI Screenshot:** `hubspot-dash2.webp` — hubspot support ticket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash2.webp))

#### Integration Workflow

- Once properly configured with the toggle enabled, you can access HubSpot ticket data through the HubSpot Support Ticket Add-On section within your dashboard. The integration displays all HubSpot tickets in a centralized location for streamlined management.
- The integration provides bidirectional synchronization between your platform and HubSpot: From HubSpot: Tickets created in HubSpot are automatically displayed in the HubSpot Support Ticket section, To HubSpot: Tickets created within the HubSpot Support Ticket section are automatically synced to HubSpot.
- To create a new HubSpot support ticket, Click the “Create” button in the top right corner Fill out the ticket creation form with the following details, Enter the subject, Select the Priority (Low, Medium, High, or Urgent) from the dropdown, select the Stage (New, In Progress, On Hold, or Close) and enter the Description. All newly created tickets automatically sync with HubSpot upon submission.

- **UI Screenshot:** `hubspot-dash3.webp` — hubspot support ticket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash3.webp))

- The main ticket list displays all support tickets in an organized table format with the following columns: Ticket ID (clickable for detailed view), Subject, Owner, Status (Synchronization status: Unsynchronized, Synchronized – visible only if Synchronize setting is enabled), Priority Visual indicator (color-coded badges for Low, Medium, High, Urgent), Stage: Current workflow stage (New, On Hold, etc.), and Created At.
- Use the search bar at the top of the ticket list to quickly locate specific tickets by entering keywords related to Ticket ID, Subject, Owner, or other fields. You can also filter by Status (if enabled), Stage, and Priority. Click the red “Search” button to execute your query.
- While tickets sync automatically, you can manually refresh ticket data from HubSpot at any time by clicking the sync icon in the Actions column for individual tickets or using the bulk sync function.

#### Reply to HubSpot Support Ticket

- When you click the reply icon from the Actions column in the ticket list, you’ll be directed to the ticket reply page where you can view complete ticket details and respond to the ticket. The reply page displays comprehensive information organized into multiple sections, including the ticket header with the unique identifier, subject line, and color-coded stage badge indicating the current workflow status. You can also see the ticket owner, creation timestamp, and ticket type category, giving you immediate context about the support request. This centralized interface ensures all ticket communication and information is accessible in one place for efficient support management.
- To respond to a ticket, use the Add Reply form located in the main content area. Note: If the ticket does not have an assigned Owner Name or Owner Email in HubSpot, the reply functionality will be disabled, and a warning message will appear. This ensures replies are directed to a valid owner.
- The To Email field allows you to select or enter the recipient’s email address, while the Reply Message text area is where you compose your detailed response. Once you’ve written your message, click the Send Reply button to submit your response. All replies are automatically synced with HubSpot and associated with the ticket thread, maintaining a complete communication history.
- The right sidebar displays essential ticket details including the ticket ID, stage, priority level, and created/updated timestamps. Below that, the Owner Information panel shows the assigned team member’s details, subject line, and full ticket description.
- The Associated Contacts section allows you to view and manage all contacts linked to the ticket by clicking the “Create” button to add new contacts or the delete to remove them, ensuring only relevant parties remain connected to the support conversation.

- **UI Screenshot:** `hubspot-dash4.webp` — hubspot support ticket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash4.webp))

#### Manage HubSpot Contacts

- The Manage HubSpot Contacts section allows users to efficiently manage contacts linked to HubSpot support tickets. You can access this section by clicking the Contacts button at the top of the Manage HubSpot Support Tickets page.
- To create a new contact, click the “Create” button in the top corner of the page. This opens the contact creation form, where you can enter essential information such as First Name, Last Name, Email, and Phone Number.
- The Contact List page displays all contacts in a structured table format with columns for Name, Email, Phone, Created At, and Actions. Use the search bar at the top of the page to quickly locate specific contacts by entering their name, email, or phone number, then click the Search button to filter results.
- Each contact row includes action icons for easy management. Click the edit to modify existing contact details, or click the delete to remove a contact from the system.

- **UI Screenshot:** `hubspot-dash5.webp` — hubspot support ticket ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash5.webp))

#### How to generate the access token:

- Sign in to the HubSpot portal you want to integrate with.
- Go to Settings (top-right).
- In the left sidebar, choose Integrations > Private Apps.
- Click Create private app.
- Give the app a Name (e.g. “Ticket Sync”) and optional description.
- Under Scopes, tick only the APIs you really need.
- Click Create app → Continue. HubSpot shows a modal with the token once.
- Store the token in a secure place.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product screenshots and 5 documentation images, the add-on delivers a clean helpdesk UX: an intelligent toggle-locked Settings form, a structured Ticket List table with clickable Ticket IDs, search/filter bar, and per-row plus bulk sync buttons, a two-column Ticket Reply screen (left: Add Reply composer; right: stacked Ticket Details and Owner Information sidebar cards), and a companion HubSpot Contacts CRUD table. Notice the explicit operational edge case documented on the reply screen: tickets unassigned in HubSpot disable replies completely.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `hubspot-dash1.webp` | hubspot support ticket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash1.webp) |
| 2 | Email Notification Settings | `hubspot-dash2.webp` | hubspot support ticket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash2.webp) |
| 3 | Integration Workflow | `hubspot-dash3.webp` | hubspot support ticket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash3.webp) |
| 4 | Reply to HubSpot Support Ticket | `hubspot-dash4.webp` | hubspot support ticket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash4.webp) |
| 5 | Manage HubSpot Contacts | `hubspot-dash5.webp` | hubspot support ticket | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/hubspot-dash/hubspot-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 February 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.0** (March 3rd 2025) [Added]: Add-on : Hubspot Support Ticket Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Allow Inline HubSpot Owner Assignment & Stage/Priority Editing on the Reply Screen

Blocking agents from replying whenever a HubSpot ticket lacks an owner forces them to leave Dash SaaS and log into HubSpot just to pick an owner. Add an inline 'Assign to Me / Select HubSpot Owner' dropdown (calling HubSpot Owners API) plus inline Ticket Stage and Priority transition controls right inside the sidebar.

### 6.2 [Architecture & API] Replace Polling/Manual Bulk Sync with HubSpot Private App Webhooks and Delta Cursors

Manual bulk sync scales poorly past a few hundred tickets and risks HubSpot's 100-requests/10s burst limit. Subscribe to HubSpot `ticket.creation`, `ticket.propertyChange`, and `contact.propertyChange` webhooks and persist incremental `hs_lastmodifieddate` sync cursors.

### 6.3 [Security & Compliance] Validate Exact HubSpot Private App Scopes on Save and Support File Attachments

Private App setup frequently fails when admins forget specific scopes (`crm.objects.owners.read`, `tickets`, `crm.objects.contacts.write`, `sales-email-read`). Add an automatic Scope Verification test on save listing missing scopes, and enable secure attachment uploads on ticket replies.

### 6.4 [Master HRMS Integration] Map HubSpot Ticket Owners to Master HRMS Employees for Internal HR Helpdesk & SLA Tracking

Organizations using HubSpot for IT/Employee Support can map HubSpot Owner Emails directly to Master HRMS Employees—enabling automatic out-of-office ticket rerouting when an agent is on approved HRMS Leave and feeding first-response SLA metrics into HR performance evaluations.
