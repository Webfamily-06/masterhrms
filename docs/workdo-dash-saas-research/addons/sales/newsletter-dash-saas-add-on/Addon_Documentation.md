# Newsletter — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/newsletter-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Newsletter – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create newsletters and manage subscriber lists in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/newsletter-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Newsletter |
| **Documented Sections** | 31 |
| **Documentation Word Count** | 551 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Sales, Invoice, Bill, Retainer, Contract, Zoom, Assets, Lead, Deal |
| **Detected UI Actions** | Send, Schedule |

---

## 2. End-to-End Functional Flow Explanation

Once installed and enabled, Newsletter appears in the left sidebar with two tabs: Send Mail and History. To launch a broadcast, a user opens Send Mail, selects a target Module (e.g., HRM, Accounting, CRM, Sales, Recruitment) and specific Sub-Module (e.g., Employee, Customer, Lead, Job Application) to dynamically resolve the intended audience, enters an Email Subject, and composes rich formatted content directly in the editor. Submitting the form dispatches the newsletter without leaving the workspace, binding it to the current workspace and creator. Afterward, teams monitor the History page to audit every past campaign, verify successful delivery counts, and spot failed sends requiring follow-up action.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Newsletter Add-On"] --> B["Navigate to Send Mail Composer"]
  B --> C["Select Target Module and Sub-Module Audience"]
  C --> D["Compose Email Subject and Rich Content"]
  D --> E["Dispatch Newsletter via System Mailer"]
  E --> F["Log Campaign Metadata and Delivery Status"]
  F --> G["Audit Sent vs Failed Statuses in History Tab"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cascading Module Audience Resolution | User selects a Module (e.g., HRM or Accounting) and Sub-Module (e.g., Employee or Customer) on Send Mail | Queries active email addresses and contextual fields from the selected module's tenant records | Populates the dynamic recipient scope and available module field options inside the composer |
| Campaign Dispatch | User submits Subject and formatted email content on Send Mail | Binds workspace and creator metadata, renders email payload, and invokes configured SMTP/mail transport for targeted recipients | Dispatches emails to resolved recipients and persists a timestamped delivery summary record |
| Delivery Status Auditing | User opens the History tab | Retrieves sent newsletter logs with creator, module context, recipient counts, and per-campaign delivery outcomes | Displays all past campaigns indicating successful delivery or flagging failed sends for remediation |
| Failure Visibility | SMTP failure or invalid email address interrupts delivery | Logs failed delivery status against the campaign record in History | Surfaces failure indicator on the History screen so admins can investigate SMTP config or retry |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Newsletters are like your personal email assistant, making it a breeze to reach out to customers, vendors, and employees. Instead of crafting each email one by one, you set the rules and content templates, and the system takes care of the rest. This automation not only saves you loads of time but also minimizes the effort required to manage your communications effectively. By using filters, you can precisely target the recipients who meet specific criteria, ensuring your message is delivered to the right audience. This streamlined approach to communication offers immense convenience and efficiency.

### How to Install the Add-On?

To Set Up the Newsletters Add-On, you can follow this link: Setup Add-On.

### How To Use The Newsletter Add-On?

- Once you purchase and install the Newsletter Add-On, go to the sidebar and search for the Newsletter Add-On. You will get to see many pages over there.
- Once you click on the Newsletter option, you will be taken to a screen where you will see two main pages: Send Mail and History.
- These two sections are all you need to create, send, and track newsletters across various modules and sub-modules.

#### Send Mail

- On the Send Mail page, you will be able to send new newsletters to users associated with different modules and sub-modules available in your system.
- First, select the module and sub-module for which you want to send the newsletter.
- Next, enter the email subject in the designated field and then write the email content or message that you want to deliver.
- After filling in the necessary details, you can send the newsletter directly from this page without needing to move to any other section.
- Please note that your newsletter will only be sent successfully if all required email credentials are already entered correctly under the Email Settings section of the system, so make sure this configuration is completed in advance to avoid failed deliveries.
- This makes it easier to share information, updates, or announcements with the relevant users in just a few clicks.

- **UI Screenshot:** `newsletter-dash1.webp` — newsletter ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newsletter-dash/newsletter-dash1.webp))

#### History

- Click on the History tab to see a list of all newsletters that have already been sent from the system.
- On this page, you will find the complete history of newsletters, along with their delivery status, so you can check whether each message was successfully delivered or not.
- If any newsletter failed to send, you will be able to see that here, allowing you to take action if necessary.
- This section helps you keep a record of all past communications, making it easier to track what was sent and when.

- **UI Screenshot:** `newsletter-dash2.webp` — newsletter ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newsletter-dash/newsletter-dash2.webp))

> [!NOTE]
> Note: Here is a list of some Add-Ons that we can easily connect to with the Newsletter Add-On.

#### General

- Sales Invoice
- Proposal
- Purchase

#### Accounting

- Customer
- Vendor

#### Assets

- Assets

#### Contract

- Contract

#### HRM

- Employee
- Leave
- Award
- Transfer
- Resignation
- Promotion
- Termination

#### CRM

- Lead
- Deal

#### Recruitment

- Interview Schedule
- Job Application

#### Retainer

- Retainer

#### Sales

- Account
- Contact
- Sales Order
- Meeting
- Call

#### Zoom Meeting

- Zoom Meeting

#### Commission

- Commission plan

#### School-Institute Management

- Student
- Admission

#### Fleet

- Driver
- Vehicle
- Vehicle Booking

#### Car Dealership

- Car purchase
- Car sale

#### Childcare Management

- Inquiries

#### Tour & Travel Management

- Tourist Inquiry
- Tourist Booking

#### Parking Management

- Parking

#### Beauty Spa Management

- Booking

#### Waste Management

- Collection Requests

#### Cleaning Management

- Cleaning Team

#### Sales Agent

- Sales Agents

#### Pharmacy Management

- Pharmacy Bill
- Pharmacy Invoice

#### Newspaper Distribution Management

- Agent

#### Garage-Workshop Management

- Service

#### Internal Knowledge

- Book

#### Property Management

- Tenant


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 6 product images and 2 documentation screenshots, Newsletter is intentionally lightweight with just two clean tabs—Send Mail (a cascading module/sub-module dropdown above Subject and rich-text body fields) and History (a compact delivery log table with success/failed indicators)—updated in v8.3 for responsive and RTL views.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Send Mail | `newsletter-dash1.webp` | newsletter | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newsletter-dash/newsletter-dash1.webp) |
| 2 | History | `newsletter-dash2.webp` | newsletter | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/newsletter-dash/newsletter-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 September 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Newsletter Add-on : Newsletter Updated
- **v7.7** (June 16th 2026) [Updated]: Add-on : Newsletter Updated
- **v2.4** (September 1st 2023) [Added]: Add-on : Newsletter Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Unsubscribe Management, Opt-In Consent Flags, and GDPR Suppression Lists

Add automatic one-click Unsubscribe links, tenant-level suppression lists, and marketing opt-in consent filtering so external broadcasts to CRM Leads, Customers, or Job Applicants comply with GDPR, CAN-SPAM, and CASL regulations.

### 6.2 [Architecture & API] Asynchronous Queue Batching, Throttling, and Bounce/Open Webhook Telemetry

Offload bulk mail dispatches to background worker queues with provider rate-limiting (SES/SendGrid/Postmark) and ingest webhook telemetry to report real open rates, click-through rates, and hard bounces in History.

### 6.3 [Workflow & Automation] Reusable Drag-and-Drop Email Templates, Scheduling, and Granular Audience Filters

Allow saving branded HTML newsletter templates, scheduling future send times, and filtering sub-module audiences by attributes (e.g., only Active Employees in Engineering, or Customers with unpaid invoices) instead of blasting entire tables.

### 6.4 [UX & UI] Test-Send Preview, Recipient Count Verification, and One-Click Failed Retry

Show an exact pre-send recipient count preview with a Send Test Email to Myself button before mass dispatch, plus a Retry Failed Recipients button directly inside the History tab.

### 6.5 [Master HRMS Integration] Targeted Workforce Announcements and Policy Acknowledgement Tracking

Integrate Newsletter with Master HRMS Org Units (Branch, Department, Location, Employment Type) to send targeted HR announcements, holiday notices, and mandatory handbook policy updates with read-receipt tracking.
