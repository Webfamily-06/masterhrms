# Activity Log — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/activity-log-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Activity Log – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to track user activities and monitor system actions in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/activity-log-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ActivityLog |
| **Documented Sections** | 22 |
| **Documentation Word Count** | 277 words |
| **Embedded Workflow Screenshots** | 1 images |
| **Cross-Module References** | Sales, Contract, Appointment |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

After installing and activating the Activity Log add-on, no manual per-module hook configuration is documented; the add-on automatically listens to supported add-on lifecycle events across the platform. During daily operations, whenever a staff user performs a tracked operation (such as creating a user in User Management, updating a Contract, or modifying a Sales or Appointment record), the listener appends an activity entry containing the module, sub-module, action description, URL, staff user, and duration/timestamp. Administrators open the Activity Log sidebar page to inspect the unified ledger, narrow down entries using the side-by-side Staff and Add-On filter dropdowns, review troubleshooting/audit trails, or delete individual entries as needed.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Install & Activate Activity Log Add-On"] --> B["Staff Performs CRUD Action in Any Supported Add-On"]
  B --> C["System Listener Captures Module, Sub-Module, Staff & Timestamp"]
  C --> D["Persist Entry to Centralized Activity Log Table"]
  D --> E["Admin Opens Activity Log Sidebar View"]
  E --> F["Filter by Staff Member & Target Add-On Module"]
  F --> G["Inspect Action Trail for Audit or Delete Obsolete Rows"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cross-Module Action Interception | Any authenticated staff user creates or edits a supported entity (e.g., creating a user in User Management or updating a Contract) | Event hook resolves active user ID, originating module and sub-module identifiers, action description, request URL, and timestamp | Appends a new structured audit row into the Activity Log table without blocking the primary user transaction |
| Staff & Module Filtering | Admin selects a specific Staff user and/or Add-On from the paired filter dropdowns on the Activity Log page | Queries the log table with composite indexed predicates on user_id and module_name | Re-renders the activity table showing only matching chronological actions performed by that staff member within the chosen add-on |
| Audit Trail Inspection | Admin loads the Activity Log sidebar view to investigate an incident or daily work diary | Fetches paginated activity records joined with staff metadata and formatted duration/timestamp values | Displays searchable list rows showing module, sub-module, action description, staff attribution, and activity duration |
| Log Entry Deletion | Admin clicks the Delete icon on an activity log row | Deletes the selected audit record from the activity_logs database table | Removes the entry from the table view and updates the rendered record list |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

An Activity Log, also known as an Activity Diary or Job Activity Log, is a simple yet powerful tool for tracking how you spend your time. By recording your daily tasks over a few days, you can gain insights into your routine, identify peak productivity hours, and spot time-wasting activities. This helps improve time management, boost efficiency, and allows you to schedule high-focus tasks when you’re most alert, making it useful for both students and professionals aiming to achieve their goals more effectively.

### How To Install the Add-On?

To install the Activity Log Add-On you can follow this link: Setup Add-On.

### How To Use the Activity Log Add-On?

- After purchasing the Add-On, go to the Activity Log page in the sidebar.
- Here you can see all the details related to activity log like, module, sub modules, description, staff, activity duration, you can also delete the activity logs with the help of delete button given in the action column.

- **UI Screenshot:** `activity-log-dash1.webp` — Activity Log ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/activity-log-dash/activity-log-dash1.webp))

- Secondly you can also filter and search the activity logs by selecting the staff from the dropdown, and selecting the Add-On from the dropdown given beside the staff.
- For example: If you create a user from the User Management section, that activity will be recorded in the Activity Log Add-On, showing which module and feature were used, and who performed the action, and when it was done.

#### Appointment


#### Cleaning Management


#### CMMS


#### Contract


#### Documents


#### Feedback


#### File Sharing


#### Fix Equipment


#### Freight Management System


#### Garage Management


#### Hospital Management


#### Innovation Center


#### Insurance Management


#### Internal Knowledge


#### Machine Repair Management


#### Notes


#### Repair Management System


#### Sales


#### Visitor Management

So, this is how you can get access to the Activity Log, by following these easy steps.


---

## 4. Visual Flow & Documentation Screenshot Inventory (1 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 5 product images and a single documentation screenshot, the UI is intentionally lightweight and single-page: a clean sidebar-accessible Activity Log table topped by a compact filter bar containing adjacent Staff and Add-On dropdown selectors. Rows present tabular metadata (module, sub-module, description, staff, duration) with an inline delete action, recently updated for responsive layouts and RTL support.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | How To Use the Activity Log Add-On? | `activity-log-dash1.webp` | Activity Log | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/activity-log-dash/activity-log-dash1.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 24 August 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Activity Log Add-on : Activity Log Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Activity Log Add-on : Activity Log Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Activity Log Updated
- **v2.3** (August 25th 2023) [Added]: Add-on : ActivityLog Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Make Audit Logs Append-Only (Remove Arbitrary Row Deletion) with Retention Policies

Allowing administrators to manually delete individual activity log rows breaks SOC 2, ISO 27001, and forensic audit integrity. Replace row-level delete with an immutable append-only log store, cryptographic hash chaining or WORM archive export, and policy-driven retention windows (e.g., 1–7 years).

### 6.2 [Architecture & API] Capture Field-Level Before/After JSON Diffs, IP Address, and User-Agent Metadata

Recording only a prose description and URL is insufficient for forensic recovery when sensitive records change. Extend the logging middleware to store structured old_values/new_values JSON diffs (with PII/secret redaction), correlation IDs, client IP addresses, and actor impersonation context.

### 6.3 [UX & UI] Add Date-Range Pickers, Action-Type Facets, and CSV/JSON SIEM Export

The current UI only documents Staff and Add-On dropdown filters. Add date/time range filters, CRUD event-type filters (Created, Updated, Deleted, Login, Exported), full-text keyword search, and scheduled export or webhook streaming to external SIEM tools.

### 6.4 [Master HRMS Integration] Instrument High-Risk HR Events (Payroll Runs, Salary Changes, Leave Overrides, PII Views)

Notice that HRM is conspicuously absent from the documented 20-addon coverage list (which focuses on CMMS, Repair, Sales, and Notes). In Master HRMS, wire domain event auditing across employee compensation edits, payroll approvals, attendance overrides, document downloads, and RBAC permission changes.
