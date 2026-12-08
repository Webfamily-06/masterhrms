# Blood Bank — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/blood-bank-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Blood Bank – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage blood donors, requests, and blood bank operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/blood-bank-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HospitalManagement,BloodBank |
| **Documented Sections** | 17 |
| **Documentation Word Count** | 2050 words |
| **Embedded Workflow Screenshots** | 14 images |
| **Cross-Module References** | Account, Inventory, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, Save Changes, View, Approve |

---

## 2. End-to-End Functional Flow Explanation

After activating the required Hospital Management add-on, blood bank admins configure Blood Groups, Component Types, Storage Locations, and physical Donation Rules (age/weight/height minimums by gender) in System Setup, plus active per-milliliter rates in Blood Price. Staff register donors in Blood Donors (auto-calculating age from DOB), log doctor-supervised screenings in Blood Test (Valid/Invalid), and record approved collections in Donation Record with volume (ml), storage rack, and expiry date (status Available). When clinicians submit prioritized Blood Requests (Low/Medium/High) linking a Hospital Patient, Doctor, Blood Group, Component Type, and Quantity Needed (ml), billing auto-computes charges into Blood Request Payments for Draft-to-Approved sign-off, while Blood Inventory rolls up remaining stock per group with drill-down lists of Donor Details and Patient Requests.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Donor Registration & Rule Validation | Staff enters Donor DOB, Gender, Weight (kg), and Height (cm) in Manage Blood Donors | Automatically computes donor Age from Date of Birth and checks configured Donation Rules thresholds | Donor profile saves and becomes selectable in Manage Blood Tests and Manage Donation Records |
| Clinical Blood Test Verification | Technician logs a Blood Test linking Donor, Hospital Doctor, Blood Group, and Valid/Invalid result | Records laboratory test outcome tied to the donor and supervising physician | Test result badge (Valid/Invalid) guides eligibility before recording an inventory donation unit |
| Donation Intake & Inventory Rollup | Staff records a Donation with Component Type, Storage Location, Volume (ml), and Expiry Date | Adds unit volume to blood group stock as Available and monitors lifecycle toward Issued or Expired | Blood Inventory totals (Total Quantity ml, Donations, Remaining) recalculate and populate Donor Details drill-down |
| Blood Request Auto-Billing | Clerk creates a Blood Request selecting Hospital Patient, Doctor, Blood Group, Component Type, Quantity (ml), and Priority | Multiplies Quantity Needed (ml) by the active effective-dated Price per ML from Manage Blood Prices and spawns a Draft payment | Request appears with Priority badge and Pending Payment Status while auto-calculated Draft charge queues in Blood Request Payments |
| Audit-Locked Payment Approval | Cashier clicks Approve on a Draft row in Blood Request Payments | Transitions payment status from Draft to Approved, updates linked Blood Request to Paid, and locks record mutations | Approve/Edit/Delete controls disappear leaving View-only access for financial audit integrity |


### Documented Data Table Schemas
- **Columns:** Blood Group, Description, and Action
- **Columns:** Component Type, Description, and Action
- **Columns:** Storage Location, Description, and Action
- **Columns:** Name, Email, Contact, Gender, Age, Weight, Height, and Actions
- **Columns:** Donor Name, Test Date, Doctor Name, Blood Group, Result, and Actions
- **Columns:** Blood Group, Component Type, Price per ML, Effective Date, Status, and Actions
- **Columns:** Donor Name, Donation Date, Doctor Name, Blood Group, Component Type, Volume (ml), Expiry Date, Status, and Actions
- **Columns:** Patient Name, Doctor, Hospital, Blood Group, Quantity, Request Date, Priority, Payment Status, and Actions
- **Columns:** Patient Name, Payment Amount, Payment Method, Payment Date, Status, and Actions
- **Columns:** Blood Group, Total Quantity (ml), Donations, Remaining (ml), Sold (ml), and Revenue, giving a complete picture of inventory levels and financial performance for each blood group
- **Columns:** Donor Name, Doctor, Component Type, Volume (ml), Donation Date, Expiry Date, Storage, and Status, providing a detailed overview of each donation’s current availability and storage location
- **Columns:** Patient Name, Hospital, Quantity (ml), Priority, Request Date, Amount, and Status, providing a clear view of pending and fulfilled requests for that blood group


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Blood Bank Management Add-On is a comprehensive solution designed to streamline blood bank operations within the system. Built as an extension of the Hospital Add-On, it covers the complete workflow, from registering donors and recording blood tests to managing donation records, processing blood requests, handling payments, and tracking inventory. With a dedicated System Setup section for configuring blood groups, component types, storage locations, and donation rules, the Add-On provides full visibility and control over blood bank operations from a single, centralized platform.

> [!NOTE]
> Note: This Add-On is dependent on the Hospital Add-On, so you need to purchase it first.

### How to Install the Add-On?

To Set Up the Blood Bank Management Add-On, you can follow this link: Setup Add-On..

### How to use the Blood Bank Management Add-On?


#### System Setup


##### Blood Groups

- To create a new Blood Group, click the “Create” button on the Blood Groups page. Enter the blood group Name in the text field. Optionally, add a Description before clicking Create to save the record.
- The list page displays all blood groups in a table with columns for Blood Group, Description, and Action.
- In the Action column, use the Edit to update any blood group information. Use the Delete to permanently remove the blood group from the system.

- **UI Screenshot:** `blood-bank-dash1.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash1.webp))

##### Component Types

- To create a new Component Type, click the “Create” button on the Component Types page. Enter the component type Name in the text field. Optionally, add a Description before clicking Create to save the record.
- The list page displays all component types in a table with columns for Component Type, Description, and Action.
- In the Action column, use the Edit to update any component type information. Use the Delete to permanently remove the component type from the system.

- **UI Screenshot:** `blood-bank-dash2.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash2.webp))

##### Storage Locations

- To create a new Storage Location, click the “Create” button on the Storage Locations page. Enter the storage location Name in the text field. Optionally, add a Description before clicking Create to save the record.
- The list page displays all storage locations in a table with columns for Storage Location, Description, and Action.
- In the Action column, use the Edit to update any storage location information. Use the Delete to permanently remove the storage location from the system.

- **UI Screenshot:** `blood-bank-dash3.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash3.webp))

##### Donation Rules

- The Donation Rules section allows administrators to define the eligibility criteria applied when registering blood donors. Under Age Requirements, set the Minimum and Maximum Donation Age in years.
- Under Weight Requirements, enter the Male Minimum Weight and Female Minimum Weight in kg. Under Height Requirements, enter the Male Minimum Height and Female Minimum Height in cm. Click Save Changes to apply the updated rules across the system.

- **UI Screenshot:** `blood-bank-dash4.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash4.webp))

#### Blood Donors

- To create a new Blood Donor, click the “Create” button on the Manage Blood Donors page. Enter the donor’s Full Name and Email Address in their respective text fields. Enter the Contact Number. Select the Gender from the dropdown.
- Select the Date of Birth using the date picker and enter the donor’s Weight (in kg) and Height (in cm) in their respective fields. Enter the complete Address in the text area before clicking Create to save the record.
- The list page displays all registered blood donors in a table with columns for Name, Email, Contact, Gender, Age, Weight, Height, and Actions. Age is automatically calculated based on the date of birth entered during donor creation.
- Use the search bar to quickly locate a specific donor by name. Click Filters to expand the filter panel, then apply filters using the Email field and the Gender dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the View to see the full donor profile and associated details. Use the Edit to update any donor information, and the Delete to permanently remove the donor record from the system.

- **UI Screenshot:** `blood-bank-dash5.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash5.webp))

#### Blood Test

- To create a new Blood Test, click the “Create” button on the Manage Blood Tests page. Select the Donor from the dropdown (configure from the Blood Donor section), and use the date picker to set the Test Date.
- Select the Doctor from the dropdown (which is populated from the Hospital Add-On) and choose the Blood Group from the dropdown ( configured from the Blood Group > System setup). Set the Test Result to either Valid or Invalid using the dropdown. Optionally, enter any relevant Remarks in the text area before clicking Create to save the record.
- The list page displays all blood test records in a table with columns for Donor Name, Test Date, Doctor Name, Blood Group, Result, and Actions. The Result column displays each test’s outcome as either Valid or Invalid, clearly reflecting the current status of the donor’s test.
- Use the search bar to quickly locate a specific record by donor name. Click Filters to expand the filter panel, then apply filters using the Doctor Name dropdown, the Blood Group dropdown, and the Result dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, use the View to see the full blood test record and associated details. Use the Edit to update any test information, and the Delete to permanently remove the blood test record from the system.

- **UI Screenshot:** `blood-bank-dash6.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash6.webp))

#### Blood Price

- To create a new Blood Price, click the “Create” button on the Manage Blood Prices page. Select the Blood Group and Component Type from their respective dropdowns (configured from the Blood Group or Component Type > System setup).
- Enter the Price per ML in the text field and use the date picker to set the Effective Date. Toggle the Status to set the price as Active or Inactive before clicking Create to save the record.
- The list page displays all blood price records in a table with columns for Blood Group, Component Type, Price per ML, Effective Date, Status, and Actions. The Status column displays each entry as either Active or Inactive, reflecting whether the pricing is currently in effect.
- Use the search bar to quickly locate a specific record by blood group. Click Filters to expand the filter panel, then apply filters using the Component Type dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, use the Edit to update any blood price information, and the Delete to permanently remove the blood price record from the system.

- **UI Screenshot:** `blood-bank-dash7.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash7.webp))

#### Donation Record

- To create a new Donation Record, click the “Create” button on the Manage Donation Records page. Select the Donor from the dropdown (comes from the Blood Donor section), and use the date picker to set the Donation Date.
- Select the Component Type and Storage Location from their respective dropdowns. (configured from the Blood Group or Storage Location > System setup) Enter the Volume in ml in the text field, with accepted values ranging between 100 and 500 ml. Optionally, add any relevant Notes in the text area before clicking Create to save the record.
- The list page displays all donation records in a table with columns for Donor Name, Donation Date, Doctor Name, Blood Group, Component Type, Volume (ml), Expiry Date, Status, and Actions. The Status column reflects the current state of each donation, displaying it as Available, Issued, or Expired.
- Use the search bar to quickly locate a specific record by donor name. Click Filters to expand the filter panel, then apply filters using the Doctor Name dropdown, the Blood Group dropdown, the Component Type dropdown, and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the View to see the full donation record and associated details. Use the Edit to update any donation information, and the Delete to permanently remove the donation record from the system.

- **UI Screenshot:** `blood-bank-dash8.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash8.webp))

#### Blood Request

- To create a new Blood Request, click the “Create” button on the Manage Blood Requests page. Select the Patient and Doctor from their respective dropdowns (which is populated from the Hospital Add-On).
- Enter the Hospital Name in the text field and select the Blood Group or choose Component Type from their respective dropdown (configured from the Blood Group or Component Type > System setup).
- and enter the Quantity Needed in ml. Use the date picker to set the Request Date and choose the Priority level, Low, Medium, or High, from the dropdown. Enter the complete Address in the text area. Optionally, add any relevant Notes before clicking Create to save the record.
- The list page displays all blood requests in a table with columns for Patient Name, Doctor, Hospital, Blood Group, Quantity, Request Date, Priority, Payment Status, and Actions. The Priority column displays each request’s urgency as Low, Medium, or High, while the Payment Status column shows whether the payment is Pending or Paid.
- Use the search bar to quickly locate a specific record by blood request details. Click Filters to expand the filter panel, then apply filters using the Doctor Name dropdown, the Status dropdown, the Priority dropdown, and the Request Date Range picker to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the Payment to process payment for the request. Use the View to see the full request details. Use the Edit to update any request information, and the Delete to permanently remove the blood request from the system.

- **UI Screenshot:** `blood-bank-dash9.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash9.webp))

- When you click Payment, the Payment Amount will be automatically filled based on the selected request. Choose the Payment Method and confirm the Payment Date using the date picker.
- The Patient Name will be auto-populated. You may optionally enter a Reference Number and select a Bank Account from the dropdown menu. If needed, add a Description in the text area. Click Add Payment to complete the transaction.
- Note: Once a payment has been processed, the blood request can no longer be edited or deleted.

- **UI Screenshot:** `blood-bank-dash10.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash10.webp))

#### Blood Request Payments

- The Blood Request Payments page displays all payment records associated with blood requests in a table with columns for Patient Name, Payment Amount, Payment Method, Payment Date, Status, and Actions. The Status column reflects the current state of each payment, showing it as either Draft or Approved.
- Use the search bar to quickly locate a specific payment record by patient name. In the Actions column, use Approve to confirm and approve a Draft payment. Use the View to see the full payment details. Use the Delete to permanently remove the payment record from the system.
- Note: once a payment is Approved, only the View option remains available for that record.

- **UI Screenshot:** `blood-bank-dash11.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash11.webp))

#### Blood Inventory

- The Blood Inventory page provides a consolidated view of all blood stock organized by blood group. The table displays columns for Blood Group, Total Quantity (ml), Donations, Remaining (ml), Sold (ml), and Revenue, giving a complete picture of inventory levels and financial performance for each blood group.
- Use the search bar to quickly locate a specific blood group. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use the Donor Details to view the full breakdown of individual donation records associated with that blood group. Use the Patient Requests to view all blood requests submitted for that blood group.

- **UI Screenshot:** `blood-bank-dash12.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash12.webp))

##### Donor Details

- The Donor Details page displays all donation records linked to a specific blood group. The table includes columns for Donor Name, Doctor, Component Type, Volume (ml), Donation Date, Expiry Date, Storage, and Status, providing a detailed overview of each donation’s current availability and storage location.
- Use the search bar to locate a specific record by donor or doctor name.

- **UI Screenshot:** `blood-bank-dash13.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash13.webp))

##### Patient Requests

- The Patient Requests page displays all blood requests associated with a specific blood group. The table includes columns for Patient Name, Hospital, Quantity (ml), Priority, Request Date, Amount, and Status, providing a clear view of pending and fulfilled requests for that blood group. The Status column reflects each request’s current payment state as either Pending or Paid.
- Use the search bar to locate a specific record by patient or hospital name.

- **UI Screenshot:** `blood-bank-dash14.webp` — Blood Bank ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash14.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (14 screenshots)

> [!TIP]
> **Visual UX Review:** Across 12 product and 14 documentation screenshots, Blood Bank provides a clean, hospital-integrated clinical ERP with 11 structured back-office screens (no public donor booking portal), list/grid switching on Blood Inventory, explicit Hospital Add-On dependency bindings for Patients and Doctors, and neat one-click drill-down subpages (Donor Details & Patient Requests) per blood group.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Blood Groups | `blood-bank-dash1.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash1.webp) |
| 2 | Component Types | `blood-bank-dash2.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash2.webp) |
| 3 | Storage Locations | `blood-bank-dash3.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash3.webp) |
| 4 | Donation Rules | `blood-bank-dash4.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash4.webp) |
| 5 | Blood Donors | `blood-bank-dash5.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash5.webp) |
| 6 | Blood Test | `blood-bank-dash6.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash6.webp) |
| 7 | Blood Price | `blood-bank-dash7.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash7.webp) |
| 8 | Donation Record | `blood-bank-dash8.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash8.webp) |
| 9 | Blood Request | `blood-bank-dash9.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash9.webp) |
| 10 | Blood Request | `blood-bank-dash10.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash10.webp) |
| 11 | Blood Request Payments | `blood-bank-dash11.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash11.webp) |
| 12 | Blood Inventory | `blood-bank-dash12.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash12.webp) |
| 13 | Donor Details | `blood-bank-dash13.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash13.webp) |
| 14 | Patient Requests | `blood-bank-dash14.webp` | Blood Bank | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/blood-bank-dash/blood-bank-dash14.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 30 July 2025 | **Last Update:** 03 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Blood Bank Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Blood Bank Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandatory TTI Infection Screening Panel, Cross-Match Proof & Vein-to-Vein Bag Barcodes

Replace the single binary Valid/Invalid Blood Test field with a structured Transfusion-Transmitted Infection (TTI) screening checklist (HIV, Hepatitis B/C, Syphilis, Malaria), assign unique ISBT-128 bag barcodes per Donation Record, and require documented ABO/Rh cross-match clearance linking exact bag IDs to the receiving patient.

### 6.2 [Workflow & Automation] FEFO Stock Issuing, Auto-Expiry Quarantine & Donor Deferral Cooldowns

Implement First-Expired-First-Out (FEFO) bag allocation when fulfilling Blood Requests, run nightly jobs to auto-quarantine Expired units (with early alerts for 5-day platelet units), and automatically enforce mandatory donor deferral cooldown intervals (e.g., 56/90 days) after each Donation Record.

### 6.3 [Architecture & API] ABO Compatibility Substitution Engine & Cold-Chain Storage Telemetry

Add clinical ABO/Rh compatibility matching logic (highlighting safe universal O-negative/AB-plasma substitutions during High-priority shortages) and integrate cold-chain IoT temperature logs onto each Storage Location with excursion quarantine alerts.

### 6.4 [UX & UI] Real-Time Blood Bank Emergency Dashboard & Public Donor Camp Portal

Introduce a visual Blood Bank Dashboard displaying live component stock gauges per blood group (highlighting critical O-/AB- shortages), expiring-within-72h units, and High-priority pending requests, plus a public donor appointment & blood-drive camp registration portal.

### 6.5 [Master HRMS Integration] Phlebotomist, Lab Technician & Medical Officer 24/7 Shift & Biosafety Sync

Link blood bank phlebotomists, lab technologists, and supervising doctors to Master HRMS Shift Rosters to manage 24/7 emergency blood-bank coverage, on-call allowances, and mandatory biohazard/OSHA accreditation tracking.
