# Machine Repair Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/machine-repair-management-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Machine Repair Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage machine repairs and maintenance in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/machine-repair-management-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MachineRepairManagement |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1193 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Inventory, Workflow |
| **Detected UI Actions** | View, Create, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Service managers begin by cataloging client or plant machinery under Machine Management (recording manufacturer, model, installation date, and Active/Inactive status) and attaching ongoing Customer Service Agreements, Machine Warranties, and Machine Insurance Policies. When a breakdown occurs, coordinators log a Repair Request selecting the target Machine, customer details, issue description, and 3-tier Priority Level—auto-generating a `#MRR00001` ticket in `Pending` status plotted on the Dashboard FullCalendar. Managers assign a staff technician and track status through `In Progress` to `Completed`; upon completion, the system automatically pushes the finalized record into Repair History for recurring failure analysis and preventive service planning.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Register Industrial Machines (Manufacturer, Model, Install Date)"] --> B["Attach Service Agreements, Warranties & Insurance Policies"]
  B --> C["Log Breakdown Repair Request (MRR00001) with Priority"]
  C --> D["Schedule on FullCalendar & Assign Field Technician"]
  D --> E["Track Execution (Pending to In Progress to Completed)"]
  E --> F["Auto-Populate Permanent Machine Repair History"]
  F --> G["Analyze Failure Patterns & Dashboard Status Distribution"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Repair Request Logging & Calendar Sync | Dispatcher clicks Create on Repair Request, chooses an Active Machine, enters customer info and Priority Level, and saves | Auto-generates sequential ticket ID (#MRR00001), initializes status to Pending, and indexes Request Date for calendar rendering | Displays the ticket in the Repair Requests table, increments Pending Requests KPI, and renders the job event on the Dashboard FullCalendar |
| Staff Assignment & Status Progression | Admin assigns a technician and updates status from Pending to In Progress and Completed | Updates technician workload tracking and evaluates completion hook triggers | Recalculates the Status Distribution pie chart and transitions ticket counts across Pending, In Progress, and Complete KPI cards |
| Automatic Repair History Archiving | A Repair Request transitions to Completed status | Automatically copies Machine, Customer Name, assigned Technician, and Date of Request into the completed Repair History ledger | Makes the intervention permanently visible in Repair History for per-machine failure frequency and technician performance reviews |
| Coverage & Policy Verification | Coordinator opens Service Agreement, Warranty Management, or Insurance Management View action for a machine | Retrieves coverage period, provider, policy number, and contract terms bound to the customer or machine record | Displays active warranty, service contract, or insurance coverage details to guide billable vs. covered repair decisions |


### Documented Data Table Schemas
- **Columns:** No, Machine Name, Manufacturer, Model, Installation Date, Status, and Action
- **Columns:** ID (auto-generated like #MRR00001), Machine, Customer Name, Staff, Date of Request, Priority Level, Status, and Action
- **Columns:** Machine, Customer Name, Technician, Date of Request, and action
- **Columns:** Customer, Agreement Date, Coverage Details, Details, and Action
- **Columns:** Machine, Warranty Provider, Warranty Period, Coverage Details, and Action
- **Columns:** Machine, Insurance Provider, Policy Number, Insurance Period, Premium Amount, and Action


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Machine Repair Management System is a comprehensive software solution designed to help businesses efficiently manage machine maintenance, repair requests, and service operations. The system provides tools for tracking machines, managing repair requests with priority levels, assigning staff members, maintaining service agreements. It includes a dashboard with real-time analytics, calendar integration for scheduling, and complete repair history tracking to ensure smooth operations and customer satisfaction.

### How to Install the Add-On?

To Set Up the Machine Repair Management Add-On, you can follow this link: Setup Add-On.

### How to Use The Machine Repair Management Add-On?


#### Machine Repair Dashboard

- The dashboard serves as your main control center, providing instant access to key information and performance metrics for your machine repair operations.
- On the dashboard, you will find Statistics Cards display Total Repair Requests, Complete Requests, In Progress Requests, and Pending Requests, giving you an immediate overview of your current workload.
- The Repair Request Calendar uses FullCalendar integration to show all repair requests organized by date, making it easy to plan and schedule your repair activities. This calendar view helps you visualize your upcoming work and manage resource allocation effectively.
- The Status Distribution section displays a pie chart showing completed, in-progress, and pending requests, along with a list of recent requests.
- The Quick Actions provide shortcuts to essential functions, including See Machine Inventory, View Repair Requests, and Check History Reports, allowing you to navigate quickly to frequently used features.
- The Priority Breakdown section displays a visual summary of your repair requests categorized by urgency level – Critical, Medium, and Low – helping you prioritize your workload effectively.
- The Compliance Alerts prominently highlight time-sensitive issues, including Expired Warranties and Expired Insurance, ensuring you stay on top of critical compliance requirements.
- At the bottom of the dashboard, summary cards show the total count for Warranties, Agreements, and Insurance policies. Clicking on any of these cards will redirect you directly to the respective page for detailed information and management.

- **UI Screenshot:** `machine-repair-management-dash1.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash1.webp))

#### Machine Management

- Machine management is the foundation of your repair system, where you maintain detailed records of all equipment under your care.
- To create a new Machine, click the “Create” button. Fill in the Machine Name, select the Manufacturer, enter the Model information, set the Installation Date, choose the Status as either “Active” or “Inactive”, and provide a Description of the machine.
- The table displays columns for No, Machine Name, Manufacturer, Model, Installation Date, Status, and Action. Available actions include View, Edit, and Delete.
- Machine Status Management helps you track equipment availability. Active status means the machine is operational and available for service, while Inactive status indicates the machine is out of service or decommissioned.
- When you click “View”, you can view all machine details. The “Edit” action allows you to modify machine information, and “Delete” removes the machine record from the system.

- **UI Screenshot:** `machine-repair-management-dash2.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash2.webp))

#### Repair Request

- Repair Request management handles the entire workflow from initial customer requests to completion, with priority-based processing and staff assignments.
- To create a new Repair Request, click the “Create” button. Select the Machine from the dropdown (which loads from your Machine records), enter the Customer Name and Customer Email, select the Technician Staff (dropdown from Staff Users), the Priority Level as Low, Medium, or High, and provide a Description of Issue.
- The table shows columns for ID (auto-generated like #MRR00001), Machine, Customer Name, Staff, Date of Request, Priority Level, Status, and Action. Available actions are View, Edit, and Delete.
- The Request Workflow follows a specific process: Initial Creation sets the status to “Pending”, then an Admin assigns a staff member to handle the request, Progress Tracking updates the status to “In Progress” when work begins, and Completion sets the status to “Completed” when a diagnosis.
- When you click “Start Progress”, the status will change to “In Progress”. After that, you will see the “Complete” button, and when clicked, the status will change to “Completed”. The “View” button allows you to view the complete request details, while the “Edit” action enables you to update the request information, and the “Delete” button is used to delete the repair request.

- **UI Screenshot:** `machine-repair-management-dash3.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash3.webp))

#### Repair History

- Repair History provides a complete record of all completed machine repair activities, serving as a valuable reference for tracking machine performance and service patterns.
- The list page displays a table with columns for Machine, Customer Name, Technician, Date of Request, and action. This Page only shows completed machine repair history data, ensuring you have a clean record of finished work.
- The repair history automatically populates when repair requests are marked as completed, creating a permanent record of all maintenance and repair activities. This information is valuable for tracking machine reliability, technician performance, and maintenance patterns over time.
- You can use this historical data to identify recurring issues, plan preventive maintenance, and analyze the performance of different machines and technicians in your operation.

- **UI Screenshot:** `machine-repair-management-dash4.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash4.webp))

#### Service Agreement

- Service Agreement management helps you maintain contracts with customers, defining coverage terms and service periods for ongoing maintenance relationships.
- To create a new Service Agreement, click the “Create” button. Select the Customer, set the agreement period, fill in the Coverage Details that specify what services are included, and add any additional Details about the agreement terms.
- The table displays columns for Customer, Agreement Date, Coverage Details, Details, and Action. Available actions include Edit and Delete.
- Service agreements help you manage ongoing customer relationships and ensure a clear understanding of service coverage. The “View” button allows you to view the Customer, Agreement Date, Details, and Coverage Details. When you click “Edit”, you can modify the service agreement. The “Delete” action removes the service agreement from your records.
- These agreements serve as reference documents when processing repair requests and help ensure that services provided align with contracted coverage details.

- **UI Screenshot:** `machine-repair-management-dash5.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash5.webp))

#### Warranty Management

- Warranty Management allows you to store and track warranty information for all your machines, ensuring that you never miss an expiry date and can quickly verify coverage details when needed.
- To create a new Warranty record, click the “Create” button. Select the Machine from the dropdown (which loads from your Machine records), enter the Warranty Provider, set the Warranty Period, and enter detailed Coverage Details.
- The table displays columns for Machine, Warranty Provider, Warranty Period, Coverage Details, and Action. Available actions are View, Edit, and Delete. The “View” button allows you to view the Machine, Warranty Provider, Warranty Period, and Coverage Details. The “Edit” action allows you to modify warranty information, and “Delete” removes the warranty record from the system.

- **UI Screenshot:** `machine-repair-management-dash6.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash6.webp))

#### Insurance Management

- Insurance Management helps you manage and track all insurance policies for your machines, including policy coverage, premium payments, and expiry.
- To create a new Insurance record, click the “Create” button. Select the Machine from the dropdown (which loads from your Machine records), enter the Insurance Provider, add the Policy Number, Premium Amount, set the Insurance Period, and provide detailed Coverage Details.
- The table displays columns for Machine, Insurance Provider, Policy Number, Insurance Period, Premium Amount, and Action. Available actions are View, Edit, and Delete. The “View” button allows you to view the Machine, Insurance Provider, Policy Number, Insurance Period, Coverage Details, and Premium Amount. The “Edit” action allows you to modify insurance information, and “Delete” removes the insurance record from the system.

- **UI Screenshot:** `machine-repair-management-dash7.webp` — machine repair management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 7 product visuals and 7 guide screenshots (refreshed in v8.6 for RTL and responsive layouts), the interface delivers a clean, focused field-service workspace. The Dashboard anchors daily planning with four status KPI tiles, a FullCalendar request planner, and a status pie chart, while six uniform tabular screens cleanly separate Machines, Active Requests, Auto-Populated History, Agreements, Warranties, and Insurance.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Machine Repair Dashboard | `machine-repair-management-dash1.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash1.webp) |
| 2 | Machine Management | `machine-repair-management-dash2.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash2.webp) |
| 3 | Repair Request | `machine-repair-management-dash3.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash3.webp) |
| 4 | Repair History | `machine-repair-management-dash4.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash4.webp) |
| 5 | Service Agreement | `machine-repair-management-dash5.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash5.webp) |
| 6 | Warranty Management | `machine-repair-management-dash6.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash6.webp) |
| 7 | Insurance Management | `machine-repair-management-dash7.webp` | machine repair management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/machine-repair-management-dash/machine-repair-management-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 12 February 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Machine Repair Management Add-on : Machine Repair Management Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Machine Repair Management Updated
- **v5.7** (January 10th 2025) [Updated]: Add-on : Machine Repair Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Machine Repair Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Automatic Warranty/Service-Agreement Coverage Badge on Repair Intake & Parts Billing

Automatically detect active Machine Warranties or Customer Service Agreements when creating a `#MRR00001` Repair Request so technicians see In-Warranty vs. Billable badges immediately, and add spare parts + labor invoice generation for out-of-coverage jobs.

### 6.2 [Architecture & API] Root-Cause Failure Codes, MTBF Analytics & Preventive Schedule Triggers

Add standardized Failure Mode / Root-Cause codes and downtime hours to Repair History so the dashboard computes real Mean Time Between Failures (MTBF) per machine model and auto-proposes preventive service visits.

### 6.3 [Security & Compliance] Read-Only Repair History Protection & Automated Policy Expiry Reminders

Prevent accidental deletion or tampering of archived Repair History entries, and send automated 30-day renewal reminders before Service Agreement, Warranty, or Machine Insurance periods expire.

### 6.4 [Master HRMS Integration] OEM Technician Skill Matching, Field Travel Expenses & Overtime Sync

Integrate assigned Staff technicians with Master HRMS profiles to match OEM machine certifications during dispatch and feed field travel mileage, per-diems, and emergency callout hours directly into payroll.
