# Zendesk — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zendesk-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Zendesk – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to sync support tickets and customer data with Zendesk in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/zendesk-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SupportTicket,Zendesk |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 538 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | System Setup, Support Ticket |
| **Detected UI Actions** | Sync, Create |

---

## 2. End-to-End Functional Flow Explanation

After purchasing and activating the prerequisite Support Ticket Add-On, administrators navigate to Settings -> Zendesk Settings and input their Zendesk Subdomain, Access Token, Email, and Password to establish API authentication. Support teams then work inside the sidebar's Support Tickets module (containing four subpages, starting with Tickets), where newly created tickets and ongoing updates synchronize bidirectionally between Dash SaaS and Zendesk. To align self-service help content, admins also visit Support Tickets -> Knowledge Base and click the Zendesk button to sync articles, followed by System Setup -> Knowledge Base Category -> Zendesk button to synchronize category taxonomies.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Activate Support Ticket Add-On & Open Zendesk Settings"] --> B["Enter Zendesk Subdomain, Access Token, Email & Password"]
  B --> C["Establish Authenticated Two-Way API Connection"]
  C --> D["Create or Update Tickets in Dash SaaS or Zendesk"]
  D --> E["Bidirectional Ticket Sync Mirrors Status & Updates"]
  C --> F["Click Zendesk Sync on Knowledge Base Articles"]
  F --> G["Click Zendesk Sync on System Setup KB Categories"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zendesk Credential Authentication | Admin enters Subdomain, Access Token, Email, and Password in Zendesk Settings and saves. | Stores external helpdesk credentials and validates API connectivity against the target Zendesk subdomain. | Activates bidirectional ticket synchronization and exposes Zendesk sync action buttons across Tickets and Knowledge Base sections. |
| Outbound Ticket Creation & Sync | Agent or client clicks Create in Support Tickets -> Tickets and submits a new issue. | Persists local Dash SaaS ticket record and dispatches a REST API call to create the mirrored ticket in Zendesk, storing the external Zendesk ticket ID. | Ticket renders in the unified Tickets list and simultaneously appears in the connected Zendesk agent workspace. |
| Bidirectional Ticket Update Mirroring | An agent updates ticket status/reply in Zendesk or modifies the ticket in Dash SaaS. | Sync handler propagates field/status mutations across mapped ticket IDs in both directions to keep states aligned. | Both Dash SaaS Support Tickets and Zendesk display identical up-to-date ticket status and interaction history. |
| Knowledge Base Article & Category Synchronization | Admin clicks the Zendesk sync button on the Knowledge Base page and again under System Setup -> Knowledge Base Category. | Reconciles category hierarchy and self-service articles between Dash SaaS and Zendesk Guide APIs. | Both platforms expose matching Knowledge Base categories and articles for consistent self-service deflection. |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Experience seamless efficiency and enhanced collaboration with Zendesk’s two-way sync feature, empowering support teams to respond in real time and streamline workflows. Clients can create tickets effortlessly, while admins can manage and organize support requests efficiently. Sync valuable information seamlessly from Zendesk to organize and manage your knowledge base with ease. Zendesk’s smart ticket management ensures optimal customer support, enhancing satisfaction through effective issue resolution.

### How To Install The Add-On?

To install the Zendesk Add-On you can follow this link: Setup Add-On.

> [!NOTE]
> Note: This Add-On is dependent on the Support Ticket Add-On, so you need to purchase it first.

### How To Use The Zendesk Add-On?

- Once you have enabled the Zendesk Add-On from your platform, begin by navigating to the Settings page where you will find the Zendesk Settings section listed.
- In this section, you are required to enter a few important credentials to establish the connection. These include your Subdomain, Access Token, Email, and Password.
- These credentials are essential for authenticating the integration and enabling secure data sharing between Dash SaaS and Zendesk.
- To learn how to generate these credentials, you can follow this guide provided by Zendesk: https://support.zendesk.com/hc/en-us/articles/4408889192858-Managing-access-to-the-Zendesk-API
- After filling in the required information, make sure to save your changes before proceeding to the next step.

- **UI Screenshot:** `zendesk-dash1.webp` — zendesk ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash1.webp))

#### Accessing And Managing Support Tickets

- After completing the setup, go to the Support Tickets section available in the sidebar of your platform.
- Inside this section, you will notice four subpages dedicated to various ticket-related activities.
- The first subpage is labeled Tickets, where you can view the complete list of support tickets that have been created either on your platform or in Zendesk.
- If you wish to create a new support ticket directly from your platform, you can do so by clicking the Create button available on this page.
- Next to the Create button, you will also find a Zendesk button which, when clicked, will initiate the syncing process of your tickets with Zendesk.

- **UI Screenshot:** `zendesk-dash2.webp` — zendesk ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash2.webp))

#### Ticket Synchronization Between Platforms

- Once synchronization is triggered, the system ensures that all support tickets created on Dash SaaS are instantly reflected in Zendesk, and vice versa.
- This bidirectional sync keeps both platforms in alignment, providing a unified view of all support tickets regardless of where they were originally created.
- Furthermore, any updates or changes made to a ticket in Zendesk will automatically reflect on the platform, and the same applies to changes made on the platform being mirrored in Zendesk.
- This helps maintain a consistent and up-to-date record of all customer interactions without having to manage tickets in two separate systems manually.

- **UI Screenshot:** `zendesk-dash3.webp` — zendesk ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash3.webp))

#### Synchronizing The Knowledge Base

- In addition to ticket management, you can also sync your Knowledge Base with Zendesk.
- Simply navigate to the Knowledge Base page within the Support Tickets section, and click the Zendesk button available there.
- This will synchronize the knowledge base articles between Dash SaaS and Zendesk, ensuring that your support content remains consistent and centralized.

- **UI Screenshot:** `zendesk-dash4.webp` — zendesk ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash4.webp))

#### Final Sync From System Setup

- Lastly, head to the System Setup section, specifically under the Knowledge Base category.
- Here, you will once again find a Zendesk button that allows you to synchronize your Knowledge Base category.
- This additional sync option ensures a smooth and uninterrupted connection between the two systems, keeping everything in perfect sync.

- **UI Screenshot:** `zendesk-dash5.webp` — zendesk ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 5 screenshots and 5 product images, Zendesk integrates non-invasively into existing Support Ticket screens rather than introducing a separate UI silo: it adds one credential form under Settings, reuses the 4-subpage Support Tickets list/create views, and places explicit 'Zendesk' trigger buttons inside Knowledge Base and System Setup Knowledge Base Category headers. Note its changelog has stayed at v3.3 since January 2024 without newer UI/RTL refreshes.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Zendesk Add-On? | `zendesk-dash1.webp` | zendesk | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash1.webp) |
| 2 | Accessing And Managing Support Tickets | `zendesk-dash2.webp` | zendesk | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash2.webp) |
| 3 | Ticket Synchronization Between Platforms | `zendesk-dash3.webp` | zendesk | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash3.webp) |
| 4 | Synchronizing The Knowledge Base | `zendesk-dash4.webp` | zendesk | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash4.webp) |
| 5 | Final Sync From System Setup | `zendesk-dash5.webp` | zendesk | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zendesk-dash/zendesk-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 03 January 2024 | **Last Update:** 16 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.3** (January 11th 2024) [Added]: Add-on : Zendesk Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Migrate From Raw Password Auth to OAuth 2.0 / Scoped API Tokens & Webhook Signatures

Remove storing raw Zendesk account Email + Password (deprecated/insecure under Zendesk security policies) in favor of OAuth 2.0 or scoped `{email}/token` API authentication encrypted at rest, plus HMAC webhook signature verification for inbound Zendesk triggers.

### 6.2 [Workflow & Automation] Auto-Sync KB Categories Before Articles & Add Conflict-Resolution Dead-Letter Queue

Eliminate the brittle two-step manual KB sync order (Articles then System Setup Categories) by automatically syncing parent Categories -> Sections -> Articles atomically via scheduled/webhook sync, with retry backoff and a conflict/error log UI when Zendesk rate limits (HTTP 429) occur.

### 6.3 [Master HRMS Integration] Internal HR Service Desk & Employee-Profile Context Sidebar

Position Zendesk integration in Master HRMS as an Employee HR Helpdesk connector: automatically match ticket requesters by corporate email to their Master HRMS Employee record (surfacing department, branch, manager, leave balance, and payroll cycle beside payroll/IT/onboarding tickets) and auto-create IT provisioning tickets on Recruitment hire.

### 6.4 [Architecture & API] Configurable Field/Status Mapping, Attachment Mirroring & Custom SLA Telemetry

Allow admins to map custom Zendesk ticket statuses, priority levels, groups, and private internal notes cleanly to local Support Ticket fields, mirror file attachments securely, and ingest Zendesk CSAT & SLA breach metrics into AI Business Advisor.

### 6.5 [UX & UI] Live Sync Health Badge, Test Connection Button & Sync Timestamp Indicators

Add a 'Test Connection' validator in Zendesk Settings, per-ticket sync status badges ('Synced 2m ago' / 'Sync Failed - Retry'), and a direct 'Open in Zendesk' deep link on every synced ticket row.
