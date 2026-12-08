# Elderly Care Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/elderly-care-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Elderly Care – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage elderly care services, schedules, and records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/elderly-care-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ElderlyCare |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1520 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Create, Search, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup starts by configuring billable categories in Elderly Care Service Types (Name, Description, Charges, Status), onboarding caregiving staff in Elderly Caretakers (Shift Start/End Time, Duration, Charges Per Hour, Qualifications), and admitting seniors in Elderly Residents (Admission Date, Emergency Contact, Medical Conditions, Medications, Dietary Preferences, Special Needs). Core operations coordinate daily support across four linked modules: administrators create billable Elderly Care Requests where selecting Service Type, Caretaker, and Shift Start/End Time auto-calculates Duration (Hours) and populates combined service and hourly charges tied to a Bank Account; care coordinators schedule group or individual engagement in Daily Activity Schedules (Draft -> Started -> Completed); kitchen and care aides manage Breakfast/Lunch/Dinner preparation and delivery in Meal Plans (Pending -> Prepared -> Served) honoring dietary restrictions; and clinical staff log doctor appointments, prescriptions, file attachments, and follow-up dates in Health Checkups.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Care Service Types & Caretaker Shifts/Rates"] --> B["Admit Elderly Residents with Medical & Dietary Profiles"]
  B --> C["Create Elderly Care Request (Auto-Compute Hours & Charges)"]
  C --> D["Link Bank Account & Track Payment Status"]
  B --> E["Schedule Daily Activities (Draft to Completed)"]
  B --> F["Manage Meal Plans (Pending to Served)"]
  B --> G["Log Health Checkups, Prescriptions & Next Visit Dates"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Care Request Duration & Fee Auto-Calculation | Coordinator selects a Service Type and Elderly Caretaker and picks Shift Start Time and Shift End Time in Elderly Care Requests | Computes elapsed Duration (Hours) from time pickers, fetches configured Service Type Charges and Caretaker Charges Per Hour, and totals billable amount | Auto-populates Duration, Service Charges, Caretaker Charges, and Total Amount inline and persists the request linked to the chosen Bank Account |
| Daily Activity Execution Progression | Coordinator creates or updates an activity in Daily Activity Schedules toggling Status across Draft, Started, or Completed | Binds selected Elderly Caretaker, Elderly Residents, and Start/End DateTime window | Updates activity status badge and enables filtering by Status and Caretaker across resident wellness logs |
| Meal Preparation & Serving State Tracking | Dietary aide creates or updates a Meal Plan selecting Breakfast/Lunch/Dinner and toggling Pending, Prepared, or Served | Associates Food Items and Special Dietary Notes with the target Elderly Resident and assigned Caretaker | Displays real-time meal delivery progress across Manage Meal Plans to prevent missed or incorrect resident meals |
| Clinical Checkup & Attachment Archival | Staff submits a Health Checkup record with Doctor Name, Checkup Date, Prescription, Remarks, Next Checkup Date, and uploaded medical documents | Stores clinical notes and attached PDF/image reports under the resident's longitudinal medical history | Lists searchable checkup history filterable by Resident or Checkup Date for upcoming clinical follow-ups |
| Service Type & Roster Filtering | Administrator searches residents/caretakers or filters Service Types by Status using Apply/Clear | Executes filtered database queries across active care service offerings and staff shift profiles | Returns scoped care services, caretaker shift timings, and resident admission records cleanly |


### Documented Data Table Schemas
- **Columns:** Name, Date of Birth, Gender, Contact Number, and Admission Date
- **Columns:** Name, Contact Number, Email, Shift Start Time, Shift End Time, and Charges Per Hour
- **Columns:** Name, Description, Charges, and Status
- **Columns:** Elderly Resident Name, Elderly Caretaker Name, Service Type, Date, Start Time, End Time, Amount, and Payment Status
- **Columns:** Activity Name, Start Date Time, End Date Time, Status, Elderly Caretaker Name, and Elderly Resident Name
- **Columns:** Elderly Resident Name, Checkup Date, Doctor Name, and Next Checkup Date
- **Columns:** Elderly Resident Name, Food Items, Meal Type, Meal Status, and Elderly Caretaker Name


### Documented Lifecycle & Status Transitions
- Status from the dropdown (Draft, Started, Completed), choose Elderly Caretaker from the dropdown (comes from the

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Elderly Care Add-On is designed to help organizations efficiently manage and coordinate services for elderly residents within a care facility or home care system. It provides a centralized platform to maintain detailed records of elderly residents, caretakers, service types, and care requests. The system allows administrators to track resident information such as personal details, medical conditions, medications, and dietary preferences, while also managing caretaker profiles including their shifts, qualifications, and service charges. In addition, the Add-On enables the scheduling of daily activities, monitoring of health checkups, and planning of meal services to ensure residents receive proper care and attention.

### How to Install the Add-On?

To Set Up the Elderly Care Add-On, you can follow this link: Setup Add-On.

### How to Use The Elderly Care Add-On?


#### Elderly Residents

- To add a new elderly resident record, click the “Create” button on the Manage Elderly Residents page. In the form that opens, enter the resident’s Name and select their Gender from the dropdown (male, female, other).
- Fill in the Date of Birth and Admission Date using the date pickers, then provide the Contact Number and Emergency Contact in the required format. Enter the resident’s Address in the text area.
- Optionally, fill in Medical Conditions, Medications, Dietary Preferences, and Special Needs in their respective fields. Click Create to save the record, or Cancel to discard it.
- The list page displays all elderly resident records in a table with columns for Name, Date of Birth, Gender, Contact Number, and Admission Date. Use the Search bar to find specific residents by name. The page also allows you to toggle between list view and grid view.
- Apply filters using the Gender dropdown or the Admission Date picker to narrow down results. Click Apply to activate the filters or Clear to remove them.
- In the Actions column, select View to inspect the full details of a resident record, Edit to modify an existing record, and Delete to permanently remove the resident from the system.

- **UI Screenshot:** `elderly-care-dash1.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash1.webp))

#### Elderly Caretakers

- To add a new elderly caretaker record, click the “Create” button on the Manage Elderly Caretakers page. In the form that opens, enter the caretaker’s Name, Contact Number in the required format, and Email.
- Set the Shift Start Time and Shift End Time using the time pickers, then enter the Duration and Charges Per Hour in their respective fields. Optionally, fill in the Address, Qualifications, and Work Experience in their respective fields. Click Create to save the record, or Cancel to discard it.
- The list page displays all elderly caretaker records in a table with columns for Name, Contact Number, Email, Shift Start Time, Shift End Time, and Charges Per Hour. Use the Search bar to find specific caretakers by name. The page also allows you to toggle between list view and grid view.
- In the Actions column, select View to inspect the full details of a caretaker record, Edit to modify an existing record, and Delete to permanently remove the caretaker from the system.

- **UI Screenshot:** `elderly-care-dash2.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash2.webp))

#### Elderly Care Service Types

- To add a new elderly care service type record, click the “Create” button on the Manage Elderly Care Service Types page. In the form that opens, enter the service type Name and Charges. Optionally, provide a Description in the text area and set the Status using the dropdown (Active or Inactive). Click Create to save the record, or Cancel to discard it.
- The list page displays all elderly care service type records in a table with columns for Name, Description, Charges, and Status.
- Use the Search bar to find specific service types by name. Apply a filter using the Status dropdown to narrow down results. Click Apply to activate the filter or Clear to remove it.
- In the Actions column, select View to inspect the full details of a service type record, Edit to modify an existing record, and Delete to permanently remove the service type from the system.

- **UI Screenshot:** `elderly-care-dash3.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash3.webp))

#### Elderly Care Requests

- To add a new elderly care request record, click the “Create” button on the Manage Elderly Care Requests page. In the form that opens, select the Service Type and Elderly Caretaker from their respective dropdowns (populated from the service and caretakers section).
- Set the Shift Start Time and Shift End Time using the time pickers; the Duration (Hours) will be auto-calculated. The Service Type Charges and Caretaker Charges will populate based on the selections made.
- Select the Elderly Resident and Date using their respective fields, then enter the Contact Information in the required format. Select the Bank Account from the dropdown. Note that the Amount is automatically calculated based on the selected service charges and the caretaker’s hourly charges.
- Optionally, enter any Special Requirements in the text area. Click Create to save the record, or Cancel to discard it.
- The list page displays all elderly care request records in a table with columns for Elderly Resident Name, Elderly Caretaker Name, Service Type, Date, Start Time, End Time, Amount, and Payment Status.
- Use the Search bar to find specific care requests. Apply filters using the Elderly Caretaker, Service Type, and Payment Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them. The page also allows you to toggle between list view and grid view.
- In the Actions column, select Post to confirm and finalize a draft request, View to inspect the full details of a care request record, Edit to modify an existing record, and Delete to permanently remove the request from the system. Note that records with a Paid status only display the View action.

- **UI Screenshot:** `elderly-care-dash4.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash4.webp))

#### Daily Activity Schedules

- To add a new daily activity schedule record, click the “Create” button on the Manage Daily Activity Schedules page. In the form that opens, enter the Activity Name and set the Start Date Time and End Date Time using the date-time pickers.
- Select the Status from the dropdown (Draft, Started, Completed), choose Elderly Caretaker from the dropdown (comes from the elderly caretaker section), and select Elderly Residents from the dropdowns (comes from the elderly residents section). Optionally, provide a Description in the text area. Click Create to save the record, or Cancel to discard it.
- The list page displays all daily activity schedule records in a table with columns for Activity Name, Start Date Time, End Date Time, Status, Elderly Caretaker Name, and Elderly Resident Name.
- Use the Search bar to find specific activity schedules by name. Apply filters using the Status and Elderly Caretaker dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them. The page also allows you to toggle between list view and grid view.
- In the Actions column, select View to inspect the full details of an activity schedule record, Edit to modify an existing record, and Delete to permanently remove the schedule from the system.

- **UI Screenshot:** `elderly-care-dash5.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash5.webp))

#### Health Checkups

- To add a new health checkup record, click the “Create” button on the Manage Health Checkups page. In the form that opens, select the Checkup Date using the date picker and enter the Doctor Name. Select the Elderly Resident from the dropdown (comes from the elderly residents section).
- Optionally, fill in the Prescription and Remarks in their respective text areas, set the Next Checkup Date using the date picker, and upload any relevant documents using the Attachment field. Click Create to save the record, or Cancel to discard it.
- The list page displays all health checkup records in a table with columns for Elderly Resident Name, Checkup Date, Doctor Name, and Next Checkup Date.
- Use the Search bar to find specific health checkups by doctor name. Apply filters using the Elderly Resident dropdown or the Checkup Date picker to narrow down results. Click Apply to activate the filters or Clear to remove them.
- In the Actions column, select View to inspect the full details of a health checkup record, Edit to modify an existing record, and Delete to permanently remove the checkup from the system.

- **UI Screenshot:** `elderly-care-dash6.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash6.webp))

#### Meal Plans

- To add a new meal plan record, click the “Create” button on the Manage Meal Plans page. In the form that opens, select the Meal Type using the radio buttons (Breakfast, Lunch, Dinner, or Snack).
- Select the Elderly Resident from the dropdown (comes from the elderly caretaker section) and Elderly Caretaker from the dropdowns(comes from the elderly residents section).
- Set the Meal Status using the radio buttons (Pending, Prepared, or Served). Enter the Food Items in the text area. Optionally, provide any Special Dietary Notes in the text area. Click Create to save the record, or Cancel to discard it.
- The list page displays all meal plan records in a table with columns for Elderly Resident Name, Food Items, Meal Type, Meal Status, and Elderly Caretaker Name.
- Use the Search bar to find specific meal plans by food items. Apply filters using the Meal Type, Meal Status, and Elderly Caretaker dropdowns to narrow down results. Click Apply to activate the filters or Clear to remove them.
- In the Actions column, select View to inspect the full details of a meal plan record, Edit to modify an existing record, and Delete to permanently remove the meal plan from the system.

- **UI Screenshot:** `elderly-care-dash7.webp` — Elderly Care ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Across 8 product screenshots and 7 documentation images, Elderly Care Management delivers 7 uniform tabular CRUD screens without a heavy public CMS—prioritizing operational speed for facility coordinators. Forms use intuitive radio selectors (Meal Type, Meal Status) and automated calculation fields in Care Requests, though documentation for Meal Plans reveals a swapped source-label bug where Resident and Caretaker dropdown annotations were inverted—indicating careful QA verification is warranted during re-implementation.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Elderly Residents | `elderly-care-dash1.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash1.webp) |
| 2 | Elderly Caretakers | `elderly-care-dash2.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash2.webp) |
| 3 | Elderly Care Service Types | `elderly-care-dash3.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash3.webp) |
| 4 | Elderly Care Requests | `elderly-care-dash4.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash4.webp) |
| 5 | Daily Activity Schedules | `elderly-care-dash5.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash5.webp) |
| 6 | Health Checkups | `elderly-care-dash6.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash6.webp) |
| 7 | Meal Plans | `elderly-care-dash7.webp` | Elderly Care | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/elderly-care-dash/elderly-care-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 07 March 2025 | **Last Update:** 19 March 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Elderly Care Management Center Updated
- **v6.1** (March 21st 2025) [Added]: Add-on : Elderly Care Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Medication Administration Record (eMAR) & Allergen Safety Alerts

Resident profiles record Medications, Medical Conditions, and Dietary Preferences as passive text fields that do not cross-check against Meal Plans or daily shift tasks. Introduce a time-slotted electronic Medication Administration Record (eMAR) with missed-dose alerts and automatic red allergy/dietary warning banners whenever a Meal Plan is drafted for that resident.

### 6.2 [UX & UI] Dedicated Care Facility Operations Dashboard & Family Update Portal

Unlike peer modules, Elderly Care currently lacks an executive summary dashboard and family visibility view. Add a live Care Dashboard highlighting overdue checkups, unserved meals, active care shifts, and incident alerts—plus a read-only Family Portal where Emergency Contacts view daily meal/activity status and doctor summaries.

### 6.3 [Workflow & Automation] Shift Conflict Guard & Automated Caregiver Handover Notes

Care Requests and Daily Activities allow assigning a Caretaker without checking whether the requested hours fall within their Shift Start/End Time or overlap another resident's care slot. Enforce availability conflict checks and add shift-change handover logs for continuous 24/7 nursing care.

### 6.4 [Security & Compliance] Incident/Fall Reporting Log, Vital Signs Trend & PHI Access Auditing

Assisted-living regulations require formal incident/fall reporting, daily vital sign charts (BP, glucose, SpO2), and strict audit logs on medical attachments. Add an immutable Incident Report module, lock finalized Health Checkups against silent deletion, and audit all medical-file views.

### 6.5 [Master HRMS Integration] Caregiver Biometric Shift Attendance, Nurse Licensing & Hourly Payroll

Sync Elderly Caretakers directly with Master HRMS employee records to track nursing/CPR certification expiries, verify actual clock-in/clock-out shift attendance against scheduled Care Requests, and feed verified Caretaker Hours * Charges Per Hour straight into Payroll.
