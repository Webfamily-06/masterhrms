# Grant Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/grant-management-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Grant Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage grants, funding processes, and applications in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/grant-management-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=GrantManagement |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1387 words |
| **Embedded Workflow Screenshots** | 11 images |
| **Cross-Module References** | Account, Project, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, View, Submit |

---

## 2. End-to-End Functional Flow Explanation

Administrators configure Grant Types and mandatory Grant Document Types under System Setup, then publish funding programs under Manage Grants specifying deadlines, budgets, eligibility criteria, required document types, and Open status. Applicants trigger Apply for Grant on the grants index, submitting personal/organizational profiles and required documents to generate a unique #GAP application ID. Reviewers evaluate submissions in Manage Grant Applications using numeric scores, comments, and status updates. For approved recipients, finance officers record fund transfers via Add Payment into Manage Grant Application Payments (with bank account and receipt proof). Funded grantees subsequently submit Progress, Financial, Final, and Audit documentation under Manage Grant Reports, which compliance managers review and mark Approved or Rejected.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["System Setup: Grant Types & Required Document Types"] --> B["Publish Open Grant Program with Budget & Deadline"]
  B --> C["Applicant Submits #GAP Application & Typed Documents"]
  C --> D["Reviewer Scores Application & Updates Progress Status"]
  D --> E{"Approval Decision"}
  E -->|"Approved"| F["Record Grant Disbursement & Receipt (Pending to Paid)"]
  E -->|"Rejected"| G["Share Review Comments & Close Application"]
  F --> H["Submit & Review Compliance Reports (Progress/Financial/Audit)"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Grant Program Configuration | Admin creates Grant Types and Grant Document Types and saves an Open grant in Manage Grants | Links selected document types and budget rules to the grant program record | Grant renders on the Grants index with an active Apply for Grant trigger enforcing the configured required document uploads |
| Application Intake | Applicant completes the Apply for Grant form with demographics and required document attachments | Validates document type mapping and generates sequential Application Number (#GAP000001) | Application appears in Manage Grant Applications with initial Application, Progress, and Payment statuses |
| Application Scoring & Review | Reviewer opens Application Review, enters numeric evaluation score and comments, and updates statuses | Persists evaluation score, progress stage, and feedback comments tied to the application record | Updated statuses reflect in Manage Grant Applications and review feedback becomes visible inside applicant application details |
| Disbursement Recording | Finance officer clicks Add Payment on an approved application and submits payment method, reference, bank account, and receipt | Pre-fills locked total grant budget amount, binds bank account, and records Pending/Paid disbursement state | Payment appears in Manage Grant Application Payments and synchronizes Payment Status on the parent application row |
| Compliance Reporting Review | Recipient or admin submits a Grant Report (progress/financial/final/audit) and reviewer transitions Report Status | Stores report attachments and date and updates compliance state (Pending -> Approved or Rejected) | Report status updates in Manage Grant Reports creating an auditable post-award compliance log |


### Documented Data Table Schemas
- **Columns:** Add Payment, Grant Reports, Application Review, View, and Delete


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Grant Management Add-On is a comprehensive grant administration solution that allows administrators to manage grants, grant types, applications, payments, reports, and document types from a centralized dashboard. It provides complete control over the grant lifecycle from creation to application review, payment processing, and progress tracking. The system supports full configuration of grant types, document requirements, application workflows, automated payment tracking, and detailed reporting. Administrators can create grants with specific eligibility criteria, manage application submissions, review applications with scoring systems, process payments, and generate progress reports. From setting up grant categories and document types to managing applications, payments, and generating comprehensive reports, the Add-On streamlines both administrative control and applicant management in one integrated platform.

### How To Install the Add-On?

To Set Up the Grant Management Add-On, you can follow this link: Setup Add-On.

### How to use the Grant Management Add-On?


#### System Setup


##### Grant Types

- To add a new Grant Type, click the “Create” button and enter the grant type name (e.g., Research Grant, Education Grant, Community Development) in the Name field and provide a detailed Description. The list page displays a table with the Name, Description, and Action columns. Available actions: you can use ‘Edit’ to modify the grant type details and ‘Delete’ to remove it.
- Once a Grant Type is created, it appears in the Grant creation form as a dropdown option, allowing administrators to categorize grants appropriately and helping applicants identify the right grant category for their needs.

- **UI Screenshot:** `grant-management-dash1.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash1.webp))

##### Grant Document Types

- To add a new Grant Document Type, click the “Create” button and enter the document type name (e.g., Project Proposal, Budget Plan, CV, Reference Letter) in the Name field. The list page displays a table with the Name and Action columns. In the action column, you can use ‘Edit’ to modify the document type details and ‘Delete’ to remove it.
- Once a Grant Document Type is created, it appears in the Grant creation form where administrators can select which document types are required for each grant, and these requirements are then displayed to applicants during the application process.

- **UI Screenshot:** `grant-management-dash2.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash2.webp))

##### Manage Grants

- To add a new grant, click the “Create” button and fill in the comprehensive form. Enter the Grant Name, provide a detailed Description, select the Grant Type from the dropdown (comes from System Setup → Grant Types), and set the Application Deadline Date using the date picker. Enter the Total Budget amount, define the Eligibility Rules, and specify the Evaluation Criteria.
- Set the Grant Status (Open or Closed) and select the required Document Types from the available options (comes from System Setup → Grant Document Types). Click “Create” to save the grant.
- The list page displays a table with Grant Name, Grant Type, Application Deadline, Total Budget, Status, and Action columns. You can search for a specific grant using the search bar.
- Available actions are View (to see full grant details), Edit to modify the grant information, and Delete to remove it.
- When you click the View button, you’ll see the complete Grant Details page displaying all grant information including the Grant Name, Description, Grant Type, Application Deadline, Total Budget, Eligibility Rules, Evaluation Criteria, and Grant Status.
- In the action column, the “Apply for Grant” button will be displayed only when the grant status is Open, otherwise, it will not be shown.

- **UI Screenshot:** `grant-management-dash3.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash3.webp))

- **UI Screenshot:** `grant-management-dash4.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash4.webp))

##### Manage Grant Applications

- This section displays all grant applications submitted through the “Apply for Grant” button available on the Grants index page. When users click “Apply for Grant” on any available grant.
- Fill in the applicant information including User Name, User Email, Mobile Number, Date of Birth, Gender, Country, State, City, Zipcode, and Address. Upload the required documents based on the selected grant’s document requirements. Each required document type must be uploaded before the application can be submitted. Applications can be submitted until the Application Deadline Date.
- The system automatically generates a unique Application Number in the format #GAP000001. Click “Create” to save the grant application.
- The list page displays a table with Application Number, Grant Name, Application Status, Grant Progress Status, Payment Status, and Action columns. You can search for a specific application using the search bar. Click the Filters button to filter by Grant, Application Status, or Grant Progress Status, then click “Apply” to filter the data or “Clear” to reset it.
- The application status options are Pending, Approved, and Rejected, and the grant progress status options are Not Started, Ongoing, Completed, and Rejected.
- Available actions are View (to see full application details), Edit (to review and score the application), and Delete to remove the application.
- When you click the View button, you’ll see the complete Application Details page showing all application information, applicant information, address information, uploaded documents, and comments.
- Available actions in the Action column include Add Payment, Grant Reports, Application Review, View, and Delete.
- “Add Payment” is available only for applications with Approved status and Ongoing grant progress status. This option allows users to create payment records for approved applications. Once a payment has been added, the “Add Payment” button will no longer be visible.
- “Grant Reports” are available only for applications with Approved status and Ongoing grant progress status. It will be visible only if the application has at least one payment record. This option allows users to create and manage progress reports for funded applications. Once a grant report has been created, the “Grant Reports” button will no longer be visible.
- “Application Review” is available for all applications. This option allows users to review the application, assign scores, update the application status (Pending, Approved, Rejected), set the grant progress status (Not Started, Ongoing, Completed, Rejected), and add review comments.
- Use “Delete” to permanently remove the application record from the system.

- **UI Screenshot:** `grant-management-dash5.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash5.webp))

- **UI Screenshot:** `grant-management-dash6.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash6.webp))

- **UI Screenshot:** `grant-management-dash7.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash7.webp))

- **UI Screenshot:** `grant-management-dash8.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash8.webp))

##### Manage Grant Application Payments

- This section manages all payments related to grant applications. Payments are created from the Manage Grant Applications section by clicking the “Add Payment” button on applications with Approved status and Ongoing grant progress status.
- “Add Payment” opens a modal where users can enter payment details. The fields include the Amount, which is pre-filled with the grant’s total budget and cannot be edited. Payment Method can be selected from Cash, Bank Transfer, Check, or Other. Payment Status can be set to Pending or Paid. Users must enter a Reference number, select the Payment Date, optionally add a Payment Receipt number, choose the Bank Account, and provide an optional Description. Click “Add Payment” to save the payment record or “Cancel” to close the modal without saving.
- The list page displays a table with Application Number, Grant Recipient Name, Grant Name, Amount, Payment Date, Payment Status, and Action columns. You can search for a specific payment using the search bar.
- The payment status options include Pending and Paid.
- Available actions include View (to see payment details), Mark as Paid (to update the payment status), and Delete (to remove the payment record).
- When you click “Mark as Paid,” the payment status changes from Pending to Paid. The Delete option is not visible once the payment has been marked as Paid.

- **UI Screenshot:** `grant-management-dash9.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash9.webp))

##### Manage Grant Reports

- This section manages all grant reports related to funded applications. Reports are created from the Manage Grant Applications section by clicking the “Grant Reports” button on applications that have at least one payment record, Approved status, and Ongoing grant progress status.
- “Grant Reports” opens a modal where users can enter report details. The fields include Report Type, where users can specify the type of report. Report Submission Date allows users to select the date of submission using the date picker and is a required field. Report File lets users upload the report document using the media picker and preview the uploaded file. Notes provides an option to add any additional comments or remarks about the report. Click “Submit Report” to save the report record or “Cancel” to close the modal without saving.
- The list page displays a table with Application Number, Grant Recipient Name, Grant Name, Report Title, Report Status, Submission Date, and Action columns. You can search for a specific report using the search bar.
- The report status options include Pending, Approved, and Rejected.
- Available actions include View (to read the full report), Update Status (to change the report status), and Delete (to remove the report). Click on the Report File to view the uploaded report document. The Delete button is visible only when the report status is Pending.

- **UI Screenshot:** `grant-management-dash10.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash10.webp))

- **UI Screenshot:** `grant-management-dash11.webp` — grant management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash11.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (11 screenshots)

> [!TIP]
> **Visual UX Review:** With 13 product and 11 documentation screenshots, the add-on provides a streamlined 6-screen administrative workflow (Grant Types, Document Types, Grants, Applications, Payments, Reports) with action-launched modals directly from the Applications table (Add Payment, Grant Reports, Application Review). Notably, the marketing product copy contains unrelated copy-paste template errors (referencing appointments and movie listings in features F1 and F3), whereas the actual technical documentation consistently reflects grant lifecycle screens.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Grant Types | `grant-management-dash1.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash1.webp) |
| 2 | Grant Document Types | `grant-management-dash2.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash2.webp) |
| 3 | Manage Grants | `grant-management-dash3.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash3.webp) |
| 4 | Manage Grants | `grant-management-dash4.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash4.webp) |
| 5 | Manage Grant Applications | `grant-management-dash5.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash5.webp) |
| 6 | Manage Grant Applications | `grant-management-dash6.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash6.webp) |
| 7 | Manage Grant Applications | `grant-management-dash7.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash7.webp) |
| 8 | Manage Grant Applications | `grant-management-dash8.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash8.webp) |
| 9 | Manage Grant Application Payments | `grant-management-dash9.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash9.webp) |
| 10 | Manage Grant Reports | `grant-management-dash10.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash10.webp) |
| 11 | Manage Grant Reports | `grant-management-dash11.webp` | grant management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/grant-management-dash/grant-management-dash11.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 04 June 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Grant Management Updated
- **v6.4** (June 11th 2025) [Added]: Add-on : Grant Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Support Multi-Tranche Milestone Disbursements & Remaining Budget Pool Tracking

Unlock the currently rigid, uneditable Add Payment `Amount` field (which forces 100% of total grant budget into a single payout) to support multi-installment tranches gated by Approved Progress Reports, while tracking remaining available budget across multiple awardees per grant.

### 6.2 [Security & Compliance] Blinded Multi-Reviewer Scoring Panel & Conflict-of-Interest Attestations

Upgrade the single-admin numeric score into a blinded multi-reviewer committee rubric requiring conflict-of-interest declarations before opening an application, plus automated weighted-score aggregation and immutable audit logs.

### 6.3 [Architecture & API] Core Project & Accounting Fund-Accounting Integration

Automatically spin up a linked Core Project budget workspace when a grant is awarded and post Paid disbursements as restricted-fund journal entries inside the Core Account module for effortless Form 990/audit reconciliation.

### 6.4 [UX & UI] Executive Grant Portfolio Dashboard & Grantee Self-Service Portal

Add a visual Grant Dashboard showing committed vs. disbursed vs. unspent funds, upcoming application deadlines, and overdue compliance reports, alongside a clean external grantee portal for uploading scheduled audit reports without backend admin clutter.

### 6.5 [Master HRMS Integration] Internal Review Committee Assignment & Program Officer Workload Sync

Connect grant reviewers and program officers to Master HRMS Employee directories to manage committee assignments, track review turnaround SLAs, and allocate internal administrative overhead against grant cost centers.
