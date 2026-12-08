# Legal Case Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/legal-case-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Legal Case Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage legal cases, clients, and case records in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/legal-case-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=LegalCaseManagement |
| **Documented Sections** | 16 |
| **Documentation Word Count** | 2083 words |
| **Embedded Workflow Screenshots** | 8 images |
| **Cross-Module References** | Accounting, Account, Retainer |
| **Detected UI Actions** | Create, Search, View, Edit, Delete, Download, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Law firms start by registering Courts (jurisdiction, type, contact details), onboarding Advocates linked to Users (recording Bar Council and License Numbers, specializations, and experience), and setting up Case Initiators (clients/companies with Tax IDs). Legal teams open Cases with priority, status, opposing party, optional `Is Confidential` protection, assigned advocate, court, and filing details. Drilling into Manage Case Details centralizes litigation execution across five panels: scheduling Case Hearings (automatically syncing the Next Hearing Date onto Case Overview), uploading versioned Case Documents, recording reminder-dated Case Notes with tags, and monitoring the Financial roll-up. Throughout the matter lifecycle, accounting staff log reimbursable Case Expenses and client Fee Receipts linked to bank accounts while partners track monthly caseload closure trends on the Dashboard.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Courts Hierarchy, Bar-Linked Advocates & Case Initiators"] --> B["Open Legal Case (Court, Advocate, Priority & Confidentiality Flag)"]
  B --> C["Schedule Case Hearings (Auto-Sync Next Hearing Date)"]
  B --> D["Upload Versioned Case Documents & Reminder Case Notes"]
  B --> E["Log Reimbursable Case Expenses (Court/Travel/Filing Fees)"]
  B --> F["Record Client Fee Receipts Linked to Case & Bank Account"]
  C --> G["Monitor Litigation Dashboard (Upcoming Hearings & Monthly Closures)"]
  F --> G
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Hearing Creation & Next Hearing Auto-Sync | Advocate or paralegal clicks Create in Case Hearings inside Case Details and saves Hearing Date, Time, Court Room, Judge Name, and Attendance Status | Persists the hearing docket entry and automatically overwrites the parent Case's Next Hearing Date attribute | Displays the updated Next Hearing Date immediately in Case Overview and increments Upcoming Hearings on the Legal Dashboard |
| Confidential Case Creation | Lead counsel creates a Case with the Is Confidential toggle enabled | Stores confidentiality flag alongside Case Number, Court, Advocate, Case Initiator, and Priority metadata | Adds the case to Manage Case and Case Status Overview while marking sensitive matter status |
| Document Versioning & Reminder Notes | Paralegal uploads a Case Document with Version metadata or logs a Case Note with Reminder Date and Tags | Records uploader identity, timestamp, document type, and version string or indexes tagged reminder note under the matter | Renders versioned evidence rows in Case Documents and searchable dated memos in Case Notes |
| Matter Financial Consolidation | Accounts clerk adds a Case Expense or records a client Fee Receive bound to the Case and Case Initiator | Links Expense Type / Fee Type, Payment Method, and bank account details to the case ID and recalculates Legal Fees, Court Fees, and Other Expenses totals | Updates the Financial tab inside Manage Case Details with consolidated fee receipts versus incurred case costs |



### Documented Lifecycle & Status Transitions
- Status from the dropdown, Is Confidential toggle no/off manage, select the Filing Date and Next Hearing Date, Es
- status from the dropdown, Enter the Purpose, Court Room, Judge Name, select the Attendance Status from the dropd

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Legal Case Management is a comprehensive software solution designed to help law firms, legal departments, and individual lawyers manage their legal operations efficiently. The system provides a centralized dashboard for tracking case progress, managing advocates and courts, handling financial transactions, and maintaining detailed case documentation. It supports complete case lifecycle management from initial filing through final disposition, with integrated expense tracking, fee collection, and document management capabilities.

### How To Install The Add-On?

To Set Up the Legal Case Management Add-On, you can follow this link: Setup Add-On.

### How To Use the Legal Case Management Add-On?


#### Legal Case Management Dashboard

- The Legal Case Management Dashboard provides a central place to view all legal case information. It helps users quickly track case progress, advocate performance, and important legal updates in one easy-to-use screen.
- The Summary Statistics Cards give a quick overview of key legal data, including total cases, active cases, registered advocates, case initiators, and upcoming hearings. These cards help users instantly understand the current workload, available legal resources, client involvement, and upcoming court schedules.
- The Monthly Progress Chart shows legal case activity over time using a simple line graph. It compares cases created and cases closed each month, helping users understand trends, evaluate performance, and plan legal work more effectively.
- The Case Status Overview displays cases by their current status, such as Active, Pending, and Closed. This section helps users quickly see how cases are progressing and identify delays or workload issues.
- The Advocate Performance Section shows how each advocate is performing by displaying completed cases, assigned cases, and success rates. This helps management review productivity, distribute work fairly, and recognize top-performing advocates.
- The Recent Cases Section lists the latest legal cases in a simple card format. Each card shows the case ID, title, priority level, status, court name, and assigned advocate, allowing users to quickly identify important or urgent cases without opening detailed records.

- **UI Screenshot:** `legal-case-management-dash1.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash1.webp))

#### Manage Case

- To add a new case, click the “Create” button. The form contains several sections and fields. Fill them out as follows:
- Enter the Title, Description, Select the Case Type from the dropdown, select the Priority from the dropdown, select the Status from the dropdown, Is Confidential toggle no/off manage, select the Filing Date and Next Hearing Date, Estimated Completion Date, Actual Completion Date, Opposing Party, Opposing Advocate, Case Value, Legal Fees, Court Fees, Other Expenses, Total Estimated Cost, Retainer Amount, Payment Terms, select the Court from the dropdown its load from the Manage Court module, select the Advocate from the dropdown its load from the Users module, select the Case Initiator from the dropdown is fetched from the Manage Case Initiator module, and Enter the Notes.
- Click Create after completing the form.
- On the list page, cases are shown with columns: Case Number, Advocate, Case Initiator, Title, Case Type, Priority, Status, and Court Name.
- To fing specific case, use the filter options at the top of the page, including Case Type, Priority, and Status. Click “Apply” to activate your filters or “Reset” to clear all filter selections. You can also use the Search button to find specific cases. You can perform actions such as View, Edit, or Delete for each case.

- **UI Screenshot:** `legal-case-management-dash2.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash2.webp))

#### Manage Case Details

- When you click the View button in the Actions column, a detailed Case Details page opens.

##### Overview

- The Overview section provides complete information about the case, including:
- It includes Case Information such as the case number, title, priority, status, filing date, next hearing date, opposing party, case value, estimated cost, and notes.
- The Court Details section shows the court name, type, jurisdiction, address, email, and phone number.
- Advocate Details provide information about the assigned advocate, including name, bar council number, experience, specialization, and professional address.
- The Case Initiator Details section contains information about the individual or organization that initiated the case, including name, type, company name, contact person, and business address.

##### Case Hearings

- The Case Hearings section displays all hearing-related information for a case.
- To add a new case hearing, click the “Create” button. The form contains several sections and fields. Fill them out as follows:
- A form will open with the following fields: Hearing Date, Hearing Time, select Hearing Type from the dropdown, select the status from the dropdown, Enter the Purpose, Court Room, Judge Name, select the Attendance Status from the dropdown, select the Next Hearing Date, enter the Documents Submitted and Notes. After entering all required details, click Create to save the case hearing.
- The selected Next Hearing Date is automatically updated in the Case Details section after the hearing is created.
- The case hearing list displays the following columns Date, Time, Type, Judge, Purpose, and Status.
- You can perform actions such as View, Edit, or Delete for each case.

##### Case Documents

- The Case Documents section displays all documents information for a case.
- To add a new Case Document, click the “Create” button. The form contains several sections and fields. Fill them out as follows: Document Name, select the Document Type from the dropdown, upload the file, enter the Tags, Version, select the Parent Document from the dropdown, and Description.
- After entering all the required details, click the Create button to save the case document.
- The Case Documents list page displays all uploaded documents in a table with the following columns: Document Name, Type, Date, Version, Uploaded By, and Uploaded.
- For each document, you can perform the following actions: Download – to download the document file. View – to preview the document details. Edit – to update document information. Delete – to remove the document from the case.

##### Case Notes

- The Case Notes section displays all notes information for a case.
- To add a new Case note, click the “Create” button. The form contains several sections and fields. select the Note Type from the dropdown, select Reminder Date, Title, Content, Tags, select the Confidential or not and also check Pin Note or not.
- After entering all the required details, click the Create button to save the case note.
- The Case Notes list page displays all Case Notes in a table with the following columns: Title, Type, Content, Reminder, and Created.
- For each note, you can perform the following actions: View – to preview the note details. Edit – to update note information. Delete – to remove the note from the case.

##### Financial

- The Financial section provides a clear overview of all case-related financial details, including Legal Fees, Court Fees, and Other Expenses. It also displays Payment Information such as the Total Estimated Cost, Retainer Amount, and Payment Terms, helping users easily track and manage the financial aspects of the case in one place.

- **UI Screenshot:** `legal-case-management-dash3.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash3.webp))

#### Manage Case Expense

- To add a new case expense, click the “create” button. Fill in the following fields:
- Select the Case from the dropdown (fetched from the Manage Cases module), enter the Description and Amount, choose the Expense Date, select the Expense Type and Payment Method from the dropdowns, and select the Bank Account (fetched from the Accounting → Bank Accounts module). Enter the Receipt Number, enable or disable the Is Billable and Is Reimbursable toggle buttons as required, upload the Receipt File, and add any additional Notes.
- After entering all the required information, click the Create button to save the case expense.
- The Case Expense list page displays all recorded expenses in a table with the following columns: Case, Description, Amount, Expense Date, Expense Type, Payment Method, and Status.
- To find specific case expenses, use the filter options at the top of the page, including Case, Expense Type, Payment Method, and Status. Click Apply to use the selected filters or Reset to clear them. You can also use the Search option to quickly locate a specific record.
- When you click the Approve button, the case expense status is updated to Approved, and the Reject, Edit, and Delete buttons are hidden. The Mark as Paid button then becomes available.
- When you click the Reject button, the expense status is updated to Rejected, and the Approve, Edit, and Delete buttons are hidden.
- When you click the Mark as Paid button, the expense status is updated to Paid, and the expense amount is recorded against the selected bank account. After this, the Edit and Delete buttons are hidden.
- Click the View button to see detailed information about a case expense.
- When the expense status is Pending, the Edit and Delete buttons are visible. You can click Edit to modify the expense details or Delete to remove the expense record from the system.

- **UI Screenshot:** `legal-case-management-dash4.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash4.webp))

#### Manage Fee Receive

- To record a fee received, click the “Create” button and complete the form:
- Select the Case from the dropdown (fetched from the Manage Case module), choose the Case Initiator from the dropdown (fetched from the Case Initiators module), select the Fee Type, enter the Description and Amount, select the Received Date, choose the Payment Method, and enter the Receipt Number, Payer Name, Reference Number, upload the Receipt File, and add any Notes.
- After entering all the required information, click the Create button to save the fee received record.
- The Fee Received list page displays all recorded fees in a table with the following columns: Case, Case Initiator, Description, Amount, Received Date, Fee Type, Payment Method, and Status.
- To find specific fee records, use the filter options at the top of the page, including Case, Case Initiator, Fee Type, Payment Method, and Status. Click Apply to use the selected filters or Reset to clear them. You can also use the Search option to quickly locate a specific record.
- Click the Mark as Cleared button to update the fee status to Cleared. This action also records the fee amount against the selected Bank Account, and the Edit and Delete buttons are hidden after clearance.
- Click the View button to see detailed information about a fee received.
- When the fee status is Pending, the Edit and Delete buttons are visible. You can click Edit to modify fee details or Delete to remove the record from the system.

- **UI Screenshot:** `legal-case-management-dash5.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash5.webp))

#### Manage Case Initiators

- To create a new case initiator, click the “Create” button.
- Fill in the select the user from dropdown is fetch from users module, select the Initiator Type from the dropdown, enter the Company Name, Contact Person, Alternate Phone, Tax Id Number, National Id Number, Business Registration Number, Business Address, Emergency Contact, Emergency Phone, Preferred Language, and Notes.
- After entering all the required information, click the Create button to save the fee received record.
- The case initiator list page displays all recorded fees in a table with the following columns: User, Initiator Type, Company Name, Contact Person, Alternate Phone, Emergency Contact, and Tax ID Number.
- To find specific case initiators, use the filter options at the top of the page, including Initiator Type. Click Apply to use the selected filters or Reset to clear them. You can also use the Search option to quickly locate a specific record.
- You can perform actions such as View, Edit, or Delete for each case initiator.

- **UI Screenshot:** `legal-case-management-dash6.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash6.webp))

#### Manage Advocates

- To add a new advocate, click the “Create” button. Fill in the following sections:
- Select the User from the dropdown that is fetched from the Users module, enter the Bar Council Number, License Number, select the Specialization, Practice Areas, enter the Experience Years, select the Court Registrations, Professional Address, Chamber Address.
- After entering all the required information, click the Create button to save the Advocate record.
- The Advocate list page displays all Advocates in a table with the following columns: User, Bar Council Number, License Number, Specialization, Practice Areas and Experience Years.
- To find specific Advocates, use the filter options at the top of the page, including Specialization, Practice Areas, Court Registrations. Click Apply to use the selected filters or Reset to clear them. You can also use the Search option to quickly locate a specific record.
- You can perform actions such as View, Edit, or Delete for each Advocate.

- **UI Screenshot:** `legal-case-management-dash7.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash7.webp))

#### Manage Courts

- To add a new court, click the “Create” button. Fill in the following sections:
- Enter the Name, select the Type from the dropdown, enter the Address, City, State, Pincode, Phone, Email, and Jurisdiction.
- The Court list page displays all Courts in a table with the following columns: Name, City, State, Pincode, Phone, Email, Type, and Status.
- To find specific Courts, use the filter options at the top of the page, including Type, Status. Click Apply to use the selected filters or Reset to clear them. You can also use the Search option to quickly locate a specific record.
- You can perform actions such as View, Edit, or Delete for each Court.

- **UI Screenshot:** `legal-case-management-dash8.webp` — legal case management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash8.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (8 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 10 product screenshots and 8 documentation images (updated in v8.5 with responsive and RTL refinements), the Legal UI opens on an executive caseload dashboard featuring a Created-vs.-Closed monthly line graph and status overview. The operational core is the 5-tab Manage Case Details view—cleanly isolating Overview (Case/Court/Advocate cards), Hearings, Versioned Documents, Tagged Notes, and Financials.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Legal Case Management Dashboard | `legal-case-management-dash1.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash1.webp) |
| 2 | Manage Case | `legal-case-management-dash2.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash2.webp) |
| 3 | Financial | `legal-case-management-dash3.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash3.webp) |
| 4 | Manage Case Expense | `legal-case-management-dash4.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash4.webp) |
| 5 | Manage Fee Receive | `legal-case-management-dash5.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash5.webp) |
| 6 | Manage Case Initiators | `legal-case-management-dash6.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash6.webp) |
| 7 | Manage Advocates | `legal-case-management-dash7.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash7.webp) |
| 8 | Manage Courts | `legal-case-management-dash8.webp` | legal case management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/legal-case-management-dash/legal-case-management-dash8.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 29 January 2024 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Legal Case Management Add-on : Legal Case Management Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Legal Case Management Updated
- **v3.4** (January 31st 2024) [Added]: Add-on : Legal Case Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Enforce Ethical-Wall RBAC on Is Confidential Matters & Conflict-of-Interest Screening

Enforce strict server-side access lists when `Is Confidential` is ON (restricting visibility exclusively to the assigned Advocate and designated paralegals with read audit logs), and run automated Conflict-of-Interest checks against Opposing Parties before opening new cases.

### 6.2 [Workflow & Automation] Billable Time-Tracking, Trust/IOLTA Retainer Ledger & Automated Court Deadline Rules

Integrate with the Retainer module for compliant client trust-account drawdowns, add 6-minute billable time entry converting directly into legal invoices, and trigger automated email/SMS hearing alerts 72h and 24h before Next Hearing Dates.

### 6.3 [Architecture & API] Fix Manage Case Initiators UI Copy Bug & Add Statutory Limitation Calculators

Correct minor form/table label copy in Case Initiators (currently echoing 'fee received' text) and add jurisdiction-aware filing/statute-of-limitations countdown timers synced to court calendars.

### 6.4 [Master HRMS Integration] Advocate Bar License Renewal Tracking, Utilization KPIs & Partner Fee-Share Payroll

Link Advocate profiles to Master HRMS employees to monitor annual Bar Council license/CLE renewals, track billable caseload utilization per lawyer, and automate associate/partner origination fee splits into payroll.
