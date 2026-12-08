# Cleaning Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/cleaning-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Cleaning Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage cleaning tasks, schedules, and service records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/cleaning-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CleaningManagement |
| **Documented Sections** | 15 |
| **Documentation Word Count** | 1004 words |
| **Embedded Workflow Screenshots** | 14 images |
| **Cross-Module References** | Invoice, System Setup |
| **Detected UI Actions** | Reject, Create |

---

## 2. End-to-End Functional Flow Explanation

Service managers configure Complaint Types and Expense Types in System Setup, assemble Active Cleaning Teams from base staff users, and flip the frontend Active toggle on published services under Manage Services. Bookings arrive via the shareable external Booking Link or direct entry (Client or Walk-in) with Building Type, Building Unit, service items, and cleaning date. Managers Approve or Reject bookings, dispatch crews who trigger Start Cleaning and End Cleaning timestamps, and convert finished jobs to the Inspection queue where inspectors evaluate quality ('cleaning' vs. 'dirt'). Passed inspections automatically generate itemized Cleaning Invoices tracking time duration and Paid/Unpaid status, while supervisors log tool Maintenance, resolve booking-linked Client Complaints, and categorize labor/supply Expenses.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Complaint/Expense Types, Teams & Active Frontend Services"] --> B["Receive Walk-In, Client, or Public Link Booking Request"]
  B --> C["Approve Request & Assign Cleaning Team"]
  C --> D["Track Start Cleaning to End Cleaning Duration"]
  D --> E["Convert to Quality Inspection (Clean vs. Dirt Check)"]
  E --> F["Auto-Generate Client Invoice & Track Payment Status"]
  F --> G["Handle Complaints, Equipment Maintenance & Crew Expenses"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Service Frontend Visibility Toggle | Admin flips the Active toggle switch ON or OFF on a service item in Manage Services | Updates publication eligibility flag for the SKU/service record | Immediately shows or hides that cleaning service on both the external shareable booking link and internal booking creation dropdown |
| Booking Execution & Inspection Conversion | Coordinator approves a Booking Request, clicks Start Cleaning / End Cleaning, and selects Convert to Inspection | Records job start/end timestamps, computes service duration, and pushes the booking with assigned team members into the Inspection table | Updates Dashboard Booking Status charts and queues the completed job for supervisor quality verification |
| Inspection Sign-Off & Invoice Generation | Quality Inspector marks an inspection clean/passed from the Inspection Action column | Finalizes inspection status and automatically spawns a linked Cleaning Invoice carrying Customer, Assigned Team, Duration, and Amount | Adds a new Unpaid invoice row in Manage Invoices and updates Total Revenue and 6-Month Revenue Trend analytics upon payment |
| Complaint & Expense Attribution | Supervisor logs a Client Complaint bound to a Booking Request ID or submits an operational Expense | Links System Setup Complaint Type or Expense Type metadata with resolution/transaction dates and status | Records traceable service-quality issues against the originating booking and populates cost-tracking ledgers |



### Documented Lifecycle & Status Transitions
- status from a dropdown (such as active or inactive), and choose team members from the member dropdown
- Status from the dropdown, and write a Description

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Effective Cleaning Management is essential for maintaining cleanliness and hygiene standards in any environment. Our streamlined cleaning management system facilitates efficient coordination and staffing of cleaning teams, ensuring tasks are allocated effectively. With our hassle-free booking process, scheduling expert cleaners for your home or office is effortless, guaranteeing reliable and efficient service. Additionally, our booking system streamlines the process of requesting cleaning services, capturing customer details, and scheduling cleaning dates to meet cleanliness standards effectively and ensure prompt service delivery.

### How To Install The Add-On?

To Set Up the Cleaning Management Add-On you can follow this link: Setup Add-On.

### How To Use The Cleaning Management Add-On ?


#### Accessing the Cleaning Dashboard

- After purchasing the Cleaning Management Add-On, navigate to the Dashboard column and look for the Cleaning Dashboard section.
- On this dashboard, you will first see the Booking Link, with options to open and copy the link, which can be shared externally to accept cleaning service bookings. You will also see the Total Booking, Total Team, and Total Revenue.
- Next to the Total Revenue, a calendar view is presented. And also provides a clear overview of recent bookings.
- A separate bar chart illustrates the Revenue Trend for the last 6 months, while a booking status pie chart highlights accepted, rejected, and pending bookings. Bookings – Last 7 Days bar chart is displayed below the summary section.

- **UI Screenshot:** `cleaning-management-dash1.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash1.webp))

- **UI Screenshot:** `cleaning-management-dash2.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash2.webp))

- Staff Dashboard: After logging in as a staff member, navigate to the Dashboard column and look for the Staff Dashboard section. On this dashboard, you will first see four main cards: Total Tasks, Today’s Tasks, Completed Tasks, and Overdue Tasks. Next to these cards, a Weekly Progress chart is presented, providing a clear overview of task completion over the past week. A separate Task Status Distribution pie chart highlights tasks by status, with Reject tasks shown in red. Below the summary section, a Recent Assignments section is displayed, listing the latest task assignments with booking ID, staff member name, and booking date and status.

- **UI Screenshot:** `cleaning-management-dash3.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash3.webp))

- Client Dashboard: After logging in as a client, navigate to the Dashboard column and look for the Client Dashboard section. On this dashboard, you will first see three main cards: Total Bookings, Completed Bookings, and Pending Bookings. Below the summary section, the My Recent Bookings section is displayed, showing booking cards with booking ID, team name, date, and request date. Each booking displays its status with color-coded labels, where Reject is shown in red and Accept is shown in green.

- **UI Screenshot:** `cleaning-management-dash4.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash4.webp))

#### Cleaning Team Management

- This page allows you to create and manage your cleaning teams.
- To add a new team, click the Create button, enter the name of the team, select the team’s status from a dropdown (such as active or inactive), and choose team members from the member dropdown.
- Once submitted, the team entry will appear in the list with all relevant information, and you can use the Action column to edit or delete team details when needed.

- **UI Screenshot:** `cleaning-management-dash5.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash5.webp))

#### Booking Requests

- This section helps you manage all incoming cleaning service requests.
- To create a new request, click on the Create button and select the Type, either walk-in or client, Building Type, and Building Unit.
- Then choose corresponding Items from the dropdown, followed by the Address, Description, Booking Date, and Cleaning Date.
- Once saved, the request will be listed with all these details. From the Action column, you can approve/reject, start/end cleaning, convert to inspection, edit, or delete any request as per your operational requirements.

- **UI Screenshot:** `cleaning-management-dash6.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash6.webp))

#### Inspection

- The inspection page gives you access to all scheduled cleaning inspections.
- Each entry displays the Customer Name, Assigned Cleaning Team, Team Members, Cleaning Date, Start Time, End Time, Inspection Status, and Action options for cleaning or dirt, and delete the record if necessary.

- **UI Screenshot:** `cleaning-management-dash7.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash7.webp))

#### Manage Invoices

- This section is dedicated to tracking and managing invoices related to cleaning tasks.
- For every invoice, you can view details like Customer Name, Assigned Team, Team Members, Cleaning Date, Time Duration, Amount, Payment Status (Paid or Unpaid), and perform relevant actions via the action menu.

- **UI Screenshot:** `cleaning-management-dash8.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash8.webp))

#### Maintenance

- On the Maintenance page, you can record and manage maintenance activities linked to cleaning operations.
- Click on the Create button, select the Items, choose the Request Date and Completed Date, select the current Status from the dropdown, and write a Description.
- The newly added maintenance will be listed on the page, and you can view, edit, or delete it anytime as needed.

- **UI Screenshot:** `cleaning-management-dash9.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash9.webp))

#### Manage Complaint

- This page provides a centralized view of all complaints recorded in the system.
- To file a new complaint, click the Create button, enter the Name, choose the relevant Booking Request ID, mention the Complaint Type, select the Status, add the Resolution Date, and provide a detailed Description.
- All submitted complaints will be visible on this page. You can view, edit option to update the complaint or change its status, and delete it if necessary.

- **UI Screenshot:** `cleaning-management-dash10.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash10.webp))

#### Manage Expenses

- On the Expenses page, you can log various expenses related to cleaning operations.
- Click the Create button, select the Expense Type from the dropdown, and enter the Amount, Date, and a brief Description.
- Once submitted, the expense will appear in the list with options to edit or delete and view the entry from the action column.

- **UI Screenshot:** `cleaning-management-dash11.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash11.webp))

#### Manage Services

- This page displays all services with their Image, SKU, Item Name, Sale Price, Category and an “Active” toggle button.
- If this toggle is turned on, the particular service will be displayed on the frontend; if it is off, the service will not be shown on the frontend.
- When this toggle is enabled, the service will be available during the booking creation process. If the toggle is disabled, the service will not appear.

- **UI Screenshot:** `cleaning-management-dash12.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash12.webp))

#### System Setup


##### Complaint Types

- To create a new complaint type, click on the “create” button, enter the name of the complaint type, and save it. You can edit or delete the type whenever you want.

- **UI Screenshot:** `cleaning-management-dash13.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash13.webp))

##### Expense Type

- To create a new expense type, click on the “create” button, enter the name of the expense type, and save it. You can edit or delete the type whenever you want.

- **UI Screenshot:** `cleaning-management-dash14.webp` — cleaning management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash14.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (14 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 8 product visuals and 14 documentation screenshots (updated in v8.7 with RTL and responsive UI improvements), the Cleaning Dashboard pairs a shareable Booking Link widget, Total Revenue calendar view, 6-month revenue bar chart, and Accepted/Rejected/Pending status pie chart. Operational lists rely heavily on inline row toggles (Active services) and multi-step row actions (Approve, Start/End Cleaning, Convert to Inspection) to keep dispatch rapid.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Accessing the Cleaning Dashboard | `cleaning-management-dash1.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash1.webp) |
| 2 | Accessing the Cleaning Dashboard | `cleaning-management-dash2.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash2.webp) |
| 3 | Accessing the Cleaning Dashboard | `cleaning-management-dash3.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash3.webp) |
| 4 | Accessing the Cleaning Dashboard | `cleaning-management-dash4.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash4.webp) |
| 5 | Cleaning Team Management | `cleaning-management-dash5.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash5.webp) |
| 6 | Booking Requests | `cleaning-management-dash6.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash6.webp) |
| 7 | Inspection | `cleaning-management-dash7.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash7.webp) |
| 8 | Manage Invoices | `cleaning-management-dash8.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash8.webp) |
| 9 | Maintenance | `cleaning-management-dash9.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash9.webp) |
| 10 | Manage Complaint | `cleaning-management-dash10.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash10.webp) |
| 11 | Manage Expenses | `cleaning-management-dash11.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash11.webp) |
| 12 | Manage Services | `cleaning-management-dash12.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash12.webp) |
| 13 | Complaint Types | `cleaning-management-dash13.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash13.webp) |
| 14 | Expense Type | `cleaning-management-dash14.webp` | cleaning management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/cleaning-management-dash/cleaning-management-dash14.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 09 February 2024 | **Last Update:** 26 November 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.7** (November 26th 2026) [Updated]: Improved responsive UI & RTL in Cleaning Management Add-on : Cleaning Management Updated
- **v3.5** (February 16th 2024) [Added]: Add-on : Cleaning Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Recurring Contract Cleaning Schedules & Automated Re-Clean Dispatch on Failed Inspection

Support recurring weekly/bi-weekly/monthly office cleaning contracts that auto-generate booking slots, and automatically schedule a zero-cost corrective re-clean work order whenever an Inspection fails ('dirt').

### 6.2 [UX & UI] Mobile Crew Checklists, Room-by-Room Photo Proof & Route Map

Give field cleaning crews a mobile view showing daily job addresses on a map, room checklists by Building Type, and mandatory before/after photos attached to the Inspection record.

### 6.3 [Architecture & API] Job-Level Margin Calculation Linking Invoices, Crew Hours & Consumable Expenses

Allow Expenses (detergents, supplies, travel) to link directly to a Booking Request ID so managers can view true per-job net profitability alongside total revenue trends.

### 6.4 [Master HRMS Integration] Crew GPS Clock-In/Out, Shift Availability & Quality-Bonus Payroll Sync

Connect Cleaning Team members to Master HRMS employee rosters so Start/End Cleaning timestamps validate field attendance, prevent assigning employees on approved leave, and feed inspection-pass bonuses into payroll.
