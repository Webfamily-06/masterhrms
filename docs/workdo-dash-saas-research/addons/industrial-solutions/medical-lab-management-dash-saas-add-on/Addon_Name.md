# Medical Lab Management — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Medical Lab Management |
| **Full Marketplace Title** | Medical Lab Management – Dash SaaS Add-On |
| **SEO Positioning Headline** | Laboratory Information Management System for Test Labs |
| **Slug / Product ID** | `medical-lab-management-dash-saas-add-on` (WP ID: `9639`) |
| **Primary Category** | Industrial Solutions (`industrial-solutions`) |
| **All Categories** | Industrial Solutions |
| **Catalog Popularity Rank** | #166 of 328 |
| **Price** | $69 |
| **Sales & Rating** | 22 sales · 4/5 (3 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 16 February 2024 |
| **Last Updated** | 02 July 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/medical-lab-management-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/medical-lab-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MedicalLabManagement |
| **Captured Media Assets** | 8 Product Images · 10 Documentation Screenshots |
| **Documentation Depth** | 13 Sections · 1689 Words |

---

## 2. Core Add-On Function

The Medical Lab Management Add-On acts as a structured Laboratory Information Management System (LIMS) inside WorkDo Dash SaaS for diagnostic clinics, pathology centers, and hospital labs. It governs the full clinical diagnostic lifecycle—from patient onboarding with auto-generated IDs and patient cards through multi-test appointment billing, automated specimen sample code generation, laboratory processing, structured parameter result entry, doctor approval, and cumulative patient medical history. Seamless optional coupling with the Hospital Management Add-On exposes referring physician workflows while preserving standalone lab autonomy.

### Primary Roles & Actors
- **Lab Receptionist / Phlebotomist**
- **Medical Laboratory Technologist**
- **Pathologist / Reviewing Doctor**
- **Laboratory Administrator / Billing Clerk**

### Key Functional Capabilities
- Diagnostic Dashboard displaying KPI cards (Total Patients, Lab Orders, Samples, Total Revenue), Monthly Orders Trend bar chart, Monthly Revenue chart, and horizontal Order Status Distribution graph
- Patient Registration & Patient Card Management auto-generating sequential patient IDs (PT-YYYY-MM-XXX), blood group/insurance demographics, and expiry-tracked physical/digital ID cards
- Configurable Clinical Master Setup defining Test Units (name/code), Test Contents (analyte name/code), and composite multi-parameter Lab Tests with reference ranges and pricing
- Multi-Test Appointment & Lab Order Processing auto-generating order codes (LO-YYYY-MM-XXX), calculating subtotals/discounts/net totals, tracking partial payments, and conditionally linking Hospital Management doctors
- Specimen Sample Lifecycle auto-generating unique sample codes (SM-YYYY-MM-XXX) per ordered test with strict state transitions: Generated -> Collected -> In Lab (Test Request) -> Enter Result -> Tested -> View Result & Doctor Approval
- Cumulative Patient History Archive linking patients, lab tests, visit dates, diagnoses, treatments, and modal clinical comments with search and export

### Cross-Module Ecosystem Touchpoints
`Account` · `Inventory` · `Invoice` · `System Setup` · `Workflow` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup starts inside System Setup by defining measurement standards in Manage Test Unit, individual biomarkers in Manage Test Content, and priced multi-analyte panels in Manage Lab Test. Clinical operations begin at reception by registering patients in Manage Patients (assigning PT-YYYY-MM-XXX IDs) and optionally issuing Manage Patient Cards with expiry dates. Reception schedules a multi-test visit in Manage Appointments (dynamically exposing the Doctor field if Hospital Management is active), applies discounts/payments, and approves the order—locking Edit/Delete and enabling the Generate Samples trigger. Phlebotomists record specimen collection (`Collected`) with collector and timestamp, dispatch samples via `Test Request` (`In Lab`), and lab technologists click `Enter Result` to populate structured analyte parameters and reference flags (`Tested`) for doctor approval and viewing (`View Result`), with diagnostic conclusions persisted in Manage Patient History.

```mermaid
flowchart TD
  A["Configure Test Units, Contents & Priced Lab Tests"] --> B["Register Patient (PT-ID) & Issue Patient Card"]
  B --> C["Create Multi-Test Appointment & Collect Payment"]
  C --> D["Approve Order & Auto-Generate Samples (SM-ID)"]
  D --> E["Assign Collector & Mark Sample Collected"]
  E --> F["Submit Test Request (Status: In Lab)"]
  F --> G["Enter Structured Analyte Results (Status: Tested)"]
  G --> H["Doctor Result Approval & Update Patient History"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Appointment Order Approval & Immutability Lock | Lab Administrator approves a multi-test Appointment / Lab Order (LO-YYYY-MM-XXX) | Locks order pricing/tests against tampering, transitions status to Approved, and unlocks specimen generation workflow | Hides Edit and Delete buttons on the approved appointment row and activates the Generate Samples action |
| Automated Sample Code Generation | Phlebotomist clicks Generate Samples on an approved appointment containing N lab tests | Iterates through every line-item Lab Test on the appointment and mints unique SM-YYYY-MM-XXX specimen records | Populates Manage Samples table with Sample Code, Appointment No, and Lab Test Name awaiting collector assignment |
| Collection & Lab Dispatch Transition | Phlebotomist edits sample with Collected By/Collected At and clicks Test Request | Records chain-of-custody collection details (Collected) and advances specimen state into laboratory processing (In Lab) while syncing parent order to Processing | Updates sample badge to In Lab and dynamically reveals the Enter Result action button |
| Structured Result Entry & Viewing | Technologist clicks Enter Result, inputs parameter values against reference ranges/flags, and submits | Persists clinical measurements, links technician audit trail, advances sample status to Tested, and updates completed order status | Switches sample badge to Tested, replaces Enter Result with View Result, and queues doctor review/report export |
| Conditional Cross-Module Doctor Lookup & History Popup | Reception opens Create Appointment with Hospital Management enabled, or clinician clicks Comments icon in Patient History | Detects Hospital Management Add-On feature flag to render Doctor dropdown, or fetches threaded clinical comments for the history row | Binds referring doctor seamlessly without hard dependency errors, or opens inline comment popup modal for clinical continuity |


### Documented State Transitions
- Status becomes Approved and Edit and Delete buttons become hidden
- status updates to Processing
- status becomes Completed
- status becomes “Collected”
- status updates to “In Lab”, A new action button appears: “Enter Result”
- status updates to “Tested” A new action button appears: “View Result”

---

## 5. Changelog & Version History

- **Published:** 16 February 2024 | **Last Updated:** 02 July 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v3.6` | February 26th 2024 | Added | Add-on : Medical Lab Management Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] HL7/FHIR Analyzer Interfacing & Barcode Specimen Labels**
   Lab technologists currently type analyte results manually via Enter Result. Provide printable Code-128/QR specimen tube labels for SM-YYYY-MM-XXX codes and an ASTM/HL7/FHIR ingestion webhook so automated hematology and biochemistry analyzers stream validated results directly into pending In Lab samples.

2. **[Workflow & Automation] Automated Critical-Value Flags, Reference Range Stratification & Patient Portal PDF**
   Reference ranges vary sharply by patient Age and Gender (already captured on Patient profiles). Auto-select age/sex-stratified normal ranges during result entry, highlight abnormal High/Low/Critical panic values automatically, and dispatch encrypted PDF diagnostic reports via email/WhatsApp once the Pathologist signs off.

3. **[Security & Compliance] HIPAA/ISO-15189 Field-Level PHI Encryption & Electronic Pathologist Sign-Off**
   Patient demographics, blood groups, and diagnoses are sensitive PHI, and Delete actions remain available on Patient and Patient History tables. Enforce strict soft-delete archival, role-segregated audit logs for every View Result/Export event, and tamper-evident digital signature hashes on finalized lab reports.

4. **[UX & UI] Specimen Rejection & Recollection Workflow**
   The sample state machine currently assumes linear progression (Collected -> In Lab -> Tested) with no path for hemolyzed, clotted, or insufficient-volume samples. Add a Reject Sample action with structured rejection reasons that automatically spawns a linked recollection task without duplicating patient billing.

5. **[Master HRMS Integration] Phlebotomist & Pathologist Credential Verification and Lab Shift Handover**
   Bind Collected By, Tested By, and Approving Pathologist dropdowns to Master HRMS clinical staff records so only certified lab personnel on active shift rosters can sign off results, and feed high-volume home-collection visits into employee travel reimbursement and overtime payroll.
