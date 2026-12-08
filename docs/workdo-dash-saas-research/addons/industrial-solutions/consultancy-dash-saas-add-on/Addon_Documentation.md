# Consultancy — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/consultancy-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Consultancy – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage consultancy services and client operations in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/consultancy-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Consultancy |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1212 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | Account, System Setup |
| **Detected UI Actions** | Create, Edit, Delete, Filter, View, Assign, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup by defining required evidence artifacts in Document Types and configuring offerings in Consultancy Services (Service Charge, Estimated Days, Status, and linked Document Types toggled as mandatory via Is Required). Pre-sales intake captures prospective clients in Consultancy Enquiries mapped to their Interested Service and open/addressed status. Once converted, admins onboard eligible Client-role users in Manage Customers (assigning Customer Codes) and launch a two-step case in Manage Applications: Step 1 auto-generates the Application ID and selects Customer and Service, while Step 2 dynamically displays mandatory red-asterisk Upload Document slots for that service. New applications enter Pending status so managers can click Assign to allocate a consultant agent, while finance reviewers process associated transactions in Consultancy Payments using Approve (Cleared) or Reject (Cancelled).

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Document Types & Consultancy Services"] --> B["Capture Prospective Client Enquiry"]
  B --> C["Register Client-Role User in Manage Customers"]
  C --> D["Create Application Step 1 (Auto ID & Service)"]
  D --> E["Step 2: Upload Mandatory Service Documents"]
  E --> F["Assign Consultant Agent (Status: Pending)"]
  F --> G["Review Application Payment (Approve / Reject)"]
  G --> H["Clear Payment & Complete Consultancy Case"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Service-Driven Dynamic Document Checklist | Admin or Staff selects a Consultancy Service in Step 1 of Manage Applications and advances to Step 2 | Queries the Service-to-Document-Type mappings configured in System Setup, evaluating Is Required flags for each document | Dynamically renders exact Upload Documents slots for that service, marking mandatory uploads with red asterisks and blocking submission if omitted |
| Client-Role Eligibility Filtering | Admin opens Manage Customers Create modal and expands the User dropdown | Filters workspace users to include strictly users possessing the Client role who do not already have a Consultancy Customer profile | Prevents duplicate customer profiles and generates a unique Customer Code upon submission |
| Application Creation & Agent Assignment | Staff submits the 2-step Application form and later executes the Assign action | Mints an auto-generated Application ID, persists uploaded files with Pending status, and binds the selected agent to the case | Displays the case in Manage Applications with Application ID, Customer, Service, Application Date, Pending status, and assigned agent ownership |
| Payment Clearance or Cancellation | Finance reviewer clicks Approve or Reject on an application payment row in Consultancy Payments | Transitions Payment Status to Cleared or Cancelled and updates contextual row action availability | Renders Cleared or Cancelled status badge and dynamically toggles View / action visibility for finalized payment records |
| Referential Integrity Guard on Master Setup | Admin views or edits Document Types or Consultancy Services already linked to active cases | Tracks active relationships between Document Types, Services, and submitted Applications | Warns administrators against deleting referenced document types or in-use services to avoid breaking active checklists |


### Documented Data Table Schemas
- **Columns:** Name and Action, providing a quick overview of every document type available in the system
- **Columns:** Service Name, Service Charge, Estimated Days, Status, Documents, and Action
- **Columns:** Avatar, Customer Code, Name, Email, Mobile, Gender, and Actions
- **Columns:** Application ID, Customer, Service, Application Date, Status, and Actions
- **Columns:** Application, Payment Date, Amount, Payment Status, and Actions
- **Columns:** Name, Email, Mobile No, Interested Service, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Consultancy Add-On is a comprehensive platform that streamlines the management of consultancy services, customers, applications, payments, and enquiries. It centralizes key operational processes, organizes essential data, and ensures smooth coordination between clients and service providers, enhancing overall efficiency and record-keeping for consultancy-focused businesses.

### How to Install the Add-On?

To Set Up the Consultancy Add-On you can follow this link: Setup Add-On.

### How to Use the Consultancy Add-On?


#### System Setup

- The System Setup section allows administrators to configure foundational data used across the system. It currently includes Document Types and Consultancy Services, both of which are referenced when managing client services and document requirements throughout the platform.

##### Document Types

- To add a new document type, click the “Create” button on the Document Types page. In the form that opens, enter the Name of the document type in the provided field.
- The Document Types list displays all configured types in a table with columns for Name and Action, providing a quick overview of every document type available in the system.
- Available Actions: Use Edit to update or modify an existing document type, and Delete to permanently remove it from the system. Note that document types actively referenced by Consultancy Services should be managed carefully, as changes may affect existing service records that depend on them.

- **UI Screenshot:** `consultancy-dash1.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash1.webp))

##### Consultancy Services

- To add a new consultancy service, click the “Create” button on the Consultancy Services page. In the form that opens, enter the Service Name and Service Charge, along with the Estimated Days required to complete the service. Use the Status toggle to set the service as active or inactive upon creation.
- Document Types section, select the required document types for the service by choosing from the dropdown under each item. Check the Is Required checkbox to mark a document as mandatory. Additional document types can be added by clicking the ” Add Document Type” button.
- The Consultancy Services list displays all configured services in a table with columns for Service Name, Service Charge, Estimated Days, Status, Documents, and Action.
- Available Actions: Use Edit to update or modify an existing consultancy service, and Delete to permanently remove it from the system. Note that services currently in use should be managed carefully, as modifications to service charges, document requirements, or status may impact ongoing client engagements that reference them.

- **UI Screenshot:** `consultancy-dash2.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash2.webp))

#### Manage Customers

- To register a new customer, click the “Create” button on the Manage Customers page. Start by selecting a User from the dropdown, note that only users with the Client role who are not already assigned to another customer will appear in this list. Enter the customer’s full Name, Email, and Mobile number.
- Select the Date of Birth using the calendar picker, choose the appropriate Gender using the radio buttons (Male or Female), and enter the customer’s Address in the provided text area.
- The Manage Customers list displays all registered customers in a table with columns for Avatar, Customer Code, Name, Email, Mobile, Gender, and Actions.
- Use the search bar to quickly locate a specific customer by name or other details. Apply filters using the Gender dropdown (Filter by Gender) to narrow down results. Click Apply to activate the filter or Clear to reset it. Toggle between list view and grid view using the view buttons at the top right
- Available Actions: Use View to see full customer details, Edit to update or modify customer information, and Delete to permanently remove the customer from the system.

- **UI Screenshot:** `consultancy-dash3.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash3.webp))

#### Manage Applications

- To create a new application, click the “Create” button on the Manage Applications page. The creation process is divided into two steps.
- In the first step, the Application ID is auto-generated by the system. Select the Customer from the dropdown (come from the customer section), choose the Service to be applied for, and set the Application Date using the calendar picker. Optionally, enter any Remarks in the provided text area. Click Next to proceed to the second step.
- In the second step, under the Upload Documents section, the required documents for the selected service will be displayed. Documents marked with a red asterisk are mandatory. For each document, click the Browse button to locate and upload the appropriate file from your device. Once all required documents are uploaded, click Create to submit the application, Previous to go back and make changes, or Cancel to discard the entry entirely.
- Once the application is created, its status is set to Pending. At this stage, use the Assign action to assign an agent to the application by selecting the agent from the dropdown (which is populated from the user management) or description. Once an agent is assigned, the application status moves to Processing. While the application is in Processing, use the Process Payment action to record a payment by filling in the Payment Date, Bank Account, and optional Notes, then click Add Payment to confirm. The Manage Applications list displays all recorded applications in a table with columns for Application ID, Customer, Service, Application Date, Status, and Actions.
- Use the search bar to quickly locate a specific application by keyword. Apply filters using the Customer, Service, and Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them. Toggle between list view and grid view using the view buttons.
- In the action column, use View to see the full application details, Edit to update or modify the application, and Delete to permanently remove it from the system.

- **UI Screenshot:** `consultancy-dash4.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash4.webp))

#### Consultancy Payments

- The Manage Consultancy Payments page displays all payment records associated with consultancy applications in a table with columns for Application, Payment Date, Amount, Payment Status, and Actions.
- The Payment Status column provides a visual showing the current state of each payment, such as Cleared or Cancelled.
- Use the search bar to quickly locate a specific payment record. Apply filters using the Application and Payment Status dropdowns to narrow down results. Click Apply to activate the filters or Clear to reset them.
- Available actions: use the Approve button to confirm and clear a payment or the Reject button to cancel it. Use View to see the full payment details. Note that the View button becomes available after an approve or reject action has been taken and can be used to see the full payment details.

- **UI Screenshot:** `consultancy-dash5.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash5.webp))

#### Consultancy Enquiries

- To create a new consultancy enquiry, click the “Create” button on the Manage Consultancy Enquiries page. In the form that opens, enter the Name and Email of the enquirer. Enter the Mobile No.
- Select the Interested Service from the dropdown system (comes from the system setup under the consultancy services section). Optionally, enter the Address in the provided text area and add a Description.
- The Manage Consultancy Enquiries list displays all recorded enquiries in a table with columns for Name, Email, Mobile No, Interested Service, Status, and Actions. The Status column provides a visual showing the current state of each enquiry, such as Open or Closed.
- Use the search bar to quickly locate a specific enquiry. Apply filters using the Status dropdown (Filter by Status) to narrow down results. Click Apply to activate the filter or Clear to reset it.
- With the help of the Actions column, use View to see the full enquiry details, Edit to update or modify the enquiry, and Delete to permanently remove it from the system.

- **UI Screenshot:** `consultancy-dash6.webp` — consultancy management ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Spanning 7 product screenshots and 6 documentation images, Consultancy is a focused, uncluttered operational workspace without a heavy storefront CMS—consisting of 2 System Setup masters and 4 clean operational tables (Customers, Applications, Payments, Enquiries). The standout UI interaction is the two-step Application creation wizard that dynamically loads mandatory red-asterisk file uploaders based on the selected service, complemented by Avatar/Customer Code columns and Apply/Clear filter controls.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Document Types | `consultancy-dash1.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash1.webp) |
| 2 | Consultancy Services | `consultancy-dash2.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash2.webp) |
| 3 | Manage Customers | `consultancy-dash3.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash3.webp) |
| 4 | Manage Applications | `consultancy-dash4.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash4.webp) |
| 5 | Consultancy Payments | `consultancy-dash5.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash5.webp) |
| 6 | Consultancy Enquiries | `consultancy-dash6.webp` | consultancy management | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/consultancy-dash/consultancy-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 August 2025 | **Last Update:** 02 July 2026
- **Tracked Releases in Master Changelog:** 2
- **v7.1** (March 3rd 2026) [Updated]: Add-on : Consultancy Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Consultancy Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] One-Click Enquiry-to-Customer-and-Application Conversion + SLA Timers

Enquiries currently sit disconnected from Customers and Applications, requiring manual re-entry, and Estimated Days configured on Consultancy Services is displayed statically rather than enforced. Add a Convert to Application button on addressed enquiries and automatic SLA countdown timers/overdue alerts computed from Application Date + Estimated Days.

### 6.2 [UX & UI] Self-Service Client Document Portal & Per-Document Verification States

Clients currently rely on staff to upload documents during application creation with no per-document approval loop. Expose a Client Portal upload view where applicants upload pending files and consultants approve or request re-upload per document with rejection notes.

### 6.3 [Architecture & API] Configurable Multi-Stage Case Pipelines & Partial Milestone Billing

Applications rely on simple Pending status updates while Consultancy Payments assume single clearance transactions. Support service-specific custom milestone stages (e.g., Document Review -> Embassy Filing -> Interview -> Approved) tied to installment invoices in Dash SaaS Accounting.

### 6.4 [Security & Compliance] Encrypted Identity Document Vault & Expiry/Retention Policies

Consultancy uploads typically contain passports, tax filings, and bank statements. Store uploaded files in private encrypted object storage served exclusively via short-lived signed URLs, log every document download, and add automatic post-closure data retention purges.

### 6.5 [Master HRMS Integration] Consultant Workload Balancing & Case Commission Attribution

Integrate the Assign Agent dropdown with Master HRMS employee departments, active leave status (avoiding assignment to out-of-office consultants), active caseload caps, and automatic consultant commission calculations upon Cleared payment.
