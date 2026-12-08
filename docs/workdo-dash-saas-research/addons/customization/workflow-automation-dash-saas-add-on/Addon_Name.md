# Workflow Automation — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Workflow Automation |
| **Full Marketplace Title** | Workflow Automation – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Workflow Automation Software for Business Processes |
| **Slug / Product ID** | `workflow-automation-dash-saas-add-on` (WP ID: `3672`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #14 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 204 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 September 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/workflow-automation-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/workflow-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Workflow |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 16 Sections · 766 Words |

---

## 2. Core Add-On Function

Serves as WorkDo Dash SaaS's event-driven, no-code business rule and notification orchestration engine, automating cross-module alerts whenever core operational records are created or updated. By combining module-specific lifecycle triggers (across General, Accounting, HRM, CRM, Taskly/Project, Lead, and POS), multi-condition boolean filtering (e.g., Total Amount > 500 AND Tax = GST), and simultaneous multi-channel action dispatch (Email, Slack, Telegram, Twilio, WhatsApp API), it eliminates repetitive manual status follow-ups.

### Primary Roles & Actors
- **Company Operations / ERP Administrator**
- **Finance / CRM / HR Process Owner**
- **Staff & External Notification Recipients**

### Key Functional Capabilities
- No-code step-by-step Workflow Builder defining Workflow Name, source Module, dynamic Event/Sub-Module trigger, stacked Conditions, and multi-select Actions
- Broad event-trigger catalog spanning General (New User, New Sales Invoice, Sales Invoice Status Updated, New Sales Proposal), Accounting/Account (New Customer, New Revenue, New Vendor, Customer/Vendor Payment, Revenue, Expense), HRM (New Monthly Payslip, New Award, New Event, Leave Approve/Reject), CRM/Lead (New Lead, Lead to Deal Conversion, New Deal, Lead Moved), Taskly (Project), and POS
- Dynamic multi-condition rule evaluator supporting field-level operators (is, equal, >, etc.) stacked with AND evaluation (e.g., Total Amount > 500 AND Tax = GST)
- Simultaneous multi-channel action execution per workflow trigger dispatching customized messages across Email (to Staff or custom recipients), Slack, Telegram, Twilio SMS, and WhatsApp API
- Centralized Workflow Management table listing Workflow Name, Module, Sub Module, Conditions, Actions, Status, Created date, and Search/Edit/Delete controls

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `POS` · `Project` · `Taskly` · `Sales` · `Invoice` · `Webhook` · `Workflow` · `Twilio` · `Slack` · `Telegram` · `WhatsApp` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Administrators open Workflow Automation and click Create to author a named automation rule. They select the source Module (e.g., General, Accounting, HRM, CRM, Taskly/Project, POS, Lead), which dynamically populates eligible Event/Sub-Module triggers (e.g., Sales Invoice created, Leave Approve/Reject, Lead to Deal Conversion) and reveals trigger-specific schema fields. Next, they stack one or more Condition rows choosing Field, Operator ('is', '=', '>', etc.), and comparison Value (such as Total Amount > 500 and Tax = GST). Finally, they multi-select one or more Actions (Send Email Notification to specific Staff, Send Slack Notification, Telegram, Twilio, WhatsApp API) and fill each action's recipient/channel parameters. Once saved and active, whenever the matching domain event fires anywhere in WorkDo Dash SaaS, the automation listener evaluates all conditions against the event payload and—if every condition passes—executes all configured notification channels simultaneously.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Cascading Module -> Event -> Condition Field Loading | Admin selects a Module (e.g., General or HRM) and Event (e.g., Sales Invoice or Leave Approve/Reject) in the Workflow Builder | Resolves the event's registered schema fields, supported operators, and available action templates | Dynamically updates the Event dropdown and Condition Field options so only valid attributes for that entity can be chosen |
| Multi-Action Configuration Panel | Admin multi-selects Email, Slack, and WhatsApp API in the Actions selector | Mounts channel-specific parameter sub-forms (Staff picker/recipient type for Email, webhook/channel for Slack, phone/template for WhatsApp) | Allows independent customization of recipients and message payloads for each concurrent action within one rule |
| Runtime Event Condition Evaluation | A Sales Invoice is created with Total Amount = 750 and Tax = GST while the 'High-Value Sales Invoice Notification' rule is active | Event listener loads active workflows for `General::SalesInvoice::Created` and evaluates predicate chain (750 > 500 AND 'GST' == 'GST') | Evaluates true and triggers immediate dispatch of both Staff Email to John Doe and Slack channel alert |
| Workflow Registry Governance | Admin searches, edits, toggles status, or deletes a workflow row on the main management table | Updates or removes the active event listener subscription rule in the database | Refreshes the 8-column table (Workflow Name, Module, Sub Module, Conditions, Actions, Status, Created, Action) and adjusts live trigger behavior immediately |


---

## 5. Changelog & Version History

- **Published:** 01 September 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Workflow Automation Add-on : Workflow Automation Updated |
| `v7.5` | May 13th 2026 | Updated | Add-on : Workflow Automation Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Workflow Automation Updated |
| `v2.4` | September 1st 2023 | Added | Add-on : Workflow Automation Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Support Record-Mutation Actions, Multi-Step Approval Routing, OR/Group Logic & Delays**
   Current actions are exclusively outbound notifications (Email, Slack, Telegram, Twilio, WhatsApp)—workflows cannot mutate ERP state (e.g., auto-assign owner, update status, create a follow-up task, trigger a webhook) nor model OR condition groups or delayed waits. Add internal mutation actions, HTTP Webhook POST actions, AND/OR condition groups, and time-delayed follow-up branches.

2. **[Architecture & API] Introduce Async Queue Execution, Execution Run History Logs, and Dry-Run Testing**
   Synchronously invoking external Slack/Twilio/WhatsApp HTTP APIs inside the main ERP transaction degrades page latency and risks silent failures without trace logs. Dispatch workflow actions asynchronously via a durable job queue, log every execution run (payload, condition pass/fail breakdown, channel HTTP status, latency), and add a 'Test Workflow' simulator using sample records.

3. **[UX & UI] Provide Pre-Built Recipe Templates and Dynamic Field Merge Tokens in Action Messages**
   Provide one-click starter templates (e.g., 'Notify Finance on High-Value Invoices', 'Alert Manager on Leave Request') and an autocomplete token picker (`{{employee.name}}`, `{{leave.days}}`, `{{invoice.total}}`) so admins do not write static alert messages.

4. **[Master HRMS Integration] Orchestrate End-to-End HR Lifecycle Automations Across Onboarding, Attendance & Payroll**
   Beyond basic HRM triggers (Payslip, Award, Event, Leave), Master HRMS workflows should listen to Employee Hired, Probation Approaching, 3 Consecutive Late Punches, Expense Over Policy Cap, Resignation Submitted, and Appraisal Overdue—automatically creating IT/HR onboarding tasks, escalating approvals up the org chart, and posting webhook events to Identity Providers (Okta/Entra ID).
