# Document Template — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/document-template-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Document Template – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to create and manage document templates in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/document-template-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Documents,DocumentTemplate |
| **Documented Sections** | 4 |
| **Documentation Word Count** | 564 words |
| **Embedded Workflow Screenshots** | 7 images |
| **Cross-Module References** | Core Dash SaaS Workspace |
| **Detected UI Actions** | Create, Search, Convert, View, Edit, Delete, Download, Send |

---

## 2. End-to-End Functional Flow Explanation

Prerequisites require purchasing and enabling the core Documents Add-On and defining Document Types. Inside Manage Document Templates, authors click Create to enter Subject, pick a Document Type, set Status, optionally toggle Private Template to restrict access to Assigned Users, and write Notes, Template Description, and Additional Description in rich text editors. The Manage Document Templates table lists Template Number, Subject, Type, Status, Privacy, Created At, and Actions with top Search. Teams refine drafts collaboratively via Comments and Notes, Preview or export templates as PDFs, Duplicate variants selectively, and trigger one-click Convert to instantiate a live Document in the Documents module—choosing target privacy and whether template Notes/Comments transfer.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Verify Prerequisite Documents Add-On & Document Types"] --> B["Click Create in Manage Document Templates"]
  B --> C["Enter Subject, Type, Status, Privacy & Rich Template Content"]
  C --> D["Generate Unique Template Number & Save to Registry"]
  D --> E["Collaborate via Attributed Template Comments & Notes"]
  E --> F["Duplicate Template Variant or Export Template PDF"]
  E --> G["Trigger One-Click Convert to Active Document"]
  G --> H["Select Notes/Comments Transfer & Privacy to Spawn Document"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Dependency & Taxonomy Resolution | User opens Manage Document Templates and clicks Create | Verifies Documents Add-On dependency and queries active Document Types from the Documents module | Loads the Create New Template form populated with synchronized Document Type options |
| Template Creation & Privacy Scoping | Author submits Subject, Document Type, Status, Private Template toggle (with Assigned Users), and rich text descriptions | Generates sequential Template Number, stores template content, and binds user visibility ACLs | Displays the new record in Manage Document Templates table (Template Number, Subject, Type, Status, Privacy, Created At, Actions) |
| One-Click Template-to-Document Conversion | User clicks Convert on a template row, selects privacy scope and Notes/Comments transfer checkboxes, and confirms | Instantiates a new record in the Documents module with a fresh Document Number, copying structured body content and selected annotations | Creates the live operational Document while leaving the master Template untouched for future reuse |
| Selective Template Duplication | User clicks Duplicate on an existing template and configures Notes/Comments copy flags | Clones template structure under a new Template Number while conditionally copying or omitting comments/notes | Adds the duplicated template variant to the catalog ready for customization |
| Preview & PDF Export | User clicks Preview or PDF Download on a template | Renders template metadata and rich-text sections into a clean preview modal or downloadable PDF binary | Allows stakeholders to verify layout formatting prior to converting or distributing |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Documents Template is a comprehensive document management system designed to help organize and manage document templates efficiently. This software allows you to build reusable document templates with customizable fields, manage document workflows, and collaborate through comments and notes.

> [!NOTE]
> Note: This Add-On is dependent on the Documents Add-On, so you need to purchase it first.

### How to Install the Add-On?

To Set Up the Document Template Add-On, you can follow this link: Setup Add-On.

### How To Use the Document Template Add-On?


#### Manage Document Templates

- To create a new template, click the “Create” button on the Manage Document Templates page. This opens the Create New Template form. Enter the template title in the Subject.
- Select the Document Type from the dropdown (configure from the document type section). Set the Status of the template. Toggle Private Template on to restrict access; enabling this makes the Assigned Users field active, where you can select a user from the dropdown (populated from the user management).
- Add any internal remarks in the Notes, and use the rich text editor to write a Template Description and an Additional Description. Click Create to save the template.
- The Manage Document Templates page displays a table of the template’s Template Number, Subject, Type, Status, Privacy, Created At, and Actions columns. Use the search bar to find a specific template.
- Click Filters to filter records by Document Type and Status using the dropdowns, then click “Search” to apply the filters or “Clear” to reset them. Toggle between list view and grid view using the option next to the filters.

- In the Actions column, you can perform several operations. Click “Convert to Document” to transform the template into an active document. Use “Duplicate” to create a copy of an existing template. Select “View” to view detailed information about the template. Choose “Edit” to modify the template details, or “Delete” to remove the template permanently.

- **UI Screenshot:** `document-templete-dash1.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash1.webp))

- **UI Screenshot:** `document-templete-dash2.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash2.webp))

- When converting a template to a document, enter the document subject in the required field. Optionally, check the “Notes Convert” checkbox to include template notes, the “Comments Convert” checkbox to transfer any comments, and the “Private Documents” checkbox to set the document as private

- **UI Screenshot:** `document-templete-dash3.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash3.webp))

- For duplicating a template, fill in the subject and select the type from the Documents Add-On. Add optional notes and use the checkboxes for “Private Documents,” “Notes Duplicate,” and “Comments Duplicate” based on your requirements.

- **UI Screenshot:** `document-templete-dash4.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash4.webp))

- The View page provides comprehensive template management with multiple sections. At the top, use the “Duplicate” button to copy the template, “Download” to get a PDF format, “Preview” to view the document, “Back” to return to the list, and the Status Dropdown to change the template status.
- The Info section displays three cards showing Comments count, Notes count, and Document Details, including subject, type, scope, and user information. Below these cards, you can edit the Document Notes, Document Description, and Additional Description fields, then click “Save” to update the information.
- In the Comments section, use the textarea and “Send” button to add new comments. View all existing comments with user profiles, comment text, timestamps, user names, and edit indicators. Use the “Edit” or “Delete” actions to manage individual comments.
- The Notes section works similarly with a textarea and “Add” button for creating new notes. Browse through all notes showing user profiles, note content, timestamps, user names, and edit status. Manage notes using the “Edit” and “Delete” actions available for each entry.

- **UI Screenshot:** `document-templete-dash5.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash5.webp))

- **UI Screenshot:** `document-templete-dash6.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash6.webp))

- **UI Screenshot:** `document-templete-dash7.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash7.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (7 screenshots)

> [!TIP]
> **Visual UX Review:** Illustrated by 6 product screenshots and 7 documentation screenshots (refined in v8.0 and v8.3 for UI consistency and RTL), the UI mirrors the Documents Add-On design language: a searchable Manage Document Templates table (Template Number, Subject, Type, Status, Privacy, Created At, Actions), a rich-text Create/Edit form with dynamic Private Template user picker, a conversion confirmation dialog with selective checkboxes, and Preview/PDF/Comment/Note panels.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Manage Document Templates | `document-templete-dash1.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash1.webp) |
| 2 | Manage Document Templates | `document-templete-dash2.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash2.webp) |
| 3 | Manage Document Templates | `document-templete-dash3.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash3.webp) |
| 4 | Manage Document Templates | `document-templete-dash4.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash4.webp) |
| 5 | Manage Document Templates | `document-templete-dash5.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash5.webp) |
| 6 | Manage Document Templates | `document-templete-dash6.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash6.webp) |
| 7 | Manage Document Templates | `document-templete-dash7.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/document-templete-dash/document-templete-dash7.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 18 March 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Document Template Add-on : Document Template Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Document Template Add-on : Document Template Updated
- **v3.8** (April 3rd 2024) [Added]: Add-on : Document Template Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Dynamic Merge-Tag Placeholders & Conditional Clauses

Upgrade static rich-text templates with typed merge variables (e.g., {{employee.full_name}}, {{compensation.base_salary}}, {{joining_date}}) and conditional blocks (e.g., show relocation clause only when grade >= L5) that auto-resolve from live ERP records upon Conversion.

### 6.2 [Master HRMS Integration] Bulk HR Letter Generation & Native E-Signature Dispatch

Allow HR teams to select an entire department or promotion cohort, merge an Increment/Offer/Experience Letter Template in bulk, auto-file each generated PDF into each employee's Master HRMS Dossier, and route directly for digital signature.

### 6.3 [Security & Compliance] Template Lock-After-Approval & Legal Clause Governance

Separate 'Template Author' from 'Template Approver' roles and lock approved HR/legal templates against ad-hoc edits during Conversion (allowing users to fill only designated placeholder inputs rather than altering legally vetted boilerplate).

### 6.4 [UX & UI] Interactive Variable Picker & Live Sample Data Preview

Add a slash-command ('/') placeholder insertion menu inside the rich-text editor and a side-by-side 'Preview with Sample Employee Data' pane so designers catch formatting breaks before publishing templates.
