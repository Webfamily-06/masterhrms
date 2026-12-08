# Rotas — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/rotas-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Rotas – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create staff schedules and manage shift planning in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/rotas-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Rotas |
| **Documented Sections** | 12 |
| **Documentation Word Count** | 785 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | HRM, System Setup |
| **Detected UI Actions** | Search, Edit, Delete, Schedule, Publish, Download, Send, Create, Save Changes |

---

## 2. End-to-End Functional Flow Explanation

Prerequisites require the HRM Add-On to be activated and populated with employees, branches, departments, designations, company holidays, and approved leaves. In setup, managers optionally configure individual employee day-off exceptions via Manage Work Schedules (overriding company-wide Mon–Sun defaults). During weekly scheduling on Manage Rotas, managers filter the employee-by-day matrix by branch, department, or designation, click '+' on open cells to create shifts (optionally using the Night Shift quick-fill banner or reviewing existing shifts for that day), or use Copy Rotas to replicate a prior week while auto-skipping leaves, holidays, and off days. Once finalized, managers click Publish Week to expose shifts to employees, and optionally trigger Send Mail, Download Rotas (PDF/Excel for selected or all employees), or Share Schedule (generating a link with optional expiry date and password protection). All published and pending rotas sync visually to the Rotas Dashboard calendar and Current Month Rotas feed.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Verify HRM Add-On Active & Sync Staff, Leave & Holidays"] --> B["Configure Per-Employee Working Days in Manage Work Schedules"]
  B --> C["Open Manage Rotas Weekly Grid & Filter by Branch/Dept"]
  C --> D{"Build Shifts Manually or Copy Prior Week?"}
  D -->|"Manual"| E["Click Cell + Modal & Apply Work Type or Night Shift Preset"]
  D -->|"Reuse"| F["Copy Source Week to Target Week Auto-Skipping Leave & Holidays"]
  E --> G["Publish Week to Expose Shifts to Staff"]
  F --> G
  G --> H["Distribute via Email, PDF/Excel Export or Expiring Share Link"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| HRM Dependency & Data Hydration | Manager navigates to Rotas Dashboard or Manage Rotas | Verifies HRM Add-On activation state and fetches live employees, organizational filters, approved leave ranges, and company holidays | Populates Branch/Department/Designation dropdowns and pre-marks leave/holiday cells (red leave blocks on calendar) to prevent invalid shift assignments |
| Cell Shift Creation with Night Shift Helper | Manager clicks '+' on an employee/date cell in the weekly grid | Locks Employee and Date context, checks if the employee has a night shift profile, and queries existing rotas on that date | Opens Create Rota modal displaying a Night Shift quick-fill banner (e.g., 22:00–06:00 with 'Use' button) and an expandable Existing Rotas counter |
| Intelligent Copy Week Execution | Manager selects a Target Week in the Copy Week modal and clicks Copy | Iterates over Source Week shifts and cross-checks each employee's target dates against approved HRM leave, company holidays, and individual Manage Work Schedules off-days | Duplicates only eligible shifts into the Target Week grid and skips conflicting leave, holiday, or non-working days automatically |
| Schedule Publishing & Secure Link Sharing | Manager clicks Publish Week and then creates a link in the Share Schedule modal with expiry date and password protection | Transitions week rota records from Pending to Published status, generates a tokenized share URL with bcrypt password hash and expiration timestamp | Updates the week status badge to Published, exposes shifts to employee dashboards, and returns a gated public link for external or mobile viewing |
| Individual Work Schedule Override | Manager selects an employee on Manage Work Schedules, toggles Mon–Sun switches, and clicks Save Changes | Persists employee-specific working/off day overrides while respecting company-level disabled days | Updates the right-hand Summary panel counts (green-dot Working Days vs red-dot Off Days) and immediately alters future Copy Week eligibility |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Rotas Management Add-On is an employee scheduling platform with a visual, colour-coded dashboard for workforce planning. It draws its employees, shifts, holidays, and approved leave live from the HRM Add-On and lets managers build a weekly shift grid, publish it, and share it with staff, by email, shareable link, or downloadable PDF/Excel file.

Dependency Notice: The Rotas Add-On is dependent on the HRM Add-On. If the HRM Add-On is disabled, the Rotas Add-On will not function. Ensure that the HRM Add-On is activated to utilize the Rotas features.

### How to Install the Add-On?

To Set Up the Rotas Add-On, you can follow this link: Setup Add-On.

### How to Use the Rotas Add-On?


#### Rotas Dashboard

- After logging in, the Rotas dashboard displays your complete scheduling overview. Key statistics show Total Employees, Total Rotas, Published Rotas, and Pending Rotas (Current Month).
- The monthly calendar view displays scheduled shifts and leave with colour-coded entries: blue for working shifts and red for leave. Calendar navigation includes previous/next arrows, a Today button, and Month/Week/Day view toggle options.
- When multiple employees have entries on the same day, the calendar stacks them vertically and shows a “+x more” indicator to view the remaining entries.
- The Current Month Rotas panel lists upcoming entries with employee name, date, and time, along with a status badge, shift for working shifts, or Leave for approved leave.

- **UI Screenshot:** `rotas-dash1.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash1.webp))

#### Manage Rotas

- The Manage Rotas page displays a weekly schedule grid with employees listed in rows and dates (Monday to Sunday) in columns.
- Use the Search Employee field with the Search button to locate a specific employee, or filter using the All Branches, All Departments, and All Designations dropdowns (these are generated from System Setup). Click Clear Filters to remove all applied filters.
- Date navigation arrows let you move to the previous or next week; the current week range is shown alongside a publish status badge.
- Each grid cell shows one of the following:
- Hovering over an existing shift entry reveals Edit and Delete icons.
- Action icons in the top right provide quick access to Share Schedule, Publish Week, Download Rotas, Send Mail, and Copy Rotas functionality.

- **UI Screenshot:** `rotas-dash2.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash2.webp))

##### Creating a Rota (Shift)

- Click the “+” button on any employee/date cell to open the Create Rota modal. The Employee and Date are shown at the top and cannot be changed.
- If the employee has a night shift configured, a quick-fill banner appears (e.g., “Night Shift: 22:00 – 06:00”) with a Use button to auto-fill the start and end times.
- Choose the Work Type:
- The Existing Rotas section expands to show a count of shifts already scheduled for that employee on that date.

- **UI Screenshot:** `rotas-dash3.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash3.webp))

##### Publishing the Week

- Click the Publish icon (tooltip: “Publish Week”) in the top-right action bar to make the current week’s shifts visible to employees.

##### Sharing the Schedule

- Click the Share icon (tooltip: “Share Schedule”) to open the Share Schedule modal.
- The modal confirms the date range being shared (e.g., “Create a shareable link for the schedule from 2026-09-07 to 2026-09-13”).
- Add an optional Description for the shared schedule.
- Enable Set expiry date to make the link expire automatically, and/or Password protect to require a password to view it.
- Click Cancel or Create Link to generate the shareable link.

- **UI Screenshot:** `rotas-dash4.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash4.webp))

##### Downloading Rotas

- Click the Download icon (tooltip: “Download Rotas”) to open the Download Rotas modal for the currently displayed date range.
- Choose the export format: PDF or Excel.
- Under Select Employees, tick individual employees or click Select All.
- Click Cancel, or Download PDF / Download Excel to export the file.

- **UI Screenshot:** `rotas-dash5.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash5.webp))

##### Emailing the Schedule

- Click the Send Mail icon (tooltip: “Send Mail”) in the action bar to email the current schedule to the relevant employees.

##### Copying a Week

- Click the Copy icon (tooltip: “Copy Rotas”) to open the Copy Week modal.
- The Source Week is pre-filled with the week currently shown in the grid; select the Target Week you want to copy it to.
- An info panel explains that the system will:
- Click Cancel or Copy to duplicate the week’s shifts into the target week.

- **UI Screenshot:** `rotas-dash6.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash6.webp))

#### Manage Work Schedules

- The Manage Work Schedules page lets you configure working days for individual employees, overriding the company-wide schedule for that person.
- Select an employee from the dropdown in the top right, then click Save Changes to apply edits.
- The Schedule for [Employee Name] section lists each day of the week (Monday–Sunday) with a toggle switch, On for a working day or Off for a day off. Days that are disabled at the company level are shown with a Disabled label and cannot be toggled.
- The Summary panel on the right shows the Working Days count with a green-dot list of working days, and the Off Days count with a red-dot list of off days.

- **UI Screenshot:** `rotas-dash7.webp` — Rotas Integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Documented across 8 product and 7 doc screenshots, Rotas centers on two rich visual workspaces: a monthly color-coded Dashboard calendar (blue shifts, red leave, '+x more' overflow pills, four top KPI cards, and a right-side Current Month Rotas list) and the Manage Rotas Mon–Sun matrix grid with a dense top-right icon toolbar (Publish, Share, Download, Send Mail, Copy) and filter dropdowns. Manage Work Schedules uses a clean two-column layout pairing a 7-day toggle card with a live green/red dot Summary panel.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Rotas Dashboard | `rotas-dash1.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash1.webp) |
| 2 | Manage Rotas | `rotas-dash2.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash2.webp) |
| 3 | Creating a Rota (Shift) | `rotas-dash3.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash3.webp) |
| 4 | Sharing the Schedule | `rotas-dash4.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash4.webp) |
| 5 | Downloading Rotas | `rotas-dash5.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash5.webp) |
| 6 | Copying a Week | `rotas-dash6.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash6.webp) |
| 7 | Manage Work Schedules | `rotas-dash7.webp` | Rotas Integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/rotas-dash/rotas-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Rotas Add-on : Rotas Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Rotas Add-on : Rotas Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : Rotas Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : Rotas Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Shift Swap Marketplace, Open-Shift Bidding, and Labor Compliance Guardrails

Scheduling is strictly top-down with no employee self-service shift swaps or overtime/rest-period warnings. Add configurable labor law validation (max weekly hours, minimum 11-hour rest gap between night and morning shifts, consecutive day caps) that warns managers inside the Create Rota modal and Copy Week preview.

### 6.2 [UX & UI] Enable Drag-and-Drop Shift Reassignment and Inline Coverage Heatmaps

Managers currently click '+' per cell or copy entire weeks. Introduce drag-and-drop shift moving/cloning across the weekly grid plus a bottom coverage summary row showing scheduled headcount vs target staffing per shift/department for each day.

### 6.3 [Security & Compliance] Audit External Shared Schedule Access and Enforce Scoped Data Minimization

Password-protected public Share Schedule links expose employee names and shift timings outside authenticated sessions. Add link revocation controls, view-access logs, and an option to redact sensitive notes or phone numbers on externally shared links.

### 6.4 [Master HRMS Integration] Close the Loop with Attendance Verification, Shift Differentials, and Payroll Costing

While Rotas reads HRM employees and leave, scheduled shifts do not feed back into attendance late/early detection or payroll night-shift allowance calculations. In Master HRMS, make published Rotas the authoritative shift schedule for Attendance punch matching and live labor-cost budgeting per week.
