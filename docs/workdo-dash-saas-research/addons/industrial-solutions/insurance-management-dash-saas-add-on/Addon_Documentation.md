# Insurance Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/insurance-management-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Insurance Management – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to manage insurance policies, claims, and records in Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/insurance-management-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=InsuranceManagement |
| **Documented Sections** | 19 |
| **Documentation Word Count** | 3008 words |
| **Embedded Workflow Screenshots** | 17 images |
| **Cross-Module References** | Accounting, Account, Invoice, System Setup, Workflow |
| **Detected UI Actions** | Create, Edit, Delete, View, Reject, Assign |

---

## 2. End-to-End Functional Flow Explanation

Brokers configure System Setup (Compliance Types, Issue Types) and build the Policy catalog under Policy Types and Policies (setting term bounds, tax rates, and Fixed/Percentage commissions). Agents then issue client Insurance records linking Client and Agent users, triggering optional Underwriting Requests, Risk Assessments, and Reinsurance Agreements defining reinsurer risk/premium splits. Policy installments convert automatically into Premium Invoices where finance records collections against bank accounts; if an insured event occurs, eligible policies expose a Claim Insurance action flowing through Insurance Claim Management (with bank payout settlement), parallel Reinsurance Claims for carrier reimbursement, and Fraud Detection alerts investigated by assigned staff. Throughout policy tenure, Compliance Records, expiring Regulatory Documents, Customer Support cases, and budgeted Marketing Campaigns keep operations audit-ready.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Setup Compliance/Issue Types, Policy Types & Commission/Tax Policies"] --> B["Assess Risk, Complete Underwriting & Issue Client Policy"]
  B --> C["Attach Reinsurance Agreements & Regulatory Compliance Docs"]
  B --> D["Convert Policy Installments to Invoices & Collect Bank Payments"]
  B --> E["Trigger Claim Insurance & Screen via Fraud Detection"]
  E --> F["Settle Client Claim Payout & Submit Reinsurance Reimbursement"]
  B --> G["Manage Support Cases, Campaigns & Dashboard Expiry Calendar"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Policy Creation & Tax/Commission Binding | Product admin creates a Policy specifying Policy Type, Min/Max Duration, Fixed/Percentage Commission, and ProductService Tax | Validates duration bounds, links core tax definitions, and registers the policy template for client issuance | Displays the policy in Policy Management and makes it selectable under dependent Policy Type -> Policy dropdowns when issuing client Insurance |
| Installment-to-Invoice Payment Processing | Accountant opens a converted installment Invoice, clicks Add Payment, selects date and Bank Account, and submits | Links the receipt to the Accounting module bank account, updates Paid/Unpaid invoice status, and reflects settlement on the parent Insurance record | Transitions invoice status to Paid and updates the Insurance Dashboard calendar and recent invoice feeds |
| Conditional Claim Eligibility & Settlement | Adjuster opens Insurance Details via clickable ID, clicks eligible Claim Insurance button, and later records claim payout via Add Payment | Verifies active policy Claim Status eligibility, generates a Claim ID tied to client/agent/policy/installment snapshots, and posts editable settlement payout against a selected bank account | Creates the claim in Insurance Claim Management, updates Claim & Payment Status, and enables linked Reinsurance Claim reimbursement tracking |
| Underwriting, Compliance & Fraud Escalation | Underwriter submits an Approved/Rejected decision, Compliance Officer uploads expiring Regulatory Documents, or Staff logs a Fraud Detection alert | Persists risk levels (High/Medium/Low), validity states (Valid/Expired), and investigation lifecycle (Open -> Investigated -> Resolved) | Updates governance tables with assigned staff accountability and exposes alert/expiry tracking across active policies |


### Documented Data Table Schemas
- **Columns:** Insurance ID, Client, Policy, Status, and Date
- **Columns:** Invoice ID, Client, Amount, Status, and Date
- **Columns:** No, Policy Type Name, and Policy Type Code
- **Columns:** No, Policy Name, Policy Type, Amount, and Duration
- **Columns:** ID, Client Name, Policy Type, Policy Name, Agent Name, Duration, Expiry Date, Insurance Status, and Claim Status
- **Columns:** Invoice ID, Customer, displaying the client name, Invoice Create Date, Amount, and Status, which can be Paid or Unpaid
- **Columns:** No, Claim ID, Insurance ID, Client Name, Amount, Action Date, Status, and Payment Status
- **Columns:** No, Policy, Risk Level, Assessment Date, and Description
- **Columns:** No, Agreement No, Policy, Reinsurer Name, Agreement Date, Coverage Percentage, Premium Share, and Status
- **Columns:** No, Claim, Agreement, Claim Amount, Reimbursement Amount, Claim Status, and Claim Date
- **Columns:** No, Policy, Customer Name, Underwriter Name, Assessment Date, Risk Level, Decision, and Notes
- **Columns:** No, Policy, Compliance Type, Document, Status, Assessment Date, and Notes
- **Columns:** No, Document Name, Document Type, Upload Date, Expiry Date, and Status
- **Columns:** No, Customer, Policy, Issue Type, Assign To, Created Date, Resolved Date, Status, and Description
- **Columns:** No, Campaign Name, Start Date, End Date, Target Audience, Budget, and Status


### Documented Lifecycle & Status Transitions
- Status from the available options: Active or Expired to indicate the current state of the agreement
- Status from the available options: Pending or Settled to indicate the current processing state
- Status from the available options: Completed or Pending to indicate the current state of compliance
- Status from the available options: Valid or Expired to indicate the current validity of the document
- Status from the available options: Open, Closed, or In Progress to indicate the current state of the support cas
- Status from the available options: Active, Complete, or Cancelled to indicate the current state of the marketing
- Status from Open, Investigated, or Resolved options to indicate the current state of the fraud investigation

---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Insurance Management software is a comprehensive platform designed to help insurance companies, agents, and brokers manage their entire insurance operations efficiently. This system provides complete control over insurance policies, client management, claims processing, risk assessment, regulatory compliance, and financial tracking. The software supports policy creation and management, client and agent coordination, premium calculations, claim processing, invoice generation, risk evaluation, reinsurance agreements, underwriting requests, compliance monitoring, regulatory document management, customer support, marketing campaigns, and fraud detection. Whether you’re managing a small insurance agency or a large insurance corporation, this software provides all the tools needed to streamline operations, track policies and claims, manage client relationships, ensure regulatory compliance, assess risks, process payments, and maintain detailed records of all insurance activities while providing comprehensive reporting and analytics capabilities.

### How to Install the Add-On?

To Set Up the Insurance Management Add-On, you can follow this link: Setup Add-On.

### How To Use the Insurance Management Add-On?


#### Insurance Management Dashboard

- The dashboard provides a comprehensive overview of your insurance operations with several key metrics, recent activity tables, and analytical charts.
- Four main cards display important statistics: Total Policies showing the total number of insurance policies in your system, Approved Policies displaying the number of policies that have been reviewed and approved, Total Invoices showing the total number of invoices generated, and Insurance Claims indicating the number of claims that have been filed or are being processed.
- The dashboard includes an Insurance Calendar that displays important dates for both invoices and policies. You can navigate through different time periods using the arrow buttons and “Today” button, and switch between Month, Week, and Day views. Invoice entries appear on the calendar with orange labels showing the invoice number, while policy-related dates are also marked, making it easy to track upcoming renewals, payments, and policy deadlines at a glance.
- The dashboard features an Insurance Overview pie chart that visualizes the distribution of insurance policies across different statuses: Approved shown in green, Draft shown in yellow, and Renewed shown in blue. The chart displays the count for each status, helping you quickly understand the current state of your insurance portfolio.
- An Invoice Overview pie chart shows the breakdown of invoice payment statuses. The chart prominently displays Unpaid invoices shown in red with the count, providing immediate insight into outstanding payments and billing performance.
- The dashboard includes a Recent Insurance Policy table that displays the latest insurance policies with columns for Insurance ID, Client, Policy, Status, and Date. The status is color-coded with green for Approved, yellow for Draft, and teal for Renewed, providing quick access to the most recent policy activities and their current states.
- A Recent Invoices table shows recent invoices with columns for Invoice ID, Client, Amount, Status, and Date. The status is displayed with a red Unpaid label for outstanding invoices, helping you monitor financial transactions and identify payments that need attention.

- **UI Screenshot:** `insurance-management-dash1.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash1.webp))

#### System Setup

- The System Setup section contains two foundational configuration menus that must be established before using other parts of the insurance management system. These setup menus provide the basic data categories and types that will be used throughout the system.
- To create a new Compliance Type, click the “Create” button at the top of the Compliance Type page. Enter the Compliance Type Name that will be used to categorize different types of regulatory compliance requirements throughout the system.
- The list page shows all compliance types in a table with the Compliance Type column. Available actions include Edit to modify existing compliance types and Delete to remove compliance types that are no longer needed.
- To add a new Issue Type, click the “Create” button on the issue type page. Enter the Issue Type Name that represents different categories of customer support issues or problems. The list page displays all issue types in the Issue Type column. You can edit existing issue types or delete issue types that are no longer applicable.

- **UI Screenshot:** `insurance-management-dash2.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash2.webp))

- **UI Screenshot:** `insurance-management-dash3.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash3.webp))

#### Policy Type Management

- To create a new policy type, click the “Create” button at the top of the policy type page. Enter the Policy Type Name to identify the specific category of insurance policy you want to define. Fill in the Policy Type Code, which serves as a unique identifier or reference code for this policy type.
- The list page shows all policy types with columns for No, Policy Type Name, and Policy Type Code. Available actions include Edit to modify policy type information and Delete to remove policy types from the system.

- **UI Screenshot:** `insurance-management-dash4.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash4.webp))

#### Policy Management

- To add a new policy, click the “Create” button on the policies page. Enter the Policy Name to identify the specific insurance policy. Select the Policy Type from the dropdown menu, which connects to the Policy Type menu to categorize the policy properly. Choose the Duration from the available options: Monthly or Yearly to specify the policy term frequency.
- Set the Minimum Duration and Maximum Duration to define the policy term limits. Enter the Policy Amount that represents the coverage value or premium amount.
- Select the Commission Type from Fixed or Percentage options and enter the Commission value accordingly. Choose the Tax from the dropdown connecting to the ProductService Setup for tax calculations. Fill in the Claim Percentage that defines the claim settlement ratio and add a Description with detailed policy information.
- The list page displays all policies with columns for No, Policy Name, Policy Type, Amount, and Duration. Available actions include View to see complete policy details, Edit to modify policy information, and Delete to remove policies from the system.

- **UI Screenshot:** `insurance-management-dash5.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash5.webp))

#### Insurance Management

- To create a new insurance record, click the “Create” button at the top of the insurance page. Select the Client from users where the user type is Client to assign the insurance to a specific customer.
- Choose the Policy Type from the dropdown connecting to the Policy Type menu and select the Policy from the dropdown connecting to the Policies menu. Select the Agent from users where the user type is Staff to assign an agent to this insurance. Enter the Duration for the insurance coverage period.
- The list page shows all insurance records with columns for ID, Client Name, Policy Type, Policy Name, Agent Name, Duration, Expiry Date, Insurance Status, and Claim Status.
- When you click on the ID, it opens the Insurance Details page, and if the Claim Status indicates that you are eligible to apply, you can click the Claim Insurance button. This will open a form where you can enter your Claim Reason and submit the claim for processing.
- Available actions include Accept to approve the insurance application, Reject to decline the application, Show to open the Insurance Details page which contains Client Info, Agent Info, Policy Info, Insurance Policy Info, and Instalment Information, where you can convert instalments into invoices or view existing invoices. Edit to modify insurance details, and Delete to remove insurance records from the system.

- **UI Screenshot:** `insurance-management-dash6.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash6.webp))

#### Invoice Management

- The Invoice menu displays all instalment invoices that have been converted from instalments into invoice format. This section automatically manages billing for insurance premiums and payments.
- The list page shows all invoices with columns for Invoice ID, Customer, displaying the client name, Invoice Create Date, Amount, and Status, which can be Paid or Unpaid. Clicking on the Invoice ID opens the Invoice Details page, where you can review the invoice and add a payment if the status is Unpaid.
- Available actions include Delete to remove invoices from the system, Show to view the Invoice Details page, where you can review the invoice and add a payment if the status is Unpaid.
- When you click on Add Payment, a payment pop-up opens. In this pop-up, you can view the amount, select the payment date, and choose a bank account from the dropdown, which connects with the Accounting Add-On. You must also fill in the Reference field, optionally add a description, and upload the Payment Receipt. Then, click the Create button to add the payment.

- **UI Screenshot:** `insurance-management-dash7.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash7.webp))

#### Insurance Claim Management

- The Insurance Claim menu displays all insurance policies for which claims have been applied. This section manages the entire claims processing workflow from submission to resolution.
- The list page shows all insurance claims with columns for No, Claim ID, Insurance ID, Client Name, Amount, Action Date, Status, and Payment Status.
- Clicking on the Insurance ID opens the Insurance Details page, where you can view Client Info, Agent Info, Policy Info, Insurance Policy Info, and Instalment Information. From this page, you can convert installments into invoices or view existing invoices. This page also includes Claim Information, and if the claim has been approved, you will have the option to add claim payment for the respective insurance.
- When you click on Add Payment, a payment pop-up opens. In this pop-up, you can edit the prefilled amount, select the payment date, and choose a bank account from the dropdown, which connects with the Accounting Add-On. You must also fill in the Reference field, optionally add a description, and upload the Payment Receipt. Then, click the Create button to add the payment.
- Available actions include Accept to approve the claim, Reject to decline the claim, and Show to open a detailed page that contains Client Info, Agent Info, Policy Info, Insurance Policy Info, and Instalment Information, where you can convert instalments into invoices or view existing invoices. This page also includes Claim Information, and if the claim has been approved, you will have the option to add claim payment for the respective insurance.

- **UI Screenshot:** `insurance-management-dash8.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash8.webp))

#### Risk Assessment Management

- To create a new risk assessment, click the “Create” button at the top of the risk assessment page. Select the Policy from the dropdown menu that connects to the Policies menu to specify which policy is being assessed.
- Choose the Risk Level from the available options: High, Low, or Medium to categorize the risk level. Set the Assessment Date when the risk evaluation was conducted and add a Description that provides detailed information about the risk factors and assessment findings.
- The list page displays all risk assessments with columns for No, Policy, Risk Level, Assessment Date, and Description.
- Available actions include Edit to modify risk assessment details and Delete to remove risk assessments from the system.

- **UI Screenshot:** `insurance-management-dash9.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash9.webp))

#### Reinsurance Agreement Management

- To add a new reinsurance agreement, click the “Create” button on the reinsurance agreement page. Select the Policy from the dropdown menu that connects to the Policies menu to specify which policy is covered by the reinsurance agreement.
- Enter the Reinsurer Name that identifies the reinsurance company. Set the Agreement Date when the reinsurance agreement was established.
- Fill in the Coverage Percentage in percentage format to specify what portion of the risk is covered by the reinsurer.
- Enter the Premium Share in percentage format to indicate the reinsurer’s share of the premium. Select the Status from the available options: Active or Expired to indicate the current state of the agreement.
- The list page shows all reinsurance agreements with columns for No, Agreement No, Policy, Reinsurer Name, Agreement Date, Coverage Percentage, Premium Share, and Status. Available actions include Edit to modify agreement details and Delete to remove agreements from the system.

- **UI Screenshot:** `insurance-management-dash10.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash10.webp))

#### Reinsurance Claim Management

- To create a new reinsurance claim, click the “Create” button at the top of the reinsurance claim page. Select the Claim from the dropdown menu that connects to the Insurance Claim menu to link the reinsurance claim to an existing insurance claim. Choose the Agreement from the dropdown connecting to the Reinsurance Agreement menu to specify which reinsurance agreement applies.
- Enter the Claim Amount representing the total claim value and fill in the Reimbursement Amount showing how much the reinsurer will pay. Select the Claim Status from the available options: Pending or Settled to indicate the current processing state. Set the Claim Date when the reinsurance claim was filed.
- The list page displays all reinsurance claims with columns for No, Claim, Agreement, Claim Amount, Reimbursement Amount, Claim Status, and Claim Date. Available actions include Edit to modify reinsurance claim information and Delete to remove reinsurance claims from the system.

- **UI Screenshot:** `insurance-management-dash11.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash11.webp))

#### Underwriting Request Management

- To create a new underwriting request, click the “Create” button at the top of the underwriting request page. Select the Policy from the dropdown menu that connects to the Policies menu to specify which policy requires an underwriting assessment. Choose the Customer from users where the user type is Client to identify the applicant requiring underwriting evaluation.
- Enter the Underwriter’s Name who will be responsible for conducting the assessment. Set the Assessment Date when the underwriting evaluation was performed.
- Select the Risk Level from the available options: High, Medium, or Low to categorize the risk assessment outcome. Choose the Decision from Approved or Rejected options to indicate the underwriting conclusion. Add Notes that provide detailed information about the underwriting process, findings, and decision rationale.
- The list page displays all underwriting requests with columns for No, Policy, Customer Name, Underwriter Name, Assessment Date, Risk Level, Decision, and Notes.
- Available actions include Edit to modify underwriting request details and Delete to remove underwriting requests from the system.

- **UI Screenshot:** `insurance-management-dash12.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash12.webp))

#### Compliance Record Management

- To add a new compliance record, click the “Create” button on the compliance record page. Select the Policy from the dropdown menu that connects to the Policies menu to specify which policy the compliance record applies to.
- Choose the Compliance Type from the dropdown connecting to the Compliance Type menu from System Setup to categorize the compliance requirement properly.
- Upload the Document that contains the compliance-related information or evidence. Select the Compliance Status from the available options: Completed or Pending to indicate the current state of compliance. Set the Assessment Date when the compliance evaluation was conducted.
- Add Notes that provide additional details about the compliance requirements, findings, or follow-up actions needed.
- The list page shows all compliance records with columns for No, Policy, Compliance Type, Document, Status, Assessment Date, and Notes.
- Available actions include Edit to modify compliance record details and Delete to remove compliance records from the system.

- **UI Screenshot:** `insurance-management-dash13.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash13.webp))

#### Regulatory Document Management

- To create a new regulatory document, click the “Create” button at the top of the regulatory document page. Enter the Document Name to identify the specific regulatory document. Fill in the Document Type that categorizes the kind of regulatory documentation being managed. Set the Upload Date when the document was added to the system.
- Enter the Expiry Date to track when the document will expire and need renewal or updating. Select the Status from the available options: Valid or Expired to indicate the current validity of the document.
- The list page displays all regulatory documents with columns for No, Document Name, Document Type, Upload Date, Expiry Date, and Status. Available actions include Edit to modify document details and Delete to remove documents from the system.

- **UI Screenshot:** `insurance-management-dash14.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash14.webp))

#### Customer Support Management

- To add a new customer support case, click the “Create” button on the customer support page. Select the Policy from the dropdown menu that connects to the Policies menu to link the support request to a specific policy. Choose the Customer from users where the user type is Client to identify who is requesting support.
- Select the Issue Type from the dropdown connecting to the Issue Type menu from System Setup to categorize the support request properly. Choose the Status from the available options: Open, Closed, or In Progress to indicate the current state of the support case. Select Assign To from users where the user type is Staff to designate which team member will handle the support request.
- Set the Created Date when the support case was opened and enter the Resolved Date when the issue was resolved, if applicable. Add a Description that provides detailed information about the customer’s issue, problem description, and any relevant context or background information.
- The list page shows all customer support cases with columns for No, Customer, Policy, Issue Type, Assign To, Created Date, Resolved Date, Status, and Description. Available actions include Edit to modify support case details and Delete to remove support cases from the system.

- **UI Screenshot:** `insurance-management-dash15.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash15.webp))

#### Marketing Campaign Management

- To create a new marketing campaign, click the “Create” button at the top of the marketing campaigns page. Enter the Campaign Name to identify the specific marketing initiative. Set the Start Date when the campaign will begin and the End Date when it will conclude.
- Fill in the Target Audience information that describes who the campaign is designed to reach. Enter the Budget allocated for the campaign activities and expenses. Select the Status from the available options: Active, Complete, or Cancelled to indicate the current state of the marketing campaign.
- The list page displays all marketing campaigns with columns for No, Campaign Name, Start Date, End Date, Target Audience, Budget, and Status. Available actions include Edit to modify campaign details and Delete to remove campaigns from the system.

- **UI Screenshot:** `insurance-management-dash16.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash16.webp))

#### Fraud Detection Management

- To create a new fraud detection record, click the “Create” button at the top of the fraud detection page. Select the Policy from the dropdown menu that connects to the Policies menu to specify which policy is associated with the potential fraud case. Choose the Claim from the dropdown connecting to the Insurance Claim menu to link the fraud alert to a specific insurance claim.
- Set the Alert Date when the fraud detection system flagged the potential issue or when the suspicious activity was identified. Select the Alert Level from the available options: High, Low, or Medium to categorize the severity and priority of the fraud alert. Choose the Status from Open, Investigated, or Resolved options to indicate the current state of the fraud investigation.
- Select Resolved By from users where the user type is Staff to identify which team member handled the fraud investigation if the case has been resolved. Enter the Resolution Date when the fraud case was closed or resolved. Add a Description that provides detailed information about the suspicious activity, investigation findings, evidence collected, and resolution details.
- The list page displays all fraud detection records with columns for No, Claim ID, Policy Name, Alert Date, Alert Level, Status, Resolved By, Resolution Date, and Description. Available actions include Edit to modify fraud detection details and Delete to remove fraud detection records from the system.

- **UI Screenshot:** `insurance-management-dash17.webp` — Insurance Management System ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash17.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (17 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 23 product screenshots and 17 documentation visuals (updated in v8.6 with RTL and responsive layouts), the module is one of the deepest financial ERPs in the catalog. Its UI centers on an Insurance Dashboard with color-coded Approved/Draft pie analytics and an invoice/policy calendar, backed by 15 structured tabular workspaces sharing consistent modal forms, bank-linked payment pop-ups, and clickable Insurance ID drill-downs.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Insurance Management Dashboard | `insurance-management-dash1.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash1.webp) |
| 2 | System Setup | `insurance-management-dash2.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash2.webp) |
| 3 | System Setup | `insurance-management-dash3.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash3.webp) |
| 4 | Policy Type Management | `insurance-management-dash4.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash4.webp) |
| 5 | Policy Management | `insurance-management-dash5.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash5.webp) |
| 6 | Insurance Management | `insurance-management-dash6.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash6.webp) |
| 7 | Invoice Management | `insurance-management-dash7.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash7.webp) |
| 8 | Insurance Claim Management | `insurance-management-dash8.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash8.webp) |
| 9 | Risk Assessment Management | `insurance-management-dash9.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash9.webp) |
| 10 | Reinsurance Agreement Management | `insurance-management-dash10.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash10.webp) |
| 11 | Reinsurance Claim Management | `insurance-management-dash11.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash11.webp) |
| 12 | Underwriting Request Management | `insurance-management-dash12.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash12.webp) |
| 13 | Compliance Record Management | `insurance-management-dash13.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash13.webp) |
| 14 | Regulatory Document Management | `insurance-management-dash14.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash14.webp) |
| 15 | Customer Support Management | `insurance-management-dash15.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash15.webp) |
| 16 | Marketing Campaign Management | `insurance-management-dash16.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash16.webp) |
| 17 | Fraud Detection Management | `insurance-management-dash17.webp` | Insurance Management System | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/insurance-management-dash/insurance-management-dash17.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 March 2024 | **Last Update:** 05 November 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.6** (November 5th 2026) [Updated]: Improved responsive UI & RTL in Insurance Management Add-on : Insurance Management Updated
- **v6.5** (July 14th 2025) [Updated]: Add-on : Insurance Management Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Insurance Management Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Enforce Underwriting & Fraud-Hold Gates on Policy Issuance and Claim Payouts

Connect Underwriting Decisions and Fraud Detection statuses programmatically so a Rejected underwriting request blocks policy approval and an Open High-level Fraud Alert freezes Claim Add Payment until marked Resolved.

### 6.2 [Architecture & API] Automated Reinsurance Recovery Math & Policy Renewal Quotation Engine

Automatically calculate Reinsurance Claim Reimbursement Amounts using the active Reinsurance Agreement Coverage Percentage (preventing manual entry errors), and trigger automated 60/30-day renewal notices before policy Expiry Date.

### 6.3 [Security & Compliance] Immutable Claim/Invoice Ledger, KYC Vault & Automated Regulatory Expiry Alerts

Disable hard Delete on issued Invoices and settled Claims in favor of void/reversal audit records, encrypt uploaded compliance documents, and emit escalation alerts ahead of Regulatory Document Expiry Dates.

### 6.4 [Master HRMS Integration] Licensed Broker/Agent Credential Tracking & Policy Commission Payroll Feed

Bind Agent-role users, Underwriters, and Fraud Investigators to Master HRMS profiles so expiring insurance broker licenses restrict policy binding and earned Fixed/Percentage policy commissions flow automatically into payroll.

### 6.5 [UX & UI] Self-Service Policyholder Portal for Certificates, Installments & FNOL Claims

Provide Client-role users a dedicated portal to download policy schedules/certificates, pay upcoming installment invoices online, and submit First Notice of Loss (FNOL) claims with photo evidence.
