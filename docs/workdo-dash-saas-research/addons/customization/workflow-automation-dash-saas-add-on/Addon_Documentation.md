# Workflow Automation — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/workflow-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Workflow – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to automate tasks and streamline business processes in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/workflow-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Workflow |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 766 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, POS, Project, Taskly, Sales, Invoice, Webhook, Workflow, Twilio, Slack, Telegram, WhatsApp, Lead, Deal |
| **Detected UI Actions** | Create, Search, Edit, Delete, Send, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Administrators open Workflow Automation and click Create to author a named automation rule. They select the source Module (e.g., General, Accounting, HRM, CRM, Taskly/Project, POS, Lead), which dynamically populates eligible Event/Sub-Module triggers (e.g., Sales Invoice created, Leave Approve/Reject, Lead to Deal Conversion) and reveals trigger-specific schema fields. Next, they stack one or more Condition rows choosing Field, Operator ('is', '=', '>', etc.), and comparison Value (such as Total Amount > 500 and Tax = GST). Finally, they multi-select one or more Actions (Send Email Notification to specific Staff, Send Slack Notification, Telegram, Twilio, WhatsApp API) and fill each action's recipient/channel parameters. Once saved and active, whenever the matching domain event fires anywhere in WorkDo Dash SaaS, the automation listener evaluates all conditions against the event payload and—if every condition passes—executes all configured notification channels simultaneously.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Name Workflow & Select Module + Domain Event Trigger"] --> B["Stack Field-Operator-Value Conditions"]
  B --> C["Configure Multi-Channel Actions: Email, Slack, Telegram, Twilio, WhatsApp"]
  C --> D["Activate Rule in Workflow Management Table"]
  D --> E["Domain Event Fires in ERP Module e.g. Sales Invoice or HRM Leave"]
  E --> F{"All Configured Conditions Met?"}
  F -->|"No"| G["Skip Execution & Remain Idle"]
  F -->|"Yes"| H["Dispatch All Selected Multi-Channel Notifications"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cascading Module -> Event -> Condition Field Loading | Admin selects a Module (e.g., General or HRM) and Event (e.g., Sales Invoice or Leave Approve/Reject) in the Workflow Builder | Resolves the event's registered schema fields, supported operators, and available action templates | Dynamically updates the Event dropdown and Condition Field options so only valid attributes for that entity can be chosen |
| Multi-Action Configuration Panel | Admin multi-selects Email, Slack, and WhatsApp API in the Actions selector | Mounts channel-specific parameter sub-forms (Staff picker/recipient type for Email, webhook/channel for Slack, phone/template for WhatsApp) | Allows independent customization of recipients and message payloads for each concurrent action within one rule |
| Runtime Event Condition Evaluation | A Sales Invoice is created with Total Amount = 750 and Tax = GST while the 'High-Value Sales Invoice Notification' rule is active | Event listener loads active workflows for `General::SalesInvoice::Created` and evaluates predicate chain (750 > 500 AND 'GST' == 'GST') | Evaluates true and triggers immediate dispatch of both Staff Email to John Doe and Slack channel alert |
| Workflow Registry Governance | Admin searches, edits, toggles status, or deletes a workflow row on the main management table | Updates or removes the active event listener subscription rule in the database | Refreshes the 8-column table (Workflow Name, Module, Sub Module, Conditions, Actions, Status, Created, Action) and adjusts live trigger behavior immediately |


### Documented Data Table Schemas
- **Columns:** Workflow Name, Module, Sub Module, Conditions, Actions, Status, Created and Action showing all your created workflows


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Workflow Automation is a powerful system designed to help organizations automate routine tasks and notifications across multiple business modules. It enables you to define rule-based workflows that automatically trigger actions when specific conditions are met during business events.

With Workflow Automation, you can eliminate manual follow-ups and ensure timely communication by sending automated notifications through multiple channels such as Email, Slack, Telegram, Twilio, WhatsApp API, and more. The system reacts to events like invoice creation, project updates, lead generation, POS orders, HR activities, and other operational processes—keeping your team informed and responsive at all times.

### How To Install The Add-On?

To Set Up the WorkFlow Add-On, you can follow this link: Setup Add-On.

### How To Use The Workflow Add-On?


#### Workflow Management

- To add a new workflow, click the “Create” button at the top of the workflow page. Enter a meaningful name in the Name field. This name helps you easily identify the purpose of the workflow, such as “High Value Invoice Notification” or “New Lead Alert”.
- select the Module from the dropdown which includes options like General, Project, Accounting, Lead, HRM, POS.
- Then choose the Event from the dropdown which changes based on your selected module, such as Sales Invoice, Purchase Invoice, Project, Lead, Deal, POS, The available fields and conditions will dynamically update according to the selected sub module.
- The Condition section allows you to define rules that must be met before actions are executed. For each condition:
  - Field: Select a field related to the chosen sub module (e.g., Total Amount, Tax, Customer, Status).
  - Condition Operator: Choose from =, !=, >, <,>=, <=< /li>
  - Value: Enter the value to compare against. Or you can select the the value from dropdown
- You can click the “Add Condition” button to add multiple conditions for the same sub module. All conditions are evaluated using AND logic, meaning every condition must be true.
- In the Action section, select the Action Types one or more actions from the multi-select dropdown: Email, Slack, Telegram, Twilio, WhatsApp API Below the action selector, enter a Message in the textarea. This message will be used across all selected notification channels.
- Email Configuration: Select Recipient Type as Custom to manually enter an Email address, or Staff to notify a selected staff member. Then enter the Message to be sent.
- Twilio Configuration: Select Recipient Type as Custom to manually enter a Mobile Number, or Staff to notify a selected staff member. Then enter the Message to be sent.
- Telegram Configuration: Enter the Telegram Access Token and Telegram ChatID, then enter the Message to be sent.
- Slack Configuration: Enter the Slack Webhook URL, then enter the Message to be sent.
- WhatsApp API Configuration: Select Recipient Type as Custom to manually enter a Mobile Number, or Staff to notify a selected staff member. Also enter the WhatsApp Access Token and Phone Number ID, then enter the Message to be sent.
- The list page features Search, and Filters buttons at the top. The table displays columns for Workflow Name, Module, Sub Module, Conditions, Actions, Status, Created and Action showing all your created workflows. You can use the Edit action to modify existing workflows or Delete action to remove workflows that are no longer needed.

- **UI Screenshot:** `workflow-dash1.webp` — workflow ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/workflow-dash/workflow-dash1.webp))

- **UI Screenshot:** `workflow-dash2.webp` — workflow ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/workflow-dash/workflow-dash2.webp))

#### Example Workflow Setup

- Scenario: High-Value Sales Invoice Notification
- Module: General
- Sub Module: Sales Invoice

##### Conditions:

- 1. Field: Total Amount Operator: > Value: 500
- 2. Field: Tax Operator: = Value: GST

##### Selected Actions:

- Send Email Notification
  - Type: Staff
  - Staff: John Doe
- Send Slack Notification
  - Webhook URL: https://hooks.slack.com/…
- Send Telegram Notification
  - Access Token: 123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11
  - Chat ID: @channel_name
- Send Twilio Notification
  - Type: Custom
  - Number: +1234567890
- Send WhatsApp API Notification
  - Type: Custom
  - Number: +1234567890

##### Result:

When a Sales Invoice is created under the General module, the system checks:

- If Total Amount > 500
- And Tax = GST

If both conditions are met, all configured notifications (Email, Slack, Telegram, Twilio, WhatsApp API) are automatically triggered.

#### Available Modules & Sub Modules

For example, if you enable the create user setting from General, then the notification via Workflow Automation will be sent to that particular user when the user is created.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Accounting

- New Customer
- New Revenue
- New Vendor

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Taskly

- Project

#### Account

- Customer Payment
- Vendor Payment
- Revenue
- Expense

#### Lead

- Lead
- Deal

So, this is how you can use Workflow Automation Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 5 product screenshots and 2 documentation screenshots, Workflow Automation offers a clean form-driven rule builder rather than a freeform node-graph canvas. Its primary screen is an 8-column tabular registry summarizing conditions and actions per rule, paired with a stepped Create form where choosing Module and Event progressively unlocks condition rows and channel-specific action cards (recently updated for responsive and RTL layouts).

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Workflow Management | `workflow-dash1.webp` | workflow | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/workflow-dash/workflow-dash1.webp) |
| 2 | Workflow Management | `workflow-dash2.webp` | workflow | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/workflow-dash/workflow-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Workflow Automation Add-on : Workflow Automation Updated
- **v7.5** (May 13th 2026) [Updated]: Add-on : Workflow Automation Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Workflow Automation Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : Workflow Automation Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Support Record-Mutation Actions, Multi-Step Approval Routing, OR/Group Logic & Delays

Current actions are exclusively outbound notifications (Email, Slack, Telegram, Twilio, WhatsApp)—workflows cannot mutate ERP state (e.g., auto-assign owner, update status, create a follow-up task, trigger a webhook) nor model OR condition groups or delayed waits. Add internal mutation actions, HTTP Webhook POST actions, AND/OR condition groups, and time-delayed follow-up branches.

### 6.2 [Architecture & API] Introduce Async Queue Execution, Execution Run History Logs, and Dry-Run Testing

Synchronously invoking external Slack/Twilio/WhatsApp HTTP APIs inside the main ERP transaction degrades page latency and risks silent failures without trace logs. Dispatch workflow actions asynchronously via a durable job queue, log every execution run (payload, condition pass/fail breakdown, channel HTTP status, latency), and add a 'Test Workflow' simulator using sample records.

### 6.3 [UX & UI] Provide Pre-Built Recipe Templates and Dynamic Field Merge Tokens in Action Messages

Provide one-click starter templates (e.g., 'Notify Finance on High-Value Invoices', 'Alert Manager on Leave Request') and an autocomplete token picker (`{{employee.name}}`, `{{leave.days}}`, `{{invoice.total}}`) so admins do not write static alert messages.

### 6.4 [Master HRMS Integration] Orchestrate End-to-End HR Lifecycle Automations Across Onboarding, Attendance & Payroll

Beyond basic HRM triggers (Payslip, Award, Event, Leave), Master HRMS workflows should listen to Employee Hired, Probation Approaching, 3 Consecutive Late Punches, Expense Over Policy Cap, Resignation Submitted, and Appraisal Overdue—automatically creating IT/HR onboarding tasks, escalating approvals up the org chart, and posting webhook events to Identity Providers (Okta/Entra ID).
