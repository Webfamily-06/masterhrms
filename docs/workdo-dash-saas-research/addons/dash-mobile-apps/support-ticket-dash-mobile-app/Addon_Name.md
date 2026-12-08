# Support Ticket — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Support Ticket |
| **Full Marketplace Title** | Support Ticket – Dash Mobile App |
| **SEO Positioning Headline** | Mobile Helpdesk and Customer Support Ticketing Application |
| **Slug / Product ID** | `support-ticket-dash-mobile-app` (WP ID: `13011`) |
| **Primary Category** | Dash Mobile Apps (`dash-mobile-apps`) |
| **All Categories** | Dash Mobile Apps |
| **Catalog Popularity Rank** | #112 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 42 sales · 4.8/5 (5 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 14 May 2024 |
| **Last Updated** | 09 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/support-ticket-dash-mobile-app/ |
| **Official Documentation** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/support-ticket-app-dash/support-ticket-app-dash.apk |
| **Captured Media Assets** | 8 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 23 Sections · 952 Words |

---

## 2. Core Add-On Function

Serves as the native Flutter mobile helpdesk companion to WorkDo Dash SaaS's Support Ticket Add-On, enabling remote support agents and field technicians to manage customer tickets, publish troubleshooting Knowledge Base articles, and maintain FAQs directly from smartphones. By putting ticket triage, status updates, replies, and self-service content CRUD in agents' pockets, it reduces response latency and keeps customer service responsive outside office hours.

### Primary Roles & Actors
- **Remote / On-Call Support Agent**
- **Helpdesk Team Lead / Supervisor**
- **Knowledge Base Content Author**
- **Mobile Build & Deployment Engineer (Flutter)**

### Key Functional Capabilities
- Full mobile Support Ticket management enabling agents to create new tickets, browse comprehensive ticket lists, inspect case details, reply, attach files, and update resolution statuses on the go
- In-app Knowledge Base Management supporting full CRUD (create, edit, delete) of categorized troubleshooting guides and reference articles directly from mobile
- Streamlined FAQ Management allowing support leads to create, update, and delete frequently asked question entries synced with the public support portal
- Synchronization with the core WorkDo Dash SaaS Support Ticket backend (receiving dedicated mobile API improvements such as v8.2 alongside web RTL updates)
- White-label Flutter Android/iOS codebase configurable via custom app icons, display names, package/bundle identifiers, and tenant `baseUrl`

### Cross-Module Ecosystem Touchpoints
`Project` · `Assets`

---

## 3. High-Level Add-On Flow

Setup follows WorkDo's Flutter App Setup & Installation Guide—installing Flutter SDK, generating Android/iOS icons, renaming app titles and Android `applicationId`/iOS `Bundle Identifier`, updating `baseUrl` in `lib/utils/base_api/` to point at the WorkDo Dash SaaS instance running the Support Ticket Add-On, and compiling the mobile app. Once signed in, on-call or remote agents open the Tickets tab to view incoming queues, filter cases, create new tickets, read customer descriptions, post replies/attachments, and update ticket statuses. Agents and leads can also jump to the Knowledge Base tab to draft, edit, or prune troubleshooting articles, or open the FAQ tab to create, update, or remove common Q&A pairs—immediately updating both the web admin helpdesk and the customer-facing self-service support portal.

```mermaid
flowchart TD
  A["Install Web Support Ticket Add-On & Build Flutter Mobile App"] --> B["Support Agent Authenticates Against Tenant baseUrl"]
  B --> C{"Choose Mobile Helpdesk Module"}
  C -->|"Tickets"| D["View Ticket List, Create Case, Post Replies & Update Status"]
  C -->|"Knowledge Base"| E["Create, Edit or Delete Troubleshooting KB Articles"]
  C -->|"FAQs"| F["Create, Edit or Delete Self-Service FAQ Entries"]
  D --> G["Sync Real-Time Replies & Content to Web Portal & Customers"]
  E --> G
  F --> G
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Mobile Ticket Queue Retrieval & Creation | Support agent opens the Tickets tab or submits a new ticket from mobile | Authenticates via bearer token against the Support Ticket API, retrieves paginated ticket lists or persists newly created case with category and status | Renders interactive ticket cards with current status badges and immediately reflects new cases across web and mobile helpdesks |
| On-The-Go Ticket Triage & Reply | Agent opens a ticket detail screen, composes a reply or attaches a photo, and transitions ticket status (e.g., Open -> In Progress -> Resolved) | Appends staff-attributed reply message and attachment to the ticket thread and updates status in the backend database | Updates the conversation thread immediately on both the agent's app and the customer's web frontend ticket tracker |
| Mobile Knowledge Base Article CRUD | Agent creates, edits, or deletes a Knowledge Base article inside the mobile KB section | Validates article title, category, and body content and executes backend persistence mutation | Refreshes the mobile KB list and publishes/removes the article live on the public Support Ticket portal |
| Mobile FAQ Maintenance | Support lead adds, edits, or deletes an FAQ entry via the FAQ management screen | Persists updated question/answer pair to the Support Ticket FAQ table | Updates the centralized FAQ directory on both mobile and web self-service pages instantly |


---

## 5. Changelog & Version History

- **Published:** 14 May 2024 | **Last Updated:** 09 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Support Ticket Add-on : Support Ticket Updated |
| `v8.2` | September 9th 2026 | Updated | Improvements in Support Ticket Mobile App : Support Ticket Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Support Ticket Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : SupportTicket Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Push Notifications for New/Replied Tickets, Private Internal Notes & Canned Reply Macros**
   Typing long technical answers on mobile keyboards is slow, and agents need instant alerts when VIP tickets arrive. Document and implement FCM/APNs push notifications wired to ticket assignment and customer replies, distinguish yellow 'Internal Private Notes' from public customer replies, and add one-tap Canned Macros plus 'Insert KB Article Link' shortcuts inside the reply composer.

2. **[UX & UI] Support Offline Reply Drafts, Image Annotation Markup & Collision Detection**
   Two agents opening the same urgent ticket simultaneously on mobile and web risk sending duplicate conflicting replies. Add live 'Agent X is currently viewing/typing' collision indicators, local offline draft autosave when signal drops, and quick screenshot redaction/arrow markup before attaching images.

3. **[Architecture & API] Enforce Dynamic Ticket Field Schema Parity & Role-Scoped KB/FAQ Authoring**
   Because the web Support Ticket Add-On allows admins to define arbitrary custom Ticket Fields and disable KB/FAQ portals, the mobile app must dynamically fetch the tenant's Ticket Field schema and feature flags at runtime rather than hardcoding static fields—and hide KB/FAQ CRUD tabs from junior agents who lack publishing rights.

4. **[Master HRMS Integration] Power Dual-Mode Mobile HR Service Desk (Employee Case Submission + HR Specialist Resolution)**
   The current Flutter app is strictly agent-centric. In Master HRMS, make mobile ticketing dual-persona: employees submit HR/Payroll/IT inquiries with photo evidence (e.g., damaged laptop, expense receipt error) and track status right inside the Master HRMS app, while HR Specialists receive push alerts to triage and resolve confidential HR cases with SLA countdown badges.
