# Radiology Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/radiology-management-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Radiology Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage radiology tests, reports, imaging, and patient records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/radiology-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=HospitalManagement,RadiologyManagement |
| **Documented Sections** | 8 |
| **Documentation Word Count** | 1306 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Account, Workflow |
| **Detected UI Actions** | Create, Search, View, Edit, Delete, Download |

---

## 2. End-to-End Functional Flow Explanation

Hospital radiology admins configure active Test Categories and individual priced diagnostic procedures in Manage Tests. When a physician orders imaging, reception or radiology staff raise a Radiology Request linking the Patient (from hospital records), Referring Doctor, and one or more diagnostic Tests—automatically populating prices, applying discounts, and calculating Total Amount with a downloadable request PDF. Cashiers collect charges via Process Payment (logging Bank Account and Reference Number) and confirm settlement via Mark as Cleared in Manage Payments. Once scans finish, technicians or radiologists open Manage Reports, pick the Radiology Request (auto-filling ordered tests and patient info), upload diagnostic scan images per test, and finalize viewable/downloadable patient imaging reports.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Active Test Categories & Priced Diagnostic Tests"] --> B["Raise Multi-Test Radiology Request (Patient + Referring Doctor)"]
  B --> C["Auto-Compute Subtotal, Discount, Total & Export Request PDF"]
  C --> D["Process Payment (Bank Account, Ref No) & Mark Cleared"]
  B --> E["Perform Imaging Scans & Select Request in Manage Reports"]
  E --> F["Auto-Populate Tests & Upload Multi-Image Scan Results"]
  F --> G["Preview & Download Complete Diagnostic Report Modal"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Category Lifecycle Filtering | Admin toggles a Test Category Status to Inactive in Manage Test Categories | Filters out inactive taxonomy records from test creation and ordering queries without breaking historical records | Inactive category ceases to appear in active test selection workflows while past requests retain full audit history |
| Multi-Test Order Pricing | Staff adds multiple Radiology Test rows and enters a Discount inside Create Radiology Request | Auto-populates unit Price for each selected test and dynamically computes Subtotal and net Total Amount | Request generates unique Request Number, stores clinical notes, and enables immediate Download PDF slip generation |
| Payment Processing & Clearing | Cashier runs Process Payment on a request and clicks Mark as Cleared in Manage Payments | Links Payment Date, Bank Account, Reference Number, and Amount to the request and transitions Payment Status from Pending to Cleared | Both Manage Payments and Manage Radiology Requests reflect Cleared payment status for finance reconciliation |
| Report Auto-Population | Radiologist selects an existing Radiology Request inside Create Report | Fetches linked Patient identity (Name, Email, Patient Code) and ordered test line items automatically | Report form dynamically renders upload slots for each ordered test, eliminating manual patient re-entry errors |
| Diagnostic Image Review | Clinician clicks View on a published report row in Manage Reports | Aggregates linked scan attachments and computes Total Images metadata | Opens Report Details modal showing patient code, request link, total image count, and individual image preview/download controls |


### Documented Data Table Schemas
- **Columns:** Name, Description, Status, and Actions
- **Columns:** Name, Category Name, Price, and Actions
- **Columns:** Request Number, Patient, Doctor, Subtotal, Discount, Total Amount, Request Date, Payment Status, Request Status, and Actions
- **Columns:** Reference Number, Notes, Amount, Payment Date, Payment Status, and Actions
- **Columns:** Name, Request Number, Patient, Patient Email, Patient Code, Created At, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Radiology Management Add-On is a comprehensive module designed to streamline the management of radiology services within the hospital system. It enables staff to configure test categories, manage diagnostic tests with pricing, and create radiology requests linked to patients and doctors. With built-in payment tracking, report generation, and status management across all sections, the Add-On provides a centralized workflow for managing radiology operations from request to report.

### How To Install the Add-On?

To Set Up the Radiology Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Radiology Management Add-On?


#### Test Categories

- To create a new Test Category, click the “Create” button on the Manage Test Categories page. In the Create Test Category modal, enter the Name in the text field and optionally provide a Description to describe the category. Use the Status toggle to set the category as Active or Inactive. Click Create to save the record.
- The list page displays all test category records in a table with columns for Name, Description, Status, and Actions. The Status column reflects whether each category is currently Active or Inactive, determining its availability for selection when configuring tests.
- Use the Search Bar to quickly locate a specific category by name. Click Filters to expand the filter panel, then use the Status dropdown to filter categories by their current status. Click Apply to activate the filters or Clear to reset them. You can also adjust the number of records displayed per page using the per page dropdown in the top-right corner.
- In the Actions column, use View to see the full category record and its associated details. Use Edit to update any category information such as the name, description, or status. Use Delete to permanently remove the test category from the system.

- **UI Screenshot:** `radiology-management1.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management1.webp))

#### Manage Tests

- To create a new Test, click the “Create” button on the Manage Tests page. Enter the Test Name in the text field and select the appropriate Category from the dropdown (configured from the Test Categories section). Set the Price for the test before clicking Create to save the record.
- The list page displays all test records in a table with columns for Name, Category Name, Price, and Actions. The Category Name column clearly reflects the imaging or diagnostic category each test belongs to, making it easy to identify and organize tests at a glance.
- Use the Search Bar to quickly locate a specific test by name. Click Filters to expand the filter panel, then use the Category dropdown to narrow down results by test category. Click Apply to activate the filters or Clear to reset them. You can also adjust the number of records displayed per page using the per page dropdown in the top-right corner.
- In the Actions column, use the View icon to see the full test record and its associated details. Use the Edit icon to update any test information, such as the name, category, or price. Use the Delete icon to permanently remove the test record from the system.

- **UI Screenshot:** `radiology-management2.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management2.webp))

#### Radiology Requests

- To create a new Radiology Request, click the “Create” button on the Manage Radiology Requests page. Use the date picker to set the Request Date, then select the Patient from the dropdown and the Doctor from the dropdown (both populated from their respective sections). Optionally, enter any additional context in the Notes text area.
- In the Radiology Tests section, a test row is added by default. Select the Test from the dropdown (configured from the Manage Tests section), and the Price will auto-populate. Enter a Discount amount if applicable, and the Total will be calculated automatically. Click “ Add Test” to include multiple tests in the same request. The Request Summary at the bottom displays the running Subtotal, Discount, and Total across all added tests. Click Create to save the request.
- The list page displays all radiology request records in a table with columns for Request Number, Patient, Doctor, Subtotal, Discount, Total Amount, Request Date, Payment Status, Request Status, and Actions. The Request Status column reflects the current state of each request as Pending, Cleared, or Cancelled, while the Payment Status column shows the payment state of the record.

- **UI Screenshot:** `radiology-management3.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management3.webp))

- Use the Search Bar to quickly locate a specific record by request number. Click Filters to expand the filter panel, then apply filters using the Patient dropdown, the Doctor dropdown, and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them. You can also toggle between list view and grid view using the layout icons, and adjust the number of records shown using the per page dropdown.
- In the Actions column, use Download PDF to export the radiology request as a PDF document. Use View to see the full request record and its associated details. Use Mark as Cleared to approve and clear the request, or Mark as Rejected to reject it and update its status accordingly.
- Use Process Payment to open the payment modal, where you can set the Payment Date, select the Bank Account, enter the Reference Number, confirm the Payment Amount, and optionally add Notes before clicking Add Payment to record the transaction. Use Edit to update any request information, and Delete to permanently remove the radiology request from the system.

- **UI Screenshot:** `radiology-management4.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management4.webp))

#### Manage Payments

- The list page displays all payment records in a table with columns for Reference Number, Notes, Amount, Payment Date, Payment Status, and Actions. The Payment Status column reflects the current state of each payment as either Cleared or Pending, making it easy to track outstanding and completed transactions at a glance.
- Use the Search Bar to quickly locate a specific record by payment details. Click Filters to expand the filter panel, then use the Payment Status dropdown to narrow down results by status. Click Apply to activate the filters or Clear to reset them. You can also adjust the number of records displayed per page using the per page dropdown in the top-right corner.
- In the Actions column, use Mark as Cleared to update a pending payment’s status to Cleared once the transaction has been confirmed. Use View to see the full payment record and its associated details. Use Delete to permanently remove the payment record from the system. Note that fully cleared records display only the View option, as no further actions are required.

- **UI Screenshot:** `radiology-management5.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management5.webp))

#### Manage Reports

- To create a new Report, click the “Create” button on the Manage Reports page. In the Create Report modal, enter the Report Name in the text field and select the associated Radiology Request from the dropdown.
- Once a radiology request is selected, the Reports section will populate with the tests linked to that request. For each item, select the Test from the dropdown and upload the corresponding Test Report Image using the file chooser. Click “Add Test Image” to attach additional test images as needed. Click Create to save the report.
- The list page displays all report records in a table with columns for Name, Request Number, Patient, Patient Email, Patient Code, Created At, and Actions. Each report is linked to its corresponding radiology request number, making it easy to trace reports back to their originating requests.

- **UI Screenshot:** `radiology-management6.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management6.webp))

- Use the Search Bar to quickly locate a specific report by name. Click Filters to expand the filter panel, then use the Radiology Request dropdown to filter reports by a specific request. Click Apply to activate the filters or Clear to reset them. You can also adjust the number of records displayed per page using the per page dropdown in the top-right corner.
- In the Actions column, use View to open the Report Details modal, which displays the Radiology Request, Radiology Request Patient, Created Date, and Total Images, along with all attached test images that can be previewed or downloaded individually. Use Edit to update any report information, and Delete to permanently remove the report from the system.

- **UI Screenshot:** `radiology-management7.webp` — radiology management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** With 8 product and 7 documentation screenshots, Radiology Management is a compact 5-table hospital sub-module (Test Categories, Tests, Radiology Requests, Payments, Reports) with no standalone analytics dashboard, relying on clean modal forms, multi-row test pricing inputs, and an image-preview modal for diagnostic attachments.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Test Categories | `radiology-management1.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management1.webp) |
| 2 | Manage Tests | `radiology-management2.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management2.webp) |
| 3 | Radiology Requests | `radiology-management3.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management3.webp) |
| 4 | Radiology Requests | `radiology-management4.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management4.webp) |
| 5 | Manage Payments | `radiology-management5.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management5.webp) |
| 6 | Manage Reports | `radiology-management6.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management6.webp) |
| 7 | Manage Reports | `radiology-management7.webp` | radiology management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/radiology-management/radiology-management7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 10 June 2025 | **Last Update:** 03 April 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.3** (April 3rd 2026) [Updated]: Add-on : Radiology Management Updated
- **v6.4** (June 11th 2025) [Added]: Add-on : Radiology Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] DICOM/PACS Viewer Integration & HL7/FHIR Modality Worklist Sync

Support standard medical DICOM (.dcm) files via an embedded Cornerstone/OHIF web viewer with window/level measurement tools and HL7/FHIR worklist integration to pull scans directly from CT/MRI/X-Ray modalities instead of manual JPEG/PNG uploads.

### 6.2 [Security & Compliance] HIPAA/PHI Access Audit Logs, Radiologist Digital Sign-Off & Report Immutability

Enforce HIPAA-grade role permissions, log every user who views or downloads patient scans, require Radiologist e-signature approval (Draft -> Preliminary -> Finalized/Signed) that locks reports against silent edits or deletion, and deliver patient copies via OTP-protected links.

### 6.3 [Workflow & Automation] Modality Room Scheduling, Contrast Prep Checklists & Turnaround SLA Alerts

Add modality room/scanner scheduling (preventing MRI/CT double-booking), pre-scan safety checklists (pregnancy/pacemaker/kidney eGFR contrast screening), and STAT/urgent turnaround-time alerts for critical findings.

### 6.4 [UX & UI] Structured Clinical Report Templates & Radiology Operations Dashboard

Provide structured findings/impression templates (BI-RADS, LI-RADS, Chest X-Ray macros) compiling signed narrative + key images into a single clinical PDF, plus a department dashboard tracking daily scan volume, pending reads, and modality utilization.

### 6.5 [Master HRMS Integration] Radiologist Per-Read Physician Fee, Tech Shifts & Radiation Dosimetry Tracking

Link reporting radiologists and imaging technologists to Master HRMS Employees to automate per-study radiologist reading fees, on-call night-shift rosters, and statutory radiation-badge dosimetry compliance logs.
