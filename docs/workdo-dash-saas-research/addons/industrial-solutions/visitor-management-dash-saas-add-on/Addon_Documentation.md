# Visitor Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/visitor-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Visitor Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage visitors, check-ins, and visitor records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/visitor-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VisitorManagement |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 1512 words |
| **Embedded Workflow Screenshots** | 13 images |
| **Cross-Module References** | Project, Sales, Contract, System Setup, Appointment |
| **Detected UI Actions** | Create, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Reception administrators configure System Setup with allowed Compliance Types, Document Types, and Visit Purposes. When a guest arrives (or is pre-entered), staff create a Visitor Log recording contact info, Visit Purpose, and Arrival Time—which automatically generates or reuses a central profile in Manage Visitors so all downstream screens (Badges, Pre-Registration, Documents, Compliance, Incidents) can select that visitor. Reception issues a numbered Visitor Badge, records verified identity Documents with verification dates, logs safety/health Compliance clearances, and monitors active guests on the Visitors Today live timeline. Upon exit, staff record Departure Time (auto-computing Duration) and Badge Return Date, log any security Visitor Incidents with corrective actions, and analyze footfall via Daily and Purpose-wise visual reports.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Compliance Types, Document Types & Visit Purposes"] --> B["Check-In Guest via Visitor Log or Pre-Registration"]
  B --> C["Auto-Generate/Reuse Central Visitor Profile"]
  C --> D["Verify Identity Documents & Safety Compliance"]
  D --> E["Issue Tracked Visitor Badge & Plot on Live Timeline"]
  E --> F["Record Departure Time (Auto-Compute Duration) & Badge Return"]
  F --> G["Log Any Security Incidents & Analyze Daily/Purpose Reports"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| First-Time Visitor Log Auto-Provisioning | Receptionist logs a new Visitor Arrival with name, email, phone, and Visit Purpose | Checks existing visitor directory to prevent duplicate profiles, creates a reusable Visitor entity if new, and stamps Arrival Time | Populates the Manage Visitors directory, activates that visitor inside Badge/Document/Compliance/Incident dropdowns, and plots the arrival on Visitors Today Timeline |
| Departure Logging & Auto-Duration Calculation | Receptionist clicks the Departure Time action on an active Visitor Log row and submits exit timestamp | Computes elapsed difference between Arrival Time and Departure Time and closes the active on-premise session | Displays calculated Duration in the Visitor Log table and updates the live Visitors Today Timeline bar |
| Document Verification & Compliance Check | Security officer records a Visitor Document (Type, Document Number, Verification Date, Status) or Compliance entry | Links verification status and timestamp against the standardized System Setup taxonomy | Persists auditable compliance and identity records visible across the Visitor Documents and Visitor Compliance tables |
| Footfall & Purpose Analytics Rendering | Facility manager opens Visitor Reports | Aggregates historical visitor log counts by calendar day and groups visits by configured Visit Purpose categories | Renders the Daily Visitor line chart alongside the color-coded Purpose-wise pie chart (e.g., Business Meeting, Equipment Installation, Delivery Pickup) |


### Documented Data Table Schemas
- **Columns:** No, First Name, Last Name, Email, and Phone
- **Columns:** Compliance Type
- **Columns:** Document Type
- **Columns:** Visit Purpose
- **Columns:** No, First Name, Last Name, Arrival, Departure, and Duration
- **Columns:** No, Visitor, Badge Number, Issue Date, and Return Date
- **Columns:** No, Visitor, Appointment Date, and Status
- **Columns:** No, Visitor, Document Type, Document Number, Verification Date, and Status
- **Columns:** No, Visitor, Compliance Type, Compliance Date, and Status
- **Columns:** No, Visitor, Incident Date, Action Taken, and Incident Description


### Documented Lifecycle & Status Transitions
- Status from the dropdown and record the Verification Date
- Status from the dropdown and enter the Compliance Date

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Visitor Management software is a comprehensive system designed to help organizations efficiently track, manage, and monitor visitor activities. This system provides complete control over visitor registration, check-in/check-out processes, badge management, document verification, compliance tracking, and incident reporting. It includes features for pre-registration, real-time visitor timelines, automated visitor data generation, and detailed reporting with visual analytics. The section ensures security and compliance while streamlining the visitor experience through organized workflows and systematic record-keeping.

### How to Install the Add-On?

To Set Up the Visitor Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Visitor Management Add-On?


#### Manage Visitors

- The Visitors section displays a comprehensive list of all visitor records that are automatically generated when visitor logs are created in the system.
- This section serves as a central database where you can view and manage visitor information that has been collected through the visitor log entry process.
- The list page shows all visitors in a table with columns for No, First Name, Last Name, Email, and Phone.
- A “Create” button is available at the top of the page, allowing you to manually add new visitors to the system. When clicked, you can create a visitor record by entering their Name, Email, and Phone number.
- Note that visitor data is automatically generated when visitor logs are created in the Visitor Log section. Available actions include Edit and Delete for each visitor record.

- **UI Screenshot:** `visitor-management-dash1.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash1.webp))

#### System Setup

The System Setup section allows you to configure the foundational data required for the Visitor Management section. This section includes three main configuration areas that must be set up before using other parts of the system.

##### Compliance Type

- To create a new Compliance Type, click the “Create” button at the top of the compliance type page. Enter the Name for the compliance type that will be used throughout the system.
- The list page shows all compliance types with a Create button. The table displays a column for Compliance Type. Available actions include Edit and Delete for each compliance type record.

- **UI Screenshot:** `visitor-management-dash2.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash2.webp))

##### Document Type

- To add a new Document Type, click the “Create” button at the top of the document type page. Enter the Name for the document type that visitors will need to provide.
- The list page displays all document types with a Create button. The table shows a column for Document Type. You can Edit or Delete each document type record.

- **UI Screenshot:** `visitor-management-dash3.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash3.webp))

##### Visit Purpose

- To create a new Visit Purpose, click the “Create” button at the top of the visit purpose page. Enter the Name for the visit purpose that will be available for selection when logging visitors. The list page shows all visit purposes with a Create button.
- The table displays a column for Visit Purpose. Available actions are Edit and Delete for each visit purpose record.

- **UI Screenshot:** `visitor-management-dash4.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash4.webp))

#### Visitor Log

- To create a new Visitor Log entry, click the “Create” button at the top of the visitor log page. Select the Visitor from the dropdown menu (note that this dropdown will have no data until visitor log entries are created – once created, visitor data is generated and becomes available in the dropdown).
- Enter the Name, Name, Email, and Phone number. Select the Visit Purpose from the dropdown menu and record the Visitor Arrival Time.
- The list page displays all visitor logs with a Create button. The table shows columns for No, First Name, Last Name, Arrival, Departure, and Duration.

- **UI Screenshot:** `visitor-management-dash5.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash5.webp))

- Available actions include Departure Time (where you can add departure time and update the visitor log – after adding departure time, the Duration will be automatically calculated and displayed in the datatable), Edit, and Delete.

- **UI Screenshot:** `visitor-management-dash6.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash6.webp))

#### Visitor TimeLine

- The Visitor TimeLine provides a real-time overview of daily visitor activities. The page displays a title “Visitors Today” and generates the current day’s timeline of visitors showing visitor arrival and visitor departure times.
- This feature helps track visitor flow and provides a visual representation of who is currently on the premises and their movement patterns throughout the day.

- **UI Screenshot:** `visitor-management-dash7.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash7.webp))

#### Visitor Badge

- To create a new Visitor Badge record, click the “Create” button at the top of the visitor badge page.
- Select the Visitor from the dropdown menu (this dropdown will have no data until visitor log entries are created – once visitor logs are created and visitor data is generated, the data will display in this dropdown).
- Enter the Badge Number, Issue Date, and Return Date for the visitor badge. The list page shows all visitor badges with a Create button. The table displays columns for No, Visitor, Badge Number, Issue Date, and Return Date. Available actions include Edit and Delete for each visitor badge record.

- **UI Screenshot:** `visitor-management-dash8.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash8.webp))

#### Pre Registration

- To add a new Pre Registration entry, click the “Create” button at the top of the pre registration page. Select the Visitor from the dropdown menu (this dropdown will have no data until visitor log entries are created – once visitor logs are created and visitor data is generated, the data will display in this dropdown).
- Enter the Incident Date and select the Status for the pre-registration. The list page displays all pre-registrations with a Create button. The table shows columns for No, Visitor, Appointment Date, and Status. You can Edit or Delete each pre-registration record.

- **UI Screenshot:** `visitor-management-dash9.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash9.webp))

#### Visitor Documents

- To create a new Visitor Document record, click the “Create” button at the top of the visitor documents page.
- Select the Visitor from the dropdown menu (this dropdown will have no data until visitor log entries are created – once visitor logs are created and visitor data is generated, the data will display in this dropdown).
- Choose the Document Type from the dropdown menu and enter the Document Number. Select the Status from the dropdown and record the Verification Date. The list page shows all visitor documents with a Create button.
- The table displays columns for No, Visitor, Document Type, Document Number, Verification Date, and Status. Available actions include Edit and Delete for each visitor document record.

- **UI Screenshot:** `visitor-management-dash10.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash10.webp))

#### Visitor Compliance

- To add a new Visitor Compliance record, click the “Create” button at the top of the visitor compliance page.
- Select the Visitor from the dropdown menu (this dropdown will have no data until visitor log entries are created – once visitor logs are created and visitor data is generated, the data will display in this dropdown).
- Choose the Compliance from the dropdown menu to select the compliance type. Select the Status from the dropdown and enter the Compliance Date.
- The list page displays all visitor compliance records with a Create button. The table shows columns for No, Visitor, Compliance Type, Compliance Date, and Status. You can Edit or Delete each visitor compliance record.

- **UI Screenshot:** `visitor-management-dash11.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash11.webp))

#### Visitor Incidents

- To create a new Visitor Incident record, click the “Create” button at the top of the visitor incidents page. Select the Visitor from the dropdown menu (this dropdown will have no data until visitor log entries are created – once visitor logs are created and visitor data is generated, the data will display in this dropdown).
- Enter the Incident Date, specify the Action Taken, and provide a detailed Incident Description. The list page shows all visitor incidents with a Create button.
- The table displays columns for No, Visitor, Incident Date, Action Taken, and Incident Description. Available actions include Edit and Delete for each visitor incident record.

- **UI Screenshot:** `visitor-management-dash12.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash12.webp))

#### Visitor Reports

- The Visitor Reports section provides comprehensive analytics and reporting capabilities for visitor data through multiple visual representations.
- At the top of the page, the Daily Visitor Report displays a line chart that tracks visitor trends over time, showing the fluctuation in daily visitor counts across different dates, helping you identify peak visiting periods and patterns.
- The Purpose-wise Report features a colorful pie chart that breaks down visitor visits by their purpose of visit, providing a comprehensive overview of why visitors are coming to your facility.
- This chart displays multiple categories including Annual Performance Review, Business Meeting, Compliance Review, Contract Signing, Delivery Pickup, Equipment Installation, Financial Audit, Health & Safety Inspection, Legal Consultation, Maintenance Work, Partnership Discussion, Product Demonstration, Project Review, Research & Development, Sales Presentation, Security Audit, Site Inspection, Supplier Negotiation, and Vendor Meeting, providing a comprehensive overview of why visitors are coming to your facility.
- The Compliance Report section shows a pie chart with two segments – Completed (shown in blue) and Pending (shown in green) – giving you a quick visual status of visitor compliance activities.
- The Visitor Activity Report at the bottom displays a bar chart showing individual visitor activity levels. Each bar represents a different visitor (such as Amelia Thomas, Nathan Green, Charlotte Moore, Matthew Clark, Zoe Baker, Andrew King, Benjamin White, Michael Brown, Mia Gonzalez, and Harper Thompson), with the height of the bar indicating their visit frequency or activity level.
- The page includes a filter section with Start Date and End Date options for date-wise filtering. Use the Apply button to generate reports for the selected date range, or click the Reset button to clear the filter and return to default view.
- These interactive charts and reports help you analyze visitor patterns, understand visit purposes, monitor compliance status, and track individual visitor activity over specific time periods.

- **UI Screenshot:** `visitor-management-dash13.webp` — visitor management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash13.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (13 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 8 product visuals and 13 documentation screenshots (refreshed in v8.5 with responsive and RTL layouts), the interface emphasizes rapid reception data entry across focused tables for Visitors, Visitor Logs, Badges, Pre-Registration, Documents, Compliance, and Incidents. The standout visual screens are the real-time 'Visitors Today' timeline chart and the Visitor Reports view pairing a daily traffic line graph with a multi-category purpose pie chart.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Visitors | `visitor-management-dash1.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash1.webp) |
| 2 | Compliance Type | `visitor-management-dash2.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash2.webp) |
| 3 | Document Type | `visitor-management-dash3.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash3.webp) |
| 4 | Visit Purpose | `visitor-management-dash4.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash4.webp) |
| 5 | Visitor Log | `visitor-management-dash5.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash5.webp) |
| 6 | Visitor Log | `visitor-management-dash6.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash6.webp) |
| 7 | Visitor TimeLine | `visitor-management-dash7.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash7.webp) |
| 8 | Visitor Badge | `visitor-management-dash8.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash8.webp) |
| 9 | Pre Registration | `visitor-management-dash9.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash9.webp) |
| 10 | Visitor Documents | `visitor-management-dash10.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash10.webp) |
| 11 | Visitor Compliance | `visitor-management-dash11.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash11.webp) |
| 12 | Visitor Incidents | `visitor-management-dash12.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash12.webp) |
| 13 | Visitor Reports | `visitor-management-dash13.webp` | visitor management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/visitor-management-dash/visitor-management-dash13.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 January 2024 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Visitor Management Add-on : Visitor Management Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Visitor Management Updated
- **v3.3** (January 11th 2024) [Added]: Add-on : Visitor Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Fix Pre-Registration Dependency & Add Host-Initiated QR Check-In Kiosk

Decouple Pre-Registration from requiring an existing Visitor Log first so employees can pre-register brand-new guests and email them a QR pass for contactless tablet kiosk check-in and instant host arrival notifications.

### 6.2 [Security & Compliance] Emergency Evacuation Muster Roll, Watchlist Screening & NDA E-Sign

Add a one-click real-time Emergency Muster list showing everyone still inside (missing Departure Time or unreturned badge), integrate blocklist/watchlist alerts on check-in, and capture digital NDA/safety signatures plus ID photo scans.

### 6.3 [UX & UI] Unified Check-In Wizard & Thermal Visitor Pass Printing

Consolidate Visitor Log, Document check, Compliance sign-off, and Badge issuance into a single guided front-desk check-in screen with direct thermal badge printing (photo, host name, QR code, expiry).

### 6.4 [Master HRMS Integration] Employee Host Selection, Interview Candidate Sync & Facility Access Control

Connect every Visitor Log and Pre-Registration to a Master HRMS Host Employee (triggering instant Slack/email arrival alerts) and auto-create pre-registrations when HR schedules onsite Recruitment interviews.
