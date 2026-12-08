# Requests — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Requests |
| **Full Marketplace Title** | Requests – Dash SaaS Add-On |
| **SEO Positioning Headline** | Employee Request Management System for Internal Approvals |
| **Slug / Product ID** | `requests-dash-saas-add-on` (WP ID: `13705`) |
| **Primary Category** | Customization (`customization`) |
| **All Categories** | Customization |
| **Catalog Popularity Rank** | #88 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 57 sales · 4.7/5 (7 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 28 May 2024 |
| **Last Updated** | 06 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/requests-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/requests-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Requests |
| **Captured Media Assets** | 7 Product Images · 6 Documentation Screenshots |
| **Documentation Depth** | 9 Sections · 1207 Words |

---

## 2. Core Add-On Function

Provides a structured, hierarchically categorized custom request intake and response review system for WorkDo Dash SaaS, enabling teams to collect inquiries, internal approvals, feedback, or lead requests through styled dynamic forms. Unlike the conversion-focused Form Builder, Requests emphasizes two-level Category and Sub Category taxonomy organization, three customizable visual form layout styles with color schemes and conditional field logic, and a color-coded card-and-accordion response hub.

### Primary Roles & Actors
- **Company / Operations Administrator**
- **Department Request Reviewer**
- **Internal Employee / External Client Submitter**

### Key Functional Capabilities
- Two-level hierarchical taxonomy in System Setup via Manage Category (No, Name) and Manage Sub Category (No, Name, parent Category) dynamically feeding request creation dropdowns
- Manage Requests registry displaying Name, Category Name, Sub Category Name, Responses count, Is Active toggle, and Search/Filter/Edit/Delete/Form Field actions
- Customizable Request Form authoring supporting three distinct visual Form Layout Styles, customizable color schemes, conditional field logic based on user responses, preview mode, and Active/Inactive availability control
- Dedicated Form Field Management screen ('Manage Form Fields') allowing admins to add Text, Textarea, Email, Date, and extended input types with mandatory Required Field checkboxes
- Live Frontend Request Form automatically mirroring configured layout, color theme, and custom fields via public/shared link
- Centralized Manage Form Responses hub displaying color-coded submission cards (request title, submission timestamp, submitted field count) with expandable accordion detail inspection ('View Response'), search, and pagination

### Cross-Module Ecosystem Touchpoints
`System Setup`

---

## 3. High-Level Add-On Flow

Setup begins in System Setup under Manage Category to define high-level request classifications, followed by Manage Sub Category to bind granular subcategories to parent categories. Next, admins open Manage Requests, click Create, enter the Request Name, pick a Category (which dynamically loads matching Sub Categories), select one of three Form Layout Styles and a Color Scheme, toggle Active status, and save. Clicking the Form Field action opens Form Field Management where admins add required/optional fields (Text, Textarea, Email, Date, etc.), configure conditional logic, and preview the form. Once active, requesters access the live Frontend Request Form link, fill out the dynamically rendered fields, and submit. All submissions flow into Manage Form Responses as color-coded summary cards showing title, timestamp, and field count, where reviewers search, paginate, and click 'View Response' to expand the full submitted payload in an accordion view.

```mermaid
flowchart TD
  A["Define Parent Categories & Linked Sub Categories"] --> B["Create Request Form: Pick Taxonomy, 3-Style Layout & Color"]
  B --> C["Add Required & Conditional Fields in Form Field Management"]
  C --> D["Preview & Toggle Form Active for Frontend Publishing"]
  D --> E["Requester Opens Frontend Form Link & Submits Inputs"]
  E --> F["Store Submission & Increment Responses Counter"]
  F --> G["Reviewer Searches Color-Coded Cards & Expands Accordion Details"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Cascading Category -> Sub Category Selection | Admin selects a parent Category in the Create Request form | Queries System Setup Sub Categories filtered by the selected parent category_id | Dynamically reveals and populates the Sub Category dropdown with valid child classifications |
| Dynamic Form Field Configuration | Admin opens Form Field Management for a request, enters Field Name, chooses Field Type (Text, Textarea, Email, Date), checks Required Field, and clicks Create | Validates required label and input type, persists the field definition bound to the request form | Adds the row to the Form Fields table (Field Name, Type, Required Yes/No, Actions) and automatically reflects the new input on the live Frontend Request Form |
| Frontend Request Submission | Employee or external client fills in the published Frontend Request Form and clicks Submit | Validates required fields, type formats (e.g., Email, Date), and conditional field visibility rules, then persists timestamped response payload | Increments the Responses column counter on Manage Requests and generates a new color-coded submission card in Manage Form Responses |
| Accordion Response Inspection | Reviewer clicks 'View Response' on a submission card inside Manage Form Responses | Fetches all submitted field-value pairs associated with that response ID | Expands the submission data in a structured accordion view beneath the request header displaying each captured label and answer |


---

## 5. Changelog & Version History

- **Published:** 28 May 2024 | **Last Updated:** 06 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.4` | October 6th 2026 | Updated | Improved responsive UI & RTL in Requests Add-on : Requests Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Requests Add-on : Requests Updated |
| `v6.4` | June 11th 2025 | Updated | Add-on : Requests Updated |
| `v4.3` | June 19th 2024 | Added | Add-on : Requests Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Add Multi-Stage Approval States, Assignee Routing & Submitter Status Tracking**
   Despite being marketed for employee/internal request approvals, the documented Manage Form Responses hub only displays read-only submission cards with accordion views—there is no status lifecycle (Submitted -> Under Review -> Approved/Rejected), approval routing, or comment thread back to the submitter. Add configurable approval chains per Category/Sub Category, SLA deadlines, and decision notifications.

2. **[UX & UI] Add CSV/PDF Export, Bulk Actions, and File Attachment Support on Request Forms**
   Internal requests (IT hardware procurement, travel pre-approvals, reimbursement exceptions, certificate letters) almost always require supporting quotes or PDFs and structured exports for audits. Add File Upload field types, response filtering by date/status, and one-click CSV/PDF export.

3. **[Security & Compliance] Differentiate Authenticated Internal Employee Forms from Public External Forms**
   Currently frontend request links are open links without explicit authenticated employee identity binding, forcing staff to re-type name/email and allowing spoofed internal requests. Add an 'Internal Authenticated Only' mode that auto-binds the logged-in employee ID, department, and reporting manager automatically.

4. **[Master HRMS Integration] Use Categorized Requests as the Master HRMS Employee Self-Service Request Catalog**
   In Master HRMS, pair Requests' Category/Sub Category taxonomy (e.g., HR Letters -> Employment Verification; IT -> Laptop Upgrade; Payroll -> Bank Change) with Manager/HR multi-step approval workflows and auto-generated PDF fulfillment letters directly inside the Employee Self-Service portal.
