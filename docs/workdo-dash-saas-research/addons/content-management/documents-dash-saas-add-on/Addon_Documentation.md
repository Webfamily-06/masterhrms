# Documents — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/documents-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Documents – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to upload, organize, and manage documents in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/documents-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=Documents |
| **Documented Sections** | 10 |
| **Documentation Word Count** | 1143 words |
| **Embedded Workflow Screenshots** | 5 images |
| **Cross-Module References** | Zoom |
| **Detected UI Actions** | Create, Filter, Convert, Download, View, Edit, Delete, Send |

---

## 2. End-to-End Functional Flow Explanation

Setup begins in Settings > Documents Settings by configuring the organization's Documents Prefix, followed by creating Active Document Types in Manage Document Type. During core operations on Manage Documents, a user clicks Create, fills Subject, picks a Document Type (or creates one inline), sets workflow Status, optionally links a Project, chooses Public or Private Document (selecting Assigned Users when Private is toggled), and authors Notes, Document Description, and Additional Description via rich text editors. Clicking Show opens the four-tab workspace: Details (auto-generated Document Number, Type, Creator, Timestamps, Privacy, rich descriptions), Attachments (table with Preview, File Name, Uploaded By, Download/Delete), Comments (searchable collaborative thread), and Notes (internal author-attributed remarks). Users can preview, export to PDF, or click Duplicate with selective checkboxes to copy Notes and/or Comments into a new document shell.

### Workflow Architecture Diagram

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

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Prefix & Type Taxonomy Setup | Admin saves Documents Prefix in Documents Settings and creates an Active Document Type | Stores prefix rule for auto-numbering sequence and marks the Document Type eligible for creation forms | Populates the Document Type dropdown across Manage Documents and stamps new documents with sequential prefixed numbers |
| Privacy Toggle & User Scope Enforcement | Author toggles Private Document on in the Create New Document form | Dynamically activates the Assigned Users selector and sets record visibility ACL to private user allowlist | Restricts document and attachment visibility strictly to selected Assigned Users (versus all Staff when Public) |
| Tabbed Collaboration & Attachment Handling | User uploads a file under Attachments Tab or posts an entry under Comments Tab or Notes Tab | Stores file metadata (size, path, uploader) bound to document privacy ACL or inserts timestamped, user-attributed comment/note record | Refreshes the Attachments table (with Preview/Download/Delete) or appends the attributed message to the searchable thread |
| Selective Document Duplication | User clicks Duplicate on the Show page, checks/unchecks Notes Duplicate and Comments Duplicate, and confirms | Clones metadata and rich-text descriptions under a fresh auto-generated Document Number, conditionally copying Notes/Comments while omitting binary attachments | Creates the new cloned document and informs the user that attachments must be uploaded separately |
| PDF Generation & Export | User clicks PDF Export / Download on a document detail screen | Compiles document header metadata, Document Number, and formatted rich-text descriptions into a printable PDF layout | Streams a formatted PDF file to the browser for archiving or external sharing |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The Documents Add-On lets you create, organize, and manage all your business documents in one place. You can sort documents by type, keep them private or public, and assign specific users when needed. It also supports templates, so you can save time by converting documents into reusable templates or creating new documents from them. Each document supports attachments, comments, notes, and e-signatures, making it easy to manage your documents from start to finish.

### How to Install the Add-On?

To Set Up the Document Add-On, you can follow this link: Setup Add-On.

### How To Use the Document Add-On?


#### Settings Configuration

- Navigate to Settings and then Documents Settings to configure the system. Enter the Documents Prefix that will be used for generating document numbers automatically.
- This prefix helps maintain consistent document numbering across your organization. Click “Save” to apply the configuration.

- **UI Screenshot:** `dash-documents1.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents1.webp))

#### Manage Document Type

- To create a new document type, click the “Create” button on the document type page. Enter a name for the document type. Use the Active toggle to set the status as active or inactive. Click Create to save the new document type.
- The Document Types list page displays a table of the document type’s Name, Status, and Created At columns, along with an Action column. Use the search bar to find a specific document type.
- Click the All Status dropdown to filter data by status, Active or Inactive. In the Action column, you can use the edit option to update the document type’s details or the delete option to permanently remove it from the system.

- **UI Screenshot:** `dash-documents2.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents2.webp))

#### Manage Documents

- To create a new document, click the “Create” button on the Manage Documents page. This opens the Create New Document form. Enter the document title in the Subject.
- Select the Document Type from the dropdown; if the required type doesn’t exist yet, click “Create document type” to add one (configure from the document type section). Set the Status of the document.
- Toggle Private Document on to restrict access; enabling this makes the Assigned Users field active, where you can select a user from the dropdown. If you need to add new users, click “Create users” (populated from the user management).
- Add any internal remarks in the Notes, and use the rich text editor to write a Document Description and an Additional Description. Click Create to save the document
- The Manage Documents page displays summary cards at the top showing the Total, Private, Public, Active, Draft, Archived, Pending, and Approved document counts.
- The list page displays a table of the document’s Document Number, Subject, Type, Status, Privacy, Created At, and Actions columns. Use the search bar to find a specific document. Filter records using the All Types, All Status, and All Privacy dropdowns. Toggle between list view and grid view using the option next to the filters.
- The Action column provides the following options:
- Add Signature: Opens a popup where you can draw a Company Signature in the signature box. Click “Save Signature” to attach it to the document, “Clear” to erase the drawing, or “Cancel” to close without saving.
- Convert to Template: Opens a popup pre-filled with the document’s Subject. Select a Document Type and add Template Notes describing the template, and optionally assign users under Assigned Users. Toggle Privacy, Duplicate Comments, and Duplicate Notes on if you want the new template to carry over that data. Click “Convert” to create the template or “Cancel” to close.
- Duplicate: Opens a popup with the Subject pre-filled as a copy. Select a Document Type, and optionally assign users under Assigned Users. Toggle Private Document, Duplicate Notes, and Duplicate Comments as needed. Click “Duplicate” to create the copy or “Cancel” to close.
- Download: Downloads the document directly, while View opens the document details page, where you can update its information using the Edit option or remove it from the system using the Delete option.
- When you click a View button opens the Details Document page, split into two panels: the left panel shows document data across four tabs, and the right panel shows a Document Preview with print, expand, zoom, and page navigation controls.

##### Details Tab

Displays the document’s core information under Document Information: Document Number, Document Type, Created By, Created Date, Updated Date, Category, Status, and Privacy, followed by Notes, Document Description, and Additional Description sections.

##### Attachments Tab

Lists uploaded files in a table with Preview, File Name, Uploaded By, and Actions columns. In the Actions column, you can view, download, or delete each attachment.

##### Comments Tab

Displays a comment thread for the document. Use the search bar. Type in the “Write your comment…” box and click “Create” to post a new comment. Each comment shows the commenter’s name and timestamp.

##### Notes Tab

Works the same way as the Comments tab: write a new note in the “Write your note…” box, and click “Create” to save it. Each note displays the author’s name and timestamp.

- **UI Screenshot:** `dash-documents3.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents3.webp))

- When clicking Show, you will see the document details page with several options. Use the Duplicate button to create a copy of the document with options to include or exclude notes and comments.
- When duplicating documents, you can choose which elements to copy by checking the Notes Duplicate and Comments Duplicate checkboxes. This allows you to create document copies with or without the original collaborative content.
- Document scope determines visibility – Private documents can be assigned to multiple users and are visible only to the assigned users, while Public documents are visible to all Staff users, even if no specific staff is assigned, as long as the document is Active.
- Note that when duplicating documents, attachments cannot be converted to the new document and must be uploaded separately.
- Click Download to get a PDF version of the document. Use Preview to view the document before downloading. The Status Drop Down allows you to change the document status as needed.
- The document details page displays cards showing counts for Attachments, Comments, and Notes, along with Document Details including Subject, Type, Scope, User information.
- You can update Document Notes, Document Description, and Additional Description in the form section and click “Save” to update the information.
- In the Attachments section, upload files by selecting them from your computer. View the list of uploaded attachments with file path and size information. Use Preview to view files, Download to save files locally, or Delete to remove attachments.
- The Comments section provides a textarea where you can type comments and click “Send” to post them. View all comments with user profiles, comment text, timestamps, and usernames. Comments marked as “edited” show modification history. Use Edit to modify your comments or Delete to remove them.
- In the Notes section, write notes in the textarea and click “Send” to add them. See all notes with user profiles, note content, timestamps, and usernames. Notes show “edited” status when modified. Use Edit to update notes or Delete to remove them.

- **UI Screenshot:** `dash-documents4.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents4.webp))

- **UI Screenshot:** `dash-documents5.webp` — detial documents integration ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents5.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (5 screenshots)

> [!TIP]
> **Visual UX Review:** Supported by 7 product screenshots and 5 documentation screenshots (heavily iterated across v7.9, v8.0, v8.2, and v8.3 for UI and RTL refinements), the module uses a clean master-detail architecture: a Documents Prefix settings screen, a filterable Document Types table, a Manage Documents list, a rich-text authoring modal with dynamic Private toggle, and a structured four-tab Show page (Details, Attachments, Comments, Notes) with top Duplicate and PDF action buttons.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `dash-documents1.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents1.webp) |
| 2 | Manage Document Type | `dash-documents2.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents2.webp) |
| 3 | Notes Tab | `dash-documents3.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents3.webp) |
| 4 | Notes Tab | `dash-documents4.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents4.webp) |
| 5 | Notes Tab | `dash-documents5.webp` | detial documents integration | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/dash-documents/dash-documents5.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 08 March 2024 | **Last Update:** 24 September 2026
- **Tracked Releases in Master Changelog:** 5
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Documents Add-on : Documents Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Documents Add-on : Documents Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Document Add-on : Document Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Documents Add-on : Documents Updated
- **v3.7** (March 15th 2024) [Added]: Add-on : Documents Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Document Versioning, Diff History & Multi-Step Approval Sign-Off

Introduce immutable major/minor version history (v1.0, v1.1, v2.0) with side-by-side rich-text diffs and configurable approval chains (Draft -> Under Review -> Approved -> Archived) so policies and contracts cannot be silently overwritten.

### 6.2 [Architecture & API] Optional Attachment Reference Cloning & Full-Text OCR Search

Resolve the documented limitation where duplicating a document drops all attachments by offering an 'Include Attachments' checkbox backed by copy-on-write storage references, and index PDF/DOCX attachment text for full-text workspace search.

### 6.3 [Master HRMS Integration] Employee Digital Dossier, Expiry Alerts & Mandatory Policy Acknowledgment

Bind Documents natively to Master HRMS Employee Profiles (Passports, Visas, NDAs, Employment Contracts, Handbook Policies) with automated renewal reminders 60/30/7 days before expiry and auditable employee read-and-sign receipts.

### 6.4 [Security & Compliance] Role-Based Attachment Watermarking & Legal Hold Locks

Prevent deletion of compliance-critical documents via Legal Hold flags and dynamically stamp user email/timestamp watermarks on downloaded PDF exports of Private documents.
