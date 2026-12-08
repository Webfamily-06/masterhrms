# Elderly Care Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Elderly Care Management |
| **Full Marketplace Title** | Elderly Care Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Elderly Care Management Software for Residential Homes |
| **Slug / Product ID** | `elderly-care-management-dash-saas-add-on` (WP ID: `20957`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #218 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 12 sales · 5/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 07 March 2025 |
| **Last Updated** | 19 March 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/elderly-care-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/elderly-care-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ElderlyCare |
| **Captured Media Assets** | 8 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1520 Words |

---

## 2. Core Add-On Function

The Elderly Care Management Add-On provides assisted-living residences, nursing homes, and in-home senior care agencies with a centralized platform for coordinating resident wellness, caregiver shifts, billable care requests, daily activities, medical checkups, and specialized meal plans. Care managers maintain detailed medical conditions, medications, emergency contacts, and dietary preferences alongside qualified caretaker rosters with hourly charge rates. Automated duration and cost computation on care requests ensures accurate service billing while keeping daily physical, clinical, and nutritional routines synchronized.

### Primary Roles & Actors
- **Senior Care Facility Administrator**
- **Assigned Elderly Caretaker / Nurse Aide**
- **Visiting Physician / Clinical Coordinator**
- **Dietary & Activity Coordinator**
- **Resident Family / Emergency Contact**

### Key Functional Capabilities
- Centralized Resident Profiles capturing DOB, Gender, Admission Date, Emergency Contact, Address, Medical Conditions, Medications, Dietary Preferences, and Special Needs
- Caretaker Roster & Rate Directory recording contact info, Qualifications, experience, daily Shift Start/End Times, shift duration, and Charges Per Hour
- Configurable Care Service Types defining billable care categories (e.g., mobility support, personal hygiene, physiotherapy escort) with standard Charges and Active/Inactive status
- Automated Care Request Cost Engine pairing Service Type, Caretaker, Resident, and Bank Account while automatically computing Duration (Hours), Service Type Charges, Caretaker Charges, and Payment Status
- Daily Activity Schedules & Clinical Health Checkups tracking recreational/therapeutic routines (Draft, Started, Completed) and doctor visits with Prescriptions, Remarks, Next Checkup Dates, and attached medical documents
- Personalized Meal Plan Management assigning Breakfast, Lunch, and Dinner menus with Food Items, Special Dietary Notes, responsible Caretaker, and Pending/Prepared/Served status tracking

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Setup starts by configuring billable categories in Elderly Care Service Types (Name, Description, Charges, Status), onboarding caregiving staff in Elderly Caretakers (Shift Start/End Time, Duration, Charges Per Hour, Qualifications), and admitting seniors in Elderly Residents (Admission Date, Emergency Contact, Medical Conditions, Medications, Dietary Preferences, Special Needs). Core operations coordinate daily support across four linked modules: administrators create billable Elderly Care Requests where selecting Service Type, Caretaker, and Shift Start/End Time auto-calculates Duration (Hours) and populates combined service and hourly charges tied to a Bank Account; care coordinators schedule group or individual engagement in Daily Activity Schedules (Draft -> Started -> Completed); kitchen and care aides manage Breakfast/Lunch/Dinner preparation and delivery in Meal Plans (Pending -> Prepared -> Served) honoring dietary restrictions; and clinical staff log doctor appointments, prescriptions, file attachments, and follow-up dates in Health Checkups.

```mermaid
flowchart TD
  A["Configure Care Service Types & Caretaker Shifts/Rates"] --> B["Admit Elderly Residents with Medical & Dietary Profiles"]
  B --> C["Create Elderly Care Request (Auto-Compute Hours & Charges)"]
  C --> D["Link Bank Account & Track Payment Status"]
  B --> E["Schedule Daily Activities (Draft to Completed)"]
  B --> F["Manage Meal Plans (Pending to Served)"]
  B --> G["Log Health Checkups, Prescriptions & Next Visit Dates"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Care Request Duration & Fee Auto-Calculation | Coordinator selects a Service Type and Elderly Caretaker and picks Shift Start Time and Shift End Time in Elderly Care Requests | Computes elapsed Duration (Hours) from time pickers, fetches configured Service Type Charges and Caretaker Charges Per Hour, and totals billable amount | Auto-populates Duration, Service Charges, Caretaker Charges, and Total Amount inline and persists the request linked to the chosen Bank Account |
| Daily Activity Execution Progression | Coordinator creates or updates an activity in Daily Activity Schedules toggling Status across Draft, Started, or Completed | Binds selected Elderly Caretaker, Elderly Residents, and Start/End DateTime window | Updates activity status badge and enables filtering by Status and Caretaker across resident wellness logs |
| Meal Preparation & Serving State Tracking | Dietary aide creates or updates a Meal Plan selecting Breakfast/Lunch/Dinner and toggling Pending, Prepared, or Served | Associates Food Items and Special Dietary Notes with the target Elderly Resident and assigned Caretaker | Displays real-time meal delivery progress across Manage Meal Plans to prevent missed or incorrect resident meals |
| Clinical Checkup & Attachment Archival | Staff submits a Health Checkup record with Doctor Name, Checkup Date, Prescription, Remarks, Next Checkup Date, and uploaded medical documents | Stores clinical notes and attached PDF/image reports under the resident's longitudinal medical history | Lists searchable checkup history filterable by Resident or Checkup Date for upcoming clinical follow-ups |
| Service Type & Roster Filtering | Administrator searches residents/caretakers or filters Service Types by Status using Apply/Clear | Executes filtered database queries across active care service offerings and staff shift profiles | Returns scoped care services, caretaker shift timings, and resident admission records cleanly |


### Documented State Transitions
- Status from the dropdown (Draft, Started, Completed), choose Elderly Caretaker from the dropdown (comes from the

---

## 5. Changelog & Version History

- **Published:** 07 March 2025 | **Last Updated:** 19 March 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.2` | March 19th 2026 | Updated | Add-on : Elderly Care Management Center Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Elderly Care Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Medication Administration Record (eMAR) & Allergen Safety Alerts**
   Resident profiles record Medications, Medical Conditions, and Dietary Preferences as passive text fields that do not cross-check against Meal Plans or daily shift tasks. Introduce a time-slotted electronic Medication Administration Record (eMAR) with missed-dose alerts and automatic red allergy/dietary warning banners whenever a Meal Plan is drafted for that resident.

2. **[UX & UI] Dedicated Care Facility Operations Dashboard & Family Update Portal**
   Unlike peer modules, Elderly Care currently lacks an executive summary dashboard and family visibility view. Add a live Care Dashboard highlighting overdue checkups, unserved meals, active care shifts, and incident alerts—plus a read-only Family Portal where Emergency Contacts view daily meal/activity status and doctor summaries.

3. **[Workflow & Automation] Shift Conflict Guard & Automated Caregiver Handover Notes**
   Care Requests and Daily Activities allow assigning a Caretaker without checking whether the requested hours fall within their Shift Start/End Time or overlap another resident's care slot. Enforce availability conflict checks and add shift-change handover logs for continuous 24/7 nursing care.

4. **[Security & Compliance] Incident/Fall Reporting Log, Vital Signs Trend & PHI Access Auditing**
   Assisted-living regulations require formal incident/fall reporting, daily vital sign charts (BP, glucose, SpO2), and strict audit logs on medical attachments. Add an immutable Incident Report module, lock finalized Health Checkups against silent deletion, and audit all medical-file views.

5. **[Master HRMS Integration] Caregiver Biometric Shift Attendance, Nurse Licensing & Hourly Payroll**
   Sync Elderly Caretakers directly with Master HRMS employee records to track nursing/CPR certification expiries, verify actual clock-in/clock-out shift attendance against scheduled Care Requests, and feed verified Caretaker Hours * Charges Per Hour straight into Payroll.
