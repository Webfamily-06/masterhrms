# Custom Field — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/custom-field-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Custom Field – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage custom fields across modules in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/custom-field-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CustomField |
| **Documented Sections** | 6 |
| **Documentation Word Count** | 840 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account, Projects, Sales, Invoice |
| **Detected UI Actions** | Create |

---

## 2. End-to-End Functional Flow Explanation

Administrators navigate to Manage Custom Fields and click Create to open the custom field definition modal. They enter the Field Name (the visible label, e.g., 'Industry Type'), carefully select one of 20 Field Types (knowing that field type locks permanently after creation), assign the target Add-On Module and Parent section (e.g., Account > Customer, HRM > Employee, or Sales > Invoice), configure required/optional status, placement order, and visibility rules, and save. Immediately upon creation, the custom field dynamically injects into the designated parent module's Create/Edit forms and detail views. When end users enter data (e.g., Customer creation), the form enforces field-type validation (email, URL, number) and mandatory rules before persisting the custom attribute values alongside core entity fields.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Open Manage Custom Fields & Click Create"] --> B["Define Field Label & Choose from 20 Input Types"]
  B --> C["Select Target Add-On Module & Parent Entity Section"]
  C --> D["Set Required Rule, Display Order & Role Visibility"]
  D --> E["Persist Schema & Lock Field Type Against Future Mutation"]
  E --> F["Dynamically Inject Field into Target Module Forms"]
  F --> G["Validate User Input & Store Custom Values on Entity Records"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Custom Field Schema Creation | Admin fills Field Name, chooses Field Type (from 20 types), picks Module & Parent entity, toggles Required/Status, and submits | Validates unique field mapping per parent entity, saves field metadata, and locks the field_type column as immutable | Adds the row to Manage Custom Fields (Name, Type, Module, Status, Actions) and registers the field for dynamic rendering in the target module |
| Dynamic Form Injection | An end user opens a Create or Edit form in a target module (e.g., Account > Customer or HRM > Employee) | Queries active custom field definitions bound to that module/parent ordered by display sequence and filtered by user role permissions | Renders the configured custom inputs seamlessly within the module form with required asterisks and appropriate HTML input widgets |
| Client & Server Type Validation | User submits the target entity form containing Email, URL, Number, or Required custom fields | Executes type-specific format validators (email syntax, URL structure, numeric parsing, non-empty check) prior to transaction commit | Rejects malformed inputs with inline validation feedback or commits entity + custom field value records atomically |
| Field Edit Guardrail | Admin edits an existing custom field definition | Permits updating label, order, options, required status, or active toggle while blocking changes to Field Type | Applies safe metadata updates without corrupting historically stored values across existing records |


### Documented Data Table Schemas
- **Columns:** Name, Type, Module, Status, and Actions


---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Custom Field Add-On allows you to extend Dash SaaS by adding your own custom fields to different modules across the system, such as Proposals, Invoices, Customers, Vendors, Employees, Leads, Deals, Items, and Projects. With twenty different field types available, including text, number, date, dropdown, checkbox, repeater, and more, you can capture exactly the information your business needs, in the format that fits best, without relying on default system fields alone.

### How to Install the Add-On?

To Set Up the Custom Field Add-On, you can follow this link: Setup Add-On.

### How to Use The Custom Field Add-On?


#### Manage Custom Fields

To add a new Custom Field, click the “Create” button to open the Create Custom Field form and enter a Field Name, then choose a Field Type from the dropdown. Note that the field type cannot be changed after creation, so select carefully.

When creating a custom field, you can select from twenty different field types, including:

- Text for simple text input, such as names, titles, or short descriptions, where users can enter any text content
- Email for email addresses with automatic format validation to ensure proper email structure
- Number for numeric values only, such as quantities, amounts, or measurements, where only numerical input is accepted
- URL for website addresses with automatic format validation to ensure proper URL structure
- Date for date selection with a calendar picker interface, allowing users to choose specific dates
- Time Picker for selecting specific times of day with hour and minute selection
- Date Range for selecting a period between two dates, useful for duration tracking or date spans
- DateTime Range for selecting both date and time ranges, combining the date range with specific time periods
- Currency for monetary values with proper formatting and currency symbols
- Phone for telephone numbers with format validation to ensure proper phone number structure
- Rich Text for formatted text content with styling options like bold, italic, lists, and other text formatting capabilities
- Tags for creating and assigning multiple keyword labels or categories to records
- Rating for star or numerical rating systems, allowing users to provide scores or feedback
- Slider for selecting values within a range using a visual slider interface
- Textarea for longer text content, such as descriptions, comments, or detailed information that requires multiple lines of text
- Select (Dropdown) for single selection from predefined lists of options, where users can choose one item from a list you create
- A checkbox for multiple choice options, where users can select several items at once from the available choices
- Radio for single choice selection from multiple options where only one option can be selected at a time
- Media (Attachment) for file uploads, including documents, images, videos, certificates, or any other files that users need to attach
- A repeater for adding multiple sets of the same fields, allowing users to create repeating groups of information

- **UI Screenshot:** `custom-field-dash1.webp` — custom field ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash1.webp))

- Next, add a Placeholder to show sample text inside the field, and select a Module from the dropdown to choose the main section where you want this custom field to appear.
- Finally, set a Sort Order to control its display position, and toggle Active on or off to control whether the field is currently in use. Click Create to save the field and add it to your list.

- **UI Screenshot:** `custom-field-dash2.webp` — custom field ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash2.webp))

- The Custom Fields page displays a table of custom fields with columns for Name, Type, Module, Status, and Actions. In the Actions column, you can use the edit option to modify the record and also use the delete option to remove the record.
- You can use the search functionality to find a specific custom field. Along with choosing the toggle (list/grid) option and clicking the Filters option, select the Module, Field Type, or Status through the dropdowns, then click the “Apply” button, or also remove the filters and click the “Clear” button.
- In Sales Invoice and Purchase Invoice, you can also view your created custom fields in the invoice view and include them when downloading or exporting the invoice.
- You can add custom fields to many different areas of your system. Here are the available Add-Ons and their Parents:

#### Available Add-Ons and Parent

You can add custom fields to many different areas of your system. Here are the available Add-Ons and their Parents:

| Add-On | Parent |
| --- | --- |
| General | Proposal, Sales Invoice, Purchase Invoice, Warehouse |
| Account | Customer, Vendor |
| Hrm | Employee |
| CRM | Lead, Deal |
| ProductService | Items |
| Project | Projects, Tasks, Bugs |

#### Example Usage

- If you want to add a custom field to the Customer section in the Account module, enter Field Name as “Industry Type” which will be the label shown to customer, select Field Type as “Dropdown” to create a selection list, select Module as “Account” for the main section, select Parent as “Customer” for the specific area, set Rule as “Required” to make it mandatory, then add options like “Manufacturing”, “Retail”, “Services”, “Technology”, “Healthcare” by clicking the plus icon multiple times, and finally click Create to save the custom field. Now, this custom field will appear when creating or editing a customer in the Account Add-On, allowing users to select the industry type from the dropdown list you created, and they must fill this field before saving the customer record since it is set as Required.

- **UI Screenshot:** `custom-field-dash3.webp` — custom field ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** With 9 product images and 3 doc screenshots, Custom Field features a compact administrative registry table (Name, Type, Module, Status, Actions) and a straightforward Create modal with cascading Module -> Parent entity dropdowns and a 20-option Field Type picker. Its primary visual footprint appears distributed across host ERP modules where custom inputs blend cleanly into existing forms and detail cards.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Custom Fields | `custom-field-dash1.webp` | custom field | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash1.webp) |
| 2 | Manage Custom Fields | `custom-field-dash2.webp` | custom field | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash2.webp) |
| 3 | Example Usage | `custom-field-dash3.webp` | custom field | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/custom-field-dash/custom-field-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 May 2023 | **Last Update:** 15 June 2026
- **Tracked Releases in Master Changelog:** 3
- **v7.7** (June 16th 2026) [Updated]: Add-on : Custom Field Updated
- **v5.5** (December 4th 2024) [Updated]: Add-on : Custom Field Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : CustomField Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Architecture & API] Expose Custom Fields in Search/Filters, Reports, PDF Templates, CSV Import/Export & REST API

EAV/JSON custom fields often become 'write-only' data silos if excluded from global search, list-table column pickers, invoice PDF printouts, bulk CSV imports, and the REST API. Automatically index searchable custom fields (e.g., Postgres JSONB GIN indexes), allow pinning custom columns to module tables, and expose custom field metadata via OpenAPI schemas.

### 6.2 [UX & UI] Add Conditional Display Logic, Regex/Range Validation, and Section Grouping

With 20 field types but no conditional rules, forms grow cluttered when fields apply only to specific sub-types (e.g., showing 'Work Visa Number' only when Nationality != Domestic). Add show/hide conditional predicates, min/max/regex validation rules, help-text tooltips, and visual section headers.

### 6.3 [Security & Compliance] Support Field-Level Encryption & PII Masking for Sensitive Custom Attributes

Companies frequently use Custom Fields on HRM Employees or Customers to capture sensitive data (National ID, Tax ID, Medical Info, Bank Routing). Provide a 'Sensitive / PII' flag that encrypts values at rest, masks display (`***-**-1234`) by default, and logs unmask/read events into Activity Log.

### 6.4 [Master HRMS Integration] Add Effective-Dated Custom Fields & Employee Self-Service Editability Flags

In Master HRMS, custom employee attributes (e.g., Security Clearance Level, Union Grade, Remote Stipend Tier) change over time and require historical auditing. Support effective-dated custom field snapshots and distinct 'Employee Can View' vs 'Employee Can Request Edit (With HR Approval)' flags.
