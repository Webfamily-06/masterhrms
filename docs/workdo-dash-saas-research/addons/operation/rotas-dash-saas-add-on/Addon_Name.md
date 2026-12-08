# Rotas — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Rotas |
| **Full Marketplace Title** | Rotas – Dash SaaS Add-On |
| **SEO Positioning Headline** | Staff Rota Scheduling Software for Shift Pattern Planning |
| **Slug / Product ID** | `rotas-dash-saas-add-on` (WP ID: `2912`) |
| **Primary Category** | Operation (`operation`) |
| **All Categories** | Operation |
| **Catalog Popularity Rank** | #24 of 328 |
| **Price** | $29 |
| **Sales & Rating** | 158 sales · 4.8/5 (11 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/rotas-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/rotas-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Rotas |
| **Captured Media Assets** | 8 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 12 Sections · 785 Words |

---

## 2. Core Add-On Function

Delivers visual, color-coded employee shift scheduling and multi-branch rota planning tightly integrated with WorkDo Dash SaaS's HRM Add-On. By dynamically consuming live employee directories, organizational hierarchies (branches, departments, designations), holidays, and approved leave from HRM, it prevents double-booking and enables managers to build, copy, publish, export, email, and securely share weekly shift schedules across distributed locations.

### Primary Roles & Actors
- **Operations / Shift Manager**
- **HR Scheduler / Branch Manager**
- **Department Supervisor**
- **Scheduled Employee**

### Key Functional Capabilities
- Strict HRM live integration pulling employees, branches, departments, designations, night-shift presets, company holidays, and approved leave directly into the scheduling canvas
- Rotas Dashboard featuring monthly KPI counters (Total Employees, Total Rotas, Published, Pending), color-coded monthly calendar (blue shifts, red leave) with '+x more' overflow stacking, and Current Month Rotas panel
- Weekly Monday–Sunday matrix grid (Manage Rotas) with employee search, Branch/Department/Designation filters, per-cell shift creation modal, and Night Shift quick-fill banner (e.g., 22:00–06:00)
- One-click Copy Week utility that duplicates a source week's shifts to a target week while automatically skipping holidays, approved leave, and employee non-working days
- Controlled distribution suite: Publish Week toggle, password-protected and time-expiring Shareable Schedule links, multi-employee PDF/Excel exports, and Send Mail notifications
- Per-employee Manage Work Schedules page allowing managers to override company-wide working days (Mon–Sun toggle switches) with live Working Days vs Off Days summary panels

### Cross-Module Ecosystem Touchpoints
`HRM` · `System Setup`

---

## 3. High-Level Add-On Flow

Prerequisites require the HRM Add-On to be activated and populated with employees, branches, departments, designations, company holidays, and approved leaves. In setup, managers optionally configure individual employee day-off exceptions via Manage Work Schedules (overriding company-wide Mon–Sun defaults). During weekly scheduling on Manage Rotas, managers filter the employee-by-day matrix by branch, department, or designation, click '+' on open cells to create shifts (optionally using the Night Shift quick-fill banner or reviewing existing shifts for that day), or use Copy Rotas to replicate a prior week while auto-skipping leaves, holidays, and off days. Once finalized, managers click Publish Week to expose shifts to employees, and optionally trigger Send Mail, Download Rotas (PDF/Excel for selected or all employees), or Share Schedule (generating a link with optional expiry date and password protection). All published and pending rotas sync visually to the Rotas Dashboard calendar and Current Month Rotas feed.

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| HRM Dependency & Data Hydration | Manager navigates to Rotas Dashboard or Manage Rotas | Verifies HRM Add-On activation state and fetches live employees, organizational filters, approved leave ranges, and company holidays | Populates Branch/Department/Designation dropdowns and pre-marks leave/holiday cells (red leave blocks on calendar) to prevent invalid shift assignments |
| Cell Shift Creation with Night Shift Helper | Manager clicks '+' on an employee/date cell in the weekly grid | Locks Employee and Date context, checks if the employee has a night shift profile, and queries existing rotas on that date | Opens Create Rota modal displaying a Night Shift quick-fill banner (e.g., 22:00–06:00 with 'Use' button) and an expandable Existing Rotas counter |
| Intelligent Copy Week Execution | Manager selects a Target Week in the Copy Week modal and clicks Copy | Iterates over Source Week shifts and cross-checks each employee's target dates against approved HRM leave, company holidays, and individual Manage Work Schedules off-days | Duplicates only eligible shifts into the Target Week grid and skips conflicting leave, holiday, or non-working days automatically |
| Schedule Publishing & Secure Link Sharing | Manager clicks Publish Week and then creates a link in the Share Schedule modal with expiry date and password protection | Transitions week rota records from Pending to Published status, generates a tokenized share URL with bcrypt password hash and expiration timestamp | Updates the week status badge to Published, exposes shifts to employee dashboards, and returns a gated public link for external or mobile viewing |
| Individual Work Schedule Override | Manager selects an employee on Manage Work Schedules, toggles Mon–Sun switches, and clicks Save Changes | Persists employee-specific working/off day overrides while respecting company-level disabled days | Updates the right-hand Summary panel counts (green-dot Working Days vs red-dot Off Days) and immediately alters future Copy Week eligibility |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Rotas Add-on : Rotas Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Rotas Add-on : Rotas Updated |
| `v5.4` | November 20th 2024 | Updated | Add-on : Rotas Updated |
| `v1.4` | Jul 11th 2023 | Added | Add-on : Rotas Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Shift Swap Marketplace, Open-Shift Bidding, and Labor Compliance Guardrails**
   Scheduling is strictly top-down with no employee self-service shift swaps or overtime/rest-period warnings. Add configurable labor law validation (max weekly hours, minimum 11-hour rest gap between night and morning shifts, consecutive day caps) that warns managers inside the Create Rota modal and Copy Week preview.

2. **[UX & UI] Enable Drag-and-Drop Shift Reassignment and Inline Coverage Heatmaps**
   Managers currently click '+' per cell or copy entire weeks. Introduce drag-and-drop shift moving/cloning across the weekly grid plus a bottom coverage summary row showing scheduled headcount vs target staffing per shift/department for each day.

3. **[Security & Compliance] Audit External Shared Schedule Access and Enforce Scoped Data Minimization**
   Password-protected public Share Schedule links expose employee names and shift timings outside authenticated sessions. Add link revocation controls, view-access logs, and an option to redact sensitive notes or phone numbers on externally shared links.

4. **[Master HRMS Integration] Close the Loop with Attendance Verification, Shift Differentials, and Payroll Costing**
   While Rotas reads HRM employees and leave, scheduled shifts do not feed back into attendance late/early detection or payroll night-shift allowance calculations. In Master HRMS, make published Rotas the authoritative shift schedule for Attendance punch matching and live labor-cost budgeting per week.
