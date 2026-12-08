# Form Builder — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Form Builder |
| **Full Marketplace Title** | Form Builder – Dash SaaS Add-On |
| **SEO Positioning Headline** | Online Form Builder Software for Custom Data Capture |
| **Slug / Product ID** | `form-builder-dash-saas-add-on` (WP ID: `2926`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #10 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 224 sales · 4.9/5 (15 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 25 May 2023 |
| **Last Updated** | 13 August 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/form-builder-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/form-builder-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=FormBuilder |
| **Captured Media Assets** | 8 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 14 Sections · 767 Words |

---

## 2. Core Add-On Function

Equips WorkDo Dash SaaS teams with a standalone, public-facing dynamic form builder that not only collects structured web responses with real-time analytics but directly maps and converts incoming submissions into native ERP records across modules such as Projects, CRM Leads/Deals, Sales Contacts/Opportunities, CMMS Locations, and Machine Repair assets. It eliminates manual CSV re-entry by bridging external web lead-capture, intake, and maintenance request forms straight into operational databases.

### Primary Roles & Actors
- **Marketing / CRM / Operations Admin**
- **Form Designer / Workspace Manager**
- **Public External Respondent**
- **Sales / Project / Maintenance Intake Team**

### Key Functional Capabilities
- Manage Form Builder dashboard displaying four real-time KPI cards (Total Forms, Active Forms, Converted Forms, Total Responses) and a searchable table (Name, Fields, Responses, Created At, inline Active/Inactive Status toggle, Actions)
- Visual click-to-add Form Builder supporting 12 field types (Text, Email, Number, Phone, URL, Password, Textarea, Select Dropdown, Radio Buttons, Checkbox, Date, Time), 3 layout styles (Single Column, Two Column, Card), live preview, option management for Select/Radio, up/down field ordering, placeholders, validation rules, and real-time Required/Total field counters
- Instant public link sharing via 'Copy Link' with strict active-state enforcement (deactivated forms display an unavailable notice)
- Real-time Response Management screen showing tabular submission records, response counts, completion rates, and submission timelines
- Intelligent 'Convert To' Field Mapping engine transforming form responses directly into target Add-On entities: Project Management (Project), CRM (Lead, Deal), Sales (Contact, Opportunities), CMMS (Location), Machine Repair Management (Machine), Contracts, Internal Knowledge, and additional installed add-ons

### Cross-Module Ecosystem Touchpoints
`CRM` · `Project` · `Sales` · `Workflow` · `Lead` · `Deal`

---

## 3. High-Level Add-On Flow

Admins open Manage Form Builder and click Create, naming the form, choosing a Default Layout (Single Column, Two Column, or Card), toggling Active status, and assembling inputs via the click-to-add Available Field Types palette (12 field types) with real-time preview, validation rules, Select/Radio option lists, and up/down reordering. Next, admins optionally click 'Convert To' on the form row to select a Target Module (e.g., CRM), Submodule (e.g., Lead or Deal), and configure explicit Form-Field-to-Module-Field mappings. Admins copy the public form URL via 'Copy Link' and publish or embed it. External visitors open the URL (verified against the form's Active toggle), fill validated inputs, and submit; the system stores the submission in the tabular Responses view, increments Total Responses and analytics counters, and—when Convert To mapping is configured—automatically validates and instantiates the corresponding ERP record (Lead, Deal, Project, Contact, Opportunity, Location, or Machine).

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

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Interactive Form Construction & Live Stats | Admin clicks field types from Available Field Types, adds Select/Radio options, marks fields Required, and reorders via up/down controls | Updates form schema JSON/table definitions and recalculates live field statistics | Renders the selected layout (Single Column, Two Column, or Card) in real-time preview and increments live Total Fields and Required Fields counters |
| Public Link Availability Gate | External respondent opens a copied public form URL after an admin toggles Status OFF | Checks the form's active boolean flag before rendering form schema | Blocks submission and displays a clean message stating the form is currently unavailable |
| Convert-To Field Mapping Configuration | Admin clicks 'Convert To', chooses Target Module (e.g., CRM), Submodule (e.g., Lead), and maps form inputs to destination entity columns | Validates type compatibility and required target-module fields for data integrity | Activates automated conversion, increments the Converted Forms KPI card, and routes future submissions into the target add-on |
| Submission Ingestion & Record Conversion | Respondent submits a completed active public form | Validates required and typed inputs (email, phone, URL, date, time), saves the raw response record, and executes configured Convert To entity creation | Appends submission to the tabular Responses view, updates Total Responses and completion metrics, and creates the mapped Lead/Deal/Project/Contact/Location record |


---

## 5. Changelog & Version History

- **Published:** 25 May 2023 | **Last Updated:** 13 August 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Form Builder Add-on : Form Builder Updated |
| `v7.8` | July 6th 2026 | Updated | Add-on : Form Builder Updated |
| `v5.8` | January 28th 2025 | Updated | Add-on : Form Builder Updated |
| `v5.5` | December 4th 2024 | Updated | Add-on : Form Builder Updated |
| `v1.2` | Jun 23th 2023 | Added | Add-on : FormBuilder Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Remove Plaintext Password Fields on Public Forms, Add Bot Protection & Honeypots**
   Offering a 'Password' field type on unauthenticated public forms that store submissions in a viewable tabular Responses screen creates a severe credential-harvesting and plaintext storage risk. Deprecate raw Password inputs on public capture forms (or enforce irreversible hashing/masking), add Cloudflare Turnstile anti-spam verification, and enable rate limiting per IP.

2. **[Workflow & Automation] Add File Uploads, Multi-Step Conditional Branching, Webhooks & Auto-Responder Emails**
   The 12 documented field types omit File Upload and Signature inputs, and forms lack conditional skip logic or post-submit confirmation emails. Add File Upload with size/MIME constraints, multi-page wizard branching, customizable Thank-You redirects/auto-responder emails, and outbound webhooks for third-party integrations.

3. **[Architecture & API] Unify Form Builder and Requests Add-On Into a Single Composable Forms Engine**
   Form Builder and the separate Requests add-on duplicate form authoring, 3-layout styling, public link sharing, and response storage with different strengths (Convert To mapping vs Category/Subcategory + Conditional Logic). Merge them into one unified platform Forms Engine supporting both categorized intake workflows and entity conversion mappings.

4. **[Master HRMS Integration] Enable 'Convert To' Mappings for Job Applications, Onboarding Packets, Exit Surveys & Incident Reports**
   In Master HRMS, extend 'Convert To' target modules to HRM entities—allowing external Job Application forms to convert directly into Recruitment Candidates, Pre-Boarding forms to populate Employee Profile drafts, and Workplace Safety forms to create HR Incident Cases.
