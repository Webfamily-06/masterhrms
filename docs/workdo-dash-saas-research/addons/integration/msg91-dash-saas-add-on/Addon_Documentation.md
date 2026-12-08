# MSG91 — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/msg91-add-on-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | MSG91 – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage MSG91 integration in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/msg91-add-on-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MSG91 |
| **Documented Sections** | 34 |
| **Documentation Word Count** | 648 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Projects, Taskly, Sales, Invoice, Retainer, Contract, Zoom, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, Schedule, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup requires obtaining a MSG91 AuthKey and creating an approved Sender ID inside the MSG91 portal, plus ensuring user phone numbers are populated when adding users to WorkDo Dash SaaS. Inside Settings > MSG91 Settings, the administrator enters the MSG91 AuthKey and MSG91 Sender ID, then activates desired event switches across 21 module sections—spanning General, Account, HRM, Recruitment, Taskly, Sales, Retainer, CMMS, School, CleaningManagement, VisitorManagement, and TimeTracker. During day-to-day operations, whenever a toggled activity occurs (for instance, a teacher assigns New Homework, a recruiter schedules an interview, or an employee starts a New TimeTracker session), Dash SaaS triggers MSG91's API using the configured AuthKey and Sender ID to push an instant transactional SMS to the recipient's phone.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Generate AuthKey and Approved Sender ID in MSG91 Portal"] --> B["Ensure Phone Number Populated on User Creation"]
  B --> C["Enter MSG91 AuthKey and Sender ID in System Settings"]
  C --> D["Configure Event Toggles Across 21 Module Categories"]
  D --> E["User Triggers Event e.g. Interview Homework or Tracker"]
  E --> F["Invoke MSG91 API with AuthKey Sender ID and Mobile"]
  F --> G["Deliver Transactional SMS Over Indian Telecom Routes"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| MSG91 Credentials Setup | Admin enters MSG91 AuthKey and MSG91 Sender ID in Settings > MSG91 Settings and saves | Stores workspace MSG91 API authentication header and 6-char DLT Sender ID | Enables outbound MSG91 integration and reveals the 21-module notification toggle matrix |
| HRM & Recruitment Event Notification | HR grants a New Award or Recruitment logs a New Candidate, Interview Schedule, or Convert To Employee | Checks active MSG91 event toggle, reads target phone number, and sends transactional payload to MSG91 API | Candidate or employee receives immediate mobile SMS notification with appointment or onboarding details |
| Vertical Operations Alert (School, Visitor, TimeTracker) | Staff creates a School New Homework/Admission, registers a New Visitor, or logs a TimeTracker New Tracker entry | Event listener evaluates MSG91 toggle state and dispatches alert via configured Sender ID | Parents, hosts, or project supervisors receive instant SMS confirmation without opening the web portal |
| Commercial & Field-Service Alert | User updates a Sales Invoice status, assigns a CMMS Work Order, or confirms a Cleaning Booking | Triggers MSG91 outbound HTTP call with event summary for the associated customer or technician | Delivers immediate transactional confirmation via Indian DLT-compliant routing |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The MSG91 Add-On enables automated SMS notifications across multiple Add-Ons by integrating your platform with the MSG91 messaging service. Once activated, it allows administrators to send real-time alerts, reminders, and updates via text messages to users, employees, or clients. With customizable templates and dynamic variables, each notification can be tailored to suit specific events or Add-Ons like HRM, Projects, Invoices, CRM, and more. This Add-On is especially useful for improving communication, ensuring timely updates, and maintaining a professional touch through branded SMS delivery using your registered Sender ID.

### How To Install the Add-On?

To Set Up the MSG91 Add-On, you can follow this link: Setup Add-On.

> [!NOTE]
> Note: You need to add your phone number while creating the user to have access to the MSG91 Add-On.

### How to use the MSG91 Add-On?

- After purchasing the MSG91 Add-On, go to the settings and find the MSG91 Settings from the available options.
- Inside the MSG91 settings, you will find fields where you need to enter two credentials: MSG91 AuthKey and MSG91 Sender ID, which are necessary for enabling message sending through MSG91’s system.
- To obtain your MSG91 AuthKey, visit this link: https://msg91.com/help/api/where-can-i-find-my-authentication-ke and follow the instructions provided on the page to locate your authentication key.
- To create a new Sender ID that will be used for delivering messages, visit: https://msg91.com/help/sender-id/how-to-add-sender-id-in-msg91 and complete the steps given.
- Once you have entered both the AuthKey and Sender ID into the fields in system settings, notification toggle switches will become available for various Add-Ons, turning these on ensures notifications are sent when any related activity occurs.
- Navigate to the Notification Templates section and click on the MSG91 tab, which will display all the Add-On notifications templates that can send out notifications via MSG91 integration.
- Here, you can change the default notification messages for each Add-On based on your preferred language, and the system also shows the list of supported variables that can be inserted into the message templates.
- You can select a notifications template (like Create User, New Invoice, New Proposal, etc.), choose a language, and edit the message format using the dynamic variables listed to personalize each notification message.
- After editing a template, click Save to apply the changes, this customized message will then be used each time that specific event triggers a notification through MSG91.
- If you enable the Create User notification from the General settings tab, a message will automatically be sent via MSG91 to the new user as soon as their account is created.

- **UI Screenshot:** `msg91-dash1.webp` — MSG91 Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/msg91-dash/msg91-dash1.webp))

- **UI Screenshot:** `msg91-dash2.webp` — MSG91 Add-On ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/msg91-dash/msg91-dash2.webp))

#### Here is the list of Add-Ons and their notifications.


#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Account

- New Customer
- New Vendor
- New Revenue

#### Appointment

- New Appointment
- Appointment Status

#### CMMS

- Work Order Request
- New Supplier
- New POs
- Work Order Assigned
- New Component
- New Location
- New Pms

#### Contract

- New Contract

#### Hrm

- New Award

#### Lead

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Recruitment

- New Candidate
- Interview Schedule
- Convert To Employee
- New Job Posting

#### Retainer

- Create Retainer
- New Retainer Payment

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### Taskly

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Training

- New Trainer

#### ZoomMeeting

- New Zoom Meeting

#### Portfolio

- New Portfolio

#### Spreadsheet

- New Spreadsheet

#### FixEquipment

- New Accessories
- New Asset
- New Audit
- New Fix Equipment Component
- New Consumables
- New Licence
- New Fix Equipment Location
- New Maintenance

#### VisitorManagement

- New Visitor

#### WordPressWoocommerce

- New Product

#### School

- New Admissions
- New Parents
- New Students
- New Homework
- New Subject
- New Time Table

#### CleaningManagement

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### TimeTracker

- New Tracker

#### MachineRepairManagement

- New Machine
- New Repair Request

#### HospitalManagement

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine

#### FormBuilder

- New Form
- Convert To Modal

#### Timesheet

- New Timesheet

#### Notes

- New Note

#### Internal knowledge

- New Article
- New Book

#### InnovationCenter

- New Creativity
- New Challenge
- New Category

#### ToDo

- New To Do
- Complete To Do

#### Documents

- New Document


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 6 product screenshots and 2 documentation images, MSG91 presents a clean System Settings configuration form (AuthKey + Sender ID) above an extensive 21-category toggle checklist. Notably, its HRM notification list in documentation is surprisingly narrow (listing only 'New Award', omitting Monthly Payslip and Leave Approve/Reject that appear in the main SMS and Click Send add-ons), and its UI has no TRAI DLT Flow ID / Template ID mapping fields—an essential operational requirement for Indian commercial SMS.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How to use the MSG91 Add-On? | `msg91-dash1.webp` | MSG91 Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/msg91-dash/msg91-dash1.webp) |
| 2 | How to use the MSG91 Add-On? | `msg91-dash2.webp` | MSG91 Add-On | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/msg91-dash/msg91-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 13 March 2025 | **Last Update:** 11 February 2026
- **Tracked Releases in Master Changelog:** 1
- **v6.1** (March 21st 2025) [Added]: Add-on : MSG91 Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Add Mandatory TRAI DLT Entity ID and Per-Event MSG91 Flow ID Mapping

Under India's TRAI DLT regulations, MSG91 blocks free-text SMS APIs unless every message maps to a pre-approved DLT Template ID / MSG91 Flow ID (`POST /api/v5/flow/`) with structured `##var1##` variables. Add a DLT Entity ID field in Settings and per-event Flow ID + variable-mapping fields so Indian tenants do not face silent carrier scrubbing.

### 6.2 [Master HRMS Integration] Expand HRM Triggers Beyond 'New Award' to Payslips, Leave, Attendance & OTP Auth

MSG91's documented HRM section only fires on 'New Award', missing core Indian HR scenarios. In Master HRMS, add MSG91 Flow triggers for Monthly Payslip Published, Leave Approved/Rejected, Biometric Attendance Punch Missing, Full & Final Settlement Ready, and MSG91 OTP Widget verification for employee login/ESS password resets.

### 6.3 [Architecture & API] Integrate MSG91 Balance Check, Webhook Delivery Logs, and WhatsApp Fallback

Surface real-time MSG91 SMS credit balance inside Settings to prevent sudden payroll-day outages, capture MSG91 DLR webhook statuses (`Delivered`, `DLT Rejected`, `DND Blocked`), and allow automatic MSG91 WhatsApp fallback if SMS is DND-blocked.

### 6.4 [UX & UI] Fix Misleading Copy ('MSG91 Workspace') and Provide Pre-Packaged DLT Template Text

Marketing copy erroneously references 'receive alerts right in your MSG91 workspace' (copied from Slack). Replace with clear Indian DLT onboarding helpers providing copy-pasteable approved sample templates for every Master HRMS event so customers get fast TRAI DLT approval.
