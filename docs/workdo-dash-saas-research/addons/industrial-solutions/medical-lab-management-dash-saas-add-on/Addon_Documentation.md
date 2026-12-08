# Medical Lab Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/medical-lab-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Medical Lab Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage lab tests, reports, and patient records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/medical-lab-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=MedicalLabManagement |
| **Documented Sections** | 13 |
| **Documentation Word Count** | 1689 words |
| **Embedded Workflow Screenshots** | 10 images |
| **Cross-Module References** | Account, Inventory, Invoice, System Setup, Workflow, Appointment |
| **Detected UI Actions** | Create, Submit, Search, Filter, View, Edit, Delete, Approve, Reject, Generate, Download, Export |

---

## 2. End-to-End Functional Flow Explanation

Setup starts inside System Setup by defining measurement standards in Manage Test Unit, individual biomarkers in Manage Test Content, and priced multi-analyte panels in Manage Lab Test. Clinical operations begin at reception by registering patients in Manage Patients (assigning PT-YYYY-MM-XXX IDs) and optionally issuing Manage Patient Cards with expiry dates. Reception schedules a multi-test visit in Manage Appointments (dynamically exposing the Doctor field if Hospital Management is active), applies discounts/payments, and approves the order—locking Edit/Delete and enabling the Generate Samples trigger. Phlebotomists record specimen collection (`Collected`) with collector and timestamp, dispatch samples via `Test Request` (`In Lab`), and lab technologists click `Enter Result` to populate structured analyte parameters and reference flags (`Tested`) for doctor approval and viewing (`View Result`), with diagnostic conclusions persisted in Manage Patient History.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Appointment Order Approval & Immutability Lock | Lab Administrator approves a multi-test Appointment / Lab Order (LO-YYYY-MM-XXX) | Locks order pricing/tests against tampering, transitions status to Approved, and unlocks specimen generation workflow | Hides Edit and Delete buttons on the approved appointment row and activates the Generate Samples action |
| Automated Sample Code Generation | Phlebotomist clicks Generate Samples on an approved appointment containing N lab tests | Iterates through every line-item Lab Test on the appointment and mints unique SM-YYYY-MM-XXX specimen records | Populates Manage Samples table with Sample Code, Appointment No, and Lab Test Name awaiting collector assignment |
| Collection & Lab Dispatch Transition | Phlebotomist edits sample with Collected By/Collected At and clicks Test Request | Records chain-of-custody collection details (Collected) and advances specimen state into laboratory processing (In Lab) while syncing parent order to Processing | Updates sample badge to In Lab and dynamically reveals the Enter Result action button |
| Structured Result Entry & Viewing | Technologist clicks Enter Result, inputs parameter values against reference ranges/flags, and submits | Persists clinical measurements, links technician audit trail, advances sample status to Tested, and updates completed order status | Switches sample badge to Tested, replaces Enter Result with View Result, and queues doctor review/report export |
| Conditional Cross-Module Doctor Lookup & History Popup | Reception opens Create Appointment with Hospital Management enabled, or clinician clicks Comments icon in Patient History | Detects Hospital Management Add-On feature flag to render Doctor dropdown, or fetches threaded clinical comments for the history row | Binds referring doctor seamlessly without hard dependency errors, or opens inline comment popup modal for clinical continuity |


### Documented Data Table Schemas
- **Columns:** Patient Number, Name, Email, Contact, Dob, Gender and Blood Group
- **Columns:** Card Number, Patient Name, Patient Number, Issue Date, and Expiry Date
- **Columns:** Appointment No, Patient Name, Doctor Name, Total Amount, Net Amount, Appointment Date & Time, status and Payment Status
- **Columns:** Sample Code, Appointment No, Lab Test Name, Collected By, Collected At, Status
- **Columns:** No, Patient, Lab Test, Visit Date, Diagnosis, Treatment, and Comments (when the comments icon is clicked, a popup opens displaying all the related comments)
- **Columns:** Unit Name and Code
- **Columns:** Content Name and Code
- **Columns:** Lab Test Name and Cost


### Documented Lifecycle & Status Transitions
- Status becomes Approved and Edit and Delete buttons become hidden
- status updates to Processing
- status becomes Completed
- status becomes “Collected”
- status updates to “In Lab”, A new action button appears: “Enter Result”
- status updates to “Tested” A new action button appears: “View Result”

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Medical Lab Management System is a comprehensive software solution designed to streamline and manage all aspects of medical laboratory operations. This system helps healthcare facilities efficiently handle patient information, appointments, lab tests, billing, inventory management, and result reporting. The software provides an integrated dashboard for quick overview of key metrics and maintains complete patient history records. With its user-friendly interface, the system enables lab staff to manage daily operations, track test results, handle billing processes, and maintain accurate records of all laboratory activities.

### How To Install The Add-On?

To Set Up the Medical Lab Management Add-On, you can follow this link: Setup Add-On.

### How to Use the Medical Lab Management Add-On?


#### Dashboard

The dashboard provides a complete overview of medical lab operations, displaying key metrics, order statuses, revenue insights, and recent activities in a structured format. Below is a point-by-point breakdown:

- These summary cards provide a quick snapshot of key lab statistics, including the total number of patients, lab orders, and samples, along with total revenue. They also display the current workflow status by showing counts of pending, processing, and completed orders, as well as the number of collected samples, giving a clear overview of daily lab performance.
- The Monthly Orders Trend chart displays the number of lab orders received each month through a bar graph. It helps analyze order volume patterns and identify peak or low-performing periods.
- The Monthly Revenue chart presents month-wise revenue insights using a bar graph, enabling managers to track financial growth and compare revenue performance across different months.
- The Order Status Distribution chart uses a horizontal bar format to show the count of orders in each status (e.g., Pending, Processing, Completed). This provides a quick overview of workload distribution and helps identify bottlenecks in the lab workflow.
- The Top Lab Tests section lists the most frequently ordered lab tests along with their total order counts. This helps identify high-demand tests and plan resources accordingly.
- The Recent Orders section displays the latest lab orders with details such as Order ID, Test Name, Amount, and Status, making it easy to track new activity and monitor order flow in real time.

- **UI Screenshot:** `medical-lab-management-dash1.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash1.webp))

#### Manage Patients

- To add a new patient, click the “Create” button at the top of the patients page. Fill out the patient information form by entering First Name, Last Name, Email, Contact, Date Of Birth, Gender from the dropdown (Male or Female), select the Blood Group from the dropdown, Address.
- After entering all required information, click “Submit” to create the patient record.
- The list page shows all patients with Search button, and Filter button. Table columns include Patient Number, Name, Email, Contact, Dob, Gender and Blood Group.
- Actions include View button which shows complete patient details, Edit Button to modify patient information, and Delete Button to remove patient records.

- **UI Screenshot:** `medical-lab-management-dash2.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash2.webp))

#### Manage Patient Card

- To create a new patient card, click the “Create” button on the patient card page. Select the Patient from the dropdown (Comes from registered Patients), enter Issue Date, Expiry Date, and Add Notes.
- Once all information is completed, click “Submit” to create the patient card.
- The list page shows all patient cards with a Search button. Table columns include Card Number, Patient Name, Patient Number, Issue Date, and Expiry Date.
- Actions include View button which shows complete Patient Card Details, Edit Button to modify card information, and Delete Button to remove Patient Card records.

- **UI Screenshot:** `medical-lab-management-dash3.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash3.webp))

#### Manage Appointments

- To schedule a new appointment, Click the “Create” button on the Appointments page to schedule a new appointment. Choose a patient from the dropdown. This list is loaded from the Patients Management module. Choose a doctor from the dropdown. This list is loaded from the Users Management module. Select the desired appointment date and time. Enter any additional details or notes for the appointment.
- Lab Tests – Click the “Add Test” button to add multiple lab tests for the appointment. Select the Lab Test from the dropdown (data loaded from the Lab Tests module). The Service Price is automatically filled based on the selected test. Enter your Service Charges (if any). The system automatically calculates the Total = Service Price + Service Charges.
- In the Appointment Summary, you can view: Subtotal, Discount (optional), Final Total
- The Doctor field will be displayed only if the Hospital Management Add-On is enabled or purchased.
- After entering all details, click “Submit” to schedule the appointment.
- The list shows all appointments with Search and Filter options. Table columns include Appointment No, Patient Name, Doctor Name, Total Amount, Net Amount, Appointment Date & Time, status and Payment Status.
- When a new appointment is created: Status is Pending, Available actions: Approve, Reject, View, Edit, Delete
- Approving an Appointment – When you click “Approve”: Status becomes Approved and Edit and Delete buttons become hidden. And a new button appears: “Generate Samples”.
- Generating Lab Samples – Click “Generate Samples” to generate sample codes for all lab tests. The following data is recorded in Sample Management: Sample Code, Appointment Number, Lab Test Name, The Appointment status updates to Processing.
- Completed Status – When all lab processes are completed, the appointment status becomes Completed. At this stage, the Post Invoice button will appear.
- Posting the Invoice – Click “Post Invoice”: Appointment, Payment status also update is Posted,.
- Appointment Details Page – When you click “View”, you can see: Full appointment details, Invoice information, Option to Download PDF of the invoice, If status is Approved, the Generate Samples button is visible, If status is Completed, the Post Invoice button is visible, If payment status is Posted, the Payment button appears.
- Processing Payments – Click the “Payment” button to open the payment form. Enter the following details: Payment Date, Patient (auto-selected), Bank Account (loaded from Bank Accounts module), Reference Number, Payment Amount, Status (from dropdown), Notes (optional).
- After submitting, the payment will appear under Payment Details on the Appointment Details page with: Payment Number, Amount, Reference, Date, Status.
- Approving a Payment – Click the “Approve” button on the payment entry. Appointment payment status updates based on the amount paid: If full amount is paid → Status = Paid, If partial amount is paid → Status = Partial, After approval: Edit and Delete buttons for the payment become hidden.

- **UI Screenshot:** `medical-lab-management-dash4.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash4.webp))

#### Manage Samples

- How Samples Are Generated – When an appointment is created and lab tests are added, samples are generated for each test. Click the “Generate Samples” button on the Appointment page. This automatically creates sample entries for all selected lab tests. The following information is recorded in Sample Management: Sample Code, Appointment Number, Lab Test Name.
- The Samples list page displays all generated samples with Search and Filter options. Table Columns include Sample Code, Appointment No, Lab Test Name, Collected By, Collected At, Status.
- Edit Action – Click the “Edit” button to open the sample edit form. The form displays: Appointment Number (read-only), Lab Test Name (read-only), You can enter: Collected By (dropdown, loaded from User Management), Collection Notes. After submitting, the sample is updated. Sample status becomes “Collected”. A new action button appears: “Test Request”
- Sending Sample for Testing – Click “Test Request” The sample status updates to “In Lab”, A new action button appears: “Enter Result”.
- Entering Test Results – Click “Enter Result” to open the Test Result entry form. The form includes: Patient & Appointment Details. And also
- Test Parameters – Shows all test parameters linked with the selected lab test. Each parameter includes: Parameter Name Unit (auto-filled based on parameter), Value (you need to enter), Flag (dropdown with options: Normal, High, Low, Critical), Remarks (optional).

- **UI Screenshot:** `medical-lab-management-dash5.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash5.webp))

- After Submitting Sample status updates to “Tested” A new action button appears: “View Result”
- View Result Action – Click “View Result” to open the Medical Laboratory Report. The report includes: Patient details, Appointment details, Test name, Entered parameter results, Flags and remarks. Click “Download PDF” inside the report to download the lab report in PDF format.

- **UI Screenshot:** `medical-lab-management-dash6.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash6.webp))

#### Manage Patient History

- To add a new Patient history record, click the “Create” button at the top of the Patient history page. Select Patient from dropdown (Comes from registered Patients), choose Lab Test from dropdown (Comes from System Setup Lab Test), enter Visit Date, Diagnosis, Treatment, and Comments.
- After filling in all required details, click “Submit” to create the Patient History Record.
- The list page shows all Patient History Records with Search button, and Export button.
- Table columns include No, Patient, Lab Test, Visit Date, Diagnosis, Treatment, and Comments (when the comments icon is clicked, a popup opens displaying all the related comments).
- Actions include the Edit button to modify Patient History Information and Delete button to remove Patient History Records.

- **UI Screenshot:** `medical-lab-management-dash7.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash7.webp))

#### System Setup


##### Manage Test Unit

- To add a new Test Unit, click the “Create” button at the top of the Test Unit Page. Fill out the form by entering the Test Unit name and code.
- After entering the required information, click “Submit” to create the test unit.
- The list page shows all Test Units with the create button. Table columns include Unit Name and Code.
- Actions include Edit button to modify test unit information and Delete button to remove Test Unit records.

- **UI Screenshot:** `medical-lab-management-dash8.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash8.webp))

##### Manage Test Content

- To add new Test Content, click the “Create” button at the top of the Test Content page. Fill out the form by entering Test Content name and code.
- After entering the required information, click “Submit” to create the Test Content.
- The list page shows all Test Content.
- Table columns include Content Name and Code. Actions include Edit button to modify test content information and Delete button to remove Test Content records.

- **UI Screenshot:** `medical-lab-management-dash9.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash9.webp))

##### Manage Lab Test

- To add a new Lab Test, click the “Create” button at the top of the Lab Test page. Enter Lab Test name, Cost, then click “Add Item” button to add content from dropdown (Comes from System Setup Test Content) and Unit from dropdown (Comes from System Setup Test Unit).
- After entering all required information, click “Submit” to create the Lab Test.
- The list page shows all Lab Tests with the Create button. Table columns include Lab Test Name and Cost. Actions include View button which shows complete lab test details, Edit button to modify Lab Test Information, and Delete button to remove Lab Test records.

- **UI Screenshot:** `medical-lab-management-dash10.webp` — medical lab management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash10.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (10 screenshots)

> [!TIP]
> **Visual UX Review:** Represented across 8 product images and 10 documentation screenshots, the LIMS interface pairs an analytics-heavy dashboard (KPI cards, dual monthly bar charts, horizontal status distribution) with disciplined state-driven clinical tables. Notably, row action columns mutate contextually as records advance (hiding Edit/Delete once Approved; surfacing Enter Result at In Lab and View Result at Tested), and comment icons open lightweight clinical note popups.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `medical-lab-management-dash1.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash1.webp) |
| 2 | Manage Patients | `medical-lab-management-dash2.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash2.webp) |
| 3 | Manage Patient Card | `medical-lab-management-dash3.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash3.webp) |
| 4 | Manage Appointments | `medical-lab-management-dash4.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash4.webp) |
| 5 | Manage Samples | `medical-lab-management-dash5.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash5.webp) |
| 6 | Manage Samples | `medical-lab-management-dash6.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash6.webp) |
| 7 | Manage Patient History | `medical-lab-management-dash7.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash7.webp) |
| 8 | Manage Test Unit | `medical-lab-management-dash8.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash8.webp) |
| 9 | Manage Test Content | `medical-lab-management-dash9.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash9.webp) |
| 10 | Manage Lab Test | `medical-lab-management-dash10.webp` | medical lab management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/medical-lab-management-dash/medical-lab-management-dash10.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 16 February 2024 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 1
- **v3.6** (February 26th 2024) [Added]: Add-on : Medical Lab Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] HL7/FHIR Analyzer Interfacing & Barcode Specimen Labels

Lab technologists currently type analyte results manually via Enter Result. Provide printable Code-128/QR specimen tube labels for SM-YYYY-MM-XXX codes and an ASTM/HL7/FHIR ingestion webhook so automated hematology and biochemistry analyzers stream validated results directly into pending In Lab samples.

### 6.2 [Workflow & Automation] Automated Critical-Value Flags, Reference Range Stratification & Patient Portal PDF

Reference ranges vary sharply by patient Age and Gender (already captured on Patient profiles). Auto-select age/sex-stratified normal ranges during result entry, highlight abnormal High/Low/Critical panic values automatically, and dispatch encrypted PDF diagnostic reports via email/WhatsApp once the Pathologist signs off.

### 6.3 [Security & Compliance] HIPAA/ISO-15189 Field-Level PHI Encryption & Electronic Pathologist Sign-Off

Patient demographics, blood groups, and diagnoses are sensitive PHI, and Delete actions remain available on Patient and Patient History tables. Enforce strict soft-delete archival, role-segregated audit logs for every View Result/Export event, and tamper-evident digital signature hashes on finalized lab reports.

### 6.4 [UX & UI] Specimen Rejection & Recollection Workflow

The sample state machine currently assumes linear progression (Collected -> In Lab -> Tested) with no path for hemolyzed, clotted, or insufficient-volume samples. Add a Reject Sample action with structured rejection reasons that automatically spawns a linked recollection task without duplicating patient billing.

### 6.5 [Master HRMS Integration] Phlebotomist & Pathologist Credential Verification and Lab Shift Handover

Bind Collected By, Tested By, and Approving Pathologist dropdowns to Master HRMS clinical staff records so only certified lab personnel on active shift rosters can sign off results, and feed high-volume home-collection visits into employee travel reimbursement and overtime payroll.
