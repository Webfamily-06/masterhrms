# Telegram — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Telegram |
| **Full Marketplace Title** | Telegram – Dash SaaS Add-On |
| **SEO Positioning Headline** | Telegram Notification Integration for Bot Alert Delivery |
| **Slug / Product ID** | `telegram-dash-saas-add-on` (WP ID: `2932`) |
| **Primary Category** | Social Media (`social-media`) |
| **All Categories** | Social Media |
| **Catalog Popularity Rank** | #66 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 77 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 29 May 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/telegram-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/telegram-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Telegram |
| **Captured Media Assets** | 7 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 57 Sections · 784 Words |

---

## 2. Core Add-On Function

The Telegram Add-On integrates the Telegram Bot API into WorkDo Dash SaaS to stream real-time operational alerts into a designated Telegram chatbot, private chat, or team group channel. Covering 22 core and vertical modules—including HRM payroll and leave approvals, Recruitment, Rotas shift changes, Fleet maintenance, Double Entry journals, and Support Tickets—it delivers zero-SMS-cost push alerts for teams that standardize on Telegram for mobile operations. With 77 sales and updates through v7.6, it serves as an accessible, low-latency broadcast channel for distributed workforces.

### Primary Roles & Actors
- **Workspace System Administrator**
- **Telegram Bot Owner (BotFather Creator)**
- **Operations & HR Team Channel Members**
- **Project & Fleet Coordinators**
- **Support Desk Supervisors**

### Key Functional Capabilities
- Single-toggle Telegram Bot API integration configured via Bot Access Token and target Telegram ChatID
- Broad 22-module notification matrix spanning General, Account, Appointment, CMMS, Contract, Fleet, HRM, CRM, POS, Recruitment, Retainer, Rotas, Sales, Support Ticket, Project, Training, vCard, Zoom Meeting, Double Entry, Commission, Hotel & Room Management, and Workflow
- Deep workforce event coverage including HRM (New Monthly Payslip, New Award, New Event, Leave Approve/Reject), Recruitment (New Job Application, Interview Schedule, Convert To Employee, New Job), and Rotas (RotaLeave Approve/Reject, New Rota, Rotas Time Change, New Availabilities)
- Instant push formatting directly to Telegram chats or group channels without per-message carrier fees
- Inline onboarding documentation links to BotFather authorization and ChatID discovery guides

### Cross-Module Ecosystem Touchpoints
`HRM` · `Account` · `CRM` · `POS` · `Project` · `Sales` · `Double Entry` · `Invoice` · `Retainer` · `Contract` · `Workflow` · `Telegram` · `Zoom` · `LMS` · `Support Ticket` · `Appointment` · `Assets` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Setup starts outside Dash SaaS by creating a bot via Telegram BotFather to obtain an HTTP Access Token and retrieving the target user or group ChatID. In Dash SaaS under Settings -> System Settings -> Telegram Settings, the admin flips the Telegram Integration toggle on, inputs the Access Token and Telegram ChatID, and selects which events across the 22 module categories should emit alerts. During daily operations, actions such as approving an HRM leave request, scheduling a Recruitment interview, updating a Rota time, logging a Fleet booking payment, or posting a Double Entry journal entry trigger the Telegram dispatcher, which calls Telegram's sendMessage Bot API endpoint to post instant text alerts into the configured Telegram chat.

```mermaid
flowchart TD
  A["Create Bot via BotFather and Copy ChatID"] --> B["Enable Toggle in System Settings Telegram"]
  B --> C["Save Bot Access Token and ChatID"]
  C --> D["Configure Event Toggles Across 22 Modules"]
  D --> E["ERP or HRM Action Occurs in Workspace"]
  E --> F["Check Active Toggle and Format Alert Text"]
  F --> G["POST Telegram Bot API sendMessage"]
  G --> H["Alert Appears in Target Telegram Chat"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Bot Integration Activation | Admin enables the Telegram Integration toggle and enters Bot Access Token and Telegram ChatID | Stores bot credentials and target destination ID in tenant settings and activates the Telegram notification channel | Renders saved confirmation and exposes the 22-module notification preference grid |
| HRM & Rotas Event Notification | HR Manager generates a New Monthly Payslip, approves/rejects Leave, or modifies a Rota shift time | Event listener verifies the corresponding HRM or Rotas toggle is enabled and formats summary text with employee/shift details | Posts an instant alert message via the Telegram Bot into the configured ChatID |
| Recruitment Pipeline Alert | Recruiter logs a New Job Application, schedules an Interview, or triggers Convert To Employee | Recruitment hook constructs a bot payload containing candidate and stage transition metadata | Sends real-time hiring progression update to the Telegram channel so hiring stakeholders stay aligned |
| Financial & Operations Broadcast | Accountant posts a New Journal Entry, Commission Receipt, Retainer Payment, or Sales Invoice update | Financial event observer evaluates active toggles and dispatches an HTTPS request to Telegram Bot API sendMessage | Delivers structured confirmation message inside Telegram immediately upon record save |
| Bot Permission or ChatID Mismatch | An enabled event executes when the bot has been removed from the target group or the ChatID is malformed | Telegram Bot API returns HTTP 400/403 (chat not found or bot blocked); dispatcher handles the exception non-blockingly | Core Dash SaaS transaction completes without interruption, while the alert fails to appear in Telegram |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 29 May 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.6` | May 29th 2026 | Updated | Add-on : Telegram Updated |
| `v7.4` | April 21st 2026 | Updated | Add-on : Telegram Updated |
| `v1.3` | Jun 30th 2023 | Added | Add-on : Telegram Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Multi-Channel Routing & Per-User Telegram Account Linking**
   Replace the single workspace-wide ChatID with department-level channel routing (e.g., Finance alerts to Finance group, CMMS work orders to Maintenance group) plus a /start deep-link token onboarding flow that links individual employees' personal Telegram ChatIDs so confidential HRM payslips and leave decisions never leak into a shared group chat.

2. **[Workflow & Automation] Interactive Inline Keyboard Approvals via Bot Webhooks**
   Upgrade from one-way sendMessage broadcasts to bidirectional Telegram webhooks with inline Approve/Reject callback buttons, enabling managers to approve leave requests, rota swaps, or expense claims directly inside Telegram with signed state verification.

3. **[Security & Compliance] PII Redaction & Sensitive Payload Guardrails**
   Prevent sensitive compensation figures (New Monthly Payslip, Commission Receipt, Double Entry journals) from being broadcast in cleartext to multi-member Telegram groups by adding per-event privacy masks and mandatory deep-link-only notifications that require authenticated Master HRMS login to view amounts.

4. **[UX & UI] MarkdownV2 Template Designer & Live Test Ping**
   Add a Send Test Message button next to the Bot Token and ChatID inputs to verify bot membership immediately during setup, paired with a rich MarkdownV2 template builder supporting deep links back to the exact ERP/HRMS record.

5. **[Master HRMS Integration] Field-Staff Daily Attendance & Shift Digest Bot**
   Integrate Telegram into Master HRMS as a lightweight mobile companion for deskless teams—delivering morning shift schedules from Rotas, one-tap availability check-ins, and instant interview panel reminders with calendar attachments.
