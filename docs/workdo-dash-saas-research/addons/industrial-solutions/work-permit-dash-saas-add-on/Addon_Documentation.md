# Work Permit — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/work-permit-detailed-documentation/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Work Permit – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage work permits, approvals, and compliance processes in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/work-permit-detailed-documentation/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=WorkPermit |
| **Documented Sections** | 7 |
| **Documentation Word Count** | 1373 words |
| **Embedded Workflow Screenshots** | 9 images |
| **Cross-Module References** | HRM, Workflow |
| **Detected UI Actions** | Create, View, Edit, Delete, Download, Schedule |

---

## 2. End-to-End Functional Flow Explanation

With the prerequisite HRM Add-On enabled, EHS managers configure risk-classified, color-coded Permit Types (with validity durations) and onboard external vendors in Manage Contractors (recording license numbers, expiry dates, and safety ratings). Before hazardous site work begins, supervisors raise a Work Permit specifying Permit Type, Contractor, exact Location/Building/Floor, Supervisor contact, PPE precautions, and whether Isolation or Gas Testing is required—auto-generating a unique Permit Number. The permit advances through Draft, Pending, and multi-level digital-signature Approval to Active during execution, with internal/public operational notes logged until formal Closure (or Cancellation/Rejection). Safety leaders monitor active exposure, permit distribution by risk category, contractor performance, and overdue permits inside Work Permit Report.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Prerequisite: HRM Add-On + Setup Permit Types (Risk & Validity)"] --> B["Onboard Contractors (License Expiry & Safety Rating)"]
  B --> C["Draft Work Permit (Location, Floor, Isolation, Gas Test, PPE)"]
  C --> D["Submit Permit for Digital Signature Approval (Pending)"]
  D --> E{"Safety Authority Gate"}
  E -->|"Approved"| F["Activate Permit on Site & Log Safety/Internal Notes"]
  E -->|"Rejected"| G["Record Rejection & Halt Work"]
  F --> H["Close Permit & Monitor Overdue/Type Analytics in Report"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Permit Type Risk Taxonomy | EHS manager creates a Permit Type with Validity Period Days, Risk Level (Low/Medium/High/Critical), and Color Code | Stores hazard classification, default duration rule, and UI swatch color | Permit Type populates Create Work Permit dropdown and maps its Color Code directly into the Permits by Type pie chart |
| Contractor Qualification Registration | Admin registers a vendor in Manage Contractors with Company Code, License Number, License Expiry Date, and Star Safety Rating | Persists contractor safety profile for permit assignment and report filtering | Contractor becomes selectable in Work Permits and filterable by Safety Rating star tier |
| Permit Creation & Hazard Flagging | Supervisor submits Create Work Permit specifying Location/Building/Floor, Isolation Required, Gas Test Required, and precautions | Auto-generates clickable sequential Permit Number and initializes workflow status and approval state | Permit appears in Manage Work Permits table with clickable Permit Number link and digital authorization tracking |
| Lifecycle State Transitions | Approver or supervisor transitions permit through Draft -> Pending -> Approved -> Active -> Closed (or Rejected/Cancelled) | Validates permit stage progression, captures digital signatures/notes (with Internal visibility flag), and checks overdue validity window | Status updates immediately across Work Permits table, Recent Permits list, and Permits by Approval Status pie chart |
| Safety Compliance Reporting | Safety manager filters Work Permit Report by Start Date, End Date, and Contractor | Aggregates Total, Active, and Overdue permit counts alongside category and approval-state distributions | Refreshes four KPI cards, Permits by Type pie chart, Permits by Approval Status pie chart, and clickable Recent Permits table |


### Documented Data Table Schemas
- **Columns:** Type Name, Validity Period Days, Color Code (shown as a color swatch), Risk Level, Status, and Actions
- **Columns:** Company Name, Company Code, Contact Person, Phone Number, License Expiry Date, Safety Rating (shown as a star rating), and Actions
- **Columns:** Permit Number (auto-generated, shown as a clickable link), Permit Type, Contractor, Approval Status, Status, and Actions
- **Columns:** Note, Type, Internal flag, and Action
- **Columns:** Permit Number (shown as a clickable link), Permit Type, Location, Contractor, Start Date, End Date, Status, and Approval Status, providing a quick reference to the most recently created or updated permits


### Documented Lifecycle & Status Transitions
- Status from the dropdown, which includes Draft, Pending, Approved, Rejected, Active, Closed, and Cancelled, and

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Work Permit Add-On provides a centralized system for managing the full lifecycle of workplace permits. Administrators can define Permit Types, manage Contractor records, and create Work Permits with detailed safety information and a built-in approval workflow. The Work Permit Report offers a real-time dashboard with key metrics, visual breakdowns, and recent activity, giving teams complete visibility into permit operations across the organization.

> [!NOTE]
> Note: This Add-On is dependent on the HRM Add-On, so you need to activate it first to access all Work Permit features.

### How To Install The Add-On?

To Set Up the Work Permit Add-On, you can follow this link: Setup Add-On.

### How To Use The Work Permit Add-On?


#### Permit Types

- To create a new permit type, click the “Create” button on the Manage Permit Types page. Enter the Type Name in the text field to define the permit. Set the Validity Period Days to specify how many days the permit remains valid after issuance.
- Select the Risk Level from the dropdown to categorize the permit’s associated hazard; options include Low, Medium, High, and Critical. Choose the Status as either Active or Inactive to control whether the permit type is available for use.
- Use the Color Code picker to assign a distinct color for easy visual identification of the permit type across the system. Optionally, enter a Description to provide additional context about the permit before clicking Create.
- The list page displays all permit types in a table with columns for Type Name, Validity Period Days, Color Code (shown as a color swatch), Risk Level, Status, and Actions. Status will display as either Active or Inactive, depending on the permit type’s current configuration.
- Use the search bar to quickly locate a specific permit type by name. Apply filters using the Risk Level dropdown and the Status dropdown to narrow down results. Click Apply to activate the filters or Clear to reset them.
- In the Actions column, use View to see the full details of a permit type, Edit to update any of its properties, and Delete to permanently remove the permit type from the system.

- **UI Screenshot:** `work-permit1.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit1.webp))

#### Manage Contractors

- To create a new contractor, click the “Create” button on the Manage Contractors page. Enter the Company Name and Company Code to uniquely identify the contractor. Provide the Contact Person’s name along with their Phone Number.
- Enter the Email Address for correspondence and the License Number to record the contractor’s official credentials. Use the date picker to set the License Expiry Date and assign a Safety Rating using the star selector to reflect the contractor’s overall safety performance. Optionally, fill in the Address and Insurance Details fields before clicking Create.
- The list page displays all contractors in a table with columns for Company Name, Company Code, Contact Person, Phone Number, License Expiry Date, Safety Rating (shown as a star rating), and Actions.
- Use the search bar to quickly locate a contractor by Company Name, Code, or Contact Person. Apply filters using the Safety Rating dropdown to narrow down results. Click Apply to activate the filter or Clear to reset it. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use View to see the full details of a contractor, Edit to update information, and Delete to permanently remove the contractor from the system.

- **UI Screenshot:** `work-permit2.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit2.webp))

#### Work Permits

- To create a new work permit, click the “Create” button on the Manage Work Permits page. Select the Permit Type and Contractor from their respective dropdowns. Enter a Work Description detailing the nature of the work to be performed.
- Provide the Location and optionally the Building and Floor Level to specify where the work will take place. Enter the Supervisor Name and Supervisor Contact, ensuring the phone number. Use the date-time pickers to set the Start Date & Time and End Date & Time for the permit’s validity window.
- Indicate whether Isolation Required and Gas Test Required apply by selecting Yes or No from their respective dropdowns. Set the Status to Active or as appropriate. Optionally, fill in Area Details, Safety Precautions, and Required PPE to capture additional safety information before clicking Create.
- The list page displays all work permits in a table with columns for Permit Number (auto-generated, shown as a clickable link), Permit Type, Contractor, Approval Status, Status, and Actions. Approval Status can show as Draft, Pending, Approved, Rejected, Active, Closed, and Cancelled, while Status reflects the operational state of the permit, such as Active, Suspended, Completed, and Cancelled.
- Use the search bar to quickly locate a specific work permit. Apply filters using the Permit Type, Contractor, Approval Status, and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons at the top right.
- In the Actions column, use Download PDF to export the permit as a PDF document. Use the Approval Work Permit to update the permit’s approval state; select the Approval Status from the dropdown, which includes Draft, Pending, Approved, Rejected, Active, Closed, and Cancelled, and optionally enter Comments before submitting.
- Use View to see the full permit details, Edit to modify any permit information, and Delete to permanently remove the work permit from the system.

- **UI Screenshot:** `work-permit3.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit3.webp))

- When you click the view button, you’ll see that the Work Permit Details page displays three tabs: Details, Attachments, and Notes. At the top, summary cards show the Permit Number, Approval Status, and current Status at a glance.
- The Details tab is organized into four sections: Basic Information (Permit Type, Work Description, Location, Building, Floor Level), Schedule & Approval Information (Start & End Date/Time, Approval Date, Approved By), Contractor Information (Company, Contractor, Supervisor Name and Contact), Safety Requirements (Isolation Required, Gas Test Required, Safety Precautions, Required PPE), and Area Details.
- The Signature Permit button appears at the top right when the Approval Status is not Draft. Click it to open the Sign Work Permit dialog, draw the signature in the provided box, and click Sign Work Permit to submit. Once signed, the button is removed. Use Download PDF to export the permit details as a PDF document.

- **UI Screenshot:** `work-permit4.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit4.webp))

- **UI Screenshot:** `work-permit5.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit5.webp))

- The Attachments tab allows supporting documents to be uploaded and managed. Use the Browse button to upload files, with options to view, download, or delete each attachment.

- **UI Screenshot:** `work-permit6.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit6.webp))

- The Notes tab lists all notes with columns for Note, Type, Internal flag, and Action. Click “Create” to add a new note by selecting a Note Type, setting the Internal visibility, entering the Note Text, and clicking Add Note. Additionally, a pin icon is displayed in the list, allowing you to directly toggle the Internal setting (Yes/No) without opening the note.

- **UI Screenshot:** `work-permit7.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit7.webp))

#### Work Permit Report

- The Manage Work Permit Report page provides a comprehensive overview of all work permit activity across the system. Use the Start Date and End Date pickers along with the Contractor dropdown to filter report data for a specific period or contractor. Click Apply to load the filtered results or Clear to reset to the default view.
- The summary cards at the top of the page display four key metrics at a glance: Total Permits showing the overall count of permits in the system, Active Permits reflecting permits currently in progress, Pending Approvals indicating permits awaiting an approval decision, and Expired Permits highlighting permits that have passed their validity period.
- The Permits by Type pie chart breaks down all permits by their category that is used while creating work permits. Each segment is color-coded with a corresponding legend for easy identification.
- The Permits by Approval Status pie chart visualizes the distribution of permits across all approval states, including Active, Approved, Cancelled, Closed, Draft, and Pending, giving a quick snapshot of where permits currently stand in the approval workflow.
- The Monthly Permit Trends line chart tracks the total number of permits issued each month throughout the year, allowing administrators to identify peak activity periods and monitor permit volume over time.
- The Recent Work Permits table at the bottom of the page displays permit activity from the last 7 days. It includes columns for Permit Number (shown as a clickable link), Permit Type, Location, Contractor, Start Date, End Date, Status, and Approval Status, providing a quick reference to the most recently created or updated permits.

- **UI Screenshot:** `work-permit8.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit8.webp))

- **UI Screenshot:** `work-permit9.webp` — Work Permit ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit9.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (9 screenshots)

> [!TIP]
> **Visual UX Review:** Across 9 product and 9 documentation screenshots, Work Permit delivers a crisp, high-utility industrial safety interface featuring visual color-swatch badges for hazard types, star-rating indicators for contractor safety records, clickable auto-numbered permit links, and dual color-synced pie charts in Work Permit Report.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Permit Types | `work-permit1.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit1.webp) |
| 2 | Manage Contractors | `work-permit2.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit2.webp) |
| 3 | Work Permits | `work-permit3.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit3.webp) |
| 4 | Work Permits | `work-permit4.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit4.webp) |
| 5 | Work Permits | `work-permit5.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit5.webp) |
| 6 | Work Permits | `work-permit6.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit6.webp) |
| 7 | Work Permits | `work-permit7.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit7.webp) |
| 8 | Work Permit Report | `work-permit8.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit8.webp) |
| 9 | Work Permit Report | `work-permit9.webp` | Work Permit | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/work-permit/work-permit9.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 21 July 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.2** (March 19th 2026) [Updated]: Add-on : Work Permit Center Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Work Permit Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Mandatory Quantitative Gas-Test Readings & LOTO Isolation Certificates

Transform the simple Yes/No `Isolation Required` and `Gas Test Required` dropdowns into mandatory sub-checklists requiring numeric gas detector readings (O2%, LEL%, H2S, CO ppm with timestamp and tester signature) and verified Lockout/Tagout (LOTO) lock serial numbers before a Critical/High permit can move to Approved or Active.

### 6.2 [Workflow & Automation] Auto-Block Expired Contractor Licenses & SIMOPS Spatial Conflict Warnings

Automatically block Active permit issuance for any Contractor whose `License Expiry Date` has passed, auto-expire Active permits exceeding `Validity Period Days`, and trigger Simultaneous Operations (SIMOPS) conflict alerts when incompatible high-risk permits (e.g., Hot Work + Flammable Isolation) overlap on the same Building and Floor Level.

### 6.3 [Master HRMS Integration] Verify Employee EHS Safety Certifications & Shift Handover Sign-Offs in HRMS

Deepen the existing HRM dependency by cross-checking Supervisor and Approver Employee IDs against Master HRMS Training & Certification records (e.g., Confined Space, Working at Height, H2S valid dates) and enforcing formal shift-change handover signatures when work spans multiple HRM shifts.

### 6.4 [UX & UI] Interactive Plant Floor-Map Permit Board & Mobile QR Field Verification

Plot Active Critical/High permits directly onto uploaded Building/Floor blueprints for visual control-room oversight, and print a QR code on every permit PDF so site patrol officers can scan it on mobile to verify live Active/Suspended/Expired status.

### 6.5 [Architecture & API] Emergency Stop-Work Broadcast API & Incident/Near-Miss Auto-Linkage

Provide a one-click Emergency Suspend-All-Permits trigger for a Building/Zone (notifying all active Supervisors and Contractors via SMS/push) and link permit numbers directly to EHS incident investigations and contractor Safety Rating auto-recalculation.
