# WizzChat Messenger — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | WizzChat Messenger |
| **Full Marketplace Title** | WizzChat Messenger – Dash SaaS Add-On |
| **SEO Positioning Headline** | WizzChat Messenger Integration for Staff Communication |
| **Slug / Product ID** | `wizzchat-messenger-dash-saas-add-on` (WP ID: `14991`) |
| **Primary Category** | Communication (`communication`) |
| **All Categories** | Communication |
| **Catalog Popularity Rank** | #250 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 8 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 04 July 2024 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/wizzchat-messenger-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/wizzchat-messenger-module-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WizzchatMessenger |
| **Captured Media Assets** | 7 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 458 Words |

---

## 2. Core Add-On Function

WizzChat Messenger embeds the WizzChat real-time messaging widget directly inside WorkDo Dash SaaS to unify internal staff collaboration and live customer support within a single workspace. Administrators copy the WizzChat Installation Embed code into Dash SaaS Settings and toggle module-level availability across verticals including LMS, Support Ticket, Appointment, Procurement, Courier, Waste Management, Childcare, and Movie & TV Studio. By keeping instant messaging inside the ERP, teams eliminate context switching while maintaining historical chat accessibility.

### Primary Roles & Actors
- **Company / Workspace Administrator**
- **Internal Staff & Cross-Department Team Members**
- **Customer Support Agents**
- **External Customers, Buyers & Portal Visitors**

### Key Functional Capabilities
- Direct WizzChat embed script integration sourced from WizzChat Settings > Installation > Chat Widget Embed Code
- Centralized Company Settings > WizzChat Messenger Settings panel with master activation toggle and script configuration field
- Selective per-add-on toggle matrix enabling WizzChat independently across modules such as Support Ticket, LMS, Appointment, Procurement, Courier, Childcare, and Waste Management
- Embedded real-time live chat supporting both external customer inquiries and internal staff/group collaboration without leaving Dash SaaS
- Instant save-and-publish deployment activating the chat overlay across selected workspace screens immediately

### Cross-Module Ecosystem Touchpoints
`Account` · `LMS` · `Support Ticket` · `Appointment` · `Procurement`

---

## 3. High-Level Add-On Flow

Configuration begins in the external WizzChat portal, where an admin logs in, navigates to Settings > Installation > Chat Widget, and copies the provided Embed code script. Returning to WorkDo Dash SaaS Company login > Settings > WizzChat Messenger Settings, the admin enables the WizzChat Messenger master toggle, pastes the embed script into the designated field, enables toggle buttons for the specific add-ons where messaging should appear (such as LMS, Support Ticket, Appointment, or Procurement), and clicks Save Changes. Once saved, Dash SaaS injects the WizzChat launcher into all toggled add-on pages, enabling real-time customer support inquiries and staff messaging directly inside the active ERP workflow.

```mermaid
flowchart TD
  A["Log In to WizzChat Dashboard > Settings > Installation"] --> B["Copy Chat Widget Embed Script"]
  B --> C["Open Dash SaaS Settings > WizzChat Messenger Settings"]
  C --> D["Enable WizzChat Toggle & Paste Embed Script"]
  D --> E["Toggle Target Add-Ons: LMS, Support, Appointment, Procurement"]
  E --> F["Click Save Changes to Activate Integration"]
  F --> G["Render Embedded WizzChat Widget on Enabled Pages"]
  G --> H["Conduct Real-Time Customer & Team Chat Sessions"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Embed Code Configuration | Admin enables WizzChat toggle, pastes the Embed code snippet, selects target add-ons, and clicks Save Changes | Persists the embed script and module-level activation bitmask in Company Settings | Displays Save Changes confirmation and activates WizzChat widget rendering on selected modules |
| Module-Gated Widget Injection | Staff member or customer opens an enabled module (e.g., Appointment booking or Procurement portal) | Checks whether WizzChat Messenger is enabled globally and specifically toggled on for the active route/add-on | Loads the WizzChat floating chat launcher cleanly in the page corner while suppressing it on untoggled modules |
| Live Messaging Session | User opens the embedded WizzChat widget and posts a message to support or a team channel | Routes real-time messages over WizzChat's messaging backend and preserves conversation history under the WizzChat workspace | Streams instant bidirectional replies and unread badge notifications inside the Dash SaaS browser tab |
| Per-Module Toggle Adjustment | Admin turns off WizzChat for a specific add-on (e.g., Procurement) and saves | Updates per-module configuration flags in tenant settings | Immediately stops injecting the WizzChat embed script on that module without affecting other enabled modules |


---

## 5. Changelog & Version History

- **Published:** 04 July 2024 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v4.4` | July 19th 2024 | Added | Add-on : WizzChat Messanger Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Eliminate Raw Script Injection via Structured Workspace Key & CSP Whitelisting**
   Replace pasting arbitrary raw HTML/JS embed snippets with a structured WizzChat App/Widget Key input rendered via an allowlisted script loader and signed identity JWT, mitigating Stored XSS and session hijacking risks inside privileged ERP pages.

2. **[Master HRMS Integration] Unified Native Internal HR Chat vs External Visitor Widget Separation**
   Separate external visitor live-chat (for Careers/Vendor portals) from internal employee messaging in Master HRMS by synchronizing HR department rosters, reporting lines, and out-of-office/leave statuses automatically so teammates see when a colleague is on approved leave.

3. **[Architecture & API] Webhook Archival & Entity-Bound Chat Rooms**
   Add webhook ingestion from WizzChat to archive support/procurement conversations locally for audit retention and allow auto-creating contextual chat rooms tied to specific Support Tickets, Purchase Orders, or HR Onboarding cases.

4. **[UX & UI] Conflict Detection with Co-Installed Messengers & Unread Header Indicator**
   Detect if another chat overlay add-on (like Tawk.to Messenger) is simultaneously enabled on the same module to prevent overlapping bottom-right chat bubbles, and surface live unread message counts in the top ERP navbar.
