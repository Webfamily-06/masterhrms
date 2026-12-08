# Rotas — Detailed Product Page Analysis

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Official Product Page](https://workdo.io/product/dash-saas-add-ons/rotas-dash-saas-add-on/)

## 1. Product Overview & Positioning

- **Product Title:** Rotas – Dash SaaS Add-On
- **Headline (H1):** Staff Rota Scheduling Software for Shift Pattern Planning
- **Category:** Operation | **Price:** $29 | **Sales:** 158 | **Rating:** 4.8/5 (11 reviews)
- **Pre-Required:** WorkDo Dash SaaS
- **Support & Licensing:** Free 6 Months of Support · Free Lifetime Updates
- **Live Demo:** https://dash-demo.workdo.io/demo-login?addons=Rotas
- **Add-On Documentation Link:** https://workdo.io/documents/rotas-integration-in-dash-saas/

### Product Summary
The Rotas Management Add-On simplifies workforce scheduling with a visual dashboard, customizable schedules, and real-time rota updates. It supports multi-branch planning, employee availability tracking, efficient shift management, leave applications, and employee announcements across departments and locations.

Dependency Notice: This Add-On depends on the HRM Add-On, so you must activate it first to access the Rotas Add-On features.


---

## 2. Detailed Feature Breakdown (Product Page Sections)

### 2.1 Visual Shift Scheduling

The Rotas Add-On lets you build employee shift schedules using a colour-coded weekly grid. It pulls employee, shift, and leave data directly from your HRM Add-On, keeping everything accurate and up to date. Managers can filter employees by branch, department, or designation to build schedules quickly. Shifts can also repeat automatically, saving time on recurring weekly planning.

**Section Visuals:** `rotas-dash2.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash2.webp))

### 2.2 Publish and Share Schedules

Once ready, schedules can be published to make shifts visible to employees instantly. They can be shared through a secure link, email, or downloadable file, whichever suits your team. Shared links can be password-protected or set to expire for added control. Schedules can also be exported as PDF or Excel for easy record-keeping.

**Section Visuals:** `rotas-dash3.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash3.webp))

### 2.3 Reuse and Customise Schedules

Instead of rebuilding schedules weekly, an existing week's shifts can be copied to another week in seconds. The system automatically skips holidays, approved leave, and non-working days for accuracy. Individual employees can also have custom work schedules, separate from the standard company-wide setup. This makes handling part-time staff and unique shift patterns simple.

**Section Visuals:** `rotas-dash4.webp` ([View](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash4.webp))

---

## 3. Product Visual & Screenshot Analysis

### UI & Visual Layout Review
Documented across 8 product and 7 doc screenshots, Rotas centers on two rich visual workspaces: a monthly color-coded Dashboard calendar (blue shifts, red leave, '+x more' overflow pills, four top KPI cards, and a right-side Current Month Rotas list) and the Manage Rotas Mon–Sun matrix grid with a dense top-right icon toolbar (Publish, Share, Download, Send Mail, Copy) and filter dropdowns. Manage Work Schedules uses a clean two-column layout pairing a 7-day toggle card with a live green/red dot Summary panel.

### Complete Product Image & Screenshot Inventory (8 assets)

| # | Role | Filename | Context / Alt Text | Source URL |
| --- | --- | --- | --- | --- |
| 1 | `banner` | `rotas-dash-banner.webp` | Rotas | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash-banner.webp) |
| 2 | `feature` | `rotas-dash1.webp` | Overview | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash1.webp) |
| 3 | `feature` | `rotas-dash2.webp` | Visual Shift Scheduling | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash2.webp) |
| 4 | `feature` | `rotas-dash3.webp` | Publish and Share Schedules | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash3.webp) |
| 5 | `feature` | `rotas-dash4.webp` | Reuse and Customise Schedules | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash4.webp) |
| 6 | `screenshot` | `rotas-dash5.webp` | Rotas | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash5.webp) |
| 7 | `screenshot` | `rotas-dash6.webp` | Rotas | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash6.webp) |
| 8 | `screenshot` | `rotas-dash7.webp` | Rotas | [Open](https://workdo.io/wp-content/themes/storefront-child/assets/images/add-ons/dash-saas/rotas-dash/rotas-dash7.webp) |

---

## 4. Feature-to-System Response Map

| Feature / Stage | Trigger | Backend Processing | Observable System Response |
| --- | --- | --- | --- |
| HRM Dependency & Data Hydration | Manager navigates to Rotas Dashboard or Manage Rotas | Verifies HRM Add-On activation state and fetches live employees, organizational filters, approved leave ranges, and company holidays | Populates Branch/Department/Designation dropdowns and pre-marks leave/holiday cells (red leave blocks on calendar) to prevent invalid shift assignments |
| Cell Shift Creation with Night Shift Helper | Manager clicks '+' on an employee/date cell in the weekly grid | Locks Employee and Date context, checks if the employee has a night shift profile, and queries existing rotas on that date | Opens Create Rota modal displaying a Night Shift quick-fill banner (e.g., 22:00–06:00 with 'Use' button) and an expandable Existing Rotas counter |
| Intelligent Copy Week Execution | Manager selects a Target Week in the Copy Week modal and clicks Copy | Iterates over Source Week shifts and cross-checks each employee's target dates against approved HRM leave, company holidays, and individual Manage Work Schedules off-days | Duplicates only eligible shifts into the Target Week grid and skips conflicting leave, holiday, or non-working days automatically |
| Schedule Publishing & Secure Link Sharing | Manager clicks Publish Week and then creates a link in the Share Schedule modal with expiry date and password protection | Transitions week rota records from Pending to Published status, generates a tokenized share URL with bcrypt password hash and expiration timestamp | Updates the week status badge to Published, exposes shifts to employee dashboards, and returns a gated public link for external or mobile viewing |
| Individual Work Schedule Override | Manager selects an employee on Manage Work Schedules, toggles Mon–Sun switches, and clicks Save Changes | Persists employee-specific working/off day overrides while respecting company-level disabled days | Updates the right-hand Summary panel counts (green-dot Working Days vs red-dot Off Days) and immediately alters future Copy Week eligibility |

---

## 5. Customer Reviews & Community Comments

### Customer Reviews (15 extracted of 11)
- **Maya Khan** (2025-09-14) : Code is clean and well organized
- **Maya Khan** (2025-09-14) : Code is clean and well organized
- **Sami Al-Qadri** (2025-09-10) : Customer support provides timely assistance
- **Sami Al-Qadri** (2025-09-10) : Customer support provides timely assistance
- **Omar Saleh** (2025-04-16) : Documentation is clear comprehensive and easy to follow
- **Omar Saleh** (2025-04-16) : Documentation is clear comprehensive and easy to follow
- **Zayrah** (2025-02-12) : Documentation is detailed and helpful
- **Zayrah** (2025-02-12) : Documentation is detailed and helpful
- **Javi Herrera** (2024-11-25) : Design consistency ensures a seamless user journey
- **Javi Herrera** (2024-11-25) : Design consistency ensures a seamless user journey
- **Mazin Al-Salem** (2024-10-23) : Flexible options to suit different project needs
- **Mazin Al-Salem** (2024-10-23) : Flexible options to suit different project needs
- **Keily8** (2024-04-01) : Perfect module, perfect work, and fantastic service and support. Is great to work with very profesional people.
- **Keily8** (2024-04-01) : Perfect module, perfect work, and fantastic service and support. Is great to work with very profesional people.
- **Dac style4** (2024-01-06) : the Team deserve 5 Star for following reason; 1- Customer Support2- Feature Availability3- Design Quality 4- Documentation Quality


---

## 6. Related Add-Ons Featured on Page

- **Parking Management** (`parking-management-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/parking-management-dash-saas-add-on/)
- **E-Invoice for European** (`e-invoice-for-european-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/e-invoice-for-european-dash-saas-add-on/)
- **PEST Analysis Model** (`pest-analysis-model-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/pest-analysis-model-dash-saas-add-on/)
- **Box** (`box-dash-saas-add-on`) — [Product Page](https://workdo.io/product/dash-saas-add-ons/box-dash-saas-add-on/)

---

## 7. Product & UX Improvement Suggestions

### 1. Add Shift Swap Marketplace, Open-Shift Bidding, and Labor Compliance Guardrails (`Workflow & Automation`)
Scheduling is strictly top-down with no employee self-service shift swaps or overtime/rest-period warnings. Add configurable labor law validation (max weekly hours, minimum 11-hour rest gap between night and morning shifts, consecutive day caps) that warns managers inside the Create Rota modal and Copy Week preview.

### 2. Enable Drag-and-Drop Shift Reassignment and Inline Coverage Heatmaps (`UX & UI`)
Managers currently click '+' per cell or copy entire weeks. Introduce drag-and-drop shift moving/cloning across the weekly grid plus a bottom coverage summary row showing scheduled headcount vs target staffing per shift/department for each day.

### 3. Audit External Shared Schedule Access and Enforce Scoped Data Minimization (`Security & Compliance`)
Password-protected public Share Schedule links expose employee names and shift timings outside authenticated sessions. Add link revocation controls, view-access logs, and an option to redact sensitive notes or phone numbers on externally shared links.

### 4. Close the Loop with Attendance Verification, Shift Differentials, and Payroll Costing (`Master HRMS Integration`)
While Rotas reads HRM employees and leave, scheduled shifts do not feed back into attendance late/early detection or payroll night-shift allowance calculations. In Master HRMS, make published Rotas the authoritative shift schedule for Attendance punch matching and live labor-cost budgeting per week.
