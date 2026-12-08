# Reminder — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Reminder |
| **Full Marketplace Title** | Reminder – Dash SaaS Add-On |
| **SEO Positioning Headline** | Automated Reminder System for Deadline and Task Alerts |
| **Slug / Product ID** | `reminder-dash-saas-add-on` (WP ID: `12339`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #57 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 98 sales · 4.8/5 (10 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 24 April 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/reminder-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/reminder-module-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Reminder |
| **Captured Media Assets** | 8 Product Images · 4 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 1129 Words |

---

## 2. Core Add-On Function

Provides a centralized, cron-driven notification and deadline alerting engine across WorkDo Dash SaaS's General and CRM modules so operational and finance teams never miss overdue invoices, customer follow-ups, or user-specific milestones. It combines hierarchical Super Admin server scheduling with company-level reminder rules supporting relative day offsets or manual dates, daily repetition, and simultaneous multi-channel dispatch across Email, Slack, Telegram, Twilio SMS, and WhatsApp API.

### Primary Roles & Actors
- **Super Admin (Platform Operator)**
- **Company Administrator**
- **Accounts Receivable / Payable Officer**
- **Sales / CRM Manager**

### Key Functional Capabilities
- Two-tier governance requiring Super Admin global activation + server-side daily cronjob setup alongside tenant-level Company Reminder Settings activation
- Cross-module entity binding covering General (Sales Invoice, Purchase Invoice, User) and CRM (Lead, Deal) sub-modules with live Module Item record pickers
- Dual scheduling engine: Default mode (offset by N days Before/After entity due date with optional Repeat Daily) and Manual mode (calendar date picker; mandatory for User sub-module)
- Multi-channel simultaneous action delivery configurable per reminder: Email (staff or custom addresses), Slack (webhook URL), Telegram (bot token/chat), Twilio SMS, and WhatsApp API
- Centralized tabular reminder registry tracking Name, Module, Sub Module, Next Trigger Date, Reminder Type, Notification Status (Pending/Success), and Active/Inactive toggle without deletion

### Cross-Module Ecosystem Touchpoints
`CRM` · `Project` · `Sales` · `Invoice` · `Super Admin` · `Superadmin` · `Webhook` · `Workflow` · `Twilio` · `Slack` · `Telegram` · `WhatsApp` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Deployment starts at the Super Admin level under Settings > Reminder Settings by enabling 'Enable Reminder Notifications' and installing the provided daily server cron command pointed at the tenant's project URL. Next, each Company Admin navigates to Company Settings > Reminder Settings and activates the Reminder Enable toggle. In core operations, staff open the Reminder page, click Create, enter a Reminder Name, pick a Module (General or CRM), Sub Module (Sales Invoice, Purchase Invoice, User, Lead, or Deal), and exact Module Item (e.g., SI-2026-02-002). They configure scheduling (Default with day count + Before/After + Repeat Daily, or Manual exact date for User/custom triggers) and attach one or more delivery channels (e.g., Slack Webhook URL + custom message, Email recipients, Twilio/Telegram/WhatsApp credentials). Upon saving, the system computes the Next Trigger Date, and the daily cron job evaluates active rules, dispatches payloads to all selected messaging channels, and flips Notification Status from Pending to Success (or advances the next trigger if Repeat Daily is on).

```mermaid
flowchart TD
  A["Super Admin Enables Reminders & Configures Daily Server Cron"] --> B["Company Admin Enables Tenant Reminder Toggle"]
  B --> C["Create Reminder & Bind Module, Sub-Module & Record Item"]
  C --> D{"Select Scheduling Mode"}
  D -->|"Default"| E["Set N Days Before/After Due Date & Repeat Daily"]
  D -->|"Manual"| F["Pick Exact Calendar Trigger Date"]
  E --> G["Attach Channels: Email, Slack, Telegram, Twilio, WhatsApp"]
  F --> G
  G --> H["Daily Cron Evaluates Due Rules, Dispatches Alerts & Marks Success"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Module & Sub-Module Cascade Selection | User selects General or CRM in the Module dropdown on the Create Reminder form | Dynamically populates Sub Module options (Sales Invoice, Purchase Invoice, User for General; Lead, Deal for CRM) and loads matching records into Module Item | Updates dependent dropdowns immediately; if User is chosen, automatically restricts Reminder Schedule to Manual mode only |
| Trigger Date Calculation on Save | User saves an active Default reminder (e.g., 3 Days After Sales Invoice due date with Repeat Daily enabled) | Reads the target entity's reference date, computes the offset timestamp, validates configured channel payloads (e.g., Slack webhook URL), and persists the rule | Adds the reminder to the centralized table with computed Next Trigger Date, Notification Status set to Pending, and Status set to Active |
| Scheduled Cron Evaluation & Multi-Channel Dispatch | Daily server cron hits the platform reminder endpoint | Queries all Active reminders whose Next Trigger Date matches today across enabled tenants and dispatches HTTP/SMTP calls to Email, Slack, Telegram, Twilio, and WhatsApp APIs | Delivers formatted alert messages to target recipients/channels and transitions Notification Status from Pending to Success (rescheduling for tomorrow if Repeat Daily is enabled) |
| Non-Destructive Pause & Resume | Admin toggles a reminder's Status from Active to Inactive in the Reminder list table | Flips the boolean active flag in the database without deleting channel credentials or schedule metadata | Excludes the rule from subsequent cron executions while preserving its configuration for future reactivation |
| Multi-Facet Table Filtering | User filters the Reminder management table by Module, Status, or Date Range | Applies composite filter predicates across stored reminders | Refreshes the table displaying filtered Name, Module, Sub Module, Next Trigger Date, Reminder Type, Notification Status, and Action controls |


---

## 5. Changelog & Version History

- **Published:** 24 April 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Reminder Add-on : Reminder Updated |
| `v8.1` | August 26th 2026 | Updated | UI Improvements in Reminder Add-on : Reminder Updated |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Reminder Updated |
| `v4.0` | April 26th 2024 | Added | Add-on : Reminder Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Support Dynamic Template Variables, Sub-Daily Precision, and Dead-Letter Retries**
   Reminders currently rely on a once-daily cron job, hardcoded message text (e.g., manually typing 'INV-00123'), and binary Pending/Success statuses with no retry visibility. Add merge tags ({{invoice_number}}, {{amount_due}}, {{days_overdue}}), minute-level queue scheduling (BullMQ/Laravel Scheduler), and per-channel delivery logs with exponential backoff retries when Slack or Twilio returns 429/5xx.

2. **[Workflow & Automation] Enable Rule-Level Reminders Across Entity Collections Instead of Single Item Selection**
   Binding a reminder to one specific Module Item (e.g., SI-2026-02-002) forces staff to manually create a new reminder for every invoice or lead. Add rule-based bulk reminders (e.g., 'All Unpaid Sales Invoices 3 days past due') with automatic stop conditions when an invoice transitions to Paid.

3. **[Security & Compliance] Centralize & Encrypt Channel Secrets Instead of Per-Reminder Token Entry**
   Entering raw Slack Webhook URLs or Telegram/Twilio tokens directly inside individual reminder records exposes credentials to every user who edits reminders and makes key rotation brittle. Store encrypted channel integrations centrally in Company Settings and reference them by alias in reminders.

4. **[Master HRMS Integration] Extend Sub-Modules to HR Compliance Deadlines (Probation, Visa/License Expiry, Appraisals)**
   Currently limited to General invoices/users and CRM leads/deals, this engine can become Master HRMS's compliance watchdog by adding HRM sub-modules for Probation End Dates, Contract Renewals, Work Permit/Visa Expiries, Certification Renewals, and Performance Review Deadlines with automatic escalation to HR and Line Managers.
