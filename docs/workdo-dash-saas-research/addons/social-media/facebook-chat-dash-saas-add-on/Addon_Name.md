# Facebook Chat — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Facebook Chat |
| **Full Marketplace Title** | Facebook Chat – Dash SaaS Add-On |
| **SEO Positioning Headline** | Facebook Chat Integration for Messenger Conversations |
| **Slug / Product ID** | `facebook-chat-dash-saas-add-on` (WP ID: `20447`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #169 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 22 sales · 4.3/5 (4 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 21 February 2025 |
| **Last Updated** | 11 February 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/facebook-chat-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/how-to-generate-token-of-meta/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FacebookChat |
| **Captured Media Assets** | 4 Product Images · 28 Documentation Screenshots |
| **Documentation Depth** | 1 Sections · 778 Words |

---

## 2. Core Add-On Function

The Facebook Chat Add-On integrates Facebook Messenger directly into WorkDo Dash SaaS so customer-facing staff can receive, track, and answer Facebook Page messages from inside the ERP portal. Connected through Meta App Client ID, Page Access Token, and real-time Messenger webhooks, it removes the operational friction of switching to Facebook Business Suite or sharing Page administrator credentials across agents. Introduced in v6.0 alongside WhatsApp Chat and Instagram Chat (22 sales), it completes Dash SaaS's trio of Meta-powered two-way customer messaging portals.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Facebook Page Support Agent**
- **Sales / Lead Qualification Rep**
- **External Facebook Messenger User**

### Key Functional Capabilities
- Direct Facebook Messenger Platform credential setup using Meta Client ID, Access Token, and Webhook subscription
- Automatic real-time synchronization of incoming Facebook Page Messenger conversations into the Dash SaaS portal
- Instant two-way reply dispatch delivering agent messages straight back into the customer's Facebook Messenger app
- Centralized conversation workspace preventing agents from juggling personal Facebook logins or multiple browser tabs
- Step-by-step Meta Developer provisioning via the shared 28-screenshot Meta Token Generation Guide (Create App, Live Mode, Instagram & Facebook setup)

### Cross-Module Ecosystem Touchpoints
`Webhook` · `WhatsApp`

---

## 3. High-Level Add-On Flow

Setup follows the 28-screenshot Meta Token Generation Guide: the workspace administrator creates a Meta Developer App, configures the Messenger product for the target Facebook Page, attaches the Dash SaaS webhook URL for messages events, switches the app to Live Mode, and obtains the Client ID and Access Token. Entering those credentials inside Dash SaaS settings activates the live Messenger bridge. During daily operations, every message a visitor sends to the brand's Facebook Page is pushed via webhook into Dash SaaS's Facebook Chat inbox; support agents open the thread inside Dash, type their response, and transmit it via Meta's Send API so it lands instantaneously in the customer's Messenger chat.

```mermaid
flowchart TD
  A["Create Meta App and Subscribe Page Webhook"] --> B["Save Client ID and Access Token in Dash"]
  B --> C["Customer Messages Business on Facebook Messenger"]
  C --> D["Meta Pushes Messenger Webhook to Dash Portal"]
  D --> E["Sync Message into Dash Facebook Chat Thread"]
  E --> F["Agent Reads Thread and Sends Reply in Dash"]
  F --> G["Dash Calls Meta Messenger Send API"]
  G --> H["Reply Appears Instantly in Customer Messenger"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Messenger Credential & Webhook Activation | Admin inputs Client ID and Access Token, saves changes, and completes Meta Webhook callback verification | Validates Meta's hub.verify_token handshake challenge and stores the workspace's Facebook Page API credentials | Activates inbound Facebook Messenger syncing and confirms connection readiness |
| Incoming Messenger Thread Sync | External user sends a message to the company's Facebook Page via Messenger | Webhook endpoint extracts Page-Scoped User ID (PSID), resolves sender profile name/avatar, and appends the message to the thread database | Conversation surfaces in the Dash SaaS Facebook Chat inbox ready for agent response |
| Real-Time Agent Reply Dispatch | Support agent selects a customer chat in Dash SaaS, types a reply, and sends | Dispatches an authenticated POST request to Meta's /me/messages Send API targeting the recipient's PSID | Appends the outbound reply inside Dash and delivers it immediately inside the customer's Facebook Messenger window |
| Token Expiry or Page Permission Revocation | Agent attempts to answer a Messenger chat after a Page admin changes passwords or revokes pages_messaging | Meta Graph API returns HTTP 401/400 OAuth error; portal fails outbound transmission | Message cannot be delivered until the workspace admin re-generates a valid long-lived Page Access Token |


---

## 5. Changelog & Version History

- **Published:** 21 February 2025 | **Last Updated:** 11 February 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v6.0` | March 3rd 2025 | Added | Add-on : Facebook Chat Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Messenger Handover Protocol & Multi-Page Workspace Support**
   Implement Meta's Messenger Handover Protocol so automated bots or Facebook Page Inbox can coexist smoothly with Dash SaaS agents, and allow connecting multiple regional or brand Facebook Pages inside a single tenant workspace.

2. **[UX & UI] Typing Indicators, Seen Receipts & Rich Quick-Reply Templates**
   Send Meta sender_action signals (mark_seen, typing_on) when an agent opens or types in a thread, display Messenger attachment previews (images, files, product cards), and add slash-triggered canned responses for common customer FAQs.

3. **[Workflow & Automation] Auto-Capture Facebook Ad Click-to-Messenger Leads into CRM**
   Parse Meta referral/ad_id webhook metadata when a prospect clicks a Facebook Lead Ad into Messenger, automatically creating a tagged CRM Lead in Dash SaaS with attribution source and assigning a sales rep via round-robin SLA rules.

4. **[Security & Compliance] Enforce X-Hub-Signature-256 & Data Retention Purge**
   Validate Meta HMAC-SHA256 webhook signatures on all inbound callbacks, support Meta's mandatory GDPR Data Deletion Callback URL for Messenger users, and isolate chat transcripts via role-based access control.

5. **[Master HRMS Integration] Social Recruitment Candidate Screening & Support Shift SLA Tracking**
   Connect Facebook Chat in Master HRMS to Recruitment so job seekers inquiring via a company's Facebook Page can be triaged into ATS candidates, while tracking first-response times per support agent against Master HRMS shift schedules and KPI appraisals.
