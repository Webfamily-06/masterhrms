# Click Send — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Click Send |
| **Full Marketplace Title** | Click Send – Dash SaaS Add-On |
| **SEO Positioning Headline** | ClickSend Multi-Channel Messaging Integration for Business |
| **Slug / Product ID** | `click-send-dash-saas-add-on` (WP ID: `25029`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #270 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 7 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 July 2025 |
| **Last Updated** | 21 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/click-send-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/click-send-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ClickSend |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 33 Sections · 1147 Words |

---

## 2. Core Add-On Function

Delivers the richest multi-channel telephony and messaging suite in WorkDo Dash SaaS's Integration category, combining ClickSend-powered automated event-driven SMS notifications across 17+ modules with four dedicated outbound operational consoles: Manage Contacts, instant Send SMS, Scheduled SMS, and Text-to-Speech Voice Calls (with multi-language and Male/Female voice selection). Priced at $39 (7 sales), it unifies transactional ERP alerts, timed reminders, and automated voice notifications with full Message ID / Call ID delivery logs.

### Primary Roles & Actors
- **Company Workspace Admin**
- **HR & Operations Communications Lead**
- **Customer Support / Appointment Coordinator**
- **Employees, Saved Contacts & Custom Phone Recipients**

### Key Functional Capabilities
- Settings > Click Send configuration with master Enable toggle, ClickSend Username, API Key, sender configuration, and tabbed per-module Notification Settings across 17+ modules (General, Accounting, HRM, CRM, Sales, Recruitment, Project, Appointment, CMMS, Contract, Zoom, Fix Equipment, Visitor Management, WooCommerce, Feedback, School/Institute, Cleaning)
- Manage Contacts address book storing Name, Email, Mobile No, City, State, and Zip with Search, Edit, and Delete actions
- Send SMS console supporting three dynamic recipient modes via radio selector (Custom manual number, internal User, or saved Contact) backed by a delivery log table (ID, Message ID, From, Recipient, Message, Status, Sent Time)
- Scheduled SMS engine supporting multi-select Users or Contacts, custom numbers, future Schedule Date & Time picker, 160-character SMS validation, and a Manage Scheduled SMS table (Message ID, To, Message, Scheduled At, Status, Actions)
- Automated Voice Call broadcaster converting typed text into spoken phone calls with Custom/User/Contact target picker, Language selector, Male/Female Voice dropdown, and Manage Voice Calls history table (Call ID, To, Message, Created At, Status, Actions)

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Invoice` · `Contract` · `Zoom` · `Appointment` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup begins under Settings > Click Send, where the admin activates the Enable toggle, enters their ClickSend Username, API Key, and third required sender identifier from the ClickSend Developer portal, and configures per-module SMS event toggles under Notification Settings. Once active, automated SMS notifications fire whenever toggled events occur across HRM (payslips, leave approve/reject), Recruitment (interviews, convert to employee), Accounting, CRM, or Appointments. Simultaneously, operators access four dedicated sidebar workspaces: they build an external address book in Manage Contacts; dispatch immediate messages in Send SMS (choosing Custom, User, or Contact) and monitor Message ID/Status logs; queue future-dated group blasts in Scheduled SMS (multi-selecting Users/Contacts with a 160-char message and schedule timestamp); and trigger synthesized Voice Calls by selecting target, spoken Language, and Male/Female voice, tracking Call IDs and statuses in the call log.

```mermaid
flowchart TD
  A["Configure ClickSend Username API Key and Module Toggles"] --> B["Manage Contacts Directory with Address and Mobile"]
  A --> C["Automated Event Triggers Send Transactional SMS"]
  B --> D{"Select Direct Outreach Channel"}
  D -->|"Instant SMS"| E["Send SMS to Custom User or Contact and Log Message ID"]
  D -->|"Timed SMS"| F["Schedule SMS with Multi-Select Recipients and Timestamp"]
  D -->|"TTS Voice"| G["Trigger Voice Call with Language and Male or Female Voice"]
  E --> H["Audit Delivery Status Logs Across SMS and Call Tables"]
  F --> H
  G --> H
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| ClickSend Credentials & Module Preferences | Admin enables Click Send toggle, saves Username, API Key, and sender field, and toggles module tabs under Notification Settings | Stores ClickSend REST Basic-Auth credentials and persists per-event SMS notification preferences | Activates automated cross-module SMS triggers and unlocks Manage Contacts, Send SMS, Scheduled SMS, and Voice Call menus |
| Instant SMS Dispatch with Dynamic Recipient Switch | Operator clicks Create on Send SMS, toggles Custom / User / Contact radio button, enters message, and submits | Dynamically renders either a phone input, employee User picker, or Contact picker, then invokes ClickSend `/v3/sms/send` API | Returns ClickSend Message ID and status, appending a tracked row (ID, Message ID, From, Recipient, Message, Status, Sent Time) to the Sent SMS log |
| Scheduled Multi-Recipient SMS Queuing | Operator selects Custom, Users (multi-select), or Contacts (multi-select), chooses future Schedule Date & Time, enters up to 160 chars, and submits | Validates 160-character boundary and schedule epoch, dispatching ClickSend SMS request with `schedule` Unix timestamp parameter | Registers the scheduled job in Manage Scheduled SMS (Message ID, To, Message, Scheduled At, Status) for automated future delivery |
| Text-to-Speech Voice Call Dispatch | Operator selects Custom/User/Contact target, picks Language and Female/Male Voice, enters message text, and submits | Invokes ClickSend `/v3/voice/send` TTS endpoint with voice gender and locale parameters | Places an automated phone call to the recipient and logs Call ID, To, Message, Created At, and Status in Manage Voice Calls |
| Automated Cross-Module Event SMS | HR approves/rejects leave, publishes a monthly payslip, or receptionist logs a New Visitor | Checks Click Send Notification Settings flag for the event and dispatches SMS via ClickSend API to the associated phone number | Delivers real-time mobile alert automatically without operator intervention |


---

## 5. Changelog & Version History

- **Published:** 28 July 2025 | **Last Updated:** 21 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Click Send Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : ClickSend Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Ingest ClickSend Delivery Receipt (DLR) Webhooks and Cancel Scheduled Messages**
   While Send SMS, Scheduled SMS, and Voice Call tables display an initial Status column, ClickSend processes delivery asynchronously after API submission. Wire ClickSend DLR webhooks to update Status live (Delivered, Failed, Answered, Voicemail) and expose a Cancel action on pending Scheduled SMS rows.

2. **[UX & UI] Lift Hard 160-Character Scheduled SMS Cap with Multi-Part Segment & Cost Preview**
   Enforcing a rigid 160-character ceiling on Scheduled SMS blocks non-English UCS-2 messages (70 chars/segment) and detailed shift notices. Replace the hard cap with a smart GSM-7/UCS-2 segment counter and ClickSend credit cost estimate before confirmation.

3. **[Security & Compliance] Add Voice/SMS Calling-Window Guards and Timezone-Aware Scheduling**
   Scheduled SMS and automated TTS Voice Calls risk violating telemarketing/labor quiet-hour laws if the workspace timezone differs from recipient geography. Bind recipient timezone metadata (derived from City/State/Zip or Employee Branch) and enforce configurable quiet hours.

4. **[Master HRMS Integration] Use ClickSend Voice Calls for High-Urgency Escalations and Blue-Collar Shift Confirmations**
   SMS messages are easily missed during emergencies or urgent shift replacements. In Master HRMS, leverage ClickSend's multi-language Voice Call engine for critical incident alerts (factory safety closures, urgent on-call shift fills) and automated interview reminders in the candidate's preferred language.
