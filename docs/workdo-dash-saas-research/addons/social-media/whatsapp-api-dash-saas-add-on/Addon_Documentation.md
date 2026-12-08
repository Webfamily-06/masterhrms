# WhatsApp API — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/whatsapp-api-integration-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | WhatsApp API – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to send WhatsApp messages and manage communication in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/whatsapp-api-integration-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WhatsAppAPI |
| **Documented Sections** | 24 |
| **Documentation Word Count** | 381 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Sales, Invoice, Contract, WhatsApp, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Meta for Developers where the administrator provisions a WhatsApp Business App, generates a Permanent Access Token, and retrieves the Phone Number ID. Inside WorkDo Dash SaaS under Settings -> System Settings -> WhatsApp API, the admin enters the Phone Number ID and Access Token, then switches individual event toggles on or off across the 21 supported module groups (from General New User and Sales Invoice Status Updated to Hospital Management New Patient and Visitor Management New Visitor). During core operations, whenever an enabled domain event fires (for example, a CRM lead moves stages, a CMMS work order is assigned, or an HRM award is issued), the add-on's event listener resolves the target contact's mobile number, formats the event payload, and dispatches an authenticated HTTPS POST request to Meta's Graph API messages endpoint, delivering an instant WhatsApp alert to the stakeholder's device.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Configures Meta Business App"] --> B["Enter Phone Number ID and Permanent Token"]
  B --> C["Toggle Event Alerts Across 21 ERP Modules"]
  C --> D["ERP Lifecycle Event Fires in Dash SaaS"]
  D --> E{"Event Toggle Enabled"}
  E -->|"No"| F["Skip Outbound Dispatch"]
  E -->|"Yes"| G["Resolve Recipient Phone and POST Meta Graph API"]
  G --> H["WhatsApp Message Delivered to Stakeholder"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Credential Configuration | Admin enters WhatsApp Phone Number ID and Permanent Access Token in System Settings -> WhatsApp API and saves | Validates non-empty credential fields and persists encrypted or tenant-scoped settings for the active workspace | Displays confirmation toast and unlocks the module-grouped notification toggle panel |
| Event Subscription Management | Admin toggles specific module events (e.g., CRM Lead Moved, Documents Update Status Document, HRM New Award) on or off | Updates per-workspace notification preference flags mapped to internal Laravel/Dash event listeners | Persists toggle state immediately so subsequent ERP transactions honor the updated alert routing rules |
| Cross-Module Record Creation | User creates a record in an integrated module such as New Hospital Appointment, New Visitor, or Work Order Assigned | Event hook inspects workspace WhatsApp API configuration, confirms the specific event toggle is active, and looks up the target user or customer phone number | Constructs the event message payload and calls Meta's Cloud API messages endpoint to notify the recipient on WhatsApp |
| Invoice & Document Status Transition | Staff changes status on a Sales Invoice or Document record | Triggers the Sales Invoice Status Updated or Update Status Document listener and interpolates updated status metadata into the notification body | Sends a real-time status alert to the associated client or document owner without requiring manual follow-up |
| Invalid Token or Missing Phone Handling | An enabled event fires when the Meta Access Token is expired or the target contact lacks a valid E.164 WhatsApp number | Meta Graph API rejects the request with a 401/400 error payload; listener catches the failure to avoid rolling back the parent ERP transaction | Parent record save still succeeds, though delivery silently fails unless logged for administrator review |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Seamless integration of the WhatsApp API revolutionizes communication and user engagement within the platform. Users can now trigger WhatsApp messages based on specific events, all conveniently managed through customizable event notifications in the settings section. This feature empowers users to stay connected and informed, enhancing the efficiency of communication workflows whether it’s notifying team members of new tasks, revenue updates, user creations, invoices, proposals, appointments, or any other critical event.

### How To Install the Add-On?

To Set Up the WhatsApp API Add-On you can follow this link: Setup Add-On.

### How to use the WhatsApp API Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find WhatsApp API.
- On that page, you have to enter the WhatsApp Phone Number Id and WhatsApp Access Token, with the help of which you can send messages via WhatsApp.
- To generate the WhatsApp Permanent Access Token, you can follow this link: WhatsApp API Permanent Access Token Generation Guide Meta Token Generation Guide
- After you do this, you get a chance to choose the notifications settings. Here is the way you can enable or disable the notifications of the various Add-Ons.

- **UI Screenshot:** `whatsapp-api-dash1.webp` — whatsapp api ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-api-dash/whatsapp-api-dash1.webp))

- You can customize notification messages language wise, for example, if you want to change the message for new user notifications, you can do it here.

- **UI Screenshot:** `whatsapp-api-dash2.webp` — whatsapp api ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-api-dash/whatsapp-api-dash2.webp))

- For example: If you enable the create user setting from General, then the notification via WhatsApp will be sent to that particular user when the user is created.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Proposal
- Proposal Status Updated
- New Purchase

#### Account

- New Customer
- New Vendor

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Hrm

- New Award

#### Appointment

- New Appointment
- Appointment Status

#### CMMS

- New Supplier
- New POs
- Work Order Assigned

#### Contract

- New Contract

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### Project

- New Project
- New Task
- New Bug

#### Fix Equipment

- New Accessories
- New Asset
- New Consumables

#### Feedback

- New Template

#### School-Institute Management

- New Teacher
- New Admissions
- New Parents

#### Cleaning Management

- New Cleaning Team

#### Machine Repair Management

- New Machine
- New Repair Request

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment

#### Notes

- New Note

#### Internal Knowledge

- New Book

#### Innovation Center

- New Creativity

#### ToDo

- New To Do

#### Documents

- New Document
- Update Status Document

#### Visitor Management

- New Visitor


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** With 6 product visuals and 2 documentation screenshots, the UI lives entirely inside Settings -> System Settings rather than a standalone sidebar workspace. It presents a clean single-column credential header card (Phone Number ID, Permanent Access Token, and external Meta guide link) followed by a dense multi-section grid or accordion of toggle switches grouped into 21 module tabs/headers. Unlike newer messaging add-ons, there is no dedicated message log table, template editor screen, or live delivery-status dashboard visible in the documented layout.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the WhatsApp API Add-On? | `whatsapp-api-dash1.webp` | whatsapp api | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-api-dash/whatsapp-api-dash1.webp) |
| 2 | How to use the WhatsApp API Add-On? | `whatsapp-api-dash2.webp` | whatsapp api | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/whatsapp-api-dash/whatsapp-api-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 September 2023 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v7.6** (May 29th 2026) [Updated]: Add-on : WhatsApp API Updated
- **v7.4** (April 21st 2026) [Updated]: Add-on : WhatsAppAPI Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : WhatsApp API Updated
- **v2.7** (September 22nd 2023) [Added]: Add-on : WhatsApp API Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Approved Meta Template Variable Mapper & Delivery Webhooks

Meta Cloud API requires pre-approved HSM templates for business-initiated conversations outside the 24-hour customer service window; build a native Meta Template Sync screen that fetches approved templates, maps ERP merge fields (e.g., employee name, leave dates, invoice total) to positional {{1}}/{{2}} variables, and ingests Meta delivery/read status webhooks into an auditable dispatch log.

### 6.2 [Workflow & Automation] Asynchronous Queue Dispatch with Dead-Letter Retry

Decouple Graph API HTTP calls from synchronous ERP create/update transactions using an exponential-backoff job queue with rate-limit throttling (respecting Meta's per-number messaging tier) and a retryable dead-letter queue for failed alerts.

### 6.3 [Security & Compliance] Token Vault Encryption, Expiry Health Check & Opt-In Ledger

Encrypt stored Meta Permanent Access Tokens with envelope KMS encryption, add a one-click Test Connection validator that verifies token permissions and phone quality rating, and enforce explicit recipient WhatsApp opt-in consent before firing outbound messages.

### 6.4 [UX & UI] Searchable Event Matrix with Live Message Preview

Replace the static 21-section toggle list with a searchable, filterable event-configuration table featuring bulk enable/disable per module, a rendered WhatsApp mobile bubble preview per event, and inline test-send to an admin phone number.

### 6.5 [Master HRMS Integration] Expand HRM Coverage Beyond Awards to Full Employee Lifecycle

The documented WhatsApp API HRM group only covers New Award, omitting payroll, attendance, leave, and onboarding; in Master HRMS, connect Meta Cloud API directly to payslip release, leave approval/rejection, shift swap alerts, biometric punch anomalies, and candidate interview reminders with interactive quick-reply buttons.
