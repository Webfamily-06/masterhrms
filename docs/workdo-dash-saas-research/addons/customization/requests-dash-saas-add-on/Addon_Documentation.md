# Requests — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/requests-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Requests – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage service requests in WorkDo Dash SaaS easily. |
| **Official Guide URL** | https://workdo.io/documents/requests-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Requests |
| **Documented Sections** | 9 |
| **Documentation Word Count** | 1207 words |
| **Embedded Workflow Screenshots** | 6 images |
| **Cross-Module References** | System Setup |
| **Detected UI Actions** | Create, Search, Edit, Delete, View, Filter, Submit |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in System Setup under Manage Category to define high-level request classifications, followed by Manage Sub Category to bind granular subcategories to parent categories. Next, admins open Manage Requests, click Create, enter the Request Name, pick a Category (which dynamically loads matching Sub Categories), select one of three Form Layout Styles and a Color Scheme, toggle Active status, and save. Clicking the Form Field action opens Form Field Management where admins add required/optional fields (Text, Textarea, Email, Date, etc.), configure conditional logic, and preview the form. Once active, requesters access the live Frontend Request Form link, fill out the dynamically rendered fields, and submit. All submissions flow into Manage Form Responses as color-coded summary cards showing title, timestamp, and field count, where reviewers search, paginate, and click 'View Response' to expand the full submitted payload in an accordion view.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Define Parent Categories & Linked Sub Categories"] --> B["Create Request Form: Pick Taxonomy, 3-Style Layout & Color"]
  B --> C["Add Required & Conditional Fields in Form Field Management"]
  C --> D["Preview & Toggle Form Active for Frontend Publishing"]
  D --> E["Requester Opens Frontend Form Link & Submits Inputs"]
  E --> F["Store Submission & Increment Responses Counter"]
  F --> G["Reviewer Searches Color-Coded Cards & Expands Accordion Details"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Cascading Category -> Sub Category Selection | Admin selects a parent Category in the Create Request form | Queries System Setup Sub Categories filtered by the selected parent category_id | Dynamically reveals and populates the Sub Category dropdown with valid child classifications |
| Dynamic Form Field Configuration | Admin opens Form Field Management for a request, enters Field Name, chooses Field Type (Text, Textarea, Email, Date), checks Required Field, and clicks Create | Validates required label and input type, persists the field definition bound to the request form | Adds the row to the Form Fields table (Field Name, Type, Required Yes/No, Actions) and automatically reflects the new input on the live Frontend Request Form |
| Frontend Request Submission | Employee or external client fills in the published Frontend Request Form and clicks Submit | Validates required fields, type formats (e.g., Email, Date), and conditional field visibility rules, then persists timestamped response payload | Increments the Responses column counter on Manage Requests and generates a new color-coded submission card in Manage Form Responses |
| Accordion Response Inspection | Reviewer clicks 'View Response' on a submission card inside Manage Form Responses | Fetches all submitted field-value pairs associated with that response ID | Expands the submission data in a structured accordion view beneath the request header displaying each captured label and answer |


### Documented Data Table Schemas
- **Columns:** Name, Category Name, Sub Category Name, Responses, Is Active, and Actions
- **Columns:** Field Name, Type, Required (Yes/No), and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Requests Add-On is a comprehensive system designed to help organizations manage incoming requests efficiently. It allows you to create customizable request forms, organize them by categories and subcategories and track responses when appropriate. The platform streamlines the entire request management process, from form creation to final resolution.

### How to Install the Add-On?

To Set Up the Requests Add-On you can follow this link: Setup Add-On.

### How to use Requests Add-On?


#### Manage Requests

- To create a new request, click the “Create” button at the top of the Manage Requests page. Enter important details such as Name. Choose the Category from the dropdown (comes from the system setup category).
- After selecting a category, the Sub Category dropdown will appear (fetched from the System Setup Sub Category). Then, choose the appropriate Sub Category, Form Layout Style, Color Theme, and Website Theme.
- Toggle the Active checkbox to make the request active or inactive. Then set up the form layouts as needed.
- The list page shows all requests with columns like Name, Category, Sub Category and Is Active. You can search, filter, or add new requests using the buttons at the top.
- At the top of the page, you will see a filter search button, where you can easily search for the forms easily.
- To create a new request type, click the “Create” button on the Manage Requests page. Enter a Name for the request, select a Category from the dropdown (or click “Create category” to add a new one), and select a Sub Category from the dropdown, which becomes available once a Category is chosen (or click “Create sub category” to add a new one).
- Under Form Layout Style, choose how your request form will appear to users, Website Style, Card Stack, or Sidebar Steps. Under Color Theme, select your preferred color scheme from the available swatches, and under Website Theme, choose a style from the dropdown (Modern, Minimal, Corporate, Creative, or Tech).
- Finally, toggle Activate Request on to enable this request type for users, and click Create to save it, or Cancel to discard your changes.
- The Manage Requests page displays a table of request types with columns for Name, Category Name, Sub Category Name, Responses, Is Active, and Actions. Use the Search bar to find a specific request, and use the All / Active / Inactive tabs to filter by status. You can also filter using the All Categories and All Sub Categories dropdowns; click “All Responses” to view responses across every request.
- In the Actions column, you can click the “Copy Form Link” option to copy the form’s URL, click the “Form Fields” option to manage the form’s fields, and use the “Edit” option to modify the request, or use the “Delete” option to remove it.
- When you click the Form Fields option next to a request to open its Manage Form Fields page. Under Available Field Types, you can choose from twelve different field types, including Text, Email, Number, Textarea, Date, Time, Phone, URL, Password, Select, Radio, and Checkbox.
- Click on any field type to add it to your form; a small counter badge appears on the field type once it has been added, showing how many times it’s been used.
- Each field you add appears under Form Preview, where you can set its Field Label, toggle Required on or off, reorder it using the up and down arrows, or remove it using the delete icon. As you build your form, the Live Preview panel on the right updates in real time, showing exactly how the form will appear to users step by step, along with a progress indicator showing the current step and completion percentage.
- Available actions include Copy Link (shows the request form after copying the link), Form Field button, View Responses (click to show Forms Responses Details), Edit, and Delete.

- **UI Screenshot:** `requests-dash1.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash1.webp))

#### Form Field Management

- To manage form fields, click the Form Field button on any request form to open the Form Fields management interface. The page displays all configured fields with the title “Manage Form Fields – [Form Name]” at the top.
- To add a new field, click the “create” button in the top right corner. Enter the Field Name which is the label users will see. This is a required field marked with a red asterisk.
- Select the Field Type from the dropdown menu. Available options include Text for single-line input, Textarea for multi-line input, Email for email validation, Date for date selection, Select for dropdown options, Checkbox for multiple selections, and other field types configured in your system.
- Check the Required Field checkbox to make the field mandatory for form submission. Click “Create” to add the field or “Cancel” to discard changes.
- The field list displays columns for Field Name, Type, Required (Yes/No), and Actions. Use the Search bar to find specific fields, and the Filter button for advanced options.
- Available actions include Edit to modify field properties and Delete to permanently remove the field. Note that deleting fields may affect historical data from previous submissions.

- **UI Screenshot:** `requests-dash2.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash2.webp))

#### Manage Form Responses

- To view responses, click on Form Responses in the sidebar. A grid view of all responses will appear.
- This view displays the request name, submission time, number of fields submitted, and a View Response button.
- To see the detailed response, click on the View Response button. The information will then be displayed in an accordion format under the respective request.

- **UI Screenshot:** `requests-dash3.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash3.webp))

#### Manage Category

- To create a new category, click the “Create” button at the top of the Manage Category page. Enter the Name of the category and click “Submit” to create.
- The list page shows all categories in a table with No and Name columns. Options include Edit and Delete.
- This section is connected to the Manage Requests section, as categories created here will be available in the Category dropdown when creating a request.

- **UI Screenshot:** `requests-dash4.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash4.webp))

#### Manage Sub Category

- To create a new sub category, click the “Create” button at the top of the Manage Sub Category page. Enter the Name of the sub category and select the parent Category from the dropdown (comes from the system setup category section).
- The list page shows all sub categories in a table with No, Name, and Category columns. Options include Edit and Delete.
- This section is connected to both the Manage Category and Manage Requests sections. The parent Category must be selected from categories created in the Manage Category section, and the sub categories created here will be available in the Sub Category dropdown when creating a request.

- **UI Screenshot:** `requests-dash5.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash5.webp))

#### Request Form (Frontend)

- The Requests Form section handles how users submit requests through the website or application interface (the frontend). This is where your customers or clients fill out and send request information directly.
- When you create or manage requests in the Manage Requests section, you can add custom fields using the Form Field button. These custom fields define exactly what information you want to collect from the users in the request form.
- All these custom fields will appear automatically on the frontend request form. Users will see the updated form with the relevant fields when they open the request form link.
- Users fill in the form with their details and submit it. After submission, the request data is saved and can be managed in the Manage Requests section.

- **UI Screenshot:** `requests-dash6.webp` — requests ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash6.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (6 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 7 product images and 6 doc screenshots, Requests balances structured tables with card-based triage. Manage Requests and Form Field Management use standard searchable/filterable CRUD tables, while Manage Form Responses adopts a visual grid of color-coded cards showing title, timestamp, and field count with accordion-style detail expansion; the frontend form itself supports three selectable layout styles with tailored color themes and RTL/responsive styling.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Requests | `requests-dash1.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash1.webp) |
| 2 | Form Field Management | `requests-dash2.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash2.webp) |
| 3 | Manage Form Responses | `requests-dash3.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash3.webp) |
| 4 | Manage Category | `requests-dash4.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash4.webp) |
| 5 | Manage Sub Category | `requests-dash5.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash5.webp) |
| 6 | Request Form (Frontend) | `requests-dash6.webp` | requests | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/requests-dash/requests-dash6.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 28 May 2024 | **Last Update:** 06 October 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.4** (October 6th 2026) [Updated]: Improved responsive UI & RTL in Requests Add-on : Requests Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Requests Add-on : Requests Updated
- **v6.4** (June 11th 2025) [Updated]: Add-on : Requests Updated
- **v4.3** (June 19th 2024) [Added]: Add-on : Requests Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Multi-Stage Approval States, Assignee Routing & Submitter Status Tracking

Despite being marketed for employee/internal request approvals, the documented Manage Form Responses hub only displays read-only submission cards with accordion views—there is no status lifecycle (Submitted -> Under Review -> Approved/Rejected), approval routing, or comment thread back to the submitter. Add configurable approval chains per Category/Sub Category, SLA deadlines, and decision notifications.

### 6.2 [UX & UI] Add CSV/PDF Export, Bulk Actions, and File Attachment Support on Request Forms

Internal requests (IT hardware procurement, travel pre-approvals, reimbursement exceptions, certificate letters) almost always require supporting quotes or PDFs and structured exports for audits. Add File Upload field types, response filtering by date/status, and one-click CSV/PDF export.

### 6.3 [Security & Compliance] Differentiate Authenticated Internal Employee Forms from Public External Forms

Currently frontend request links are open links without explicit authenticated employee identity binding, forcing staff to re-type name/email and allowing spoofed internal requests. Add an 'Internal Authenticated Only' mode that auto-binds the logged-in employee ID, department, and reporting manager automatically.

### 6.4 [Master HRMS Integration] Use Categorized Requests as the Master HRMS Employee Self-Service Request Catalog

In Master HRMS, pair Requests' Category/Sub Category taxonomy (e.g., HR Letters -> Employment Verification; IT -> Laptop Upgrade; Payroll -> Bank Change) with Manager/HR multi-step approval workflows and auto-generated PDF fulfillment letters directly inside the Employee Self-Service portal.
