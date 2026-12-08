# Radiology Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Radiology Management |
| **Full Marketplace Title** | Radiology Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Radiology Information System for Scan and Report Workflow |
| **Slug / Product ID** | `radiology-management-dash-saas-add-on` (WP ID: `23325`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #265 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 7 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 10 June 2025 |
| **Last Updated** | 03 April 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/radiology-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/radiology-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HospitalManagement,RadiologyManagement |
| **Captured Media Assets** | 8 Product Images · 7 Documentation Screenshots |
| **Documentation Depth** | 8 Sections · 1306 Words |

---

## 2. Core Add-On Function

Functions as a hospital-integrated Radiology Information System (RIS) module coordinating imaging test catalogs, referring-doctor multi-test diagnostic orders, real-time billing with discounts and PDF slips, payment clearance, and multi-image radiology report publishing. Built with a dependency on the Hospital Management ecosystem, it links existing patient and physician records directly to imaging billing and diagnostic image repositories.

### Primary Roles & Actors
- **Radiology Department Administrator**
- **Referring Physician / Doctor**
- **Radiologist / Diagnostic Imaging Technician**
- **Hospital Billing Cashier**
- **Hospital Patient (Subject of Imaging)**

### Key Functional Capabilities
- Active/Inactive Test Categories (e.g., X-Ray, CT, MRI, Ultrasound) that automatically exclude retired categories from active clinical request workflows
- Priced Diagnostic Test Catalog (Manage Tests) linking standardized test names and imaging categories to fixed billing rates to prevent pricing discrepancies
- Multi-Test Radiology Requests binding Patient, Referring Doctor, Request Date, clinical notes, and dynamic multi-row test selection with auto-populated prices, live Subtotal/Discount/Total computation, and Download PDF export
- Integrated Billing & Payment Clearance supporting inline Process Payment modals (Payment Date, Bank Account, Reference Number, Amount) and centralized Pending-to-Cleared verification in Manage Payments
- Request-Linked Manage Reports that auto-populate patient identity and ordered tests upon selecting a Radiology Request, enabling multi-image diagnostic scan uploads per test
- Report Details modal viewer displaying Patient Code, Patient Email, Created Date, Total Images count, and per-image preview and download capabilities

### Cross-Module Ecosystem Touchpoints
`Account` · `Workflow`

---

## 3. High-Level Add-On Flow

Hospital radiology admins configure active Test Categories and individual priced diagnostic procedures in Manage Tests. When a physician orders imaging, reception or radiology staff raise a Radiology Request linking the Patient (from hospital records), Referring Doctor, and one or more diagnostic Tests—automatically populating prices, applying discounts, and calculating Total Amount with a downloadable request PDF. Cashiers collect charges via Process Payment (logging Bank Account and Reference Number) and confirm settlement via Mark as Cleared in Manage Payments. Once scans finish, technicians or radiologists open Manage Reports, pick the Radiology Request (auto-filling ordered tests and patient info), upload diagnostic scan images per test, and finalize viewable/downloadable patient imaging reports.

```mermaid
flowchart TD
  A["Configure Active Test Categories & Priced Diagnostic Tests"] --> B["Raise Multi-Test Radiology Request (Patient + Referring Doctor)"]
  B --> C["Auto-Compute Subtotal, Discount, Total & Export Request PDF"]
  C --> D["Process Payment (Bank Account, Ref No) & Mark Cleared"]
  B --> E["Perform Imaging Scans & Select Request in Manage Reports"]
  E --> F["Auto-Populate Tests & Upload Multi-Image Scan Results"]
  F --> G["Preview & Download Complete Diagnostic Report Modal"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Category Lifecycle Filtering | Admin toggles a Test Category Status to Inactive in Manage Test Categories | Filters out inactive taxonomy records from test creation and ordering queries without breaking historical records | Inactive category ceases to appear in active test selection workflows while past requests retain full audit history |
| Multi-Test Order Pricing | Staff adds multiple Radiology Test rows and enters a Discount inside Create Radiology Request | Auto-populates unit Price for each selected test and dynamically computes Subtotal and net Total Amount | Request generates unique Request Number, stores clinical notes, and enables immediate Download PDF slip generation |
| Payment Processing & Clearing | Cashier runs Process Payment on a request and clicks Mark as Cleared in Manage Payments | Links Payment Date, Bank Account, Reference Number, and Amount to the request and transitions Payment Status from Pending to Cleared | Both Manage Payments and Manage Radiology Requests reflect Cleared payment status for finance reconciliation |
| Report Auto-Population | Radiologist selects an existing Radiology Request inside Create Report | Fetches linked Patient identity (Name, Email, Patient Code) and ordered test line items automatically | Report form dynamically renders upload slots for each ordered test, eliminating manual patient re-entry errors |
| Diagnostic Image Review | Clinician clicks View on a published report row in Manage Reports | Aggregates linked scan attachments and computes Total Images metadata | Opens Report Details modal showing patient code, request link, total image count, and individual image preview/download controls |


---

## 5. Changelog & Version History

- **Published:** 10 June 2025 | **Last Updated:** 03 April 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.3` | April 3rd 2026 | Updated | Add-on : Radiology Management Updated |
| `v6.4` | June 11th 2025 | Added | Add-on : Radiology Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] DICOM/PACS Viewer Integration & HL7/FHIR Modality Worklist Sync**
   Support standard medical DICOM (.dcm) files via an embedded Cornerstone/OHIF web viewer with window/level measurement tools and HL7/FHIR worklist integration to pull scans directly from CT/MRI/X-Ray modalities instead of manual JPEG/PNG uploads.

2. **[Security & Compliance] HIPAA/PHI Access Audit Logs, Radiologist Digital Sign-Off & Report Immutability**
   Enforce HIPAA-grade role permissions, log every user who views or downloads patient scans, require Radiologist e-signature approval (Draft -> Preliminary -> Finalized/Signed) that locks reports against silent edits or deletion, and deliver patient copies via OTP-protected links.

3. **[Workflow & Automation] Modality Room Scheduling, Contrast Prep Checklists & Turnaround SLA Alerts**
   Add modality room/scanner scheduling (preventing MRI/CT double-booking), pre-scan safety checklists (pregnancy/pacemaker/kidney eGFR contrast screening), and STAT/urgent turnaround-time alerts for critical findings.

4. **[UX & UI] Structured Clinical Report Templates & Radiology Operations Dashboard**
   Provide structured findings/impression templates (BI-RADS, LI-RADS, Chest X-Ray macros) compiling signed narrative + key images into a single clinical PDF, plus a department dashboard tracking daily scan volume, pending reads, and modality utilization.

5. **[Master HRMS Integration] Radiologist Per-Read Physician Fee, Tech Shifts & Radiation Dosimetry Tracking**
   Link reporting radiologists and imaging technologists to Master HRMS Employees to automate per-study radiologist reading fees, on-call night-shift rosters, and statutory radiation-badge dosimetry compliance logs.
