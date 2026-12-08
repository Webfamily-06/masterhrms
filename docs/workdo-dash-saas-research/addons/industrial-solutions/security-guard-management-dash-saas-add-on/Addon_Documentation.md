# Security Guard Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/security-guard-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Security Guard Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage guard schedules, patrols, and security operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/security-guard-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=SecurityGuardManagement |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 2089 words |
| **Embedded Workflow Screenshots** | 11 images |
| **Cross-Module References** | Account, Inventory, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, Search, View, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure Guard Types and Security Posts under System Setup, then onboard personnel in Security Guards and catalog gear (radios, batons, uniforms) in Manage Equipments. Operations managers deploy staff via Guard Post Assignments (binding guard, post, dates, and shift type) and issue gear through Equipment Assignments. When clients book coverage under Security Requests (Temporary, Permanent, or Event), guards are allocated with a total charge, and client remittances flow through Manage Payments for approval. During active shifts, supervisors log Guard Attendance and file Incident Reports tied to the assigned guard, institution, and post until incidents are resolved and gear is returned.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["System Setup: Guard Types & Security Posts"] --> B["Onboard Security Guards & Equipment Inventory"]
  B --> C["Create Client Security Request (Temp/Perm/Event)"]
  C --> D["Assign Guards to Posts, Shifts & Issue Equipment"]
  D --> E["Record Daily Guard Attendance & Check-In/Out"]
  E --> F["Log Site Incident Reports (Priority & Status)"]
  C --> G["Verify & Approve Client Payments"]
  D --> H["Track Equipment Return & Condition Audit"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Guard & Post Provisioning | Operations manager saves a new Guard Type, Security Post, and Security Guard profile | Stores role taxonomy, site address/post code, and guard employment/emergency details | Active guards and posts dynamically populate dropdown menus across Post Assignments, Security Requests, Attendance, Incidents, and Equipment Assignments |
| Shift Deployment | Scheduler creates a Guard Post Assignment with Start Date, optional End Date, and Shift Type | Persists roster binding between guard and post; marks blank End Date as ongoing deployment | Assignment appears in filterable roster table by Security Post and Shift Type |
| Client Request & Billing Approval | Admin logs a Security Request with assigned guards and Total Charge, then clicks Approve/Reject on a Pending payment | Associates payment reference and amount with the client duty request and updates settlement status | Payment transitions from Pending to Approved or Rejected in Manage Payments and reflects on the Security Request payment status column |
| Attendance & Incident Tracking | Supervisor submits a Guard Attendance entry or creates an Incident Report with High/Medium/Low priority | Records check-in/out timestamps against post/date or opens an incident ticket bound to guard, post, and institution | Color-coded status badges (Present/Half Day/Absent or High/Medium/Low Open/Closed) display in filterable operational tables |
| Equipment Issuance & Return | Quartermaster assigns serialized equipment to a guard and later logs Returned Date and Condition | Links equipment serial ID to guard custody and tracks open vs. returned asset status | Equipment Assignment ledger shows active custody and condition notes, filterable by Equipment, Guard, and Assigned Date |


### Documented Data Table Schemas
- **Columns:** Name, Description, and Action
- **Columns:** Post Name, Address, Post Code, and Action
- **Columns:** Employee Code, Name, Email, Contact, Guard Type, Status, and Actions
- **Columns:** Security Guard, Security Post, Start Date, End Date, and Shift Type
- **Columns:** Client Name, Contact (email and phone number), Post, Duty Type, Duration (start and end date/time), Charge, Payment Status, and Actions
- **Columns:** Client Name, Reference Number, Payment Date, Amount, Status, and Actions
- **Columns:** Security Guard, Security Post, Date, Check In, Check Out, Status, and Actions
- **Columns:** Incident Name, Institution, Assigned Guard, Assigned Post, Date & Time, Priority, Status, and Actions
- **Columns:** Name, Serial Number, Category, Purchase Date, Status, and Actions
- **Columns:** Equipment (name and serial number), Security Guard, Assigned Date, Returned Date, and Condition


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Security Guard Management Add-On is a complete system for managing security personnel, posts, assignments, and operations in one centralized platform. It allows administrators to configure guard types and posts, manage guard profiles, assign shifts, track attendance, handle client security requests with payments, record incidents, and manage equipment inventory and assignments. With organized workflows, filters, and status tracking, it ensures efficient oversight of security staff and daily operations.

### How to Install the Add-On?

To Set Up the Security Guard Management Add-On, you can follow this link: Setup Add-On.

### How To Use The Security Guard Management Add-On?


#### System Setup

- The System Setup section allows administrators to configure foundational data used across the system. It currently includes Guard Types and Security Posts, which are referenced when managing security personnel and locations throughout the platform.

##### Guard Types

- To add a new guard type, click the “Create” button on the Guard Types page. In the form that opens, enter the Name of the guard type in the provided field. Optionally, add a Description to explain the role or characteristics of the guard type. Click Create to save, or Cancel to discard the entry.
- The Guard Types list displays all configured types in a table with columns for Name, Description, and Action.
- Available Actions: use Edit to update or modify an existing guard type, and Delete to permanently remove it from the system. Note that guard types actively in use should be managed carefully, as changes may affect existing records that reference them.

- **UI Screenshot:** `security-guard-management-dash1.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash1.webp))

##### Security Posts

- To add a new security post, click the “Create” button on the Security Posts page. In the form that opens, enter the Post Name, Address, and Post Code in their respective fields. All three fields are required. Click Create to save, or Cancel to discard the entry.
- The Security Posts list displays all configured posts in a table with columns for Post Name, Address, Post Code, and Action.
- Available Actions: use Edit to update or modify an existing security post, and Delete to permanently remove it from the system. Note that security posts actively in use should be managed carefully, as changes may affect existing assignments or records that reference them.

- **UI Screenshot:** `security-guard-management-dash2.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash2.webp))

#### Security Guards

- To add a new security guard, click the “Create” button on the Manage Security Guards page. In the form that opens, enter the guard’s Name and Employee Code. Provide their Email and Contact Number.
- Select the Date of Birth and Gender from their respective fields. Choose the Guard Type from the dropdown (populated from the Guard Types configured in System Setup) and set the Date of Joining.
- Enter the Salary and Experience (Years). Set the Status (Active or Inactive) and fill in the Emergency Contact Name and Emergency Contact Number. Finally, enter the guard’s Address. Click Create to save the record, or Cancel to discard it.
- The list page displays all security guards in a table with columns for Employee Code, Name, Email, Contact, Guard Type, Status, and Actions.
- Use the Search bar to find specific guards by name or other details. Apply filters using the Guard Type dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- Using the Actions column, select View to see a guard’s full details, Edit to modify an existing record, and Delete to permanently remove the guard from the system.

- **UI Screenshot:** `security-guard-management-dash3.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash3.webp))

#### Guard Post Assignment

- To add a new guard post assignment, click the “Create” button on the Manage Guard Post Assignments page. In the form that opens, select the Security Guard from the dropdown (populated from the security guards configured in Manage Security Guards) and choose the Security Post from the dropdown (populated from the Security Posts configured in System Setup).
- Set the Start Date and, optionally, an End Date if the assignment has a defined end. Select the Shift Type from the dropdown (Morning, Night, or General). Click Create to save the assignment, or Cancel to discard it.
- The list page displays all guard post assignments in a table with columns for Security Guard, Security Post, Start Date, End Date, and Shift Type. Assignments without an end date will display a dash (“–”) in the End Date column, indicating an ongoing assignment.
- Use the Search bar to find specific assignments. Apply filters using the Security Post dropdown and the Shift Type dropdown to narrow down results. Click Apply to activate the filters or Clear to remove them.
- In the Actions column, select Edit to modify an existing assignment, and Delete to permanently remove the assignment from the system.

- **UI Screenshot:** `security-guard-management-dash4.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash4.webp))

#### Security Requests

- To add a new security request, click the “Create” button on the Manage Security Requests page. In the form that opens, enter the client’s First Name and Last Name, along with their Email and Contact Number.
- Select the Security Post from the dropdown (populated from the Security Posts configured in System Setup) and choose the Security Duty type (Temporary, Permanent, or Event). Set the Date Time Range to define the duration of the security coverage.
- Select the Assigned Guards from the dropdown (populated from the security guards configured in Manage Security Guards). Enter the Total Charge for the request and optionally add a Description with any additional details. Click Create to save the request, or Cancel to discard it.
- The list page displays all security requests in a table with columns for Client Name, Contact (email and phone number), Post, Duty Type, Duration (start and end date/time), Charge, Payment Status, and Actions. Payment Status reflects the current state of the request, which can be Pending, Complete, or Cancelled.
- Use the Search bar to find specific requests. Apply filters using the Security Post, Duty Type, and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- In the Actions column, select View to see the full details of a request, Edit to modify it, and Delete to permanently remove it from the system. For requests that are ready for payment.
- Click the Payment to open the Add Payment form. In the form, the Payment Amount is pre-filled based on the total charge of the request. Set the Payment Date, enter a Reference Number, and select the Bank Account from the dropdown. Optionally, add any Notes relevant to the payment. Click Add Payment to confirm, or Cancel to discard. Note that once a payment is made, the request can no longer be edited or deleted.

- **UI Screenshot:** `security-guard-management-dash5.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash5.webp))

- **UI Screenshot:** `security-guard-management-dash6.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash6.webp))

#### Manage Payments

- The Manage Payments page provides an overview of all payments linked to security requests. The list displays payments in a table with columns for Client Name, Reference Number, Payment Date, Amount, Status, and Actions. Payment status can be Approved, Pending, or Rejected. Use the Search bar to find specific payments by client name or reference number.
- Using the Actions column, select View to see the full details of a payment record. For payments with a Pending status, additional actions are available: click Approve to confirm and approve the payment, Reject to decline it, and Delete to permanently remove the payment record. Once a payment has been Approved or Rejected, only the View option remains available, as the record can no longer be modified.

- **UI Screenshot:** `security-guard-management-dash7.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash7.webp))

#### Guard Attendance

- To add a new guard attendance record, click the “Create” button on the Manage Guard Attendances page. Select the Security Guard from the dropdown (populated from the security guards configured in Manage Security Guards) and choose the Security Post from the dropdown (populated from the Security Posts configured in System Setup).
- Select the Date of the attendance record and set the Status (Present, Half Day, or Absent). Optionally, enter the Check In and Check Out times to record the guard’s working hours. Click Create to save the record, or Cancel to discard it.
- The list page displays all attendance records in a table with columns for Security Guard, Security Post, Date, Check In, Check Out, Status, and Actions. Attendance status can be Present, Half Day, or Absent. Records marked as Absent will display a dash (“–”) in the Check In and Check Out columns.
- Use the Search bar to find specific attendance records. Apply filters using the Security Post and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- In the Actions column, select Edit to modify an existing attendance record, and Delete to permanently remove it from the system.

- **UI Screenshot:** `security-guard-management-dash8.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash8.webp))

#### Incident Report

- To add a new incident report, click the “Create” button on the Manage Incident Reports page. In the form that opens, enter the Incident Name and the Institution Name where the incident occurred. Provide the Address of the location. Enter the Complainee Name and their Contact Number.
- Set the Incident Date & Time to record when the incident took place. Select the Assigned Guard from the dropdown (populated from the security guards configured in Manage Security Guards) and choose the Assigned Post from the dropdown (populated from the Security Posts configured in System Setup).
- Set the Priority level (High, Medium, or Low) and the Status (Open or Closed). Optionally, add a Description with any additional details about the incident. Click Create to save the report, or Cancel to discard it.
- The list page displays all incident reports in a table with columns for Incident Name, Institution, Assigned Guard, Assigned Post, Date & Time, Priority, Status, and Actions. Priority levels are indicated (High, Medium, or Low), and Status reflects whether the incident is currently Open or Closed.
- Use the Search bar to find specific incident reports. Apply filters using the Assigned Guard, Assigned Post, and Priority dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- Available actions: select View to see the full details of an incident report, Edit to modify it, and Delete to permanently remove it from the system.

- **UI Screenshot:** `security-guard-management-dash9.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash9.webp))

#### Manage Equipments

- To add a new equipment record, click the “Create” button on the Manage Equipment page. In the form that opens, enter the equipment Name and its Serial Number. Enter the Category to classify the type of equipment (e.g., Communication, Lighting, Defense, Surveillance). Select the Purchase Date and set the Status (Available, Assigned, or Damaged). Click Create to save the record, or Cancel to discard it.
- The list page displays all equipment records in a table with columns for Name, Serial Number, Category, Purchase Date, Status, and Actions. You’ll see in the status column is Available for equipment ready for use, Assigned for equipment currently in use, and Damaged for equipment that is out of service.
- Use the Search bar to find specific equipment by name or other details. Apply filters using the Status dropdown to narrow down results. Click Apply to activate the filter or Clear to remove it. Toggle between list view and grid view using the view buttons.
- Using the Actions column, select Edit to update or modify an existing equipment record, and Delete to permanently remove it from the system.

- **UI Screenshot:** `security-guard-management-dash10.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash10.webp))

#### Equipment Assignment

- To add a new equipment assignment, click the “Create” button on the Manage Equipment Assignments page. In the form that opens, select the Equipment from the dropdown (populated from the equipment records configured in Manage Equipment) and choose the Security Guard from the dropdown (populated from the security guards configured in Manage Security Guards).
- Set the Assigned Date to record when the equipment was issued, and optionally enter a Returned Date if the equipment has already been returned. Optionally, enter the Condition of the equipment at the time of assignment (e.g., Good, Excellent, Fair). Click Create to save the assignment, or Cancel to discard it.
- The list page displays all equipment assignments in a table with columns for Equipment (name and serial number), Security Guard, Assigned Date, Returned Date, and Condition. Assignments without a returned date will display a dash (“–”) in the Returned Date column, indicating the equipment is still in use.
- Use the Search bar to find specific assignment records. Apply filters using the Equipment dropdown, Security Guard dropdown, and Assigned Date selector to narrow down results. Click Apply to activate the filters or Clear to remove them. Toggle between list view and grid view using the view buttons.
- In the Actions column, select Edit to update or modify an existing assignment record, and Delete to permanently remove it from the system.

- **UI Screenshot:** `security-guard-management-dash11.webp` — security guard management Dash SaaS ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash11.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (11 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 11 product and 11 documentation screenshots, the module presents a straightforward back-office ERP sidebar structure without a dedicated KPI dashboard or public portal—relying instead on nine tabular management screens (Guard Types, Posts, Guards, Post Assignments, Security Requests, Payments, Attendance, Incident Reports, Equipment, Equipment Assignments). Each screen follows a uniform search-bar, dropdown filter drawer, and modal CRUD pattern with priority/status badges.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Guard Types | `security-guard-management-dash1.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash1.webp) |
| 2 | Security Posts | `security-guard-management-dash2.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash2.webp) |
| 3 | Security Guards | `security-guard-management-dash3.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash3.webp) |
| 4 | Guard Post Assignment | `security-guard-management-dash4.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash4.webp) |
| 5 | Security Requests | `security-guard-management-dash5.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash5.webp) |
| 6 | Security Requests | `security-guard-management-dash6.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash6.webp) |
| 7 | Manage Payments | `security-guard-management-dash7.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash7.webp) |
| 8 | Guard Attendance | `security-guard-management-dash8.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash8.webp) |
| 9 | Incident Report | `security-guard-management-dash9.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash9.webp) |
| 10 | Manage Equipments | `security-guard-management-dash10.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash10.webp) |
| 11 | Equipment Assignment | `security-guard-management-dash11.webp` | security guard management Dash SaaS | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/security-guard-management-dash/security-guard-management-dash11.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 March 2025 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Security Guard Management Updated
- **v6.2** (April 16th 2025) [Added]: Add-on : Security Guard Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Eliminate Shadow Guard HR Records via Core HRMS Sync

Instead of duplicating Employee Code, Salary, DOB, Emergency Contact, and Attendance inside the Security Guard add-on, bind Guard Profiles directly to Master HRMS Employee records so attendance and shift differentials automatically drive payroll and overtime calculations.

### 6.2 [Workflow & Automation] Shift Clash Detection & Automated Recurring Site Billing

Enforce server-side scheduling validation to prevent assigning the same guard to overlapping Morning/Night/General shifts across posts, and auto-generate monthly invoices for Permanent security requests.

### 6.3 [Architecture & API] Mobile Guard App with Geofenced Check-In & NFC Patrol Tours

Replace manual supervisor attendance entry with a mobile API supporting GPS geofenced post check-in/out, NFC/QR checkpoint patrol scans, and photo-backed real-time incident uploads.

### 6.4 [Security & Compliance] Guard Licensing, Background Check & Weapon Custody Compliance

Add expiration tracking for statutory security licenses, police clearance certificates, and firearm permits, blocking shift assignment or serialized weapon issuance when a guard's credentials expire.

### 6.5 [UX & UI] Live Command Center Roster & Incident Operations Dashboard

Introduce a visual shift-coverage matrix (Posts x Shifts) and real-time KPI command dashboard highlighting unfilled posts, late check-ins, open High-priority incidents, and overdue equipment returns.
