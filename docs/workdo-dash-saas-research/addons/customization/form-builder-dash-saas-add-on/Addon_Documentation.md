# Form Builder — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/form-builder-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Form Builder – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create, customize, and manage forms and submissions in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/form-builder-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FormBuilder |
| **Documented Sections** | 14 |
| **Documentation Word Count** | 767 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | CRM, Project, Sales, Workflow, Lead, Deal |
| **Detected UI Actions** | Create, Search, Convert, Edit, Delete, View |

---

## 2. End-to-End Functional Flow Explanation

Admins open Manage Form Builder and click Create, naming the form, choosing a Default Layout (Single Column, Two Column, or Card), toggling Active status, and assembling inputs via the click-to-add Available Field Types palette (12 field types) with real-time preview, validation rules, Select/Radio option lists, and up/down reordering. Next, admins optionally click 'Convert To' on the form row to select a Target Module (e.g., CRM), Submodule (e.g., Lead or Deal), and configure explicit Form-Field-to-Module-Field mappings. Admins copy the public form URL via 'Copy Link' and publish or embed it. External visitors open the URL (verified against the form's Active toggle), fill validated inputs, and submit; the system stores the submission in the tabular Responses view, increments Total Responses and analytics counters, and—when Convert To mapping is configured—automatically validates and instantiates the corresponding ERP record (Lead, Deal, Project, Contact, Opportunity, Location, or Machine).

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Create Form: Name, Layout Style & Active Toggle"] --> B["Click-to-Add from 12 Field Types & Configure Validation/Order"]
  B --> C["Configure Convert To: Select Target Module, Submodule & Field Map"]
  C --> D["Copy Public Link & Share with External Users"]
  D --> E{"Form Active Status ON?"}
  E -->|"Inactive"| F["Show Form Currently Unavailable Message"]
  E -->|"Active"| G["Respondent Completes & Submits Validated Form"]
  G --> H["Store Tabular Response, Update Analytics & Auto-Create Mapped ERP Record"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Interactive Form Construction & Live Stats | Admin clicks field types from Available Field Types, adds Select/Radio options, marks fields Required, and reorders via up/down controls | Updates form schema JSON/table definitions and recalculates live field statistics | Renders the selected layout (Single Column, Two Column, or Card) in real-time preview and increments live Total Fields and Required Fields counters |
| Public Link Availability Gate | External respondent opens a copied public form URL after an admin toggles Status OFF | Checks the form's active boolean flag before rendering form schema | Blocks submission and displays a clean message stating the form is currently unavailable |
| Convert-To Field Mapping Configuration | Admin clicks 'Convert To', chooses Target Module (e.g., CRM), Submodule (e.g., Lead), and maps form inputs to destination entity columns | Validates type compatibility and required target-module fields for data integrity | Activates automated conversion, increments the Converted Forms KPI card, and routes future submissions into the target add-on |
| Submission Ingestion & Record Conversion | Respondent submits a completed active public form | Validates required and typed inputs (email, phone, URL, date, time), saves the raw response record, and executes configured Convert To entity creation | Appends submission to the tabular Responses view, updates Total Responses and completion metrics, and creates the mapped Lead/Deal/Project/Contact/Location record |


### Documented Data Table Schemas
- **Columns:** Name, Fields, Responses, Created At, Status (toggle to activate or deactivate the form), and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Form Builder is a versatile tool that simplifies the creation and sharing of custom forms for websites and applications. With its user-friendly click-to-add field interface, users can easily add elements like Text, Email, Date Pickers, Numeric Inputs, Phone, URL, Password, Textarea, Select Dropdown, Radio Buttons, Checkbox, and Time fields to design forms that match their branding and needs. These forms are perfect for generating leads, collecting data, and managing various types of inquiries. The system supports multiple layout options, including single column, two column, and card layouts for optimal user experience. Once the form is created, users get a shareable link with secure access, making it easy to integrate into any website or app. The advanced conversion feature allows automatic integration with other WorkDo modules, creating records based on form submissions for seamless workflow automation.

### How to Install the Add-On?

To Set Up the Form Builder Add-On you can follow this link: Setup Add-On.

### How to use the Form Builder Add-On?


#### Manage Form Builder

- To configure the new form, click on the “Create” button located at the top right of the page to open the Form Builder screen. Enter a Form Name, select Default Layout from the dropdown (Single Column, Two Column, Card Layout).
- Use the Active Toggle to control form availability (Active/Inactive), and view Form Statistics to see the real-time count of the total fields added and how many are marked as Required.
- The Manage Form Builder page displays four summary cards at the top: Total Forms, Active Forms, Converted Forms, and Total Responses, giving you a quick overview of your form activity.
- Below that, the page shows a table of your forms with columns for Name, Fields, Responses, Created At, Status (toggle to activate or deactivate the form), and Actions. Use the Search bar to find a specific form by name, and use the All / Active / Inactive tabs to filter forms by status.
- In the Actions column, you can click the “Copy URL” option to copy the form’s URL, click the “Convert” option to change the form type, use the “Edit” option to modify the form, or use the “Delete” option to remove it.
- When you click on a form’s response count, it opens the Form Responses page for that form. Here, you can click “Mark all as read” to clear the unread badge, or click the copy icon to copy the form’s link. Use the Back button to return to the Manage Form Builder page.
- When you click Convert, open the Convert To page for that form. First, turn on Enable Conversion so the system knows to create records automatically whenever someone submits your form.
- Next, pick where those records should be, select a Module, and then a sub-module within it, depending on your selected module. The Field Mapping section appears below, showing all the fields available in that module.

- **UI Screenshot:** `form-builder-dash1.webp` — form-builder dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash1.webp))

#### Managing and Sharing Forms

Next to each form, you’ll find a “Copy Link” button. Clicking this copies the form’s public link to your clipboard.

- If the form is activated, users with the link can view and fill out the form.
- If the form is deactivated, users will see a message indicating the form is currently unavailable.

- **UI Screenshot:** `form-builder-dash2.webp` — form-builder dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash2.webp))

#### Adding Form Fields

To build the content of your form, use the Available Field Types panel:

- Select from field types:

– Text Input, Email, Number, Phone, URL, Password, Textarea, Select Dropdown, Radio Buttons, Checkbox, Date, Time fields

- You can add multiple fields, as well as edit or delete them anytime.

This flexible field management lets you fully customize what data your form collects.

- **UI Screenshot:** `form-builder-dash3.webp` — form-builder dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash3.webp))

#### Viewing Form Responses

- Click the “Responses” button next to each form’s responses.
- View all form submissions in tabular format
- You can see the response of form in tabular format easily.

- **UI Screenshot:** `form-builder-dash4.webp` — form-builder dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash4.webp))

#### Converting Forms into Add-Ons

Form Builder allows you to convert your custom forms into other Add-Ons within the platform through advanced field mapping:

- Click the “Convert To” button.
- Module Selection: Choose target module from available modules
- Submodule Selection: Select specific entity within chosen module
- Field Mapping: Map form fields to target module fields
- Enable/Disable Toggle: Control automatic conversion
- Validation: Ensure required mappings are configured
- Suppose if you select the lead feature from the CRM Add-On, then the response that you have got in this form can be added on the lead page of CRM Add-On.

- **UI Screenshot:** `form-builder-dash5.webp` — form-builder dash saas ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash5.webp))

#### Some of the Add-Ons you can convert forms into include:


#### Project Management

- Project

#### CRM

- Lead
- Deal

#### Sales

- Contact
- Opportunities

#### CMMS

- Location

#### Machine Repair Management

- Machine

> [!NOTE]
> Note: This is not the complete list. The drop down includes additional Add-Ons you can select from based on your platform setup.


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated across 8 product images and 5 doc screenshots, Form Builder pairs a sleek 4-card KPI dashboard and inline-toggleable forms table with a split-pane visual builder (Available Field Types palette, live layout preview, and real-time Form Statistics). Notably, the palette includes a 'Password' field type alongside standard contact inputs, and 'Convert To' provides a dedicated cascading Module -> Submodule -> Field Mapping drawer/modal.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Form Builder | `form-builder-dash1.webp` | form-builder dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash1.webp) |
| 2 | Managing and Sharing Forms | `form-builder-dash2.webp` | form-builder dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash2.webp) |
| 3 | Adding Form Fields | `form-builder-dash3.webp` | form-builder dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash3.webp) |
| 4 | Viewing Form Responses | `form-builder-dash4.webp` | form-builder dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash4.webp) |
| 5 | Converting Forms into Add-Ons | `form-builder-dash5.webp` | form-builder dash saas | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/form-builder-dash/form-builder-dash5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 13 August 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Form Builder Add-on : Form Builder Updated
- **v7.8** (July 6th 2026) [Updated]: Add-on : Form Builder Updated
- **v5.8** (January 28th 2025) [Updated]: Add-on : Form Builder Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Form Builder Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : FormBuilder Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Remove Plaintext Password Fields on Public Forms, Add Bot Protection & Honeypots

Offering a 'Password' field type on unauthenticated public forms that store submissions in a viewable tabular Responses screen creates a severe credential-harvesting and plaintext storage risk. Deprecate raw Password inputs on public capture forms (or enforce irreversible hashing/masking), add Cloudflare Turnstile anti-spam verification, and enable rate limiting per IP.

### 6.2 [Workflow & Automation] Add File Uploads, Multi-Step Conditional Branching, Webhooks & Auto-Responder Emails

The 12 documented field types omit File Upload and Signature inputs, and forms lack conditional skip logic or post-submit confirmation emails. Add File Upload with size/MIME constraints, multi-page wizard branching, customizable Thank-You redirects/auto-responder emails, and outbound webhooks for third-party integrations.

### 6.3 [Architecture & API] Unify Form Builder and Requests Add-On Into a Single Composable Forms Engine

Form Builder and the separate Requests add-on duplicate form authoring, 3-layout styling, public link sharing, and response storage with different strengths (Convert To mapping vs Category/Subcategory + Conditional Logic). Merge them into one unified platform Forms Engine supporting both categorized intake workflows and entity conversion mappings.

### 6.4 [Master HRMS Integration] Enable 'Convert To' Mappings for Job Applications, Onboarding Packets, Exit Surveys & Incident Reports

In Master HRMS, extend 'Convert To' target modules to HRM entities—allowing external Job Application forms to convert directly into Recruitment Candidates, Pre-Boarding forms to populate Employee Profile drafts, and Workplace Safety forms to create HR Incident Cases.
