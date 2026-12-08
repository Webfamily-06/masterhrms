# Blood Bank — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Blood Bank |
| **Full Marketplace Title** | Blood Bank – Dash SaaS Add-On |
| **SEO Positioning Headline** | Blood Bank Management System for Donation and Supply |
| **Slug / Product ID** | `blood-bank-dash-saas-add-on` (WP ID: `25116`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #278 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 30 July 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/blood-bank-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/blood-bank-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HospitalManagement,BloodBank |
| **Captured Media Assets** | 12 Product Images · 14 Documentation Screenshots |
| **Documentation Depth** | 17 Sections · 2050 Words |

---

## 2. Core Add-On Function

Manages clinical blood donation screening, multi-component inventory storage, hospital blood requests, dynamic per-milliliter pricing, and transfusion payment approval as a direct extension of the WorkDo Hospital Management module. It links hospital doctors and patients with donor eligibility rules, validity test results, component expiry tracking, and blood-group-level stock drill-downs.

### Primary Roles & Actors
- **Blood Bank Medical Officer / Pathologist**
- **Phlebotomist / Lab Testing Technician**
- **Hospital Referring Doctor**
- **Transfusion Request & Inventory Clerk**
- **Hospital Billing Cashier & Blood Donor**

### Key Functional Capabilities
- Hospital Management prerequisite integration pulling authoritative Hospital Patients and Doctors directly into blood tests, donation records, and blood requests
- Four-part System Setup defining Blood Groups, Component Types (Whole Blood, PRBC, Platelets, Plasma), Storage Locations, and Donation Rules enforcing Min/Max Age and gender-specific Minimum Weight (kg) and Minimum Height (cm)
- Blood Donors & Blood Tests workflow featuring DOB-based auto-calculated donor age and doctor-verified blood typing/screening tests tracked as Valid or Invalid
- Effective-dated Blood Pricing (Blood Group + Component Type -> Price per ML) that automatically calculates total charges for incoming Blood Requests
- Donation Record tracking binding Donor, Doctor, Blood Group, Component Type, Storage Location, Volume (ml), and Expiry Date across Available, Issued, and Expired lifecycle states
- Priority-ranked Blood Requests (Low/Medium/High) with audit-locked Draft-to-Approved Blood Request Payments (View-only once Approved) and a Blood Inventory hub offering per-group drill-downs into Donor Details and Patient Requests

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `System Setup` · `Workflow`

---

## 3. High-Level Add-On Flow

After activating the required Hospital Management add-on, blood bank admins configure Blood Groups, Component Types, Storage Locations, and physical Donation Rules (age/weight/height minimums by gender) in System Setup, plus active per-milliliter rates in Blood Price. Staff register donors in Blood Donors (auto-calculating age from DOB), log doctor-supervised screenings in Blood Test (Valid/Invalid), and record approved collections in Donation Record with volume (ml), storage rack, and expiry date (status Available). When clinicians submit prioritized Blood Requests (Low/Medium/High) linking a Hospital Patient, Doctor, Blood Group, Component Type, and Quantity Needed (ml), billing auto-computes charges into Blood Request Payments for Draft-to-Approved sign-off, while Blood Inventory rolls up remaining stock per group with drill-down lists of Donor Details and Patient Requests.

```mermaid
flowchart TD
  A["Prerequisite: Hospital Add-On + Setup Groups, Components, Storage & Rules"] --> B["Configure Effective-Dated Blood Prices (Price per ML)"]
  B --> C["Register Blood Donor (Auto-Age) & Validate Eligibility Rules"]
  C --> D["Perform Doctor-Linked Blood Test (Valid / Invalid)"]
  D -->|"Valid"| E["Log Donation Record (Volume ml, Storage, Expiry to Available)"]
  E --> F["Update Consolidated Blood Inventory by Blood Group"]
  F --> G["Submit Prioritized Hospital Blood Request (Low/Med/High)"]
  G --> H["Auto-Calculate Bill & Approve Draft Payment (Locks View-Only)"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Donor Registration & Rule Validation | Staff enters Donor DOB, Gender, Weight (kg), and Height (cm) in Manage Blood Donors | Automatically computes donor Age from Date of Birth and checks configured Donation Rules thresholds | Donor profile saves and becomes selectable in Manage Blood Tests and Manage Donation Records |
| Clinical Blood Test Verification | Technician logs a Blood Test linking Donor, Hospital Doctor, Blood Group, and Valid/Invalid result | Records laboratory test outcome tied to the donor and supervising physician | Test result badge (Valid/Invalid) guides eligibility before recording an inventory donation unit |
| Donation Intake & Inventory Rollup | Staff records a Donation with Component Type, Storage Location, Volume (ml), and Expiry Date | Adds unit volume to blood group stock as Available and monitors lifecycle toward Issued or Expired | Blood Inventory totals (Total Quantity ml, Donations, Remaining) recalculate and populate Donor Details drill-down |
| Blood Request Auto-Billing | Clerk creates a Blood Request selecting Hospital Patient, Doctor, Blood Group, Component Type, Quantity (ml), and Priority | Multiplies Quantity Needed (ml) by the active effective-dated Price per ML from Manage Blood Prices and spawns a Draft payment | Request appears with Priority badge and Pending Payment Status while auto-calculated Draft charge queues in Blood Request Payments |
| Audit-Locked Payment Approval | Cashier clicks Approve on a Draft row in Blood Request Payments | Transitions payment status from Draft to Approved, updates linked Blood Request to Paid, and locks record mutations | Approve/Edit/Delete controls disappear leaving View-only access for financial audit integrity |


---

## 5. Changelog & Version History

- **Published:** 30 July 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Blood Bank Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Blood Bank Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Mandatory TTI Infection Screening Panel, Cross-Match Proof & Vein-to-Vein Bag Barcodes**
   Replace the single binary Valid/Invalid Blood Test field with a structured Transfusion-Transmitted Infection (TTI) screening checklist (HIV, Hepatitis B/C, Syphilis, Malaria), assign unique ISBT-128 bag barcodes per Donation Record, and require documented ABO/Rh cross-match clearance linking exact bag IDs to the receiving patient.

2. **[Workflow & Automation] FEFO Stock Issuing, Auto-Expiry Quarantine & Donor Deferral Cooldowns**
   Implement First-Expired-First-Out (FEFO) bag allocation when fulfilling Blood Requests, run nightly jobs to auto-quarantine Expired units (with early alerts for 5-day platelet units), and automatically enforce mandatory donor deferral cooldown intervals (e.g., 56/90 days) after each Donation Record.

3. **[Architecture & API] ABO Compatibility Substitution Engine & Cold-Chain Storage Telemetry**
   Add clinical ABO/Rh compatibility matching logic (highlighting safe universal O-negative/AB-plasma substitutions during High-priority shortages) and integrate cold-chain IoT temperature logs onto each Storage Location with excursion quarantine alerts.

4. **[UX & UI] Real-Time Blood Bank Emergency Dashboard & Public Donor Camp Portal**
   Introduce a visual Blood Bank Dashboard displaying live component stock gauges per blood group (highlighting critical O-/AB- shortages), expiring-within-72h units, and High-priority pending requests, plus a public donor appointment & blood-drive camp registration portal.

5. **[Master HRMS Integration] Phlebotomist, Lab Technician & Medical Officer 24/7 Shift & Biosafety Sync**
   Link blood bank phlebotomists, lab technologists, and supervising doctors to Master HRMS Shift Rosters to manage 24/7 emergency blood-bank coverage, on-call allowances, and mandatory biohazard/OSHA accreditation tracking.
