# Custom Field — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Custom Field |
| **Full Marketplace Title** | Custom Field – Dash SaaS Add-On |
| **SEO Positioning Headline** | Custom Field Builder Software for Tailored Data Records |
| **Slug / Product ID** | `custom-field-dash-saas-add-on` (WP ID: `2914`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #6 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 331 sales · 4.9/5 (21 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/custom-field-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/custom-field-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=CustomField |
| **Captured Media Assets** | 9 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 6 Sections · 840 Words |

---

## 2. Core Add-On Function

Provides schema extensibility across WorkDo Dash SaaS without code modifications, enabling tenants to inject custom data attributes into core ERP forms—including Proposals, Invoices, Customers, Vendors, Employees, Leads, Deals, Items, and Projects. Supporting 20 distinct input types with built-in format validation, required flags, display ordering, and role visibility, it allows diverse industries to capture regulatory, operational, or vertical-specific fields seamlessly inside standard screens.

### Primary Roles & Actors
- **Company System Administrator**
- **Functional Module Owner (HR / Finance / CRM / Projects)**
- **End User Filling Module Forms**

### Key Functional Capabilities
- 20 configurable field types including Text, Email (with automatic email format validation), Number (numeric-only enforcement), URL (automatic URL format validation), Date, Textarea, Attachments, Dropdown, Checkbox, Radio, and extended input types
- Broad module and parent-entity targeting covering General, Account (Customers, Vendors, Proposals, Invoices), HRM (Employees), CRM (Leads, Deals), Product & Service (Items), and Projects
- Strict field-type immutability post-creation to preserve stored data integrity across existing records
- Required vs optional enforcement, display sequence reordering across forms, and role-based view/edit visibility controls
- Centralized Manage Custom Fields table displaying Name, Type, Module, Status, and Actions

### Cross-Module Ecosystem Touchpoints
`Account` · `Projects` · `Sales` · `Invoice`

---

## 3. High-Level Add-On Flow

Administrators navigate to Manage Custom Fields and click Create to open the custom field definition modal. They enter the Field Name (the visible label, e.g., 'Industry Type'), carefully select one of 20 Field Types (knowing that field type locks permanently after creation), assign the target Add-On Module and Parent section (e.g., Account > Customer, HRM > Employee, or Sales > Invoice), configure required/optional status, placement order, and visibility rules, and save. Immediately upon creation, the custom field dynamically injects into the designated parent module's Create/Edit forms and detail views. When end users enter data (e.g., Customer creation), the form enforces field-type validation (email, URL, number) and mandatory rules before persisting the custom attribute values alongside core entity fields.

```mermaid
flowchart TD
  A["Open Manage Custom Fields & Click Create"] --> B["Define Field Label & Choose from 20 Input Types"]
  B --> C["Select Target Add-On Module & Parent Entity Section"]
  C --> D["Set Required Rule, Display Order & Role Visibility"]
  D --> E["Persist Schema & Lock Field Type Against Future Mutation"]
  E --> F["Dynamically Inject Field into Target Module Forms"]
  F --> G["Validate User Input & Store Custom Values on Entity Records"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Custom Field Schema Creation | Admin fills Field Name, chooses Field Type (from 20 types), picks Module & Parent entity, toggles Required/Status, and submits | Validates unique field mapping per parent entity, saves field metadata, and locks the field_type column as immutable | Adds the row to Manage Custom Fields (Name, Type, Module, Status, Actions) and registers the field for dynamic rendering in the target module |
| Dynamic Form Injection | An end user opens a Create or Edit form in a target module (e.g., Account > Customer or HRM > Employee) | Queries active custom field definitions bound to that module/parent ordered by display sequence and filtered by user role permissions | Renders the configured custom inputs seamlessly within the module form with required asterisks and appropriate HTML input widgets |
| Client & Server Type Validation | User submits the target entity form containing Email, URL, Number, or Required custom fields | Executes type-specific format validators (email syntax, URL structure, numeric parsing, non-empty check) prior to transaction commit | Rejects malformed inputs with inline validation feedback or commits entity + custom field value records atomically |
| Field Edit Guardrail | Admin edits an existing custom field definition | Permits updating label, order, options, required status, or active toggle while blocking changes to Field Type | Applies safe metadata updates without corrupting historically stored values across existing records |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.7` | June 16th 2026 | Updated | Add-on : Custom Field Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Custom Field Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : CustomField Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Expose Custom Fields in Search/Filters, Reports, PDF Templates, CSV Import/Export & REST API**
   EAV/JSON custom fields often become 'write-only' data silos if excluded from global search, list-table column pickers, invoice PDF printouts, bulk CSV imports, and the REST API. Automatically index searchable custom fields (e.g., Postgres JSONB GIN indexes), allow pinning custom columns to module tables, and expose custom field metadata via OpenAPI schemas.

2. **[UX & UI] Add Conditional Display Logic, Regex/Range Validation, and Section Grouping**
   With 20 field types but no conditional rules, forms grow cluttered when fields apply only to specific sub-types (e.g., showing 'Work Visa Number' only when Nationality != Domestic). Add show/hide conditional predicates, min/max/regex validation rules, help-text tooltips, and visual section headers.

3. **[Security & Compliance] Support Field-Level Encryption & PII Masking for Sensitive Custom Attributes**
   Companies frequently use Custom Fields on HRM Employees or Customers to capture sensitive data (National ID, Tax ID, Medical Info, Bank Routing). Provide a 'Sensitive / PII' flag that encrypts values at rest, masks display (`***-**-1234`) by default, and logs unmask/read events into Activity Log.

4. **[Master HRMS Integration] Add Effective-Dated Custom Fields & Employee Self-Service Editability Flags**
   In Master HRMS, custom employee attributes (e.g., Security Clearance Level, Union Grade, Remote Stipend Tier) change over time and require historical auditing. Support effective-dated custom field snapshots and distinct 'Employee Can View' vs 'Employee Can Request Edit (With HR Approval)' flags.
