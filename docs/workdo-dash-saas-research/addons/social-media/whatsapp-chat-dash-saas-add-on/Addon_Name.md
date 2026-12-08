# WhatsApp Chat — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | WhatsApp Chat |
| **Full Marketplace Title** | WhatsApp Chat – Dash SaaS Add-On |
| **SEO Positioning Headline** | WhatsApp Chat Inbox Integration for Customer Messaging |
| **Slug / Product ID** | `whatsapp-chat-dash-saas-add-on` (WP ID: `20446`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #95 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 55 sales · 4.9/5 (8 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 February 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/whatsapp-chat-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/how-to-generate-token-of-meta/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WhatsAppChat |
| **Captured Media Assets** | 5 Product Images · 28 Documentation Screenshots |
| **Documentation Depth** | 1 Sections · 778 Words |

---

## 2. Core Add-On Function

Unlike the outbound-only WhatsApp API notification add-on, the WhatsApp Chat Add-On delivers a full bidirectional live messaging inbox directly inside the WorkDo Dash SaaS portal. Powered by Meta's WhatsApp Business API credentials and real-time webhook synchronization, it lets support, sales, and service agents receive incoming customer WhatsApp messages and reply immediately from one unified portal without sharing personal phones or switching apps. Launched in v6.0 (55 sales), it converts WhatsApp from a one-way alert pipe into a centralized two-way customer engagement desk.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Customer Support Agent**
- **Sales / Account Representative**
- **External Customer / WhatsApp User**

### Key Functional Capabilities
- Direct Meta WhatsApp Business portal connection configured using Client ID, Access Token, and Webhook endpoint
- Bidirectional real-time message synchronization between external customer WhatsApp apps and the Dash SaaS chat portal
- Centralized conversation inbox and contact list allowing staff to browse active threads and reply from a single screen
- Guided Meta Developer App provisioning covered by an extensive 28-screenshot Meta Token Generation Guide (Create App, WhatsApp setup, Live Mode activation)
- Elimination of multi-device phone handoffs by consolidating customer support replies inside the company ERP portal

### Cross-Module Ecosystem Touchpoints
`Webhook` · `WhatsApp`

---

## 3. High-Level Add-On Flow

Setup follows the comprehensive 28-screenshot Meta Token Generation Guide: the administrator creates a Meta Developer App, configures the WhatsApp product, registers the Dash SaaS webhook callback URL and verify token, switches the Meta App into Live Mode, and generates the Client ID and Access Token. Inside Dash SaaS Settings, the admin saves the Client ID and Access Token to establish the bidirectional webhook bridge. During daily operations, whenever a customer sends a WhatsApp message to the business number, Meta pushes a webhook event into Dash SaaS that renders the message inside the centralized WhatsApp Chat portal; when an agent replies from the portal, Dash SaaS calls Meta's Cloud API to deliver the response immediately back into the customer's WhatsApp chat thread.

```mermaid
flowchart TD
  A["Create Meta App and Enable Live Mode"] --> B["Configure Webhook URL Client ID and Token in Dash"]
  B --> C["Customer Sends WhatsApp Message to Business"]
  C --> D["Meta Pushes Inbound Webhook to Dash Portal"]
  D --> E["Message Syncs to Centralized Contact Chat Thread"]
  E --> F["Agent Composes and Sends Reply in Dash Portal"]
  F --> G["Dash Calls Meta API to Deliver Reply"]
  G --> H["Customer Receives Instant Response on WhatsApp"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Meta App & Webhook Handshake | Admin enters Client ID and Access Token in Dash settings and configures the callback URL in Meta Developers | Handles Meta's GET hub.challenge webhook verification handshake and stores validated app credentials | Activates live inbound message subscription and marks the WhatsApp Chat portal ready for syncing |
| Inbound Customer Message Sync | Customer sends a WhatsApp message to the connected business phone number | Webhook receiver parses sender phone/profile metadata and message body, creates or matches the contact thread, and stores the inbound message | Thread appears or moves to top of the Dash WhatsApp Chat inbox with the customer's incoming message visible to agents |
| Agent Outbound Reply | Support or sales agent selects a conversation thread, types a response, and clicks Send | Validates active session credentials, dispatches POST request to Meta's WhatsApp messages API, and records the outbound message locally | Reply appends immediately to the portal chat transcript and delivers in real time to the customer's WhatsApp app |
| Contact Thread Switching | Agent clicks a different contact in the centralized conversation sidebar | Fetches paginated message history for the selected WhatsApp contact ID from the portal database | Re-renders the right-hand conversation pane with chronological inbound and outbound bubbles |
| 24-Hour Customer Care Window Expiry | Agent attempts to send a free-form reply more than 24 hours after the customer's last inbound WhatsApp message | Meta API rejects free-form text outside the 24-hour messaging window unless an approved template is sent | Message dispatch fails on Meta's side, requiring template re-engagement or waiting for customer contact |


---

## 5. Changelog & Version History

- **Published:** 21 February 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.0` | March 3rd 2025 | Added | Add-on : Whatsapp Chat Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Multi-Agent Shared Inbox with Assignment, Collision Detection & 24h Window Timer**
   Upgrade the flat chat portal into a true team helpdesk inbox featuring agent assignment, Open/Pending/Resolved conversation states, live agent-typing collision locks, a visible 24-hour Meta session countdown timer, and one-click approved template picker when a window expires.

2. **[Architecture & API] WebSocket Real-Time Updates & Rich Media Attachment Pipeline**
   Replace polling with WebSocket/SSE push updates for sub-second message arrival and add full support for Meta Media APIs (downloading/uploading PDFs, images, voice notes, and delivery double-tick/read-receipt status webhooks).

3. **[Security & Compliance] X-Hub-Signature-256 Webhook Verification & Role-Based Transcript Access**
   Enforce mandatory HMAC-SHA256 verification of Meta's X-Hub-Signature-256 header on every incoming webhook payload to prevent spoofed messages, and apply department-scoped RBAC so agents only view conversations assigned to their queue.

4. **[Workflow & Automation] One-Click Conversion to CRM Lead or Support Ticket**
   Add contextual sidebar actions inside each WhatsApp chat thread to link the sender's phone number to an existing CRM Contact/Account or escalate the conversation into a tracked Support Ticket with full chat transcript attached.

5. **[Master HRMS Integration] HR Helpdesk & Candidate Recruitment WhatsApp Inbox**
   Adapt this two-way WhatsApp inbox inside Master HRMS as a unified HR Service Desk and Candidate Messaging Hub—allowing employees to ask payroll/leave questions or submit medical certificates via WhatsApp while HR recruiters converse directly with job applicants inside the ATS candidate profile.
