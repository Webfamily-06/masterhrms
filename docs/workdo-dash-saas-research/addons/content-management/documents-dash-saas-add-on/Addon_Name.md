# Documents — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Documents |
| **Full Marketplace Title** | Documents – Dash SaaS Add-On |
| **SEO Positioning Headline** | ERP Document Management System for Business File Control |
| **Slug / Product ID** | `documents-dash-saas-add-on` (WP ID: `10468`) |
| **Primary Category** | Content Management (`content-management`) |
| **All Categories** | Content Management |
| **Catalog Popularity Rank** | #40 of 328 |
| **Price** | $49 |
| **Sales & Rating** | 125 sales · 4.8/5 (14 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 08 March 2024 |
| **Last Updated** | 24 September 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/documents-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/documents-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Documents |
| **Captured Media Assets** | 7 Product Images · 5 Documentation Screenshots |
| **Documentation Depth** | 10 Sections · 1143 Words |

---

## 2. Core Add-On Function

Documents is WorkDo Dash SaaS's internal Document Management System (DMS) for creating, classifying, numbering, collaborating on, and exporting structured business documents across departments and projects. It enforces automated document numbering via customizable prefixes, Active/Inactive document type taxonomies, and strict Public vs. Private user-scoped visibility. With tabbed Attachments, Comments, and internal Notes workspaces plus selective duplication and PDF export, it serves as the authoritative operational record repository (and foundational prerequisite for Document Template).

### Primary Roles & Actors
- **Company / Operations Administrator**
- **HR Compliance & Policy Officer**
- **Project Manager & Team Contributors**
- **Assigned Staff Stakeholders (Private Scope)**

### Key Functional Capabilities
- Configurable Documents Prefix in Documents Settings for automated sequential Document Number generation across the organization
- Document Type taxonomy management (Create, Search, Active/Inactive status filter, Edit, Delete) with inline 'Create document type' shortcut during document authoring
- Granular privacy scoping toggling between Public (visible to all Staff) and Private Document (activates Assigned Users multi-select restricted strictly to named users)
- Four-tab Document Show workspace separating Details (metadata + rich-text Description & Additional Description), Attachments (multi-file upload with Preview/Download/Delete), Comments thread, and internal Notes thread with user attribution and timestamps
- Selective Document Duplication allowing users to toggle Notes Duplicate and Comments Duplicate independently (with explicit notice that attachments are not carried over)
- One-click document Preview and PDF export for standardized distribution and archival

### Cross-Module Ecosystem Touchpoints
`Zoom`

---

## 3. High-Level Add-On Flow

Setup begins in Settings > Documents Settings by configuring the organization's Documents Prefix, followed by creating Active Document Types in Manage Document Type. During core operations on Manage Documents, a user clicks Create, fills Subject, picks a Document Type (or creates one inline), sets workflow Status, optionally links a Project, chooses Public or Private Document (selecting Assigned Users when Private is toggled), and authors Notes, Document Description, and Additional Description via rich text editors. Clicking Show opens the four-tab workspace: Details (auto-generated Document Number, Type, Creator, Timestamps, Privacy, rich descriptions), Attachments (table with Preview, File Name, Uploaded By, Download/Delete), Comments (searchable collaborative thread), and Notes (internal author-attributed remarks). Users can preview, export to PDF, or click Duplicate with selective checkboxes to copy Notes and/or Comments into a new document shell.

```mermaid
flowchart TD
  A["Configure Documents Prefix & Active Document Types"] --> B["Create Document: Subject, Type, Status, Project & Rich Descriptions"]
  B --> C["Set Privacy Scope: Public Staff vs Private Assigned Users"]
  C --> D["Auto-Generate Prefixed Document Number & Save Record"]
  D --> E["Open Tabbed Show View: Details, Attachments, Comments, Notes"]
  E --> F["Upload/Preview Attachments & Post Attributed Comments/Notes"]
  E --> G["Duplicate Document with Selective Notes & Comments Checkboxes"]
  E --> H["Preview Document & Export Standardized PDF"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Prefix & Type Taxonomy Setup | Admin saves Documents Prefix in Documents Settings and creates an Active Document Type | Stores prefix rule for auto-numbering sequence and marks the Document Type eligible for creation forms | Populates the Document Type dropdown across Manage Documents and stamps new documents with sequential prefixed numbers |
| Privacy Toggle & User Scope Enforcement | Author toggles Private Document on in the Create New Document form | Dynamically activates the Assigned Users selector and sets record visibility ACL to private user allowlist | Restricts document and attachment visibility strictly to selected Assigned Users (versus all Staff when Public) |
| Tabbed Collaboration & Attachment Handling | User uploads a file under Attachments Tab or posts an entry under Comments Tab or Notes Tab | Stores file metadata (size, path, uploader) bound to document privacy ACL or inserts timestamped, user-attributed comment/note record | Refreshes the Attachments table (with Preview/Download/Delete) or appends the attributed message to the searchable thread |
| Selective Document Duplication | User clicks Duplicate on the Show page, checks/unchecks Notes Duplicate and Comments Duplicate, and confirms | Clones metadata and rich-text descriptions under a fresh auto-generated Document Number, conditionally copying Notes/Comments while omitting binary attachments | Creates the new cloned document and informs the user that attachments must be uploaded separately |
| PDF Generation & Export | User clicks PDF Export / Download on a document detail screen | Compiles document header metadata, Document Number, and formatted rich-text descriptions into a printable PDF layout | Streams a formatted PDF file to the browser for archiving or external sharing |


---

## 5. Changelog & Version History

- **Published:** 08 March 2024 | **Last Updated:** 24 September 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.3` | September 23rd 2026 | Updated | Improved responsive UI & RTL in Documents Add-on : Documents Updated |
| `v8.2` | September 9th 2026 | Updated | UI Improvements in Documents Add-on : Documents Updated |
| `v8.0` | August 14th 2026 | Updated | UI Improvements in Document Add-on : Document Updated |
| `v7.9` | July 23rd 2026 | Updated | UI Improvements in Documents Add-on : Documents Updated |
| `v3.7` | March 15th 2024 | Added | Add-on : Documents Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Workflow & Automation] Document Versioning, Diff History & Multi-Step Approval Sign-Off**
   Introduce immutable major/minor version history (v1.0, v1.1, v2.0) with side-by-side rich-text diffs and configurable approval chains (Draft -> Under Review -> Approved -> Archived) so policies and contracts cannot be silently overwritten.

2. **[Architecture & API] Optional Attachment Reference Cloning & Full-Text OCR Search**
   Resolve the documented limitation where duplicating a document drops all attachments by offering an 'Include Attachments' checkbox backed by copy-on-write storage references, and index PDF/DOCX attachment text for full-text workspace search.

3. **[Master HRMS Integration] Employee Digital Dossier, Expiry Alerts & Mandatory Policy Acknowledgment**
   Bind Documents natively to Master HRMS Employee Profiles (Passports, Visas, NDAs, Employment Contracts, Handbook Policies) with automated renewal reminders 60/30/7 days before expiry and auditable employee read-and-sign receipts.

4. **[Security & Compliance] Role-Based Attachment Watermarking & Legal Hold Locks**
   Prevent deletion of compliance-critical documents via Legal Hold flags and dynamically stamp user email/timestamp watermarks on downloaded PDF exports of Private documents.
