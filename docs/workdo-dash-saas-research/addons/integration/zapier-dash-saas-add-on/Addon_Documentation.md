# Zapier — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/zapier-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Zapier – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to automate workflows and connect apps with Zapier in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/zapier-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Zapier |
| **Documented Sections** | 45 |
| **Documentation Word Count** | 1148 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | HRM, Account, POS, Project, Taskly, Sales, Invoice, Bill, Retainer, Contract, Webhook, Workflow, Zapier, Slack, Zoom, LMS, Appointment |
| **Detected UI Actions** | Create, Edit, Delete, Schedule, Convert, Assign |

---

## 2. End-to-End Functional Flow Explanation

To set up the integration, the administrator first creates a Zap in Zapier using a Catch Hook trigger to generate a unique Zapier webhook URL. Inside WorkDo Dash SaaS, they navigate to Settings > System Settings > Zapier Settings, click Add Zapier, pick the source Add-On event from the categorized dropdown (e.g., Recruitment > New Candidate or General > New Sales Invoice), select the HTTP verb (GET, PUT, or POST), and paste the Zapier hook URL. Whenever that event triggers during day-to-day operations, WorkDo immediately pushes the event payload to Zapier, which executes downstream Zap steps—such as appending rows to Google Sheets, posting alerts in Slack, or creating cards in Notion/Trello.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Catch Hook Trigger in Zapier"] --> B["Copy Generated Zapier Webhook URL"]
  B --> C["Open Settings / Zapier Settings and Click Add Zapier"]
  C --> D["Select Module Event Method GET PUT POST and Paste URL"]
  D --> E["User Performs Trigger Action in WorkDo Module"]
  E --> F["Push Event Payload to Zapier Catch Hook"]
  F --> G["Zapier Executes Downstream Multi-App Actions"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Zapier Hook Registration | Admin clicks Add Zapier, selects an Add-On event and HTTP method, enters the Zapier Catch Hook URL, and saves | Validates inputs and writes the event-to-URL mapping to the Zapier settings table for the active workspace | Displays the newly configured Zap trigger row in the Zapier Settings table with Edit and Delete controls |
| Recruitment & HR Trigger Execution | Recruiter schedules an interview, converts a candidate to employee, or HR publishes an award/holiday | Event listener resolves matching Zapier hooks and transmits JSON/form payload via configured HTTP method | Zapier receives the trigger payload and kicks off downstream onboarding actions (e.g., Slack welcome post, Google Workspace account request) |
| Commerce, LMS & Feedback Trigger Execution | Customer places an LMS course order, updates an appointment status, or submits a Feedback rating | Dispatches contextual order/feedback payload to the registered Zapier endpoint | Downstream Zaps update marketing lists, sync CRM spreadsheets, or log NPS ratings in BI sheets |
| Trigger Update or Removal | Admin edits an existing Zapier entry to swap URLs/methods or deletes a deprecated Zap link | Updates or deletes the stored hook binding in workspace settings | Event dispatcher immediately ceases calls to the deleted hook or routes future payloads to the new Zap URL |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Introducing Zapier, the ultimate workflow automation platform that effortlessly connects thousands of popular apps, from Google Sheets to Slack, Shopify, Trello, Airtable, and many more. With Zapier, you can create automated workflows, known as Zaps, in just minutes, bringing your favorite apps together for increased efficiency. Say goodbye to the complexities of tool integration as Zapier simplifies the process, empowering your team to collaborate seamlessly and supercharge productivity. Experience a smoother, more impactful workflow with Zapier.

### How To Install The Add-On?

To Set Up the Zapier Add-On, you can follow this link: Setup Add-On.

### How To Use The Zapier Add-On?

- Once you purchase the Add-On, navigate to the settings page, click on system settings, and find Zapier Settings.
- To create a new Zapier, click on the “Add Zapier” button.
- First of all, you have to choose the Add-On from the list given.
- Secondly, you have to choose the method between “Get”, “Put”, and “Post”.
- To generate the Zapier Webhook URL, you can follow this link: https://docs.wpuserregistration.com/docs/user-registration-zapier/
- At last, you have to enter the Zapier Webhook URL, and your work will be done.

- **UI Screenshot:** `zapier-dash1.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash1.webp))

Here, I will explain to you an example of how to work the Zapier Add-On.

First of all, go to System Settings and scroll down until you find Zapier Settings. Then click on Zapier Settings, and here you can see the list of Add-Ons data that are connected to the Zapier Add-On.

You can see one “Create” button right side of this page. Click on this button and you will see a pop-up box.

In this box, you can see the first field, Method. From this Method Selection box, you can choose the Method to connect the Zapier Webhook call, like GET, PUT, and POST.

- The POST Method is the most commonly used in Zapier. It is used to send data (like user info, updates, or notifications) to another server. This is perfect for tasks like creating new records in a connected app.
- The GET Method is used to retrieve data or trigger an action on another server using parameters in the URL. It’s generally used when you only need to notify or fetch something without sending a lot of data. For example, pinging a service or checking a status.

Moving forward in this, you can see the Method fields. From this Method Selection box, you can choose the Method to connect the Zapier Webhook call, like GET or POST.

And last field, you can see the URL fields. In this field, you need to enter your Zapier Webhook URL on which you want to see the Created User details. Without this URL, you can not get a Zapier call. In this URL field, I add my webhook URL to get information about the User.

On the right side of this page, you can also see a toggle switch button. This toggle switch allows you to enable or disable Zapier. When the toggle is green, Zapier is active and will work properly. When you toggle it off, the Zapier becomes inactive. You can use this toggle to control whether Zapier is currently active or not in your system.

The Edit button allows you to modify the Zapier configuration, including the module, method, and URL. The Delete button allows you to remove the Zapier webhook record from the system. Together, these controls help you manage whether the webhook is active and keep its configuration up to date.

Here, I copied my Zapier webhook URL from one Zapier site, and I pasted this URL in my Zapier settings.

- **UI Screenshot:** `zapier-dash2.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash2.webp))

- **UI Screenshot:** `zapier-dash3.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash3.webp))

- **UI Screenshot:** `zapier-dash4.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash4.webp))

- **UI Screenshot:** `zapier-dash5.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash5.webp))

- **UI Screenshot:** `zapier-dash6.webp` — zapier ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash6.webp))

> [!NOTE]
> Note: Here is a list of some Add-Ons that we can easily connect to with the Zapier Add-On.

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

#### HRM

- New Award
- New Announcement
- New Holidays
- New Event

#### Recruitment

- New Job Posting
- New Candidate
- Interview Schedule
- Convert To Employee

#### Retainer

- New Retainer
- New Retainer Payment

#### Training

- New Training
- New Trainer

#### Zoom Meeting

- New Zoom Meeting

#### Taskly

- New Project
- New Milestone
- New Task
- Task Stage Update
- New Task Comment
- New Bug

#### Contract

- New Contract

#### Sales

- New Quote
- New Sales Order
- New Meeting

#### LMS

- New Course
- New Course Order
- New Custom Page
- New Blog

#### CMMS

- New Location
- New Workorder
- New Component
- New Pms
- New Supplier
- New Pos
- Work Order Request

#### Appointment

- New Appointment
- Appointment Status Update

#### Feedback

- New Template
- New Rating

#### Spreadsheet

- New Spreadsheet

#### WordPress (WooCommerce)

- New Product
- New Product Category
- New Tax

#### Fix Equipment

- New Asset
- New Accessories
- New Category
- New Component
- New Consumables
- New Depreciation
- New Licence
- New Location
- New Maintenance
- New Manufacturer
- New Pre Defined Kit
- New Status
- New Audit

#### Portfolio

- New Portfolio
- New Portfolio Category

#### Agriculture Management

- New Agriculture Fleet
- New Agriculture Process
- New Agriculture Equipment
- New Agriculture Claim Type
- New Agriculture Cycle
- New Agriculture Department
- New Agriculture Office
- New Agriculture Canal
- New Agriculture Season Type
- New Agriculture Service Product
- New Agriculture Crop
- New Agriculture User
- New Agriculture Cultivation
- Assign Cultivation Activity
- New Agriculture Services

#### School-Institute Management

- New Employee
- New Addmissions
- New Parents
- New Students
- New Classroom
- New Homework
- New Subject
- New Time Table

#### Cleaning Management

- New Cleaning Team
- New Cleaning Booking
- New Cleaning Invoice

#### Machine Repair Management

- New Machine
- New Repair Request

#### Property Management

- New Property
- New Property Units
- New Tenant
- New Property Invoice
- New Property Invoice Payment

#### Hospital Management

- New Specialization
- New Medicine Category
- New Bed Type
- New Ward
- New Hospital Bed
- New Doctor
- New Patient
- New Hospital Appointment
- New Hospital Medicine
- New Medical Records

#### Time Tracker

- New Tracker

#### Beverage Management

- New Manufacturing
- New Raw Material
- New Packaging
- New Collection Center
- New Bill of Material
- New Bill Item Material

#### Visitor Management

- New Visitor
- New Visit Reason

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

#### ToDo

- New To Do Stage
- New To Do

#### Contract Template

- New Contract Template
- Duplicate Contract Template

#### Innovation Center

- New Challenge Category
- New Creativity Stage
- New Creativity Status
- New Challenges
- New Creativity

#### File Sharing

- New File

#### Internal knowledge (KB)

- New Book
- New Article

#### Garage-Workshop Management

- New Fuel Type
- New Garage Category
- New Garage Vehicle
- New Service
- New Vehicle Brand
- New Vehicle Color
- New Vehicle Type
- New Job Card

#### Beauty Spa Management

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

#### Documents

- New Document
- New Document Type

#### Document Template

- New Document Template
- Duplicate Document Template
- Convert Document Template

#### Video Hub

- New Video
- New Video Comment

#### Meeting Hub

- New Meeting
- New Meeting Task
- New Meeting Minute
- New Meeting Note


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product images and 6 documentation screenshots, the Zapier Add-On mirrors the compact System Settings CRUD pattern of the generic Webhook add-on: a top Add Zapier action button over a listing table of configured Add-On/Method/URL entries, backed by a modal form for binding events. It operates strictly as an outbound webhook wrapper rather than a native OAuth Zapier App Directory connector, so users do not authenticate via Zapier UI or configure inbound Zapier actions.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use The Zapier Add-On? | `zapier-dash1.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash1.webp) |
| 2 | How To Use The Zapier Add-On? | `zapier-dash2.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash2.webp) |
| 3 | How To Use The Zapier Add-On? | `zapier-dash3.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash3.webp) |
| 4 | How To Use The Zapier Add-On? | `zapier-dash4.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash4.webp) |
| 5 | How To Use The Zapier Add-On? | `zapier-dash5.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash5.webp) |
| 6 | How To Use The Zapier Add-On? | `zapier-dash6.webp` | zapier | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/zapier-dash/zapier-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 17 August 2023 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Zapier Add-on : Zapier Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Zapier Updated
- **v6.3** (May 14th 2025) [Updated]: Add-on : Zapier Updated
- **v2.2** (August 18th 2023) [Added]: Add-on : Zapier Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Build a Certified Native Zapier App (OAuth2 + REST Hooks + Inbound Actions)

WorkDo's Zapier add-on is merely a one-way Catch Hook wrapper requiring users to paste raw URLs and lacking inbound actions. For Master HRMS, publish an official Zapier Platform integration supporting OAuth 2.0, automatic REST Hook subscription lifecycle (subscribe/unsubscribe), Sample Data retrieval for field mapping, and inbound Actions (Create Candidate, Log Attendance, Update Employee).

### 6.2 [Workflow & Automation] Eliminate Event Catalog Drift Across Automation Connectors

Comparing WorkDo's Webhook, Zapier, n8n, Pabbly, and Make docs reveals inconsistent event catalogs (e.g., Zapier lists Feedback but omits CRM Lead/Deal headings listed in Webhook). Drive all automation connectors from a single authoritative Domain Event Registry so every new HRMS event automatically becomes available everywhere.

### 6.3 [UX & UI] Add One-Click Send Sample Payload for Effortless Zap Field Mapping

Zapier's Catch Hook wizard requires a real test request before users can map fields. Add a Send Sample Payload button next to each registered trigger so admins do not have to create dummy employees or fake invoices just to train their Zap.

### 6.4 [Master HRMS Integration] Publish Pre-Built Zapier Templates for High-Value HR Journeys

Ship curated one-click Zap templates tailored to Master HRMS—such as New Hire -> Provision Google Workspace + Invite to Slack + Assign Laptop Ticket, and Offboarding Initiated -> Revoke SaaS Licenses + Export Final Timesheet.
