# Make — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/make-integration-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Make – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Make integration in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/make-integration-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Make |
| **Documented Sections** | 50 |
| **Documentation Word Count** | 1195 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | HRM, Account, CRM, POS, Project, Taskly, Sales, Invoice, Bill, Retainer, Contract, Super Admin, Webhook, Workflow, Zoom, LMS, Appointment, Lead, Deal |
| **Detected UI Actions** | Create, Approve, Reject, Schedule, Convert |

---

## 2. End-to-End Functional Flow Explanation

Setup starts in Make.com by creating a Scenario with a Custom Webhook module and copying the generated Make webhook URL. Inside WorkDo Dash SaaS, either a Super Admin (for platform-level events like Create User or New Subscriber) or a Company Admin (for 79+ operational modules) navigates to Settings > Make Integration, clicks Create / Add Make, chooses the target module action, selects GET, POST, or PUT, and pastes the Make webhook URL. The saved record appears in the Make Integration table displaying Action, Module Name, Method, and an Active/Inactive Status toggle. Whenever an enabled event occurs—such as creating a new user via the Create User pop-up—WorkDo immediately transmits the created entity details to Make.com, where the scenario parses the payload and orchestrates downstream external APIs, routers, and data stores.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Custom Webhook Module in Make.com Scenario"] --> B{"Login Scope in WorkDo Dash SaaS"}
  B -->|"Super Admin"| C["Select Platform Event e.g. Create User or New Subscriber"]
  B -->|"Company Admin"| D["Select From 79+ Business Module Events"]
  C --> E["Set Method GET POST PUT Paste Make URL and Activate Toggle"]
  D --> E
  E --> F["Business Action Executes in WorkDo Module"]
  F --> G["Transmit Entity Payload to Make.com Scenario"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Role-Scoped Event Catalog Load | Super Admin or Company Admin clicks Add Make / Create on Make Integration settings | Checks authenticated user role and populates the module/action dropdown with either Super Admin SaaS events or the 79+ Company Add-On triggers | Displays the context-appropriate trigger list with HTTP Method (GET/POST/PUT) and Webhook URL inputs |
| Webhook Activation Toggle | Admin flips the Status toggle switch (Active/Inactive) on an existing Make integration row | Updates the boolean `is_active` flag in database without altering stored URL or method settings | Immediately pauses or resumes event forwarding to Make.com while updating the status badge in the table |
| Real-Time Event Execution (e.g., Create User) | Admin submits the Create User modal with name, email, role, and password while a Create User Make webhook is Active | User creation listener detects active Make hook and dispatches a POST payload containing the created user fields to the Make URL | Make.com Custom Webhook receives the live JSON response instantly, kicking off downstream Make scenario modules |
| Operational & Vertical Module Trigger | Staff creates a Visitor record, converts a Recruitment candidate to employee, logs a Fix Equipment audit, or updates a Sales Invoice | Resolves active workspace Make webhooks for that action and executes the configured HTTP call | Synchronizes live ERP records into Make scenarios for multi-step transformations and third-party app updates |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Make Integration Settings is a comprehensive webhook automation system that connects your business software with Make.com (formerly Integromat) to enable seamless data synchronization and workflow automation. This system allows you to configure webhook connections for various business Add-Ons including General operations, Account management, HRM, CRM, Sales, and numerous specialized industry Add-Ons. When specific events occur in your system such as creating users, generating invoices, updating project status, or processing payments, the configured webhooks automatically send real-time data to your Make scenarios for further processing and integration with third-party applications. The system supports both Company and Super Admin access levels with different Add-On availability based on user permissions.

### How To Install The Add-On?

To Set Up the Make Add-On, you can follow this link: Setup Add-On.

### How To Use The Make Add-On ?


#### Super Admin Login – Make Integration Settings

- Super Admins can connect the system to Make by adding webhook links. This helps run actions like Create User or New Subscriber in Make when something happens in the system.
- To set it up, click the Create button on the Make settings page. Choose the action from the Add-On list like Create User or New Subscriber. Then select the request type like GET, POST, or PUT. After that, paste the webhook URL you copied from your Make account.
- All your added webhooks will show in a list with details like Add-On name, Add-On, Method, and URL. You can create new webhooks or update and delete existing ones from the same page.
- To generate the credentials you can follow this link: https://workdo.io/documents/how-to-generate-credentials-of-make/

- **UI Screenshot:** `make-dash1.webp` — Make Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/make-dash/make-dash1.webp))

#### Settings – Make Integration

- To set up a new Make integration, click the “Add Make” button on the Make integration settings page. First, select the specific Add-On from the comprehensive dropdown list that includes options from General operations like Create User, New Invoice, and Invoice Status Updated, Account management functions such as New Customer, New Bill, New Vendor, New Revenue, and New Payment, HRM Add-Ons including New Award, New Announcement, New Holidays, New Monthly Payslip, New Event, and New Employee, Leave Approve/Reject, and many other specialized Add-Ons covering areas like Recruitment, Training, Support Tickets, CRM, Sales, and industry-specific solutions.
- Next, choose the HTTP method from the dropdown options including Get, Post, or Put based on your Make scenario requirements and the type of data you want to send. Then enter the webhook URL that you copied from your Make account, this is the unique webhook URL generated when you create a webhook trigger in your Make scenario.
- After creating a record, the list displays Action, Module Name, Method, and Status (Active/Inactive). A toggle switch is provided to enable or disable the webhook by switching its status between Active and Inactive. When the webhook is set to Inactive, it will not function.
- For Company login users, the system provides access to 79 different Add-Ons covering comprehensive business operations. For Super Admin login users, the system provides access to General Add-Ons for system-wide management.

- **UI Screenshot:** `make-dash2.webp` — Make Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/make-dash/make-dash2.webp))

#### Example

- Once configured, the Make Add-On works as follows. Here is an example for which I have connected Make.
- Select the module “Create User” because I want to get the details of all the users that will be created on my site. Then, Select the Method “POST”. At last, I paste here my Make Webhook URL, which I got from my Make Account. After completing all of this, I simply clicked on the “Create” button to save all of these details.
- Then I go to the User Create page. In this Create User pop-up, I have entered some required details of the User like name, email, select role, and password. Then I clicked on the “Create” button to save all of these users’ details.
- After that, when I look at my Make Account site, I get the response of the created user with all of the details.

### Available Add-Ons By Category


#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase Invoice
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
- New Component
- New Location
- New PMS
- New Work Order

#### Contract

- New Contract

#### HRM

- New Award
- New Event
- New Announcement
- New Holidays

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
- New Meeting

#### Taskly

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Training

- New Trainer
- New Training

#### Zoom Meeting

- New Zoom Meeting

#### Portfolio

- New Portfolio
- New Portfolio Category

#### Spreadsheet

- New Spreadsheet

#### Fix Equipment

- New Accessories
- New Asset
- New Audit
- New Fix Equipment Component
- New Consumables
- New Licence
- New Fix Equipment Location
- New Maintenance
- New Category
- New Depreciation
- New Manufacturer
- New Pre Defined Kit
- New Status

#### Visitor Management

- New Visitor
- New Visit Purposes

#### WordPress WooCommerce

- New Product
- New Product Category
- New Tax

#### Feedback

- New Template
- New Feedback Rating
- New Rating

#### School

- New Admissions
- New Parents
- New Students
- New Homework
- New Subject
- New Time Table
- New Employee
- New Classroom

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### Time Tracker

- New Tracker

#### Machine Repair Management

- New Machine
- New Repair Request

#### Hospital Management

- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine
- New Specialization
- New Medicine Category
- New Bed Type
- New Ward
- New Hospital Bed
- New Medical Records

#### Internal Knowledge

- New Article
- New Book

#### Innovation Center

- New Creativity
- New Challenge
- New Category
- New Stage

#### To Do

- New To Do
- New To Do Stage

#### Documents

- New Document
- New Document Type

#### Agriculture Management

- New Agriculture Fleet
- New Agriculture Process
- New Agriculture Cycle
- New Agriculture Office
- New Agriculture Activity
- New Agriculture Service
- New Agriculture Cultivation
- New Agriculture Equipment
- New Agriculture Claim Type
- New Agriculture Department
- New Agriculture Canal
- New Agriculture Season Type
- New Agriculture Service Product
- New Agriculture User

#### Property Management

- New Property
- New Property Units
- New Tenant
- New Property Invoice
- New Property Invoice Payment

#### LMS

- New Course
- New Course Order
- New Custom Page
- New Blog

#### Beverage Management

- New Manufacturing
- New Raw Material
- New Packaging
- New Collection Center
- New Bill of Material
- New Bill Item Material

#### Courier Management

- New Branch
- New Service Type
- New Tracking Status
- New Package Category
- New Courier
- New Payment

#### Repair Management System

- New Repair Order Request
- New Repair Part
- New Repair Invoice

#### Freight Management System

- New Freight Booking Request
- New Freight Container
- New Freight Customer
- New Freight Price
- New Freight Service
- New Freight Route
- New Freight Invoice
- Update Freight Shipping Order
- Update Freight Shipping Service
- Update Freight Shipping Container

#### Contract Template

- New Contract Template
- Duplicate Contract Template

#### File Sharing

- New File

#### Garage Management

- New Fuel Type
- New Garage Category
- New Garage Vehicle
- New Service
- New Vehicle Brand
- New Vehicle Color
- New Vehicle Type
- New Job Card

#### Beauty & Spa Management

- New Beauty Service
- New Beauty Booking
- Update Working Hours

#### Insurance Management

- New Insurance
- New Policy
- New Policy Type
- New Insurance Invoice
- New Insurance Claim
- New Insurance Claim Payment

#### Document Template

- New Document Template
- Duplicate Document Template
- Convert Document Template

#### Video Hub

- New Video

#### Meeting Hub

- New Meeting
- New Meeting Task
- New Meeting Minute
- New Meeting Note


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product images and 2 documentation screenshots, Make improves modestly over WorkDo's earlier Webhook/Zapier screens by surfacing an inline Active/Inactive status switch directly in the Make Integration table (columns: Action, Module Name, Method, Status, plus Edit/Delete icons) and cleanly separating Super Admin platform hooks from Company workspace hooks. However, it still lacks delivery logs, secret headers, and Make data-structure testing tools.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Super Admin Login – Make Integration Settings | `make-dash1.webp` | Make Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/make-dash/make-dash1.webp) |
| 2 | Settings – Make Integration | `make-dash2.webp` | Make Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/make-dash/make-dash2.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 23 January 2025 | **Last Update:** 29 May 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.6** (May 29th 2026) [Updated]: Add-on : Make Updated
- **v5.8** (January 28th 2025) [Added]: Add-on : Make Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Strip Credentials from User Events and Add Make Webhook API-Key Header Support

The doc example explicitly creates a user with password and forwards user details to Make—ensure sensitive attributes (password hashes, tokens, payroll bank fields) are strictly allowlist-filtered out of payloads, and allow configuring Make's `x-make-apikey` header for authenticated webhook verification.

### 6.2 [Architecture & API] Deliver a Native Make.com Custom App with Instant Triggers and Bidirectional RPC Actions

Using raw Custom Webhooks requires manual JSON schema redetermination in Make whenever fields change. Publish an official Master HRMS Make App using Make's IML specification with Instant Triggers (auto-registered webhooks) and Action modules (Create Employee, Update Leave Status, Upload Document).

### 6.3 [Workflow & Automation] Add Conditional Payload Filters Before Dispatching to Conserve Make Operations

Make.com bills per scenario operation; firing webhooks on every trivial update wastes customer quota. Let admins attach lightweight conditions directly in Master HRMS (e.g., only fire when `department == Engineering` or `invoice_total > 1000`).

### 6.4 [Master HRMS Integration] Leverage Super Admin Scope for Automated Multi-Tenant SaaS Onboarding Orchestration

Extend the Super Admin Make hook (`New Subscriber`, `Create User`) in Master HRMS SaaS deployments to automate tenant billing CRM syncing, customer success welcome sequences, and automated onboarding workspace provisioning.
