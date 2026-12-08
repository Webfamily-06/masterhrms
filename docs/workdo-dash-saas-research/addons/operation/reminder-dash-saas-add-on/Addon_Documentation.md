# Reminder — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/reminder-module-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Reminder Module – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage reminders and notifications in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/reminder-module-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Reminder |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 1129 words |
| **Embedded Workflow Screenshots** | 4 images |
| **Cross-Module References** | CRM, Project, Sales, Invoice, Super Admin, Superadmin, Webhook, Workflow, Twilio, Slack, Telegram, WhatsApp, Lead, Deal |
| **Detected UI Actions** | Create, Schedule, Search, View, Edit, Delete, Send |

---

## 2. End-to-End Functional Flow Explanation

Deployment starts at the Super Admin level under Settings > Reminder Settings by enabling 'Enable Reminder Notifications' and installing the provided daily server cron command pointed at the tenant's project URL. Next, each Company Admin navigates to Company Settings > Reminder Settings and activates the Reminder Enable toggle. In core operations, staff open the Reminder page, click Create, enter a Reminder Name, pick a Module (General or CRM), Sub Module (Sales Invoice, Purchase Invoice, User, Lead, or Deal), and exact Module Item (e.g., SI-2026-02-002). They configure scheduling (Default with day count + Before/After + Repeat Daily, or Manual exact date for User/custom triggers) and attach one or more delivery channels (e.g., Slack Webhook URL + custom message, Email recipients, Twilio/Telegram/WhatsApp credentials). Upon saving, the system computes the Next Trigger Date, and the daily cron job evaluates active rules, dispatches payloads to all selected messaging channels, and flips Notification Status from Pending to Success (or advances the next trigger if Repeat Daily is on).

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Module & Sub-Module Cascade Selection | User selects General or CRM in the Module dropdown on the Create Reminder form | Dynamically populates Sub Module options (Sales Invoice, Purchase Invoice, User for General; Lead, Deal for CRM) and loads matching records into Module Item | Updates dependent dropdowns immediately; if User is chosen, automatically restricts Reminder Schedule to Manual mode only |
| Trigger Date Calculation on Save | User saves an active Default reminder (e.g., 3 Days After Sales Invoice due date with Repeat Daily enabled) | Reads the target entity's reference date, computes the offset timestamp, validates configured channel payloads (e.g., Slack webhook URL), and persists the rule | Adds the reminder to the centralized table with computed Next Trigger Date, Notification Status set to Pending, and Status set to Active |
| Scheduled Cron Evaluation & Multi-Channel Dispatch | Daily server cron hits the platform reminder endpoint | Queries all Active reminders whose Next Trigger Date matches today across enabled tenants and dispatches HTTP/SMTP calls to Email, Slack, Telegram, Twilio, and WhatsApp APIs | Delivers formatted alert messages to target recipients/channels and transitions Notification Status from Pending to Success (rescheduling for tomorrow if Repeat Daily is enabled) |
| Non-Destructive Pause & Resume | Admin toggles a reminder's Status from Active to Inactive in the Reminder list table | Flips the boolean active flag in the database without deleting channel credentials or schedule metadata | Excludes the rule from subsequent cron executions while preserving its configuration for future reactivation |
| Multi-Facet Table Filtering | User filters the Reminder management table by Module, Status, or Date Range | Applies composite filter predicates across stored reminders | Refreshes the table displaying filtered Name, Module, Sub Module, Next Trigger Date, Reminder Type, Notification Status, and Action controls |


### Documented Data Table Schemas
- **Columns:** Name (reminder title), Module, Sub Module, Next Trigger Date (the upcoming scheduled date for the reminder), Reminder Type (Default or Manually), Notification Status (Pending or Success), Status (Active or Inactive), and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Reminder Add-On is a powerful notification tool that allows companies to create and automate reminders across key modules, including General and CRM. Reminders can be scheduled automatically or manually and delivered through multiple notification channels such as Email, Slack, Telegram, Twilio, and WhatsApp API. With Super Admin enabling the required server configuration, the system ensures timely, automated notifications reach the right people, every time.

### How To Install The Add-On?

To Set Up the Reminder Add-On, you can follow this link: Setup Add-On.

### How To Use The Reminder Add-On?


#### Superadmin – Settings

- To configure reminder settings from the super admin side, navigate to Settings and locate the “Reminder Settings” section. Here, you must first enable the Enable Reminder Notifications toggle to allow reminder notifications globally for all users across the system.
- Once the toggle is enabled, you need to set up a cron job on your server to ensure reminders are sent out automatically on a daily basis. Follow the steps provided under the “Reminder Cronjob Instruction” carefully to configure the cron job correctly on your server.
- Set up the cron job using the command provided to schedule it to run once every day.
- Replace the domain placeholder in the example URL with your actual project path, as shown in the example URL provided on the settings page.
- This configuration is essential for the automated daily processing and delivery of reminder notifications across all companies and users in the system.

- **UI Screenshot:** `reminder-dash1.webp` — Superadmin Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash1.webp))

#### Company – Settings

- To configure reminder settings from the company side, navigate to Settings and locate the Reminder Settings section. Here, you can enable the Reminder Enable toggle to start receiving timely notifications about your work through your selected sources.
- Please note that to use the Reminder Notifications functionality, you must first inform your Super Admin to configure and set up the required cron job on the server, as this setup is essential to activate the module.
- Once the Super Admin has completed the configuration, your reminder notifications will begin processing automatically on a daily basis, keeping you updated on your work across all selected sources.

- **UI Screenshot:** `reminder-dash2.webp` — Company Settings ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash2.webp))

#### Reminder Management

- To add a new reminder, click the “Create” button on the reminder page. In the Reminder Details section, enter the Reminder Name, then select a Module from the dropdown. Two modules are available: General and CRM.
- If you select the General module, the Sub Module dropdown will display three options: Sales Invoice, Purchase Invoice, and User. Selecting Sales Invoice or Purchase Invoice will show a Module Item field to pick the specific invoice. If you select a user, it will display a Module Item field that lists all users.
- Note: that if you select User as the sub-module, only the Manually scheduling option will be available under Reminder Schedule.
- If you select the CRM module, a Sub Module dropdown will appear with two options: Lead or Deal. Once a sub-module is selected, a Module Item dropdown will appear, allowing you to choose a specific lead or deal record to link the reminder to.
- In the Reminder Configuration section, choose the Reminder Schedule type using the radio button options. Select Default to define automatic scheduling, or Manually to set a specific date.
- If you select Default, two additional fields will appear, enter the number of days, and select the Day Type for automatic scheduling. If you select Manually, a date picker field will appear where you can choose the exact reminder date.
- The Enable Processing panel on the right contains a Repeat Daily toggle. When enabled, the system will automatically send the notification every day until the reminder is manually disabled.
- In the Actions section, select an Action Type from the dropdown. Available notifications are Email, Slack, Telegram, Twilio, and WhatsApp API. Each selection reveals a dedicated configuration panel below.
- Important Note: Each action type will only appear in the dropdown if its corresponding Add-On has been enabled in your settings. If a particular option is not visible, ensure the relevant Add-On is activated before creating the reminder
- For the Email action, an Email Configuration panel will appear. Choose the Recipient Type, either Custom (to enter a specific email address) or Staff (to select from your staff list), then fill in the Recipient Email field and compose your Message.
- For the Slack action, a Slack Configuration panel will appear. Enter the Slack Webhook URL and compose the Message to be sent to the configured Slack channel.
- For the Telegram action, a Telegram Configuration panel will appear. Provide the Telegram Access Token and the Telegram ChatID, then compose your Message.
- For the Twilio action, a Twilio Configuration panel will appear. Select the Recipient Type: Custom or Staff, then enter the Phone Number and compose the Message for the SMS.
- For the WhatsApp API action, a WhatsApp API Configuration panel will appear. Select the Recipient Type: Custom or Staff, then enter the recipient’s Phone Number and compose the Message to be delivered via the WhatsApp API.
- Once all details, configurations, and actions are filled in, click the “Create” button at the bottom right to save the reminder, or click “Cancel” to discard the changes.

- **UI Screenshot:** `reminder-dash3.webp` — Reminder Management - Create ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash3.webp))

- The Manage Reminders page displays all created reminders in a table with columns for Name (reminder title), Module, Sub Module, Next Trigger Date (the upcoming scheduled date for the reminder), Reminder Type (Default or Manually), Notification Status (Pending or Success), Status (Active or Inactive), and Actions.
- Use the Search bar to find specific reminders by name, and apply filters using the Module dropdown, Status dropdown, and Date Range picker. Click Apply to activate the filters or Clear to reset them.
- With the help of the Actions column, use the View Logs icon to review the delivery history of a reminder, the Edit icon to modify the reminder details, and the Delete icon to permanently remove the reminder.
- When you click View Logs opens the Reminder Logs modal, which displays the reminder’s Name, Module, Sub Module, and Type. It also shows a summary of Total Logs, Success, and Failed delivery counts. The Log History table below lists each delivery attempt with its Action Type (e.g., Email), Sent At date, Status (Success or Failed), and any Error message if the delivery was unsuccessful.

- **UI Screenshot:** `reminder-dash4.webp` — Reminder Management - View Logs ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash4.webp))

#### Example Reminder Workflow


##### Reminder Details

- Reminder Name: Overdue Sales Invoice Payment Reminder
- Module → General
- Sub Module → Sales Invoice
- Module Item → SI-2026-02-002

##### Reminder Configuration

- Reminder Schedule → Default
- Days → 3
- Day Type → After
- Repeat Daily → Enabled

##### Selected Actions:


##### Send Slack Notification

- Webhook URL → https://hooks.slack.com/services/…
- Message → “Payment follow-up required for INV-00123. Check the CRM for details.”

##### Result:

Once the reminder is saved and activated, the system schedules the first trigger to occur 3 days after the due date.

##### Available module & Sub Modules

General:

- Sales Invoice
- Purchase Invoice
- User

CRM:

- Lead
- Deal


---

## 4. Visual Flow & Documentation Screenshot Inventory (4 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 8 product images and 4 doc screenshots, the interface separates one-time technical setup (a toggle + copyable cron command snippet under Settings) from day-to-day rule management. The main Reminder page uses a dense 8-column operational table (Name, Module, Sub Module, Next Trigger Date, Reminder Type, Notification Status, Status toggle, Actions) with search and module/status/date filters, paired with a cascading Create form that dynamically reveals channel-specific credential boxes (Slack webhook, Telegram token, Twilio phone, Email staff picker) as delivery methods are checked.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Superadmin – Settings | `reminder-dash1.webp` | Superadmin Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash1.webp) |
| 2 | Company – Settings | `reminder-dash2.webp` | Company Settings | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash2.webp) |
| 3 | Reminder Management | `reminder-dash3.webp` | Reminder Management - Create | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash3.webp) |
| 4 | Reminder Management | `reminder-dash4.webp` | Reminder Management - View Logs | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/reminder-dash/reminder-dash4.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 April 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Reminder Add-on : Reminder Updated
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in Reminder Add-on : Reminder Updated
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Reminder Updated
- **v4.0** (April 26th 2024) [Added]: Add-on : Reminder Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Support Dynamic Template Variables, Sub-Daily Precision, and Dead-Letter Retries

Reminders currently rely on a once-daily cron job, hardcoded message text (e.g., manually typing 'INV-00123'), and binary Pending/Success statuses with no retry visibility. Add merge tags ({{invoice_number}}, {{amount_due}}, {{days_overdue}}), minute-level queue scheduling (BullMQ/Laravel Scheduler), and per-channel delivery logs with exponential backoff retries when Slack or Twilio returns 429/5xx.

### 6.2 [Workflow & Automation] Enable Rule-Level Reminders Across Entity Collections Instead of Single Item Selection

Binding a reminder to one specific Module Item (e.g., SI-2026-02-002) forces staff to manually create a new reminder for every invoice or lead. Add rule-based bulk reminders (e.g., 'All Unpaid Sales Invoices 3 days past due') with automatic stop conditions when an invoice transitions to Paid.

### 6.3 [Security & Compliance] Centralize & Encrypt Channel Secrets Instead of Per-Reminder Token Entry

Entering raw Slack Webhook URLs or Telegram/Twilio tokens directly inside individual reminder records exposes credentials to every user who edits reminders and makes key rotation brittle. Store encrypted channel integrations centrally in Company Settings and reference them by alias in reminders.

### 6.4 [Master HRMS Integration] Extend Sub-Modules to HR Compliance Deadlines (Probation, Visa/License Expiry, Appraisals)

Currently limited to General invoices/users and CRM leads/deals, this engine can become Master HRMS's compliance watchdog by adding HRM sub-modules for Probation End Dates, Contract Renewals, Work Permit/Visa Expiries, Certification Renewals, and Performance Review Deadlines with automatic escalation to HR and Line Managers.
