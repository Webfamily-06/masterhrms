# Optical & Eyecare Center — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Optical & Eyecare Center |
| **Full Marketplace Title** | Optical & Eyecare Center – Dash SaaS Add-On |
| **SEO Positioning Headline** | Optical and Eyecare Management Software for Opticians |
| **Slug / Product ID** | `optical-eyecare-center-dash-saas-add-on` (WP ID: `20651`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #217 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 12 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 February 2025 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/optical-eyecare-center-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/optical-eyecare-center-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=OpticalAndEyeCareCenter |
| **Captured Media Assets** | 9 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 2003 Words |

---

## 2. Core Add-On Function

The Optical & Eyecare Center Add-On unifies optometry clinical workflows and optical retail store operations within WorkDo Dash SaaS. Practices manage licensed optometrists/doctors, patient medical histories, expiry-tracked eye test prescriptions, multi-type clinical appointments, serialized eyewear stock, and itemized eyewear orders that automatically post into Dash SaaS Accounting. Real-time clinic KPIs alongside Appointment Status and Order Status donut charts give practice owners visibility across both clinical throughput and optical retail revenue.

### Primary Roles & Actors
- **Optometrist / Eye Doctor**
- **Optical Clinic Receptionist**
- **Dispensing Optician / Retail Clerk**
- **Clinic & Store Manager**
- **Eye Care Patient**

### Key Functional Capabilities
- Optical & Eye Care Dashboard displaying 5 KPI cards (Total Patients, Total Doctors, Prescriptions, Appointments, Orders) plus dual Appointment Status (Scheduled/Confirmed/Cancelled) and Order Status (Draft/Paid) donut charts
- Doctor Credential Registry scoped strictly to Doctor-role users with auto-generated Doctor Codes, License Numbers, experience, qualifications, consultation fees, and 4-state availability (Active, On Leave, Busy, Inactive)
- Eye Patient Profiles & Prescription Tracking recording preferred doctors, medical history, test dates, exam findings, and Prescription Expiry Dates with automatic overdue expiry flagging
- Clinical Appointment Scheduler linking patients and doctors across Consultation, Follow-up, and Emergency visit types with Scheduled, Confirmed, Completed, and Cancelled states
- Multi-Step Eyewear Catalog Builder managing item Name, auto-generated SKUs, Taxes (GST, VAT, Service, Sales Tax), categories, sale/purchase pricing, units, inventory quantities, and primary/gallery product imagery
- Real-Time Eyewear Order Checkout generating unique Order Numbers, attaching Bank Accounts, Extra Charges, and Prescription Details, computing live Subtotal/Discount/Tax/Total summaries, and posting finalized orders to Accounting

### Cross-Module Ecosystem Touchpoints
`Accounting` · `Account` · `Sales` · `Inventory` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins by onboarding optometrists in Manage Doctors (filtered to Doctor-role users with auto-generated Doctor Codes, License Numbers, consultation fees, and Active/On Leave/Busy/Inactive availability) and building the optical retail inventory via the multi-step Manage Eyewear Items wizard (SKU auto-generation, tax class, pricing, stock, and multi-photo gallery). Clinical operations start by registering patients in Eye Patients (capturing Preferred Doctor and Medical History) and booking visits in Eye Care Appointments (Consultation, Follow-up, or Emergency). During or after the exam, clinicians record measurements and validity windows in Eye Test Prescriptions (where expired prescriptions are flagged automatically). Optical dispensing converts clinical needs into sales inside Manage Eyewear Orders, pasting or referencing Prescription Details, adding frames/lenses with per-item discounts and extra charges against a live right-hand Order Summary, and posting completed orders automatically as Accounting entries while updating Dashboard donut charts.

```mermaid
flowchart TD
  A["Onboard Licensed Doctors & Multi-Step Eyewear Catalog"] --> B["Register Eye Patients with Preferred Doctor & History"]
  B --> C["Schedule Eye Care Appointment (Consult/Follow-up/Emergency)"]
  C --> D["Record Eye Test Prescription & Expiry Date"]
  D --> E["Auto-Flag Expired Prescriptions for Follow-Up"]
  D --> F["Create Eyewear Order with Live Tax/Discount Summary"]
  F --> G["Collect Payment via Bank Account & Post to Accounting"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Role-Scoped Doctor Registration | Clinic Manager creates a doctor record selecting an eligible Doctor-role user and setting status (Active, On Leave, Busy, Inactive) | Filters user list strictly to Doctor role, mints an auto-generated Doctor Code, and stores license/fee credentials | Displays doctor row with Doctor Code, License Number, Consultation Fee, and status badge across Manage Doctors and Patient Preferred Doctor dropdowns |
| Prescription Expiry Detection | Optometrist saves an Eye Test Prescription with Test Date, Test Results, and Prescription Expiry Date | Evaluates Prescription Expiry Date against current date on listing retrieval to detect lapsed optical prescriptions | Visually flags expired prescription dates in Manage Eye Test Prescriptions to prompt clinical re-examination follow-ups |
| Multi-Step Eyewear Item Creation | Optician clicks Generate SKU in Step 1, enters pricing/stock in Step 2, and uploads gallery images in Step 3 | Synthesizes a unique SKU code, binds selected tax rate (GST/VAT/Service/Sales Tax), and initializes retail inventory quantity | Publishes the eyewear item with thumbnail, SKU, price, and quantity into Manage Eyewear Items and order item selectors |
| Live Eyewear Order Calculation & Accounting Post | Clerk adds eyewear products, Qty, Unit Price, Discounts, and Extra Charges in Manage Eyewear Orders and finalizes payment | Generates unique Order Number, recalculates right-side Subtotal, Discount, Tax, and Total live, and creates corresponding Accounting entries | Updates Order Status from Draft to Paid, reflects updated payment split in the Dashboard Order Status donut chart, and logs revenue in Accounting |
| Appointment State Tracking | Receptionist creates or updates an Eye Care Appointment selecting Appointment Type and Status (Scheduled, Confirmed, Completed, Cancelled) | Links Patient, Doctor, Date & Time, and visit category while recalculating clinic schedule distribution | Updates colored status badges in Manage Eye Care Appointments and refreshes the Dashboard Appointment Status donut chart |


---

## 5. Changelog & Version History

- **Published:** 28 February 2025 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.1` | March 3rd 2026 | Updated | Add-on : Optical & Eyecare Center Updated |
| `v6.0` | March 3rd 2025 | Added | Add-on : Optical & Eye Care Center Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[UX & UI] Structured OD/OS Optometry Grid (SPH, CYL, AXIS, ADD, PD) Linked to Orders**
   Eye Test Prescriptions and Eyewear Orders currently capture optical measurements inside free-text areas (`Test Results`, `Prescription Details`). Replace free text with a structured ophthalmic matrix (Right OD / Left OS Sphere, Cylinder, Axis, Prism, Add Power, Pupillary Distance) that auto-populates onto Eyewear Orders and prints standardized Rx cards.

2. **[Workflow & Automation] Optical Lab Lens-Grinding Job Tracking & SMS Ready-for-Pickup Alerts**
   Custom prescription glasses require external lab edging/coating before delivery. Add a lab job-ticket sub-state on Eyewear Orders (Sent to Lab -> Lens Edging -> QC Inspection -> Ready for Pickup -> Delivered) with automated SMS/WhatsApp pickup notifications and automatic inventory deduction upon fulfillment.

3. **[Workflow & Automation] Automated Prescription-Expiry Recall Campaigns & Doctor Schedule Blocking**
   Expired prescriptions are visually flagged on the listing screen, and Doctors track Active/On Leave/Busy statuses, yet Appointments neither block On Leave doctors nor trigger patient recall outreach. Auto-email patients 30 days before Prescription Expiry Date with a booking link and enforce doctor slot availability checks.

4. **[Security & Compliance] Insurance Vision-Benefit Split Billing & Clinical Record Immutability**
   Optical clinics frequently split eyewear/exam charges between vision insurance and patient copays. Add vision-plan coverage fields on patient orders and lock signed Eye Test Prescriptions against silent edits/deletions to comply with healthcare medical-record standards.

5. **[Master HRMS Integration] Optometrist Leave Sync, Consultation Commission & Retail Optician Incentives**
   Sync Doctor On Leave status directly from Master HRMS Leave Management so approved leave automatically pauses clinic bookings, and feed completed consultations and eyewear sales into HRMS Payroll for optometrist consultation splits and optician retail bonuses.
